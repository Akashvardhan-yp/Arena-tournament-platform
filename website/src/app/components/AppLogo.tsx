import { cn } from '@/lib/utils';

type AppLogoProps = {
  siteName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
};

const sizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-14',
};

function AppLogo({ size = 'md', showWordmark = true, className }: AppLogoProps) {
  return (
    <div className={cn('flex items-center', className)}>
      <img
        src={showWordmark ? '/arena-league-logo.svg' : '/arena-league-icon.svg'}
        alt="Arena League"
        className={cn('h-auto max-w-full object-contain', sizes[size], showWordmark ? 'w-auto' : 'aspect-square')}
      />
    </div>
  );
}

export default AppLogo;
