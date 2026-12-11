export function formatCurrency(amount: number | string | null | undefined): string {
  const value = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

export function formatCoins(amount: number | string | null | undefined): string {
  const value = Number(amount ?? 0);
  return `${value.toLocaleString()} coins`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  const diffMs = date.getTime() - Date.now();
  const diffSec = Math.round(diffMs / 1000);
  const units: [number, string][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [7, 'day'],
    [4.345, 'week'],
    [12, 'month'],
    [Number.POSITIVE_INFINITY, 'year'],
  ];
  let unitValue = diffSec;
  let unitName = 'second';
  for (const [amount, name] of units) {
    if (Math.abs(unitValue) < amount) {
      unitName = name;
      break;
    }
    unitValue = unitValue / amount;
    unitName = name;
  }
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  return rtf.format(Math.round(unitValue), unitName as Intl.RelativeTimeFormatUnit);
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function statusColorClass(status: string): string {
  switch (status) {
    case 'live':
      return 'bg-red-500/10 text-red-600 border-red-500/20';
    case 'upcoming':
      return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
    case 'completed':
      return 'bg-gray-500/10 text-gray-600 border-gray-500/20';
    case 'cancelled':
      return 'bg-gray-400/10 text-gray-500 border-gray-400/20';
    case 'pending':
    case 'processing':
      return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
    case 'shipped':
      return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
    case 'delivered':
      return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
    case 'approved':
    case 'active':
    case 'winner':
      return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
    case 'rejected':
    case 'suspended':
    case 'eliminated':
      return 'bg-red-500/10 text-red-600 border-red-500/20';
    default:
      return 'bg-purple-500/10 text-purple-600 border-purple-500/20';
  }
}
