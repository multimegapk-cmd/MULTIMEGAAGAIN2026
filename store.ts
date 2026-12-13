export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type SaleDiscountType = 'percentage' | 'fixed';
export type SaleScope = 'all' | 'categories' | 'products';

export interface ProductVariant {
  id?: number;
  productId?: number;
  label: string;
  size?: string;
  color?: string;
  colorHex?: string;
  priceOverride?: number | null;
  stockQuantity: number;
  sku?: string;
}

export interface ProductImage {
  id?: number;
  productId?: number;
  imageUrl: string;
  altText?: string;
  sortOrder: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
  createdAt: string;
}

export interface Sale {
  id: number;
  name: string;
  badgeText: string;
  discountType: SaleDiscountType;
  discountValue: number;
  scope: SaleScope;
  categoryIds: number[];
  productIds: number[];
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  showBanner: boolean;
  bannerHeading: string;
  bannerDescription: string;
  showCountdown: boolean;
  createdAt: string;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  sellingPrice: number;
  originalPrice: number | null;
  mainImage: string;
  images: ProductImage[];
  categoryId: number | null;
  categoryName?: string;
  categorySlug?: string;
  stockQuantity: number;
  sizes: string[];
  colors: string[];
  variants: ProductVariant[];
  isFeatured: boolean;
  isBestSeller: boolean;
  isPublished: boolean;
  isDemo: boolean;
  reviewCount: number;
  averageRating: number;
  createdAt: string;
  // Computed server/client pricing fields
  effectivePrice: number;
  compareAtPrice: number | null;
  discountPercent: number;
  activeSaleBadge: string | null;
  activeSaleName: string | null;
  activeSaleEndDate: string | null;
}

export interface HeroSlide {
  id: number;
  headline: string;
  description: string;
  imageUrl: string;
  buttonText: string;
  buttonLink: string;
  sortOrder: number;
  isEnabled: boolean;
}

export interface HomepageSection {
  id: number;
  sectionKey: string;
  title: string;
  subtitle: string;
  isEnabled: boolean;
  sortOrder: number;
  maxItems: number;
  selectedProductIds: number[];
}

export interface PromotionalBanner {
  id: number;
  title: string;
  description: string;
  imageUrl: string;
  buttonText: string;
  buttonLink: string;
  position: string;
  backgroundColor: string;
  textColor: string;
  isActive: boolean;
  sortOrder: number;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  storeDescription: string;
  logoUrl: string;
  faviconUrl: string;
  primaryAccentColor: string;
  accentHoverColor: string;
  backgroundColor: string;
  secondaryBackgroundColor: string;
  textColor: string;
  secondaryTextColor: string;
  buttonColor: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementBgColor: string;
  announcementTextColor: string;
  announcementLink: string;
  heroAutoRotate: boolean;
  heroRotateSeconds: number;
  whatsappNumber: string;
  instagramUrl: string;
  facebookUrl: string;
  contactEmail: string;
  businessPhone: string;
  businessAddress: string;
  businessHours: string;
  currencySymbol: string;
  currencyCode: string;
  orderPrefix: string;
  shippingNote: string;
  footerCopyright: string;
}

export interface WebsitePage {
  id: number;
  slug: string;
  title: string;
  content: string;
  isPublished: boolean;
  showInFooter: boolean;
  updatedAt: string;
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  productSlug: string;
  productImage: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  city: string;
  notes: string;
  totalAmount: number;
  status: OrderStatus;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRecord {
  id: number;
  name: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string;
}

export interface NewsletterSubscriber {
  id: number;
  email: string;
  createdAt: string;
}

export interface BagItem {
  key: string;
  productId: number;
  slug: string;
  name: string;
  image: string;
  unitPrice: number;
  originalUnitPrice: number | null;
  quantity: number;
  maxStock: number;
  size?: string;
  color?: string;
  variantLabel?: string;
}

export interface PublicBootstrapPayload {
  settings: StoreSettings;
  categories: Category[];
  heroSlides: HeroSlide[];
  sections: HomepageSection[];
  banners: PromotionalBanner[];
  activeSales: Sale[];
  pages: WebsitePage[];
}
