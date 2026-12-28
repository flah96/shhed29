import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import type { Listing } from '../types';
import { SmartImage } from './SmartImage';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  item: Listing | null;
  onClose: () => void;
}

export function MediaViewerModal({ item, onClose }: Props) {
  const [videoFullscreen, setVideoFullscreen] = useState(false);
  const videoBoxRef = useRef<HTMLDivElement | null>(null);
  const pushedHistoryRef = useRef(false);

  useEffect(() => {
    if (!item) return;

    window.history.pushState({ mediaViewer: true }, '');
    pushedHistoryRef.current = true;

    const handlePopState = () => {
      pushedHistoryRef.current = false;
      setVideoFullscreen(false);
      onClose();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [item, onClose]);

  const closeViewer = () => {
    setVideoFullscreen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      window.history.back();
      return;
    }
    onClose();
  };

  const toggleVideoFullscreen = async () => {
    const el = videoBoxRef.current;
    if (!el) {
      setVideoFullscreen((v) => !v);
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setVideoFullscreen(true);
      } else {
        await document.exitFullscreen();
        setVideoFullscreen(false);
      }
    } catch {
      setVideoFullscreen((v) => !v);
    }
  };

  if (!item) return null;

  const imageSrc = item.imageUrl || item.mediaUrls?.[0] || '';
  const isVideo = Boolean(item.videoUrl);

  if (!isVideo) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 bg-black flex items-center justify-center"
      >
        <button
          type="button"
          onClick={closeViewer}
          className="fixed top-4 right-4 z-20 bg-white/95 text-[#0F172A] px-3.5 py-2 rounded-lg text-sm font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>إغلاق</span>
        </button>

        <SmartImage
          src={imageSrc}
          alt={item.title}
          objectFit="contain"
          loading="eager"
          className="w-screen h-screen"
        />
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={closeViewer}
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6"
    >
      <div
        ref={videoBoxRef}
        onClick={(e) => e.stopPropagation()}
        className={`bg-[#0F172A] border border-white/15 rounded-xl overflow-hidden shadow-2xl ${
          videoFullscreen
            ? 'w-screen h-screen rounded-none flex flex-col justify-center'
            : 'w-full max-w-3xl'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#111827] text-white">
          <h3 className="text-sm font-bold truncate">{item.title}</h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void toggleVideoFullscreen()}
              className="px-2.5 py-1.5 rounded bg-white/15 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              {videoFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span>{videoFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
            </button>
            <button
              type="button"
              onClick={closeViewer}
              className="px-2.5 py-1.5 rounded bg-white text-[#0F172A] text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        <div
          className={
            videoFullscreen
              ? 'w-full flex-1 flex items-center bg-black'
              : 'aspect-video w-full bg-black'
          }
        >
          <VideoEmbed url={item.videoUrl || ''} title={item.title} />
        </div>
      </div>
    </div>
  );
}
