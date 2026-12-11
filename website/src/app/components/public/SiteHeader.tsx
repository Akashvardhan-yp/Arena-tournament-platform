import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { MoreVertical, X } from 'lucide-react';
import AppLogo from '@/app/components/AppLogo';

type SiteHeaderProps = {
  siteName?: string;
};

const apkUrl = 'https://github.com/Akashvardhan-yp/Arena-tournament-platform/releases/latest/download/ArenaLeague.apk';

function SiteHeader({ siteName }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/" onClick={closeMenu}>
          <AppLogo siteName={siteName} size="sm" />
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-neutral-600 md:flex">
          <a href="#games" className="hover:text-fuchsia-600">Games</a>
          <a href="#tournaments" className="hover:text-fuchsia-600">Tournaments</a>
          <a href="#trust" className="hover:text-fuchsia-600">Why Us</a>
          <a href="#partner" className="hover:text-fuchsia-600">Partner Program</a>
          <a href="#faq" className="hover:text-fuchsia-600">FAQ</a>
        </nav>

        <div className="relative">
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500"
            aria-label={menuOpen ? 'Close options menu' : 'Open options menu'}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <MoreVertical className="h-5 w-5" />}
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-50 w-56 rounded-xl border border-neutral-200 bg-white p-2 shadow-xl">
              <Link
                to="/admin"
                onClick={closeMenu}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
              >
                Admin Login
              </Link>
              <a
                href={apkUrl}
                onClick={closeMenu}
                className="block rounded-lg px-3 py-2.5 text-sm font-medium text-fuchsia-700 hover:bg-fuchsia-50"
              >
                Download APK
              </a>
              <div className="my-1 border-t border-neutral-100 md:hidden" />
              <div className="md:hidden">
                <a href="#games" onClick={closeMenu} className="block rounded-lg px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100">Games</a>
                <a href="#tournaments" onClick={closeMenu} className="block rounded-lg px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100">Tournaments</a>
                <a href="#faq" onClick={closeMenu} className="block rounded-lg px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-100">FAQ</a>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export default SiteHeader;
