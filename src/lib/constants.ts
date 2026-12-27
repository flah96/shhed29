import type { FeedFormat } from '../types';

export const FALLBACK_LISTING_IMAGE = '/src/assets/images/sudnoya_og_banner_1798268764563.jpg';
export const FALLBACK_OG_IMAGE = '/src/assets/images/sudnoya_og_banner_1798268764563.jpg';

export const DEFAULT_CONTACT_EMAIL = 'flah.king4@gmail.com';

export const FEED_FORMAT_LABELS: Record<FeedFormat, string> = {
  auto: 'تلقائي',
  json: 'رابط بيانات JSON',
  rss: 'تغذية RSS / XML',
};

export function isValidSafeHttpsUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function safeExternalHref(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
