import { cn } from '@/lib/utils';

type AppLogoProps = {
  siteName?: string;
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
};

const sizes: Record<NonNullable<AppLogoProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-20 w-20',
};

function AppLogo({ siteName = 'Arena League Tournament', size = 'md', showWordmark = true, className }: AppLogoProps) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <img src="/arena-league-logo.png" alt="Arena League Tournament" className={cn('shrink-0 rounded-xl object-contain', sizes[size])} />
      {showWordmark ? <span className={cn('font-bold tracking-tight text-brand-gradient')}>{siteName}</span> : null}
    </div>
  );
}

export default AppLogo;
