export interface IptvPlaylist {
  id: string;
  name: string;
  url: string;
  isDefault?: boolean;
}

export interface TvChannel {
  id: string;
  name: string;
  logo: string;
  streamUrl: string;
  group: string;
  userAgent?: string;
  referrer?: string;
}

const STORAGE_KEY = 'sudnoya_iptv_playlists_v1';

export const DEFAULT_IPTV_PLAYLISTS: IptvPlaylist[] = [
  {
    id: 'default-arab',
    name: 'قنوات عربية (IPTV-Org)',
    url: 'https://iptv-org.github.io/iptv/regions/arab.m3u',
    isDefault: true,
  },
];

const PROXY_BASE =
  (import.meta.env?.VITE_IPTV_PROXY_URL as string | undefined)?.trim() || '';

function buildProxiedUrl(rawUrl: string): string {
  if (!PROXY_BASE) return rawUrl;
  const sep = PROXY_BASE.includes('?') ? '&' : '?';
  return `${PROXY_BASE}${sep}url=${encodeURIComponent(rawUrl)}`;
}

export function loadIptvPlaylists(): IptvPlaylist[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_IPTV_PLAYLISTS;
    const parsed = JSON.parse(raw) as IptvPlaylist[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_IPTV_PLAYLISTS;
    }
    return parsed.filter((p) => p && p.url && p.name);
  } catch {
    return DEFAULT_IPTV_PLAYLISTS;
  }
}

export function saveIptvPlaylists(playlists: IptvPlaylist[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(playlists));
}

export function parseM3uText(content: string): TvChannel[] {
  const lines = content.split(/\r?\n/);
  const channels: TvChannel[] = [];
  let meta: {
    name: string;
    logo: string;
    group: string;
    userAgent?: string;
    referrer?: string;
  } | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const uaMatch = line.match(/http-user-agent="([^"]*)"/i);
      const refMatch = line.match(/http-referrer="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(',');
      const name = (commaIdx >= 0 ? line.slice(commaIdx + 1) : 'قناة').trim();

      meta = {
        name: name || 'قناة',
        logo: (logoMatch?.[1] || '').trim(),
        group: (groupMatch?.[1] || 'عام').trim(),
        userAgent: uaMatch?.[1]?.trim() || undefined,
        referrer: refMatch?.[1]?.trim() || undefined,
      };
      continue;
    }

    if (line.startsWith('#EXTVLCOPT:')) {
      if (!meta) continue;
      const opt = line.slice('#EXTVLCOPT:'.length).trim();
      if (/^http-user-agent=/i.test(opt)) {
        meta.userAgent = opt.split('=').slice(1).join('=').trim();
      } else if (/^http-referrer=/i.test(opt)) {
        meta.referrer = opt.split('=').slice(1).join('=').trim();
      }
      continue;
    }

    if (line.startsWith('#')) continue;

    if (meta && /^https?:\/\//i.test(line)) {
      const cleanUrl = line.split('|')[0].trim();
      channels.push({
        id: `tv-${channels.length}-${encodeURIComponent(meta.name).slice(0, 20)}`,
        name: meta.name,
        logo: meta.logo,
        streamUrl: cleanUrl,
        group: meta.group,
        userAgent: meta.userAgent,
        referrer: meta.referrer,
      });
      meta = null;
    }
  }

  return channels;
}

export async function fetchPlaylistChannels(url: string): Promise<TvChannel[]> {
  const tryFetch = async (target: string) => {
    const res = await fetch(target);
    if (!res.ok) {
      throw new Error(`فشل تحميل القائمة (${res.status})`);
    }
    return res.text();
  };

  let text: string;
  try {
    text = await tryFetch(url);
  } catch (err) {
    if (PROXY_BASE && /^https?:\/\//i.test(url)) {
      text = await tryFetch(buildProxiedUrl(url));
    } else {
      throw err;
    }
  }

  return parseM3uText(text);
}
