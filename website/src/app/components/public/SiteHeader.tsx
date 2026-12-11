import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Menu, X } from 'lucide-react';
import AppLogo from '@/app/components/AppLogo';

type SiteHeaderProps = {
  siteName?: string;
};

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

        <div className="hidden items-center gap-2 md:flex">
          <Button asChild size="sm" variant="outline">
            <Link to="/admin">Admin Login</Link>
          </Button>
          <Button asChild size="sm" className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
            <a href="#download">Download App</a>
          </Button>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-neutral-200 text-neutral-800 hover:bg-neutral-100 md:hidden"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <nav className="border-t border-neutral-200 bg-white px-4 py-4 shadow-lg md:hidden">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 text-sm font-medium">
            <a href="#games" onClick={closeMenu} className="py-2 text-neutral-700">Games</a>
            <a href="#tournaments" onClick={closeMenu} className="py-2 text-neutral-700">Tournaments</a>
            <a href="#trust" onClick={closeMenu} className="py-2 text-neutral-700">Why Us</a>
            <a href="#partner" onClick={closeMenu} className="py-2 text-neutral-700">Partner Program</a>
            <a href="#faq" onClick={closeMenu} className="py-2 text-neutral-700">FAQ</a>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin" onClick={closeMenu}>Admin Login</Link>
            </Button>
            <Button asChild className="w-full bg-brand-gradient text-white">
              <a href="#download" onClick={closeMenu}>Download App</a>
            </Button>
          </div>
        </nav>
      )}
    </header>
  );
}

export default SiteHeader;
