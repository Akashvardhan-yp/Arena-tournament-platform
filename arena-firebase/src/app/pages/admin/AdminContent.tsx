import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadContentBlocks from '@/actions/loadContentBlocks';
import updateContentBlock from '@/actions/updateContentBlock';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import type { ContentBlock } from '@/app/lib/types';

export default function AdminContent() {
  const [blocks, loading, , refresh]: [ContentBlock[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadContentBlocks,
    [],
    {},
  );
  const [update, saving] = useMutateAction(updateContentBlock);

  const [forms, setForms] = useState<Record<string, Partial<ContentBlock>>>({});

  useEffect(() => {
    if (blocks) {
      const initial: Record<string, Partial<ContentBlock>> = {};
      blocks.forEach(b => {
        initial[b.block_key] = { ...b };
      });
      setForms(initial);
    }
  }, [blocks]);

  const handleSave = async (blockKey: string) => {
    const f = forms[blockKey];
    if (!f) return;
    try {
      await update({
        blockKey,
        title: f.title ?? null,
        subtitle: f.subtitle ?? null,
        imageUrl: f.image_url ?? null,
        linkUrl: f.link_url ?? null,
        isActive: f.is_active ?? true,
      });
      toast.success('Content updated.');
      refresh();
    } catch {
      toast.error('Failed to update content.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader title="Content Management" description="Edit homepage banners and site branding." />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading content...</p>
      ) : (
        <div className="space-y-6">
          {(blocks ?? []).map(b => {
            const f = forms[b.block_key] ?? {};
            return (
              <Card key={b.block_key}>
                <CardHeader>
                  <CardTitle className="text-base capitalize">{b.block_key.replace(/_/g, ' ')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Title</Label>
                    <Input
                      value={f.title ?? ''}
                      onChange={e => setForms({ ...forms, [b.block_key]: { ...f, title: e.target.value } })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Subtitle</Label>
                    <Input
                      value={f.subtitle ?? ''}
                      onChange={e => setForms({ ...forms, [b.block_key]: { ...f, subtitle: e.target.value } })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Image URL</Label>
                    <Input
                      value={f.image_url ?? ''}
                      onChange={e => setForms({ ...forms, [b.block_key]: { ...f, image_url: e.target.value } })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={f.is_active ?? true}
                        onCheckedChange={v => setForms({ ...forms, [b.block_key]: { ...f, is_active: v } })}
                      />
                      <Label>Active</Label>
                    </div>
                    <Button onClick={() => handleSave(b.block_key)} disabled={saving}>
                      Save
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
