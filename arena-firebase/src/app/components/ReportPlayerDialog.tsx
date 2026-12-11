import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Flag } from 'lucide-react';
import { toast } from 'sonner';

interface ReportPlayerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  playerName: string;
}

// Cosmetic, front-end-only report flow: no data is persisted and no one is
// notified. It simply gives players a way to signal intent and see
// confirmation feedback.
export default function ReportPlayerDialog({ open, onOpenChange, playerName }: ReportPlayerDialogProps) {
  const [reason, setReason] = useState('');

  const handleConfirm = () => {
    onOpenChange(false);
    setReason('');
    toast.success('Player reported successfully');
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) setReason('');
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-destructive" />
            Report this player?
          </DialogTitle>
          <DialogDescription>
            You're reporting <span className="font-medium text-foreground">{playerName}</span>. This helps us keep the
            community fair.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="report-reason" className="text-xs text-muted-foreground">
            Reason (optional)
          </Label>
          <Textarea
            id="report-reason"
            placeholder="What happened? (optional)"
            value={reason}
            onChange={e => setReason(e.target.value)}
            className="min-h-[80px] resize-none"
          />
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm}>
            Report Player
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
