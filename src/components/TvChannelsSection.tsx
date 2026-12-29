import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Trash2, Tv, X } from 'lucide-react';
import {
  fetchPlaylistChannels,
  loadIptvPlaylists,
  saveIptvPlaylists,
  type IptvPlaylist,
  type TvChannel,
} from '../lib/iptvPlaylistsService';

export function TvChannelsSection() {
  const [playlists, setPlaylists] = useState<IptvPlaylist[]>(() => loadIptvPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string>(
    () => loadIptvPlaylists()[0]?.id || '',
  );
  const [channels, setChannels] = useState<TvChannel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeChannel, setActiveChannel] = useState<TvChannel | null>(null);

  const [showManager, setShowManager] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || playlists[0] || null,
    [playlists, activePlaylistId],
  );

  useEffect(() => {
    if (!activePlaylist) return;
    let alive = true;
    setLoading(true);
    setError(null);
    setActiveChannel(null);

    fetchPlaylistChannels(activePlaylist.url)
      .then((list) => {
        if (!alive) return;
        setChannels(list);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setChannels([]);
        setError(err instanceof Error ? err.message : 'تعذر قراءة القائمة');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [activePlaylist?.id, activePlaylist?.url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeChannel) return;

    const url = activeChannel.streamUrl;
    let hlsInstance: { destroy: () => void } | null = null;

    const attachHlsIfNeeded = async () => {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        void video.play().catch(() => {});
        return;
      }

      try {
        const mod = await import('hls.js');
        const Hls = mod.default;
        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          hlsInstance = hls;
          hls.loadSource(url);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            void video.play().catch(() => {});
          });
          return;
        }
      } catch {
        // Fallback to native video element
      }

      video.src = url;
      void video.play().catch(() => {});
    };

    void attachHlsIfNeeded();

    return () => {
      if (hlsInstance) hlsInstance.destroy();
    };
  }, [activeChannel?.streamUrl]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter(
      (c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    );
  }, [channels, search]);

  const handleAddPlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const url = newUrl.trim();
    if (!name || !/^https?:\/\//i.test(url)) return;

    const created: IptvPlaylist = {
      id: `pl-${Date.now()}`,
      name,
      url,
    };
    const next = [...playlists, created];
    setPlaylists(next);
    saveIptvPlaylists(next);
    setActivePlaylistId(created.id);
    setNewName('');
    setNewUrl('');
    setShowManager(false);
  };

  const handleDeletePlaylist = (id: string) => {
    const next = playlists.filter((p) => p.id !== id);
    const finalList = next.length > 0 ? next : loadIptvPlaylists();
    setPlaylists(finalList);
    saveIptvPlaylists(finalList);
    if (activePlaylistId === id) {
      setActivePlaylistId(finalList[0]?.id || '');
    }
  };

  return (
    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div className="flex items-center gap-2">
          <Tv className="w-5 h-5 text-[#0B3B60]" />
          <h2 className="text-base sm:text-lg font-bold text-[#0B3B60]">
            القنوات التلفزيونية الحية
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowManager((v) => !v)}
          className="px-3 py-1.5 rounded-lg bg-[#0B3B60] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إدارة القوائم</span>
        </button>
      </div>

      {/* شريط اختيار القائمة والبحث */}
      <div className="flex flex-col sm:flex-row gap-2">
        <select
          value={activePlaylist?.id || ''}
          onChange={(e) => setActivePlaylistId(e.target.value)}
          className="flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs sm:text-sm font-bold text-[#0F172A]"
        >
          {playlists.map((pl) => (
            <option key={pl.id} value={pl.id}>
              {pl.name}
            </option>
          ))}
        </select>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن قناة..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-white pr-9 pl-3 py-2 text-xs sm:text-sm text-[#0F172A]"
          />
        </div>
      </div>

      {/* لوحة إضافة وحذف القوائم */}
      {showManager ? (
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-3 space-y-3">
          <form onSubmit={handleAddPlaylist} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="اسم القائمة (مثال: رياضية)"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs"
              required
            />
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="رابط M3U / M3U8"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-xs"
              required
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0B3B60] text-white text-xs font-bold py-2 cursor-pointer"
            >
              إضافة القائمة
            </button>
          </form>

          <div className="divide-y divide-[#E2E8F0]">
            {playlists.map((pl) => (
              <div key={pl.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-[#0F172A] truncate">{pl.name}</p>
                  <p className="text-[#64748B] truncate">{pl.url}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePlaylist(pl.id)}
                  aria-label={`حذف ${pl.name}`}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* مشغل القناة المحددة */}
      {activeChannel ? (
        <div className="rounded-xl overflow-hidden bg-[#0F172A] border border-white/15">
          <div className="flex items-center justify-between px-3 py-2 bg-[#111827] text-white">
            <span className="text-xs sm:text-sm font-bold truncate">{activeChannel.name}</span>
            <button
              type="button"
              onClick={() => setActiveChannel(null)}
              className="px-2.5 py-1 rounded-md bg-[#0F172A] border border-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          </div>
          <video
            ref={videoRef}
            controls
            playsInline
            className="w-full aspect-video bg-black"
          />
        </div>
      ) : null}

      {/* حالة التحميل أو الخطأ أو الشبكة */}
      {loading ? (
        <p className="text-xs text-center text-[#64748B] py-6">جاري تحميل القنوات...</p>
      ) : error ? (
        <p className="text-xs text-center text-red-600 py-6">{error}</p>
      ) : filteredChannels.length === 0 ? (
        <p className="text-xs text-center text-[#64748B] py-6">لا توجد قنوات مطابقة.</p>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {filteredChannels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => setActiveChannel(ch)}
              className={`rounded-xl border p-2 text-center flex flex-col items-center gap-1.5 transition cursor-pointer ${
                activeChannel?.id === ch.id
                  ? 'border-[#0B3B60] bg-[#0B3B60]/5'
                  : 'border-[#E2E8F0] bg-white hover:border-[#0B3B60]/50'
              }`}
            >
              <div className="w-full aspect-[4/3] rounded-lg bg-[#F1F5F9] flex items-center justify-center overflow-hidden p-1">
                {ch.logo ? (
                  <img
                    src={ch.logo}
                    alt={ch.name}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Tv className="w-5 h-5 text-[#64748B]" />
                )}
              </div>
              <span className="text-[10px] sm:text-xs font-bold text-[#0F172A] line-clamp-2 leading-tight">
                {ch.name}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
