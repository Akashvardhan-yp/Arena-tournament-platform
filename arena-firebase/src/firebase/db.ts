import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, deleteDoc, type QueryConstraint } from 'firebase/firestore';
import { db } from './config';

// Original tables used numeric ids; we keep numeric ids (stored as the doc id string) so the UI is unchanged.
export const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
export const rows = async <T = any>(col: string, ...c: QueryConstraint[]): Promise<T[]> =>
  (await getDocs(query(collection(db, col), ...c))).docs.map(d => d.data() as T);
export const one = async <T = any>(col: string, id: number | string): Promise<T | null> => {
  const s = await getDoc(doc(db, col, String(id))); return s.exists() ? (s.data() as T) : null;
};
export const put = async (col: string, data: any) => {
  const id = data.id ?? newId(); const now = new Date().toISOString();
  await setDoc(doc(db, col, String(id)), { created_at: now, ...data, id, updated_at: now }, { merge: true }); return id;
};
export const patch = (col: string, id: number | string, data: any) =>
  updateDoc(doc(db, col, String(id)), { ...data, updated_at: new Date().toISOString() });
export const remove = (col: string, id: number | string) => deleteDoc(doc(db, col, String(id)));
export { db, doc, getDoc, setDoc };
