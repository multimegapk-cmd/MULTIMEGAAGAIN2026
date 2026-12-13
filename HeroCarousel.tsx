import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../../context/StoreContext.tsx';
import { SafeImage } from '../common/SafeImage.tsx';

export const HeroCarousel: React.FC = () => {
  const { heroSlides, settings, navigate } = useStore();
  const [activeIndex, setActiveIndex] = useState(0);

  const slides = heroSlides.filter((s) => s.isEnabled);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [slides.length, activeIndex]);

  useEffect(() => {
    if (!settings.heroAutoRotate || slides.length <= 1) return;
    const ms = Math.max(3, settings.heroRotateSeconds || 6) * 1000;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, ms);
    return () => clearInterval(timer);
  }, [settings.heroAutoRotate, settings.heroRotateSeconds, slides.length]);

  if (slides.length === 0) return null;

  const current = slides[activeIndex] || slides[0];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <div className="relative rounded-xl overflow-hidden border border-[#E5E7EB] bg-[#F5F6F8]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[340px] lg:min-h-[430px]">
          {/* Left Copy Column */}
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-14 flex flex-col justify-center">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-[#111827] leading-[1.12] text-balance uppercase">
              {current.headline}
            </h1>
            <p className="mt-4 text-base sm:text-lg text-[#6B7280] max-w-lg leading-relaxed">
              {current.description}
            </p>
            <div className="mt-7 flex items-center gap-4">
              <button
                type="button"
                onClick={() => navigate(current.buttonLink || '/shop')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold text-white transition-transform duration-150 hover:opacity-95 cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: 'var(--mm-btn-bg, #FF5A36)' }}
              >
                <span>{current.buttonText || 'Shop Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right Lifestyle Image Column */}
          <div className="lg:col-span-6 relative min-h-[220px] sm:min-h-[280px] lg:min-h-full bg-[#EAECEF]">
            <SafeImage
              src={current.imageUrl}
              alt={current.headline}
              loading="eager"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
          </div>
        </div>

        {/* Navigation Arrows & Slide Indicators */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)
              }
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-[#E5E7EB] items-center justify-center text-[#111827] hover:bg-white shadow-sm cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-[#E5E7EB] items-center justify-center text-[#111827] hover:bg-white shadow-sm cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white/90 px-3 py-1.5 rounded-full border border-[#E5E7EB]">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === activeIndex ? 'w-6' : 'w-2 bg-[#D1D5DB]'
                  }`}
                  style={
                    idx === activeIndex
                      ? { backgroundColor: 'var(--mm-accent, #FF5A36)' }
                      : undefined
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
};
