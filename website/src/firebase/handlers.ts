import { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, orderBy, query, limit } from 'firebase/firestore';
import { db } from './config';

// All 44 original actions are plain CRUD on 13 tables, so they are table-driven.
// Collections are prefixed "web_" so they never clash with the app's own `games` / `faq` data
// when both share one Firebase project.
const col = (t: string) => collection(db, `web_${t}`);
const snake = (o: Record<string, any>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/[A-Z]/g, m => '_' + m.toLowerCase()), v === undefined ? null : v]));
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
const now = () => new Date().toISOString();

// [plural load name, singular name, table]
const LISTS: [string, string, string][] = [
  ['TrustBadges', 'TrustBadge', 'trust_badges'], ['StatTiles', 'StatTile', 'stat_tiles'], ['Games', 'Game', 'games'],
  ['TournamentCategories', 'TournamentCategory', 'tournament_categories'], ['FaqItems', 'FaqItem', 'faq_items'],
  ['SocialLinks', 'SocialLink', 'social_links'], ['PartnerBenefits', 'PartnerBenefit', 'partner_benefits'],
  ['RecommendedFeatures', 'RecommendedFeature', 'recommended_features'], ['OtherPlatformsDrawbacks', 'OtherPlatformsDrawback', 'other_platforms_drawbacks'],
];
// [load name, save name, table]
const SINGLES: [string, string, string][] = [
  ['SiteSettings', 'SiteSettings', 'site_settings'], ['FeaturedTournament', 'FeaturedTournament', 'featured_tournament'],
  ['PartnerProgram', 'PartnerProgram', 'partner_program'], ['ContactInfo', 'ContactInfo', 'contact_info'],
];

export type Handler = (p: any) => Promise<any>;
export const HANDLERS: Record<string, Handler> = {};

for (const [plural, singular, t] of LISTS) {
  HANDLERS[`load${plural}`] = async p => {
    const rows = (await getDocs(query(col(t)))).docs.map(d => d.data());
    return rows.filter(r => !p?.onlyActive || r.is_active).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  };
  HANDLERS[`insert${singular}`] = async p => { const id = newId(); await setDoc(doc(col(t), String(id)), { ...snake(p), id, created_at: now() }); };
  HANDLERS[`update${singular}`] = async p => { const { id, ...rest } = snake(p); await updateDoc(doc(col(t), String(id)), rest); };
  HANDLERS[`delete${singular}`] = async p => { await deleteDoc(doc(col(t), String(p.id))); };
}
for (const [load, save, t] of SINGLES) {
  HANDLERS[`load${load}`] = async () => (await getDocs(query(col(t), orderBy('id'), limit(1)))).docs.map(d => d.data());
  HANDLERS[`save${save}`] = async p => { const { id, ...rest } = snake(p); await setDoc(doc(col(t), String(id)), { ...rest, id: Number(id), updated_at: now() }, { merge: true }); };
}

// Used by the Download button: newest app release published from the app's admin panel (shared project).
HANDLERS.loadLatestAppVersion = async () =>
  (await getDocs(query(collection(db, 'app_versions'), orderBy('created_at', 'desc'), limit(1)))).docs.map(d => d.data());
