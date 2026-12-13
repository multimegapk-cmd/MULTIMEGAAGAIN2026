import nodeCrypto from 'node:crypto';
import type { DbPoolLike } from './db.ts';
import { getEnvVar, type EnvMap } from './env.ts';

const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_HASH_BYTES = 32;
const PBKDF2_PREFIX = 'pbkdf2_sha256';

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function getSessionSecret(env?: EnvMap): string {
  const configured = getEnvVar('SESSION_SECRET', env)?.trim();
  if (!configured || configured.length < 16) {
    throw new Error(
      'SESSION_SECRET environment variable (minimum 16 characters) is required. Configure it via `wrangler secret put SESSION_SECRET` or `.dev.vars` / `.env`.',
    );
  }
  return configured;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/**
 * Hashes passwords using Web Crypto PBKDF2-SHA256 (100,000 iterations),
 * hardware-accelerated in Cloudflare Workers (stays comfortably under the 10ms Free CPU limit).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    PBKDF2_HASH_BYTES * 8,
  );
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derivedBits))}`;
}

async function verifyLegacyScrypt(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBytes = hexToBytes(keyHex);
  if (!keyBytes) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    nodeCrypto.scrypt(password, salt, keyBytes.length, (err, buf) => {
      if (err) reject(err);
      else resolve(buf);
    });
  });
  return constantTimeEqualBytes(new Uint8Array(derived), keyBytes);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (storedHash.startsWith(`${PBKDF2_PREFIX}$`)) {
    const parts = storedHash.split('$');
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const salt = hexToBytes(parts[2]);
    const expected = hexToBytes(parts[3]);
    if (
      !Number.isInteger(iterations) ||
      iterations < 10_000 ||
      iterations > 100_000 ||
      !salt ||
      !expected
    ) {
      return false;
    }

    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const derivedBits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      expected.length * 8,
    );
    return constantTimeEqualBytes(new Uint8Array(derivedBits), expected);
  }

  return verifyLegacyScrypt(password, storedHash);
}

export interface AdminSessionPayload {
  adminId: number;
  email: string;
  role: string;
  exp: number;
}

export async function createSessionToken(
  payload: Omit<AdminSessionPayload, 'exp'>,
  env?: EnvMap,
): Promise<string> {
  const secret = getSessionSecret(env);
  const full: AdminSessionPayload = {
    ...payload,
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
  };
  const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify(full)));
  const key = await importHmacKey(secret);
  const sigBuf = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(encoded),
  );
  return `${encoded}.${toBase64Url(new Uint8Array(sigBuf))}`;
}

export async function verifySessionToken(
  token: string,
  env?: EnvMap,
): Promise<AdminSessionPayload | null> {
  let secret: string;
  try {
    secret = getSessionSecret(env);
  } catch {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const sigBytes = fromBase64Url(sig);
  if (!sigBytes) return null;

  const key = await importHmacKey(secret);
  const validSig = await globalThis.crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    new TextEncoder().encode(encoded),
  );
  if (!validSig) return null;

  const payloadBytes = fromBase64Url(encoded);
  if (!payloadBytes) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as AdminSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminAuthStatus(
  pool: DbPoolLike,
  env?: EnvMap,
): Promise<{
  hasEnvAdmin: boolean;
  hasDbAdmin: boolean;
  setupRequired: boolean;
}> {
  // Validate SESSION_SECRET presence early on /admin status check
  getSessionSecret(env);

  const envPass = getEnvVar('ADMIN_PASSWORD', env)?.trim();
  const res = await pool.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM administrators');
  const hasDbAdmin = Number(res.rows[0]?.cnt || 0) > 0;
  const hasEnvAdmin = Boolean(envPass && envPass.length >= 6);
  return {
    hasEnvAdmin,
    hasDbAdmin,
    setupRequired: !hasEnvAdmin && !hasDbAdmin,
  };
}

export async function authenticateAdminCredentials(
  pool: DbPoolLike,
  emailInput: string,
  passwordInput: string,
  env?: EnvMap,
): Promise<{ id: number; email: string; role: string } | null> {
  const email = emailInput.trim().toLowerCase();
  const envPassword = getEnvVar('ADMIN_PASSWORD', env)?.trim();
  const envEmail = (getEnvVar('ADMIN_EMAIL', env)?.trim() || 'admin@multimega.pk').toLowerCase();

  if (envPassword && envPassword.length >= 6) {
    const emailMatches = email === envEmail;
    const enc = new TextEncoder();
    const passMatches = constantTimeEqualBytes(enc.encode(passwordInput), enc.encode(envPassword));
    if (emailMatches && passMatches) {
      return { id: 0, email: envEmail, role: 'admin' };
    }
  }

  const res = await pool.query<{
    id: number;
    email: string;
    password_hash: string;
    role: string;
  }>('SELECT id, email, password_hash, role FROM administrators WHERE LOWER(email) = $1', [email]);
  const row = res.rows[0];
  if (!row) return null;
  const ok = await verifyPassword(passwordInput, row.password_hash);
  if (!ok) return null;

  // Transparently upgrade legacy scrypt hashes to Workers-friendly PBKDF2-SHA256
  if (!row.password_hash.startsWith(`${PBKDF2_PREFIX}$`)) {
    try {
      const upgraded = await hashPassword(passwordInput);
      await pool.query('UPDATE administrators SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
        upgraded,
        Number(row.id),
      ]);
    } catch {
      // Non-fatal upgrade error
    }
  }

  return { id: Number(row.id), email: row.email, role: row.role };
}

export async function createInitialAdmin(
  pool: DbPoolLike,
  emailInput: string,
  passwordInput: string,
  env?: EnvMap,
): Promise<{ id: number; email: string; role: string }> {
  const status = await getAdminAuthStatus(pool, env);
  if (!status.setupRequired) {
    throw new Error('Administrator account already exists.');
  }

  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid administrator email address.');
  }
  if (passwordInput.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  const hashed = await hashPassword(passwordInput);
  const res = await pool.query<{ id: number; email: string; role: string }>(
    `INSERT INTO administrators (email, password_hash, role)
     VALUES ($1, $2, 'admin')
     ON CONFLICT (email) DO NOTHING
     RETURNING id, email, role`,
    [email, hashed],
  );
  if (res.rows.length === 0) {
    throw new Error('Administrator account already exists.');
  }

  return {
    id: Number(res.rows[0].id),
    email: res.rows[0].email,
    role: res.rows[0].role,
  };
}

// Fallback per-isolate memory store only if PostgreSQL rate-limit table is unavailable
const fallbackAttemptStore = new Map<string, number[]>();

export async function checkAuthRateLimit(
  pool: DbPoolLike,
  ip: string,
): Promise<{ allowed: boolean; error?: string }> {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 10;
  const cleanIp = (ip || 'unknown').slice(0, 128);

  try {
    const existing = await pool.query<{ attempts_json: unknown }>(
      'SELECT attempts_json FROM auth_rate_limits WHERE ip = $1',
      [cleanIp],
    );
    let history: number[] = [];
    const raw = existing.rows[0]?.attempts_json;
    if (Array.isArray(raw)) {
      history = raw.map(Number).filter((ts) => Number.isFinite(ts) && now - ts < windowMs);
    } else if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          history = parsed.map(Number).filter((ts) => Number.isFinite(ts) && now - ts < windowMs);
        }
      } catch {
        history = [];
      }
    }

    if (history.length >= maxAttempts) {
      return {
        allowed: false,
        error: 'Too many login attempts. Please wait 15 minutes before trying again.',
      };
    }

    history.push(now);
    await pool.query(
      `INSERT INTO auth_rate_limits (ip, attempts_json, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (ip) DO UPDATE SET attempts_json = EXCLUDED.attempts_json, updated_at = NOW()`,
      [cleanIp, JSON.stringify(history)],
    );
    return { allowed: true };
  } catch {
    const history = (fallbackAttemptStore.get(cleanIp) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxAttempts) {
      return {
        allowed: false,
        error: 'Too many login attempts. Please wait 15 minutes before trying again.',
      };
    }
    history.push(now);
    fallbackAttemptStore.set(cleanIp, history);
    return { allowed: true };
  }
}

export async function authorizeAdminRequest(
  req: Request,
  env?: EnvMap,
): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
  admin?: AdminSessionPayload;
}> {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const origin = req.headers.get('origin');
    const rawHost =
      req.headers.get('x-forwarded-host') ||
      req.headers.get('host') ||
      new URL(req.url).host;
    const host = rawHost ? rawHost.split(',')[0].trim() : '';
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return { ok: false, status: 403, error: 'Cross-origin request blocked.' };
        }
      } catch {
        return { ok: false, status: 403, error: 'Invalid request origin.' };
      }
    }
  }

  try {
    getSessionSecret(env);
  } catch (err) {
    return {
      ok: false,
      status: 500,
      error: err instanceof Error ? err.message : 'Server SESSION_SECRET is not configured.',
    };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Administrator authentication required.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = await verifySessionToken(token, env);
  if (!payload) {
    return {
      ok: false,
      status: 401,
      error: 'Session expired or invalid. Please sign in again.',
    };
  }

  return { ok: true, admin: payload };
}
