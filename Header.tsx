import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Menu,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import { formatPKR } from '../../lib/pricing.ts';
import type { Product } from '../../types/store.ts';
import { BrandLogo } from '../common/BrandLogo.tsx';
import { SafeImage } from '../common/SafeImage.tsx';

export const Header: React.FC = () => {
  const { settings, categories, bagCount, setBagOpen, navigate, currentPath } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [liveResults, setLiveResults] = useState<Product[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setLiveResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/public/products?q=${encodeURIComponent(trimmed)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { products: Product[] };
        setLiveResults((data.products || []).slice(0, 6));
        setShowDropdown(true);
      } catch {
        // Ignore transient search errors
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowDropdown(false);
    setMobileMenuOpen(false);
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : '/shop');
  };

  return (
    <div className="sticky top-0 z-40">
      {/* Slim Announcement Bar (<= 36px height) */}
      {settings.announcementEnabled && settings.announcementText && !announcementDismissed && (
        <div
          className="relative flex items-center justify-center px-10 py-2 text-xs font-medium tracking-wide text-center"
          style={{
            backgroundColor: settings.announcementBgColor || '#111827',
            color: settings.announcementTextColor || '#FFFFFF',
          }}
        >
          {settings.announcementLink ? (
            <button
              type="button"
              onClick={() => navigate(settings.announcementLink)}
              className="hover:underline underline-offset-2 truncate max-w-full cursor-pointer"
            >
              {settings.announcementText}
            </button>
          ) : (
            <span className="truncate max-w-full">{settings.announcementText}</span>
          )}
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 opacity-75 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Sticky White Header */}
      <header
        className="border-b border-[#E5E7EB] backdrop-blur-md"
        style={{ backgroundColor: 'rgba(255, 255, 255, 0.97)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-4 lg:gap-6">
            {/* Left: Mobile Menu Button + Brand Logo */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="lg:hidden p-2 -ml-2 rounded-lg text-[#111827] hover:bg-[#F5F6F8] transition-colors cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/');
                }}
                className="flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5A36] rounded"
              >
                <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} />
              </a>
            </div>

            {/* Center: Prominent Rounded Search Bar (Desktop) */}
            <div ref={searchContainerRef} className="hidden md:block flex-1 max-w-md relative">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search
                  className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => {
                    if (liveResults.length > 0) setShowDropdown(true);
                  }}
                  placeholder="Search products, categories..."
                  aria-label="Search products"
                  className="w-full h-10 pl-10 pr-4 text-sm rounded-full bg-[#F5F6F8] border border-[#E5E7EB] text-[#111827] placeholder-[#6B7280] focus:outline-none focus:bg-white focus:border-[#FF5A36] transition-colors"
                />
              </form>

              {showDropdown && liveResults.length > 0 && (
                <div className="absolute left-0 right-0 top-12 bg-white border border-[#E5E7EB] rounded-xl shadow-lg overflow-hidden z-50">
                  <div className="divide-y divide-[#E5E7EB]">
                    {liveResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setShowDropdown(false);
                          navigate(`/product/${p.slug}`);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-[#F5F6F8] transition-colors cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#F5F6F8] shrink-0 border border-[#E5E7EB]">
                          <SafeImage src={p.mainImage} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-[#111827] truncate">{p.name}</div>
                          <div className="text-xs text-[#6B7280] truncate">{p.categoryName}</div>
                        </div>
                        <div className="text-sm font-semibold text-[#111827] tabular-nums shrink-0">
                          {formatPKR(p.effectivePrice, settings.currencySymbol)}
                        </div>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-center bg-[#F5F6F8] text-[#FF5A36] hover:bg-[#E5E7EB]/50 transition-colors cursor-pointer"
                  >
                    View all results for &ldquo;{searchQuery.trim()}&rdquo;
                  </button>
                </div>
              )}
            </div>

            {/* Right: Desktop Navigation Links + Shopping Bag */}
            <div className="flex items-center gap-5 shrink-0">
              <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-[#111827]">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/');
                  }}
                  className={`whitespace-nowrap shrink-0 hover:text-[#FF5A36] transition-colors ${
                    currentPath === '/' ? 'text-[#FF5A36] font-semibold' : ''
                  }`}
                >
                  Home
                </a>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/shop');
                  }}
                  className={`whitespace-nowrap shrink-0 hover:text-[#FF5A36] transition-colors ${
                    currentPath === '/shop' ? 'text-[#FF5A36] font-semibold' : ''
                  }`}
                >
                  Shop All
                </a>

                {/* Categories Dropdown */}
                <div
                  className="relative"
                  onMouseEnter={() => setCategoriesOpen(true)}
                  onMouseLeave={() => setCategoriesOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setCategoriesOpen((v) => !v)}
                    className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:text-[#FF5A36] transition-colors cursor-pointer ${
                      currentPath.startsWith('/category/') ? 'text-[#FF5A36] font-semibold' : ''
                    }`}
                  >
                    Categories
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {categoriesOpen && categories.length > 0 && (
                    <div className="absolute right-0 top-full pt-2 w-60 z-50">
                      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-lg py-2">
                        {categories.map((cat) => (
                          <a
                            key={cat.id}
                            href={`/category/${cat.slug}`}
                            onClick={(e) => {
                              e.preventDefault();
                              setCategoriesOpen(false);
                              navigate(`/category/${cat.slug}`);
                            }}
                            className="flex items-center justify-between px-4 py-2 text-sm text-[#111827] hover:bg-[#F5F6F8] hover:text-[#FF5A36] transition-colors"
                          >
                            <span className="truncate">{cat.name}</span>
                            {typeof cat.productCount === 'number' && (
                              <span className="text-xs text-[#6B7280] tabular-nums ml-2">
                                {cat.productCount}
                              </span>
                            )}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <a
                  href="/deals"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/deals');
                  }}
                  className={`whitespace-nowrap shrink-0 hover:text-[#FF5A36] transition-colors ${
                    currentPath === '/deals' ? 'text-[#FF5A36] font-semibold' : ''
                  }`}
                >
                  Deals
                </a>
                <a
                  href="/track-order"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/track-order');
                  }}
                  className={`whitespace-nowrap shrink-0 hover:text-[#FF5A36] transition-colors ${
                    currentPath === '/track-order' ? 'text-[#FF5A36] font-semibold' : ''
                  }`}
                >
                  Track Order
                </a>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/contact');
                  }}
                  className={`whitespace-nowrap shrink-0 hover:text-[#FF5A36] transition-colors ${
                    currentPath === '/contact' ? 'text-[#FF5A36] font-semibold' : ''
                  }`}
                >
                  Contact
                </a>
              </nav>

              {/* Shopping Bag Trigger */}
              <button
                type="button"
                onClick={() => setBagOpen(true)}
                aria-label={`Open shopping bag (${bagCount} items)`}
                className="relative inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F5F6F8] text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
                <span className="text-sm font-medium hidden sm:inline">Bag</span>
                <span
                  className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold text-white tabular-nums"
                  style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
                >
                  {bagCount}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Search & Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E5E7EB] bg-white px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="w-full h-10 pl-10 pr-4 text-sm rounded-full bg-[#F5F6F8] border border-[#E5E7EB] text-[#111827] focus:outline-none focus:border-[#FF5A36]"
              />
            </form>

            <nav className="grid grid-cols-2 gap-2 text-sm font-medium">
              {[
                { label: 'Home', path: '/' },
                { label: 'Shop All', path: '/shop' },
                { label: 'Deals', path: '/deals' },
                { label: 'Track Order', path: '/track-order' },
                { label: 'Contact', path: '/contact' },
              ].map((link) => (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    navigate(link.path);
                  }}
                  className="text-left px-3 py-2.5 rounded-lg bg-[#F5F6F8] text-[#111827] hover:text-[#FF5A36] cursor-pointer"
                >
                  {link.label}
                </button>
              ))}
            </nav>

            {categories.length > 0 && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-2">
                  Categories
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        navigate(`/category/${cat.slug}`);
                      }}
                      className="flex items-center justify-between px-3 py-2 text-sm text-[#111827] hover:bg-[#F5F6F8] rounded-lg cursor-pointer"
                    >
                      <span>{cat.name}</span>
                      <span className="text-xs text-[#6B7280] tabular-nums">
                        {cat.productCount ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </header>
    </div>
  );
};
