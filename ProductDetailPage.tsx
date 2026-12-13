import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { buildWhatsAppProductUrl, formatPKR } from '../lib/pricing.ts';
import type { Product } from '../types/store.ts';
import { SafeImage } from '../components/common/SafeImage.tsx';
import { ProductCard } from '../components/storefront/ProductCard.tsx';

interface ProductDetailPageProps {
  slug: string;
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({ slug }) => {
  const { settings, addToBag, navigate } = useStore();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selectedImage, setSelectedImage] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    fetch(`/api/public/products/${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((res) => {
        if (res.status === 404) {
          throw new Error('NOT_FOUND');
        }
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        const p: Product = data.product;
        setProduct(p);
        setRelated(data.relatedProducts || []);
        setSelectedImage(p.mainImage || p.images[0]?.imageUrl || '');
        setSelectedSize(p.sizes[0] || '');
        setSelectedColor(p.colors[0] || '');
        setQuantity(1);
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof Error && err.message === 'NOT_FOUND') {
            setNotFound(true);
          }
          setProduct(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Dynamic SEO title, meta description & Schema.org Product JSON-LD
  useEffect(() => {
    if (!product) return;
    document.title = `${product.name} – ${settings.storeName}`;
    const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (metaDesc) {
      metaDesc.content = product.description.slice(0, 155);
    }

    const scriptId = 'product-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      description: product.description,
      image: product.mainImage ? [new URL(product.mainImage, window.location.origin).href] : [],
      offers: {
        '@type': 'Offer',
        priceCurrency: 'PKR',
        price: product.effectivePrice,
        availability:
          product.stockQuantity > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
      },
    });

    return () => {
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [product, settings.storeName]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const list: string[] = [];
    if (product.mainImage) list.push(product.mainImage);
    for (const img of product.images) {
      if (img.imageUrl && !list.includes(img.imageUrl)) {
        list.push(img.imageUrl);
      }
    }
    return list;
  }, [product]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 aspect-square rounded-xl bg-[#F5F6F8] animate-pulse" />
          <div className="lg:col-span-6 space-y-4">
            <div className="h-8 w-3/4 bg-[#F5F6F8] rounded animate-pulse" />
            <div className="h-6 w-1/3 bg-[#F5F6F8] rounded animate-pulse" />
            <div className="h-28 w-full bg-[#F5F6F8] rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111827]">Product Not Found</h1>
        <p className="text-sm text-[#6B7280]">
          This product may have been removed or unpublished.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
          style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
        >
          Back to Catalogue
        </button>
      </div>
    );
  }

  const outOfStock = product.stockQuantity <= 0;
  const variantLabel = [selectedSize, selectedColor].filter(Boolean).join(' · ');

  const whatsappUrl = buildWhatsAppProductUrl({
    whatsappNumber: settings.whatsappNumber,
    storeName: settings.storeName,
    product,
    quantity,
    variantLabel,
    productUrl: `${window.location.origin}/product/${product.slug}`,
    currencySymbol: settings.currencySymbol,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-[#6B7280] mb-6 flex-wrap">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="inline-flex items-center gap-1 hover:text-[#111827] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Shop
        </button>
        <span aria-hidden="true">/</span>
        {product.categorySlug && (
          <>
            <button
              type="button"
              onClick={() => navigate(`/category/${product.categorySlug}`)}
              className="hover:text-[#111827] cursor-pointer"
            >
              {product.categoryName}
            </button>
            <span aria-hidden="true">/</span>
          </>
        )}
        <span className="text-[#111827] font-medium truncate">{product.name}</span>
      </nav>

      {/* Main Contiguous Purchase Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Image Gallery */}
        <div className="lg:col-span-6 space-y-3">
          <div className="aspect-square rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F5F6F8] relative">
            <SafeImage
              src={selectedImage || product.mainImage}
              alt={product.name}
              loading="eager"
              className="w-full h-full object-cover"
            />
            {product.activeSaleBadge && (
              <span
                className="absolute top-4 left-4 px-3 py-1 rounded-md text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
              >
                {product.activeSaleBadge}
                {product.discountPercent > 0 ? ` · -${product.discountPercent}%` : ''}
              </span>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="grid grid-cols-5 gap-2.5">
              {gallery.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(imgUrl)}
                  className={`aspect-square rounded-lg overflow-hidden border bg-[#F5F6F8] cursor-pointer transition-all ${
                    selectedImage === imgUrl
                      ? 'border-[#FF5A36] ring-2 ring-[#FF5A36]/20'
                      : 'border-[#E5E7EB] hover:border-[#9CA3AF]'
                  }`}
                >
                  <SafeImage
                    src={imgUrl}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Info & Actions */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#6B7280] mb-2">
              <span>{product.categoryName}</span>
              {product.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#FF5A36]">Demonstration Sample Item</span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827] leading-tight text-balance">
              {product.name}
            </h1>

            {product.reviewCount > 0 && (
              <div className="mt-2 flex items-center gap-1.5 text-sm">
                <Star className="w-4 h-4 fill-[#F59E0B] text-[#F59E0B]" />
                <span className="font-semibold text-[#111827] tabular-nums">
                  {product.averageRating.toFixed(1)}
                </span>
                <span className="text-[#6B7280] tabular-nums">
                  ({product.reviewCount} verified reviews)
                </span>
              </div>
            )}
          </div>

          {/* Pricing Block */}
          <div className="p-4 rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] flex items-baseline gap-3 flex-wrap">
            <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827] tabular-nums">
              {formatPKR(product.effectivePrice, settings.currencySymbol)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.effectivePrice && (
              <>
                <span className="text-base text-[#6B7280] line-through tabular-nums">
                  {formatPKR(product.compareAtPrice, settings.currencySymbol)}
                </span>
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded text-white"
                  style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
                >
                  Save {product.discountPercent}%
                </span>
              </>
            )}
          </div>

          {/* Stock Availability */}
          <div className="flex items-center gap-2 text-sm">
            {outOfStock ? (
              <span className="font-semibold text-red-600">Out of Stock</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <Check className="w-4 h-4" />
                In Stock ({product.stockQuantity} available)
              </span>
            )}
          </div>

          {/* Size Selector */}
          {product.sizes.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Size: <span className="text-[#111827]">{selectedSize}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedSize === size
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Colour Selector */}
          {product.colors.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Colour: <span className="text-[#111827]">{selectedColor}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedColor === color
                        ? 'bg-[#111827] text-white border-[#111827]'
                        : 'bg-white text-[#111827] border-[#E5E7EB] hover:border-[#9CA3AF]'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Primary Action Buttons */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Quantity
              </span>
              <div className="inline-flex items-center border border-[#E5E7EB] rounded-lg bg-white">
                <button
                  type="button"
                  disabled={outOfStock || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-10 h-10 flex items-center justify-center text-[#111827] hover:bg-[#F5F6F8] cursor-pointer disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={outOfStock || quantity >= product.stockQuantity}
                  onClick={() =>
                    setQuantity((q) => Math.min(product.stockQuantity, q + 1))
                  }
                  aria-label="Increase quantity"
                  className="w-10 h-10 flex items-center justify-center text-[#111827] hover:bg-[#F5F6F8] cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={outOfStock}
                onClick={() =>
                  addToBag(product, quantity, variantLabel, selectedSize, selectedColor)
                }
                className="h-12 px-5 rounded-lg border border-[#111827] bg-white hover:bg-[#F5F6F8] text-sm font-semibold text-[#111827] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ShoppingBag className="w-4 h-4" />
                ADD TO BAG
              </button>

              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-12 px-5 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
                  style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
                >
                  <MessageCircle className="w-4 h-4" />
                  ORDER NOW VIA WHATSAPP
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="h-12 px-5 rounded-lg text-sm font-semibold bg-[#E5E7EB] text-[#6B7280] cursor-not-allowed"
                >
                  WhatsApp Ordering Unavailable
                </button>
              )}
            </div>
            <p className="text-xs text-[#6B7280]">
              Clicking Order Now opens WhatsApp with your selected product details pre-filled. Orders
              are confirmed after our team reviews availability and delivery details.
            </p>
          </div>

          {/* Description */}
          <div className="border-t border-[#E5E7EB] pt-5 space-y-2">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#111827]">
              Product Details
            </h2>
            <p className="text-sm text-[#6B7280] leading-relaxed whitespace-pre-line">
              {product.description}
            </p>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-16 pt-10 border-t border-[#E5E7EB]">
          <h2 className="font-display text-xl font-bold text-[#111827] mb-6">
            Related Products
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
