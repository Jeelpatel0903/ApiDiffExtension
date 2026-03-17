/**
 * storage-manager.js — CRUD helpers for chrome.storage.local.
 *
 * Schema:
 *   environments[]     — user-configured env URL patterns
 *   capturedRequests[] — ring buffer, max 500 (FIFO)
 *   savedDiffs[]       — user-saved named diff snapshots
 *   settings{}         — global preferences
 */

const KEYS = {
  ENVIRONMENTS: 'environments',
  REQUESTS: 'capturedRequests',
  DIFFS: 'savedDiffs',
  SETTINGS: 'settings',
};

const DEFAULTS = {
  environments: [],
  capturedRequests: [],
  savedDiffs: [],
  settings: {
    maxHistory: 500,
    ignorePaths: ['updatedAt', 'createdAt', 'requestId', 'timestamp', 'date'],
    autoDetectEnv: true,
    filterMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    captureEnabled: true,
  },
};

// ── Generic helpers ────────────────────────────────────────────────────────

function get(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

function set(data) {
  return new Promise((resolve) => chrome.storage.local.set(data, resolve));
}

// ── Settings ───────────────────────────────────────────────────────────────

export async function getSettings() {
  const data = await get(KEYS.SETTINGS);
  return { ...DEFAULTS.settings, ...(data[KEYS.SETTINGS] || {}) };
}

export async function saveSettings(partial) {
  const current = await getSettings();
  await set({ [KEYS.SETTINGS]: { ...current, ...partial } });
}

// ── Environments ───────────────────────────────────────────────────────────

export async function getEnvironments() {
  const data = await get(KEYS.ENVIRONMENTS);
  return data[KEYS.ENVIRONMENTS] || DEFAULTS.environments;
}

export async function saveEnvironment(env) {
  const envs = await getEnvironments();
  const idx = envs.findIndex((e) => e.id === env.id);
  if (idx >= 0) envs[idx] = env;
  else envs.push(env);
  await set({ [KEYS.ENVIRONMENTS]: envs });
}

export async function deleteEnvironment(id) {
  const envs = await getEnvironments();
  await set({ [KEYS.ENVIRONMENTS]: envs.filter((e) => e.id !== id) });
}

// ── Captured Requests ──────────────────────────────────────────────────────

export async function getCapturedRequests() {
  const data = await get(KEYS.REQUESTS);
  return data[KEYS.REQUESTS] || [];
}

export async function addCapturedRequest(request) {
  const settings = await getSettings();
  let requests = await getCapturedRequests();

  // Remove oldest if over limit (FIFO)
  if (requests.length >= settings.maxHistory) {
    requests = requests.slice(requests.length - settings.maxHistory + 1);
  }

  requests.push(request);
  await set({ [KEYS.REQUESTS]: requests });
  return request;
}

export async function clearCapturedRequests() {
  await set({ [KEYS.REQUESTS]: [] });
}

export async function getRequestById(id) {
  const requests = await getCapturedRequests();
  return requests.find((r) => r.id === id) || null;
}

// ── Saved Diffs ────────────────────────────────────────────────────────────

export async function getSavedDiffs() {
  const data = await get(KEYS.DIFFS);
  return data[KEYS.DIFFS] || [];
}

export async function saveDiff(diff) {
  const diffs = await getSavedDiffs();
  const idx = diffs.findIndex((d) => d.id === diff.id);
  if (idx >= 0) diffs[idx] = diff;
  else diffs.unshift(diff); // newest first
  await set({ [KEYS.DIFFS]: diffs });
}

export async function deleteSavedDiff(id) {
  const diffs = await getSavedDiffs();
  await set({ [KEYS.DIFFS]: diffs.filter((d) => d.id !== id) });
}

// ── Dev utility ────────────────────────────────────────────────────────────
export async function clearAll() {
  await chrome.storage.local.clear();
}
