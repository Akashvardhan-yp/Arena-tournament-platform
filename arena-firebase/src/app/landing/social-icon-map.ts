import { Instagram, Twitter, Youtube, Facebook, MessageCircle, Globe, type LucideIcon } from 'lucide-react';

const socialIconMap: Record<string, LucideIcon> = {
  instagram: Instagram,
  twitter: Twitter,
  x: Twitter,
  youtube: Youtube,
  facebook: Facebook,
  discord: MessageCircle,
};

export function getSocialIcon(platform: string | null | undefined): LucideIcon {
  const key = (platform ?? '').toLowerCase();
  return socialIconMap[key] ?? Globe;
}
