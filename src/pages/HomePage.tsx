import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { ListingCard } from '../components/ListingCard';
import { SeoHead } from '../components/SeoHead';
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
    setOpenSectionId((curr) => (curr === id ? null : id));
  };

  return (
    <>
      <SeoHead
        title="سدنويا"
        description="منصة سدنويا 2027"
      />

      <section className="bg-white min-h-[60vh] flex flex-col justify-center">
        <div className="sudnoya-container py-16 sm:py-24 space-y-10">
          <div className="text-center">
            <h1 className="text-4xl sm:text-6xl font-bold text-[#0B3B60] tracking-tight">
              سدنويا
            </h1>
          </div>

          {!loading && sections.length > 0 ? (
            <div className="space-y-4">
              {/* Horizontal section cards row */}
              <div
                role="tablist"
                aria-label="أقسام الموقع"
                className="flex flex-row items-stretch gap-3 overflow-x-auto pb-2"
              >
                {sections.map((section) => {
                  const isOpen = openSectionId === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      role="tab"
                      aria-selected={isOpen}
                      aria-expanded={isOpen}
                      onClick={() => handleToggleSection(section.id)}
                      className={`shrink-0 min-w-[150px] sm:min-w-[190px] px-5 py-4 rounded border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        isOpen
                          ? 'bg-[#0B3B60] text-white border-[#0B3B60]'
                          : 'bg-white text-[#1E293B] border-[#E2E8F0] hover:border-[#0B3B60]'
                      }`}
                    >
                      <span className="font-bold text-sm sm:text-base whitespace-nowrap">
                        {section.name}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#F29C1F] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#5B6B7F] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Single expandable dropdown content directly underneath the horizontal cards */}
              {openSection ? (
                <div
                  role="tabpanel"
                  aria-label={openSection.name}
                  className="bg-[#F4F6F9] border border-[#E2E8F0] rounded p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                    <h2 className="text-lg sm:text-xl font-bold text-[#0B3B60]">
                      {openSection.name}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setOpenSectionId(null)}
                      className="text-xs font-bold text-[#5B6B7F] hover:text-[#0B3B60] cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>

                  {openSectionItems.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {openSectionItems.map((item) => (
                        <ListingCard key={item.id} listing={item} />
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
          ) : null}
        </div>
      </section>
    </>
  );
}
