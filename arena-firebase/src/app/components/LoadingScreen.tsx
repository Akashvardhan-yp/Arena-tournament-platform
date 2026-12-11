import AppLogo from '@/app/components/AppLogo';

interface LoadingScreenProps {
  label?: string;
}

export default function LoadingScreen({ label = 'Loading Arena League...' }: LoadingScreenProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background">
      <div className="flex flex-col items-center gap-4">
        <AppLogo size="lg" showWordmark={false} className="animate-pulse" />
        <AppLogo size="md" showWordmark />
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
        <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
        <span className="h-2 w-2 animate-bounce rounded-full bg-primary" />
        <span className="ml-2">{label}</span>
      </div>
    </div>
  );
}
