import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { statusColorClass } from '@/app/lib/format';

export default function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn('capitalize', statusColorClass(status), className)}>
      {status}
    </Badge>
  );
}
