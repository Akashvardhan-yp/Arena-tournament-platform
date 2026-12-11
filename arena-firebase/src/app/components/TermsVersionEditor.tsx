import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime } from '@/app/lib/format';
import { toast } from 'sonner';
import { Send } from 'lucide-react';

interface TermsVersion {
  id: number;
  version: number;
  content: string;
  is_active: boolean;
  created_at: string;
}

export default function TermsVersionEditor({
  versions,
  loading,
  publishing,
  onPublish,
}: {
  versions: TermsVersion[];
  loading: boolean;
  publishing: boolean;
  onPublish: (content: string) => Promise<unknown>;
}) {
  const active = versions.find(v => v.is_active) ?? versions[0];
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);

  const startEditing = () => {
    setDraft(active?.content ?? '');
    setEditing(true);
  };

  const publish = async () => {
    if (!draft.trim()) {
      toast.error('Content cannot be empty.');
      return;
    }
    try {
      await onPublish(draft.trim());
      toast.success('New version published.');
      setEditing(false);
    } catch {
      toast.error('Failed to publish new version.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">
            Current version {active ? `(v${active.version})` : ''}
          </CardTitle>
          {!editing && (
            <Button size="sm" onClick={startEditing} disabled={loading}>
              Edit &amp; Publish New Version
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
          {!loading && !editing && (
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {active?.content ?? 'No version published yet.'}
            </p>
          )}
          {editing && (
            <div className="space-y-3">
              <Textarea value={draft} onChange={e => setDraft(e.target.value)} rows={14} className="font-mono text-sm" />
              <div className="flex gap-2">
                <Button onClick={publish} disabled={publishing}>
                  <Send className="mr-1.5 h-4 w-4" /> Publish as new version
                </Button>
                <Button variant="outline" onClick={() => setEditing(false)} disabled={publishing}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Version history</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border p-0">
          {versions.length === 0 && <p className="p-4 text-sm text-muted-foreground">No versions yet.</p>}
          {versions.map(v => (
            <div key={v.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-medium">Version {v.version}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(v.created_at)}</p>
              </div>
              {v.is_active && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Active</span>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
