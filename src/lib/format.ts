import type { Timestamp } from 'firebase/firestore';

export function formatArabicDate(ts: Timestamp | null | undefined): string {
  if (!ts) return 'غير محدد';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(String(ts));
    if (Number.isNaN(date.getTime())) return 'غير محدد';
    return new Intl.DateTimeFormat('ar-SD', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return 'غير محدد';
  }
}

export function sanitizeId(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
  return cleaned || `id-${Date.now()}`;
}

export function getFeedDisplayLabel(feedUrl: string, fallbackId?: string): string {
  const trimmed = (feedUrl || '').trim();
  if (trimmed) {
    try {
      const host = new URL(trimmed).hostname.replace(/^www\./, '');
      if (host) return host;
    } catch {
      // Ignore URL parsing errors
    }
  }
  return fallbackId ? `رابط (${fallbackId.slice(0, 24)})` : 'رابط مخصص';
}
