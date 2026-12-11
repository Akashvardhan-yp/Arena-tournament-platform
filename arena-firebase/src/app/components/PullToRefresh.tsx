import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { Loader2, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const PULL_THRESHOLD = 72;
const MAX_PULL = 110;

export default function PullToRefresh({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (refreshing) return;
    const scrollTop = containerRef.current?.scrollTop ?? 0;
    if (scrollTop <= 0) {
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = true;
    } else {
      startYRef.current = null;
      pullingRef.current = false;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (!pullingRef.current || startYRef.current === null || refreshing) return;
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta <= 0) {
      setPullDistance(0);
      return;
    }
    const scrollTop = containerRef.current?.scrollTop ?? 0;
    if (scrollTop > 0) {
      pullingRef.current = false;
      setPullDistance(0);
      return;
    }
    setPullDistance(Math.min(delta * 0.5, MAX_PULL));
  };

  const handleTouchEnd = () => {
    if (!pullingRef.current) return;
    pullingRef.current = false;
    if (pullDistance >= PULL_THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullDistance(PULL_THRESHOLD);
      window.location.reload();
    } else {
      setPullDistance(0);
    }
    startYRef.current = null;
  };

  const progress = Math.min(pullDistance / PULL_THRESHOLD, 1);

  return (
    <div
      ref={containerRef}
      className="relative h-full overflow-y-auto overflow-x-hidden"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className="absolute left-0 right-0 top-0 flex items-center justify-center overflow-hidden transition-[height] duration-150"
        style={{ height: pullDistance }}
      >
        <div
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-full bg-card shadow-sm ring-1 ring-border text-primary',
            refreshing && 'animate-pulse',
          )}
        >
          {refreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowDown
              className="h-4 w-4 transition-transform"
              style={{ transform: `rotate(${progress * 180}deg)`, opacity: 0.4 + progress * 0.6 }}
            />
          )}
        </div>
      </div>
      <div
        className="transition-transform duration-150"
        style={{ transform: `translateY(${pullDistance}px)` }}
      >
        {children}
      </div>
    </div>
  );
}
