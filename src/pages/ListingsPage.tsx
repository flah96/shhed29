import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal } from 'lucide-react';
import { ListingCard } from '../components/ListingCard';
import { SeoHead } from '../components/SeoHead';
import {
  fetchPublishedListings,
  fetchSections,
} from '../lib/listingsFirestoreService';
import type { CustomSection, Listing } from '../types';

type SortOption = 'newest' | 'oldest';

export function ListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [listings, setListings] = useState<Listing[]>([]);
  const [sections, setSections] = useState<CustomSection[]>([]);
  const [loading, setLoading] = useState(true);

  const q = searchParams.get('q') || '';
  const sectionId = searchParams.get('section') || '';
  const sort = (searchParams.get('sort') || 'newest') as SortOption;

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [data, secData] = await Promise.all([
          fetchPublishedListings(200),
          fetchSections(),
        ]);
        if (active) {
          setListings(data);
          setSections(secData);
        }
      } catch {
        if (active) {
          setListings([]);
          setSections([]);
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

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const filtered = useMemo(() => {
    const qNorm = q.trim().toLowerCase();

    const list = listings.filter((item) => {
      if (sectionId && item.sectionId !== sectionId) return false;
      if (qNorm) {
        const hay = `${item.title} ${item.description}`.toLowerCase();
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });

    if (sort === 'oldest') {
      return [...list].sort(
        (a, b) => (a.updatedAt?.toMillis() || 0) - (b.updatedAt?.toMillis() || 0),
      );
    }
    return list;
  }, [listings, q, sectionId, sort]);

  return (
    <>
      <SeoHead
        title="تصفح المحتوى — سدنويا"
        description="تصفح جميع المنشورات والوسائط في سدنويا حسب القسم."
      />

      <div className="sudnoya-container py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1E293B]">
              تصفح <span className="heading-highlight-navy">المحتوى</span>
            </h1>
            <p className="text-sm text-[#5B6B7F] mt-1 tabular-nums">
              {loading ? 'جارٍ التحميل...' : `عرض ${filtered.length} عنصر`}
            </p>
          </div>
          {(q || sectionId || sort !== 'newest') ? (
            <button
              type="button"
              onClick={clearFilters}
              className="btn-outline px-4 py-2 text-xs font-bold cursor-pointer"
            >
              مسح الفلاتر
            </button>
          ) : null}
        </div>

        {/* Filters box */}
        <div className="card-flat p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B3B60]">
            <SlidersHorizontal className="w-4 h-4" />
            <span>البحث والتصفية</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative lg:col-span-2 flex items-center">
              <Search className="w-4 h-4 text-[#5B6B7F] absolute right-3 pointer-events-none" />
              <input
                type="text"
                value={q}
                onChange={(e) => updateParam('q', e.target.value)}
                placeholder="ابحث بكلمة أو عنوان..."
                className="input-flat w-full pr-9 pl-3 py-2 text-sm"
              />
            </div>

            <select
              value={sectionId}
              onChange={(e) => updateParam('section', e.target.value)}
              aria-label="القسم"
              className="input-flat px-3 py-2 text-sm"
            >
              <option value="">كل الأقسام</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              aria-label="الترتيب"
              className="input-flat px-3 py-2 text-sm"
            >
              <option value="newest">الأحدث</option>
              <option value="oldest">الأقدم</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card-flat h-72 animate-pulse bg-white" />
            ))}
          </div>
        ) : filtered.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filtered.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        ) : (
          <div className="surface-muted p-10 text-center space-y-2">
            <p className="font-bold text-[#1E293B]">لا توجد عناصر مطابقة حالياً</p>
            <p className="text-sm text-[#5B6B7F]">
              جرّب تغيير كلمات البحث أو اختيار قسم آخر.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
