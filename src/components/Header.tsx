import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Moon, Sun } from 'lucide-react';

const THEME_KEY = 'sudnoya-theme';

function readTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  const current = document.documentElement.getAttribute('data-theme');
  if (current === 'dark' || current === 'light') return current;
  return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
}

export function Header() {
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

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

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع الداكن'}
          aria-pressed={theme === 'dark'}
          className="btn-outline w-9 h-9 cursor-pointer shrink-0"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#F29C1F]" />
          ) : (
            <Moon className="w-4 h-4 text-[#0B3B60]" />
          )}
        </button>
      </div>
    </header>
  );
}
