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
        <p className="text-sm text-[#5B6B7F]">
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
        <form onSubmit={handleSave} className="card-flat p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
            <h3 className="text-lg font-bold text-[#1E293B]">
              {isNew ? 'إضافة قسم جديد' : `تعديل: ${editing.name}`}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="btn-outline w-9 h-9 cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-xs font-bold text-[#5B6B7F]">اسم القسم *</span>
              <input
                type="text"
                required
                maxLength={100}
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="مثال: أخبار، فيديوهات، مقالات..."
                className="input-flat w-full px-3.5 py-2 text-sm"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs font-bold text-[#5B6B7F]">الترتيب</span>
              <input
                type="number"
                min="0"
                max="10000"
                value={editing.sortOrder}
                onChange={(e) => setEditing({ ...editing, sortOrder: e.target.value })}
                className="input-flat w-full px-3.5 py-2 text-sm tabular-nums"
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
              className="btn-outline px-4 py-2 text-sm font-bold cursor-pointer"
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
              className="card-flat p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <h4 className="font-bold text-[#1E293B] truncate">{s.name}</h4>
                <p className="text-xs text-[#5B6B7F] tabular-nums mt-0.5">
                  الترتيب: {s.sortOrder} · {count} عنصر
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  aria-label={`تعديل ${s.name}`}
                  className="btn-outline w-9 h-9 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(s)}
                  aria-label={`حذف ${s.name}`}
                  className="btn-outline w-9 h-9 text-[#B42318] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}

        {sections.length === 0 ? (
          <div className="surface-muted p-8 text-center text-sm text-[#5B6B7F]">
            لا توجد أقسام مضافة بعد. الصفحة الرئيسية تعرض حالياً اسم «سدنويا» فقط.
          </div>
        ) : null}
      </div>
    </div>
  );
}
