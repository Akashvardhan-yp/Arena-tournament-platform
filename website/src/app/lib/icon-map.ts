import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Zap,
  Users,
  Headset,
  Trophy,
  Coins,
  Wallet,
  Clock,
  Gamepad2,
  Flame,
  Crosshair,
  Target,
  Swords,
  Gift,
  Sparkles,
  Star,
  Calendar,
  type LucideIcon,
} from 'lucide-react';

export const iconMap: Record<string, LucideIcon> = {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Zap,
  Users,
  Headset,
  Trophy,
  Coins,
  Wallet,
  Clock,
  Gamepad2,
  Flame,
  Crosshair,
  Target,
  Swords,
  Gift,
  Sparkles,
  Star,
  Calendar,
};

export function getIcon(name: string | null | undefined): LucideIcon {
  if (name && iconMap[name]) {
    return iconMap[name];
  }
  return Sparkles;
}
