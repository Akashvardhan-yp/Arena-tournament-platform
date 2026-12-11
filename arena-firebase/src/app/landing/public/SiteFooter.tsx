import { getSocialIcon } from '@/app/landing/social-icon-map';
import AppLogo from '@/app/landing/LandingLogo';
import { Mail, Phone, MapPin } from 'lucide-react';
import type { SiteSettings, SocialLink, ContactInfo } from '@/app/landing/types';

type SiteFooterProps = {
  settings: SiteSettings | null;
  socialLinks: SocialLink[];
  contact: ContactInfo | null;
};

function SiteFooter({ settings, socialLinks, contact }: SiteFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border/60 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <AppLogo siteName={settings?.site_name} size="sm" />
            <p className="mt-3 text-sm text-neutral-500">{settings?.hero_subtext}</p>

            {socialLinks.length > 0 ? (
              <div className="mt-4 flex gap-3">
                {socialLinks.map(link => {
                  const Icon = getSocialIcon(link.platform);
                  return (
                    <a
                      key={link.id}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/60 text-neutral-500 hover:border-fuchsia-300 hover:text-fuchsia-600"
                    >
                      <Icon className="h-4 w-4" />
                    </a>
                  );
                })}
              </div>
            ) : null}
          </div>

          {contact ? (
            <div>
              <h4 className="mb-3 text-sm font-bold text-neutral-900">Contact</h4>
              <div className="space-y-2 text-sm text-neutral-500">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-fuchsia-600" />
                  {contact.support_email}
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-fuchsia-600" />
                  {contact.support_phone}
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-fuchsia-600" />
                  {contact.address_line}
                </div>
              </div>
            </div>
          ) : null}

          <div>
            <h4 className="mb-3 text-sm font-bold text-neutral-900">Legal</h4>
            <p className="text-sm text-neutral-500">{settings?.legal_notice}</p>
          </div>
        </div>

        <div className="mt-10 border-t border-border/60 pt-6 text-center text-xs text-neutral-400">
          &copy; {year} {settings?.site_name ?? 'Arena League'}. {settings?.footer_text}
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
