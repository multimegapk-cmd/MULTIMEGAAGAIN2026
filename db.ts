import { Pool as NeonPool } from '@neondatabase/serverless';
import { Client, Pool, type QueryResult, type QueryResultRow } from 'pg';
import { SCHEMA_001_SQL, SCHEMA_002_SQL } from '../db/schemaSql.ts';
import {
  DEFAULT_STORE_SETTINGS,
  INITIAL_CATEGORIES,
  INITIAL_HERO_SLIDES,
  INITIAL_HOMEPAGE_SECTIONS,
  INITIAL_PROMOTIONAL_BANNERS,
  INITIAL_WEBSITE_PAGES,
  OPTIONAL_DEMO_PRODUCTS,
} from '../db/seedData.ts';
import { computeEffectiveProductPrice } from '../src/lib/pricing.ts';
import type {
  Category,
  CustomerRecord,
  HeroSlide,
  HomepageSection,
  NewsletterSubscriber,
  Order,
  OrderItem,
  Product,
  ProductImage,
  ProductVariant,
  PromotionalBanner,
  Sale,
  StoreSettings,
  WebsitePage,
} from '../src/types/store.ts';
import { getEnvVar, type EnvMap } from './env.ts';

export interface DbClientLike {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>>;
  release?: () => void;
}

export interface DbPoolLike {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>>;
  connect(): Promise<DbClientLike>;
  end(): Promise<void>;
}

let cachedPool: DbPoolLike | null = null;
let overridePool: DbPoolLike | null = null;
let initPromise: Promise<void> | null = null;
let isolateSchemaVerified = false;

export function setDbPoolOverride(pool: DbPoolLike | null): void {
  overridePool = pool;
  initPromise = null;
  isolateSchemaVerified = false;
}

function isCloudflareWorkerRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent === 'Cloudflare-Workers'
  );
}

export function getDatabaseUrl(env?: EnvMap): string {
  const url =
    getEnvVar('DATABASE_URL', env)?.trim() ||
    getEnvVar('POSTGRES_URL', env)?.trim() ||
    getEnvVar('NETLIFY_DATABASE_URL', env)?.trim() ||
    '';
  if (!url) {
    throw new Error(
      'Database connection string missing. Configure DATABASE_URL (or POSTGRES_URL / NETLIFY_DATABASE_URL) in environment variables.',
    );
  }
  return url;
}

function shouldDisableSsl(connectionString: string): boolean {
  return (
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1') ||
    connectionString.includes('sslmode=disable')
  );
}

export function getPool(env?: EnvMap): DbPoolLike {
  if (overridePool) return overridePool;
  if (cachedPool) return cachedPool;

  const connectionString = getDatabaseUrl(env);
  const noSsl = shouldDisableSsl(connectionString);

  cachedPool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    ssl: noSsl ? false : { rejectUnauthorized: false },
  }) as unknown as DbPoolLike;

  return cachedPool;
}

/**
 * Per-request connection wrapper for V8 isolate runtimes (e.g. Cloudflare Workers)
 * where sockets cannot persist globally across independent requests.
 * Uses Cloudflare Hyperdrive (`pg` TCP socket) if bound, `@neondatabase/serverless`
 * WebSocket Pool inside Cloudflare Workers for direct Neon URLs, or `pg.Client` otherwise.
 */
export async function createPerRequestPool(env?: EnvMap): Promise<DbPoolLike> {
  if (overridePool) return overridePool;

  const hyperdriveUrl = getEnvVar('HYPERDRIVE_URL', env)?.trim();
  if (hyperdriveUrl) {
    const client = new Client({ connectionString: hyperdriveUrl });
    await client.connect();
    return {
      query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) {
        return client.query<R>(text, values);
      },
      async connect(): Promise<DbClientLike> {
        return {
          query: <R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) =>
            client.query<R>(text, values),
          release() {},
        };
      },
      async end(): Promise<void> {
        await client.end();
      },
    };
  }

  const connectionString = getDatabaseUrl(env);
  const noSsl = shouldDisableSsl(connectionString);

  if (isCloudflareWorkerRuntime() && !noSsl) {
    const neonPool = new NeonPool({
      connectionString,
      max: 1,
    });
    return {
      query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) {
        return neonPool.query<R>(text, values) as unknown as Promise<QueryResult<R>>;
      },
      async connect(): Promise<DbClientLike> {
        const client = await neonPool.connect();
        return {
          query: <R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) =>
            client.query<R>(text, values) as unknown as Promise<QueryResult<R>>,
          release() {
            client.release();
          },
        };
      },
      async end(): Promise<void> {
        await neonPool.end();
      },
    };
  }

  const client = new Client({
    connectionString,
    ssl: noSsl ? false : { rejectUnauthorized: false },
  });
  await client.connect();

  return {
    query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) {
      return client.query<R>(text, values);
    },
    async connect(): Promise<DbClientLike> {
      return {
        query: <R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) =>
          client.query<R>(text, values),
        release() {},
      };
    },
    async end(): Promise<void> {
      await client.end();
    },
  };
}

function parseJsonField<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  return raw as T;
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

export async function runMigrations(pool: DbPoolLike): Promise<void> {
  await pool.query(SCHEMA_001_SQL);
  await pool.query(
    `INSERT INTO schema_migrations (id) VALUES ('001_initial') ON CONFLICT (id) DO NOTHING`,
  );
  await pool.query(SCHEMA_002_SQL);
  await pool.query(
    `INSERT INTO schema_migrations (id) VALUES ('002_auth_rate_limits') ON CONFLICT (id) DO NOTHING`,
  );
}

export async function seedInitialData(pool: DbPoolLike, env?: EnvMap): Promise<void> {
  const defaultWhatsapp = getEnvVar('STORE_WHATSAPP_DEFAULT', env)?.trim();
  const baseSettings: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    ...(defaultWhatsapp ? { whatsappNumber: defaultWhatsapp } : {}),
  };

  for (const [key, val] of Object.entries(baseSettings)) {
    const serialized = typeof val === 'string' ? val : JSON.stringify(val);
    await pool.query(
      `INSERT INTO store_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
      [key, serialized],
    );
  }

  const catCntRes = await pool.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM categories');
  if (Number(catCntRes.rows[0]?.cnt || 0) === 0) {
    for (const c of INITIAL_CATEGORIES) {
      await pool.query(
        `INSERT INTO categories (name, slug, description, icon, image_url, sort_order, is_active)
         VALUES ($1, $2, $3, $4, '', $5, TRUE)
         ON CONFLICT (slug) DO NOTHING`,
        [c.name, c.slug, c.description, c.icon, c.sortOrder],
      );
    }
  }

  const slideCntRes = await pool.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM hero_slides');
  if (Number(slideCntRes.rows[0]?.cnt || 0) === 0) {
    for (const s of INITIAL_HERO_SLIDES) {
      await pool.query(
        `INSERT INTO hero_slides (headline, description, image_url, button_text, button_link, sort_order, is_enabled)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE)`,
        [s.headline, s.description, s.imageUrl, s.buttonText, s.buttonLink, s.sortOrder],
      );
    }
  }

  for (const sec of INITIAL_HOMEPAGE_SECTIONS) {
    await pool.query(
      `INSERT INTO homepage_sections (section_key, title, subtitle, is_enabled, sort_order, max_items, selected_product_ids_json)
       VALUES ($1, $2, $3, TRUE, $4, $5, '[]'::jsonb)
       ON CONFLICT (section_key) DO NOTHING`,
      [sec.sectionKey, sec.title, sec.subtitle, sec.sortOrder, sec.maxItems],
    );
  }

  const bannerCntRes = await pool.query<{ cnt: string }>(
    'SELECT COUNT(*) AS cnt FROM promotional_banners',
  );
  if (Number(bannerCntRes.rows[0]?.cnt || 0) === 0) {
    for (const b of INITIAL_PROMOTIONAL_BANNERS) {
      await pool.query(
        `INSERT INTO promotional_banners (title, description, image_url, button_text, button_link, position, background_color, text_color, is_active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE, $9)`,
        [
          b.title,
          b.description,
          b.imageUrl,
          b.buttonText,
          b.buttonLink,
          b.position,
          b.backgroundColor,
          b.textColor,
          b.sortOrder,
        ],
      );
    }
  }

  for (const pg of INITIAL_WEBSITE_PAGES) {
    await pool.query(
      `INSERT INTO website_pages (slug, title, content, is_published, show_in_footer)
       VALUES ($1, $2, $3, TRUE, $4)
       ON CONFLICT (slug) DO NOTHING`,
      [pg.slug, pg.title, pg.content, pg.showInFooter],
    );
  }

  if (getEnvVar('SEED_DEMO_PRODUCTS', env) === 'true') {
    const prodCntRes = await pool.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM products');
    if (Number(prodCntRes.rows[0]?.cnt || 0) === 0) {
      for (const p of OPTIONAL_DEMO_PRODUCTS) {
        const catRes = await pool.query<{ id: number }>(
          'SELECT id FROM categories WHERE slug = $1',
          [p.catSlug],
        );
        const catId = catRes.rows[0]?.id ?? null;
        await pool.query(
          `INSERT INTO products (name, slug, description, selling_price, original_price, main_image, category_id, stock_quantity, sizes_json, colors_json, is_featured, is_best_seller, is_published, is_demo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, TRUE, TRUE)
           ON CONFLICT (slug) DO NOTHING`,
          [
            p.name,
            p.slug,
            p.description,
            p.sellingPrice,
            p.originalPrice,
            p.mainImage,
            catId,
            p.stock,
            JSON.stringify(p.sizes),
            JSON.stringify(p.colors),
            p.featured,
            p.bestSeller,
          ],
        );
      }
    }
  }
}

export async function ensureDatabaseReady(pool?: DbPoolLike, env?: EnvMap): Promise<DbPoolLike> {
  const activePool = pool || getPool(env);
  if (pool) {
    // Explicit per-request pool (e.g. Cloudflare Workers) verifies migrations once per isolate
    if (isolateSchemaVerified) {
      return activePool;
    }
    let ready = false;
    try {
      const migCheck = await activePool.query<{ id: string }>(
        `SELECT id FROM schema_migrations WHERE id IN ('001_initial', '002_auth_rate_limits')`,
      );
      if (migCheck.rows.length >= 2) {
        const settingsCheck = await activePool.query<{ cnt: string }>(
          'SELECT COUNT(*) AS cnt FROM store_settings',
        );
        if (Number(settingsCheck.rows[0]?.cnt || 0) === 0) {
          await seedInitialData(activePool, env);
        }
        ready = true;
      }
    } catch {
      ready = false;
    }
    if (!ready) {
      await runMigrations(activePool);
      await seedInitialData(activePool, env);
    }
    isolateSchemaVerified = true;
    return activePool;
  }

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const migCheck = await activePool.query<{ id: string }>(
          `SELECT id FROM schema_migrations WHERE id IN ('001_initial', '002_auth_rate_limits')`,
        );
        if (migCheck.rows.length >= 2) {
          const settingsCheck = await activePool.query<{ cnt: string }>(
            'SELECT COUNT(*) AS cnt FROM store_settings',
          );
          if (Number(settingsCheck.rows[0]?.cnt || 0) === 0) {
            await seedInitialData(activePool, env);
          }
          return;
        }
      } catch {
        // Table not created yet — apply migration + initial seed
      }
      await runMigrations(activePool);
      await seedInitialData(activePool, env);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return activePool;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function makeUniqueSlug(
  pool: DbPoolLike,
  table: 'products' | 'categories' | 'website_pages',
  base: string,
  excludeId?: number,
): Promise<string> {
  const clean = slugify(base) || 'item';
  let candidate = clean;
  let counter = 2;
  while (true) {
    const res = excludeId
      ? await pool.query<{ id: number }>(
          `SELECT id FROM ${table} WHERE slug = $1 AND id != $2`,
          [candidate, excludeId],
        )
      : await pool.query<{ id: number }>(`SELECT id FROM ${table} WHERE slug = $1`, [candidate]);
    if (res.rows.length === 0) return candidate;
    candidate = `${clean}-${counter}`;
    counter += 1;
  }
}

export async function getStoreSettings(pool: DbPoolLike): Promise<StoreSettings> {
  const res = await pool.query<{ key: string; value: string }>(
    'SELECT key, value FROM store_settings',
  );
  const record: Record<string, unknown> = { ...DEFAULT_STORE_SETTINGS };
  for (const row of res.rows) {
    const defaultVal = (DEFAULT_STORE_SETTINGS as unknown as Record<string, unknown>)[row.key];
    if (typeof defaultVal === 'boolean') {
      record[row.key] = row.value === 'true' || row.value === '1';
    } else if (typeof defaultVal === 'number') {
      const parsed = Number(row.value);
      record[row.key] = Number.isFinite(parsed) ? parsed : defaultVal;
    } else {
      record[row.key] = row.value;
    }
  }
  return record as unknown as StoreSettings;
}

export async function updateStoreSettings(
  pool: DbPoolLike,
  patch: Partial<StoreSettings>,
): Promise<StoreSettings> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [key, val] of Object.entries(patch)) {
      if (val === undefined) continue;
      if (!(key in DEFAULT_STORE_SETTINGS)) continue;
      const serialized = typeof val === 'string' ? val : JSON.stringify(val);
      await client.query(
        `INSERT INTO store_settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [key, serialized],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release?.();
  }
  return getStoreSettings(pool);
}

export async function getCategories(pool: DbPoolLike, onlyActive = false): Promise<Category[]> {
  const sql = onlyActive
    ? `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_published = TRUE) AS product_count
       FROM categories c WHERE c.is_active = TRUE ORDER BY c.sort_order ASC, c.id ASC`
    : `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
       FROM categories c ORDER BY c.sort_order ASC, c.id ASC`;
  const res = await pool.query(sql);
  return res.rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    slug: String(r.slug),
    description: String(r.description || ''),
    icon: String(r.icon || 'Package'),
    imageUrl: String(r.image_url || ''),
    sortOrder: Number(r.sort_order || 0),
    isActive: Boolean(r.is_active),
    productCount: Number(r.product_count || 0),
    createdAt: toIsoString(r.created_at),
  }));
}

export async function getSales(pool: DbPoolLike): Promise<Sale[]> {
  const salesRes = await pool.query('SELECT * FROM sales ORDER BY id DESC');
  const spRes = await pool.query<{ sale_id: number; product_id: number }>(
    'SELECT sale_id, product_id FROM sale_products',
  );
  const spMap = new Map<number, number[]>();
  for (const sp of spRes.rows) {
    const sid = Number(sp.sale_id);
    const arr = spMap.get(sid) || [];
    arr.push(Number(sp.product_id));
    spMap.set(sid, arr);
  }
  return salesRes.rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    badgeText: String(r.badge_text || 'SALE'),
    discountType: r.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(r.discount_value || 0),
    scope: r.scope === 'all' || r.scope === 'categories' ? r.scope : 'products',
    categoryIds: parseJsonField<number[]>(r.category_ids_json, []),
    productIds: spMap.get(Number(r.id)) || [],
    startDate: r.start_date ? toIsoString(r.start_date) : null,
    endDate: r.end_date ? toIsoString(r.end_date) : null,
    isActive: Boolean(r.is_active),
    showBanner: Boolean(r.show_banner),
    bannerHeading: String(r.banner_heading || ''),
    bannerDescription: String(r.banner_description || ''),
    showCountdown: Boolean(r.show_countdown),
    createdAt: toIsoString(r.created_at),
  }));
}

export async function getProducts(
  pool: DbPoolLike,
  options?: {
    onlyPublished?: boolean;
    categorySlug?: string;
    search?: string;
    featuredOnly?: boolean;
    bestSellerOnly?: boolean;
    dealsOnly?: boolean;
  },
): Promise<Product[]> {
  const sales = await getSales(pool);
  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];
  let idx = 1;

  if (options?.onlyPublished) {
    conditions.push('p.is_published = TRUE');
  }
  if (options?.categorySlug && options.categorySlug !== 'all') {
    conditions.push(`c.slug = $${idx++}`);
    params.push(options.categorySlug);
  }
  if (options?.featuredOnly) {
    conditions.push('p.is_featured = TRUE');
  }
  if (options?.bestSellerOnly) {
    conditions.push('p.is_best_seller = TRUE');
  }
  if (options?.search && options.search.trim()) {
    const term = `%${options.search.trim().toLowerCase()}%`;
    conditions.push(
      `(LOWER(p.name) LIKE $${idx} OR LOWER(p.description) LIKE $${idx + 1} OR LOWER(COALESCE(c.name, '')) LIKE $${idx + 2})`,
    );
    params.push(term, term, term);
    idx += 3;
  }

  const sql = `
    SELECT p.*, c.name AS category_name, c.slug AS category_slug,
      COALESCE((SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id AND pr.is_published = TRUE), 0) AS review_count,
      COALESCE((SELECT AVG(pr.rating) FROM product_reviews pr WHERE pr.product_id = p.id AND pr.is_published = TRUE), 0) AS avg_rating
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY p.created_at DESC, p.id DESC
  `;

  const [prodRes, imgRes, varRes] = await Promise.all([
    pool.query(sql, params),
    pool.query('SELECT * FROM product_images ORDER BY sort_order ASC, id ASC'),
    pool.query('SELECT * FROM product_variants ORDER BY id ASC'),
  ]);

  const imgMap = new Map<number, ProductImage[]>();
  for (const ir of imgRes.rows) {
    const pid = Number(ir.product_id);
    const list = imgMap.get(pid) || [];
    list.push({
      id: Number(ir.id),
      productId: pid,
      imageUrl: String(ir.image_url),
      altText: String(ir.alt_text || ''),
      sortOrder: Number(ir.sort_order || 0),
    });
    imgMap.set(pid, list);
  }

  const varMap = new Map<number, ProductVariant[]>();
  for (const vr of varRes.rows) {
    const pid = Number(vr.product_id);
    const list = varMap.get(pid) || [];
    list.push({
      id: Number(vr.id),
      productId: pid,
      label: String(vr.label),
      size: String(vr.size || ''),
      color: String(vr.color || ''),
      colorHex: String(vr.color_hex || ''),
      priceOverride: vr.price_override !== null ? Number(vr.price_override) : null,
      stockQuantity: Number(vr.stock_quantity || 0),
      sku: String(vr.sku || ''),
    });
    varMap.set(pid, list);
  }

  const nowMs = Date.now();
  const mapped: Product[] = prodRes.rows.map((r) => {
    const id = Number(r.id);
    const categoryId = r.category_id !== null ? Number(r.category_id) : null;
    const sellingPrice = Number(r.selling_price || 0);
    const originalPrice = r.original_price !== null ? Number(r.original_price) : null;
    const pricing = computeEffectiveProductPrice(
      { id, categoryId, sellingPrice, originalPrice },
      sales,
      nowMs,
    );

    return {
      id,
      name: String(r.name),
      slug: String(r.slug),
      description: String(r.description || ''),
      sellingPrice,
      originalPrice,
      mainImage: String(r.main_image || ''),
      images: imgMap.get(id) || [],
      categoryId,
      categoryName: r.category_name ? String(r.category_name) : 'Other Products',
      categorySlug: r.category_slug ? String(r.category_slug) : 'other-products',
      stockQuantity: Number(r.stock_quantity || 0),
      sizes: parseJsonField<string[]>(r.sizes_json, []),
      colors: parseJsonField<string[]>(r.colors_json, []),
      variants: varMap.get(id) || [],
      isFeatured: Boolean(r.is_featured),
      isBestSeller: Boolean(r.is_best_seller),
      isPublished: Boolean(r.is_published),
      isDemo: Boolean(r.is_demo),
      reviewCount: Number(r.review_count || 0),
      averageRating: Number(r.avg_rating || 0),
      createdAt: toIsoString(r.created_at),
      effectivePrice: pricing.effectivePrice,
      compareAtPrice: pricing.compareAtPrice,
      discountPercent: pricing.discountPercent,
      activeSaleBadge: pricing.activeSaleBadge,
      activeSaleName: pricing.activeSaleName,
      activeSaleEndDate: pricing.activeSaleEndDate,
    };
  });

  if (options?.dealsOnly) {
    return mapped.filter((p) => p.discountPercent > 0 || p.activeSaleBadge !== null);
  }
  return mapped;
}

export async function getProductBySlug(
  pool: DbPoolLike,
  slug: string,
  onlyPublished = true,
): Promise<Product | null> {
  const all = await getProducts(pool, { onlyPublished });
  return all.find((p) => p.slug === slug) || null;
}

export async function getHeroSlides(pool: DbPoolLike, onlyEnabled = false): Promise<HeroSlide[]> {
  const sql = onlyEnabled
    ? 'SELECT * FROM hero_slides WHERE is_enabled = TRUE ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM hero_slides ORDER BY sort_order ASC, id ASC';
  const res = await pool.query(sql);
  return res.rows.map((r) => ({
    id: Number(r.id),
    headline: String(r.headline),
    description: String(r.description || ''),
    imageUrl: String(r.image_url || ''),
    buttonText: String(r.button_text || 'Shop Now'),
    buttonLink: String(r.button_link || '/shop'),
    sortOrder: Number(r.sort_order || 0),
    isEnabled: Boolean(r.is_enabled),
  }));
}

export async function getHomepageSections(
  pool: DbPoolLike,
  onlyEnabled = false,
): Promise<HomepageSection[]> {
  const sql = onlyEnabled
    ? 'SELECT * FROM homepage_sections WHERE is_enabled = TRUE ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM homepage_sections ORDER BY sort_order ASC, id ASC';
  const res = await pool.query(sql);
  return res.rows.map((r) => ({
    id: Number(r.id),
    sectionKey: String(r.section_key),
    title: String(r.title),
    subtitle: String(r.subtitle || ''),
    isEnabled: Boolean(r.is_enabled),
    sortOrder: Number(r.sort_order || 0),
    maxItems: Number(r.max_items || 8),
    selectedProductIds: parseJsonField<number[]>(r.selected_product_ids_json, []),
  }));
}

export async function getPromotionalBanners(
  pool: DbPoolLike,
  onlyActive = false,
): Promise<PromotionalBanner[]> {
  const sql = onlyActive
    ? 'SELECT * FROM promotional_banners WHERE is_active = TRUE ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM promotional_banners ORDER BY sort_order ASC, id ASC';
  const res = await pool.query(sql);
  return res.rows.map((r) => ({
    id: Number(r.id),
    title: String(r.title),
    description: String(r.description || ''),
    imageUrl: String(r.image_url || ''),
    buttonText: String(r.button_text || 'Explore Offers'),
    buttonLink: String(r.button_link || '/deals'),
    position: String(r.position || 'mid-page'),
    backgroundColor: String(r.background_color || '#F5F6F8'),
    textColor: String(r.text_color || '#111827'),
    isActive: Boolean(r.is_active),
    sortOrder: Number(r.sort_order || 0),
  }));
}

export async function getWebsitePages(
  pool: DbPoolLike,
  onlyPublished = false,
): Promise<WebsitePage[]> {
  const sql = onlyPublished
    ? 'SELECT * FROM website_pages WHERE is_published = TRUE ORDER BY id ASC'
    : 'SELECT * FROM website_pages ORDER BY id ASC';
  const res = await pool.query(sql);
  return res.rows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug),
    title: String(r.title),
    content: String(r.content || ''),
    isPublished: Boolean(r.is_published),
    showInFooter: Boolean(r.show_in_footer),
    updatedAt: toIsoString(r.updated_at),
  }));
}

export async function getOrders(pool: DbPoolLike): Promise<Order[]> {
  const [ordersRes, itemsRes] = await Promise.all([
    pool.query('SELECT * FROM orders ORDER BY id DESC'),
    pool.query('SELECT * FROM order_items ORDER BY id ASC'),
  ]);

  const itemsMap = new Map<number, OrderItem[]>();
  for (const ir of itemsRes.rows) {
    const oid = Number(ir.order_id);
    const list = itemsMap.get(oid) || [];
    list.push({
      id: Number(ir.id),
      orderId: oid,
      productId: ir.product_id !== null ? Number(ir.product_id) : null,
      productName: String(ir.product_name),
      productSlug: String(ir.product_slug || ''),
      productImage: String(ir.product_image || ''),
      variantLabel: String(ir.variant_label || ''),
      unitPrice: Number(ir.unit_price || 0),
      quantity: Number(ir.quantity || 1),
      lineTotal: Number(ir.line_total || 0),
    });
    itemsMap.set(oid, list);
  }

  return ordersRes.rows.map((r) => ({
    id: Number(r.id),
    orderNumber: String(r.order_number),
    customerName: String(r.customer_name),
    customerPhone: String(r.customer_phone),
    customerEmail: String(r.customer_email || ''),
    deliveryAddress: String(r.delivery_address),
    city: String(r.city || ''),
    notes: String(r.notes || ''),
    totalAmount: Number(r.total_amount || 0),
    status: String(r.status) as Order['status'],
    items: itemsMap.get(Number(r.id)) || [],
    createdAt: toIsoString(r.created_at),
    updatedAt: toIsoString(r.updated_at),
  }));
}

export async function getCustomers(pool: DbPoolLike): Promise<CustomerRecord[]> {
  const res = await pool.query(
    `SELECT c.id, c.name, c.phone, c.email, c.city, c.address, c.created_at, c.updated_at,
       COUNT(o.id) AS order_count,
       COALESCE(SUM(CASE WHEN o.status != 'Cancelled' THEN o.total_amount ELSE 0 END), 0) AS total_spent,
       MAX(o.created_at) AS last_order_at
     FROM customers c
     LEFT JOIN orders o ON o.customer_id = c.id
     GROUP BY c.id
     ORDER BY c.updated_at DESC`,
  );

  return res.rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    phone: String(r.phone),
    email: String(r.email || ''),
    city: String(r.city || ''),
    address: String(r.address || ''),
    orderCount: Number(r.order_count || 0),
    totalSpent: Number(r.total_spent || 0),
    lastOrderAt: r.last_order_at ? toIsoString(r.last_order_at) : toIsoString(r.created_at),
  }));
}

export async function getNewsletterSubscribers(pool: DbPoolLike): Promise<NewsletterSubscriber[]> {
  const res = await pool.query('SELECT * FROM newsletter_subscribers ORDER BY id DESC');
  return res.rows.map((r) => ({
    id: Number(r.id),
    email: String(r.email),
    createdAt: toIsoString(r.created_at),
  }));
}

export interface StoreBackupPayload {
  exportedAt?: string;
  store?: Partial<StoreSettings>;
  categories?: Category[];
  products?: Product[];
  sales?: Sale[];
  heroSlides?: HeroSlide[];
  homepageSections?: HomepageSection[];
  promotionalBanners?: PromotionalBanner[];
  websitePages?: WebsitePage[];
  orders?: Order[];
  customers?: CustomerRecord[];
  newsletterSubscribers?: NewsletterSubscriber[];
}

export async function buildStoreBackup(
  pool: DbPoolLike,
  includeOrders = true,
): Promise<StoreBackupPayload> {
  const [
    store,
    categories,
    products,
    sales,
    heroSlides,
    homepageSections,
    promotionalBanners,
    websitePages,
  ] = await Promise.all([
    getStoreSettings(pool),
    getCategories(pool, false),
    getProducts(pool, { onlyPublished: false }),
    getSales(pool),
    getHeroSlides(pool, false),
    getHomepageSections(pool, false),
    getPromotionalBanners(pool, false),
    getWebsitePages(pool, false),
  ]);

  const payload: StoreBackupPayload = {
    exportedAt: new Date().toISOString(),
    store,
    categories,
    products,
    sales,
    heroSlides,
    homepageSections,
    promotionalBanners,
    websitePages,
  };

  if (includeOrders) {
    const [orders, customers, newsletterSubscribers] = await Promise.all([
      getOrders(pool),
      getCustomers(pool),
      getNewsletterSubscribers(pool),
    ]);
    payload.orders = orders;
    payload.customers = customers;
    payload.newsletterSubscribers = newsletterSubscribers;
  }

  return payload;
}

/**
 * Safely imports a store backup JSON payload inside a single transaction.
 * Default mode is `merge` (never deletes existing production records).
 * `replace` mode is available only when explicitly confirmed for clean migrations.
 */
export async function importStoreBackup(
  pool: DbPoolLike,
  backup: StoreBackupPayload,
  mode: 'merge' | 'replace' = 'merge',
): Promise<{
  categoriesImported: number;
  productsImported: number;
  salesImported: number;
  ordersImported: number;
}> {
  if (!backup || typeof backup !== 'object') {
    throw new Error('Invalid backup JSON payload.');
  }

  let categoriesImported = 0;
  let productsImported = 0;
  let salesImported = 0;
  let ordersImported = 0;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (mode === 'replace') {
      await client.query('DELETE FROM order_items');
      await client.query('DELETE FROM orders');
      await client.query('DELETE FROM customers');
      await client.query('DELETE FROM sale_products');
      await client.query('DELETE FROM sales');
      await client.query('DELETE FROM product_variants');
      await client.query('DELETE FROM product_images');
      await client.query('DELETE FROM product_reviews');
      await client.query('DELETE FROM products');
      await client.query('DELETE FROM categories');
      await client.query('DELETE FROM hero_slides');
      await client.query('DELETE FROM homepage_sections');
      await client.query('DELETE FROM promotional_banners');
      await client.query('DELETE FROM website_pages');
      await client.query('DELETE FROM newsletter_subscribers');
    }

    if (backup.store && typeof backup.store === 'object') {
      for (const [key, val] of Object.entries(backup.store)) {
        if (val === undefined || !(key in DEFAULT_STORE_SETTINGS)) continue;
        const serialized = typeof val === 'string' ? val : JSON.stringify(val);
        await client.query(
          mode === 'replace'
            ? `INSERT INTO store_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`
            : `INSERT INTO store_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
          [key, serialized],
        );
      }
    }

    const catSlugToId = new Map<string, number>();
    const existingCats = await client.query<{ id: number; slug: string }>(
      'SELECT id, slug FROM categories',
    );
    for (const c of existingCats.rows) {
      catSlugToId.set(String(c.slug), Number(c.id));
    }

    const oldCatIdToNewId = new Map<number, number>();
    for (const cat of backup.categories || []) {
      const slug = slugify(cat.slug || cat.name) || 'category';
      let newId = catSlugToId.get(slug);
      if (!newId) {
        const ins = await client.query<{ id: number }>(
          `INSERT INTO categories (name, slug, description, icon, image_url, sort_order, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [
            cat.name,
            slug,
            cat.description || '',
            cat.icon || 'Package',
            cat.imageUrl || '',
            Number(cat.sortOrder || 0),
            cat.isActive !== false,
          ],
        );
        newId = Number(ins.rows[0].id);
        catSlugToId.set(slug, newId);
        categoriesImported += 1;
      }
      if (cat.id) oldCatIdToNewId.set(Number(cat.id), newId);
    }

    const oldProdIdToNewId = new Map<number, number>();
    for (const prod of backup.products || []) {
      const slug = slugify(prod.slug || prod.name) || 'product';
      const existing = await client.query<{ id: number }>(
        'SELECT id FROM products WHERE slug = $1',
        [slug],
      );
      let newProdId: number;
      if (existing.rows.length > 0) {
        newProdId = Number(existing.rows[0].id);
      } else {
        const mappedCatId =
          prod.categoryId && oldCatIdToNewId.has(Number(prod.categoryId))
            ? oldCatIdToNewId.get(Number(prod.categoryId))!
            : prod.categorySlug && catSlugToId.has(prod.categorySlug)
              ? catSlugToId.get(prod.categorySlug)!
              : null;

        const ins = await client.query<{ id: number }>(
          `INSERT INTO products (name, slug, description, selling_price, original_price, main_image, category_id, stock_quantity, sizes_json, colors_json, is_featured, is_best_seller, is_published, is_demo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, $14)
           RETURNING id`,
          [
            prod.name,
            slug,
            prod.description || '',
            Number(prod.sellingPrice || 0),
            prod.originalPrice ?? null,
            prod.mainImage || '',
            mappedCatId,
            Number(prod.stockQuantity || 0),
            JSON.stringify(prod.sizes || []),
            JSON.stringify(prod.colors || []),
            Boolean(prod.isFeatured),
            Boolean(prod.isBestSeller),
            prod.isPublished !== false,
            Boolean(prod.isDemo),
          ],
        );
        newProdId = Number(ins.rows[0].id);
        productsImported += 1;

        for (const img of prod.images || []) {
          await client.query(
            `INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES ($1, $2, $3, $4)`,
            [newProdId, img.imageUrl, img.altText || prod.name, Number(img.sortOrder || 0)],
          );
        }

        for (const v of prod.variants || []) {
          await client.query(
            `INSERT INTO product_variants (product_id, label, size, color, color_hex, price_override, stock_quantity, sku)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              newProdId,
              v.label,
              v.size || '',
              v.color || '',
              v.colorHex || '',
              v.priceOverride ?? null,
              Number(v.stockQuantity || 0),
              v.sku || '',
            ],
          );
        }
      }
      if (prod.id) oldProdIdToNewId.set(Number(prod.id), newProdId);
    }

    for (const sale of backup.sales || []) {
      const exists = await client.query<{ id: number }>(
        'SELECT id FROM sales WHERE name = $1 AND discount_value = $2',
        [sale.name, Number(sale.discountValue || 0)],
      );
      if (exists.rows.length > 0) continue;

      const mappedCategories = (sale.categoryIds || []).map(
        (cid) => oldCatIdToNewId.get(Number(cid)) ?? Number(cid),
      );
      const ins = await client.query<{ id: number }>(
        `INSERT INTO sales (name, badge_text, discount_type, discount_value, scope, category_ids_json, start_date, end_date, is_active, show_banner, banner_heading, banner_description, show_countdown)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id`,
        [
          sale.name,
          sale.badgeText || 'SALE',
          sale.discountType === 'fixed' ? 'fixed' : 'percentage',
          Number(sale.discountValue || 0),
          sale.scope || 'products',
          JSON.stringify(mappedCategories),
          sale.startDate || null,
          sale.endDate || null,
          sale.isActive !== false,
          Boolean(sale.showBanner),
          sale.bannerHeading || '',
          sale.bannerDescription || '',
          Boolean(sale.showCountdown),
        ],
      );
      const saleId = Number(ins.rows[0].id);
      salesImported += 1;

      for (const oldPid of sale.productIds || []) {
        const newPid = oldProdIdToNewId.get(Number(oldPid));
        if (newPid) {
          await client.query(
            `INSERT INTO sale_products (sale_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [saleId, newPid],
          );
        }
      }
    }

    if (mode === 'replace') {
      for (const slide of backup.heroSlides || []) {
        await client.query(
          `INSERT INTO hero_slides (headline, description, image_url, button_text, button_link, sort_order, is_enabled)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            slide.headline,
            slide.description || '',
            slide.imageUrl || '',
            slide.buttonText || 'Shop Now',
            slide.buttonLink || '/shop',
            Number(slide.sortOrder || 0),
            slide.isEnabled !== false,
          ],
        );
      }

      for (const banner of backup.promotionalBanners || []) {
        await client.query(
          `INSERT INTO promotional_banners (title, description, image_url, button_text, button_link, position, background_color, text_color, is_active, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            banner.title,
            banner.description || '',
            banner.imageUrl || '',
            banner.buttonText || 'Explore',
            banner.buttonLink || '/shop',
            banner.position || 'mid-page',
            banner.backgroundColor || '#F5F6F8',
            banner.textColor || '#111827',
            banner.isActive !== false,
            Number(banner.sortOrder || 0),
          ],
        );
      }
    }

    for (const sec of backup.homepageSections || []) {
      const remappedIds = (sec.selectedProductIds || []).map(
        (pid) => oldProdIdToNewId.get(Number(pid)) ?? Number(pid),
      );
      await client.query(
        `INSERT INTO homepage_sections (section_key, title, subtitle, is_enabled, sort_order, max_items, selected_product_ids_json)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
         ON CONFLICT (section_key) DO UPDATE SET
           title = EXCLUDED.title,
           subtitle = EXCLUDED.subtitle,
           is_enabled = EXCLUDED.is_enabled,
           sort_order = EXCLUDED.sort_order,
           max_items = EXCLUDED.max_items,
           selected_product_ids_json = EXCLUDED.selected_product_ids_json`,
        [
          sec.sectionKey,
          sec.title,
          sec.subtitle || '',
          sec.isEnabled !== false,
          Number(sec.sortOrder || 0),
          Number(sec.maxItems || 8),
          JSON.stringify(remappedIds),
        ],
      );
    }

    for (const pg of backup.websitePages || []) {
      await client.query(
        `INSERT INTO website_pages (slug, title, content, is_published, show_in_footer)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slug) DO UPDATE SET
           title = EXCLUDED.title,
           content = EXCLUDED.content,
           is_published = EXCLUDED.is_published,
           show_in_footer = EXCLUDED.show_in_footer,
           updated_at = NOW()`,
        [pg.slug, pg.title, pg.content || '', pg.isPublished !== false, pg.showInFooter !== false],
      );
    }

    for (const cust of backup.customers || []) {
      await client.query(
        `INSERT INTO customers (name, phone, email, city, address)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (phone) DO NOTHING`,
        [cust.name, cust.phone, cust.email || '', cust.city || '', cust.address || ''],
      );
    }

    for (const ord of backup.orders || []) {
      const existingOrd = await client.query<{ id: number }>(
        'SELECT id FROM orders WHERE order_number = $1',
        [ord.orderNumber],
      );
      if (existingOrd.rows.length > 0) continue;

      const custRes = await client.query<{ id: number }>(
        `INSERT INTO customers (name, phone, email, city, address)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (phone) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [
          ord.customerName,
          ord.customerPhone,
          ord.customerEmail || '',
          ord.city || '',
          ord.deliveryAddress || '',
        ],
      );
      const custId = Number(custRes.rows[0].id);
      const insOrd = await client.query<{ id: number }>(
        `INSERT INTO orders (order_number, customer_id, customer_name, customer_phone, customer_email, delivery_address, city, notes, total_amount, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          ord.orderNumber,
          custId,
          ord.customerName,
          ord.customerPhone,
          ord.customerEmail || '',
          ord.deliveryAddress,
          ord.city || '',
          ord.notes || '',
          Number(ord.totalAmount || 0),
          ord.status || 'Pending',
        ],
      );
      const newOrderId = Number(insOrd.rows[0].id);
      ordersImported += 1;

      for (const item of ord.items || []) {
        const mappedProdId = item.productId
          ? (oldProdIdToNewId.get(Number(item.productId)) ?? null)
          : null;
        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_name, product_slug, product_image, variant_label, unit_price, quantity, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            newOrderId,
            mappedProdId,
            item.productName,
            item.productSlug || '',
            item.productImage || '',
            item.variantLabel || '',
            Number(item.unitPrice || 0),
            Number(item.quantity || 1),
            Number(item.lineTotal || 0),
          ],
        );
      }
    }

    for (const sub of backup.newsletterSubscribers || []) {
      await client.query(
        `INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING`,
        [String(sub.email || '').trim().toLowerCase()],
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release?.();
  }

  return {
    categoriesImported,
    productsImported,
    salesImported,
    ordersImported,
  };
}
