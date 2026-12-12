import { Link } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import AppLogo from '@/app/components/AppLogo';
import SiteSettingsSection from '@/app/components/admin/SiteSettingsSection';
import GamesSection from '@/app/components/admin/GamesSection';
import TournamentCategoriesSection from '@/app/components/admin/TournamentCategoriesSection';
import FeaturedTournamentSection from '@/app/components/admin/FeaturedTournamentSection';
import PartnerProgramSection from '@/app/components/admin/PartnerProgramSection';
import TrustBadgesSection from '@/app/components/admin/TrustBadgesSection';
import StatTilesSection from '@/app/components/admin/StatTilesSection';
import ComparisonSection from '@/app/components/admin/ComparisonSection';
import FaqSection from '@/app/components/admin/FaqSection';
import SocialLinksSection from '@/app/components/admin/SocialLinksSection';
import ContactInfoSection from '@/app/components/admin/ContactInfoSection';

function AdminPage() {
  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="border-b border-border/60 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <AppLogo size="sm" />
            <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-xs font-semibold text-fuchsia-700">Admin</span>
          </div>
          <Button asChild variant="ghost" size="sm" className="gap-2">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              View site
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Tabs defaultValue="content" className="w-full">
          <TabsList className="mb-6 grid h-auto w-full grid-cols-2 gap-1 p-1 sm:grid-cols-4">
            <TabsTrigger value="content" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Content</TabsTrigger>
            <TabsTrigger value="games" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Games</TabsTrigger>
            <TabsTrigger value="tournaments" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Tournaments</TabsTrigger>
            <TabsTrigger value="partner" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Partner Program</TabsTrigger>
            <TabsTrigger value="stats" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Stats & Badges</TabsTrigger>
            <TabsTrigger value="comparison" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Comparison</TabsTrigger>
            <TabsTrigger value="faq" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">FAQ</TabsTrigger>
            <TabsTrigger value="contact" className="min-h-10 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:text-sm">Social & Contact</TabsTrigger>
          </TabsList>

          <TabsContent value="content" className="space-y-6">
            <SiteSettingsSection />
          </TabsContent>

          <TabsContent value="games" className="space-y-6">
            <GamesSection />
          </TabsContent>

          <TabsContent value="tournaments" className="space-y-6">
            <FeaturedTournamentSection />
            <TournamentCategoriesSection />
          </TabsContent>

          <TabsContent value="partner" className="space-y-6">
            <PartnerProgramSection />
          </TabsContent>

          <TabsContent value="stats" className="space-y-6">
            <StatTilesSection />
            <TrustBadgesSection />
          </TabsContent>

          <TabsContent value="comparison" className="space-y-6">
            <ComparisonSection />
          </TabsContent>

          <TabsContent value="faq" className="space-y-6">
            <FaqSection />
          </TabsContent>

          <TabsContent value="contact" className="space-y-6">
            <ContactInfoSection />
            <SocialLinksSection />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

export default AdminPage;
