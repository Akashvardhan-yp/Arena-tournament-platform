import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAppVersions from '@/actions/loadAppVersions';
import createAppVersion from '@/actions/createAppVersion';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { formatDate } from '@/app/lib/format';
import { Rocket, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { AppVersion } from '@/app/lib/types';

export default function AdminAppUpdates() {
  const [versions, loading, , refresh]: [AppVersion[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAppVersions,
    [],
    {},
  );
  const [create, creating] = useMutateAction(createAppVersion);

  const [open, setOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');

  const resetForm = () => {
    setVersionLabel('');
    setReleaseNotes('');
    setDownloadUrl('');
  };

  const canSubmit = versionLabel.trim() && releaseNotes.trim() && downloadUrl.trim();

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await create({
        versionLabel: versionLabel.trim(),
        releaseNotes: releaseNotes.trim(),
        downloadUrl: downloadUrl.trim(),
      });
      toast.success('New version published. Players will be prompted to update.');
      setOpen(false);
      resetForm();
      refresh();
    } catch {
      toast.error('Failed to publish version.');
    }
  };

  const latest = versions?.[0];

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader
        title="App Updates"
        description="Publish a new version to force all players to update before continuing."
        action={
          <Dialog
            open={open}
            onOpenChange={o => {
              setOpen(o);
              if (!o) resetForm();
            }}
          >
            <DialogTrigger asChild>
              <Button>
                <Rocket className="mr-2 h-4 w-4" />
                Publish Version
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Publish New Version</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Version Label *</Label>
                  <Input
                    value={versionLabel}
                    onChange={e => setVersionLabel(e.target.value)}
                    placeholder="e.g. 2.4.0"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>What's New *</Label>
                  <Textarea
                    value={releaseNotes}
                    onChange={e => setReleaseNotes(e.target.value)}
                    placeholder="Describe the changes in this release..."
                    rows={5}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Download / Website Link *</Label>
                  <Input
                    value={downloadUrl}
                    onChange={e => setDownloadUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={handleSubmit} disabled={creating || !canSubmit}>
                  {creating ? 'Publishing...' : 'Publish & Force Update'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      {latest && (
        <Card className="mb-6 overflow-hidden rounded-3xl border-none bg-brand-gradient text-white shadow-brand">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <p className="text-xs text-white/80">Current Required Version</p>
              <p className="text-2xl font-bold">{latest.version_label}</p>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold">
              <Users className="h-4 w-4" />
              {latest.confirmed_count ?? 0} / {latest.total_players ?? 0} confirmed
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading versions...</p>}
          {(versions ?? []).map(v => (
            <div key={v.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  Version {v.version_label}
                  {v.id === latest?.id && (
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">
                      Current
                    </span>
                  )}
                </p>
                <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{v.release_notes}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Published {formatDate(v.created_at)} by {v.created_by ?? 'admin'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                {v.confirmed_count ?? 0} / {v.total_players ?? 0} confirmed
              </div>
            </div>
          ))}
          {versions?.length === 0 && !loading && (
            <p className="p-6 text-sm text-muted-foreground">No versions published yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
