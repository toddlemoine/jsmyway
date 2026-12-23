// Storage schema shared by background, popup, and options. Every reader goes through these
// functions, so a missing or partial stored value always comes back as a full Settings object.
// Contexts never message each other: they write storage and react to storage.onChanged.

/** @typedef {import('./resolve.js').Settings} Settings */
/** @typedef {import('./resolve.js').Session} Session */

export const SETTINGS_KEY = 'settings';
export const SESSION_KEY = 'session';

/** @type {Settings} */
export const DEFAULT_SETTINGS = {
  mode: 'blocklist',
  allowlist: [],
  blocklist: [],
  rules: [],
  customDefault: 'allow',
  options: { subframes: 'inherit', showNoscript: true, sessionScope: 'site', autoReload: true },
};

/** Fills gaps in a stored or imported value. Throws on values of the wrong type, for import errors. */
export function parseSettings(raw) {
  const v = raw ?? {};
  const s = {
    ...DEFAULT_SETTINGS,
    ...v,
    options: { ...DEFAULT_SETTINGS.options, ...(v.options ?? {}) },
  };
  if (!['allowlist', 'blocklist', 'custom'].includes(s.mode)) throw new Error(`invalid mode: ${s.mode}`);
  if (!['allow', 'block'].includes(s.customDefault)) throw new Error(`invalid customDefault: ${s.customDefault}`);
  for (const k of ['allowlist', 'blocklist']) {
    if (!Array.isArray(s[k]) || !s[k].every((h) => typeof h === 'string')) throw new Error(`${k} must be a list of hosts`);
  }
  if (!Array.isArray(s.rules) || !s.rules.every((r) => typeof r?.host === 'string' && ['allow', 'block'].includes(r.policy))) {
    throw new Error('rules must be a list of {host, policy}');
  }
  return s;
}

/** @returns {Promise<Settings>} */
export async function loadSettings() {
  const got = await browser.storage.local.get(SETTINGS_KEY);
  return parseSettings(got[SETTINGS_KEY]);
}

/** @param {Settings} settings */
export function saveSettings(settings) {
  return browser.storage.local.set({ [SETTINGS_KEY]: settings });
}

/** @returns {Promise<Session>} */
export async function loadSession() {
  const got = await browser.storage.session.get(SESSION_KEY);
  const v = got[SESSION_KEY] ?? {};
  return { sites: v.sites ?? {}, tabs: v.tabs ?? {} };
}

/** @param {Session} session */
export function saveSession(session) {
  return browser.storage.session.set({ [SESSION_KEY]: session });
}

/**
 * Allows JS for the session, scoped by the user's sessionScope option.
 * @param {string} host @param {number} tabId @param {Settings} settings
 */
export async function allowForSession(host, tabId, settings) {
  const session = await loadSession();
  if (settings.options.sessionScope === 'tab') session.tabs[String(tabId)] = true;
  else session.sites[host] = true;
  await saveSession(session);
}

/** Removes any session allowance covering this host or tab. */
export async function revokeSession(host, tabId) {
  const session = await loadSession();
  delete session.tabs[String(tabId)];
  for (const h of Object.keys(session.sites)) if (host === h || host.endsWith('.' + h)) delete session.sites[h];
  await saveSession(session);
}

export function clearSession() {
  return saveSession({ sites: {}, tabs: {} });
}
