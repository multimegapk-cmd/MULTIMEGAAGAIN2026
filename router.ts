import crypto from 'node:crypto';
import { isSaleCurrentlyActive } from '../src/lib/pricing.ts';
import type { OrderStatus } from '../src/types/store.ts';
import {
  authenticateAdminCredentials,
  authorizeAdminRequest,
  checkAuthRateLimit,
  createInitialAdmin,
  createSessionToken,
  getAdminAuthStatus,
  hashPassword,
  verifyPassword,
} from './auth.ts';
import {
  buildStoreBackup,
  createPerRequestPool,
  ensureDatabaseReady,
  getCategories,
  getCustomers,
  getHeroSlides,
  getHomepageSections,
  getNewsletterSubscribers,
  getOrders,
  getProductBySlug,
  getProducts,
  getPromotionalBanners,
  getSales,
  getStoreSettings,
  getWebsitePages,
  importStoreBackup,
  makeUniqueSlug,
  updateStoreSettings,
  type DbPoolLike,
  type StoreBackupPayload,
} from './db.ts';
import { getEnvVar, getMergedEnv, type EnvMap } from './env.ts';
import { createStorageAdapter } from './storage/factory.ts';
import type { CloudflareR2BucketLike } from './storage/r2BindingAdapter.ts';
import { isValidMediaKey, validateUploadedImage } from './storage/validation.ts';

export interface RequestRuntimeContext {
  clientIp?: string;
  env?: EnvMap;
  perRequestDb?: boolean;
  r2Bucket?: CloudflareR2BucketLike;
  onCleanup?: (cleanupPromise: Promise<void>) => void;
}

const VALID_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(extraHeaders || {}),
    },
  });
}

function getClientIp(req: Request, ctx?: RequestRuntimeContext): string {
  if (ctx?.clientIp) return ctx.clientIp;
  const fwd =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-nf-client-connection-ip') ||
    req.headers.get('x-forwarded-for') ||
    req.headers.get('x-real-ip');
  if (fwd) return fwd.split(',')[0].trim();
  return 'unknown';
}

function isValidHttpUrl(value: string): boolean {
  if (!value.trim()) return true;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidRelativeOrHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return isValidHttpUrl(trimmed);
}

function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const data = await req.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function normalizeRoutePath(pathname: string): { kind: 'media' | 'api' | 'other'; sub: string } {
  let clean = pathname;
  if (clean.startsWith('/.netlify/functions/app')) {
    clean = clean.slice('/.netlify/functions/app'.length) || '/';
  }

  if (clean.startsWith('/media/')) {
    return { kind: 'media', sub: clean.slice('/media/'.length).replace(/^\/+/, '') };
  }
  if (clean.startsWith('/api')) {
    let sub = clean.slice('/api'.length);
    if (!sub.startsWith('/')) sub = `/${sub}`;
    return { kind: 'api', sub: sub.replace(/\/+$/, '') || '/' };
  }
  return { kind: 'other', sub: clean };
}

export async function handlePortableRequest(
  req: Request,
  ctx?: RequestRuntimeContext,
): Promise<Response> {
  const url = new URL(req.url);
  const parsedPath = normalizeRoutePath(url.pathname);
  const method = req.method.toUpperCase();
  const env = getMergedEnv(ctx?.env);

  if (parsedPath.kind === 'other') {
    return json({ error: 'Endpoint not found.' }, 404);
  }

  // ==========================================
  // MEDIA FAST PATH (/media/:key) FOR R2 / S3
  // Avoids opening Neon PostgreSQL connections on image reads when STORAGE_PROVIDER != 'postgres'
  // ==========================================
  const activeStorageProvider = (getEnvVar('STORAGE_PROVIDER', env) || 'postgres')
    .trim()
    .toLowerCase();

  if (parsedPath.kind === 'media') {
    if (method !== 'GET' && method !== 'HEAD') {
      return json({ error: 'Method not allowed.' }, 405);
    }
    const key = parsedPath.sub;
    if (!isValidMediaKey(key)) {
      return json({ error: 'Media asset not found.' }, 404);
    }
    if (activeStorageProvider !== 'postgres') {
      try {
        const storage = createStorageAdapter({
          env,
          r2Bucket: ctx?.r2Bucket,
        });
        const obj = await storage.getObject(key);
        if (!obj) {
          return json({ error: 'Media asset not found.' }, 404);
        }
        return new Response(method === 'HEAD' ? null : obj.data, {
          status: 200,
          headers: {
            'Content-Type': obj.contentType,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Unable to retrieve media asset.' },
          500,
        );
      }
    }
  }

  const usePerRequestDb =
    Boolean(ctx?.perRequestDb) || getEnvVar('DB_PER_REQUEST_CLIENT', env) === 'true';

  let pool: DbPoolLike;
  let perRequestCreated = false;
  try {
    if (usePerRequestDb) {
      pool = await createPerRequestPool(env);
      perRequestCreated = true;
      await ensureDatabaseReady(pool, env);
    } else {
      pool = await ensureDatabaseReady(undefined, env);
    }
  } catch (err) {
    return json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Database initialization failed. Check PostgreSQL DATABASE_URL environment variable.',
      },
      500,
    );
  }

  const cleanupDb = () => {
    if (!perRequestCreated) return;
    const p = pool.end().catch(() => {});
    if (ctx?.onCleanup) {
      ctx.onCleanup(p);
    }
  };

  try {
    // ==========================================
    // POSTGRES MEDIA FALLBACK (/media/:key when STORAGE_PROVIDER='postgres')
    // ==========================================
    if (parsedPath.kind === 'media') {
      const key = parsedPath.sub;
      const storage = createStorageAdapter({
        pool,
        env,
        r2Bucket: ctx?.r2Bucket,
      });
      const obj = await storage.getObject(key);
      if (!obj) {
        return json({ error: 'Media asset not found.' }, 404);
      }
      return new Response(method === 'HEAD' ? null : obj.data, {
        status: 200,
        headers: {
          'Content-Type': obj.contentType,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    const route = parsedPath.sub;

    // Health check endpoint for Render/Railway/load balancers
    if (method === 'GET' && route === '/health') {
      await pool.query('SELECT 1');
      return json({ ok: true, status: 'healthy' });
    }

    // ==========================================
    // PUBLIC STOREFRONT ENDPOINTS
    // ==========================================

    if (method === 'GET' && route === '/public/bootstrap') {
      const [settings, categories, heroSlides, sections, banners, allSales, pages] =
        await Promise.all([
          getStoreSettings(pool),
          getCategories(pool, true),
          getHeroSlides(pool, true),
          getHomepageSections(pool, true),
          getPromotionalBanners(pool, true),
          getSales(pool),
          getWebsitePages(pool, true),
        ]);

      const activeSales = allSales.filter((s) => isSaleCurrentlyActive(s));
      return json({
        settings,
        categories,
        heroSlides,
        sections,
        banners,
        activeSales,
        pages,
      });
    }

    if (method === 'GET' && route === '/public/products') {
      const sp = url.searchParams;
      const products = await getProducts(pool, {
        onlyPublished: true,
        categorySlug: sp.get('category') || undefined,
        search: sp.get('q') || undefined,
        featuredOnly: sp.get('featured') === '1' || sp.get('featured') === 'true',
        bestSellerOnly: sp.get('bestSeller') === '1' || sp.get('bestSeller') === 'true',
        dealsOnly: sp.get('deals') === '1' || sp.get('deals') === 'true',
      });
      return json({ products });
    }

    if (method === 'GET' && route.startsWith('/public/products/')) {
      const slug = decodeURIComponent(route.slice('/public/products/'.length));
      if (!slug || slug.includes('/')) {
        return json({ error: 'Product not found.' }, 404);
      }
      const product = await getProductBySlug(pool, slug, true);
      if (!product) {
        return json({ error: 'Product not found.' }, 404);
      }

      const [relatedAll, reviewRes] = await Promise.all([
        getProducts(pool, {
          onlyPublished: true,
          categorySlug: product.categorySlug,
        }),
        pool.query<{
          id: number;
          customer_name: string;
          rating: number;
          comment: string;
          is_verified: boolean;
          created_at: Date;
        }>(
          `SELECT id, customer_name, rating, comment, is_verified, created_at
           FROM product_reviews
           WHERE product_id = $1 AND is_published = TRUE
           ORDER BY created_at DESC LIMIT 25`,
          [product.id],
        ),
      ]);

      const relatedProducts = relatedAll.filter((p) => p.id !== product.id).slice(0, 4);
      return json({
        product,
        relatedProducts,
        reviews: reviewRes.rows.map((r) => ({
          id: Number(r.id),
          customerName: String(r.customer_name),
          rating: Number(r.rating),
          comment: String(r.comment || ''),
          isVerified: Boolean(r.is_verified),
          createdAt:
            r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
        })),
      });
    }

    if (
      method === 'POST' &&
      route.startsWith('/public/products/') &&
      route.endsWith('/reviews')
    ) {
      const slug = decodeURIComponent(
        route.slice('/public/products/'.length, -'/reviews'.length),
      );
      const product = await getProductBySlug(pool, slug, true);
      if (!product) {
        return json({ error: 'Product not found.' }, 404);
      }
      const body = await parseJsonBody(req);
      const customerName = String(body.customerName || '').trim();
      const comment = String(body.comment || '').trim();
      const rating = Math.floor(Number(body.rating) || 0);
      if (customerName.length < 2) {
        return json({ error: 'Please enter your name.' }, 400);
      }
      if (rating < 1 || rating > 5) {
        return json({ error: 'Rating must be between 1 and 5.' }, 400);
      }
      await pool.query(
        `INSERT INTO product_reviews (product_id, customer_name, rating, comment, is_verified, is_published)
         VALUES ($1, $2, $3, $4, FALSE, TRUE)`,
        [product.id, customerName.slice(0, 80), rating, comment.slice(0, 1000)],
      );
      return json({ ok: true }, 201);
    }

    if (method === 'GET' && route.startsWith('/public/pages/')) {
      const slug = decodeURIComponent(route.slice('/public/pages/'.length));
      const pages = await getWebsitePages(pool, true);
      const page = pages.find((p) => p.slug === slug);
      if (!page) {
        return json({ error: 'Page not found.' }, 404);
      }
      return json({ page });
    }

    if (method === 'POST' && route === '/public/newsletter') {
      const body = await parseJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: 'Please enter a valid email address.' }, 400);
      }
      await pool.query(
        `INSERT INTO newsletter_subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING`,
        [email],
      );
      return json({ ok: true, message: 'Thank you for subscribing to MULTI MEGA updates.' });
    }

    if (method === 'POST' && route === '/public/orders') {
      const body = await parseJsonBody(req);
      const customerName = String(body.customerName || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      const customerEmail = String(body.customerEmail || '').trim();
      const deliveryAddress = String(body.deliveryAddress || '').trim();
      const city = String(body.city || '').trim();
      const notes = String(body.notes || '').trim();
      const rawItems = Array.isArray(body.items) ? body.items : [];

      if (customerName.length < 2) {
        return json({ error: 'Please enter your full name.' }, 400);
      }
      if (customerPhone.replace(/[^\d]/g, '').length < 7) {
        return json({ error: 'Please enter a valid contact phone number.' }, 400);
      }
      if (deliveryAddress.length < 5) {
        return json({ error: 'Please enter your delivery address.' }, 400);
      }
      if (rawItems.length === 0) {
        return json({ error: 'Your shopping bag is empty.' }, 400);
      }

      const publishedProducts = await getProducts(pool, { onlyPublished: true });
      const productMap = new Map(publishedProducts.map((p) => [p.id, p]));
      const settings = await getStoreSettings(pool);

      const verifiedItems: {
        productId: number;
        productName: string;
        productSlug: string;
        productImage: string;
        variantLabel: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }[] = [];

      for (const item of rawItems) {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const pid = Number(rec.productId);
        const qty = Math.floor(Number(rec.quantity));
        const variantLabel = String(rec.variantLabel || '').slice(0, 120);
        const prod = productMap.get(pid);
        if (!prod) {
          return json(
            { error: 'One or more products in your bag are no longer available.' },
            400,
          );
        }
        if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
          return json({ error: `Invalid quantity for ${prod.name}.` }, 400);
        }
        if (prod.stockQuantity < qty) {
          return json(
            { error: `Only ${prod.stockQuantity} unit(s) of ${prod.name} are currently available.` },
            400,
          );
        }
        const unitPrice = prod.effectivePrice;
        verifiedItems.push({
          productId: prod.id,
          productName: prod.name,
          productSlug: prod.slug,
          productImage: prod.mainImage,
          variantLabel,
          unitPrice,
          quantity: qty,
          lineTotal: unitPrice * qty,
        });
      }

      const totalAmount = verifiedItems.reduce((sum, i) => sum + i.lineTotal, 0);
      const prefix =
        (settings.orderPrefix || 'MM').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'MM';

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        for (const item of verifiedItems) {
          const upd = await client.query(
            `UPDATE products
             SET stock_quantity = stock_quantity - $1, updated_at = NOW()
             WHERE id = $2 AND stock_quantity >= $1 AND is_published = TRUE
             RETURNING id`,
            [item.quantity, item.productId],
          );
          if (upd.rows.length === 0) {
            throw new Error(`Insufficient stock for ${item.productName}.`);
          }
        }

        const cleanPhone = customerPhone.trim();
        const custRes = await client.query<{ id: number }>(
          `INSERT INTO customers (name, phone, email, city, address)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (phone) DO UPDATE SET
             name = EXCLUDED.name,
             email = CASE WHEN EXCLUDED.email != '' THEN EXCLUDED.email ELSE customers.email END,
             city = CASE WHEN EXCLUDED.city != '' THEN EXCLUDED.city ELSE customers.city END,
             address = EXCLUDED.address,
             updated_at = NOW()
           RETURNING id`,
          [customerName, cleanPhone, customerEmail, city, deliveryAddress],
        );
        const customerId = Number(custRes.rows[0].id);

        const randSuffix = crypto.randomInt(1000, 9999);
        const cntRes = await client.query<{ cnt: string }>('SELECT COUNT(*) AS cnt FROM orders');
        const orderNumber = `${prefix}-${1001 + Number(cntRes.rows[0]?.cnt || 0)}-${randSuffix}`;

        const orderRes = await client.query<{ id: number; created_at: Date }>(
          `INSERT INTO orders (order_number, customer_id, customer_name, customer_phone, customer_email, delivery_address, city, notes, total_amount, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Pending')
           RETURNING id, created_at`,
          [
            orderNumber,
            customerId,
            customerName,
            cleanPhone,
            customerEmail,
            deliveryAddress,
            city,
            notes,
            totalAmount,
          ],
        );
        const orderId = Number(orderRes.rows[0].id);
        const createdAt =
          orderRes.rows[0].created_at instanceof Date
            ? orderRes.rows[0].created_at.toISOString()
            : new Date().toISOString();

        for (const item of verifiedItems) {
          await client.query(
            `INSERT INTO order_items (order_id, product_id, product_name, product_slug, product_image, variant_label, unit_price, quantity, line_total)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              orderId,
              item.productId,
              item.productName,
              item.productSlug,
              item.productImage,
              item.variantLabel,
              item.unitPrice,
              item.quantity,
              item.lineTotal,
            ],
          );
        }

        await client.query('COMMIT');

        return json(
          {
            order: {
              id: orderId,
              orderNumber,
              status: 'Pending',
              totalAmount,
              items: verifiedItems,
              createdAt,
            },
          },
          201,
        );
      } catch (err) {
        await client.query('ROLLBACK');
        return json(
          {
            error:
              err instanceof Error ? err.message : 'Unable to submit order. Please try again.',
          },
          400,
        );
      } finally {
        client.release?.();
      }
    }

    if (method === 'POST' && route === '/public/orders/track') {
      const body = await parseJsonBody(req);
      const orderNumber = String(body.orderNumber || '').trim().toUpperCase();
      const phoneDigits = String(body.phone || '').replace(/[^\d]/g, '');

      if (!orderNumber || phoneDigits.length < 7) {
        return json(
          { error: 'Please provide both your Order Number and Phone Number.' },
          400,
        );
      }

      const ordRes = await pool.query('SELECT * FROM orders WHERE UPPER(order_number) = $1', [
        orderNumber,
      ]);
      const row = ordRes.rows[0];
      if (!row) {
        return json({ error: 'No matching order was found for those details.' }, 404);
      }

      const storedDigits = String(row.customer_phone || '').replace(/[^\d]/g, '');
      if (storedDigits !== phoneDigits && !storedDigits.endsWith(phoneDigits.slice(-9))) {
        return json({ error: 'No matching order was found for those details.' }, 404);
      }

      const itemsRes = await pool.query(
        'SELECT product_name, variant_label, unit_price, quantity, line_total FROM order_items WHERE order_id = $1',
        [Number(row.id)],
      );

      return json({
        order: {
          orderNumber: String(row.order_number),
          status: String(row.status),
          city: String(row.city || ''),
          totalAmount: Number(row.total_amount || 0),
          createdAt:
            row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
          updatedAt:
            row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
          items: itemsRes.rows.map((i) => ({
            productName: String(i.product_name),
            variantLabel: String(i.variant_label || ''),
            unitPrice: Number(i.unit_price || 0),
            quantity: Number(i.quantity || 1),
            lineTotal: Number(i.line_total || 0),
          })),
        },
      });
    }

    // ==========================================
    // ADMIN AUTHENTICATION ROUTES
    // ==========================================

    if (method === 'GET' && route === '/admin/auth/status') {
      try {
        return json(await getAdminAuthStatus(pool, env));
      } catch (err) {
        return json(
          {
            error:
              err instanceof Error
                ? err.message
                : 'Authentication configuration is incomplete.',
          },
          500,
        );
      }
    }

    if (method === 'POST' && route === '/admin/auth/setup') {
      const rl = await checkAuthRateLimit(pool, getClientIp(req, ctx));
      if (!rl.allowed) return json({ error: rl.error }, 429);

      try {
        const body = await parseJsonBody(req);
        const admin = await createInitialAdmin(
          pool,
          String(body.email || ''),
          String(body.password || ''),
          env,
        );
        const token = await createSessionToken(
          {
            adminId: admin.id,
            email: admin.email,
            role: admin.role,
          },
          env,
        );
        return json({ token, admin }, 201);
      } catch (err) {
        return json(
          {
            error:
              err instanceof Error ? err.message : 'Unable to complete administrator setup.',
          },
          400,
        );
      }
    }

    if (method === 'POST' && route === '/admin/auth/login') {
      const rl = await checkAuthRateLimit(pool, getClientIp(req, ctx));
      if (!rl.allowed) return json({ error: rl.error }, 429);

      const body = await parseJsonBody(req);
      const email = String(body.email || '');
      const password = String(body.password || '');
      if (!email || !password) {
        return json({ error: 'Email and password are required.' }, 400);
      }

      const admin = await authenticateAdminCredentials(pool, email, password, env);
      if (!admin) {
        return json({ error: 'Invalid administrator email or password.' }, 401);
      }

      const token = await createSessionToken(
        {
          adminId: admin.id,
          email: admin.email,
          role: admin.role,
        },
        env,
      );
      return json({ token, admin });
    }

    // ==========================================
    // PROTECTED ADMIN ENDPOINTS (Bearer Required)
    // ==========================================

    if (!route.startsWith('/admin')) {
      return json({ error: 'API endpoint not found.' }, 404);
    }

    const auth = await authorizeAdminRequest(req, env);
    if (!auth.ok || !auth.admin) {
      return json({ error: auth.error || 'Unauthorized.' }, auth.status || 401);
    }

    if (method === 'GET' && route === '/admin/auth/me') {
      return json({ admin: auth.admin });
    }

    if (method === 'POST' && route === '/admin/auth/change-password') {
      const body = await parseJsonBody(req);
      const currentPassword = String(body.currentPassword || '');
      const newPassword = String(body.newPassword || '');
      if (newPassword.length < 8) {
        return json({ error: 'New password must be at least 8 characters long.' }, 400);
      }

      if (auth.admin.adminId === 0) {
        return json(
          {
            error:
              'This administrator login is currently managed by the ADMIN_PASSWORD environment variable. Update ADMIN_PASSWORD in your hosting environment settings to change it.',
          },
          400,
        );
      }

      const res = await pool.query<{ id: number; password_hash: string }>(
        'SELECT id, password_hash FROM administrators WHERE id = $1',
        [auth.admin.adminId],
      );
      const row = res.rows[0];
      if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
        return json({ error: 'Current password is incorrect.' }, 400);
      }

      await pool.query(
        'UPDATE administrators SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        [await hashPassword(newPassword), row.id],
      );
      return json({ ok: true, message: 'Administrator password updated.' });
    }

    // --- Portable Image Upload ---
    if (method === 'POST' && route === '/admin/upload') {
      try {
        const formData = await req.formData();
        const fileEntry = formData.get('file');
        if (
          !fileEntry ||
          typeof fileEntry === 'string' ||
          typeof (fileEntry as Blob).arrayBuffer !== 'function'
        ) {
          return json({ error: 'No image file was uploaded.' }, 400);
        }
        const validated = await validateUploadedImage(fileEntry as Blob);
        const storage = createStorageAdapter({
          pool,
          env,
          r2Bucket: ctx?.r2Bucket,
        });
        await storage.putObject(validated.key, validated.data, validated.contentType);
        return json({
          url: `/media/${validated.key}`,
          key: validated.key,
          provider: storage.providerName,
        });
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'File upload failed.' },
          400,
        );
      }
    }

    // --- Admin Overview ---
    if (method === 'GET' && route === '/admin/overview') {
      const [
        products,
        categories,
        sales,
        orders,
        customers,
        subscribers,
        settings,
        heroSlides,
        sections,
        banners,
        pages,
      ] = await Promise.all([
        getProducts(pool, { onlyPublished: false }),
        getCategories(pool, false),
        getSales(pool),
        getOrders(pool),
        getCustomers(pool),
        getNewsletterSubscribers(pool),
        getStoreSettings(pool),
        getHeroSlides(pool, false),
        getHomepageSections(pool, false),
        getPromotionalBanners(pool, false),
        getWebsitePages(pool, false),
      ]);

      return json({
        stats: {
          totalProducts: products.length,
          publishedProducts: products.filter((p) => p.isPublished).length,
          demoProducts: products.filter((p) => p.isDemo).length,
          lowStockProducts: products.filter((p) => p.stockQuantity <= 5).length,
          totalCategories: categories.length,
          activeSales: sales.filter((s) => isSaleCurrentlyActive(s)).length,
          totalOrders: orders.length,
          pendingOrders: orders.filter((o) => o.status === 'Pending').length,
          totalCustomers: customers.length,
          totalSubscribers: subscribers.length,
        },
        products,
        categories,
        sales,
        orders,
        customers,
        subscribers,
        settings,
        heroSlides,
        sections,
        banners,
        pages,
      });
    }

    // --- Products CRUD ---
    if (method === 'GET' && route === '/admin/products') {
      return json({ products: await getProducts(pool, { onlyPublished: false }) });
    }

    if (method === 'POST' && route === '/admin/products') {
      const body = await parseJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'Product name is required.' }, 400);

      const sellingPrice = Math.max(0, Number(body.sellingPrice) || 0);
      const rawOriginal = body.originalPrice;
      const originalPrice =
        rawOriginal !== null && rawOriginal !== undefined && rawOriginal !== ''
          ? Math.max(0, Number(rawOriginal))
          : null;
      const description = String(body.description || '');
      const mainImage = String(body.mainImage || '').trim();
      if (!isValidRelativeOrHttpUrl(mainImage)) {
        return json({ error: 'Invalid main image URL.' }, 400);
      }
      const categoryId = body.categoryId ? Number(body.categoryId) : null;
      const stockQuantity = Math.max(0, Math.floor(Number(body.stockQuantity) || 0));
      const sizes = Array.isArray(body.sizes)
        ? body.sizes.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const colors = Array.isArray(body.colors)
        ? body.colors.map((c) => String(c).trim()).filter(Boolean)
        : [];
      const additionalImages = Array.isArray(body.additionalImages)
        ? body.additionalImages
            .map((u) => String(u).trim())
            .filter((u) => u && isValidRelativeOrHttpUrl(u))
        : [];
      const variants = Array.isArray(body.variants) ? body.variants : [];
      const isFeatured = Boolean(body.isFeatured);
      const isBestSeller = Boolean(body.isBestSeller);
      const isPublished = body.isPublished === false ? false : true;
      const slug = await makeUniqueSlug(pool, 'products', String(body.slug || name));

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const ins = await client.query<{ id: number }>(
          `INSERT INTO products (name, slug, description, selling_price, original_price, main_image, category_id, stock_quantity, sizes_json, colors_json, is_featured, is_best_seller, is_published, is_demo)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12, $13, FALSE)
           RETURNING id`,
          [
            name,
            slug,
            description,
            sellingPrice,
            originalPrice,
            mainImage,
            categoryId,
            stockQuantity,
            JSON.stringify(sizes),
            JSON.stringify(colors),
            isFeatured,
            isBestSeller,
            isPublished,
          ],
        );
        const productId = Number(ins.rows[0].id);

        for (let idx = 0; idx < additionalImages.length; idx++) {
          await client.query(
            `INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES ($1, $2, $3, $4)`,
            [productId, additionalImages[idx], name, idx + 1],
          );
        }

        for (const rawVar of variants) {
          const v = (rawVar && typeof rawVar === 'object' ? rawVar : {}) as Record<string, unknown>;
          if (!String(v.label || '').trim()) continue;
          await client.query(
            `INSERT INTO product_variants (product_id, label, size, color, color_hex, price_override, stock_quantity, sku)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              productId,
              String(v.label).trim(),
              String(v.size || '').trim(),
              String(v.color || '').trim(),
              String(v.colorHex || '').trim(),
              v.priceOverride !== null && v.priceOverride !== undefined && v.priceOverride !== ''
                ? Number(v.priceOverride)
                : null,
              Math.max(0, Math.floor(Number(v.stockQuantity) || 0)),
              String(v.sku || '').trim(),
            ],
          );
        }

        await client.query('COMMIT');
        const created = (await getProducts(pool, { onlyPublished: false })).find(
          (p) => p.id === productId,
        );
        return json({ product: created }, 201);
      } catch (err) {
        await client.query('ROLLBACK');
        return json(
          { error: err instanceof Error ? err.message : 'Failed to create product.' },
          500,
        );
      } finally {
        client.release?.();
      }
    }

    if (method === 'DELETE' && route === '/admin/products/demo/clear') {
      const res = await pool.query('DELETE FROM products WHERE is_demo = TRUE RETURNING id');
      return json({ ok: true, deletedCount: res.rows.length });
    }

    if (route.startsWith('/admin/products/')) {
      const id = Number(route.slice('/admin/products/'.length));
      if (!Number.isInteger(id) || id <= 0) {
        return json({ error: 'Invalid product ID.' }, 400);
      }

      if (method === 'PUT') {
        const exists = await pool.query('SELECT id FROM products WHERE id = $1', [id]);
        if (exists.rows.length === 0) {
          return json({ error: 'Product not found.' }, 404);
        }
        const body = await parseJsonBody(req);
        const name = String(body.name || '').trim();
        if (!name) return json({ error: 'Product name is required.' }, 400);

        const sellingPrice = Math.max(0, Number(body.sellingPrice) || 0);
        const rawOriginal = body.originalPrice;
        const originalPrice =
          rawOriginal !== null && rawOriginal !== undefined && rawOriginal !== ''
            ? Math.max(0, Number(rawOriginal))
            : null;
        const description = String(body.description || '');
        const mainImage = String(body.mainImage || '').trim();
        if (!isValidRelativeOrHttpUrl(mainImage)) {
          return json({ error: 'Invalid main image URL.' }, 400);
        }
        const categoryId = body.categoryId ? Number(body.categoryId) : null;
        const stockQuantity = Math.max(0, Math.floor(Number(body.stockQuantity) || 0));
        const sizes = Array.isArray(body.sizes)
          ? body.sizes.map((s) => String(s).trim()).filter(Boolean)
          : [];
        const colors = Array.isArray(body.colors)
          ? body.colors.map((c) => String(c).trim()).filter(Boolean)
          : [];
        const additionalImages = Array.isArray(body.additionalImages)
          ? body.additionalImages
              .map((u) => String(u).trim())
              .filter((u) => u && isValidRelativeOrHttpUrl(u))
          : [];
        const variants = Array.isArray(body.variants) ? body.variants : [];
        const isFeatured = Boolean(body.isFeatured);
        const isBestSeller = Boolean(body.isBestSeller);
        const isPublished = Boolean(body.isPublished);
        const slug = await makeUniqueSlug(pool, 'products', String(body.slug || name), id);

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query(
            `UPDATE products SET
              name = $1, slug = $2, description = $3, selling_price = $4, original_price = $5,
              main_image = $6, category_id = $7, stock_quantity = $8, sizes_json = $9::jsonb,
              colors_json = $10::jsonb, is_featured = $11, is_best_seller = $12, is_published = $13,
              is_demo = FALSE, updated_at = NOW()
             WHERE id = $14`,
            [
              name,
              slug,
              description,
              sellingPrice,
              originalPrice,
              mainImage,
              categoryId,
              stockQuantity,
              JSON.stringify(sizes),
              JSON.stringify(colors),
              isFeatured,
              isBestSeller,
              isPublished,
              id,
            ],
          );

          await client.query('DELETE FROM product_images WHERE product_id = $1', [id]);
          for (let idx = 0; idx < additionalImages.length; idx++) {
            await client.query(
              `INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES ($1, $2, $3, $4)`,
              [id, additionalImages[idx], name, idx + 1],
            );
          }

          await client.query('DELETE FROM product_variants WHERE product_id = $1', [id]);
          for (const rawVar of variants) {
            const v = (rawVar && typeof rawVar === 'object' ? rawVar : {}) as Record<string, unknown>;
            if (!String(v.label || '').trim()) continue;
            await client.query(
              `INSERT INTO product_variants (product_id, label, size, color, color_hex, price_override, stock_quantity, sku)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                id,
                String(v.label).trim(),
                String(v.size || '').trim(),
                String(v.color || '').trim(),
                String(v.colorHex || '').trim(),
                v.priceOverride !== null && v.priceOverride !== undefined && v.priceOverride !== ''
                  ? Number(v.priceOverride)
                  : null,
                Math.max(0, Math.floor(Number(v.stockQuantity) || 0)),
                String(v.sku || '').trim(),
              ],
            );
          }

          await client.query('COMMIT');
          const updated = (await getProducts(pool, { onlyPublished: false })).find(
            (p) => p.id === id,
          );
          return json({ product: updated });
        } catch (err) {
          await client.query('ROLLBACK');
          return json(
            { error: err instanceof Error ? err.message : 'Failed to update product.' },
            500,
          );
        } finally {
          client.release?.();
        }
      }

      if (method === 'DELETE') {
        await pool.query('DELETE FROM products WHERE id = $1', [id]);
        return json({ ok: true });
      }
    }

    // --- Categories CRUD ---
    if (method === 'GET' && route === '/admin/categories') {
      return json({ categories: await getCategories(pool, false) });
    }

    if (method === 'POST' && route === '/admin/categories') {
      const body = await parseJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'Category name is required.' }, 400);

      const slug = await makeUniqueSlug(pool, 'categories', String(body.slug || name));
      const description = String(body.description || '');
      const icon = String(body.icon || 'Package');
      const imageUrl = String(body.imageUrl || '').trim();
      if (!isValidRelativeOrHttpUrl(imageUrl)) {
        return json({ error: 'Invalid category image URL.' }, 400);
      }
      const sortOrder = Math.floor(Number(body.sortOrder) || 0);
      const isActive = body.isActive === false ? false : true;

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO categories (name, slug, description, icon, image_url, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [name, slug, description, icon, imageUrl, sortOrder, isActive],
      );
      const created = (await getCategories(pool, false)).find(
        (c) => c.id === Number(ins.rows[0].id),
      );
      return json({ category: created }, 201);
    }

    if (route.startsWith('/admin/categories/')) {
      const id = Number(route.slice('/admin/categories/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid category ID.' }, 400);

      if (method === 'PUT') {
        const body = await parseJsonBody(req);
        const name = String(body.name || '').trim();
        if (!name) return json({ error: 'Category name is required.' }, 400);
        const slug = await makeUniqueSlug(pool, 'categories', String(body.slug || name), id);
        const description = String(body.description || '');
        const icon = String(body.icon || 'Package');
        const imageUrl = String(body.imageUrl || '').trim();
        if (!isValidRelativeOrHttpUrl(imageUrl)) {
          return json({ error: 'Invalid category image URL.' }, 400);
        }
        const sortOrder = Math.floor(Number(body.sortOrder) || 0);
        const isActive = Boolean(body.isActive);

        await pool.query(
          `UPDATE categories SET name = $1, slug = $2, description = $3, icon = $4, image_url = $5, sort_order = $6, is_active = $7
           WHERE id = $8`,
          [name, slug, description, icon, imageUrl, sortOrder, isActive, id],
        );
        const updated = (await getCategories(pool, false)).find((c) => c.id === id);
        return json({ category: updated });
      }

      if (method === 'DELETE') {
        await pool.query('DELETE FROM categories WHERE id = $1', [id]);
        return json({ ok: true });
      }
    }

    // --- Sales & Discounts CRUD ---
    if (method === 'GET' && route === '/admin/sales') {
      return json({ sales: await getSales(pool) });
    }

    if (method === 'POST' && route === '/admin/sales') {
      const body = await parseJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return json({ error: 'Sale name is required.' }, 400);

      const badgeText = String(body.badgeText || 'SALE').trim() || 'SALE';
      const discountType = body.discountType === 'fixed' ? 'fixed' : 'percentage';
      const discountValue = Math.max(0, Number(body.discountValue) || 0);
      const scope =
        body.scope === 'all' || body.scope === 'categories' ? body.scope : 'products';
      const categoryIds = Array.isArray(body.categoryIds)
        ? body.categoryIds.map((c) => Number(c)).filter(Boolean)
        : [];
      const productIds = Array.isArray(body.productIds)
        ? body.productIds.map((p) => Number(p)).filter(Boolean)
        : [];
      const startDate = body.startDate ? String(body.startDate) : null;
      const endDate = body.endDate ? String(body.endDate) : null;
      const isActive = body.isActive === false ? false : true;
      const showBanner = Boolean(body.showBanner);
      const bannerHeading = String(body.bannerHeading || '');
      const bannerDescription = String(body.bannerDescription || '');
      const showCountdown = Boolean(body.showCountdown);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const ins = await client.query<{ id: number }>(
          `INSERT INTO sales (name, badge_text, discount_type, discount_value, scope, category_ids_json, start_date, end_date, is_active, show_banner, banner_heading, banner_description, show_countdown)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13)
           RETURNING id`,
          [
            name,
            badgeText,
            discountType,
            discountValue,
            scope,
            JSON.stringify(categoryIds),
            startDate,
            endDate,
            isActive,
            showBanner,
            bannerHeading,
            bannerDescription,
            showCountdown,
          ],
        );
        const saleId = Number(ins.rows[0].id);
        for (const pid of productIds) {
          await client.query(
            `INSERT INTO sale_products (sale_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [saleId, pid],
          );
        }
        await client.query('COMMIT');
        const created = (await getSales(pool)).find((s) => s.id === saleId);
        return json({ sale: created }, 201);
      } catch (err) {
        await client.query('ROLLBACK');
        return json(
          { error: err instanceof Error ? err.message : 'Failed to create sale.' },
          500,
        );
      } finally {
        client.release?.();
      }
    }

    if (route.startsWith('/admin/sales/')) {
      const id = Number(route.slice('/admin/sales/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid sale ID.' }, 400);

      if (method === 'PUT') {
        const body = await parseJsonBody(req);
        const name = String(body.name || '').trim();
        if (!name) return json({ error: 'Sale name is required.' }, 400);

        const badgeText = String(body.badgeText || 'SALE').trim() || 'SALE';
        const discountType = body.discountType === 'fixed' ? 'fixed' : 'percentage';
        const discountValue = Math.max(0, Number(body.discountValue) || 0);
        const scope =
          body.scope === 'all' || body.scope === 'categories' ? body.scope : 'products';
        const categoryIds = Array.isArray(body.categoryIds)
          ? body.categoryIds.map((c) => Number(c)).filter(Boolean)
          : [];
        const productIds = Array.isArray(body.productIds)
          ? body.productIds.map((p) => Number(p)).filter(Boolean)
          : [];
        const startDate = body.startDate ? String(body.startDate) : null;
        const endDate = body.endDate ? String(body.endDate) : null;
        const isActive = Boolean(body.isActive);
        const showBanner = Boolean(body.showBanner);
        const bannerHeading = String(body.bannerHeading || '');
        const bannerDescription = String(body.bannerDescription || '');
        const showCountdown = Boolean(body.showCountdown);

        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query(
            `UPDATE sales SET
              name = $1, badge_text = $2, discount_type = $3, discount_value = $4, scope = $5,
              category_ids_json = $6::jsonb, start_date = $7, end_date = $8, is_active = $9,
              show_banner = $10, banner_heading = $11, banner_description = $12, show_countdown = $13
             WHERE id = $14`,
            [
              name,
              badgeText,
              discountType,
              discountValue,
              scope,
              JSON.stringify(categoryIds),
              startDate,
              endDate,
              isActive,
              showBanner,
              bannerHeading,
              bannerDescription,
              showCountdown,
              id,
            ],
          );
          await client.query('DELETE FROM sale_products WHERE sale_id = $1', [id]);
          for (const pid of productIds) {
            await client.query(
              `INSERT INTO sale_products (sale_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
              [id, pid],
            );
          }
          await client.query('COMMIT');
          const updated = (await getSales(pool)).find((s) => s.id === id);
          return json({ sale: updated });
        } catch (err) {
          await client.query('ROLLBACK');
          return json(
            { error: err instanceof Error ? err.message : 'Failed to update sale.' },
            500,
          );
        } finally {
          client.release?.();
        }
      }

      if (method === 'DELETE') {
        await pool.query('DELETE FROM sales WHERE id = $1', [id]);
        return json({ ok: true });
      }
    }

    // --- Orders & Customers ---
    if (method === 'GET' && route === '/admin/orders') {
      return json({ orders: await getOrders(pool) });
    }

    if (
      method === 'PATCH' &&
      route.startsWith('/admin/orders/') &&
      route.endsWith('/status')
    ) {
      const id = Number(route.slice('/admin/orders/'.length, -'/status'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid order ID.' }, 400);

      const body = await parseJsonBody(req);
      const status = String(body.status || '') as OrderStatus;
      if (!VALID_ORDER_STATUSES.includes(status)) {
        return json({ error: 'Invalid order status.' }, 400);
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const curRes = await client.query<{ status: string }>(
          'SELECT status FROM orders WHERE id = $1',
          [id],
        );
        if (curRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return json({ error: 'Order not found.' }, 404);
        }
        const prevStatus = curRes.rows[0].status;

        if (prevStatus !== 'Cancelled' && status === 'Cancelled') {
          const items = await client.query<{ product_id: number | null; quantity: number }>(
            'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
            [id],
          );
          for (const item of items.rows) {
            if (item.product_id) {
              await client.query(
                'UPDATE products SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2',
                [Number(item.quantity), Number(item.product_id)],
              );
            }
          }
        }

        await client.query('UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2', [
          status,
          id,
        ]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release?.();
      }

      const updated = (await getOrders(pool)).find((o) => o.id === id);
      return json({ order: updated });
    }

    if (method === 'DELETE' && route.startsWith('/admin/orders/')) {
      const id = Number(route.slice('/admin/orders/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid order ID.' }, 400);
      await pool.query('DELETE FROM orders WHERE id = $1', [id]);
      return json({ ok: true });
    }

    if (method === 'GET' && route === '/admin/customers') {
      return json({ customers: await getCustomers(pool) });
    }

    // --- Hero Slides ---
    if (method === 'GET' && route === '/admin/hero-slides') {
      return json({ heroSlides: await getHeroSlides(pool, false) });
    }

    if (method === 'POST' && route === '/admin/hero-slides') {
      const body = await parseJsonBody(req);
      const headline = String(body.headline || '').trim();
      if (!headline) return json({ error: 'Slide headline is required.' }, 400);

      const imageUrl = String(body.imageUrl || '').trim();
      const buttonLink = String(body.buttonLink || '/shop').trim();
      if (!isValidRelativeOrHttpUrl(imageUrl) || !isValidRelativeOrHttpUrl(buttonLink)) {
        return json({ error: 'Invalid slide URL.' }, 400);
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO hero_slides (headline, description, image_url, button_text, button_link, sort_order, is_enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          headline,
          String(body.description || ''),
          imageUrl,
          String(body.buttonText || 'Shop Now'),
          buttonLink,
          Math.floor(Number(body.sortOrder) || 0),
          body.isEnabled === false ? false : true,
        ],
      );
      const slide = (await getHeroSlides(pool, false)).find(
        (s) => s.id === Number(ins.rows[0].id),
      );
      return json({ slide }, 201);
    }

    if (route.startsWith('/admin/hero-slides/')) {
      const id = Number(route.slice('/admin/hero-slides/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid slide ID.' }, 400);

      if (method === 'PUT') {
        const body = await parseJsonBody(req);
        const headline = String(body.headline || '').trim();
        if (!headline) return json({ error: 'Slide headline is required.' }, 400);
        const imageUrl = String(body.imageUrl || '').trim();
        const buttonLink = String(body.buttonLink || '/shop').trim();
        if (!isValidRelativeOrHttpUrl(imageUrl) || !isValidRelativeOrHttpUrl(buttonLink)) {
          return json({ error: 'Invalid slide URL.' }, 400);
        }

        await pool.query(
          `UPDATE hero_slides SET headline = $1, description = $2, image_url = $3, button_text = $4, button_link = $5, sort_order = $6, is_enabled = $7
           WHERE id = $8`,
          [
            headline,
            String(body.description || ''),
            imageUrl,
            String(body.buttonText || 'Shop Now'),
            buttonLink,
            Math.floor(Number(body.sortOrder) || 0),
            Boolean(body.isEnabled),
            id,
          ],
        );
        const slide = (await getHeroSlides(pool, false)).find((s) => s.id === id);
        return json({ slide });
      }

      if (method === 'DELETE') {
        await pool.query('DELETE FROM hero_slides WHERE id = $1', [id]);
        return json({ ok: true });
      }
    }

    // --- Homepage Sections ---
    if (method === 'GET' && route === '/admin/sections') {
      return json({ sections: await getHomepageSections(pool, false) });
    }

    if (method === 'PUT' && route.startsWith('/admin/sections/')) {
      const id = Number(route.slice('/admin/sections/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid section ID.' }, 400);

      const body = await parseJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return json({ error: 'Section title is required.' }, 400);

      const selectedProductIds = Array.isArray(body.selectedProductIds)
        ? body.selectedProductIds.map((p) => Number(p)).filter(Boolean)
        : [];

      await pool.query(
        `UPDATE homepage_sections SET title = $1, subtitle = $2, is_enabled = $3, sort_order = $4, max_items = $5, selected_product_ids_json = $6::jsonb
         WHERE id = $7`,
        [
          title,
          String(body.subtitle || ''),
          Boolean(body.isEnabled),
          Math.floor(Number(body.sortOrder) || 0),
          Math.max(1, Math.min(24, Math.floor(Number(body.maxItems) || 8))),
          JSON.stringify(selectedProductIds),
          id,
        ],
      );
      const section = (await getHomepageSections(pool, false)).find((s) => s.id === id);
      return json({ section });
    }

    // --- Promotional Banners ---
    if (method === 'GET' && route === '/admin/banners') {
      return json({ banners: await getPromotionalBanners(pool, false) });
    }

    if (method === 'POST' && route === '/admin/banners') {
      const body = await parseJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return json({ error: 'Banner title is required.' }, 400);

      const imageUrl = String(body.imageUrl || '').trim();
      const buttonLink = String(body.buttonLink || '/shop').trim();
      if (!isValidRelativeOrHttpUrl(imageUrl) || !isValidRelativeOrHttpUrl(buttonLink)) {
        return json({ error: 'Invalid banner URL.' }, 400);
      }

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO promotional_banners (title, description, image_url, button_text, button_link, position, background_color, text_color, is_active, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [
          title,
          String(body.description || ''),
          imageUrl,
          String(body.buttonText || 'Shop Now'),
          buttonLink,
          String(body.position || 'mid-page'),
          String(body.backgroundColor || '#F5F6F8'),
          String(body.textColor || '#111827'),
          body.isActive === false ? false : true,
          Math.floor(Number(body.sortOrder) || 0),
        ],
      );
      const banner = (await getPromotionalBanners(pool, false)).find(
        (b) => b.id === Number(ins.rows[0].id),
      );
      return json({ banner }, 201);
    }

    if (route.startsWith('/admin/banners/')) {
      const id = Number(route.slice('/admin/banners/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid banner ID.' }, 400);

      if (method === 'PUT') {
        const body = await parseJsonBody(req);
        const title = String(body.title || '').trim();
        if (!title) return json({ error: 'Banner title is required.' }, 400);
        const imageUrl = String(body.imageUrl || '').trim();
        const buttonLink = String(body.buttonLink || '/shop').trim();
        if (!isValidRelativeOrHttpUrl(imageUrl) || !isValidRelativeOrHttpUrl(buttonLink)) {
          return json({ error: 'Invalid banner URL.' }, 400);
        }

        await pool.query(
          `UPDATE promotional_banners SET title = $1, description = $2, image_url = $3, button_text = $4, button_link = $5, position = $6, background_color = $7, text_color = $8, is_active = $9, sort_order = $10
           WHERE id = $11`,
          [
            title,
            String(body.description || ''),
            imageUrl,
            String(body.buttonText || 'Shop Now'),
            buttonLink,
            String(body.position || 'mid-page'),
            String(body.backgroundColor || '#F5F6F8'),
            String(body.textColor || '#111827'),
            Boolean(body.isActive),
            Math.floor(Number(body.sortOrder) || 0),
            id,
          ],
        );
        const banner = (await getPromotionalBanners(pool, false)).find((b) => b.id === id);
        return json({ banner });
      }

      if (method === 'DELETE') {
        await pool.query('DELETE FROM promotional_banners WHERE id = $1', [id]);
        return json({ ok: true });
      }
    }

    // --- Store Settings ---
    if (method === 'GET' && route === '/admin/settings') {
      return json({ settings: await getStoreSettings(pool) });
    }

    if (method === 'PUT' && route === '/admin/settings') {
      const patch = await parseJsonBody(req);

      if (patch.instagramUrl !== undefined && !isValidHttpUrl(String(patch.instagramUrl))) {
        return json({ error: 'Instagram URL must start with http:// or https://' }, 400);
      }
      if (patch.facebookUrl !== undefined && !isValidHttpUrl(String(patch.facebookUrl))) {
        return json({ error: 'Facebook URL must start with http:// or https://' }, 400);
      }
      if (
        patch.announcementLink !== undefined &&
        !isValidRelativeOrHttpUrl(String(patch.announcementLink))
      ) {
        return json(
          {
            error:
              'Announcement link must be a relative path (/deals) or valid http(s) URL.',
          },
          400,
        );
      }
      if (patch.logoUrl !== undefined && !isValidRelativeOrHttpUrl(String(patch.logoUrl))) {
        return json({ error: 'Invalid store logo URL.' }, 400);
      }
      if (patch.faviconUrl !== undefined && !isValidRelativeOrHttpUrl(String(patch.faviconUrl))) {
        return json({ error: 'Invalid favicon URL.' }, 400);
      }

      const colorKeys = [
        'primaryAccentColor',
        'accentHoverColor',
        'backgroundColor',
        'secondaryBackgroundColor',
        'textColor',
        'secondaryTextColor',
        'buttonColor',
        'announcementBgColor',
        'announcementTextColor',
      ];
      for (const ck of colorKeys) {
        if (patch[ck] !== undefined && !isValidHexColor(String(patch[ck]))) {
          return json({ error: `Invalid hex color for ${ck}.` }, 400);
        }
      }

      const updated = await updateStoreSettings(pool, patch);
      return json({ settings: updated });
    }

    // --- Website Pages ---
    if (method === 'GET' && route === '/admin/pages') {
      return json({ pages: await getWebsitePages(pool, false) });
    }

    if (method === 'POST' && route === '/admin/pages') {
      const body = await parseJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return json({ error: 'Page title is required.' }, 400);
      const slug = await makeUniqueSlug(pool, 'website_pages', String(body.slug || title));

      const ins = await pool.query<{ id: number }>(
        `INSERT INTO website_pages (slug, title, content, is_published, show_in_footer)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [
          slug,
          title,
          String(body.content || ''),
          body.isPublished === false ? false : true,
          body.showInFooter === false ? false : true,
        ],
      );
      const page = (await getWebsitePages(pool, false)).find(
        (p) => p.id === Number(ins.rows[0].id),
      );
      return json({ page }, 201);
    }

    if (route.startsWith('/admin/pages/')) {
      const id = Number(route.slice('/admin/pages/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid page ID.' }, 400);

      if (method === 'PUT') {
        const body = await parseJsonBody(req);
        const title = String(body.title || '').trim();
        if (!title) return json({ error: 'Page title is required.' }, 400);

        await pool.query(
          `UPDATE website_pages SET title = $1, content = $2, is_published = $3, show_in_footer = $4, updated_at = NOW()
           WHERE id = $5`,
          [
            title,
            String(body.content || ''),
            Boolean(body.isPublished),
            Boolean(body.showInFooter),
            id,
          ],
        );
        const page = (await getWebsitePages(pool, false)).find((p) => p.id === id);
        return json({ page });
      }

      if (method === 'DELETE') {
        await pool.query('DELETE FROM website_pages WHERE id = $1', [id]);
        return json({ ok: true });
      }
    }

    // --- Newsletter ---
    if (method === 'GET' && route === '/admin/newsletter') {
      return json({ subscribers: await getNewsletterSubscribers(pool) });
    }

    if (method === 'DELETE' && route.startsWith('/admin/newsletter/')) {
      const id = Number(route.slice('/admin/newsletter/'.length));
      if (!Number.isInteger(id) || id <= 0) return json({ error: 'Invalid subscriber ID.' }, 400);
      await pool.query('DELETE FROM newsletter_subscribers WHERE id = $1', [id]);
      return json({ ok: true });
    }

    // --- Backup JSON Export & Safe Restore ---
    if (method === 'GET' && route === '/admin/export/data') {
      const includeOrders = url.searchParams.get('includeOrders') === '1';
      const payload = await buildStoreBackup(pool, includeOrders);

      return new Response(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': `attachment; filename="multimega-store-backup-${new Date().toISOString().slice(0, 10)}.json"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (method === 'POST' && route === '/admin/import/data') {
      const body = await parseJsonBody(req);
      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const payload = (
        body.backup && typeof body.backup === 'object' ? body.backup : body
      ) as StoreBackupPayload;

      try {
        const result = await importStoreBackup(pool, payload, mode);
        return json({ ok: true, mode, ...result });
      } catch (err) {
        return json(
          { error: err instanceof Error ? err.message : 'Failed to restore store backup.' },
          400,
        );
      }
    }

    return json({ error: 'API endpoint not found.' }, 404);
  } catch (err) {
    console.error('MULTI MEGA Portable API error:', err);
    return json(
      { error: err instanceof Error ? err.message : 'Internal server error.' },
      500,
    );
  } finally {
    cleanupDb();
  }
}
