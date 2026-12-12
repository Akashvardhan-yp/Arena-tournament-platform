import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AppLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const badgeSizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
};

const iconSizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
};

const textSizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-2xl',
};

export default function AppLogo({ size = 'md', showWordmark = true, className }: AppLogoProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center bg-brand-gradient text-white shadow-sm',
          badgeSizes[size],
        )}
      >
        <Trophy className={iconSizes[size]} />
      </div>
      {showWordmark && (
        <span
          className={cn(
            'font-bold tracking-tight text-brand-gradient',
            textSizes[size],
          )}
        >
          EsportsArena
        </span>
      )}
    </div>
  );
}
