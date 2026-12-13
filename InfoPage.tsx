import React, { useEffect, useState } from 'react';
import { Mail, MapPin, MessageCircle, Phone, Clock } from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { sanitizeWhatsAppNumber } from '../lib/pricing.ts';
import type { WebsitePage } from '../types/store.ts';

interface InfoPageProps {
  slug: string;
}

export const InfoPage: React.FC<InfoPageProps> = ({ slug }) => {
  const { settings, navigate } = useStore();
  const [page, setPage] = useState<WebsitePage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetch(`/api/public/pages/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) {
          setPage(data?.page || null);
          document.title = `${data?.page?.title || 'Information'} – ${settings.storeName}`;
        }
      })
      .catch(() => {
        if (!cancelled) setPage(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, settings.storeName]);

  const whatsappDigits = sanitizeWhatsAppNumber(settings.whatsappNumber);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-4">
        <div className="h-8 w-48 bg-[#F5F6F8] rounded animate-pulse" />
        <div className="h-40 w-full bg-[#F5F6F8] rounded animate-pulse" />
      </div>
    );
  }

  if (!page && slug !== 'contact-us') {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#111827]">Page Not Found</h1>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
          style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
        >
          Return Home
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-10 space-y-6">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111827]">
          {page?.title || 'Contact Us'}
        </h1>

        {page?.content && (
          <div className="text-sm sm:text-base text-[#6B7280] leading-relaxed whitespace-pre-line">
            {page.content}
          </div>
        )}

        {slug === 'contact-us' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E5E7EB]">
            {whatsappDigits && (
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-4 rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] hover:border-[#FF5A36] flex items-start gap-3 transition-colors"
              >
                <MessageCircle className="w-5 h-5 text-[#FF5A36] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">WhatsApp Support</div>
                  <div className="text-xs text-[#6B7280] mt-0.5 font-mono-num">
                    +{whatsappDigits}
                  </div>
                </div>
              </a>
            )}

            {settings.contactEmail && (
              <a
                href={`mailto:${settings.contactEmail}`}
                className="p-4 rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] hover:border-[#FF5A36] flex items-start gap-3 transition-colors"
              >
                <Mail className="w-5 h-5 text-[#FF5A36] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">Email</div>
                  <div className="text-xs text-[#6B7280] mt-0.5">{settings.contactEmail}</div>
                </div>
              </a>
            )}

            {settings.businessPhone && (
              <div className="p-4 rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] flex items-start gap-3">
                <Phone className="w-5 h-5 text-[#FF5A36] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">Phone</div>
                  <div className="text-xs text-[#6B7280] mt-0.5">{settings.businessPhone}</div>
                </div>
              </div>
            )}

            {settings.businessAddress && (
              <div className="p-4 rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#FF5A36] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">Location</div>
                  <div className="text-xs text-[#6B7280] mt-0.5">{settings.businessAddress}</div>
                </div>
              </div>
            )}

            {settings.businessHours && (
              <div className="p-4 rounded-xl border border-[#E5E7EB] bg-[#F5F6F8] flex items-start gap-3 sm:col-span-2">
                <Clock className="w-5 h-5 text-[#FF5A36] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#111827]">Support Hours</div>
                  <div className="text-xs text-[#6B7280] mt-0.5">{settings.businessHours}</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
