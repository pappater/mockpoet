import { describe, it, expect, vi, beforeEach } from 'vitest';
import { signInWithPopup } from 'firebase/auth';
import { googleSignIn } from './authService';

vi.mock('firebase/auth', () => {
  class MockGoogleAuthProvider {
    addScope() {}
  }
  return {
    GoogleAuthProvider: MockGoogleAuthProvider,
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChanged: vi.fn(),
  };
});

vi.mock('./firebase', () => ({
  auth: { currentUser: null },
}));

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps auth/unauthorized-domain into a friendly domain-authorization message', async () => {
    const err = Object.assign(new Error('Firebase: Error (auth/unauthorized-domain).'), {
      code: 'auth/unauthorized-domain',
    });
    signInWithPopup.mockRejectedValue(err);

    await expect(googleSignIn()).rejects.toThrow(
      /not yet authorized for this web address/i
    );
  });

  it('maps popup-blocked into an actionable pop-up message', async () => {
    const err = Object.assign(new Error('Firebase: Error (auth/popup-blocked).'), {
      code: 'auth/popup-blocked',
    });
    signInWithPopup.mockRejectedValue(err);

    await expect(googleSignIn()).rejects.toThrow(/allow pop-ups/i);
  });
});
