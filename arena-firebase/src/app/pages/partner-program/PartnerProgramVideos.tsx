import { useState } from 'react';
import { useUser, useLoadAction } from '@arena/firebase-data';
import loadCreatorUploadEligibility from '@/actions/loadCreatorUploadEligibility';
import { Link } from 'react-router-dom';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import loadPartnerProgramVideos from '@/actions/loadPartnerProgramVideos';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials, formatRelativeTime, formatDateTime } from '@/app/lib/format';
import { Eye, ThumbsUp, MessageCircle, Clapperboard, Upload, Video as VideoIcon } from 'lucide-react';
import UploadPartnerVideoDialog from '@/app/pages/partner-program/UploadPartnerVideoDialog';
import type { PartnerProgramVideo } from '@/app/lib/types';

export default function PartnerProgramVideos() {
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [videos, loading, , refresh]: [PartnerProgramVideo[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadPartnerProgramVideos,
    [],
    { viewerPlayerId: profile?.id ?? null, search: search.trim() || null },
  );

  const [eligibilityRows] = useLoadAction(
    loadCreatorUploadEligibility,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const eligibility = eligibilityRows?.[0];
  const isAdminUploader = !!eligibility?.is_admin;
  const isApprovedPartner = eligibility?.is_program_partner === true;
  const canUpload = isAdminUploader || isApprovedPartner;
  const canUploadNow = eligibility?.can_upload_now ?? true;
  const nextUploadAt = eligibility?.next_upload_at ?? null;

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader
        title="Partner Program Video Hub"
        description="Watch videos from Arena League Partners."
        action={
          canUpload ? (
            <Button onClick={() => setUploadOpen(true)} disabled={!isAdminUploader && !canUploadNow}>
              <Upload className="mr-2 h-4 w-4" /> Upload Video
            </Button>
          ) : (
            <Link to="/partner-program">
              <Button variant="outline">
                <Clapperboard className="mr-2 h-4 w-4" /> Become a Partner
              </Button>
            </Link>
          )
        }
      />

      {canUpload && !isAdminUploader && !canUploadNow && nextUploadAt && (
        <p className="mb-4 text-xs text-muted-foreground">
          You've used your upload for this 2-day window. Next upload available on {formatDateTime(nextUploadAt)}.
        </p>
      )}

      <Input
        value={search}
        onChange={e => setSearch(e.target.value)}
        placeholder="Search videos..."
        className="mb-6 max-w-sm"
      />

      {loading && <p className="text-sm text-muted-foreground">Loading videos...</p>}
      {!loading && (videos ?? []).length === 0 && (
        <div className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
          <VideoIcon className="h-10 w-10" />
          <p>No videos yet. Check back soon.</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(videos ?? []).map(v => (
          <Link key={v.id} to={`/partner-program/videos/${v.id}`}>
            <Card className="h-full overflow-hidden transition-shadow hover:shadow-md">
              <div className="aspect-video w-full bg-muted">
                {v.thumbnail_url ? (
                  <img src={v.thumbnail_url} alt={v.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <VideoIcon className="h-8 w-8 text-muted-foreground" />
                  </div>
                )}
              </div>
              <CardContent className="space-y-2 p-3">
                <p className="line-clamp-2 text-sm font-semibold">{v.title}</p>
                <div className="flex items-center gap-2">
                  <Avatar className="h-5 w-5">
                    {v.avatar_url && <AvatarImage src={v.avatar_url} />}
                    <AvatarFallback className="text-[9px]">{initials(v.username ?? '')}</AvatarFallback>
                  </Avatar>
                  <span className="text-xs text-muted-foreground">{v.username}</span>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" /> {v.view_count}
                  </span>
                  <span className="flex items-center gap-1">
                    <ThumbsUp className="h-3.5 w-3.5" /> {v.like_count}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle className="h-3.5 w-3.5" /> {v.comment_count}
                  </span>
                  <span className="ml-auto">{formatRelativeTime(v.created_at)}</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {canUpload && (
        <UploadPartnerVideoDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          playerId={profile!.id}
          onUploaded={refresh}
        />
      )}
    </div>
  );
}
