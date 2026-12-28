import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FALLBACK_LISTING_IMAGE } from '../lib/constants';
import { getImageCandidates, normalizeImageUrl } from '../lib/mediaUtils';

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
  const candidates = useMemo(() => {
    const list = getImageCandidates(src);
    const normalizedFallback = normalizeImageUrl(fallbackSrc) || fallbackSrc;
    if (normalizedFallback && !list.includes(normalizedFallback)) {
      list.push(normalizedFallback);
    }
    return list;
  }, [src, fallbackSrc]);

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [useNodeFallback, setUseNodeFallback] = useState(
    candidates.length === 0 && Boolean(fallbackNode),
  );
  const [failedAll, setFailedAll] = useState(false);

  useEffect(() => {
    setCandidateIndex(0);
    setFailedAll(false);
    setUseNodeFallback(candidates.length === 0 && Boolean(fallbackNode));
  }, [candidates, fallbackNode]);

  if (useNodeFallback && fallbackNode) {
    return <>{fallbackNode}</>;
  }

  if (failedAll || candidates.length === 0) {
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

  const currentSrc = candidates[Math.min(candidateIndex, candidates.length - 1)];

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (candidateIndex + 1 < candidates.length) {
          setCandidateIndex((prev) => prev + 1);
          return;
        }
        if (fallbackNode) {
          setUseNodeFallback(true);
        } else {
          setFailedAll(true);
        }
      }}
      className={`${objectFit === 'contain' ? 'object-contain' : 'object-cover'} ${className}`}
    />
  );
}
