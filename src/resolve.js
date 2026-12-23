// The only place that decides whether a document may run JavaScript.
// Pure: no browser APIs, so popup, options, and background share it and tests run in node.

/** @typedef {'allow' | 'block'} Policy */
/** @typedef {'allowlist' | 'blocklist' | 'custom'} Mode */
/** @typedef {{ host: string, policy: Policy }} Rule */
/**
 * @typedef {{
 *   mode: Mode,
 *   allowlist: string[],
 *   blocklist: string[],
 *   rules: Rule[],
 *   customDefault: Policy,
 *   options: Options,
 * }} Settings
 */
/**
 * @typedef {{
 *   subframes: 'inherit' | 'own',
 *   showNoscript: boolean,
 *   sessionScope: 'site' | 'tab',
 *   autoReload: boolean,
 * }} Options
 */
/** Session overrides, kept in storage.session so they die with the browser session. */
/** @typedef {{ sites: Record<string, true>, tabs: Record<string, true> }} Session */
/**
 * @typedef {{ kind: 'session-site', host: string }
 *   | { kind: 'session-tab' }
 *   | { kind: 'rule', host: string }
 *   | { kind: 'default', mode: Mode }
 *   | { kind: 'unsupported' }} Reason
 */

/** Normalizes user input ("https://WWW.Example.com/x", "*.example.com") to a bare host, or null. */
export function normalizeHost(input) {
  let s = String(input).trim().toLowerCase();
  if (!s) return null;
  if (!s.includes('://')) s = 'http://' + s.replace(/^\*\./, '');
  try {
    const host = new URL(s).hostname.replace(/^www\./, '').replace(/\.$/, '');
    return host || null;
  } catch {
    return null;
  }
}

/** Host of a page URL, or null for pages the extension cannot affect (about:, file:, moz-extension:). */
export function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.hostname.replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    return null;
  }
}

/** The longest entry that equals `host` or is a parent domain of it. */
function longestMatch(host, entries) {
  let best = null;
  for (const e of entries) {
    if ((host === e || host.endsWith('.' + e)) && (best === null || e.length > best.length)) best = e;
  }
  return best;
}

/** What the active mode says about `host`, ignoring session overrides. */
function listDecision(host, settings) {
  switch (settings.mode) {
    case 'allowlist': {
      const m = longestMatch(host, settings.allowlist);
      return m ? { policy: 'allow', reason: { kind: 'rule', host: m } } : { policy: 'block', reason: { kind: 'default', mode: 'allowlist' } };
    }
    case 'blocklist': {
      const m = longestMatch(host, settings.blocklist);
      return m ? { policy: 'block', reason: { kind: 'rule', host: m } } : { policy: 'allow', reason: { kind: 'default', mode: 'blocklist' } };
    }
    case 'custom': {
      const m = longestMatch(host, settings.rules.map((r) => r.host));
      if (!m) return { policy: settings.customDefault, reason: { kind: 'default', mode: 'custom' } };
      return { policy: settings.rules.find((r) => r.host === m).policy, reason: { kind: 'rule', host: m } };
    }
    default:
      throw new Error(`unknown mode: ${settings.mode}`);
  }
}

/**
 * @param {string} url  the URL whose site decides (top-level page, or the frame itself when subframes are 'own')
 * @param {Settings} settings
 * @param {Session} session
 * @param {number} [tabId]
 * @returns {{ policy: Policy, reason: Reason }}
 */
export function resolve(url, settings, session, tabId) {
  const host = hostOf(url);
  if (host === null) return { policy: 'allow', reason: { kind: 'unsupported' } };
  const base = listDecision(host, settings);
  if (base.policy === 'allow') return base;
  if (tabId !== undefined && session.tabs[String(tabId)]) return { policy: 'allow', reason: { kind: 'session-tab' } };
  const s = longestMatch(host, Object.keys(session.sites));
  if (s) return { policy: 'allow', reason: { kind: 'session-site', host: s } };
  return base;
}

/**
 * Settings after the user picks "Always allow" or "Always block" for `host` in the current mode.
 * Allowlist and blocklist modes have one list each. Adding `host` drops entries it now covers (its subdomains).
 * Removing it drops every entry that matches it, parent domains included, because a list cannot express exceptions.
 * @param {Settings} settings @param {string} host @param {Policy} policy
 * @returns {Settings}
 */
export function setPermanent(settings, host, policy) {
  const add = (list) => [...list.filter((h) => h !== host && !h.endsWith('.' + host)), host];
  const remove = (list) => list.filter((h) => h !== host && !host.endsWith('.' + h));
  switch (settings.mode) {
    case 'allowlist':
      return { ...settings, allowlist: policy === 'allow' ? add(settings.allowlist) : remove(settings.allowlist) };
    case 'blocklist':
      return { ...settings, blocklist: policy === 'block' ? add(settings.blocklist) : remove(settings.blocklist) };
    case 'custom':
      return { ...settings, rules: [...settings.rules.filter((r) => r.host !== host), { host, policy }] };
    default:
      throw new Error(`unknown mode: ${settings.mode}`);
  }
}
