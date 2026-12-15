import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as firestore from 'firebase/firestore';
import {
  isDigestAdminUser,
  loadDigestSubscriberCount,
  loadUserSettingsFromFirestore,
  reconcileDigestSubscriberCountFromFirestore,
  resetDigestSubscriberCountCache,
  saveUserSettingsToFirestore,
  subscribeGuestEmailToFirestore,
  loadAllWordSearchProgressFromFirestore,
  saveWordSearchProgressToFirestore,
} from './firestoreService';
import * as firebaseMod from './firebase';

vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  increment: vi.fn((n) => ({ __op: 'increment', delta: n })),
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
    firestore.getDoc.mockReset();
    firestore.getDocs.mockReset();
    firestore.setDoc.mockReset();
    firestore.updateDoc.mockReset();
    localStorage.clear();
    resetDigestSubscriberCountCache();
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

  it('creates parent /users/{uid}, saves /users/{uid}/private/preferences, and initializes digestStats/summary', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => false })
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
    expect(firestore.setDoc).toHaveBeenCalledTimes(3);
    expect(firestore.setDoc.mock.calls[0][0].path).toBe(`users/${mockUser.uid}`);
    expect(firestore.setDoc.mock.calls[1][0].path).toBe(`users/${mockUser.uid}/private/preferences`);
    expect(firestore.setDoc.mock.calls[2][0].path).toBe('digestStats/summary');
    expect(firestore.setDoc.mock.calls[2][1]).toMatchObject({ subscriberCount: 1 });
  });

  it('decrements digestStats/summary when an opted-in user opts out', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ displayName: 'Test Reader' }) })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ emailDigestOptedIn: true }) })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ subscriberCount: 4 }) });

    const saved = await saveUserSettingsToFirestore(
      {
        notifications: {
          enabled: false,
          language: 'both',
          intervalMinutes: 120,
          contentTypes: ['quotes'],
        },
        emailDigest: {
          optedIn: false,
          email: 'pratheesheswaran@gmail.com',
          language: 'both',
        },
      },
      mockUser
    );

    expect(saved).toBe(true);
    expect(firestore.updateDoc).toHaveBeenCalledWith(
      { path: 'digestStats/summary' },
      expect.objectContaining({
        subscriberCount: { __op: 'increment', delta: -1 },
      })
    );
  });

  it('loads digestStats/summary subscriber count cleanly and returns null when absent', async () => {
    firestore.getDoc.mockResolvedValueOnce({ exists: () => false });
    expect(await loadDigestSubscriberCount()).toBeNull();

    firestore.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ subscriberCount: 27 }),
    });
    expect(await loadDigestSubscriberCount({ forceRefresh: true })).toBe(27);
  });

  it('reconciles deduplicated guest and signed-in subscribers from Firestore for verified admin', async () => {
    expect(isDigestAdminUser(mockUser)).toBe(true);
    expect(isDigestAdminUser({ uid: 'u2', email: 'other@example.com', emailVerified: true })).toBe(false);

    firestore.getDocs
      .mockResolvedValueOnce({
        forEach: (cb) => {
          cb({ id: 'g1', data: () => ({ email: 'Alice@Example.com', optedIn: true }) });
          cb({ id: 'g2', data: () => ({ email: 'bob@example.com', optedIn: true }) });
          cb({ id: 'g3', data: () => ({ email: 'paused@example.com', optedIn: false }) });
        },
      })
      .mockResolvedValueOnce({
        forEach: (cb) => {
          cb({ id: 'u1' });
          cb({ id: 'u2' });
          cb({ id: 'u3' });
        },
      });

    firestore.getDoc
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ emailDigestOptedIn: true, digestEmail: 'alice@example.com' }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ emailDigestOptedIn: true, digestEmail: 'carol@example.com' }),
      })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });

    const count = await reconcileDigestSubscriberCountFromFirestore(mockUser);

    expect(count).toBe(3);
    expect(firestore.setDoc).toHaveBeenCalledWith(
      { path: 'digestStats/summary' },
      expect.objectContaining({ subscriberCount: 3 })
    );

    const nonAdminResult = await reconcileDigestSubscriberCountFromFirestore({
      uid: 'u2',
      email: 'reader@example.com',
      emailVerified: true,
    });
    expect(nonAdminResult).toBeNull();
  });

  it('increments digestStats/summary once per guest email subscription', async () => {
    firestore.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ subscriberCount: 10 }),
    });

    const first = await subscribeGuestEmailToFirestore('Reader@Example.com');
    expect(first).toBe('reader@example.com');
    expect(firestore.setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: expect.stringMatching(/^digestSubscribers\/sub_/) }),
      expect.objectContaining({ email: 'reader@example.com', optedIn: true })
    );
    expect(firestore.updateDoc).toHaveBeenCalledTimes(1);
    expect(firestore.updateDoc).toHaveBeenCalledWith(
      { path: 'digestStats/summary' },
      expect.objectContaining({
        subscriberCount: { __op: 'increment', delta: 1 },
      })
    );

    // Re-submitting the same email on this browser does not double-count
    await subscribeGuestEmailToFirestore('reader@example.com');
    expect(firestore.updateDoc).toHaveBeenCalledTimes(1);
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

  it('migrates all 11 completed guest puzzles when a brand-new user signs in, caches locally, and avoids redundant reloads', async () => {
    const guestMap = {};
    for (let i = 1; i <= 11; i += 1) {
      const dateStr = `2026-12-${String(i).padStart(2, '0')}`;
      guestMap[dateStr] = {
        puzzleDate: dateStr,
        foundWords: ['WORD1', 'WORD2'],
        totalWords: 2,
        completed: true,
        elapsedSeconds: 40 + i,
      };
    }
    localStorage.setItem('mockpoet_word_search_guest_v1', JSON.stringify(guestMap));

    // Parent /users/{uid} does NOT exist yet on first sign-in, and each of 11 puzzle docs doesn't exist yet
    firestore.getDoc.mockResolvedValue({ exists: () => false });
    firestore.setDoc.mockResolvedValue(undefined);

    const loaded = await loadAllWordSearchProgressFromFirestore(mockUser);

    expect(Object.keys(loaded)).toHaveLength(11);
    expect(loaded['2026-12-11']).toMatchObject({ completed: true, totalWords: 2 });

    // Parent user doc + 11 wordSearch docs created in Firestore
    const wsSetCalls = firestore.setDoc.mock.calls.filter(([ref]) =>
      ref.path.startsWith(`users/${mockUser.uid}/wordSearch/`)
    );
    expect(wsSetCalls).toHaveLength(11);

    // Guest store cleaned after successful migration; user persistent cache populated
    expect(localStorage.getItem('mockpoet_word_search_guest_v1')).toBeNull();
    expect(localStorage.getItem(`mockpoet_word_search_user_${mockUser.uid}_v1`)).toBeTruthy();

    // Subsequent load hits memory cache without extra Firestore getDoc/getDocs reads
    const getDocCallsBefore = firestore.getDoc.mock.calls.length;
    const getDocsCallsBefore = firestore.getDocs.mock.calls.length;
    const cachedSecondLoad = await loadAllWordSearchProgressFromFirestore(mockUser);
    expect(Object.keys(cachedSecondLoad)).toHaveLength(11);
    expect(firestore.getDoc.mock.calls.length).toBe(getDocCallsBefore);
    expect(firestore.getDocs.mock.calls.length).toBe(getDocsCallsBefore);
  });

  it('writes synchronously to user cache and uses updateDoc fast-path for known puzzle docs', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => true, data: () => ({ displayName: 'Test Reader' }) })
      .mockResolvedValueOnce({ exists: () => false });

    await saveWordSearchProgressToFirestore(
      '2026-12-08',
      { foundWords: ['ALPHA'], totalWords: 2, completed: false, elapsedSeconds: 12 },
      mockUser
    );

    // Synchronous user cache was written immediately
    const cachedRaw = localStorage.getItem(`mockpoet_word_search_user_${mockUser.uid}_v1`);
    expect(cachedRaw).toContain('ALPHA');

    // Second save to same puzzle skips extra getDoc and updates directly
    const getDocCountAfterFirst = firestore.getDoc.mock.calls.length;
    await saveWordSearchProgressToFirestore(
      '2026-12-08',
      { foundWords: ['ALPHA', 'BETA'], totalWords: 2, completed: true, elapsedSeconds: 25 },
      mockUser
    );
    expect(firestore.getDoc.mock.calls.length).toBe(getDocCountAfterFirst);
    expect(firestore.updateDoc).toHaveBeenCalledWith(
      { path: `users/${mockUser.uid}/wordSearch/2026-12-08` },
      expect.objectContaining({
        foundWords: ['ALPHA', 'BETA'],
        completed: true,
        elapsedSeconds: 25,
      })
    );
  });
});
