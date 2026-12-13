import React from 'react';
import { MessageCircle, ShoppingBag, Star } from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import { buildWhatsAppProductUrl, formatPKR } from '../../lib/pricing.ts';
import type { Product } from '../../types/store.ts';
import { SafeImage } from '../common/SafeImage.tsx';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { settings, addToBag, navigate } = useStore();

  const outOfStock = product.stockQuantity <= 0;
  const whatsappUrl = buildWhatsAppProductUrl({
    whatsappNumber: settings.whatsappNumber,
    storeName: settings.storeName,
    product,
    quantity: 1,
    productUrl: `${window.location.origin}/product/${product.slug}`,
    currencySymbol: settings.currencySymbol,
  });

  const badgeLabel = product.activeSaleBadge
    ? `${product.activeSaleBadge}${product.discountPercent > 0 ? ` · -${product.discountPercent}%` : ''}`
    : product.discountPercent > 0
      ? `-${product.discountPercent}% OFF`
      : null;

  return (
    <article className="group bg-white border border-[#E5E7EB] rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Square Product Image */}
      <a
        href={`/product/${product.slug}`}
        onClick={(e) => {
          e.preventDefault();
          navigate(`/product/${product.slug}`);
        }}
        className="relative aspect-square bg-[#F5F6F8] overflow-hidden block"
      >
        <SafeImage
          src={product.mainImage}
          alt={product.name}
          fallbackLabel={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />

        {badgeLabel && (
          <span
            className="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide text-white"
            style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
          >
            {badgeLabel}
          </span>
        )}

        {outOfStock && (
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#111827] text-white">
            Out of Stock
          </span>
        )}
      </a>

      {/* Card Body */}
      <div className="p-4 flex flex-col flex-1">
        {/* Clean Unboxed Category Metadata */}
        <div className="flex items-center gap-1.5 text-xs text-[#6B7280] mb-1">
          <span className="truncate">{product.categoryName || 'General'}</span>
          {product.isDemo && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#6B7280]">Sample</span>
            </>
          )}
        </div>

        <a
          href={`/product/${product.slug}`}
          onClick={(e) => {
            e.preventDefault();
            navigate(`/product/${product.slug}`);
          }}
          className="font-display text-[15px] font-semibold text-[#111827] leading-snug line-clamp-2 hover:text-[#FF5A36] transition-colors"
        >
          {product.name}
        </a>

        {/* Only render star ratings if backed by genuine customer reviews */}
        {product.reviewCount > 0 && (
          <div className="mt-1.5 flex items-center gap-1 text-xs text-[#6B7280]">
            <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
            <span className="font-medium text-[#111827] tabular-nums">
              {product.averageRating.toFixed(1)}
            </span>
            <span className="tabular-nums">({product.reviewCount})</span>
          </div>
        )}

        {/* Pricing */}
        <div className="mt-auto pt-3 flex items-baseline gap-2 flex-wrap">
          <span className="font-display text-base font-bold text-[#111827] tabular-nums">
            {formatPKR(product.effectivePrice, settings.currencySymbol)}
          </span>
          {product.compareAtPrice && product.compareAtPrice > product.effectivePrice && (
            <span className="text-xs text-[#6B7280] line-through tabular-nums">
              {formatPKR(product.compareAtPrice, settings.currencySymbol)}
            </span>
          )}
        </div>

        {/* Action Buttons */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToBag(product, 1)}
            className="h-9 px-2.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-xs font-semibold text-[#111827] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>Add to Bag</span>
          </button>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-2.5 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Order Now</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/product/${product.slug}`)}
              className="h-9 px-2.5 rounded-lg text-xs font-semibold text-white flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
            >
              View Item
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
