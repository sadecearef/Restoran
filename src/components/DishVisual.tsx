import React, { useEffect, useState } from 'react';
import { useResolvedImageSrc } from '../lib/mediaStore';
import { MenuItem } from '../types';

interface DishVisualProps {
  item: Pick<MenuItem, 'name' | 'image' | 'fallbackSymbol' | 'category'>;
  className?: string;
}

const CategoryVectorSymbol: React.FC<{ symbol?: MenuItem['fallbackSymbol'] }> = ({ symbol }) => {
  switch (symbol) {
    case 'drink':
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10 text-[#D4AF66]" aria-hidden="true">
          <path
            d="M21 18H43L39.5 50C39.2 52.2 37.3 54 35 54H29C26.7 54 24.8 52.2 24.5 50L21 18Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M22.5 28H41.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.4" />
          <path d="M35 18L40 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="31" cy="37" r="2.2" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.2" />
          <circle cx="35" cy="43" r="1.6" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.2" />
        </svg>
      );
    case 'ayran':
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10 text-[#D4AF66]" aria-hidden="true">
          <path
            d="M22 17H42L39 51C38.8 52.7 37.4 54 35.7 54H28.3C26.6 54 25.2 52.7 25 51L22 17Z"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path
            d="M23 24C26 22 29 26 32 24C35 22 38 26 41 24"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M32 17C32 13 35.5 10.5 38.5 11.5C37.5 14.5 35 16.5 32 17Z"
            stroke="currentColor"
            strokeWidth="1.4"
            fill="currentColor"
            fillOpacity="0.18"
          />
        </svg>
      );
    case 'fries':
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10 text-[#D4AF66]" aria-hidden="true">
          <path
            d="M20 28H44L41 52H23L20 28Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M24 28V16M29 28V13M34 28V15M39 28V18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M26 39H38" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" fill="none" className="w-10 h-10 text-[#D4AF66]" aria-hidden="true">
          <path
            d="M14 34C14 43.94 22.06 52 32 52C41.94 52 50 43.94 50 34H14Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M22 52H42" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M24 27C26 23 29 21 32 21C35 21 38 23 40 27"
            stroke="currentColor"
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('data:image/webp;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,')
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const DishVisual: React.FC<DishVisualProps> = ({ item, className = '' }) => {
  const resolvedSrc = useResolvedImageSrc(item.image);
  const [failed, setFailed] = useState(false);
  const [useCover, setUseCover] = useState(true);
  const boxRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFailed(false);
    setUseCover(true);
  }, [resolvedSrc]);

  const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const box = boxRef.current;
    if (!img.naturalWidth || !img.naturalHeight || !box || !box.clientWidth || !box.clientHeight) {
      return;
    }
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = box.clientWidth / box.clientHeight;
    const mismatch = Math.max(imgRatio / boxRatio, boxRatio / imgRatio);
    setUseCover(mismatch <= 1.38);
  };

  if (isSafeImageSrc(resolvedSrc) && !failed) {
    return (
      <div ref={boxRef} className={`relative overflow-hidden bg-[#14110D] ${className}`}>
        {!useCover && (
          <>
            <img
              src={resolvedSrc}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-65 blur-lg"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[#0D0A07]/35"
            />
          </>
        )}
        <img
          src={resolvedSrc}
          alt={item.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={handleImgLoad}
          onError={() => setFailed(true)}
          className={`relative z-10 h-full w-full ${
            useCover ? 'object-cover object-center' : 'object-contain'
          } transition-transform duration-500 ease-out group-hover:scale-105`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#1B1814] via-[#14120F] to-[#0E0C0A] p-2 ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(212, 175, 102, 0.18), transparent 68%)',
        }}
      />
      <CategoryVectorSymbol symbol={item.fallbackSymbol} />
    </div>
  );
};
