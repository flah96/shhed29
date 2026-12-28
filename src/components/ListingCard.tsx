import { Images, Play } from 'lucide-react';
import { getVideoThumbnail, parseVideoUrl } from '../lib/mediaUtils';
import type { Listing } from '../types';
import { ListingPlaceholder } from './ListingPlaceholder';
import { SmartImage } from './SmartImage';

interface Props {
  listing: Listing;
  onSelect: (listing: Listing) => void;
}

export function ListingCard({ listing, onSelect }: Props) {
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
    <button
      type="button"
      onClick={() => onSelect(listing)}
      className="card-flat text-right w-full overflow-hidden flex flex-col hover:border-[#0B3B60] transition-colors group cursor-pointer"
    >
      <div className="aspect-[4/3] bg-[#F4F6F9] border-b border-[#E2E8F0] relative overflow-hidden w-full">
        {isTiktokWithoutThumb ? (
          <div className="w-full h-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0B3B60] text-white p-2 flex flex-col items-center justify-center text-center gap-1">
            <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
              <Play className="w-3.5 h-3.5 fill-[#F29C1F] text-[#F29C1F]" />
            </span>
            <span className="text-[10px] font-bold line-clamp-2 leading-snug">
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

        {!listing.videoUrl && totalImages > 1 ? (
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#0B3B60]/90 text-white tabular-nums">
            <Images className="w-2.5 h-2.5 text-[#F29C1F]" />
            {totalImages}
          </span>
        ) : null}
      </div>

      <div className="p-2 sm:p-3 flex flex-col gap-1 flex-1 w-full">
        <h3 className="text-[11px] sm:text-sm font-bold text-[#1E293B] leading-snug line-clamp-2 group-hover:text-[#0B3B60]">
          {listing.title}
        </h3>
      </div>
    </button>
  );
}
