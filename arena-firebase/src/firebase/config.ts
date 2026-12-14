// Firebase Spark build: app features use Auth, Firestore, Hosting and Storage only.
// No Cloud Functions endpoint is initialised or called from this client.
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getFunctions, httpsCallable } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FB_API_KEY,
  authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FB_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FB_SENDER_ID,
  appId: import.meta.env.VITE_FB_APP_ID,
};
export const app = initializeApp(firebaseConfig);
// Persist native WebView sessions in IndexedDB, with localStorage fallback.
export const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
export const db = getFirestore(app);
export const storage = getStorage(app);
export class SparkPlanFeatureUnavailableError extends Error {
  readonly code = 'spark/unsupported';
  constructor(feature: string) {
    super(`${feature} is unavailable in the Firebase Spark edition because it needs a trusted server function. No wallet balance was changed.`);
    this.name = 'SparkPlanFeatureUnavailableError';
  }
}

// Trusted callable backend. Deploy Functions on Firebase Blaze before enabling money actions.
const functions = getFunctions(app, 'us-central1');
export const call = async <T = any>(name: string, data?: any): Promise<T> => {
  const callable = httpsCallable(functions, name);
  const response = await callable(data ?? {});
  return response.data as T;
};
