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
  let meta: { name: string; logo: string; group: string } | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(',');
      const name = (commaIdx >= 0 ? line.slice(commaIdx + 1) : 'قناة').trim();

      meta = {
        name: name || 'قناة',
        logo: (logoMatch?.[1] || '').trim(),
        group: (groupMatch?.[1] || 'عام').trim(),
      };
      continue;
    }

    if (line.startsWith('#')) continue;

    if (meta && /^https?:\/\//i.test(line)) {
      const streamUrl = line.startsWith('http://')
        ? `https://${line.slice(7)}`
        : line;

      channels.push({
        id: `tv-${channels.length}-${encodeURIComponent(meta.name).slice(0, 20)}`,
        name: meta.name,
        logo: meta.logo,
        streamUrl,
        group: meta.group,
      });
      meta = null;
    }
  }

  return channels;
}

export async function fetchPlaylistChannels(url: string): Promise<TvChannel[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`فشل تحميل القائمة (${res.status})`);
  }
  const text = await res.text();
  return parseM3uText(text);
}
