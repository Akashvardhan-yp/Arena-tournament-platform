import { useMemo, useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadCommunityPosts from '@/actions/loadCommunityPosts';
import createCommunityPost from '@/actions/createCommunityPost';
import updateCommunityPost from '@/actions/updateCommunityPost';
import deleteCommunityPost from '@/actions/deleteCommunityPost';
import { groupCommunityPosts } from '@/app/lib/communityPosts';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Pencil, Plus, Trash2, Pin, Vote, X } from 'lucide-react';
import { toast } from 'sonner';
import { formatRelativeTime } from '@/app/lib/format';
import type { CommunityPost } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  title: '',
  body: '',
  imageUrl: '',
  isPinned: false,
  addPoll: false,
  pollQuestion: '',
  pollOptions: ['', ''],
};

export default function AdminCommunity() {
  const user = useUser();
  const [rows, loading, , refresh] = useLoadAction(loadCommunityPosts, [], {});
  const posts: CommunityPost[] = useMemo(() => groupCommunityPosts(rows ?? []), [rows]);
  const [create, creating] = useMutateAction(createCommunityPost);
  const [update, updating] = useMutateAction(updateCommunityPost);
  const [remove] = useMutateAction(deleteCommunityPost);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (p: CommunityPost) => {
    setForm({
      ...emptyForm,
      id: p.id,
      title: p.title,
      body: p.body,
      imageUrl: p.image_url ?? '',
      isPinned: p.is_pinned,
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.title || !form.body) return;
    const cleanOptions = form.pollOptions.map(o => o.trim()).filter(Boolean);
    if (form.addPoll && (!form.pollQuestion.trim() || cleanOptions.length < 2)) {
      toast.error('Provide a poll question and at least 2 options.');
      return;
    }
    try {
      if (isEdit) {
        await update({
          id: form.id,
          title: form.title,
          body: form.body,
          imageUrl: form.imageUrl || null,
          isPinned: form.isPinned,
        });
        toast.success('Post updated.');
      } else {
        await create({
          authorEmail: user?.email ?? '',
          authorName: user?.name ?? 'Admin',
          title: form.title,
          body: form.body,
          imageUrl: form.imageUrl || null,
          isPinned: form.isPinned,
          question: form.addPoll ? form.pollQuestion.trim() : null,
          optionTexts: form.addPoll ? cleanOptions : [],
        });
        toast.success('Post published.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save post.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Post deleted.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete post.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader
        title="Community Management"
        description="Create, edit, or delete community posts and attach polls."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> New Post
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading posts...</p>
      ) : (
        <div className="space-y-3">
          {posts.map(p => (
            <Card key={p.id}>
              <CardContent className="flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{p.title}</p>
                    {p.is_pinned && <Pin className="h-3.5 w-3.5 text-primary" />}
                    {p.poll && <Vote className="h-3.5 w-3.5 text-primary" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.body}</p>
                  {p.poll && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Poll: {p.poll.question} ({(p.poll.options ?? []).reduce((s, o) => s + o.vote_count, 0)} votes)
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">{formatRelativeTime(p.created_at)}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => openEdit(p)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setDeleteId(p.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
          {posts.length === 0 && <p className="text-sm text-muted-foreground">No posts yet.</p>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Post' : 'New Post'}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Body</Label>
              <Textarea rows={5} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Image URL</Label>
              <Input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} />
            </div>
            <div className="flex items-center gap-2">
              <Label>Pin to top</Label>
              <Switch checked={form.isPinned} onCheckedChange={v => setForm({ ...form, isPinned: v })} />
            </div>
            {!isEdit && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <div className="flex items-center gap-2">
                  <Label>Attach a poll</Label>
                  <Switch checked={form.addPoll} onCheckedChange={v => setForm({ ...form, addPoll: v })} />
                </div>
                {form.addPoll && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>Poll Question</Label>
                      <Input
                        value={form.pollQuestion}
                        onChange={e => setForm({ ...form, pollQuestion: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Options</Label>
                      {form.pollOptions.map((opt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <Input
                            value={opt}
                            placeholder={`Option ${idx + 1}`}
                            onChange={e =>
                              setForm({
                                ...form,
                                pollOptions: form.pollOptions.map((o, i) => (i === idx ? e.target.value : o)),
                              })
                            }
                          />
                          {form.pollOptions.length > 2 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setForm({ ...form, pollOptions: form.pollOptions.filter((_, i) => i !== idx) })
                              }
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setForm({ ...form, pollOptions: [...form.pollOptions, ''] })}
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" /> Add Option
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Publish Post'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
