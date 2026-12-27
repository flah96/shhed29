import { useState } from 'react';
import { saveSettings } from '../../lib/firestoreService';
import type { SiteSettings } from '../../types';

interface Props {
  settings: SiteSettings;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AdminSettingsTab({ settings, onChanged, onNotify }: Props) {
  const [contactEmail, setContactEmail] = useState(settings.contactEmail);
  const [gaMeasurementId, setGaMeasurementId] = useState(settings.gaMeasurementId);
  const [searchConsoleCode, setSearchConsoleCode] = useState(settings.searchConsoleCode);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSettings({
        contactEmail,
        gaMeasurementId,
        searchConsoleCode,
      });
      await onChanged();
      onNotify('تم حفظ الإعدادات بنجاح.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'تعذر حفظ الإعدادات.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="card-flat p-6 space-y-4 max-w-2xl">
      <h3 className="text-lg font-bold text-[#1E293B]">إعدادات الموقع والتحليلات</h3>

      <label className="space-y-1.5 block">
        <span className="text-xs font-bold text-[#5B6B7F]">البريد الإلكتروني لصفحة «اتصل بنا»</span>
        <input
          type="email"
          dir="ltr"
          required
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          className="input-flat w-full px-3.5 py-2 text-sm font-latin"
        />
      </label>

      <label className="space-y-1.5 block">
        <span className="text-xs font-bold text-[#5B6B7F]">
          معرّف Google Analytics 4 (اختياري — مثال: G-XXXXXXXXXX)
        </span>
        <input
          type="text"
          dir="ltr"
          value={gaMeasurementId}
          onChange={(e) => setGaMeasurementId(e.target.value)}
          placeholder="G-XXXXXXXXXX"
          className="input-flat w-full px-3.5 py-2 text-sm font-latin"
        />
      </label>

      <label className="space-y-1.5 block">
        <span className="text-xs font-bold text-[#5B6B7F]">
          رمز التحقق في Google Search Console (اختياري)
        </span>
        <input
          type="text"
          dir="ltr"
          value={searchConsoleCode}
          onChange={(e) => setSearchConsoleCode(e.target.value)}
          placeholder="content value only"
          className="input-flat w-full px-3.5 py-2 text-sm font-latin"
        />
      </label>

      <button
        type="submit"
        disabled={saving}
        className="btn-primary px-6 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-50"
      >
        {saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}
      </button>
    </form>
  );
}
