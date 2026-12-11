import PageHeader from '@/app/components/PageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import AdminPartnerApplications from '@/app/pages/admin/partner-program/AdminPartnerApplications';
import AdminPartnerMembers from '@/app/pages/admin/partner-program/AdminPartnerMembers';
import AdminPartnerVideos from '@/app/pages/admin/partner-program/AdminPartnerVideos';
import AdminCreatorFeed from '@/app/pages/admin/partner-program/AdminCreatorFeed';

export default function AdminPartnerProgram() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Partner Program"
        description="Review applications, manage active partners, and moderate uploaded videos."
        action={
          <Button variant="outline" asChild>
            <Link to="/admin/partner-program-terms">
              <FileText className="mr-1.5 h-4 w-4" /> Manage Terms
            </Link>
          </Button>
        }
      />

      <Tabs defaultValue="applications">
        <TabsList>
          <TabsTrigger value="applications">Applications</TabsTrigger>
          <TabsTrigger value="members">Partners</TabsTrigger>
          <TabsTrigger value="videos">Video Moderation</TabsTrigger>
          <TabsTrigger value="feed">Creators Feed</TabsTrigger>
        </TabsList>

        <TabsContent value="applications" className="mt-4">
          <AdminPartnerApplications />
        </TabsContent>
        <TabsContent value="members" className="mt-4">
          <AdminPartnerMembers />
        </TabsContent>
        <TabsContent value="videos" className="mt-4">
          <AdminPartnerVideos />
        </TabsContent>
        <TabsContent value="feed" className="mt-4">
          <AdminCreatorFeed />
        </TabsContent>
      </Tabs>
    </div>
  );
}
