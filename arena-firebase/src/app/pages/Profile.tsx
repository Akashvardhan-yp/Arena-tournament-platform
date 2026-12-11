import { useEffect, useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import updateMyProfile from '@/actions/updateMyProfile';
import loadGames from '@/actions/loadGames';
import loadMyReferralInfo from '@/actions/loadMyReferralInfo';
import claimArenaPassMilestoneReward from '@/actions/claimArenaPassMilestoneReward';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useArenaPassMembership } from '@/app/lib/useArenaPassMembership';
import PageHeader from '@/app/components/PageHeader';
import PlatformTermsDialog from '@/app/components/PlatformTermsDialog';
import ArenaPassBadge from '@/app/components/ArenaPassBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { initials } from '@/app/lib/format';
import { toast } from 'sonner';
import { Copy, Gift, Users } from 'lucide-react';
import type { Game } from '@/app/lib/types';

interface ReferralInfo {
  referral_code: string | null;
  successful_referrals: number;
}

export default function Profile() {
  const user = useUser();
  const [profile, loading, , refresh] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [games]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadGames, [], {});
  const [updateProfile, saving] = useMutateAction(updateMyProfile);
  const { isActiveMember, activeTier } = useArenaPassMembership(profile?.id ?? null);
  const [claimMilestone] = useMutateAction(claimArenaPassMilestoneReward);

  const [referralRows]: [ReferralInfo[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyReferralInfo,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile?.id },
  );
  const referralInfo = referralRows?.[0] ?? null;

  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [birthday, setBirthday] = useState('');
  const [favoriteGameId, setFavoriteGameId] = useState<string>('none');

  useEffect(() => {
    if (profile) {
      setUsername(profile.username ?? '');
      setBio(profile.bio ?? '');
      setBirthday(profile.birthday ? String(profile.birthday).slice(0, 10) : '');
      setFavoriteGameId(profile.favorite_game_id ? String(profile.favorite_game_id) : 'none');
    }
  }, [profile]);

  useEffect(() => {
    if (isActiveMember && profile?.id) {
      claimMilestone({ playerId: profile.id }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActiveMember, profile?.id]);

  const handleSave = async () => {
    if (!profile) return;
    try {
      await updateProfile({
        userEmail: profile.user_email,
        username,
        avatarUrl: profile.avatar_url,
        favoriteGameId: favoriteGameId === 'none' ? null : favoriteGameId,
        bio: bio || null,
        birthday: birthday || null,
      });
      toast.success('Profile updated!');
      refresh();
    } catch {
      toast.error('Failed to update profile.');
    }
  };

  const handleCopyReferral = () => {
    if (!referralInfo?.referral_code) return;
    const url = `${window.location.origin}${window.location.pathname}?ref=${referralInfo.referral_code}`;
    navigator.clipboard?.writeText(url);
    toast.success('Referral link copied!');
  };

  if (loading || !profile) {
    return <div className="p-8 text-sm text-muted-foreground">Loading profile...</div>;
  }

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <PageHeader title="Profile" description="Manage your gaming profile and preferences." />

      <Card className="mb-6">
        <CardContent className="flex items-center gap-4 p-6">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-primary/10 text-lg text-primary">{initials(profile.username)}</AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-lg font-bold">{profile.username}</p>
              {isActiveMember && (
                <ArenaPassBadge size="xs" label={activeTier?.badge_label ?? 'Arena Pass'} badgeStyle={activeTier?.badge_style} />
              )}
            </div>
            <p className="text-sm text-muted-foreground">{profile.user_email}</p>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6 grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-xl font-bold text-primary">{profile.points}</p>
            <p className="text-xs text-muted-foreground">Points</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-xl font-bold text-primary">{profile.total_wins}</p>
            <p className="text-xs text-muted-foreground">Wins</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-xl font-bold text-primary">{profile.total_matches}</p>
            <p className="text-xs text-muted-foreground">Matches</p>
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            Refer Friends
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Share your referral link. When a friend signs up and subscribes to Arena Pass, you both get rewarded.
          </p>
          <div className="flex items-center gap-2">
            <Input readOnly value={referralInfo?.referral_code ?? '...'} className="font-mono" />
            <Button variant="outline" size="icon" onClick={handleCopyReferral} disabled={!referralInfo?.referral_code}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Gift className="h-4 w-4 text-primary" />
            {referralInfo?.successful_referrals ?? 0} successful referral
            {(referralInfo?.successful_referrals ?? 0) === 1 ? '' : 's'} rewarded
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Edit Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Username</Label>
            <Input value={username} onChange={e => setUsername(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Favorite Game</Label>
            <Select value={favoriteGameId} onValueChange={setFavoriteGameId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {(games ?? []).map(g => (
                  <SelectItem key={g.id} value={String(g.id)}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Birthday</Label>
            <Input type="date" value={birthday} onChange={e => setBirthday(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              Arena Pass members get a birthday coupon automatically on this date.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Bio</Label>
            <Textarea value={bio} onChange={e => setBio(e.target.value)} rows={3} />
          </div>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </CardContent>
      </Card>

      <div className="flex justify-center">
        <PlatformTermsDialog />
      </div>
    </div>
  );
}
