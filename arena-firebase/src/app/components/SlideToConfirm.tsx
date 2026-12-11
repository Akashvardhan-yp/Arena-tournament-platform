import { useRef, useState, useCallback } from 'react';
import { ChevronsRight, Loader2, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SlideToConfirmProps {
  label: string;
  confirmingLabel?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  loading?: boolean;
}

// Groww-Prime-style "slide to confirm" bottom action. Drag (mouse or touch)
// the handle to the end of the track to trigger onConfirm.
export default function SlideToConfirm({ label, confirmingLabel = 'Processing...', onConfirm, disabled, loading }: SlideToConfirmProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [completed, setCompleted] = useState(false);
  const startX = useRef(0);

  const maxDrag = () => {
    const track = trackRef.current;
    if (!track) return 0;
    return track.clientWidth - 56;
  };

  const handleStart = useCallback(
    (clientX: number) => {
      if (disabled || loading || completed) return;
      startX.current = clientX - dragX;
      setDragging(true);
    },
    [disabled, loading, completed, dragX],
  );

  const handleMove = useCallback(
    (clientX: number) => {
      if (!dragging) return;
      const next = Math.min(Math.max(clientX - startX.current, 0), maxDrag());
      setDragX(next);
    },
    [dragging],
  );

  const handleEnd = useCallback(() => {
    if (!dragging) return;
    setDragging(false);
    const threshold = maxDrag() * 0.85;
    if (dragX >= threshold && maxDrag() > 0) {
      setDragX(maxDrag());
      setCompleted(true);
      Promise.resolve(onConfirm()).finally(() => {
        setCompleted(false);
        setDragX(0);
      });
    } else {
      setDragX(0);
    }
  }, [dragging, dragX, onConfirm]);

  const progress = maxDrag() > 0 ? dragX / maxDrag() : 0;

  return (
    <div
      ref={trackRef}
      className={cn(
        'relative h-14 w-full select-none overflow-hidden rounded-full bg-muted shadow-inner',
        (disabled || loading) && 'opacity-60',
      )}
      onMouseMove={e => handleMove(e.clientX)}
      onMouseUp={handleEnd}
      onMouseLeave={handleEnd}
      onTouchMove={e => handleMove(e.touches[0].clientX)}
      onTouchEnd={handleEnd}
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full bg-brand-gradient shadow-brand"
        style={{ width: `${dragX + 56}px` }}
      />
      <p
        className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-foreground/70"
        style={{ opacity: 1 - progress * 1.3 }}
      >
        {label}
      </p>
      <div
        className="absolute top-1 left-1 flex h-12 w-12 cursor-grab items-center justify-center rounded-full bg-white text-primary shadow-md active:cursor-grabbing"
        style={{ transform: `translateX(${dragX}px)` }}
        onMouseDown={e => handleStart(e.clientX)}
        onTouchStart={e => handleStart(e.touches[0].clientX)}
      >
        {loading || completed ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : progress > 0.9 ? (
          <Check className="h-5 w-5" />
        ) : (
          <ChevronsRight className="h-5 w-5" />
        )}
      </div>
      {(loading || completed) && (
        <p className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-foreground/70">
          {confirmingLabel}
        </p>
      )}
    </div>
  );
}
