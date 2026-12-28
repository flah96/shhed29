import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ExternalLink, X } from 'lucide-react';
import { ListingCard } from '../components/ListingCard';
import { ListingPlaceholder } from '../components/ListingPlaceholder';
import { SeoHead } from '../components/SeoHead';
import { SmartImage } from '../components/SmartImage';
import { VideoEmbed } from '../components/VideoEmbed';
import { safeExternalHref } from '../lib/constants';
import {
  fetchListingById,
  fetchPublishedListings,
} from '../lib/listingsFirestoreService';
import type { Listing } from '../types';

export function ListingDetailPage() {
  const { id } = useParams();
  const [listing, setListing] = useState<Listing | null>(null);
  const [related, setRelated] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setActiveImageIndex(null);
      try {
        const [item, all] = await Promise.all([
          fetchListingById(id),
          fetchPublishedListings(40),
        ]);
        if (!active) return;
        setListing(item);
        if (item) {
          setRelated(
            all
              .filter((x) => x.id !== item.id && (!item.sectionId || x.sectionId === item.sectionId))
              .slice(0, 4),
          );
        }
      } catch {
        if (active) setListing(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="sudnoya-container py-10">
        <div className="card-flat p-8 text-center text-[#5B6B7F]">
          جارٍ تحميل التفاصيل...
        </div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="sudnoya-container py-10">
        <div className="card-flat p-8 text-center space-y-4 max-w-lg mx-auto">
          <h1 className="text-xl font-bold text-[#1E293B]">المحتوى غير موجود</h1>
          <p className="text-sm text-[#5B6B7F]">
            قد يكون هذا العنصر أُزيل أو لم يعد متاحاً.
          </p>
          <Link to="/" className="btn-primary px-5 py-2 text-sm font-bold">
            العودة للرئيسية
          </Link>
        </div>
      </div>
    );
  }

  const safeHref = safeExternalHref(listing.externalUrl);
  const allImages = Array.from(
    new Set(
      [
        ...(listing.imageUrl ? [listing.imageUrl] : []),
        ...(listing.mediaUrls || []).filter((u) => Boolean(u)),
      ],
    ),
  );
  const hasVideo = Boolean(listing.videoUrl);
  const showImageColumn = !hasVideo && allImages.length > 0;
  const fullscreenSrc =
    activeImageIndex !== null ? allImages[activeImageIndex] || allImages[0] : null;

  return (
    <>
      <SeoHead
        title={`${listing.title} — سدنويا`}
        description={listing.description.slice(0, 150) || listing.title}
        image={allImages[0]}
      />

      <div className="sudnoya-container py-8 space-y-8">
        <nav aria-label="مسار التنقل" className="text-xs text-[#5B6B7F] flex flex-wrap items-center gap-2">
          <Link to="/" className="hover:underline">الرئيسية</Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#1E293B] font-medium truncate max-w-xs">{listing.title}</span>
        </nav>

        <article className="card-flat p-5 sm:p-8 space-y-6">
          {hasVideo ? (
            <VideoEmbed url={listing.videoUrl} title={listing.title} />
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {showImageColumn ? (
              <div className="lg:col-span-5 space-y-3">
                <button
                  type="button"
                  onClick={() => setActiveImageIndex(0)}
                  className="w-full block aspect-[4/3] rounded overflow-hidden border border-[#E2E8F0] bg-[#0B1220] cursor-zoom-in"
                >
                  <SmartImage
                    src={allImages[0]}
                    alt={listing.title}
                    objectFit="contain"
                    loading="eager"
                    fallbackNode={<ListingPlaceholder />}
                    className="w-full h-full"
                  />
                </button>
                {allImages.length > 1 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {allImages.slice(1).map((img, idx) => (
                      <button
                        key={`${img}-${idx}`}
                        type="button"
                        onClick={() => setActiveImageIndex(idx + 1)}
                        className="aspect-[4/3] rounded overflow-hidden border border-[#E2E8F0] bg-[#0B1220] hover:border-[#0B3B60] cursor-zoom-in"
                      >
                        <SmartImage
                          src={img}
                          alt={`${listing.title} - صورة ${idx + 2}`}
                          objectFit="contain"
                          fallbackNode={<ListingPlaceholder compact />}
                          className="w-full h-full"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className={`${showImageColumn ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col gap-4`}>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1E293B] leading-snug">
                {listing.title}
              </h1>

              {listing.description ? (
                <div className="space-y-2">
                  <h2 className="text-base font-bold text-[#1E293B]">التفاصيل</h2>
                  <p className="text-sm sm:text-base text-[#334155] leading-relaxed whitespace-pre-line">
                    {listing.description}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-2 mt-auto">
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-amber px-6 py-2.5 text-sm font-bold gap-2"
                  >
                    <span>فتح الرابط</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : null}
                <Link to="/" className="btn-outline px-5 py-2.5 text-sm font-bold gap-1.5">
                  <ArrowRight className="w-4 h-4" />
                  العودة للرئيسية
                </Link>
              </div>
            </div>
          </div>
        </article>

        {related.length > 0 ? (
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-[#1E293B]">محتوى مشابه</h2>
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {related.map((item) => (
                <ListingCard key={item.id} listing={item} />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {fullscreenSrc ? (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveImageIndex(null)}
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-2"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveImageIndex(null);
            }}
            aria-label="إغلاق"
            className="fixed top-4 right-4 z-10 bg-white/90 text-[#0F172A] px-3.5 py-2 rounded-lg text-sm font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>

          <SmartImage
            src={fullscreenSrc}
            alt={listing.title}
            objectFit="contain"
            loading="eager"
            className="w-screen h-screen"
          />
        </div>
      ) : null}
    </>
  );
}
