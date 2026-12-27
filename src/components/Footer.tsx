import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-[#0B3B60] text-white mt-auto">
      <div className="sudnoya-container py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-5 border-b border-white/15">
          <div className="flex flex-wrap items-center justify-center gap-6 text-sm font-medium text-white/90">
            <Link to="/about" className="hover:text-[#F29C1F] transition-colors">
              من نحن
            </Link>
            <Link to="/contact" className="hover:text-[#F29C1F] transition-colors">
              اتصل بنا
            </Link>
            <Link to="/privacy" className="hover:text-[#F29C1F] transition-colors">
              سياسة الخصوصية
            </Link>
          </div>
          <div className="text-sm font-bold text-white tabular-nums">
            سدنويا 2027
          </div>
        </div>
      </div>
    </footer>
  );
}
