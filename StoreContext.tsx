import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  BagItem,
  Category,
  HeroSlide,
  HomepageSection,
  Product,
  PromotionalBanner,
  PublicBootstrapPayload,
  Sale,
  StoreSettings,
  WebsitePage,
} from '../types/store.ts';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_HERO_SLIDES,
  DEFAULT_HOMEPAGE_SECTIONS,
  DEFAULT_PROMOTIONAL_BANNERS,
  DEFAULT_WEBSITE_PAGES,
} from '../lib/defaultStorefront.ts';

const BAG_STORAGE_KEY = 'multimega_shopping_bag_v1';

const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'MULTI MEGA',
  tagline: 'Shop Smart • Live Better.',
  storeDescription:
    'A multi-category online shopping destination in Pakistan bringing together fashion, smart accessories, electronics, beauty, and home essentials.',
  logoUrl: '',
  faviconUrl: '',
  primaryAccentColor: '#FF5A36',
  accentHoverColor: '#E04826',
  backgroundColor: '#FFFFFF',
  secondaryBackgroundColor: '#F5F6F8',
  textColor: '#111827',
  secondaryTextColor: '#6B7280',
  buttonColor: '#FF5A36',
  announcementEnabled: true,
  announcementText: 'WELCOME TO MULTI MEGA — SHOP SMART • LIVE BETTER.',
  announcementBgColor: '#111827',
  announcementTextColor: '#FFFFFF',
  announcementLink: '/deals',
  heroAutoRotate: true,
  heroRotateSeconds: 6,
  whatsappNumber: '923000000000',
  instagramUrl: '',
  facebookUrl: '',
  contactEmail: 'support@multimega.pk',
  businessPhone: '',
  businessAddress: 'Pakistan',
  businessHours: 'Monday – Saturday, 10:00 AM – 8:00 PM PKT',
  currencySymbol: 'Rs.',
  currencyCode: 'PKR',
  orderPrefix: 'MM',
  shippingNote: 'Delivery charges and estimated timelines are confirmed upon order review.',
  footerCopyright: `© ${new Date().getFullYear()} MULTI MEGA. All rights reserved.`,
};

export interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  currentPath: string;
  currentSearch: string;
  navigate: (to: string) => void;
  bootstrapLoaded: boolean;
  bootstrapError: string | null;
  refreshBootstrap: () => Promise<void>;
  settings: StoreSettings;
  categories: Category[];
  heroSlides: HeroSlide[];
  sections: HomepageSection[];
  banners: PromotionalBanner[];
  activeSales: Sale[];
  pages: WebsitePage[];
  bagItems: BagItem[];
  bagCount: number;
  bagTotal: number;
  bagOpen: boolean;
  setBagOpen: (open: boolean) => void;
  addToBag: (product: Product, quantity: number, variantLabel?: string, size?: string, color?: string) => boolean;
  updateBagQty: (key: string, quantity: number) => void;
  removeFromBag: (key: string) => void;
  clearBag: () => void;
  toasts: ToastMessage[];
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [currentSearch, setCurrentSearch] = useState<string>(() => window.location.search || '');
  const [bootstrapLoaded, setBootstrapLoaded] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrap, setBootstrap] = useState<PublicBootstrapPayload>({
    settings: DEFAULT_STORE_SETTINGS,
    categories: DEFAULT_CATEGORIES,
    heroSlides: DEFAULT_HERO_SLIDES,
    sections: DEFAULT_HOMEPAGE_SECTIONS,
    banners: DEFAULT_PROMOTIONAL_BANNERS,
    activeSales: [],
    pages: DEFAULT_WEBSITE_PAGES,
  });

  const [bagItems, setBagItems] = useState<BagItem[]>(() => {
    try {
      const raw = localStorage.getItem(BAG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [bagOpen, setBagOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, text, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    [],
  );

  const navigate = useCallback((to: string) => {
    if (to.startsWith('http://') || to.startsWith('https://')) {
      window.open(to, '_blank', 'noopener,noreferrer');
      return;
    }
    const url = new URL(to, window.location.origin);
    window.history.pushState({}, '', url.pathname + url.search);
    setCurrentPath(url.pathname || '/');
    setCurrentSearch(url.search || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
      setCurrentSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/public/bootstrap', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load store data.');
      const data = (await res.json()) as PublicBootstrapPayload;
      setBootstrap(data);
      setBootstrapError(null);
    } catch (err) {
      setBootstrapError(err instanceof Error ? err.message : 'Unable to load storefront.');
    } finally {
      setBootstrapLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  // Apply dynamic website appearance CSS variables and favicon
  useEffect(() => {
    const s = bootstrap.settings;
    const root = document.documentElement;
    root.style.setProperty('--mm-bg-primary', s.backgroundColor || '#FFFFFF');
    root.style.setProperty('--mm-bg-secondary', s.secondaryBackgroundColor || '#F5F6F8');
    root.style.setProperty('--mm-accent', s.primaryAccentColor || '#FF5A36');
    root.style.setProperty('--mm-accent-hover', s.accentHoverColor || '#E04826');
    root.style.setProperty('--mm-text-primary', s.textColor || '#111827');
    root.style.setProperty('--mm-text-secondary', s.secondaryTextColor || '#6B7280');
    root.style.setProperty('--mm-btn-bg', s.buttonColor || s.primaryAccentColor || '#FF5A36');

    if (s.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = s.faviconUrl;
    }
  }, [bootstrap.settings]);

  // Persist shopping bag across refreshes
  useEffect(() => {
    try {
      localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(bagItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [bagItems]);

  const addToBag = useCallback(
    (
      product: Product,
      quantity: number,
      variantLabel?: string,
      size?: string,
      color?: string,
    ): boolean => {
      if (product.stockQuantity <= 0) {
        showToast('This product is currently out of stock.', 'error');
        return false;
      }

      const key = `${product.id}::${variantLabel || ''}`;
      let added = false;

      setBagItems((prev) => {
        const existing = prev.find((item) => item.key === key);
        const currentQty = existing ? existing.quantity : 0;
        const desiredQty = currentQty + Math.max(1, quantity);

        if (desiredQty > product.stockQuantity) {
          showToast(
            `Only ${product.stockQuantity} unit(s) of ${product.name} are available.`,
            'error',
          );
          return prev;
        }

        added = true;
        if (existing) {
          return prev.map((item) =>
            item.key === key
              ? {
                  ...item,
                  quantity: desiredQty,
                  unitPrice: product.effectivePrice,
                  originalUnitPrice: product.compareAtPrice,
                  maxStock: product.stockQuantity,
                }
              : item,
          );
        }

        return [
          ...prev,
          {
            key,
            productId: product.id,
            slug: product.slug,
            name: product.name,
            image: product.mainImage,
            unitPrice: product.effectivePrice,
            originalUnitPrice: product.compareAtPrice,
            quantity: Math.max(1, quantity),
            maxStock: product.stockQuantity,
            size,
            color,
            variantLabel,
          },
        ];
      });

      if (added) {
        showToast(`${product.name} added to your bag.`);
      }
      return added;
    },
    [showToast],
  );

  const updateBagQty = useCallback(
    (key: string, quantity: number) => {
      setBagItems((prev) => {
        if (quantity <= 0) {
          return prev.filter((i) => i.key !== key);
        }
        return prev.map((item) => {
          if (item.key !== key) return item;
          if (quantity > item.maxStock) {
            showToast(`Only ${item.maxStock} unit(s) available in stock.`, 'error');
            return { ...item, quantity: item.maxStock };
          }
          return { ...item, quantity };
        });
      });
    },
    [showToast],
  );

  const removeFromBag = useCallback((key: string) => {
    setBagItems((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const clearBag = useCallback(() => {
    setBagItems([]);
  }, []);

  const bagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.quantity, 0),
    [bagItems],
  );

  const bagTotal = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [bagItems],
  );

  const value: StoreContextValue = {
    currentPath,
    currentSearch,
    navigate,
    bootstrapLoaded,
    bootstrapError,
    refreshBootstrap,
    settings: bootstrap.settings,
    categories: bootstrap.categories,
    heroSlides: bootstrap.heroSlides,
    sections: bootstrap.sections,
    banners: bootstrap.banners,
    activeSales: bootstrap.activeSales,
    pages: bootstrap.pages,
    bagItems,
    bagCount,
    bagTotal,
    bagOpen,
    setBagOpen,
    addToBag,
    updateBagQty,
    removeFromBag,
    clearBag,
    toasts,
    showToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
