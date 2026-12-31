import { apiRequest, hasArenaToken } from './phpApi';

export type Handler = (params: any) => Promise<any>;
export const HANDLERS: Record<string, Handler> = {};

type SiteData = Record<string, any>;
let cachedSite: SiteData | null = null;
let cachedAt = 0;
let cachedForAdmin = false;
let pendingSite: Promise<SiteData> | null = null;
let pendingForAdmin = false;

async function siteData(): Promise<SiteData> {
  const adminSession = hasArenaToken();
  if (cachedSite && cachedForAdmin === adminSession && Date.now() - cachedAt < 1500) return cachedSite;
  if (pendingSite && pendingForAdmin === adminSession) return pendingSite;
  pendingForAdmin = adminSession;
  pendingSite = (async () => {
    let data: SiteData;
    if (adminSession) {
      try { data = await apiRequest<SiteData>('admin/site'); }
      catch { data = await apiRequest<SiteData>('site'); }
    } else data = await apiRequest<SiteData>('site');
    cachedSite = data;
    cachedAt = Date.now();
    cachedForAdmin = adminSession;
    return data;
  })();
  try { return await pendingSite; }
  finally { pendingSite = null; }
}

function invalidate() { cachedSite = null; cachedAt = 0; pendingSite = null; }
const snake = (value: any): any => {
  if (Array.isArray(value)) return value.map(snake);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.replace(/[A-Z]/g, m => '_' + m.toLowerCase()), snake(item)]));
};
const list = async (key: string, mapper: (row: any) => any = row => row) => {
  const data = await siteData();
  return ((data[key] || []) as any[]).map(mapper);
};
const single = async (key: string, mapper: (row: any) => any = row => row) => {
  const data = await siteData();
  const value = data[key];
  if (Array.isArray(value)) return value.map(mapper);
  return value ? [mapper(value)] : [];
};

HANDLERS.loadSiteSettings = async () => single('site');
HANDLERS.loadTrustBadges = async () => list('trust_badges');
HANDLERS.loadStatTiles = async () => list('stat_tiles');
HANDLERS.loadGames = async () => list('games', row => ({ ...row, icon: row.icon || row.icon_url, image_url: row.image_url || row.banner_url }));
HANDLERS.loadTournamentCategories = async () => list('tournament_categories');
HANDLERS.loadFeaturedTournament = async () => single('featured_tournament', row => ({ ...row, title: row.title || '', game_name: row.game_name || '', prize_pool: row.prize_pool || '', entry_fee: row.entry_fee || '', players_joined: Number(row.players_joined || 0), players_capacity: Number(row.players_capacity || 0), starts_at: row.starts_at || '', is_live: Boolean(row.is_live) }));
HANDLERS.loadPartnerProgram = async () => single('partner_program', row => ({ ...row, headline: row.headline || row.title || '', description: row.description || '', cta_label: row.cta_label || 'Apply Now', cta_url: row.cta_url || '#partner' }));
HANDLERS.loadPartnerBenefits = async () => list('partner_benefits');
HANDLERS.loadRecommendedFeatures = async () => list('recommended_features', row => ({ ...row, label: row.label || row.title }));
HANDLERS.loadOtherPlatformsDrawbacks = async () => list('other_platforms_drawbacks', row => ({ ...row, label: row.label || row.title }));
HANDLERS.loadFaqItems = async () => list('faqs');
HANDLERS.loadSocialLinks = async () => list('social_links');
HANDLERS.loadContactInfo = async () => single('contact', row => ({ ...row, support_email: row.support_email || '', support_phone: row.support_phone || '', address_line: row.address_line || '' }));
HANDLERS.loadLatestAppVersion = async () => {
  const data = await siteData();
  if (Array.isArray(data.versions) && data.versions.length) return data.versions.filter((v: any) => v.platform === 'android' && v.is_active).slice(0, 1).map((v: any) => ({ ...v, version_label: v.version_name }));
  return data.latest_android ? [data.latest_android] : [];
};

const LIST_ACTIONS: Record<string, string> = {
  TrustBadge: 'trust-badges',
  StatTile: 'stat-tiles',
  Game: 'games',
  TournamentCategory: 'tournament-categories',
  FaqItem: 'faq-items',
  SocialLink: 'social-links',
  PartnerBenefit: 'partner-benefits',
  RecommendedFeature: 'recommended-features',
  OtherPlatformsDrawback: 'other-platforms-drawbacks',
};

for (const [singular, type] of Object.entries(LIST_ACTIONS)) {
  HANDLERS['insert' + singular] = async params => {
    const payload = snake(params || {});
    if (singular === 'RecommendedFeature' || singular === 'OtherPlatformsDrawback') {
      if (payload.label && !payload.title) payload.title = payload.label;
      delete payload.label;
    }
    const result = await apiRequest('admin/site/lists/' + type, { method: 'POST', body: JSON.stringify(payload) });
    invalidate();
    return result;
  };
  HANDLERS['update' + singular] = async params => {
    const payload = snake(params || {});
    const id = Number(payload.id);
    delete payload.id;
    if (singular === 'RecommendedFeature' || singular === 'OtherPlatformsDrawback') {
      if (payload.label && !payload.title) payload.title = payload.label;
      delete payload.label;
    }
    const result = await apiRequest('admin/site/lists/' + type + '/' + id, { method: 'PUT', body: JSON.stringify(payload) });
    invalidate();
    return result;
  };
  HANDLERS['delete' + singular] = async params => {
    const result = await apiRequest('admin/site/lists/' + type + '/' + Number(params?.id), { method: 'DELETE' });
    invalidate();
    return result;
  };
}

HANDLERS.saveSiteSettings = async params => {
  const result = await apiRequest('admin/site/settings', { method: 'PATCH', body: JSON.stringify(snake(params || {})) });
  invalidate();
  return result;
};
HANDLERS.saveFeaturedTournament = async params => {
  const result = await apiRequest('admin/site/featured-tournament', { method: 'PATCH', body: JSON.stringify(snake(params || {})) });
  invalidate();
  return result;
};
HANDLERS.savePartnerProgram = async params => {
  const result = await apiRequest('admin/site/partner-program', { method: 'PATCH', body: JSON.stringify(snake(params || {})) });
  invalidate();
  return result;
};
HANDLERS.saveContactInfo = async params => {
  const result = await apiRequest('admin/site/contact', { method: 'PATCH', body: JSON.stringify(snake(params || {})) });
  invalidate();
  return result;
};
