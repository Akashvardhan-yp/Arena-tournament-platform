import { cn } from '@/lib/utils';

type LandingLogoProps = {
  siteName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
};

const sizes: Record<NonNullable<LandingLogoProps['size']>, string> = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-14',
};

function LandingLogo({ siteName = 'Arena League', size = 'md', showWordmark = true, className }: LandingLogoProps) {
  return (
    <div className={cn('flex min-w-0 items-center', className)} aria-label={siteName}>
      <img
        src={showWordmark ? '/arena-league-logo.svg' : '/arena-league-icon.svg'}
        alt={siteName}
        className={cn('h-auto max-w-full object-contain', sizes[size], showWordmark ? 'w-auto' : 'aspect-square')}
      />
    </div>
  );
}

export default LandingLogo;
