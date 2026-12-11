export type SiteSettings = {
  id: number;
  site_name: string;
  hero_headline: string;
  hero_subtext: string;
  hero_primary_cta_label: string;
  hero_primary_cta_url: string;
  hero_secondary_cta_label: string;
  hero_secondary_cta_url: string;
  trust_enabled: boolean;
  games_enabled: boolean;
  tournaments_enabled: boolean;
  featured_enabled: boolean;
  partner_enabled: boolean;
  comparison_enabled: boolean;
  faq_enabled: boolean;
  footer_text: string;
  legal_notice: string;
};

export type TrustBadge = {
  id: number;
  icon: string;
  label: string;
  sort_order: number;
  is_active: boolean;
};

export type StatTile = {
  id: number;
  value: string;
  label: string;
  sort_order: number;
  is_active: boolean;
};

export type Game = {
  id: number;
  name: string;
  icon: string;
  image_url: string | null;
  description: string;
  sort_order: number;
  is_active: boolean;
};

export type TournamentCategory = {
  id: number;
  name: string;
  description: string;
  schedule_text: string;
  prize_pool: string;
  entry_fee: string;
  fair_play_badge: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
};

export type FeaturedTournament = {
  id: number;
  title: string;
  game_name: string;
  prize_pool: string;
  entry_fee: string;
  players_joined: number;
  players_capacity: number;
  starts_at: string;
  is_live: boolean;
};

export type PartnerProgram = {
  id: number;
  headline: string;
  description: string;
  cta_label: string;
  cta_url: string;
};

export type PartnerBenefit = {
  id: number;
  icon: string;
  title: string;
  description: string;
  sort_order: number;
  is_active: boolean;
};

export type ListItem = {
  id: number;
  label: string;
  sort_order: number;
  is_active: boolean;
};

export type FaqItem = {
  id: number;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
};

export type SocialLink = {
  id: number;
  platform: string;
  url: string;
  sort_order: number;
  is_active: boolean;
};

export type ContactInfo = {
  id: number;
  support_email: string;
  support_phone: string;
  address_line: string;
};
