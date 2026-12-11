import { useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import loadActivePartnerProgramTerms from '@/actions/loadActivePartnerProgramTerms';
import loadMyPartnerProgramApplication from '@/actions/loadMyPartnerProgramApplication';
import submitPartnerProgramApplication from '@/actions/submitPartnerProgramApplication';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDateTime } from '@/app/lib/format';
import { toast } from 'sonner';
import { Clapperboard, CheckCircle2, XCircle, Clock, PlaySquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PartnerProgramTerms, PartnerProgramApplication } from '@/app/lib/types';

export default function PartnerProgramApply() {
  const user = useUser();
  const [profile, playerLoading] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [terms]: [PartnerProgramTerms[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadActivePartnerProgramTerms, [], {});
  const [applications, appsLoading, , refresh]: [PartnerProgramApplication[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMyPartnerProgramApplication, [], { playerId: profile?.id ?? null }, { enabled: !playerLoading && !!profile });
  const [submit, submitting] = useMutateAction(submitPartnerProgramApplication);

  const [channelName, setChannelName] = useState('');
  const [platformLinks, setPlatformLinks] = useState('');
  const [audienceSize, setAudienceSize] = useState('');
  const [pitch, setPitch] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  const application = applications?.[0] ?? null;
  const activeTerms = terms?.[0] ?? null;
  const canApply = !application || application.status === 'rejected';

  const handleSubmit = async () => {
    if (!profile) return;
    if (!channelName.trim() || !pitch.trim()) {
      toast.error('Please fill in your channel name and pitch.');
      return;
    }
    if (!termsAccepted) {
      toast.error('You must accept the Partner Program terms to apply.');
      return;
    }
    try {
      await submit({
        playerId: profile.id,
        channelName: channelName.trim(),
        platformLinks: platformLinks.trim() || null,
        audienceSize: audienceSize.trim() || null,
        pitch: pitch.trim(),
        termsAccepted: true,
      });
      toast.success('Application submitted! Our team will review it soon.');
      setChannelName('');
      setPlatformLinks('');
      setAudienceSize('');
      setPitch('');
      setTermsAccepted(false);
      refresh();
    } catch {
      toast.error('Failed to submit application.');
    }
  };

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <PageHeader
        title="Partner Program"
        description="Apply to become an Arena League Partner and publish videos to the Partner Program hub."
        action={
          <Link to="/partner-program/videos">
            <Button variant="outline">
              <PlaySquare className="mr-2 h-4 w-4" /> Video Hub
            </Button>
          </Link>
        }
      />

      {appsLoading && <p className="text-sm text-muted-foreground">Loading your application status...</p>}

      {application && (
        <Card className="mb-6">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clapperboard className="h-4 w-4 text-primary" /> Your Application
              </CardTitle>
              <StatusBadge status={application.status} />
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Channel:</span> {application.channel_name}
            </p>
            <p className="text-xs text-muted-foreground">Submitted {formatDateTime(application.created_at)}</p>
            {application.status === 'pending' && (
              <div className="flex items-center gap-2 rounded-lg bg-amber-500/10 p-2.5 text-sm text-amber-700">
                <Clock className="h-4 w-4" /> Your application is under review.
              </div>
            )}
            {application.status === 'approved' && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 p-2.5 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> You're an approved Partner! Head to the Video Hub to upload.
              </div>
            )}
            {application.status === 'rejected' && (
              <div className="flex items-center gap-2 rounded-lg bg-red-500/10 p-2.5 text-sm text-red-700">
                <XCircle className="h-4 w-4" /> Not approved this time{application.review_note ? `: ${application.review_note}` : '.'}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {canApply && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{application ? 'Re-apply' : 'Apply Now'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="channelName">Channel / Creator name</Label>
              <Input id="channelName" value={channelName} onChange={e => setChannelName(e.target.value)} placeholder="e.g. ProGamerX" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="platformLinks">Platform links</Label>
              <Input
                id="platformLinks"
                value={platformLinks}
                onChange={e => setPlatformLinks(e.target.value)}
                placeholder="YouTube, Instagram, Twitch links (comma separated)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="audienceSize">Audience size</Label>
              <Input id="audienceSize" value={audienceSize} onChange={e => setAudienceSize(e.target.value)} placeholder="e.g. 15,000 followers" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pitch">Why should we approve you?</Label>
              <Textarea id="pitch" value={pitch} onChange={e => setPitch(e.target.value)} rows={4} placeholder="Tell us about your content and audience" />
            </div>

            {activeTerms && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground whitespace-pre-wrap">
                {activeTerms.content}
              </div>
            )}

            <div className="flex items-start gap-2">
              <Checkbox id="terms" checked={termsAccepted} onCheckedChange={v => setTermsAccepted(v === true)} className="mt-0.5" />
              <Label htmlFor="terms" className="text-sm font-normal">
                I have read and accept the Partner Program terms & conditions.
              </Label>
            </div>

            <Button className="w-full" disabled={submitting || !profile} onClick={handleSubmit}>
              Submit Application
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
