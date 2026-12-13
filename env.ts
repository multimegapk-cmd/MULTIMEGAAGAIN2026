export type EnvMap = Record<string, string | undefined>;

export function getEnvVar(key: string, overrides?: EnvMap): string | undefined {
  if (overrides && overrides[key] !== undefined && overrides[key] !== '') {
    return overrides[key];
  }
  if (typeof process !== 'undefined' && process.env && process.env[key] !== undefined) {
    return process.env[key];
  }
  return undefined;
}

export function getMergedEnv(overrides?: EnvMap): EnvMap {
  const base: EnvMap =
    typeof process !== 'undefined' && process.env ? { ...(process.env as EnvMap) } : {};
  if (!overrides) return base;
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined) base[k] = v;
  }
  return base;
}
