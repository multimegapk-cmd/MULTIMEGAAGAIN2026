import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Headphones,
  Layers,
  MessageCircle,
  ShoppingCart,
  Tag,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { HomepageSection, Product, Sale } from '../types/store.ts';
import { CategoryIcon } from '../components/common/CategoryIcon.tsx';
import { SafeImage } from '../components/common/SafeImage.tsx';
import { HeroCarousel } from '../components/storefront/HeroCarousel.tsx';
import { ProductCard } from '../components/storefront/ProductCard.tsx';

const CountdownTimer: React.FC<{ endDate: string }> = ({ endDate }) => {
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    const update = () => {
      const diff = Date.parse(endDate) - Date.now();
      if (Number.isNaN(diff) || diff <= 0) {
        setRemaining('');
        return;
      }
      const d = Math.floor(diff / (1000 * 60 * 60 * 24));
      const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const m = Math.floor((diff / (1000 * 60)) % 60);
      const s = Math.floor((diff / 1000) % 60);
      setRemaining(`${d > 0 ? `${d}d ` : ''}${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [endDate]);

  if (!remaining) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono-num font-semibold text-[#FF5A36]">
      <Clock className="w-3.5 h-3.5" />
      Ends in {remaining}
    </span>
  );
};

export const HomePage: React.FC = () => {
  const { categories, sections, banners, activeSales, navigate, settings } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = `${settings.storeName} – ${settings.tagline}`;
    let cancelled = false;
    setLoading(true);
    fetch('/api/public/products', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setProducts(data.products || []);
        }
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.storeName, settings.tagline]);

  const promoSaleBanners: Sale[] = activeSales.filter((s) => s.showBanner);

  const pickProductsForSection = (sec: HomepageSection): Product[] => {
    if (sec.selectedProductIds && sec.selectedProductIds.length > 0) {
      const map = new Map(products.map((p) => [p.id, p]));
      const picked = sec.selectedProductIds
        .map((id) => map.get(id))
        .filter((p): p is Product => Boolean(p));
      if (picked.length > 0) return picked.slice(0, sec.maxItems);
    }

    switch (sec.sectionKey) {
      case 'flash_deals':
        return products
          .filter((p) => p.discountPercent > 0 || p.activeSaleBadge !== null)
          .slice(0, sec.maxItems);
      case 'featured':
        return products.filter((p) => p.isFeatured).slice(0, sec.maxItems);
      case 'best_sellers':
        return products.filter((p) => p.isBestSeller).slice(0, sec.maxItems);
      case 'new_arrivals':
        return products.slice(0, sec.maxItems);
      default:
        return products.slice(0, sec.maxItems);
    }
  };

  const renderSection = (sec: HomepageSection) => {
    if (!sec.isEnabled) return null;

    if (sec.sectionKey === 'categories') {
      return (
        <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#111827]">
                {sec.title}
              </h2>
              {sec.subtitle && <p className="text-sm text-[#6B7280] mt-1">{sec.subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="text-sm font-semibold text-[#FF5A36] hover:underline whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {categories.slice(0, sec.maxItems).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/category/${cat.slug}`)}
                className="group flex items-center gap-3 p-3.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#FF5A36] hover:bg-[#F5F6F8]/60 text-left transition-all cursor-pointer"
              >
                <div className="w-10 h-10 rounded-lg bg-[#F5F6F8] border border-[#E5E7EB] flex items-center justify-center text-[#111827] group-hover:text-[#FF5A36] shrink-0 overflow-hidden">
                  {cat.imageUrl ? (
                    <SafeImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <CategoryIcon name={cat.icon} className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#111827] truncate">
                    {cat.name}
                  </div>
                  <div className="text-xs text-[#6B7280] tabular-nums">
                    {cat.productCount ?? 0} items
                  </div>
                </div>
              </button>
            ))}

            <button
              type="button"
              onClick={() => navigate('/deals')}
              className="group flex items-center gap-3 p-3.5 rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] hover:border-[#FF5A36] text-left transition-all cursor-pointer"
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
              >
                <Tag className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#111827] truncate">All Deals</div>
                <div className="text-xs text-[#6B7280] truncate">Active discounts</div>
              </div>
            </button>
          </div>
        </section>
      );
    }

    if (sec.sectionKey === 'why_shop') {
      const reasons = [
        {
          icon: MessageCircle,
          title: 'Easy WhatsApp Ordering',
          desc: 'Order any item or your entire shopping bag directly through WhatsApp with pre-filled details.',
        },
        {
          icon: ShoppingCart,
          title: 'Convenient Shopping',
          desc: 'Browse clearly priced PKR items, save selections in your bag, or submit orders online.',
        },
        {
          icon: Layers,
          title: 'Multiple Product Categories',
          desc: 'Find fashion, electronics, mobile accessories, beauty, and home essentials in one store.',
        },
        {
          icon: Headphones,
          title: 'Customer Support',
          desc: 'Connect directly with our team before and after ordering for product questions and updates.',
        },
      ];

      return (
        <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
          <div className="mb-6">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#111827]">
              {sec.title}
            </h2>
            {sec.subtitle && <p className="text-sm text-[#6B7280] mt-1">{sec.subtitle}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {reasons.map((r) => {
              const Icon = r.icon;
              return (
                <div
                  key={r.title}
                  className="p-5 rounded-xl bg-white border border-[#E5E7EB] space-y-2.5"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#F5F6F8] flex items-center justify-center text-[#FF5A36]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#111827]">
                    {r.title}
                  </h3>
                  <p className="text-sm text-[#6B7280] leading-relaxed">{r.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    const sectionProducts = pickProductsForSection(sec);
    if (!loading && sectionProducts.length === 0) return null;

    const viewMorePath =
      sec.sectionKey === 'flash_deals' ? '/deals' : '/shop';
    const firstCountdownSale =
      sec.sectionKey === 'flash_deals'
        ? activeSales.find((s) => s.showCountdown && s.endDate)
        : undefined;

    return (
      <section key={sec.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#111827]">
                {sec.title}
              </h2>
              {firstCountdownSale?.endDate && (
                <CountdownTimer endDate={firstCountdownSale.endDate} />
              )}
            </div>
            {sec.subtitle && <p className="text-sm text-[#6B7280] mt-1">{sec.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => navigate(viewMorePath)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#FF5A36] hover:underline whitespace-nowrap cursor-pointer self-start sm:self-auto"
          >
            <span>See all</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="aspect-[3/4] rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {sectionProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div>
      {/* Hero Carousel */}
      <HeroCarousel />

      {/* Active Sale Campaign Promotional Strip */}
      {promoSaleBanners.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-4">
          {promoSaleBanners.map((sale) => (
            <div
              key={sale.id}
              className="rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-3 flex-wrap">
                  <span
                    className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded text-white"
                    style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
                  >
                    {sale.badgeText}
                  </span>
                  {sale.showCountdown && sale.endDate && (
                    <CountdownTimer endDate={sale.endDate} />
                  )}
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-[#111827]">
                  {sale.bannerHeading || sale.name}
                </h3>
                {sale.bannerDescription && (
                  <p className="text-sm text-[#6B7280]">{sale.bannerDescription}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => navigate('/deals')}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
              >
                Shop Sale
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Ordered Homepage Sections */}
      {sections.map((sec, idx) => (
        <React.Fragment key={sec.id}>
          {renderSection(sec)}
          {/* Insert Admin Promotional Banners after 2nd section */}
          {idx === 1 &&
            banners.map((banner) => (
              <section
                key={banner.id}
                className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14"
              >
                <div
                  className="rounded-xl border border-[#E5E7EB] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
                  style={{
                    backgroundColor: banner.backgroundColor || '#F5F6F8',
                    color: banner.textColor || '#111827',
                  }}
                >
                  <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center">
                    <h3 className="font-display text-2xl font-bold text-balance">
                      {banner.title}
                    </h3>
                    {banner.description && (
                      <p className="mt-2.5 text-sm opacity-80 max-w-xl leading-relaxed">
                        {banner.description}
                      </p>
                    )}
                    <div className="mt-5">
                      <button
                        type="button"
                        onClick={() => navigate(banner.buttonLink || '/shop')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
                      >
                        <span>{banner.buttonText || 'Explore'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {banner.imageUrl && (
                    <div className="lg:col-span-5 min-h-[200px] relative">
                      <SafeImage
                        src={banner.imageUrl}
                        alt={banner.title}
                        className="w-full h-full object-cover lg:absolute lg:inset-0"
                      />
                    </div>
                  )}
                </div>
              </section>
            ))}
        </React.Fragment>
      ))}
    </div>
  );
};
