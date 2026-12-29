import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { sanitizeId } from '../../lib/format';
import { deleteSection, saveSection } from '../../lib/listingsFirestoreService';
import type { CustomSection, Listing } from '../../types';

interface Props {
  sections: CustomSection[];
  listings: Listing[];
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

interface SectionForm {
  id: string;
  name: string;
  sortOrder: string;
}

const inputThemeClass =
  'w-full rounded-lg border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none focus:border-[#0B3B60] dark:focus:border-sky-400';

const outlineBtnClass =
  'rounded-lg border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#334155] inline-flex items-center justify-center transition-colors';

export function AdminSectionsTab({ sections, listings, onChanged, onNotify }: Props) {
  const [editing, setEditing] = useState<SectionForm | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setIsNew(true);
    setEditing({
      id: '',
      name: '',
      sortOrder: String(sections.length + 1),
    });
  };

  const openEdit = (s: CustomSection) => {
    setIsNew(false);
    setEditing({
      id: s.id,
      name: s.name,
      sortOrder: String(s.sortOrder),
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) {
      onNotify('يرجى إدخال اسم القسم.');
      return;
    }
    setSaving(true);
    try {
      const id = isNew ? sanitizeId(`sec-${Date.now()}`) : editing.id;
      const orderNum = Number(editing.sortOrder);
      await saveSection(
        {
          id,
          name: editing.name,
          sortOrder: Number.isFinite(orderNum) ? orderNum : 0,
        },
        isNew,
      );
      setEditing(null);
      await onChanged();
      onNotify(isNew ? 'تمت إضافة القسم بنجاح.' : 'تم تحديث القسم.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'تعذر حفظ القسم.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: CustomSection) => {
    const count = listings.filter((l) => l.sectionId === s.id).length;
    const msg =
      count > 0
        ? `حذف القسم "${s.name}"؟ يوجد بداخله ${count} عنصر (لن تُحذف العناصر نفسها لكن ستبقى دون قسم).`
        : `حذف القسم "${s.name}"؟`;
    if (!window.confirm(msg)) return;
    try {
      await deleteSection(s.id);
      await onChanged();
      onNotify('تم حذف القسم.');
    } catch {
      onNotify('تعذر حذف القسم.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#5B6B7F] dark:text-slate-300">
          أضف الأقسام التي تريدها ليظهر كل قسم كبطاقة أفقية في الصفحة الرئيسية ينسدل محتواها عند الضغط عليها.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="btn-primary px-5 py-2 text-xs sm:text-sm font-bold gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          إضافة قسم جديد
        </button>
      </div>

      {editing ? (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0] dark:border-white/15">
            <h3 className="text-lg font-bold text-[#1E293B] dark:text-white">
              {isNew ? 'إضافة قسم جديد' : `تعديل: ${editing.name}`}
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-[#5B6B7F] dark:text-slate-300">اسم القسم *</span>
              <input
                type="text"
                required
                maxLength={100}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="مثال: أخبار، فيديوهات، مقالات..."
                className={`${inputThemeClass} px-3.5 py-2 text-sm`}
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#5B6B7F] dark:text-slate-300">الترتيب</span>
              <input
                type="number"
                min="0"
                max="10000"
                value={editing.sortOrder}
                onChange={(e) => setEditing({ ...editing, sortOrder: e.target.value })}
                className={`${inputThemeClass} px-3.5 py-2 text-sm tabular-nums`}
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-6 py-2 text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'جارٍ الحفظ...' : 'حفظ القسم'}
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

      <div className="space-y-2.5">
        {sections.map((s) => {
          const count = listings.filter((l) => l.sectionId === s.id).length;
          return (
            <div
              key={s.id}
              className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#111827] p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h4 className="font-bold text-[#1E293B] dark:text-white truncate">{s.name}</h4>
                <p className="text-xs text-[#5B6B7F] dark:text-slate-400 tabular-nums mt-0.5">
                  الترتيب: {s.sortOrder} · {count} عنصر
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  aria-label={`تعديل ${s.name}`}
                  className={`${outlineBtnClass} w-9 h-9 cursor-pointer`}
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(s)}
                  aria-label={`حذف ${s.name}`}
                  className={`${outlineBtnClass} w-9 h-9 text-[#B42318] dark:text-red-300 cursor-pointer`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}

        {sections.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-[#111827] p-8 text-center text-sm text-[#5B6B7F] dark:text-slate-300">
            لا توجد أقسام مضافة بعد. الصفحة الرئيسية تعرض حالياً اسم «سدنويا» فقط.
          </div>
        ) : null}
      </div>
    </div>
  );
}
