import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export function Header() {
  return (
    <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
      <div className="sudnoya-container h-[64px] flex items-center justify-between gap-4">
        <Link
          to="/"
          className="flex items-center gap-2 text-xl font-bold text-[#0B3B60] whitespace-nowrap shrink-0"
          aria-label="سدنويا — الرئيسية"
        >
          <span className="w-8 h-8 rounded bg-[#0B3B60] text-white inline-flex items-center justify-center">
            <Compass className="w-4 h-4" />
          </span>
          <span>سدنويا</span>
        </Link>
      </div>
    </header>
  );
}
