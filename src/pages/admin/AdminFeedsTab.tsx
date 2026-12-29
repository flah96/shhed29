import { useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { FEED_FORMAT_LABELS } from '../../lib/constants';
import { extractDriveFolderId, fetchDriveImages } from '../../lib/driveFolderImages';
import {
  fetchAndParseFeed,
  parseOfficialFeedContent,
  SAMPLE_FEED_JSON,
} from '../../lib/feedSyncService';
import {
  deleteFeedSource,
  recordFeedSyncError,
  saveFeedSource,
  syncFeedListingsToFirestore,
} from '../../lib/listingsFirestoreService';
import { formatArabicDate, getFeedDisplayLabel, sanitizeId } from '../../lib/format';
import type {
  CustomSection,
  FeedFormat,
  FeedSource,
  Listing,
} from '../../types';

interface Props {
  feeds: FeedSource[];
  listings: Listing[];
  sections: CustomSection[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface FeedForm {
  id: string;
  feedUrl: string;
  format: FeedFormat;
  sectionId: string;
  autoPublish: boolean;
  active: boolean;
}

function emptyFeedForm(defaultSectionId = ''): FeedForm {
  return {
    id: '',
    feedUrl: '',
    format: 'auto',
    sectionId: defaultSectionId,
    autoPublish: true,
    active: true,
  };
}

function isGoogleDriveFolderUrl(url: string): boolean {
  return /drive\.google\.com\/drive\/folders\//i.test(url.trim());
}

function buildDriveImageUrls(fileId: string, preferredUrl?: string): string[] {
  const candidates = [
    preferredUrl?.trim(),
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1600`,
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1600`,
    `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`,
  ].filter((u): u is string => Boolean(u));

  return Array.from(new Set(candidates));
}

async function loadFeedItems(source: FeedSource): Promise<Listing[]> {
  if (isGoogleDriveFolderUrl(source.feedUrl)) {
    const folderId = extractDriveFolderId(source.feedUrl);
    const images = await fetchDriveImages(folderId);
    const now = Date.now();

    return images.map((img, index) => {
      const urls = buildDriveImageUrls(img.id, img.thumbnailUrl || img.url);
      const primaryUrl = urls[0] || '';
      const cleanTitle = img.name.replace(/\.[^.]+$/, '') || `صورة ${index + 1}`;

      return {
        id: sanitizeId(`gdrive-${source.id}-${img.id}`),
        feedId: source.id,
        sectionId: source.sectionId || '',
        title: cleanTitle,
        description: `صورة مجلوبة من Google Drive (${img.name})`,
        image: primaryUrl,
        imageUrl: primaryUrl,
        thumbnailUrl: img.thumbnailUrl || primaryUrl,
        images: urls,
        imageCandidates: urls,
        url: `https://drive.google.com/file/d/${img.id}/view`,
        status: source.autoPublish ? 'published' : 'draft',
        createdAt: now,
        updatedAt: now,
      };
    }) as unknown as Listing[];
  }

  return fetchAndParseFeed(source);
}

const inputThemeClass =
  'w-full rounded-lg border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none focus:border-[#0B3B60] dark:focus:border-sky-400';

const outlineBtnClass =
  'rounded-lg border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#334155] inline-flex items-center justify-center transition-colors';

export function AdminFeedsTab({ feeds, listings, sections, onChanged, onNotify }: Props) {
  const [editing, setEditing] = useState<FeedForm | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);

  const [importTarget, setImportTarget] = useState<FeedSource | null>(null);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const openNew = () => {
    setIsNew(true);
    setEditing(emptyFeedForm(sections[0]?.id || ''));
  };

  const openEdit = (f: FeedSource) => {
    setIsNew(false);
    setEditing({
      id: f.id,
      feedUrl: f.feedUrl,
      format: f.format,
      sectionId: f.sectionId || '',
      autoPublish: f.autoPublish,
      active: f.active,
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanUrl = editing.feedUrl.trim();
    if (cleanUrl && !cleanUrl.startsWith('https://')) {
      onNotify('يجب أن يبدأ الرابط بـ https://');
      return;
    }
    setSaving(true);
    try {
      const derivedId = isNew
        ? sanitizeId(
            cleanUrl
              ? `${getFeedDisplayLabel(cleanUrl)}-${Date.now()}`
              : `feed-${Date.now()}`,
          )
        : editing.id;

      const savedId = await saveFeedSource(
        {
          id: derivedId,
          feedUrl: cleanUrl,
          format: editing.format,
          sectionId: editing.sectionId,
          autoPublish: editing.autoPublish,
          active: editing.active,
        },
        isNew,
      );

      let syncMessage = '';
      if (cleanUrl && editing.active) {
        const savedSource: FeedSource = {
          id: savedId,
          feedUrl: cleanUrl,
          format: editing.format,
          sectionId: editing.sectionId,
          autoPublish: editing.autoPublish,
          active: editing.active,
          lastSyncedAt: null,
          lastSyncSummary: '',
          createdAt: null,
          updatedAt: null,
        };
        try {
          const parsed = await loadFeedItems(savedSource);
          if (parsed.length === 0) {
            const msg = 'الرابط يعمل لكنه لا يحتوي على أي محتوى حالياً.';
            await recordFeedSyncError(savedId, msg);
            syncMessage = ` — ${msg}`;
          } else {
            const existingIds = new Set(listings.map((l) => l.id));
            const { added, updated } = await syncFeedListingsToFirestore(
              savedSource,
              parsed,
              existingIds,
            );
            syncMessage = ` — تم جلب ${added} عنصر جديد و${updated} محدّث${savedSource.autoPublish ? ' ونُشرت تلقائياً' : ' كمسودات'}.`;
          }
        } catch (syncError) {
          const msg = syncError instanceof Error ? syncError.message : 'تعذر مزامنة الرابط.';
          await recordFeedSyncError(savedId, msg).catch(() => {});
          syncMessage = ` — فشل الجلب الفوري: ${msg}`;
        }
      }

      setEditing(null);
      await onChanged();
      onNotify(
        `${isNew ? 'تمت إضافة الرابط' : 'تم تحديث الرابط'}${syncMessage || (cleanUrl ? '.' : ' (يمكنك رفع ملف تغذية له الآن).')}`,
      );
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'تعذر الحفظ.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (f: FeedSource) => {
    const label = getFeedDisplayLabel(f.feedUrl, f.id);
    if (!window.confirm(`حذف رابط التغذية "${label}"؟`)) return;
    try {
      await deleteFeedSource(f.id);
      await onChanged();
      onNotify('تم حذف الرابط.');
    } catch {
      onNotify('تعذر حذف الرابط.');
    }
  };

  const handleSyncOne = async (f: FeedSource) => {
    const label = getFeedDisplayLabel(f.feedUrl, f.id);
    setSyncingId(f.id);
    try {
      const parsed = await loadFeedItems(f);
      if (parsed.length === 0) {
        const msg = 'الرابط يعمل لكنه لا يحتوي على أي محتوى حالياً.';
        await recordFeedSyncError(f.id, msg).catch(() => {});
        await onChanged();
        onNotify(`"${label}": ${msg}`);
        return;
      }
      const existingIds = new Set(listings.map((l) => l.id));
      const { added, updated } = await syncFeedListingsToFirestore(f, parsed, existingIds);
      await onChanged();
      onNotify(
        `تمت مزامنة "${label}": ${added} عنصر جديد، ${updated} محدّث${f.autoPublish ? ' (نُشرت تلقائياً)' : ' (محفوظة كمسودات)'}.`,
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'تعذر مزامنة الرابط.';
      await recordFeedSyncError(f.id, msg).catch(() => {});
      await onChanged();
      onNotify(`فشل جلب "${label}": ${msg}`);
    } finally {
      setSyncingId(null);
    }
  };

  const handleSyncAll = async () => {
    const activeFeeds = feeds.filter((f) => f.active && f.feedUrl.startsWith('https://'));
    if (activeFeeds.length === 0) {
      onNotify('لا توجد روابط نشطة حالياً.');
      return;
    }
    setSyncingAll(true);
    const existingIds = new Set(listings.map((l) => l.id));
    let totalAdded = 0;
    let totalUpdated = 0;
    let failed = 0;
    for (const f of activeFeeds) {
      try {
        const parsed = await loadFeedItems(f);
        if (parsed.length === 0) {
          await recordFeedSyncError(f.id, 'الرابط يعمل لكنه لا يحتوي على محتوى حالياً.').catch(() => {});
          continue;
        }
        const { added, updated } = await syncFeedListingsToFirestore(f, parsed, existingIds);
        totalAdded += added;
        totalUpdated += updated;
      } catch (err) {
        failed += 1;
        const msg = err instanceof Error ? err.message : 'تعذر مزامنة الرابط.';
        await recordFeedSyncError(f.id, msg).catch(() => {});
      }
    }
    setSyncingAll(false);
    await onChanged();
    onNotify(
      `انتهت مزامنة الروابط النشطة: ${totalAdded} عنصر جديد، ${totalUpdated} محدّث${failed > 0 ? `، وفشل ${failed} رابط` : ''}.`,
    );
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportText(reader.result);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleImportSubmit = async () => {
    if (!importTarget || !importText.trim()) {
      onNotify('الصق محتوى الملف أو ارفعه أولاً.');
      return;
    }
    setImporting(true);
    try {
      const parsed = parseOfficialFeedContent(importText, importTarget);
      if (parsed.length === 0) {
        onNotify('لم يتم العثور على محتوى صالح داخل الملف.');
        return;
      }
      const existingIds = new Set(listings.map((l) => l.id));
      const { added, updated } = await syncFeedListingsToFirestore(
        importTarget,
        parsed,
        existingIds,
      );
      setImportText('');
      setImportTarget(null);
      await onChanged();
      onNotify(
        `تم الاستيراد: ${added} عنصر جديد، ${updated} محدّث${importTarget.autoPublish ? ' ونُشرت تلقائياً' : ''}.`,
      );
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'تعذر تحليل الملف.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#5B6B7F] dark:text-slate-300">
          أضف أي رابط JSON أو RSS أو صفحة ويب أو فيديو ليُجلب ويُنشر تلقائياً.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {feeds.some((f) => f.active && f.feedUrl) ? (
            <button
              type="button"
              onClick={() => void handleSyncAll()}
              disabled={syncingAll}
              className="btn-amber px-4 py-2 text-xs sm:text-sm font-bold gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${syncingAll ? 'animate-spin' : ''}`} />
              {syncingAll ? 'جارٍ المزامنة...' : 'مزامنة كل الروابط النشطة'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={openNew}
            className="btn-primary px-5 py-2 text-xs sm:text-sm font-bold gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            إضافة رابط جديد
          </button>
        </div>
      </div>

      {editing ? (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0] dark:border-white/15">
            <h3 className="text-lg font-bold text-[#1E293B] dark:text-white">
              {isNew ? 'إضافة رابط تغذية' : `تعديل: ${getFeedDisplayLabel(editing.feedUrl, editing.id)}`}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className={`${outlineBtnClass} w-9 h-9 cursor-pointer`}
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="space-y-1 sm:col-span-2 lg:col-span-3">
              <span className="text-xs font-bold text-[#5B6B7F] dark:text-slate-300">الرابط (https://)</span>
              <input
                type="url"
                dir="ltr"
                value={editing.feedUrl}
                onChange={(e) => setEditing({ ...editing, feedUrl: e.target.value })}
                placeholder="https://example.com/feed.json أو https://www.tiktok.com/@user/video/..."
                className={`${inputThemeClass} px-3.5 py-2 text-sm font-latin`}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#5B6B7F] dark:text-slate-300">نوع الرابط</span>
              <select
                value={editing.format}
                onChange={(e) => setEditing({ ...editing, format: e.target.value as FeedFormat })}
                className={`${inputThemeClass} px-3.5 py-2 text-sm`}
              >
                {(['auto', 'json', 'rss'] as FeedFormat[]).map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {FEED_FORMAT_LABELS[fmt]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-[#5B6B7F] dark:text-slate-300">القسم الذي يُعرض فيه المحتوى</span>
              <select
                value={editing.sectionId}
                onChange={(e) => setEditing({ ...editing, sectionId: e.target.value })}
                className={`${inputThemeClass} px-3.5 py-2 text-sm font-bold`}
              >
                <option value="">بدون قسم (غير معروض في الرئيسية)</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-sm font-bold text-[#1E293B] dark:text-white cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={editing.autoPublish}
                onChange={(e) => setEditing({ ...editing, autoPublish: e.target.checked })}
                className="w-4 h-4 accent-[#0B3B60]"
              />
              <span>نشر المحتوى تلقائياً فور الجلب</span>
            </label>

            <label className="flex items-center gap-2 text-sm font-bold text-[#1E293B] dark:text-white cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                className="w-4 h-4 accent-[#0B3B60]"
              />
              <span>رابط نشط للمزامنة الجماعية</span>
            </label>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-6 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'جارٍ الحفظ والمزامنة...' : 'حفظ ومزامنة الرابط'}
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className={`${outlineBtnClass} px-4 py-2 text-sm font-bold cursor-pointer`}
            >
              إلغاء
            </button>
          </div>
        </form>
      ) : null}

      {importTarget ? (
        <div className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0] dark:border-white/15">
            <div>
              <h3 className="text-base font-bold text-[#1E293B] dark:text-white">
                استيراد ملف تغذية: {getFeedDisplayLabel(importTarget.feedUrl, importTarget.id)}
              </h3>
              <p className="text-xs text-[#5B6B7F] dark:text-slate-300 mt-1">
                استخدم هذا الخيار إذا أردت لصق محتوى JSON أو RSS/XML أو رفعه مباشرة من جهازك.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setImportTarget(null);
                setImportText('');
              }}
              className={`${outlineBtnClass} w-9 h-9 cursor-pointer`}
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setImportText(SAMPLE_FEED_JSON)}
              className={`${outlineBtnClass} px-3.5 py-1.5 text-xs font-bold cursor-pointer`}
            >
              إدراج نموذج تجريبي للتنسيق
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`${outlineBtnClass} px-3.5 py-1.5 text-xs font-bold gap-1.5 cursor-pointer`}
            >
              <Upload className="w-3.5 h-3.5" />
              رفع ملف من الجهاز
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.xml,.rss,.txt,.html"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>

          <textarea
            rows={8}
            dir="ltr"
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"listings": [...]} أو محتوى ملف RSS / XML'
            className={`${inputThemeClass} p-3 text-xs font-latin`}
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleImportSubmit()}
              disabled={importing}
              className="btn-primary px-6 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {importing ? 'جارٍ الاستيراد والنشر...' : 'جلب ونشر العناصر الآن'}
            </button>
            <button
              type="button"
              onClick={() => {
                setImportTarget(null);
                setImportText('');
              }}
              className={`${outlineBtnClass} px-4 py-2 text-sm font-bold cursor-pointer`}
            >
              إلغاء
            </button>
          </div>
        </div>
      ) : null}

      <div className="space-y-3">
        {feeds.map((f) => {
          const count = listings.filter((l) => l.feedId === f.id).length;
          const assignedSection = sections.find((s) => s.id === f.sectionId);
          const label = getFeedDisplayLabel(f.feedUrl, f.id);
          return (
            <div
              key={f.id}
              className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#111827] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-bold text-[#1E293B] dark:text-white font-latin" dir="ltr">
                    {label}
                  </h4>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-bold rounded ${
                      f.active
                        ? 'bg-[#E8F1F8] dark:bg-sky-500/20 text-[#0B3B60] dark:text-sky-300'
                        : 'bg-[#F4F6F9] dark:bg-slate-800 text-[#5B6B7F] dark:text-slate-300'
                    }`}
                  >
                    {f.active ? 'نشط' : 'متوقف'}
                  </span>
                  {assignedSection ? (
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-[#0B3B60] dark:bg-sky-600 text-white">
                      {assignedSection.name}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-[#F4F6F9] dark:bg-slate-800 text-[#5B6B7F] dark:text-slate-300">
                      بدون قسم
                    </span>
                  )}
                  {f.autoPublish ? (
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded bg-[#FFF3DC] dark:bg-amber-500/25 text-[#8C5100] dark:text-amber-200 border border-amber-300/40 dark:border-amber-400/30">
                      نشر تلقائي
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[#5B6B7F] dark:text-slate-300 font-latin truncate" dir="ltr">
                  {f.feedUrl || 'بدون رابط مباشر — استيراد ملفات فقط'}
                </p>
                <p className="text-xs text-[#5B6B7F] dark:text-slate-400 flex flex-wrap gap-2">
                  <span className="tabular-nums">{count} عنصر محفوظ</span>
                  {f.lastSyncedAt ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>آخر مزامنة: {formatArabicDate(f.lastSyncedAt)}</span>
                    </>
                  ) : null}
                </p>
                {f.lastSyncSummary ? (
                  <p
                    className={`text-xs font-medium rounded px-2.5 py-1.5 inline-block ${
                      f.lastSyncSummary.startsWith('فشل')
                        ? 'bg-[#FEF3F2] dark:bg-red-950/60 border border-[#FECDCA] dark:border-red-500/40 text-[#B42318] dark:text-red-200'
                        : 'bg-[#E8F1F8] dark:bg-sky-500/20 text-[#0B3B60] dark:text-sky-200'
                    }`}
                  >
                    {f.lastSyncSummary}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {f.feedUrl ? (
                  <button
                    type="button"
                    onClick={() => void handleSyncOne(f)}
                    disabled={syncingId === f.id || syncingAll}
                    className="btn-amber px-3.5 h-9 text-xs font-bold gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingId === f.id ? 'animate-spin' : ''}`}
                    />
                    {syncingId === f.id ? 'جارٍ الجلب...' : 'مزامنة الآن'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setImportTarget(f);
                    setImportText('');
                  }}
                  className={`${outlineBtnClass} px-3 h-9 text-xs font-bold gap-1.5 cursor-pointer`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  رفع ملف
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(f)}
                  aria-label={`تعديل ${label}`}
                  className={`${outlineBtnClass} w-9 h-9 cursor-pointer`}
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(f)}
                  aria-label={`حذف ${label}`}
                  className={`${outlineBtnClass} w-9 h-9 text-[#B42318] dark:text-red-300 cursor-pointer`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}

        {feeds.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-[#111827] p-8 text-center space-y-3">
            <h4 className="font-bold text-[#1E293B] dark:text-white">لا توجد روابط تغذية مربوطة بعد</h4>
            <p className="text-sm text-[#5B6B7F] dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
              اضغط «إضافة رابط جديد» لإدخال الرابط، وسيتولى سدنويا جلب ونشر المحتوى والصور والفيديوهات تلقائياً.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
