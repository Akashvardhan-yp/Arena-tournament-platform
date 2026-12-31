import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import AppLogo from '@/app/components/AppLogo';
import { MoreVertical } from 'lucide-react';

type SiteHeaderProps = {
  siteName?: string;
  downloadUrl?: string;
  downloadAvailable?: boolean;
};

function SiteHeader({ siteName, downloadUrl = '#download', downloadAvailable = false }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/">
          <AppLogo siteName={siteName} size="sm" />
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-neutral-600 md:flex">
          <a href="#about" className="hover:text-fuchsia-600">About</a>
          <a href="#how-it-works" className="hover:text-fuchsia-600">How It Works</a>
          <a href="#games" className="hover:text-fuchsia-600">
            Games
          </a>
          <a href="#tournaments" className="hover:text-fuchsia-600">
            Tournaments
          </a>
          <a href="#trust" className="hover:text-fuchsia-600">
            Why Us
          </a>
          <a href="#partner" className="hover:text-fuchsia-600">
            Partner Program
          </a>
          <a href="#faq" className="hover:text-fuchsia-600">
            FAQ
          </a>
        </nav>

        <div className="flex items-center gap-2">
          {downloadAvailable && !downloadUrl.startsWith('#') ? (
            <Button asChild size="sm" className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
              <a href={downloadUrl} download="">Download APK</a>
            </Button>
          ) : (
            <Button size="sm" disabled variant="outline">APK pending</Button>
          )}
          <details className="relative">
            <summary aria-label="More options" className="flex h-9 w-9 list-none cursor-pointer items-center justify-center rounded-md border border-border text-neutral-700 hover:bg-neutral-100">
              <MoreVertical className="h-5 w-5" />
            </summary>
            <div className="absolute right-0 top-full z-50 mt-2 w-44 rounded-xl border border-border bg-white p-2 shadow-lg">
              <Link to="/admin" className="block rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100">Admin login</Link>
            </div>
          </details>
        </div>
      </div>
      <nav aria-label="Mobile site navigation" className="flex gap-5 overflow-x-auto border-t border-border/50 px-4 py-2 text-xs font-semibold text-neutral-600 md:hidden">
        <a className="shrink-0" href="#about">About</a>
        <a className="shrink-0" href="#how-it-works">How it works</a>
        <a className="shrink-0" href="#games">Games</a>
        <a className="shrink-0" href="#tournaments">Tournaments</a>
        <a className="shrink-0" href="#fair-play">Fair play</a>
        <a className="shrink-0" href="#faq">FAQ</a>
      </nav>
    </header>
  );
}

export default SiteHeader;
