import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, GripHorizontal, RefreshCw, X } from 'lucide-react';
import type { Listing } from '../types';
import { SmartImage } from './SmartImage';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  item: Listing | null;
  items?: Listing[];
  onSelectItem?: (item: Listing) => void;
  onClose: () => void;
}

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

const PROXY_BASE =
  (import.meta.env?.VITE_IPTV_PROXY_URL as string | undefined)?.trim() || '';

function buildProxiedUrl(rawUrl: string): string {
  if (!PROXY_BASE) return rawUrl;
  const sep = PROXY_BASE.includes('?') ? '&' : '?';
  return `${PROXY_BASE}${sep}url=${encodeURIComponent(rawUrl)}`;
}

export function MediaViewerModal({
  item,
  items = [],
  onSelectItem,
  onClose,
}: Props) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [swipeX, setSwipeX] = useState(0);
  const [hlsQualities, setHlsQualities] = useState<HlsQualityLevel[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [usedProxy, setUsedProxy] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [isPausedByUser, setIsPausedByUser] = useState(false);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const pushedHistoryRef = useRef(false);
  const hlsVideoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<HlsController | null>(null);
  const isHlsStreamRef = useRef(false);

  const imageItems = items.filter((entry) => !entry.videoUrl);
  const currentIndex = item
    ? imageItems.findIndex((entry) => entry.id === item.id)
    : -1;
  const canNavigateImages =
    Boolean(item && !item.videoUrl && onSelectItem && currentIndex !== -1 && imageItems.length > 1);

  const goToIndex = (nextIndex: number) => {
    if (!canNavigateImages || !onSelectItem) return;
    const wrapped = (nextIndex + imageItems.length) % imageItems.length;
    setSwipeX(0);
    onSelectItem(imageItems[wrapped]);
  };

  useEffect(() => {
    if (!item) return;

    setOffset({ x: 0, y: 0 });
    setSwipeX(0);
    setUsedProxy(false);
    setStreamError(null);
    window.history.pushState({ mediaViewer: true }, '');
    pushedHistoryRef.current = true;

    const handlePopState = () => {
      pushedHistoryRef.current = false;
      onClose();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [item?.id, onClose]);

  const videoUrl = item?.videoUrl || '';
  const isHlsStream = /\.m3u8(\?.*)?$/i.test(videoUrl);

  useEffect(() => {
    const video = hlsVideoRef.current;
    setHlsQualities([]);
    setSelectedQuality(-1);
    setStreamError(null);
    setIsPausedByUser(false);
    isHlsStreamRef.current = false;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!item || !videoUrl || !isHlsStream || !video) return;

    const rawUrl = videoUrl.trim();
    const targetUrl = usedProxy ? buildProxiedUrl(rawUrl) : rawUrl;
    let active = true;

    const triggerFallbackOrError = (reason: string) => {
      if (!active) return;
      if (PROXY_BASE && !usedProxy && /^https?:\/\//i.test(rawUrl)) {
        setUsedProxy(true);
        return;
      }
      setStreamError(reason);
    };

    const attachHls = async () => {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        isHlsStreamRef.current = true;
        video.src = targetUrl;
        video.load();
        void video.play().catch(() => {});
        return;
      }

      try {
        const mod = await import('hls.js');
        const Hls = mod.default;
        if (!active) return;

        if (Hls.isSupported()) {
          isHlsStreamRef.current = true;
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
            setHlsQualities(mapped);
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
        // Fallback to native video element
      }

      isHlsStreamRef.current = false;
      video.src = targetUrl;
      video.load();
      void video.play().catch(() => {});
    };

    void attachHls();

    return () => {
      active = false;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [item?.id, videoUrl, isHlsStream, usedProxy, retryNonce]);

  const handleHlsPause = () => {
    setIsPausedByUser(true);
    if (hlsRef.current) {
      hlsRef.current.stopLoad();
    }
  };

  const handleHlsPlay = () => {
    const video = hlsVideoRef.current;
    if (!video || !videoUrl) return;

    if (hlsRef.current) {
      setIsPausedByUser(false);
      hlsRef.current.startLoad(-1);
      return;
    }

    if (isPausedByUser && !isHlsStreamRef.current) {
      setIsPausedByUser(false);
      const rawUrl = videoUrl.trim();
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
  };

  const handleRetryStream = () => {
    setStreamError(null);
    setRetryNonce((n) => n + 1);
  };

  const closeViewer = () => {
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
      return;
    }
    onClose();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset({
      x: dragRef.current.originX + dx,
      y: dragRef.current.originY + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleImageTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canNavigateImages || e.touches.length !== 1) return;
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleImageTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - swipeStartRef.current.x;
    const dy = e.touches[0].clientY - swipeStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setSwipeX(dx * 0.65);
    }
  };

  const handleImageTouchEnd = () => {
    if (!swipeStartRef.current) return;
    const threshold = 65;
    if (swipeX <= -threshold) {
      goToIndex(currentIndex + 1);
    } else if (swipeX >= threshold) {
      goToIndex(currentIndex - 1);
    } else {
      setSwipeX(0);
    }
    swipeStartRef.current = null;
  };

  if (!item) return null;

  const imageSrc = item.imageUrl || item.mediaUrls?.[0] || '';
  const isVideo = Boolean(item.videoUrl);

  if (!isVideo) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        onTouchStart={handleImageTouchStart}
        onTouchMove={handleImageTouchMove}
        onTouchEnd={handleImageTouchEnd}
        className="fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden select-none"
      >
        <button
          type="button"
          onClick={closeViewer}
          className="fixed top-4 right-4 z-20 !bg-[#0F172A]/90 hover:!bg-[#1E293B] !text-white border border-white/20 opacity-100 px-3.5 py-2 rounded-lg text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>إغلاق</span>
        </button>

        {canNavigateImages ? (
          <div className="fixed top-4 left-4 z-20 bg-black/70 text-white px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums">
            {currentIndex + 1} / {imageItems.length}
          </div>
        ) : null}

        {canNavigateImages ? (
          <>
            <button
              type="button"
              aria-label="الصورة السابقة"
              onClick={() => goToIndex(currentIndex - 1)}
              className="hidden sm:flex fixed right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/20 hover:bg-white/35 text-white items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="الصورة التالية"
              onClick={() => goToIndex(currentIndex + 1)}
              className="hidden sm:flex fixed left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/20 hover:bg-white/35 text-white items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </>
        ) : null}

        <div
          style={{
            transform: `translate3d(${swipeX}px, 0, 0)`,
            transition: swipeStartRef.current ? 'none' : 'transform 180ms ease-out',
          }}
          className="w-screen h-screen flex items-center justify-center"
        >
          <SmartImage
            key={item.id}
            src={imageSrc}
            alt={item.title}
            objectFit="contain"
            loading="eager"
            className="w-screen h-screen"
          />
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed top-14 sm:top-16 inset-x-0 z-50 pointer-events-none px-2.5 sm:px-4"
    >
      <div
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
        className="pointer-events-auto w-full max-w-2xl mx-auto bg-[#0F172A] border border-white/20 rounded-xl overflow-hidden shadow-2xl touch-none"
      >
        <div
          dir="ltr"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex items-center justify-between gap-2 px-3 py-2 bg-[#111827] text-white border-b border-white/15 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={closeViewer}
              className="relative z-20 !bg-[#0F172A] hover:!bg-[#1E293B] !text-white border border-white/20 opacity-100 px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>

            {isHlsStream ? (
              <select
                aria-label="جودة البث"
                value={selectedQuality}
                onChange={(e) => handleQualityChange(Number(e.target.value))}
                disabled={hlsQualities.length <= 1}
                className="px-2 py-1 rounded-md bg-[#0F172A] border border-white/20 text-xs font-bold text-white cursor-pointer disabled:opacity-80 disabled:cursor-default"
              >
                <option value={-1}>تلقائي</option>
                {hlsQualities.map((q) => (
                  <option key={q.index} value={q.index}>
                    {q.label}
                  </option>
                ))}
              </select>
            ) : null}

            {isHlsStream ? (
              <button
                type="button"
                onClick={handleRetryStream}
                aria-label="إعادة تشغيل البث"
                className="px-2 py-1 rounded-md bg-[#0F172A] border border-white/20 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 min-w-0" dir="rtl">
            <h3 className="text-xs sm:text-sm font-bold truncate !text-white">
              {item.title}
            </h3>
            <GripHorizontal className="w-4 h-4 text-white/70 shrink-0" />
          </div>
        </div>

        <div className="relative aspect-video w-full bg-black">
          {isHlsStream ? (
            <>
              <video
                ref={hlsVideoRef}
                controls
                playsInline
                preload="none"
                onPause={handleHlsPause}
                onPlay={handleHlsPlay}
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
            </>
          ) : (
            <VideoEmbed url={videoUrl} title={item.title} />
          )}
        </div>
      </div>
    </div>
  );
}
