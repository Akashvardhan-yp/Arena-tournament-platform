import { action } from '@arena/firebase-data';

function saveSiteSettings() {
  return action('saveSiteSettings', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE site_settings
      SET
        site_name = {{params.siteName}},
        hero_headline = {{params.heroHeadline}},
        hero_subtext = {{params.heroSubtext}},
        hero_primary_cta_label = {{params.heroPrimaryCtaLabel}},
        hero_primary_cta_url = {{params.heroPrimaryCtaUrl}},
        hero_secondary_cta_label = {{params.heroSecondaryCtaLabel}},
        hero_secondary_cta_url = {{params.heroSecondaryCtaUrl}},
        trust_enabled = {{params.trustEnabled}},
        games_enabled = {{params.gamesEnabled}},
        tournaments_enabled = {{params.tournamentsEnabled}},
        featured_enabled = {{params.featuredEnabled}},
        partner_enabled = {{params.partnerEnabled}},
        comparison_enabled = {{params.comparisonEnabled}},
        faq_enabled = {{params.faqEnabled}},
        footer_text = {{params.footerText}},
        legal_notice = {{params.legalNotice}},
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default saveSiteSettings;
