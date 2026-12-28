import { Link } from 'react-router-dom';
import { Images, Maximize2, Play } from 'lucide-react';
import { getVideoThumbnail, parseVideoUrl } from '../lib/mediaUtils';
import type { Listing } from '../types';
import { ListingPlaceholder } from './ListingPlaceholder';
import { SmartImage } from './SmartImage';

interface Props {
  listing: Listing;
  onOpenFullscreen?: (listing: Listing) => void;
}

export function ListingCard({ listing, onOpenFullscreen }: Props) {
  const thumb =
    listing.imageUrl ||
    listing.mediaUrls?.[0] ||
    getVideoThumbnail(listing.videoUrl) ||
    '';
  const totalImages =
    (listing.imageUrl ? 1 : 0) +
    (listing.mediaUrls?.filter((u) => u && u !== listing.imageUrl).length || 0);
  const videoDescriptor = listing.videoUrl ? parseVideoUrl(listing.videoUrl) : null;
  const isTiktokWithoutThumb =
    !thumb && videoDescriptor?.kind === 'iframe' && videoDescriptor.provider === 'tiktok';

  return (
    <Link
      to={`/listings/${listing.id}`}
      className="card-flat overflow-hidden flex flex-col hover:border-[#0B3B60] transition-colors group"
    >
      <div className="aspect-[4/3] bg-[#F4F6F9] border-b border-[#E2E8F0] relative overflow-hidden">
        {isTiktokWithoutThumb ? (
          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0B3B60] text-white p-4 flex flex-col items-center justify-center text-center gap-2">
            <span className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
              <Play className="w-5 h-5 fill-[#F29C1F] text-[#F29C1F]" />
            </span>
            <span className="text-[11px] font-bold tracking-wide text-[#F29C1F]">
              TikTok
            </span>
            <span className="text-xs font-bold line-clamp-2 leading-snug">
              {listing.title}
            </span>
          </div>
        ) : (
          <SmartImage
            src={thumb}
            alt={listing.title}
            fallbackNode={<ListingPlaceholder />}
            className="w-full h-full"
          />
        )}

        {thumb && onOpenFullscreen ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenFullscreen(listing);
            }}
            aria-label="عرض الصورة بملء الشاشة"
            className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded bg-black/75 text-white cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>ملء الشاشة</span>
          </button>
        ) : null}

        {listing.videoUrl ? (
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded bg-[#0B3B60]/90 text-white">
            <Play className="w-3 h-3 fill-[#F29C1F] text-[#F29C1F]" />
            فيديو
          </span>
        ) : totalImages > 1 ? (
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded bg-[#0B3B60]/90 text-white tabular-nums">
            <Images className="w-3 h-3 text-[#F29C1F]" />
            {totalImages}
          </span>
        ) : null}
      </div>

      <div className="p-4 flex flex-col gap-2 flex-1">
        <h3 className="text-[15px] font-bold text-[#1E293B] leading-snug line-clamp-2 group-hover:text-[#0B3B60]">
          {listing.title}
        </h3>

        {listing.description ? (
          <p className="text-xs text-[#5B6B7F] leading-relaxed line-clamp-3">
            {listing.description}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
