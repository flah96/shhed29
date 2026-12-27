import { useEffect, useState, type ReactNode } from 'react';
import { FALLBACK_LISTING_IMAGE } from '../lib/constants';

interface SmartImageProps {
  src?: string;
  alt: string;
  fallbackSrc?: string;
  fallbackNode?: ReactNode;
  className?: string;
  loading?: 'lazy' | 'eager';
  objectFit?: 'cover' | 'contain';
}

export function SmartImage({
  src,
  alt,
  fallbackSrc = FALLBACK_LISTING_IMAGE,
  fallbackNode,
  className = '',
  loading = 'lazy',
  objectFit = 'cover',
}: SmartImageProps) {
  const cleanedSrc = src ? src.trim() : '';
  const hasValidSrc = cleanedSrc.startsWith('https://');
  const [currentSrc, setCurrentSrc] = useState(hasValidSrc ? cleanedSrc : fallbackSrc);
  const [useNodeFallback, setUseNodeFallback] = useState(!hasValidSrc && Boolean(fallbackNode));
  const [failedFallback, setFailedFallback] = useState(false);

  useEffect(() => {
    const trimmed = src ? src.trim() : '';
    const valid = trimmed.startsWith('https://');
    if (!valid && fallbackNode) {
      setUseNodeFallback(true);
      setFailedFallback(false);
      return;
    }
    setUseNodeFallback(false);
    setCurrentSrc(valid ? trimmed : fallbackSrc);
    setFailedFallback(false);
  }, [src, fallbackSrc, fallbackNode]);

  if (useNodeFallback && fallbackNode) {
    return <>{fallbackNode}</>;
  }

  if (failedFallback) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-[#F4F6F9] text-[#5B6B7F] text-xs p-3 text-center ${className}`}
      >
        <span>{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (fallbackNode) {
          setUseNodeFallback(true);
        } else if (currentSrc !== fallbackSrc) {
          setCurrentSrc(fallbackSrc);
        } else {
          setFailedFallback(true);
        }
      }}
      className={`${objectFit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`}
    />
  );
}
