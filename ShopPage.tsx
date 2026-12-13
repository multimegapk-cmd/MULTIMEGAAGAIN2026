import React, { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import type { Product } from '../types/store.ts';
import { ProductCard } from '../components/storefront/ProductCard.tsx';

interface ShopPageProps {
  categorySlug?: string;
  dealsOnly?: boolean;
}

export const ShopPage: React.FC<ShopPageProps> = ({ categorySlug, dealsOnly = false }) => {
  const { categories, currentSearch, navigate, settings } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'discount'>('newest');
  const [inStockOnly, setInStockOnly] = useState(false);

  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(currentSearch);
    return params.get('q') || '';
  }, [currentSearch]);

  const [searchInput, setSearchInput] = useState(initialQuery);
  useEffect(() => {
    setSearchInput(initialQuery);
  }, [initialQuery]);

  const activeCategory = categories.find((c) => c.slug === categorySlug);

  useEffect(() => {
    const title = dealsOnly
      ? `Deals & Active Sales – ${settings.storeName}`
      : activeCategory
        ? `${activeCategory.name} – ${settings.storeName}`
        : `Shop All Products – ${settings.storeName}`;
    document.title = title;
  }, [dealsOnly, activeCategory, settings.storeName]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams();
    if (categorySlug) params.set('category', categorySlug);
    if (initialQuery.trim()) params.set('q', initialQuery.trim());
    if (dealsOnly) params.set('deals', '1');

    fetch(`/api/public/products?${params.toString()}`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setProducts(data.products || []);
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
  }, [categorySlug, initialQuery, dealsOnly]);

  const filteredProducts = useMemo(() => {
    let list = [...products];
    if (inStockOnly) {
      list = list.filter((p) => p.stockQuantity > 0);
    }
    switch (sortBy) {
      case 'price-asc':
        list.sort((a, b) => a.effectivePrice - b.effectivePrice);
        break;
      case 'price-desc':
        list.sort((a, b) => b.effectivePrice - a.effectivePrice);
        break;
      case 'discount':
        list.sort((a, b) => b.discountPercent - a.discountPercent);
        break;
      default:
        break;
    }
    return list;
  }, [products, inStockOnly, sortBy]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    const base = dealsOnly
      ? '/deals'
      : categorySlug
        ? `/category/${categorySlug}`
        : '/shop';
    navigate(q ? `${base}?q=${encodeURIComponent(q)}` : base);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Page Header */}
      <div className="border-b border-[#E5E7EB] pb-6 mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827]">
          {dealsOnly
            ? 'Active Deals & Discounts'
            : activeCategory
              ? activeCategory.name
              : 'All Products'}
        </h1>
        {activeCategory?.description && (
          <p className="text-sm text-[#6B7280] mt-1.5 max-w-2xl">{activeCategory.description}</p>
        )}
        {dealsOnly && (
          <p className="text-sm text-[#6B7280] mt-1.5">
            Products currently included in active promotional campaigns or markdown offers.
          </p>
        )}
      </div>

      {/* Category Filter Tabs */}
      {!dealsOnly && (
        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-5">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              !categorySlug
                ? 'bg-[#111827] text-white border-[#111827]'
                : 'bg-white text-[#111827] border-[#E5E7EB] hover:bg-[#F5F6F8]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(`/category/${cat.slug}`)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                categorySlug === cat.slug
                  ? 'bg-[#111827] text-white border-[#111827]'
                  : 'bg-white text-[#111827] border-[#E5E7EB] hover:bg-[#F5F6F8]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      )}

      {/* Search, Sort & In-Stock Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 bg-[#F5F6F8] p-3.5 rounded-xl border border-[#E5E7EB]">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Filter by product name or keyword..."
            className="w-full h-9 pl-9 pr-8 text-sm rounded-lg bg-white border border-[#E5E7EB] text-[#111827] focus:outline-none focus:border-[#FF5A36]"
          />
          {initialQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                navigate(categorySlug ? `/category/${categorySlug}` : dealsOnly ? '/deals' : '/shop');
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="rounded border-[#E5E7EB] accent-[#FF5A36]"
            />
            In stock only
          </label>

          <div className="inline-flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#6B7280]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort products"
              className="h-9 px-3 text-xs font-medium rounded-lg bg-white border border-[#E5E7EB] text-[#111827] focus:outline-none focus:border-[#FF5A36]"
            >
              <option value="newest">Newest First</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="discount">Biggest Discount</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="text-xs text-[#6B7280] mb-4 tabular-nums">
        Showing {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}
        {initialQuery ? ` for "${initialQuery}"` : ''}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div
              key={n}
              className="aspect-[3/4] rounded-xl bg-[#F5F6F8] border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-16 text-center rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] px-4">
          <h2 className="font-display text-lg font-bold text-[#111827]">
            {initialQuery || inStockOnly
              ? 'No matching products found'
              : dealsOnly
                ? 'No active deals right now'
                : 'No products published yet'}
          </h2>
          <p className="text-sm text-[#6B7280] mt-1 max-w-md mx-auto">
            {initialQuery || inStockOnly
              ? 'Try clearing your search filter or browsing another category.'
              : 'Products added and published from the store catalogue will appear here automatically.'}
          </p>
          {(initialQuery || inStockOnly || categorySlug || dealsOnly) && (
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-4 px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
            >
              View All Products
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
};
