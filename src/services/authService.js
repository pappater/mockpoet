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

export function initAuth(onAuthChange) {
  const firebaseAuth = getFirebaseAuth();
  if (!firebaseAuth) {
    onAuthChange({ user: null });
    return () => {};
  }

  return onAuthStateChanged(firebaseAuth, (user) => {
    if (user) {
      onAuthChange({ user });
    } else if (!isSigningIn) {
      onAuthChange({ user: null });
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
  const firebaseAuth = getFirebaseAuth();
  if (firebaseAuth) {
    await signOut(firebaseAuth);
  }
}
