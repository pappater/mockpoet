import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, auth, OperationType, handleFirestoreError } from './firebase';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const ALLOWED_LANGUAGES = new Set(['english', 'tamil', 'both']);
const ALLOWED_CONTENT_TYPES = ['quotes', 'poems', 'short_stories', 'essays'];
const DIGEST_STATS_COLLECTION = 'digestStats';
const DIGEST_STATS_DOC_ID = 'summary';
const GUEST_COUNTED_EMAILS_KEY = 'mockpoet_digest_counted_emails_v1';
const DIGEST_ADMIN_EMAIL = 'pratheesheswaran@gmail.com';
export const SUBSCRIBER_COUNT_EVENT = 'mockpoetSubscriberCountChanged';

let cachedSubscriberCount = null;
let inFlightSubscriberCount = null;
let inFlightAdminReconcile = null;
let hasReconciledThisSession = false;

function sanitizeLanguage(value) {
  return ALLOWED_LANGUAGES.has(value) ? value : 'both';
}

function sanitizeIntervalMinutes(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 120;
  return Math.min(10080, Math.max(15, Math.round(num)));
}

function sanitizeContentTypes(list) {
  if (!Array.isArray(list)) return ['quotes', 'poems', 'short_stories', 'essays'];
  const filtered = [];
  for (const item of list) {
    if (typeof item === 'string' && ALLOWED_CONTENT_TYPES.includes(item) && !filtered.includes(item)) {
      filtered.push(item);
    }
    if (filtered.length >= 4) break;
  }
  return filtered.length > 0 ? filtered : ['quotes'];
}

function sanitizeEmail(value) {
  return String(value || '').trim().slice(0, 254);
}

export function isDigestAdminUser(user = auth.currentUser) {
  const email = sanitizeEmail(user?.email || auth.currentUser?.email).toLowerCase();
  const verified = Boolean(user?.emailVerified ?? auth.currentUser?.emailVerified);
  return Boolean(verified && email === DIGEST_ADMIN_EMAIL);
}

export function resetDigestSubscriberCountCache() {
  cachedSubscriberCount = null;
  inFlightSubscriberCount = null;
  inFlightAdminReconcile = null;
  hasReconciledThisSession = false;
}

function emitSubscriberCountChanged(count) {
  if (typeof count === 'number' && Number.isFinite(count)) {
    const clean = Math.max(0, Math.round(count));
    cachedSubscriberCount = clean;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SUBSCRIBER_COUNT_EVENT, { detail: { count: clean } }));
    }
    return clean;
  }
  return null;
}

function readCountedGuestEmails() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(GUEST_COUNTED_EMAILS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function rememberCountedGuestEmail(normalizedEmail) {
  if (typeof localStorage === 'undefined') return;
  try {
    const list = readCountedGuestEmails();
    if (!list.includes(normalizedEmail)) {
      localStorage.setItem(GUEST_COUNTED_EMAILS_KEY, JSON.stringify([...list, normalizedEmail].slice(-20)));
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function loadDigestSubscriberCount({ forceRefresh = false } = {}) {
  if (!forceRefresh && typeof cachedSubscriberCount === 'number') {
    return cachedSubscriberCount;
  }
  if (!forceRefresh && inFlightSubscriberCount) {
    return inFlightSubscriberCount;
  }

  const run = async () => {
    const statsPath = `${DIGEST_STATS_COLLECTION}/${DIGEST_STATS_DOC_ID}`;
    try {
      const snap = await getDoc(doc(db, DIGEST_STATS_COLLECTION, DIGEST_STATS_DOC_ID));
      if (!snap || typeof snap.exists !== 'function') {
        return typeof cachedSubscriberCount === 'number' ? cachedSubscriberCount : null;
      }
      if (!snap.exists()) {
        return null;
      }
      const raw = Number(snap.data()?.subscriberCount);
      const count = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
      cachedSubscriberCount = count;
      return count;
    } catch (error) {
      if (error?.code === 'permission-denied') {
        handleFirestoreError(error, OperationType.GET, statsPath);
      }
      return typeof cachedSubscriberCount === 'number' ? cachedSubscriberCount : null;
    } finally {
      inFlightSubscriberCount = null;
    }
  };

  inFlightSubscriberCount = run();
  return inFlightSubscriberCount;
}

export async function reconcileDigestSubscriberCountFromFirestore(
  user = auth.currentUser,
  { force = false } = {}
) {
  if (!isDigestAdminUser(user) || !auth.currentUser) {
    return null;
  }
  if (!force && hasReconciledThisSession && typeof cachedSubscriberCount === 'number') {
    return cachedSubscriberCount;
  }
  if (!force && inFlightAdminReconcile) {
    return inFlightAdminReconcile;
  }

  const run = async () => {
    const uniqueSubscribers = new Set();

    try {
      const guestSnap = await getDocs(query(collection(db, 'digestSubscribers'), limit(1000)));
      if (guestSnap && typeof guestSnap.forEach === 'function') {
        guestSnap.forEach((docSnap) => {
          const data = docSnap.data?.() || {};
          if (data.optedIn === false) return;
          const email = sanitizeEmail(data.email).toLowerCase();
          if (email) {
            uniqueSubscribers.add(email);
          } else if (docSnap.id) {
            uniqueSubscribers.add(docSnap.id);
          }
        });
      }

      const usersSnap = await getDocs(query(collection(db, 'users'), limit(500)));
      const userIds = [];
      if (usersSnap && typeof usersSnap.forEach === 'function') {
        usersSnap.forEach((userDoc) => {
          if (userDoc?.id) userIds.push(userDoc.id);
        });
      }

      await Promise.all(
        userIds.map(async (uid) => {
          try {
            const prefSnap = await getDoc(doc(db, 'users', uid, 'private', 'preferences'));
            if (!prefSnap || typeof prefSnap.exists !== 'function' || !prefSnap.exists()) {
              return;
            }
            const data = prefSnap.data() || {};
            if (data.emailDigestOptedIn === true) {
              const email = sanitizeEmail(data.digestEmail || data.email).toLowerCase();
              uniqueSubscribers.add(email || uid);
            }
          } catch {
            // Skip individual unreadable account preferences cleanly
          }
        })
      );

      const exactCount = uniqueSubscribers.size;
      const statsPath = `${DIGEST_STATS_COLLECTION}/${DIGEST_STATS_DOC_ID}`;
      const statsRef = doc(db, DIGEST_STATS_COLLECTION, DIGEST_STATS_DOC_ID);
      const statsSnap = await getDoc(statsRef);

      if (!statsSnap || typeof statsSnap.exists !== 'function' || !statsSnap.exists()) {
        try {
          await setDoc(statsRef, {
            subscriberCount: exactCount,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          if (err?.code === 'permission-denied') {
            handleFirestoreError(err, OperationType.CREATE, statsPath);
          }
        }
      } else {
        const storedRaw = Number(statsSnap.data()?.subscriberCount);
        const storedCount = Number.isFinite(storedRaw) ? Math.max(0, Math.round(storedRaw)) : -1;
        if (storedCount !== exactCount) {
          try {
            await updateDoc(statsRef, {
              subscriberCount: exactCount,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            if (err?.code === 'permission-denied') {
              handleFirestoreError(err, OperationType.UPDATE, statsPath);
            }
          }
        }
      }

      hasReconciledThisSession = true;
      return emitSubscriberCountChanged(exactCount);
    } catch (error) {
      if (error?.code === 'permission-denied') {
        handleFirestoreError(error, OperationType.LIST, 'digestSubscribers');
      }
      return typeof cachedSubscriberCount === 'number' ? cachedSubscriberCount : null;
    } finally {
      inFlightAdminReconcile = null;
    }
  };

  inFlightAdminReconcile = run();
  return inFlightAdminReconcile;
}

export async function adjustDigestSubscriberCount(delta) {
  if (delta !== 1 && delta !== -1) return cachedSubscriberCount;

  const statsPath = `${DIGEST_STATS_COLLECTION}/${DIGEST_STATS_DOC_ID}`;
  const statsRef = doc(db, DIGEST_STATS_COLLECTION, DIGEST_STATS_DOC_ID);

  try {
    const snap = await getDoc(statsRef);
    if (!snap || typeof snap.exists !== 'function') {
      if (typeof cachedSubscriberCount === 'number') {
        return emitSubscriberCountChanged(Math.max(0, cachedSubscriberCount + delta));
      }
      return null;
    }

    if (!snap.exists()) {
      const initialCount = delta > 0 ? 1 : 0;
      await setDoc(statsRef, {
        subscriberCount: initialCount,
        updatedAt: serverTimestamp(),
      });
      return emitSubscriberCountChanged(initialCount);
    }

    const currentRaw = Number(snap.data()?.subscriberCount);
    const current = Number.isFinite(currentRaw) ? Math.max(0, Math.round(currentRaw)) : 0;
    if (delta < 0 && current <= 0) {
      return emitSubscriberCountChanged(0);
    }

    await updateDoc(statsRef, {
      subscriberCount: increment(delta),
      updatedAt: serverTimestamp(),
    });
    return emitSubscriberCountChanged(Math.max(0, current + delta));
  } catch (error) {
    if (error?.code === 'permission-denied') {
      handleFirestoreError(error, OperationType.WRITE, statsPath);
    }
    return cachedSubscriberCount;
  }
}

async function ensureUserAccountDoc(uid, user) {
  const currentUser = auth.currentUser;
  const accountPath = `users/${uid}`;
  const accountRef = doc(db, 'users', uid);
  const displayName = String(user?.displayName || currentUser?.displayName || '').trim().slice(0, 120);

  let accountSnap;
  try {
    accountSnap = await getDoc(accountRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  if (!accountSnap.exists()) {
    try {
      await setDoc(accountRef, {
        ownerId: uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, accountPath);
    }
  } else if (displayName && accountSnap.data()?.displayName !== displayName) {
    try {
      await updateDoc(accountRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, accountPath);
    }
  }
}

export async function loadUserSettingsFromFirestore(user) {
  const uid = user?.uid || auth.currentUser?.uid;
  if (!uid || !VALID_ID_REGEX.test(uid) || !auth.currentUser) return null;

  const accountPath = `users/${uid}`;
  let accountSnap;
  try {
    accountSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  if (!accountSnap?.exists()) {
    return null;
  }

  const prefPath = `users/${uid}/private/preferences`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'preferences'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      notifications: {
        enabled: Boolean(data.notificationsEnabled),
        language: sanitizeLanguage(data.notificationLanguage),
        intervalMinutes: sanitizeIntervalMinutes(data.notificationIntervalMinutes),
        contentTypes: sanitizeContentTypes(data.notificationContentTypes),
      },
      emailDigest: {
        optedIn: Boolean(data.emailDigestOptedIn),
        email: sanitizeEmail(data.digestEmail || data.email || user?.email),
        frequency: 'daily',
        language: sanitizeLanguage(data.digestLanguage),
        includeShortStoryGist: true,
        includeQuote: true,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, prefPath);
  }
}

let writeQueue = Promise.resolve();

export function saveUserSettingsToFirestore(settings, user) {
  const run = async () => {
    const currentUser = auth.currentUser;
    const uid = user?.uid || currentUser?.uid;
    if (!uid || !VALID_ID_REGEX.test(uid)) return false;

    const emailVerified = user?.emailVerified ?? currentUser?.emailVerified;
    if (!emailVerified) return false;

    await ensureUserAccountDoc(uid, user);

    const prefPath = `users/${uid}/private/preferences`;
    const prefRef = doc(db, 'users', uid, 'private', 'preferences');

    const safePrefs = {
      email: sanitizeEmail(user?.email || currentUser?.email),
      notificationsEnabled: Boolean(settings?.notifications?.enabled),
      notificationLanguage: sanitizeLanguage(settings?.notifications?.language),
      notificationIntervalMinutes: sanitizeIntervalMinutes(settings?.notifications?.intervalMinutes),
      notificationContentTypes: sanitizeContentTypes(settings?.notifications?.contentTypes),
      emailDigestOptedIn: Boolean(settings?.emailDigest?.optedIn),
      digestEmail: sanitizeEmail(settings?.emailDigest?.email || user?.email || currentUser?.email),
      digestLanguage: sanitizeLanguage(settings?.emailDigest?.language),
    };

    let prefSnap;
    try {
      prefSnap = await getDoc(prefRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, prefPath);
    }

    const wasOptedIn = prefSnap.exists() ? Boolean(prefSnap.data()?.emailDigestOptedIn) : false;

    if (!prefSnap.exists()) {
      try {
        await setDoc(prefRef, {
          ownerId: uid,
          ...safePrefs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, prefPath);
      }
    } else {
      try {
        await updateDoc(prefRef, {
          ...safePrefs,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, prefPath);
      }
    }

    if (wasOptedIn !== safePrefs.emailDigestOptedIn) {
      await adjustDigestSubscriberCount(safePrefs.emailDigestOptedIn ? 1 : -1);
    }

    return true;
  };

  const queued = writeQueue.then(run, run);
  writeQueue = queued.catch(() => {});
  return queued;
}

function sanitizeFoundWords(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const w of list) {
    if (typeof w !== 'string') continue;
    const clean = w.trim().toUpperCase().slice(0, 24);
    if (clean && !out.includes(clean)) {
      out.push(clean);
    }
    if (out.length >= 16) break;
  }
  return out;
}

export async function loadAllWordSearchProgressFromFirestore(user) {
  const uid = user?.uid || auth.currentUser?.uid;
  if (!uid || !VALID_ID_REGEX.test(uid) || !auth.currentUser) return {};

  const accountPath = `users/${uid}`;
  let accountSnap;
  try {
    accountSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  if (!accountSnap?.exists()) {
    return {};
  }

  const colPath = `users/${uid}/wordSearch`;
  try {
    const q = query(
      collection(db, 'users', uid, 'wordSearch'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    const progressMap = {};
    snap.forEach((docSnap) => {
      const data = docSnap.data() || {};
      const pDate = String(data.puzzleDate || docSnap.id || '').trim();
      if (!VALID_DATE_REGEX.test(pDate)) return;
      progressMap[pDate] = {
        puzzleDate: pDate,
        foundWords: sanitizeFoundWords(data.foundWords),
        totalWords: Math.min(16, Math.max(1, Number(data.totalWords) || 8)),
        completed: Boolean(data.completed),
        elapsedSeconds: Math.min(86400, Math.max(0, Math.round(Number(data.elapsedSeconds) || 0))),
      };
    });
    return progressMap;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export function saveWordSearchProgressToFirestore(puzzleDate, progress, user) {
  const run = async () => {
    const currentUser = auth.currentUser;
    const uid = user?.uid || currentUser?.uid;
    if (!uid || !VALID_ID_REGEX.test(uid)) return false;
    if (!VALID_DATE_REGEX.test(String(puzzleDate || ''))) return false;

    const emailVerified = user?.emailVerified ?? currentUser?.emailVerified;
    if (!emailVerified) return false;

    await ensureUserAccountDoc(uid, user);

    const safeWords = sanitizeFoundWords(progress?.foundWords);
    const safeTotal = Math.min(16, Math.max(1, Math.round(Number(progress?.totalWords) || 8)));
    const safeElapsed = Math.min(
      86400,
      Math.max(0, Math.round(Number(progress?.elapsedSeconds) || 0))
    );
    const safeCompleted = Boolean(progress?.completed) || safeWords.length >= safeTotal;

    const wsPath = `users/${uid}/wordSearch/${puzzleDate}`;
    const wsRef = doc(db, 'users', uid, 'wordSearch', puzzleDate);

    let wsSnap;
    try {
      wsSnap = await getDoc(wsRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, wsPath);
    }

    if (!wsSnap.exists()) {
      try {
        await setDoc(wsRef, {
          ownerId: uid,
          puzzleDate,
          foundWords: safeWords,
          totalWords: safeTotal,
          completed: safeCompleted,
          elapsedSeconds: safeElapsed,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, wsPath);
      }
    } else {
      try {
        await updateDoc(wsRef, {
          foundWords: safeWords,
          totalWords: safeTotal,
          completed: safeCompleted,
          elapsedSeconds: safeElapsed,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, wsPath);
      }
    }

    return true;
  };

  const queued = writeQueue.then(run, run);
  writeQueue = queued.catch(() => {});
  return queued;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function subscribeGuestEmailToFirestore(email) {
  const normalized = sanitizeEmail(email).toLowerCase();
  if (normalized.length < 5 || !SIMPLE_EMAIL_REGEX.test(normalized)) {
    throw new Error('Please enter a valid email address.');
  }

  const randomSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const docId = `sub_${randomSuffix}`.slice(0, 128);
  const path = `digestSubscribers/${docId}`;

  try {
    await setDoc(doc(db, 'digestSubscribers', docId), {
      email: normalized,
      optedIn: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const alreadyCounted = readCountedGuestEmails().includes(normalized);
  if (!alreadyCounted) {
    rememberCountedGuestEmail(normalized);
    await adjustDigestSubscriberCount(1);
  }

  return normalized;
}
