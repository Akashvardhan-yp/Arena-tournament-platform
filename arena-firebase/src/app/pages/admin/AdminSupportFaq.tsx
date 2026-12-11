import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import loadAllFaqItems from '@/actions/loadAllFaqItems';
import createFaqItem from '@/actions/createFaqItem';
import updateFaqItem from '@/actions/updateFaqItem';
import deleteFaqItem from '@/actions/deleteFaqItem';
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
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { SupportFaqItem } from '@/app/lib/types';

const emptyForm = { id: 0, question: '', answer: '', sortOrder: 0, isActive: true };

export default function AdminSupportFaq() {
  const [items, loading, , refresh]: [SupportFaqItem[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllFaqItems,
    [],
    {},
  );
  const [create, creating] = useMutateAction(createFaqItem);
  const [update] = useMutateAction(updateFaqItem);
  const [remove] = useMutateAction(deleteFaqItem);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isEdit = form.id > 0;
  const sorted = [...(items ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  const openCreate = () => {
    setForm({ ...emptyForm, sortOrder: sorted.length ? sorted[sorted.length - 1].sort_order + 1 : 1 });
    setOpen(true);
  };

  const openEdit = (item: SupportFaqItem) => {
    setForm({ id: item.id, question: item.question, answer: item.answer, sortOrder: item.sort_order, isActive: item.is_active });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.question.trim() || !form.answer.trim()) return;
    try {
      if (isEdit) {
        await update({ id: form.id, question: form.question, answer: form.answer, sortOrder: form.sortOrder, isActive: form.isActive });
        toast.success('FAQ item updated.');
      } else {
        await create({ question: form.question, answer: form.answer, sortOrder: form.sortOrder });
        toast.success('FAQ item created.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save FAQ item.');
    }
  };

  const handleToggleActive = async (item: SupportFaqItem) => {
    await update({ id: item.id, question: item.question, answer: item.answer, sortOrder: item.sort_order, isActive: !item.is_active });
    refresh();
  };

  const handleMove = async (item: SupportFaqItem, direction: -1 | 1) => {
    const idx = sorted.findIndex(i => i.id === item.id);
    const swapWith = sorted[idx + direction];
    if (!swapWith) return;
    await Promise.all([
      update({ id: item.id, question: item.question, answer: item.answer, sortOrder: swapWith.sort_order, isActive: item.is_active }),
      update({ id: swapWith.id, question: swapWith.question, answer: swapWith.answer, sortOrder: item.sort_order, isActive: swapWith.is_active }),
    ]);
    refresh();
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('FAQ item removed.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete FAQ item.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader
        title="Support FAQ Menu"
        description="Manage the quick-reply questions and answers shown in the player support chat."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Question
          </Button>
        }
      />

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading FAQ items...</p>}
          {sorted.map((item, idx) => (
            <div key={item.id} className={cn('flex items-start gap-3 p-4', !item.is_active && 'opacity-50')}>
              <div className="flex flex-col gap-1 pt-0.5">
                <button
                  disabled={idx === 0}
                  onClick={() => handleMove(item, -1)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  disabled={idx === sorted.length - 1}
                  onClick={() => handleMove(item, 1)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{item.question}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{item.answer}</p>
              </div>
              <Switch checked={item.is_active} onCheckedChange={() => handleToggleActive(item)} />
              <Button size="icon" variant="ghost" onClick={() => openEdit(item)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="ghost" onClick={() => setDeleteId(item.id)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          {sorted.length === 0 && !loading && <p className="p-6 text-sm text-muted-foreground">No FAQ items yet.</p>}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Question' : 'Add Question'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Question *</Label>
              <Input value={form.question} onChange={e => setForm({ ...form, question: e.target.value })} placeholder="e.g. How long does review take?" />
            </div>
            <div className="space-y-1.5">
              <Label>Answer *</Label>
              <Textarea value={form.answer} onChange={e => setForm({ ...form, answer: e.target.value })} rows={4} placeholder="Canned answer shown to the player" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || !form.question.trim() || !form.answer.trim()}>
              {isEdit ? 'Save Changes' : 'Create'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this FAQ item?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
