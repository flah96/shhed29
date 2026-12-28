import { ExternalLink, PlayCircle } from 'lucide-react';
import { parseVideoUrl } from '../lib/mediaUtils';

interface Props {
  url: string;
  title: string;
  allowExternalLink?: boolean;
}

export function VideoEmbed({ url, title, allowExternalLink = false }: Props) {
  const descriptor = parseVideoUrl(url);
  if (!descriptor) return null;

  if (descriptor.kind === 'iframe') {
    const isTikTok = descriptor.provider === 'tiktok';
    const aspectClass = isTikTok
      ? 'aspect-[9/16] max-w-sm mx-auto'
      : 'aspect-video';

    return (
      <div className="space-y-2">
        <div
          className={`${aspectClass} w-full rounded-lg overflow-hidden bg-[#0B1120] border border-[#25334C] relative`}
        >
          <iframe
            src={descriptor.embedUrl}
            title={title}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            className={
              isTikTok
                ? 'w-full h-full border-0 bg-[#0B1120] scale-[1.08] origin-top'
                : 'w-full h-full border-0 bg-[#0B1120]'
            }
          />
        </div>

        {allowExternalLink ? (
          <a
            href={descriptor.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FFFFFF] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#FFFFFF]" />
            <span>فتح الفيديو في موقعه الأصلي</span>
          </a>
        ) : null}
      </div>
    );
  }

  if (descriptor.kind === 'direct') {
    return (
      <div className="rounded-lg overflow-hidden bg-[#0B1120] border border-[#25334C]">
        <video
          src={descriptor.embedUrl}
          controls
          playsInline
          preload="metadata"
          className="w-full max-h-[520px] bg-[#0B1120]"
        >
          متصفحك لا يدعم تشغيل الفيديو مباشرة.
        </video>
      </div>
    );
  }

  if (!allowExternalLink) {
    return (
      <div className="surface-muted p-4 sm:p-5 flex items-center gap-3">
        <PlayCircle className="w-8 h-8 text-[#FFFFFF] shrink-0" />
        <p className="font-bold text-sm text-[#FFFFFF]">
          الفيديو غير متاح للتشغيل المباشر داخل الموقع.
        </p>
      </div>
    );
  }

  return (
    <a
      href={descriptor.originalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="surface-muted p-4 sm:p-5 flex items-center justify-between gap-3 hover:border-[#FFFFFF] transition-colors"
    >
      <div className="flex items-center gap-3 min-w-0">
        <PlayCircle className="w-8 h-8 text-[#FFFFFF] shrink-0" />
        <div className="min-w-0">
          <p className="font-bold text-sm text-[#FFFFFF] truncate">مشاهدة الفيديو</p>
          <p className="text-xs text-[#CBD5E1] truncate font-latin" dir="ltr">
            {descriptor.originalUrl}
          </p>
        </div>
      </div>
      <ExternalLink className="w-4 h-4 text-[#FFFFFF] shrink-0" />
    </a>
  );
}
