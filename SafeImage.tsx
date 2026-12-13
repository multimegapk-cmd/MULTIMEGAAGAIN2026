import React, { useState } from 'react';
import { Package } from 'lucide-react';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  loading?: 'lazy' | 'eager';
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  loading = 'lazy',
}) => {
  const [errored, setErrored] = useState(false);

  if (!src || !src.trim() || errored) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center bg-[#F5F6F8] text-[#6B7280] p-4 text-center"
        role="img"
        aria-label={alt}
      >
        <Package className="w-8 h-8 mb-2 text-[#9CA3AF]" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#6B7280] line-clamp-2 max-w-[160px]">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
};
