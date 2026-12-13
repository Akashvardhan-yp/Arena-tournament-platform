import { useState } from 'react';
import { Trophy, Star } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const sizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-14',
};

export default function AppLogo({ size = 'md', showWordmark = true, className }: AppLogoProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div
      className={cn('flex min-w-0 items-center gap-2', className)}
      aria-label="Arena League"
    >
      {!imageFailed ? (
        <img
          src={showWordmark ? '/arena-league-logo.svg' : '/arena-league-icon.svg'}
          alt="Arena League"
          onError={() => setImageFailed(true)}
          className={cn(
            'block h-auto max-h-16 max-w-full shrink-0 object-contain',
            sizes[size],
            showWordmark ? 'w-auto' : 'aspect-square',
          )}
        />
      ) : (
        <>
          <span className="relative flex aspect-square shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-purple-700 text-white shadow-sm" style={{ height: size === 'sm' ? 32 : size === 'md' ? 40 : 56 }}>
            <Trophy className="h-1/2 w-1/2" />
            <Star className="absolute left-1/2 top-[43%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 fill-amber-300 text-amber-100" />
          </span>
          {showWordmark && (
            <span className="truncate text-lg font-extrabold tracking-tight text-foreground">
              Arena League
            </span>
          )}
        </>
      )}
    </div>
  );
}
