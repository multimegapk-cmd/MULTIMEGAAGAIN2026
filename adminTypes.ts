import type {
  Category,
  CustomerRecord,
  HeroSlide,
  HomepageSection,
  NewsletterSubscriber,
  Order,
  Product,
  PromotionalBanner,
  Sale,
  StoreSettings,
  WebsitePage,
} from '../../types/store.ts';

export type AdminTabKey =
  | 'dashboard'
  | 'products'
  | 'add-product'
  | 'categories'
  | 'sales'
  | 'orders'
  | 'customers'
  | 'homepage'
  | 'banners'
  | 'appearance'
  | 'social'
  | 'settings'
  | 'pages'
  | 'newsletter'
  | 'backup';

export interface AdminOverviewData {
  stats: {
    totalProducts: number;
    publishedProducts: number;
    demoProducts: number;
    lowStockProducts: number;
    totalCategories: number;
    activeSales: number;
    totalOrders: number;
    pendingOrders: number;
    totalCustomers: number;
    totalSubscribers: number;
  };
  products: Product[];
  categories: Category[];
  sales: Sale[];
  orders: Order[];
  customers: CustomerRecord[];
  subscribers: NewsletterSubscriber[];
  settings: StoreSettings;
  heroSlides: HeroSlide[];
  sections: HomepageSection[];
  banners: PromotionalBanner[];
  pages: WebsitePage[];
}

export async function adminFetch<T>(
  url: string,
  token: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // Ignore parse failure
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export async function uploadAdminImage(file: File, token: string): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await adminFetch<{ url: string }>('/api/admin/upload', token, {
    method: 'POST',
    body: formData,
  });
  return res.url;
}
