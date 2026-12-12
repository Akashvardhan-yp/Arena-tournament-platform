import { cn } from '@/lib/utils';

type AppLogoProps = {
  siteName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
};

const imageSizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
};

const textSizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'text-base',
  md: 'text-lg',
  lg: 'text-2xl',
};

function AppLogo({ siteName = 'Arena League', size = 'md', showWordmark = true, className }: AppLogoProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <img
        src="/arena-league-logo.svg"
        alt={siteName}
        className={cn('block shrink-0 object-contain', imageSizes[size])}
      />
      {showWordmark ? (
        <span className={cn('font-bold tracking-tight text-brand-gradient', textSizes[size])}>{siteName}</span>
      ) : null}
    </div>
  );
}

export default AppLogo;
