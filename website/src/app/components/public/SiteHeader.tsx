import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import AppLogo from '@/app/components/AppLogo';

type SiteHeaderProps = {
  siteName?: string;
};

function SiteHeader({ siteName }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link to="/">
          <AppLogo siteName={siteName} size="sm" />
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-neutral-600 md:flex">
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
          <Button asChild size="sm" variant="outline">
            <Link to="/admin">Admin Login</Link>
          </Button>
          <Button asChild size="sm" className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
            <a href="#download">Download App</a>
          </Button>
        </div>
      </div>
    </header>
  );
}

export default SiteHeader;
