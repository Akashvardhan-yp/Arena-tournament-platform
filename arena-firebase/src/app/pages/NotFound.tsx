import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { CompassIcon } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex h-[70vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <CompassIcon className="h-10 w-10 text-muted-foreground" />
      <p className="text-lg font-semibold">Page not found</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Button asChild>
        <Link to="/">Back to Home</Link>
      </Button>
    </div>
  );
}
