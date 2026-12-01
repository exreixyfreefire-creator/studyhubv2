import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  type Auth,
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import type { AdminContentBundle } from './types';

const firebaseConfig = {
  apiKey: (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '').trim(),
  authDomain: (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '').trim(),
  storageBucket: (process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '').trim(),
  messagingSenderId: (process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
  appId: (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '').replace(/\s+/g, ''),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.authDomain
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (typeof window !== 'undefined' && isFirebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

export interface GoogleAuthResult {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
}

/**
 * Forces the real Google Account Picker ("Choose an account / Continue") popup every time.
 * Falls back to redirect if browser blocks popups. Never bypasses Google authentication.
 */
export async function signInWithGoogleFirebase(): Promise<GoogleAuthResult> {
  if (!auth) {
    throw new Error(
      'Firebase Auth වින්‍යාස කර නැත. Vercel / .env.local හි NEXT_PUBLIC_FIREBASE_* Keys 6 නිවැරදිව ඇතුළත් කරන්න.'
    );
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  provider.addScope('email');
  provider.addScope('profile');

  try {
    const result = await signInWithPopup(auth, provider);
    return {
      uid: result.user.uid,
      name: result.user.displayName || 'A/L Student',
      email: result.user.email || '',
      photoURL: result.user.photoURL || undefined,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      throw new Error('Redirecting to Google Sign-In...');
    }
    throw err;
  }
}

export async function checkGoogleRedirectResult(): Promise<GoogleAuthResult | null> {
  if (!auth) return null;
  try {
    const result = await getRedirectResult(auth);
    if (result?.user) {
      return {
        uid: result.user.uid,
        name: result.user.displayName || 'A/L Student',
        email: result.user.email || '',
        photoURL: result.user.photoURL || undefined,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function fetchCloudContentBundle(): Promise<AdminContentBundle | null> {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'al_study_hub', 'content_bundle'));
    if (snap.exists()) {
      return snap.data() as AdminContentBundle;
    }
  } catch {
    // fallback to /api/sync
  }
  return null;
}

export async function saveCloudContentBundle(bundle: AdminContentBundle): Promise<boolean> {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'al_study_hub', 'content_bundle'), bundle, { merge: true });
    return true;
  } catch {
    return false;
  }
}
