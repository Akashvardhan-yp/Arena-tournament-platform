import { Link } from 'react-router-dom';
import { MoreVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AppLogo from '@/app/components/AppLogo';

type SiteHeaderProps = {
  siteName?: string;
  downloadUrl?: string;
};

function SiteHeader({ siteName, downloadUrl = 'https://github.com/Akashvardhan-yp/Arena-tournament-platform/releases/latest/download/ArenaLeague.apk' }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/">
          <AppLogo siteName={siteName} size="sm" />
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-neutral-600 md:flex">
          <a href="#games" className="hover:text-fuchsia-600">Games</a>
          <a href="#tournaments" className="hover:text-fuchsia-600">Tournaments</a>
          <a href="#trust" className="hover:text-fuchsia-600">Why Us</a>
          <a href="#partner" className="hover:text-fuchsia-600">Partner Program</a>
          <a href="#faq" className="hover:text-fuchsia-600">FAQ</a>
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild size="sm" className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
            <a href={downloadUrl} download>Download App</a>
          </Button>
          <details className="relative">
            <summary
              aria-label="Open website menu"
              title="Menu"
              className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-md border border-border/70 text-neutral-700 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden"
            >
              <MoreVertical className="h-5 w-5" />
            </summary>
            <div className="absolute right-0 top-11 z-50 min-w-40 rounded-lg border border-border bg-white p-1 text-sm shadow-lg">
              <Link
                to="/admin"
                className="block rounded-md px-3 py-2 text-neutral-700 hover:bg-neutral-100"
              >
                Admin login
              </Link>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export default SiteHeader;
