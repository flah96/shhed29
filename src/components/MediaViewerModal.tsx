import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, GripHorizontal, X } from 'lucide-react';
import type { Listing } from '../types';
import { SmartImage } from './SmartImage';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  item: Listing | null;
  items?: Listing[];
  onSelectItem?: (item: Listing) => void;
  onClose: () => void;
}

export function MediaViewerModal({
  item,
  items = [],
  onSelectItem,
  onClose,
}: Props) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [swipeX, setSwipeX] = useState(0);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const pushedHistoryRef = useRef(false);
  const hlsVideoRef = useRef<HTMLVideoElement | null>(null);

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
    if (!item || !videoUrl || !isHlsStream || !video) return;

    let hlsInstance: { destroy: () => void } | null = null;
    let active = true;

    const attachHls = async () => {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = videoUrl;
        void video.play().catch(() => {});
        return;
      }

      try {
        const mod = await import('hls.js');
        const Hls = mod.default;
        if (!active) return;

        if (Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          hlsInstance = hls;
          hls.loadSource(videoUrl);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            void video.play().catch(() => {});
          });
          return;
        }
      } catch {
        // Fallback to native video element
      }

      video.src = videoUrl;
      void video.play().catch(() => {});
    };

    void attachHls();

    return () => {
      active = false;
      if (hlsInstance) hlsInstance.destroy();
    };
  }, [item?.id, videoUrl, isHlsStream]);

  const closeViewer = () => {
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
      return;
    }
    onClose();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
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
          <button
            type="button"
            onClick={closeViewer}
            className="relative z-20 !bg-[#0F172A] hover:!bg-[#1E293B] !text-white border border-white/20 opacity-100 px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>إغلاق</span>
          </button>

          <div className="flex items-center gap-2 min-w-0" dir="rtl">
            <h3 className="text-xs sm:text-sm font-bold truncate !text-white">
              {item.title}
            </h3>
            <GripHorizontal className="w-4 h-4 text-white/70 shrink-0" />
          </div>
        </div>

        <div className="aspect-video w-full bg-black">
          {isHlsStream ? (
            <video
              ref={hlsVideoRef}
              controls
              playsInline
              className="w-full h-full bg-black"
            />
          ) : (
            <VideoEmbed url={videoUrl} title={item.title} />
          )}
        </div>
      </div>
    </div>
  );
}
