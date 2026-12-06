import { CONFIG } from '../config';

const BASE_PATH = import.meta.env.BASE_URL || '/';

function joinBasePath(relativePath) {
  const cleanBase = BASE_PATH.endsWith('/') ? BASE_PATH : `${BASE_PATH}/`;
  const cleanRel = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${cleanBase}${cleanRel}`;
}

function isHtmlResponse(text) {
  const trimmed = (text || '').trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html');
}

function mergeAndSortIssues(primaryList = [], secondaryList = []) {
  const byDate = new Map();
  for (const item of [...secondaryList, ...primaryList]) {
    if (!item || !item.date) continue;
    byDate.set(item.date, item);
  }
  return Array.from(byDate.values())
    .sort((a, b) => {
      const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
      if (dateCmp !== 0) return dateCmp;
      return Number(b.issueNumber || 0) - Number(a.issueNumber || 0);
    })
    .slice(0, 45);
}

/**
 * Loads consolidated Pappater digest archive (last ~30-45 daily issues).
 * Checks remote DIGEST_ARCHIVE_GIST_ID if configured, merges with local static archive.json.
 */
export async function fetchDigestArchive() {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const archiveGistId = (digestCfg.digestArchiveGistId || '').trim();
  const localRelPath = digestCfg.localArchivePath || 'docs/digest/archive.json';

  let localData = null;
  try {
    const res = await fetch(joinBasePath(localRelPath));
    if (res.ok) {
      const txt = await res.text();
      if (!isHtmlResponse(txt)) {
        localData = JSON.parse(txt);
      }
    }
  } catch (err) {
    console.warn('Could not load local digest archive:', err);
  }

  let remoteData = null;
  if (archiveGistId) {
    try {
      const remoteUrl = `https://gist.githubusercontent.com/${username}/${archiveGistId}/raw/digest_archive.json`;
      const res = await fetch(remoteUrl);
      if (res.ok) {
        remoteData = await res.json();
      }
    } catch {
      // Keep local archive cleanly
    }
  }

  const mergedIssues = mergeAndSortIssues(
    Array.isArray(remoteData?.issues) ? remoteData.issues : [],
    Array.isArray(localData?.issues) ? localData.issues : []
  );

  if (mergedIssues.length === 0) {
    throw new Error('Digest archive is not available yet.');
  }

  return {
    title: remoteData?.title || localData?.title || 'Pappater Daily Digest',
    masthead: remoteData?.masthead || localData?.masthead || digestCfg.masthead || 'PAPPATER',
    updatedAt: remoteData?.updatedAt || localData?.updatedAt || '',
    totalIssues: mergedIssues.length,
    issues: mergedIssues,
  };
}

/**
 * Fetches all 1,330 Thirukkural couplets (Gist first if configured, else local JSON fallback).
 */
export async function fetchThirukkuralCatalog() {
  const digestCfg = CONFIG.digest || {};
  const username = digestCfg.gistUsername || 'pappater';
  const kuralGistId = (digestCfg.thirukkuralGistId || '').trim();
  const localPath = digestCfg.localThirukkuralPath || 'data/thirukkural.json';

  if (kuralGistId) {
    try {
      const res = await fetch(
        `https://gist.githubusercontent.com/${username}/${kuralGistId}/raw/thirukkural.json`
      );
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // Fall back to local static copy
    }
  }

  const localRes = await fetch(joinBasePath(localPath));
  if (!localRes.ok) {
    throw new Error('Could not load Thirukkural catalog.');
  }
  return await localRes.json();
}
