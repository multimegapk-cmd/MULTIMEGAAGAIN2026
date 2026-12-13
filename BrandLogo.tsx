import React from 'react';

interface BrandLogoProps {
  logoUrl?: string;
  storeName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  storeName,
  size = 'md',
  className = '',
}) => {
  const heightClass = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-11' : 'h-9';

  if (logoUrl && logoUrl.trim()) {
    return (
      <img
        src={logoUrl}
        alt={storeName || 'MULTI MEGA'}
        referrerPolicy="no-referrer"
        className={`${heightClass} w-auto max-w-[200px] object-contain ${className}`}
      />
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg font-display text-sm font-extrabold tracking-tight text-white shrink-0"
        style={{ backgroundColor: 'var(--mm-accent, #FF5A36)' }}
        aria-hidden="true"
      >
        M
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight whitespace-nowrap text-[var(--mm-text-primary)]">
        {storeName || 'MULTI MEGA'}
      </span>
    </span>
  );
};
