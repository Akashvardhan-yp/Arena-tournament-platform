import { useState } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import confirmAppVersion from '@/actions/confirmAppVersion';
import AppLogo from '@/app/components/AppLogo';
import EntryScreenArt from '@/app/components/EntryScreenArt';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/app/lib/format';
import { DownloadCloud, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import type { AppVersion } from '@/app/lib/types';

interface AppUpdateGateProps {
  version: AppVersion;
  playerId: number;
  onConfirmed: () => void;
}

// Full-screen mandatory update gate shown to a player when the admin has
// published a new app version that this player hasn't confirmed yet. Blocks
// access to every other screen until they open the download link and
// acknowledge the update.
export default function AppUpdateGate({ version, playerId, onConfirmed }: AppUpdateGateProps) {
  const [confirm, confirming] = useMutateAction(confirmAppVersion);
  const [opened, setOpened] = useState(false);

  const handleDownload = () => {
    setOpened(true);
    window.open(version.download_url, '_blank', 'noopener,noreferrer');
  };

  const handleConfirm = async () => {
    try {
      await confirm({ versionId: version.id, playerId });
      onConfirmed();
    } catch {
      toast.error('Failed to confirm update. Please try again.');
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-background p-4">
      <EntryScreenArt />
      <AppLogo size="lg" className="relative" />
      <Card className="w-full max-w-md overflow-hidden">
        <CardContent className="space-y-5 p-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand">
              <Sparkles className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-bold">Update Required</h1>
            <p className="text-sm text-muted-foreground">
              A new version of the app is available. Please update to continue.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Version {version.version_label}</p>
              <p className="text-xs text-muted-foreground">{formatDate(version.created_at)}</p>
            </div>
            <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{version.release_notes}</p>
          </div>

          <div className="space-y-2">
            <Button className="w-full gap-2" onClick={handleDownload}>
              <DownloadCloud className="h-4 w-4" />
              Download Update
            </Button>
            <Button
              className="w-full"
              variant="outline"
              disabled={!opened || confirming}
              onClick={handleConfirm}
            >
              {confirming ? 'Confirming...' : "I've Updated, Continue"}
            </Button>
            {!opened && (
              <p className="text-center text-xs text-muted-foreground">
                Open the download link above to continue.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
