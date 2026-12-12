import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import loadSiteSettings from '@/actions/loadSiteSettings';
import saveSiteSettings from '@/actions/saveSiteSettings';
import type { SiteSettings } from '@/app/landing/types';

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 1,
  site_name: 'Arena League',
  hero_headline: 'Compete. Win. Rise.',
  hero_subtext: 'Join tournaments, track your progress and compete with the community.',
  hero_primary_cta_label: 'Download App',
  hero_primary_cta_url: '#download',
  hero_secondary_cta_label: 'Explore Tournaments',
  hero_secondary_cta_url: '#tournaments',
  trust_enabled: true,
  games_enabled: true,
  tournaments_enabled: true,
  featured_enabled: true,
  partner_enabled: true,
  comparison_enabled: true,
  faq_enabled: true,
  footer_text: '© Arena League. All rights reserved.',
  legal_notice: 'Tournament participation is subject to applicable laws and platform rules.',
};

function SiteSettingsSection() {
  const [rows, loading, , reload] = useLoadAction(loadSiteSettings, [], {});
  const [save, saving] = useMutateAction(saveSiteSettings);
  const [draft, setDraft] = useState<SiteSettings | null>(null);

  const settings = ((rows as SiteSettings[]) ?? [])[0] ?? null;

  useEffect(() => {
    if (!loading && !draft) {
      setDraft(settings ?? DEFAULT_SITE_SETTINGS);
    }
  }, [settings, loading, draft]);

  if (loading || !draft) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading settings…
        </CardContent>
      </Card>
    );
  }

  const handleSave = async () => {
    try {
      await save({
      id: draft.id,
      siteName: draft.site_name,
      heroHeadline: draft.hero_headline,
      heroSubtext: draft.hero_subtext,
      heroPrimaryCtaLabel: draft.hero_primary_cta_label,
      heroPrimaryCtaUrl: draft.hero_primary_cta_url,
      heroSecondaryCtaLabel: draft.hero_secondary_cta_label,
      heroSecondaryCtaUrl: draft.hero_secondary_cta_url,
      trustEnabled: draft.trust_enabled,
      gamesEnabled: draft.games_enabled,
      tournamentsEnabled: draft.tournaments_enabled,
      featuredEnabled: draft.featured_enabled,
      partnerEnabled: draft.partner_enabled,
      comparisonEnabled: draft.comparison_enabled,
      faqEnabled: draft.faq_enabled,
      footerText: draft.footer_text,
      legalNotice: draft.legal_notice,
    });
      await reload();
      toast.success('Settings saved');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not save site settings.');
    }
  };

  const toggles: { key: keyof SiteSettings; label: string }[] = [
    { key: 'trust_enabled', label: 'Trust badges strip' },
    { key: 'games_enabled', label: 'Games showcase' },
    { key: 'tournaments_enabled', label: 'Tournament schedule' },
    { key: 'featured_enabled', label: 'Featured tournament spotlight' },
    { key: 'partner_enabled', label: 'Partner program' },
    { key: 'comparison_enabled', label: 'Why choose us / comparison' },
    { key: 'faq_enabled', label: 'FAQ section' },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Site identity & hero</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-1.5">
          <Label>Site name</Label>
          <Input value={draft.site_name} onChange={e => setDraft({ ...draft, site_name: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Hero headline</Label>
          <Input value={draft.hero_headline} onChange={e => setDraft({ ...draft, hero_headline: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Hero subtext</Label>
          <Textarea value={draft.hero_subtext} onChange={e => setDraft({ ...draft, hero_subtext: e.target.value })} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Primary CTA label</Label>
            <Input
              value={draft.hero_primary_cta_label}
              onChange={e => setDraft({ ...draft, hero_primary_cta_label: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Primary CTA URL</Label>
            <Input
              value={draft.hero_primary_cta_url}
              onChange={e => setDraft({ ...draft, hero_primary_cta_url: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Secondary CTA label</Label>
            <Input
              value={draft.hero_secondary_cta_label}
              onChange={e => setDraft({ ...draft, hero_secondary_cta_label: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Secondary CTA URL</Label>
            <Input
              value={draft.hero_secondary_cta_url}
              onChange={e => setDraft({ ...draft, hero_secondary_cta_url: e.target.value })}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {toggles.map(item => (
            <div key={item.key} className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
              <span className="text-sm">{item.label}</span>
              <Switch
                checked={Boolean(draft[item.key])}
                onCheckedChange={checked => setDraft({ ...draft, [item.key]: checked })}
              />
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          <Label>Footer text</Label>
          <Input value={draft.footer_text} onChange={e => setDraft({ ...draft, footer_text: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Legal notice</Label>
          <Textarea value={draft.legal_notice} onChange={e => setDraft({ ...draft, legal_notice: e.target.value })} />
        </div>

        <Button onClick={handleSave} disabled={saving} className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save settings
        </Button>
      </CardContent>
    </Card>
  );
}

export default SiteSettingsSection;
