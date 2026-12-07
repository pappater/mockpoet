import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as firestore from 'firebase/firestore';
import {
  loadUserSettingsFromFirestore,
  saveUserSettingsToFirestore,
  loadAllWordSearchProgressFromFirestore,
  saveWordSearchProgressToFirestore,
} from './firestoreService';
import * as firebaseMod from './firebase';

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn((n) => ({ limit: n })),
  query: vi.fn((...args) => ({ args })),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn((...args) => ({ where: args })),
  serverTimestamp: vi.fn(() => ({ __type: 'serverTimestamp' })),
  getFirestore: vi.fn(),
  getDocFromServer: vi.fn(),
}));

describe('firestoreService', () => {
  const mockUser = {
    uid: 'nER6VHq72UTXyzDlYZh1Q0cZ2to1',
    email: 'pratheesheswaran@gmail.com',
    displayName: 'Test Reader',
    emailVerified: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    firebaseMod.auth.currentUser = mockUser;
  });

  it('returns null without reading private/preferences when parent /users/{uid} does not exist yet', async () => {
    firestore.getDoc.mockResolvedValueOnce({ exists: () => false });

    const result = await loadUserSettingsFromFirestore(mockUser);

    expect(result).toBeNull();
    expect(firestore.getDoc).toHaveBeenCalledTimes(1);
    expect(firestore.doc).toHaveBeenCalledWith(firebaseMod.db, 'users', mockUser.uid);
  });

  it('reads private/preferences after confirming parent /users/{uid} exists', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => true })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({
          notificationsEnabled: true,
          notificationLanguage: 'tamil',
          notificationIntervalMinutes: 120,
          notificationContentTypes: ['quotes', 'poems'],
          emailDigestOptedIn: true,
          digestEmail: 'pratheesheswaran@gmail.com',
          digestLanguage: 'both',
        }),
      });

    const result = await loadUserSettingsFromFirestore(mockUser);

    expect(firestore.getDoc).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      notifications: {
        enabled: true,
        language: 'tamil',
        intervalMinutes: 120,
        contentTypes: ['quotes', 'poems'],
      },
      emailDigest: {
        optedIn: true,
        email: 'pratheesheswaran@gmail.com',
        frequency: 'daily',
        language: 'both',
        includeShortStoryGist: true,
        includeQuote: true,
      },
    });
  });

  it('creates parent /users/{uid} before saving /users/{uid}/private/preferences', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });

    const saved = await saveUserSettingsToFirestore(
      {
        notifications: {
          enabled: false,
          language: 'both',
          intervalMinutes: 120,
          contentTypes: ['quotes'],
        },
        emailDigest: {
          optedIn: true,
          email: 'pratheesheswaran@gmail.com',
          language: 'both',
        },
      },
      mockUser
    );

    expect(saved).toBe(true);
    expect(firestore.setDoc).toHaveBeenCalledTimes(2);
    expect(firestore.setDoc.mock.calls[0][0].path).toBe(`users/${mockUser.uid}`);
    expect(firestore.setDoc.mock.calls[1][0].path).toBe(`users/${mockUser.uid}/private/preferences`);
  });

  it('saves and loads Word Search daily progress with bounded owner query', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ displayName: 'Test Reader' }) })
      .mockResolvedValueOnce({ exists: () => false });

    const saved = await saveWordSearchProgressToFirestore(
      '2026-12-07',
      { foundWords: ['KURAL', 'POETRY'], totalWords: 8, completed: false, elapsedSeconds: 30 },
      mockUser
    );
    expect(saved).toBe(true);
    expect(firestore.setDoc).toHaveBeenCalledWith(
      { path: `users/${mockUser.uid}/wordSearch/2026-12-07` },
      expect.objectContaining({
        ownerId: mockUser.uid,
        puzzleDate: '2026-12-07',
        foundWords: ['KURAL', 'POETRY'],
        totalWords: 8,
        completed: false,
        elapsedSeconds: 30,
      })
    );

    firestore.getDoc.mockResolvedValueOnce({ exists: () => true });
    firestore.getDocs.mockResolvedValueOnce({
      forEach: (cb) =>
        cb({
          id: '2026-12-07',
          data: () => ({
            puzzleDate: '2026-12-07',
            foundWords: ['KURAL', 'POETRY'],
            totalWords: 8,
            completed: false,
            elapsedSeconds: 30,
          }),
        }),
    });

    const loaded = await loadAllWordSearchProgressFromFirestore(mockUser);
    expect(firestore.where).toHaveBeenCalledWith('ownerId', '==', mockUser.uid);
    expect(firestore.limit).toHaveBeenCalledWith(500);
    expect(loaded['2026-12-07']).toMatchObject({
      puzzleDate: '2026-12-07',
      foundWords: ['KURAL', 'POETRY'],
      totalWords: 8,
      completed: false,
    });
  });
});
