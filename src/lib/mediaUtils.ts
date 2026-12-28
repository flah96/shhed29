export type VideoDescriptor =
  | {
      kind: 'iframe';
      provider: 'youtube' | 'vimeo' | 'dailymotion' | 'facebook' | 'tiktok';
      embedUrl: string;
      thumbnailUrl: string;
      originalUrl: string;
    }
  | {
      kind: 'direct';
      provider: 'video';
      embedUrl: string;
      thumbnailUrl: '';
      originalUrl: string;
    }
  | {
      kind: 'external';
      provider: 'link';
      embedUrl: '';
      thumbnailUrl: '';
      originalUrl: string;
    };

function extractYoutubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let candidate = '';
  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0] || '';
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v') || '';
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live', 'v'].includes(parts[0] || '')) {
        candidate = parts[1] || '';
      }
    }
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

function extractTiktokVideoId(url: URL): string | null {
  const match = url.pathname.match(/\/(?:video|photo)\/(\d{8,25})/);
  if (match) return match[1];
  const embedMatch = url.pathname.match(/\/embed\/(?:v2\/)?(\d{8,25})/);
  return embedMatch ? embedMatch[1] : null;
}

export function getVideoThumbnail(rawUrl: string | undefined): string {
  const parsed = parseVideoUrl(rawUrl || '');
  return parsed?.thumbnailUrl || '';
}

export function looksLikeVideoUrl(rawUrl: string | undefined): boolean {
  const desc = parseVideoUrl(rawUrl || '');
  return desc !== null && desc.kind !== 'external';
}

export function parseVideoUrl(rawUrl: string | undefined): VideoDescriptor | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !trimmed.startsWith('https://') || trimmed.length > 500) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

  // YouTube
  const ytId = extractYoutubeId(url);
  if (ytId) {
    return {
      kind: 'iframe',
      provider: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      originalUrl: trimmed,
    };
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = url.pathname.match(/\/(?:video\/)?(\d{5,15})(?:\/|$)/);
    if (match) {
      return {
        kind: 'iframe',
        provider: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        thumbnailUrl: '',
        originalUrl: trimmed,
      };
    }
  }

  // Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const match =
      host === 'dai.ly'
        ? url.pathname.match(/^\/([a-zA-Z0-9]+)$/)
        : url.pathname.match(/\/video\/([a-zA-Z0-9]+)/);
    if (match) {
      return {
        kind: 'iframe',
        provider: 'dailymotion',
        embedUrl: `https://www.dailymotion.com/embed/video/${match[1]}`,
        thumbnailUrl: '',
        originalUrl: trimmed,
      };
    }
  }

  // TikTok
  if (
    host === 'tiktok.com' ||
    host.endsWith('.tiktok.com') ||
    host === 'vm.tiktok.com' ||
    host === 'vt.tiktok.com'
  ) {
    const tiktokId = extractTiktokVideoId(url);
    if (tiktokId) {
      return {
        kind: 'iframe',
        provider: 'tiktok',
        embedUrl: `https://www.tiktok.com/embed/v2/${tiktokId}`,
        thumbnailUrl: '',
        originalUrl: trimmed,
      };
    }
  }

  // Facebook video
  if (
    host === 'facebook.com' ||
    host === 'fb.watch' ||
    host === 'web.facebook.com'
  ) {
    if (
      host === 'fb.watch' ||
      /\/(videos|reel|watch)\b/i.test(url.pathname) ||
      url.searchParams.has('v')
    ) {
      return {
        kind: 'iframe',
        provider: 'facebook',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(trimmed)}&show_text=false`,
        thumbnailUrl: '',
        originalUrl: trimmed,
      };
    }
  }

  // Direct video files (mp4 / webm / ogg / m4v / mov)
  if (/\.(mp4|webm|ogg|m4v|mov)$/i.test(url.pathname)) {
    return {
      kind: 'direct',
      provider: 'video',
      embedUrl: trimmed,
      thumbnailUrl: '',
      originalUrl: trimmed,
    };
  }

  // Any other HTTPS video URL — show safe external playback link
  return {
    kind: 'external',
    provider: 'link',
    embedUrl: '',
    thumbnailUrl: '',
    originalUrl: trimmed,
  };
}

export function findFirstVideoUrlInText(text: string): string {
  if (!text) return '';
  const regex = /https?:\/\/[^\s"'<>]+/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    let candidate = match[0].replace(/[).,;]+$/, '');
    if (candidate.startsWith('http://')) {
      candidate = `https://${candidate.slice(7)}`;
    }
    if (looksLikeVideoUrl(candidate)) return candidate;
  }
  return '';
}

/* =========================================================
   Universal Image URL Normalization & Candidate Fallbacks
   ========================================================= */

export function normalizeImageUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) return '';

  // Safe inline/local image sources
  if (/^data:image\/(png|jpe?g|webp|gif|avif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return trimmed;
  }

  // Upgrade http -> https when possible (avoid mixed-content blocks on HTTPS sites)
  const normalizedInput = trimmed.startsWith('http://')
    ? `https://${trimmed.slice(7)}`
    : trimmed;

  let url: URL;
  try {
    url = new URL(normalizedInput);
  } catch {
    return '';
  }
  if (url.protocol !== 'https:') return '';

  const host = url.hostname.toLowerCase().replace(/^www\./, '');

  // Google Drive share links -> direct view URL
  if (host === 'drive.google.com') {
    const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const id = fileMatch?.[1] || url.searchParams.get('id');
    if (id) {
      return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}`;
    }
  }

  // Dropbox share links -> raw direct image
  if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) {
    url.searchParams.delete('dl');
    url.searchParams.set('raw', '1');
    return url.toString();
  }

  // Imgur page links -> direct i.imgur.com image
  if (host === 'imgur.com') {
    const parts = url.pathname.split('/').filter(Boolean);
    const id = parts[0] && !['a', 'gallery', 't'].includes(parts[0]) ? parts[0] : '';
    if (id) {
      return `https://i.imgur.com/${id}.jpg`;
    }
  }

  return url.toString();
}

export function getImageCandidates(rawUrl: string | undefined): string[] {
  const primary = normalizeImageUrl(rawUrl);
  if (!primary) return [];

  const candidates = [primary];

  try {
    const url = new URL(primary);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    // Google Drive secondary fallback (thumbnail endpoint)
    if (host === 'drive.google.com') {
      const id = url.searchParams.get('id');
      if (id) {
        candidates.push(`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1200`);
      }
    }

    // Imgur extension fallbacks
    if (host === 'i.imgur.com') {
      const base = primary.replace(/\.(jpg|jpeg|png|webp)$/i, '');
      for (const ext of ['.jpg', '.png', '.webp']) {
        const alt = `${base}${ext}`;
        if (!candidates.includes(alt)) candidates.push(alt);
      }
    }
  } catch {
    // Keep primary only
  }

  return candidates;
}

export function findFirstImageUrlInText(text: string): string {
  if (!text) return '';
  const regex = /(?:https?:\/\/[^\s"'<>]+|data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const candidate = match[0].replace(/[).,;]+$/, '');
    const normalized = normalizeImageUrl(candidate);
    if (normalized) return normalized;
  }
  return '';
}
