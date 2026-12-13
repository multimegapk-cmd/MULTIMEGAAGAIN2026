import React, { useState } from 'react';
import { Facebook, Instagram, Mail, MessageCircle } from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import { sanitizeWhatsAppNumber } from '../../lib/pricing.ts';
import { BrandLogo } from '../common/BrandLogo.tsx';

export const Footer: React.FC = () => {
  const { settings, categories, pages, navigate, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const whatsappDigits = sanitizeWhatsAppNumber(settings.whatsappNumber);
  const footerPages = pages.filter((p) => p.isPublished && p.showInFooter);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Subscription failed.');
      showToast(data.message || 'Subscribed successfully.');
      setEmail('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Subscription failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-[#E5E7EB] bg-[#F5F6F8] text-[#111827] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Brand & Store Description */}
          <div className="lg:col-span-4 space-y-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="inline-block"
            >
              <BrandLogo logoUrl={settings.logoUrl} storeName={settings.storeName} />
            </a>
            <p className="text-sm font-medium text-[#111827]">{settings.tagline}</p>
            <p className="text-sm text-[#6B7280] leading-relaxed max-w-sm">
              {settings.storeDescription}
            </p>

            {/* Social & Contact Icons (only rendered when configured) */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {whatsappDigits && (
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#FF5A36] hover:text-[#FF5A36] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </a>
              )}
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#FF5A36] hover:text-[#FF5A36] transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                  Instagram
                </a>
              )}
              {settings.facebookUrl && (
                <a
                  href={settings.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#111827] hover:border-[#FF5A36] hover:text-[#FF5A36] transition-colors"
                >
                  <Facebook className="w-4 h-4" />
                  Facebook
                </a>
              )}
            </div>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Quick Links</h3>
            <ul className="space-y-2.5 text-sm text-[#6B7280]">
              <li>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/');
                  }}
                  className="hover:text-[#111827] transition-colors"
                >
                  Home
                </a>
              </li>
              <li>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/shop');
                  }}
                  className="hover:text-[#111827] transition-colors"
                >
                  Shop All
                </a>
              </li>
              <li>
                <a
                  href="/deals"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/deals');
                  }}
                  className="hover:text-[#111827] transition-colors"
                >
                  Deals &amp; Offers
                </a>
              </li>
              <li>
                <a
                  href="/track-order"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/track-order');
                  }}
                  className="hover:text-[#111827] transition-colors"
                >
                  Track Order
                </a>
              </li>
              <li>
                <a
                  href="/contact"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/contact');
                  }}
                  className="hover:text-[#111827] transition-colors"
                >
                  Contact Us
                </a>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Categories</h3>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#6B7280]">
              {categories.slice(0, 10).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/category/${cat.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/category/${cat.slug}`);
                    }}
                    className="hover:text-[#111827] transition-colors truncate block"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Newsletter & Policies */}
          <div className="lg:col-span-3 space-y-4">
            <h3 className="font-display text-sm font-semibold text-[#111827]">Stay Updated</h3>
            <p className="text-xs text-[#6B7280]">
              Receive product updates and seasonal campaign notices from {settings.storeName}.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your email address"
                  aria-label="Newsletter email"
                  className="w-full h-10 pl-9 pr-3 text-sm rounded-lg bg-white border border-[#E5E7EB] text-[#111827] focus:outline-none focus:border-[#FF5A36]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 h-10 rounded-lg text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
              >
                {submitting ? '...' : 'Join'}
              </button>
            </form>

            {settings.contactEmail && (
              <p className="text-xs text-[#6B7280]">
                Support:{' '}
                <a
                  href={`mailto:${settings.contactEmail}`}
                  className="text-[#111827] hover:text-[#FF5A36] underline underline-offset-2"
                >
                  {settings.contactEmail}
                </a>
              </p>
            )}
          </div>
        </div>

        {/* Bottom Policy Links & Copyright */}
        <div className="mt-10 pt-6 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B7280]">
          <p>{settings.footerCopyright}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {footerPages.map((pg) => (
              <a
                key={pg.id}
                href={`/page/${pg.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/page/${pg.slug}`);
                }}
                className="hover:text-[#111827] transition-colors"
              >
                {pg.title}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};
