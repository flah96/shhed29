import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search, Tv, X } from 'lucide-react';
import {
  fetchPlaylistChannels,
  loadIptvPlaylists,
  type IptvPlaylist,
  type TvChannel,
} from '../lib/iptvPlaylistsService';

interface HlsQualityLevel {
  index: number;
  label: string;
}

interface HlsController {
  levels: Array<{ height?: number; bitrate?: number }>;
  currentLevel: number;
  loadLevel: number;
  startLoad: (startPosition?: number) => void;
  stopLoad: () => void;
  loadSource: (url: string) => void;
  attachMedia: (video: HTMLVideoElement) => void;
  on: (event: string, cb: (...args: unknown[]) => void) => void;
  destroy: () => void;
}

interface MpegTsPlayer {
  attachMediaElement: (video: HTMLVideoElement) => void;
  load: () => void;
  play: () => Promise<void> | void;
  pause: () => void;
  unload: () => void;
  destroy: () => void;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
}

interface DashPlayerInstance {
  initialize: (video: HTMLVideoElement, url: string, autoPlay: boolean) => void;
  getBitrateInfoListFor?: (type: 'video') => Array<{ height?: number; bitrate?: number }>;
  setQualityFor?: (type: 'video', value: number) => void;
  setAutoSwitchQualityFor?: (type: 'video', value: boolean) => void;
  reset: () => void;
}

type StreamKind = 'hls' | 'mpegts' | 'dash' | 'native';

const PROXY_BASE = (import.meta.env?.VITE_IPTV_PROXY_URL as string | undefined)?.trim() || '';

function buildProxiedUrl(rawUrl: string): string {
  if (!PROXY_BASE) return rawUrl;
  const sep = PROXY_BASE.includes('?') ? '&' : '?';
  return `${PROXY_BASE}${sep}url=${encodeURIComponent(rawUrl)}`;
}

function detectStreamKind(url: string, video: HTMLVideoElement): StreamKind {
  const clean = url.split('?')[0].toLowerCase();
  if (/\.mpd$/i.test(clean)) return 'dash';
  if (/\.m3u8$/i.test(clean)) {
    if (video.canPlayType('application/vnd.apple.mpegurl')) return 'native';
    return 'hls';
  }
  if (/\.ts($|\/)/i.test(clean) || /\/mpegts/i.test(clean)) return 'mpegts';
  return 'native';
}

export function TvChannelsSection() {
  const [playlists] = useState<IptvPlaylist[]>(() => loadIptvPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string>(
    () => loadIptvPlaylists()[0]?.id || '',
  );
  const [channels, setChannels] = useState<TvChannel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeChannel, setActiveChannel] = useState<TvChannel | null>(null);

  const [qualities, setQualities] = useState<HlsQualityLevel[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [streamKind, setStreamKind] = useState<StreamKind>('native');
  const [streamError, setStreamError] = useState<string | null>(null);
  const [usedProxy, setUsedProxy] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [isPausedByUser, setIsPausedByUser] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<HlsController | null>(null);
  const mpegtsRef = useRef<MpegTsPlayer | null>(null);
  const dashRef = useRef<DashPlayerInstance | null>(null);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || playlists[0] || null,
    [playlists, activePlaylistId],
  );

  const cleanupPlayers = () => {
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (mpegtsRef.current) {
      try {
        mpegtsRef.current.pause();
        mpegtsRef.current.unload();
        mpegtsRef.current.destroy();
      } catch {
        // Ignore cleanup errors
      }
      mpegtsRef.current = null;
    }
    if (dashRef.current) {
      try {
        dashRef.current.reset();
      } catch {
        // Ignore cleanup errors
      }
      dashRef.current = null;
    }
  };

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
    setQualities([]);
    setSelectedQuality(-1);
    setStreamError(null);
    setIsPausedByUser(false);
    cleanupPlayers();

    if (!video || !activeChannel) return;

    const rawUrl = activeChannel.streamUrl.trim();
    const targetUrl = usedProxy ? buildProxiedUrl(rawUrl) : rawUrl;
    const kind = detectStreamKind(rawUrl, video);
    setStreamKind(kind);

    let active = true;

    const triggerFallbackOrError = (reason: string) => {
      if (!active) return;
      if (PROXY_BASE && !usedProxy && /^https?:\/\//i.test(rawUrl)) {
        setUsedProxy(true);
        return;
      }
      setStreamError(reason);
    };

    const attachStream = async () => {
      if (kind === 'hls') {
        try {
          const mod = await import('hls.js');
          const Hls = mod.default;
          if (!active) return;

          if (Hls.isSupported()) {
            const hls = new Hls({
              enableWorker: true,
              maxBufferLength: 10,
              maxMaxBufferLength: 20,
            }) as unknown as HlsController;

            hlsRef.current = hls;
            hls.loadSource(targetUrl);
            hls.attachMedia(video);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (!active) return;
              const mapped: HlsQualityLevel[] = (hls.levels || []).map((lvl, idx) => ({
                index: idx,
                label: lvl.height ? `${lvl.height}p` : `جودة ${idx + 1}`,
              }));
              setQualities(mapped);
              setSelectedQuality(-1);
              void video.play().catch(() => {});
            });

            hls.on(Hls.Events.ERROR, (_ev, data) => {
              const errData = data as { fatal?: boolean; type?: string };
              if (errData?.fatal) {
                triggerFallbackOrError(
                  errData.type === 'networkError'
                    ? 'تعذر الوصول للبث (قد يكون محظوراً جغرافياً أو مقيداً بـ CORS).'
                    : 'تعذر فك ترميز بث HLS في المتصفح.',
                );
              }
            });
            return;
          }
        } catch {
          // Fallback to native playback
        }
      }

      if (kind === 'mpegts') {
        try {
          const mod = await import('mpegts.js');
          const mpegts = mod.default as unknown as {
            isSupported?: () => boolean;
            createPlayer?: (
              mediaDataSource: { type: string; url: string; isLive: boolean },
              config?: Record<string, unknown>,
            ) => MpegTsPlayer;
          };
          if (!active) return;

          if (mpegts?.isSupported?.() && mpegts.createPlayer) {
            const player = mpegts.createPlayer(
              { type: 'mpegts', url: targetUrl, isLive: true },
              { enableWorker: true, lazyLoad: true },
            );
            mpegtsRef.current = player;
            player.attachMediaElement(video);
            player.load();
            void Promise.resolve(player.play()).catch(() => {});
            return;
          }
        } catch {
          // Fallback to native video element
        }
      }

      if (kind === 'dash') {
        try {
          const dashMod = await import('dashjs');
          const dashjs = dashMod.default as unknown as {
            MediaPlayer?: () => { create: () => DashPlayerInstance };
          };
          if (!active) return;

          const player = dashjs?.MediaPlayer?.().create();
          if (player) {
            dashRef.current = player;
            player.initialize(video, targetUrl, true);
            const list = player.getBitrateInfoListFor?.('video') || [];
            const mapped: HlsQualityLevel[] = list.map((b, idx) => ({
              index: idx,
              label: b.height ? `${b.height}p` : `جودة ${idx + 1}`,
            }));
            setQualities(mapped);
            return;
          }
        } catch {
          // Fallback to native video element
        }
      }

      video.src = targetUrl;
      video.load();
      void video.play().catch(() => {});
    };

    void attachStream();

    return () => {
      active = false;
      cleanupPlayers();
    };
  }, [activeChannel?.streamUrl, usedProxy, retryNonce]);

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter(
      (c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
    );
  }, [channels, search]);

  const handleVideoPause = () => {
    setIsPausedByUser(true);
    if (hlsRef.current) {
      hlsRef.current.stopLoad();
    }
    if (mpegtsRef.current) {
      mpegtsRef.current.unload();
    }
  };

  const handleVideoPlay = () => {
    const video = videoRef.current;
    if (!video || !activeChannel) return;

    if (hlsRef.current) {
      setIsPausedByUser(false);
      hlsRef.current.startLoad(-1);
      return;
    }

    if (mpegtsRef.current) {
      setIsPausedByUser(false);
      mpegtsRef.current.load();
      void Promise.resolve(mpegtsRef.current.play()).catch(() => {});
      return;
    }

    if (isPausedByUser && streamKind === 'native') {
      setIsPausedByUser(false);
      const rawUrl = activeChannel.streamUrl.trim();
      video.src = usedProxy ? buildProxiedUrl(rawUrl) : rawUrl;
      video.load();
      void video.play().catch(() => {});
    }
  };

  const handleQualityChange = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      hlsRef.current.loadLevel = levelIndex;
    }
    if (dashRef.current) {
      if (levelIndex < 0) {
        dashRef.current.setAutoSwitchQualityFor?.('video', true);
      } else {
        dashRef.current.setAutoSwitchQualityFor?.('video', false);
        dashRef.current.setQualityFor?.('video', levelIndex);
      }
    }
  };

  const handleSelectChannel = (ch: TvChannel) => {
    setUsedProxy(false);
    setStreamError(null);
    setActiveChannel(ch);
  };

  const handleRetryStream = () => {
    setStreamError(null);
    setRetryNonce((n) => n + 1);
  };

  return (
    <div className="bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-white/15 rounded-2xl p-3 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-white/15 pb-3">
        <div className="flex items-center gap-2">
          <Tv className="w-5 h-5 text-[#0B3B60] dark:text-sky-400" />
          <h2 className="text-base sm:text-lg font-bold text-[#0B3B60] dark:text-white">
            القنوات التلفزيونية الحية
          </h2>
        </div>
      </div>

      {/* شريط اختيار القائمة والبحث */}
      <div className="flex flex-col sm:flex-row gap-2">
        <select
          value={activePlaylist?.id || ''}
          onChange={(e) => setActivePlaylistId(e.target.value)}
          className="flex-1 rounded-xl border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#1E293B] px-3 py-2 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-white"
        >
          {playlists.map((pl) => (
            <option key={pl.id} value={pl.id}>
              {pl.name}
            </option>
          ))}
        </select>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-[#64748B] dark:text-slate-300 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث عن قناة..."
            className="w-full rounded-xl border border-[#CBD5E1] dark:border-white/20 bg-white dark:bg-[#1E293B] pr-9 pl-3 py-2 text-xs sm:text-sm text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* مشغل القناة المحددة — مثبت عند التمرير */}
      {activeChannel ? (
        <div
          ref={playerContainerRef}
          className="sticky top-14 sm:top-16 z-30 rounded-xl overflow-hidden bg-[#0F172A] border border-white/15 shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#111827] text-white">
            <span className="text-xs sm:text-sm font-bold truncate">
              {activeChannel.name}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <select
                aria-label="جودة البث"
                value={selectedQuality}
                onChange={(e) => handleQualityChange(Number(e.target.value))}
                disabled={qualities.length <= 1}
                className="px-2 py-1 rounded-md bg-[#0F172A] border border-white/20 text-xs font-bold text-white cursor-pointer disabled:opacity-80 disabled:cursor-default"
              >
                <option value={-1}>تلقائي</option>
                {qualities.map((q) => (
                  <option key={q.index} value={q.index}>
                    {q.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleRetryStream}
                aria-label="إعادة تشغيل البث"
                className="px-2 py-1 rounded-md bg-[#0F172A] border border-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveChannel(null)}
                className="px-2.5 py-1 rounded-md bg-[#0F172A] border border-white/20 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إغلاق</span>
              </button>
            </div>
          </div>

          <div className="relative w-full aspect-video bg-black">
            <video
              ref={videoRef}
              controls
              playsInline
              preload="none"
              onPause={handleVideoPause}
              onPlay={handleVideoPlay}
              onError={() =>
                triggerFallbackOrError(
                  'تعذر تشغيل هذا البث (قد يكون الرابط منتهياً أو محظوراً من المتصفح).',
                )
              }
              className="w-full h-full bg-black"
            />
            {streamError ? (
              <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2 p-4 text-center">
                <p className="text-xs sm:text-sm font-bold text-red-300">{streamError}</p>
                <button
                  type="button"
                  onClick={handleRetryStream}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* حالة التحميل أو الخطأ أو الشبكة */}
      {loading ? (
        <p className="text-xs text-center text-[#64748B] dark:text-slate-300 py-6">
          جاري تحميل القنوات...
        </p>
      ) : error ? (
        <p className="text-xs text-center text-red-500 py-6">{error}</p>
      ) : filteredChannels.length === 0 ? (
        <p className="text-xs text-center text-[#64748B] dark:text-slate-300 py-6">
          لا توجد قنوات مطابقة.
        </p>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {filteredChannels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => handleSelectChannel(ch)}
              className={`rounded-xl border p-2 text-center flex flex-col items-center gap-1.5 transition cursor-pointer ${
                activeChannel?.id === ch.id
                  ? 'border-[#0B3B60] dark:border-sky-400 bg-[#0B3B60]/5 dark:bg-sky-400/10'
                  : 'border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#1E293B] hover:border-[#0B3B60]/50 dark:hover:border-sky-400/60'
              }`}
            >
              <div className="w-full aspect-[4/3] rounded-lg bg-[#F1F5F9] dark:bg-[#0F172A] flex items-center justify-center overflow-hidden p-1">
                {ch.logo ? (
                  <img
                    src={ch.logo}
                    alt={ch.name}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Tv className="w-5 h-5 text-[#64748B] dark:text-slate-300" />
                )}
              </div>
              <span className="text-[10px] sm:text-xs font-bold text-[#0F172A] dark:text-white line-clamp-2 leading-tight">
                {ch.name}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
