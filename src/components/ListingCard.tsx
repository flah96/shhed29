import { Link } from 'react-router-dom';
import { Images, Play } from 'lucide-react';
import { getVideoThumbnail } from '../lib/mediaUtils';
import type { Listing } from '../types';
import { ListingPlaceholder } from './ListingPlaceholder';
import { SmartImage } from './SmartImage';

interface Props {
  listing: Listing;
}

export function ListingCard({ listing }: Props) {
  const thumb =
    listing.imageUrl ||
    listing.mediaUrls?.[0] ||
    getVideoThumbnail(listing.videoUrl) ||
    '';
  const totalImages =
    (listing.imageUrl ? 1 : 0) +
    (listing.mediaUrls?.filter((u) => u && u !== listing.imageUrl).length || 0);

  return (
    <Link
      to={`/listings/${listing.id}`}
      className="card-flat overflow-hidden flex flex-col hover:border-[#0B3B60] transition-colors group"
    >
      <div className="aspect-[4/3] bg-[#F4F6F9] border-b border-[#E2E8F0] relative overflow-hidden">
        <SmartImage
          src={thumb}
          alt={listing.title}
          fallbackNode={<ListingPlaceholder />}
          className="w-full h-full"
        />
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
