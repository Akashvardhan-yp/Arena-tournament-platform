import { useRef, useState } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import uploadPartnerProgramVideo from '@/actions/uploadPartnerProgramVideo';
import createPartnerProgramVideo from '@/actions/createPartnerProgramVideo';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Film, ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';

export default function UploadPartnerVideoDialog({
  open,
  onOpenChange,
  playerId,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  playerId: number;
  onUploaded: () => void;
}) {
  const [uploadFile, uploadingFile] = useMutateAction(uploadPartnerProgramVideo);
  const [createVideo, creating] = useMutateAction(createPartnerProgramVideo);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setTitle('');
    setDescription('');
    setVideoUrl('');
    setThumbnailUrl('');
  };

  const handleVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      toast.error('Please select a video file.');
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      toast.error('Video must be 200 MB or smaller.');
      return;
    }
    setUploadingVideo(true);
    try {
      const key = `partner-program-videos/${playerId}/${Date.now()}-${file.name}`;
      const result = (await uploadFile({ key, file })) as { item: { assetUrl: string } };
      setVideoUrl(result.item.assetUrl);
    } catch {
      toast.error('Failed to upload video.');
    } finally {
      setUploadingVideo(false);
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  };

  const handleThumbChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Thumbnail must be 5 MB or smaller.');
      return;
    }
    setUploadingThumb(true);
    try {
      const key = `partner-program-thumbnails/${playerId}/${Date.now()}-${file.name}`;
      const result = (await uploadFile({ key, file })) as { item: { assetUrl: string } };
      setThumbnailUrl(result.item.assetUrl);
    } catch {
      toast.error('Failed to upload thumbnail.');
    } finally {
      setUploadingThumb(false);
      if (thumbInputRef.current) thumbInputRef.current.value = '';
    }
  };

  const handleSubmit = async () => {
    if (!title.trim() || !videoUrl) {
      toast.error('Please add a title and upload a video file.');
      return;
    }
    try {
      await createVideo({
        playerId,
        title: title.trim(),
        description: description.trim() || null,
        videoUrl,
        thumbnailUrl: thumbnailUrl || null,
        durationSeconds: null,
      });
      toast.success('Video published to the hub!');
      reset();
      onOpenChange(false);
      onUploaded();
    } catch {
      toast.error('Failed to publish video.');
    }
  };

  const busy = uploadingFile || creating || uploadingVideo || uploadingThumb;

  return (
    <Dialog open={open} onOpenChange={v => !busy && onOpenChange(v)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Upload Video</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="videoTitle">Title</Label>
            <Input id="videoTitle" value={title} onChange={e => setTitle(e.target.value)} placeholder="Video title" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="videoDescription">Description</Label>
            <Textarea id="videoDescription" value={description} onChange={e => setDescription(e.target.value)} rows={3} />
          </div>

          <div className="space-y-1.5">
            <Label>Video file</Label>
            {videoUrl ? (
              <div className="flex items-center justify-between rounded-lg border border-border p-2 text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Film className="h-4 w-4" /> Video uploaded
                </span>
                <Button type="button" variant="ghost" size="icon" onClick={() => setVideoUrl('')}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" disabled={uploadingVideo} onClick={() => videoInputRef.current?.click()}>
                {uploadingVideo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Film className="mr-2 h-4 w-4" />}
                Upload Video File
              </Button>
            )}
            <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={handleVideoChange} />
          </div>

          <div className="space-y-1.5">
            <Label>Thumbnail (optional)</Label>
            {thumbnailUrl ? (
              <div className="flex items-center gap-3">
                <img src={thumbnailUrl} alt="" className="h-14 w-24 rounded-md border border-border object-cover" />
                <Button type="button" variant="ghost" size="icon" onClick={() => setThumbnailUrl('')}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" disabled={uploadingThumb} onClick={() => thumbInputRef.current?.click()}>
                {uploadingThumb ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
                Upload Thumbnail
              </Button>
            )}
            <input ref={thumbInputRef} type="file" accept="image/*" className="hidden" onChange={handleThumbChange} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={busy}>
            {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Publish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
