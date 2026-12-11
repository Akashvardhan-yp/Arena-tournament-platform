import { useRef, useState } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import uploadCreatorFeedImage from '@/actions/uploadCreatorFeedImage';
import createCreatorFeedPost from '@/actions/createCreatorFeedPost';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Loader2, ImagePlus, X, Plus } from 'lucide-react';
import { toast } from 'sonner';

export default function CreateFeedPostDialog({
  open,
  onOpenChange,
  playerId,
  onPosted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  playerId: number;
  onPosted: () => void;
}) {
  const [uploadFile, uploadingFile] = useMutateAction(uploadCreatorFeedImage);
  const [createPost, creating] = useMutateAction(createCreatorFeedPost);

  const [caption, setCaption] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [withPoll, setWithPoll] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  const imageInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setCaption('');
    setImageUrl('');
    setWithPoll(false);
    setQuestion('');
    setOptions(['', '']);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be 5 MB or smaller.');
      return;
    }
    setUploadingImage(true);
    try {
      const key = `creator-feed-posts/${playerId}/${Date.now()}-${file.name}`;
      const result = (await uploadFile({ key, file })) as { item: { assetUrl: string } };
      setImageUrl(result.item.assetUrl);
    } catch {
      toast.error('Failed to upload image.');
    } finally {
      setUploadingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  };

  const validOptions = options.map(o => o.trim()).filter(Boolean);
  const pollValid = !withPoll || (question.trim() && validOptions.length >= 2);

  const handleSubmit = async () => {
    if (!imageUrl) {
      toast.error('Please upload an image.');
      return;
    }
    if (withPoll && !pollValid) {
      toast.error('Add a question and at least 2 poll options.');
      return;
    }
    try {
      await createPost({
        playerId,
        caption: caption.trim() || null,
        imageUrl,
        pollQuestion: withPoll ? question.trim() : null,
        optionTexts: withPoll ? validOptions : [],
      });
      toast.success('Posted to the Creators Feed!');
      reset();
      onOpenChange(false);
      onPosted();
    } catch {
      toast.error('Failed to publish post.');
    }
  };

  const busy = uploadingFile || creating || uploadingImage;

  return (
    <Dialog open={open} onOpenChange={v => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Feed Post</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Image</Label>
            {imageUrl ? (
              <div className="flex items-center gap-3">
                <img src={imageUrl} alt="" className="h-20 w-32 rounded-md border border-border object-cover" />
                <Button type="button" variant="ghost" size="icon" onClick={() => setImageUrl('')}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" disabled={uploadingImage} onClick={() => imageInputRef.current?.click()}>
                {uploadingImage ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
                Upload Image
              </Button>
            )}
            <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="feedCaption">Caption (optional)</Label>
            <Textarea id="feedCaption" value={caption} onChange={e => setCaption(e.target.value)} rows={3} />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <Label className="text-sm">Add a poll</Label>
              <p className="text-xs text-muted-foreground">Let viewers vote on a question with this post.</p>
            </div>
            <Switch checked={withPoll} onCheckedChange={setWithPoll} />
          </div>

          {withPoll && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="space-y-1.5">
                <Label>Question</Label>
                <Input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask something..." />
              </div>
              <div className="space-y-2">
                <Label>Options</Label>
                {options.map((opt, idx) => (
                  <Input
                    key={idx}
                    value={opt}
                    onChange={e => setOptions(prev => prev.map((o, i) => (i === idx ? e.target.value : o)))}
                    placeholder={`Option ${idx + 1}`}
                  />
                ))}
                <Button type="button" variant="ghost" size="sm" onClick={() => setOptions(prev => [...prev, ''])}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> Add option
                </Button>
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={busy}>
            {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Post
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
