import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, deleteDoc, doc, getDocs, orderBy, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './config';

// Compatibility layer for the original UI Bakery website actions.
// Data is stored in Firestore collections named after the original SQL tables.
const TABLE: Record<string,string> = {
  loadSiteSettings:'site_settings',saveSiteSettings:'site_settings',
  loadTrustBadges:'trust_badges',insertTrustBadge:'trust_badges',updateTrustBadge:'trust_badges',deleteTrustBadge:'trust_badges',
  loadStatTiles:'stat_tiles',insertStatTile:'stat_tiles',updateStatTile:'stat_tiles',deleteStatTile:'stat_tiles',
  loadGames:'games',insertGame:'games',updateGame:'games',deleteGame:'games',
  loadTournamentCategories:'tournament_categories',insertTournamentCategory:'tournament_categories',updateTournamentCategory:'tournament_categories',deleteTournamentCategory:'tournament_categories',
  loadFeaturedTournament:'featured_tournament',saveFeaturedTournament:'featured_tournament',
  loadPartnerProgram:'partner_program',savePartnerProgram:'partner_program',
  loadPartnerBenefits:'partner_benefits',insertPartnerBenefit:'partner_benefits',updatePartnerBenefit:'partner_benefits',deletePartnerBenefit:'partner_benefits',
  loadRecommendedFeatures:'recommended_features',insertRecommendedFeature:'recommended_features',updateRecommendedFeature:'recommended_features',deleteRecommendedFeature:'recommended_features',
  loadOtherPlatformsDrawbacks:'other_platforms_drawbacks',insertOtherPlatformsDrawback:'other_platforms_drawbacks',updateOtherPlatformsDrawback:'other_platforms_drawbacks',deleteOtherPlatformsDrawback:'other_platforms_drawbacks',
  loadFaqItems:'faq_items',insertFaqItem:'faq_items',updateFaqItem:'faq_items',deleteFaqItem:'faq_items',
  loadSocialLinks:'social_links',insertSocialLink:'social_links',updateSocialLink:'social_links',deleteSocialLink:'social_links',
  loadContactInfo:'contact_info',saveContactInfo:'contact_info'
};
const camelToSnake=(s:string)=>s.replace(/[A-Z]/g,m=>'_'+m.toLowerCase());
const normalize=(p:any)=>Object.fromEntries(Object.entries(p||{}).map(([k,v])=>[camelToSnake(k),v]));
const adminOnly=(name:string)=>!name.startsWith('load');
const WEBSITE_ADMIN_EMAIL='akashvardhan2006@gmail.com';
async function execute(name:string, params:any={}) {
  const table=TABLE[name]; if(!table) throw new Error(`Website action ${name} has no Firebase mapping.`);
  if(adminOnly(name)) {
    const user=auth.currentUser; if(!user) throw new Error('Sign in with an authorized administrator account.');
    const token=await user.getIdTokenResult(true); const roles=(token.claims.roles as string[]|undefined)||[];
    const approvedEmail=user.email?.toLowerCase()===WEBSITE_ADMIN_EMAIL;
    if(!approvedEmail && !roles.some(r=>['admin','moderator'].includes(r.toLowerCase()))) throw new Error('Administrator permission is required.');
  }
  const ref=collection(db,table);
  if(name.startsWith('load')) {
    const snap=await getDocs(ref); let rows=snap.docs.map(d=>({id:Number(d.id)||d.id,...d.data()}));
    if(params.onlyActive===true) rows=rows.filter((r:any)=>r.is_active===true);
    rows.sort((a:any,b:any)=>(a.sort_order??0)-(b.sort_order??0));
    if(['loadSiteSettings','loadFeaturedTournament','loadPartnerProgram','loadContactInfo'].includes(name)) return rows.slice(0,1);
    return rows;
  }
  const p=normalize(params); const id=String(params.id??'');
  if(name.startsWith('delete')) { if(!id) throw new Error('Missing document id'); await deleteDoc(doc(db,table,id)); return {success:true}; }
  if(name.startsWith('update')||name.startsWith('save')) {
    if(!id) throw new Error('Missing document id'); const {id:_id,...data}=p; await updateDoc(doc(db,table,id),{...data,updated_at:new Date().toISOString()}); return {success:true};
  }
  const data={...p,created_at:new Date().toISOString()}; const created=await addDoc(ref,data); return {id:created.id,...data};
}
export function action(name:string){return {name};}
export function useLoadAction<T=any>(fn:()=>{name:string}, initial:T, params?:any, opts?:{enabled?:boolean}) {
 const [data,setData]=useState<T>(initial); const [loading,setLoading]=useState(opts?.enabled!==false); const [error,setError]=useState<Error|null>(null);
 const refresh=useCallback(async()=>{if(opts?.enabled===false)return;setLoading(true);try{setData((await execute(fn().name,params)??initial) as T);setError(null);}catch(e:any){setError(e);console.error(e);}finally{setLoading(false);}},[fn,JSON.stringify(params),opts?.enabled]);
 useEffect(()=>{refresh();},[refresh]); return [data,loading,error,refresh] as [T,boolean,Error|null,()=>Promise<void>];
}
export function useMutateAction<A=any,R=any>(fn:()=>{name:string}) {
 const [loading,setLoading]=useState(false); const [error,setError]=useState<Error|null>(null);
 const mutate=useCallback(async(params?:A)=>{setLoading(true);try{const r=await execute(fn().name,params);setError(null);return r as R;}catch(e:any){setError(e);throw e;}finally{setLoading(false);}},[fn]);
 return [mutate,loading,error] as [(p?:A)=>Promise<R>,boolean,Error|null];
}
export function useUser(){const [user,setUser]=useState<any>(auth.currentUser);useEffect(()=>onAuthStateChanged(auth,setUser),[]);return user;}
