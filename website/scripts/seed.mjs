// Loads the original starter content (from the SQL migration) into Firestore as web_<table>/<id>.
// Usage: GOOGLE_APPLICATION_CREDENTIALS=serviceAccount.json node scripts/seed.mjs [--force]
import fs from 'fs';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const seed = JSON.parse(fs.readFileSync(new URL('./seed-data.json', import.meta.url)));
const force = process.argv.includes('--force');
const now = new Date().toISOString();
for (const [table, rows] of Object.entries(seed)) {
  const col = db.collection(`web_${table}`);
  if (!force && !(await col.limit(1).get()).empty) { console.log(`skip ${table} (already has data)`); continue; }
  const batch = db.batch();
  rows.forEach(r => batch.set(col.doc(String(r.id)), { ...r, created_at: now, updated_at: now }));
  await batch.commit();
  console.log(`seeded ${table}: ${rows.length}`);
}
