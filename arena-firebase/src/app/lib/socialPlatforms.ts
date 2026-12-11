import { Youtube, Instagram, Facebook, Twitter, MessageCircle, Twitch, Music2, Linkedin, Share2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const SOCIAL_PLATFORMS = [
  'YouTube',
  'Instagram',
  'Facebook',
  'Twitter/X',
  'Discord',
  'Twitch',
  'TikTok',
  'LinkedIn',
] as const;

const ICON_MAP: Record<string, LucideIcon> = {
  YouTube: Youtube,
  Instagram: Instagram,
  Facebook: Facebook,
  'Twitter/X': Twitter,
  Discord: MessageCircle,
  Twitch: Twitch,
  TikTok: Music2,
  LinkedIn: Linkedin,
};

export function getSocialPlatformIcon(platform: string): LucideIcon {
  return ICON_MAP[platform] ?? Share2;
}

export function getSocialActionLabel(platform: string): string {
  return platform === 'YouTube' ? 'Subscribe' : 'Follow';
}
