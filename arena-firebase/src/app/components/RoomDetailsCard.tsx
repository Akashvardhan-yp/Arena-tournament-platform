import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { KeyRound, Copy, Check, Gamepad2 } from 'lucide-react';

interface RoomDetailsCardProps {
  roomId: string;
  roomPassword: string | null;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard not available, ignore
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 p-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate font-mono text-sm font-semibold">{value}</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="shrink-0">
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
        <span className="ml-1.5">{copied ? 'Copied' : 'Copy'}</span>
      </Button>
    </div>
  );
}

export default function RoomDetailsCard({ roomId, roomPassword }: RoomDetailsCardProps) {
  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Gamepad2 className="h-4 w-4 text-primary" /> Room Details
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 pt-0">
        <CopyField label="Room ID" value={roomId} />
        {roomPassword && <CopyField label="Room Password" value={roomPassword} />}
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <KeyRound className="h-3 w-3" /> Shared by the admin - keep it private and join the room a few minutes before start time.
        </p>
      </CardContent>
    </Card>
  );
}
