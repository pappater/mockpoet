import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth } from './firebase';

function getFirebaseAuth() {
  return auth || null;
}

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/userinfo.email');
provider.addScope('https://www.googleapis.com/auth/userinfo.profile');

let isSigningIn = false;

function formatAuthError(error) {
  const code = error?.code || '';
  const msg = String(error?.message || '');

  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return new Error(
      'Sign-in is not yet authorized for this web address. Add this domain under Firebase Authentication Authorized Domains. Your puzzle progress continues saving on this device.'
    );
  }
  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return new Error('Sign-in pop-up was blocked by your browser. Please allow pop-ups and try again.');
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('popup-closed-by-user')
  ) {
    return new Error('Sign-in window was closed before completing.');
  }
  return error instanceof Error ? error : new Error('Google Sign-In could not be completed.');
}

const AUTH_HINT_KEY = 'mockpoet_auth_hint_v1';
const VALID_UID_RE = /^[a-zA-Z0-9_-]+$/;

function readCachedAuthHint() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.uid !== 'string' || !VALID_UID_RE.test(parsed.uid)) {
      return null;
    }
    return {
      uid: parsed.uid,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      emailVerified: Boolean(parsed.emailVerified),
      isCachedHint: true,
    };
  } catch {
    return null;
  }
}

function writeCachedAuthHint(user) {
  if (typeof localStorage === 'undefined') return;
  try {
    if (!user?.uid || !VALID_UID_RE.test(user.uid)) {
      localStorage.removeItem(AUTH_HINT_KEY);
      return;
    }
    localStorage.setItem(
      AUTH_HINT_KEY,
      JSON.stringify({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        photoURL: user.photoURL || '',
        emailVerified: Boolean(user.emailVerified),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedAuthUserHint() {
  return readCachedAuthHint();
}

export function clearCachedAuthUserHint() {
  writeCachedAuthHint(null);
}

export function initAuth(onAuthChange) {
  const firebaseAuth = getFirebaseAuth();
  if (!firebaseAuth) {
    onAuthChange({ user: null, authReady: true });
    return () => {};
  }

  return onAuthStateChanged(firebaseAuth, (user) => {
    if (user) {
      writeCachedAuthHint(user);
      onAuthChange({ user, authReady: true });
    } else if (!isSigningIn) {
      writeCachedAuthHint(null);
      onAuthChange({ user: null, authReady: true });
    }
  });
}

export async function googleSignIn() {
  const firebaseAuth = getFirebaseAuth();
  if (!firebaseAuth) {
    throw new Error('Google Sign-In is not configured for this environment.');
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(firebaseAuth, provider);
    if (result?.user) {
      writeCachedAuthHint(result.user);
    }
    return {
      user: result.user,
    };
  } catch (error) {
    throw formatAuthError(error);
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignOut() {
  writeCachedAuthHint(null);
  const firebaseAuth = getFirebaseAuth();
  if (firebaseAuth) {
    await signOut(firebaseAuth);
  }
}
