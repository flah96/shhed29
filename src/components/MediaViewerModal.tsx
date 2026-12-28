import { useEffect, useRef, useState } from 'react';
import { GripHorizontal, X } from 'lucide-react';
import type { Listing } from '../types';
import { SmartImage } from './SmartImage';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  item: Listing | null;
  onClose: () => void;
}

export function MediaViewerModal({ item, onClose }: Props) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pushedHistoryRef = useRef(false);

  useEffect(() => {
    if (!item) return;

    setOffset({ x: 0, y: 0 });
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
  }, [item, onClose]);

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
      className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center p-3"
    >
      <div
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
        className="pointer-events-auto w-full max-w-md bg-[#0F172A] border border-white/20 rounded-xl overflow-hidden shadow-2xl touch-none"
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex items-center justify-between gap-2 px-3 py-2 bg-[#111827] text-white cursor-grab active:cursor-grabbing select-none"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-white/70 shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold truncate">{item.title}</h3>
          </div>
          <button
            type="button"
            onClick={closeViewer}
            className="px-2.5 py-1 rounded bg-white text-[#0F172A] text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>إغلاق</span>
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          <VideoEmbed url={item.videoUrl || ''} title={item.title} />
        </div>
      </div>
    </div>
  );
}
