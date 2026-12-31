import { useLoadAction } from '@arena/firebase-data';
import SiteHeader from '@/app/components/public/SiteHeader';
import HeroSection from '@/app/components/public/HeroSection';
import PlatformGuideSection from '@/app/components/public/PlatformGuideSection';
import TrustBadgesGrid from '@/app/components/public/TrustBadgesGrid';
import StatsStrip from '@/app/components/public/StatsStrip';
import GamesSection from '@/app/components/public/GamesSection';
import TournamentScheduleSection from '@/app/components/public/TournamentScheduleSection';
import FeaturedTournamentSpotlight from '@/app/components/public/FeaturedTournamentSpotlight';
import PartnerProgramSection from '@/app/components/public/PartnerProgramSection';
import ComparisonSection from '@/app/components/public/ComparisonSection';
import FaqSection from '@/app/components/public/FaqSection';
import SiteFooter from '@/app/components/public/SiteFooter';
import { useDownloadUrl } from '@/app/lib/useDownloadUrl';
import loadSiteSettings from '@/actions/loadSiteSettings';
import loadTrustBadges from '@/actions/loadTrustBadges';
import loadStatTiles from '@/actions/loadStatTiles';
import loadGames from '@/actions/loadGames';
import loadTournamentCategories from '@/actions/loadTournamentCategories';
import loadFeaturedTournament from '@/actions/loadFeaturedTournament';
import loadPartnerProgram from '@/actions/loadPartnerProgram';
import loadPartnerBenefits from '@/actions/loadPartnerBenefits';
import loadRecommendedFeatures from '@/actions/loadRecommendedFeatures';
import loadOtherPlatformsDrawbacks from '@/actions/loadOtherPlatformsDrawbacks';
import loadFaqItems from '@/actions/loadFaqItems';
import loadSocialLinks from '@/actions/loadSocialLinks';
import loadContactInfo from '@/actions/loadContactInfo';
import type {
  SiteSettings,
  TrustBadge,
  StatTile,
  Game,
  TournamentCategory,
  FeaturedTournament,
  PartnerProgram,
  PartnerBenefit,
  ListItem,
  FaqItem,
  SocialLink,
  ContactInfo,
} from '@/app/lib/types';

function HomePage() {
  const [settingsRows] = useLoadAction(loadSiteSettings, [], {});
  const [badges] = useLoadAction(loadTrustBadges, [], { onlyActive: true });
  const [stats] = useLoadAction(loadStatTiles, [], { onlyActive: true });
  const [games] = useLoadAction(loadGames, [], { onlyActive: true });
  const [categories] = useLoadAction(loadTournamentCategories, [], { onlyActive: true });
  const [featuredRows] = useLoadAction(loadFeaturedTournament, [], {});
  const [programRows] = useLoadAction(loadPartnerProgram, [], {});
  const [benefits] = useLoadAction(loadPartnerBenefits, [], { onlyActive: true });
  const [recommended] = useLoadAction(loadRecommendedFeatures, [], { onlyActive: true });
  const [drawbacks] = useLoadAction(loadOtherPlatformsDrawbacks, [], { onlyActive: true });
  const [faqRows] = useLoadAction(loadFaqItems, [], { onlyActive: true });
  const [socialRows] = useLoadAction(loadSocialLinks, [], { onlyActive: true });
  const [contactRows] = useLoadAction(loadContactInfo, [], {});

  const settings = ((settingsRows as SiteSettings[]) ?? [])[0] ?? null;
  const featured = ((featuredRows as FeaturedTournament[]) ?? [])[0] ?? null;
  const program = ((programRows as PartnerProgram[]) ?? [])[0] ?? null;
  const contact = ((contactRows as ContactInfo[]) ?? [])[0] ?? null;

  const download = useDownloadUrl(settings);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader siteName={settings?.site_name} downloadUrl={download.url} downloadAvailable={download.available} />

      <HeroSection settings={settings} downloadUrl={download.url} downloadVersion={download.version} downloadAvailable={download.available} />

      <PlatformGuideSection />

      {settings?.trust_enabled !== false ? <TrustBadgesGrid badges={(badges as TrustBadge[]) ?? []} /> : null}

      <StatsStrip stats={(stats as StatTile[]) ?? []} />

      {settings?.games_enabled !== false ? <GamesSection games={(games as Game[]) ?? []} /> : null}

      {settings?.tournaments_enabled !== false ? (
        <TournamentScheduleSection categories={(categories as TournamentCategory[]) ?? []} />
      ) : null}

      {settings?.featured_enabled !== false ? <FeaturedTournamentSpotlight featured={featured} downloadAvailable={download.available} /> : null}

      {settings?.partner_enabled !== false ? (
        <PartnerProgramSection program={program} benefits={(benefits as PartnerBenefit[]) ?? []} />
      ) : null}

      {settings?.comparison_enabled !== false ? (
        <ComparisonSection recommended={(recommended as ListItem[]) ?? []} drawbacks={(drawbacks as ListItem[]) ?? []} />
      ) : null}

      {settings?.faq_enabled !== false ? <FaqSection items={(faqRows as FaqItem[]) ?? []} /> : null}

      <SiteFooter settings={settings} socialLinks={(socialRows as SocialLink[]) ?? []} contact={contact} />
    </div>
  );
}

export default HomePage;
