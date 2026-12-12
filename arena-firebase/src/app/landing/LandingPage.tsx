import { useLoadAction } from '@arena/firebase-data';
import SiteHeader from '@/app/landing/public/SiteHeader';
import HeroSection from '@/app/landing/public/HeroSection';
import PlatformGuideSection from '@/app/landing/public/PlatformGuideSection';
import TrustBadgesGrid from '@/app/landing/public/TrustBadgesGrid';
import StatsStrip from '@/app/landing/public/StatsStrip';
import GamesSection from '@/app/landing/public/GamesSection';
import TournamentScheduleSection from '@/app/landing/public/TournamentScheduleSection';
import FeaturedTournamentSpotlight from '@/app/landing/public/FeaturedTournamentSpotlight';
import PartnerProgramSection from '@/app/landing/public/PartnerProgramSection';
import ComparisonSection from '@/app/landing/public/ComparisonSection';
import FaqSection from '@/app/landing/public/FaqSection';
import SiteFooter from '@/app/landing/public/SiteFooter';
import loadSiteSettings from '@/actions/loadSiteSettings';
import loadTrustBadges from '@/actions/loadTrustBadges';
import loadStatTiles from '@/actions/loadStatTiles';
import loadGames from '@/actions/loadSiteGames';
import loadTournamentCategories from '@/actions/loadTournamentCategories';
import loadFeaturedTournament from '@/actions/loadFeaturedTournament';
import loadPartnerProgram from '@/actions/loadPartnerProgram';
import loadPartnerBenefits from '@/actions/loadPartnerBenefits';
import loadRecommendedFeatures from '@/actions/loadRecommendedFeatures';
import loadOtherPlatformsDrawbacks from '@/actions/loadOtherPlatformsDrawbacks';
import loadFaqItems from '@/actions/loadSiteFaqItems';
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
} from '@/app/landing/types';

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

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader siteName={settings?.site_name} />
      <HeroSection settings={settings} />
      <PlatformGuideSection />
      {settings?.trust_enabled !== false ? <TrustBadgesGrid badges={(badges as TrustBadge[]) ?? []} /> : null}
      <StatsStrip stats={(stats as StatTile[]) ?? []} />
      {settings?.games_enabled !== false ? <GamesSection games={(games as Game[]) ?? []} /> : null}
      {settings?.tournaments_enabled !== false ? (
        <TournamentScheduleSection categories={(categories as TournamentCategory[]) ?? []} />
      ) : null}
      {settings?.featured_enabled !== false ? <FeaturedTournamentSpotlight featured={featured} /> : null}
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
