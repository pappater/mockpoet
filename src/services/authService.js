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

export function initAuth(onAuthChange) {
  const auth = getFirebaseAuth();
  if (!auth) {
    onAuthChange({ user: null });
    return () => {};
  }

  return onAuthStateChanged(auth, (user) => {
    if (user) {
      onAuthChange({ user });
    } else if (!isSigningIn) {
      onAuthChange({ user: null });
    }
  });
}

export async function googleSignIn() {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Google Sign-In is not configured for this environment.');
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    return {
      user: result.user,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function googleSignOut() {
  const auth = getFirebaseAuth();
  if (auth) {
    await signOut(auth);
  }
}
