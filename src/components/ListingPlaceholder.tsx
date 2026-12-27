import { Image as ImageIcon } from 'lucide-react';

interface Props {
  compact?: boolean;
  className?: string;
}

export function ListingPlaceholder({ compact = false, className = '' }: Props) {
  if (compact) {
    return (
      <div
        aria-label="صورة غير متوفرة"
        className={`w-full h-full flex items-center justify-center bg-[#E8F1F8] text-[#0B3B60] ${className}`}
      >
        <ImageIcon className="w-5 h-5" />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label="لا توجد صورة مرفقة"
      className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-[#F4F6F9] text-[#5B6B7F] p-4 text-center ${className}`}
    >
      <div className="w-12 h-12 rounded-md bg-[#E8F1F8] text-[#0B3B60] flex items-center justify-center">
        <ImageIcon className="w-6 h-6" />
      </div>
      <p className="text-[11px] text-[#5B6B7F]">لا توجد صورة مرفقة</p>
    </div>
  );
}
