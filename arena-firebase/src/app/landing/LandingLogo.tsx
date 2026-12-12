import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';

type LandingLogoProps = {
  siteName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
};

const badgeSizes: Record<NonNullable<LandingLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
};

const iconSizes: Record<NonNullable<LandingLogoProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
};

const textSizes: Record<NonNullable<LandingLogoProps['size']>, string> = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-2xl',
};

function LandingLogo({ siteName = 'Arena League', size = 'md', showWordmark = true, className }: LandingLogoProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className={cn('flex items-center justify-center bg-primary text-primary-foreground shadow-sm', badgeSizes[size])}>
        <Trophy className={iconSizes[size]} />
      </div>
      {showWordmark && <span className={cn('font-bold tracking-tight text-primary', textSizes[size])}>{siteName}</span>}
    </div>
  );
}

export default LandingLogo;
