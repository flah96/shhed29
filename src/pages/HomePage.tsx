import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Tv } from 'lucide-react';
import { ListingCard } from '../components/ListingCard';
import { MediaViewerModal } from '../components/MediaViewerModal';
import { SeoHead } from '../components/SeoHead';
import { TvChannelsSection } from '../components/TvChannelsSection';
import {
  fetchPublishedListings,
  fetchSections,
} from '../lib/listingsFirestoreService';
import type { CustomSection, Listing } from '../types';

export function HomePage() {
  const [sections, setSections] = useState<CustomSection[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [showLiveTv, setShowLiveTv] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<Listing | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [secData, listData] = await Promise.all([
          fetchSections(),
          fetchPublishedListings(200),
        ]);
        if (!active) return;
        setSections(secData);
        setListings(listData);
      } catch {
        if (active) {
          setSections([]);
          setListings([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const openSection = useMemo(
    () => sections.find((s) => s.id === openSectionId) || null,
    [sections, openSectionId],
  );

  const openSectionItems = useMemo(() => {
    if (!openSectionId) return [];
    return listings.filter((item) => item.sectionId === openSectionId);
  }, [listings, openSectionId]);

  const handleToggleSection = (id: string) => {
    setShowLiveTv(false);
    setOpenSectionId((curr) => (curr === id ? null : id));
  };

  const handleToggleLiveTv = () => {
    setOpenSectionId(null);
    setShowLiveTv((curr) => !curr);
  };

  return (
    <>
      <SeoHead
        title="سدنويا"
        description="منصة سدنويا 2027"
      />

      <section className="bg-gradient-to-b from-[#F8FAFC] to-white flex flex-col">
        {/* Full-width horizontal banner directly under the header */}
        <div className="w-full bg-[#0B3B60] py-8 sm:py-10 text-center">
          <div className="sudnoya-container">
            <h1 className="text-4xl sm:text-6xl font-bold !text-white tracking-tight">
              سدنويا
            </h1>
          </div>
        </div>

        <div className="sudnoya-container py-10 sm:py-12 space-y-8 sm:space-y-10">
          {loading ? (
            <div className="grid grid-cols-4 gap-2 sm:gap-4 max-w-4xl mx-auto">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-2xl bg-[#E2E8F0]/70 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="space-y-5 max-w-5xl mx-auto">
              {/* Responsive section cards grid so no card is clipped on mobile */}
              <div
                role="tablist"
                aria-label="أقسام الموقع"
                className="flex flex-wrap items-stretch justify-center gap-3 sm:gap-4"
              >
                {sections.map((section) => {
                  const isOpen = !showLiveTv && openSectionId === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      role="tab"
                      aria-selected={isOpen}
                      aria-expanded={isOpen}
                      onClick={() => handleToggleSection(section.id)}
                      className={`flex-1 min-w-[130px] max-w-[220px] sm:min-w-[170px] px-5 py-4 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer shadow-sm hover:shadow-md ${
                        isOpen
                          ? 'bg-[#0B3B60] text-white border-[#0B3B60] shadow-md'
                          : 'bg-white text-[#1E293B] border-[#E2E8F0] hover:border-[#0B3B60]/50'
                      }`}
                    >
                      <span className="font-bold text-sm sm:text-base whitespace-nowrap">
                        {section.name}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-white shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#5B6B7F] shrink-0" />
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  role="tab"
                  aria-selected={showLiveTv}
                  aria-expanded={showLiveTv}
                  onClick={handleToggleLiveTv}
                  className={`flex-1 min-w-[130px] max-w-[220px] sm:min-w-[170px] px-5 py-4 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer shadow-sm hover:shadow-md ${
                    showLiveTv
                      ? 'bg-[#0B3B60] text-white border-[#0B3B60] shadow-md'
                      : 'bg-white text-[#1E293B] border-[#E2E8F0] hover:border-[#0B3B60]/50'
                  }`}
                >
                  <span className="font-bold text-sm sm:text-base whitespace-nowrap flex items-center gap-2">
                    <Tv className="w-4 h-4 shrink-0" />
                    <span>القنوات الحية</span>
                  </span>
                  {showLiveTv ? (
                    <ChevronUp className="w-4 h-4 text-white shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#5B6B7F] shrink-0" />
                  )}
                </button>
              </div>

              {/* Live TV section */}
              {showLiveTv ? <TvChannelsSection /> : null}

              {/* Single expandable dropdown content directly underneath the cards */}
              {!showLiveTv && openSection ? (
                <div
                  role="tabpanel"
                  aria-label={openSection.name}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3 sm:p-6 space-y-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                    <h2 className="text-lg sm:text-xl font-bold text-[#0B3B60]">
                      {openSection.name}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setOpenSectionId(null)}
                      className="px-3.5 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-bold text-[#5B6B7F] hover:text-[#0B3B60] hover:border-[#0B3B60]/40 transition-colors cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>

                  {openSectionItems.length > 0 ? (
                    <div className="grid grid-cols-4 gap-2 sm:gap-4">
                      {openSectionItems.map((item) => (
                        <ListingCard
                          key={item.id}
                          listing={item}
                          onSelect={(chosen) => setSelectedMedia(chosen)}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-[#5B6B7F] text-center py-8">
                      لا يوجد محتوى في هذا القسم بعد.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      <MediaViewerModal
        item={selectedMedia}
        items={openSectionItems}
        onSelectItem={(chosen) => setSelectedMedia(chosen)}
        onClose={() => setSelectedMedia(null)}
      />
    </>
  );
}
