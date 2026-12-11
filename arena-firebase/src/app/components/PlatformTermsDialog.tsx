import { useLoadAction } from '@arena/firebase-data';
import loadActivePlatformTerms from '@/actions/loadActivePlatformTerms';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollText } from 'lucide-react';
import type { PlatformTerms } from '@/app/lib/types';

export default function PlatformTermsDialog({
  trigger,
  variant = 'link',
}: {
  trigger?: React.ReactNode;
  variant?: 'link' | 'ghost' | 'outline';
}) {
  const [terms, loading]: [PlatformTerms[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadActivePlatformTerms,
    [],
    {}
  );
  const active = terms?.[0] ?? null;

  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant={variant} size="sm" className="h-auto p-0 text-muted-foreground">
            <ScrollText className="mr-1.5 h-3.5 w-3.5" /> Terms &amp; Conditions
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[80vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Platform Terms &amp; Conditions{active ? ` (v${active.version})` : ''}</DialogTitle>
        </DialogHeader>
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {!loading && !active && <p className="text-sm text-muted-foreground">Terms have not been published yet.</p>}
        {!loading && active && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{active.content}</p>}
      </DialogContent>
    </Dialog>
  );
}
