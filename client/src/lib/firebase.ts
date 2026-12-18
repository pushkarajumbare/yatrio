import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.apiKey !== 'YOUR_FIREBASE_API_KEY'
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (error) {
    console.warn('⚠️ Firebase initialization failed, falling back to local guest mode:', error);
  }
}

/**
 * True only when Firebase is configured AND Firebase Auth holds an active signed-in user
 * (matching `expectedUid` if supplied). Prevents Demo Explorer or local-only profiles from
 * sending unauthenticated requests to Firestore security rules.
 */
export function hasVerifiedFirebaseAuth(expectedUid?: string): boolean {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return false;
  if (expectedUid && auth.currentUser.uid !== expectedUid) return false;
  return true;
}

/**
 * Maps Firebase Auth / Firestore error codes to clear, non-technical user messages.
 */
export function getFirebaseErrorMessage(err: any, fallback = 'Authentication request failed.'): string {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');

  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || msg.includes('INVALID_LOGIN_CREDENTIALS')) {
    return 'Incorrect email or password. Please check your credentials or create an account.';
  }
  if (code === 'auth/invalid-email' || msg.includes('INVALID_EMAIL')) {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('EMAIL_EXISTS')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/weak-password' || msg.includes('WEAK_PASSWORD')) {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/too-many-requests' || msg.includes('TOO_MANY_ATTEMPTS')) {
    return 'Too many attempts. Please wait a few minutes and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while contacting Firebase. Check your connection and retry.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not enabled on this Firebase project.';
  }
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return 'Permission denied by Firestore security rules. Please verify you are signed in with the owning account.';
  }
  return err?.message || fallback;
}

export { app, auth, db };
