// Pure helpers for the options page: no DOM, no browser APIs.
import { normalizeHost } from '../src/resolve.js';

/** @typedef {import('../src/resolve.js').Rule} Rule */
/** @typedef {import('../src/resolve.js').Policy} Policy */
/** @typedef {import('../src/resolve.js').Settings} Settings */

/**
 * Adds user input to a host list. A duplicate leaves the list unchanged and is not an error.
 * @param {string[]} list @param {string} input
 * @returns {{ list: string[], error: string | null }}
 */
export function addHost(list, input) {
  const host = normalizeHost(input);
  if (host === null) return { list, error: `"${String(input).trim()}" is not a valid site.` };
  return { list: list.includes(host) ? list : [...list, host], error: null };
}

/** @param {string[]} list @param {string} host */
export function removeHost(list, host) {
  return list.filter((h) => h !== host);
}

/**
 * Adds a custom rule. A duplicate host keeps the existing rule.
 * @param {Rule[]} rules @param {string} input @param {Policy} policy
 * @returns {{ rules: Rule[], error: string | null }}
 */
export function addRule(rules, input, policy) {
  const host = normalizeHost(input);
  if (host === null) return { rules, error: `"${String(input).trim()}" is not a valid site.` };
  return { rules: rules.some((r) => r.host === host) ? rules : [...rules, { host, policy }], error: null };
}

/** @param {Rule[]} rules @param {string} host @param {Policy} policy */
export function setRulePolicy(rules, host, policy) {
  return rules.map((r) => (r.host === host ? { ...r, policy } : r));
}

/** @param {Rule[]} rules @param {string} host */
export function removeRule(rules, host) {
  return rules.filter((r) => r.host !== host);
}

/** Size of the list belonging to each mode. @param {Settings} s */
export function listSize(s, mode) {
  return { allowlist: s.allowlist, blocklist: s.blocklist, custom: s.rules }[mode].length;
}

const LABELS = { allowlist: 'Allowlist', blocklist: 'Blocklist', custom: 'Custom rules' };

/** Muted note for a mode that is not active, or null when its list is empty. */
export function inactiveNote(s, mode) {
  const n = listSize(s, mode);
  if (n === 0) return null;
  return `${LABELS[mode]}: ${n} ${n === 1 ? 'site' : 'sites'}, kept for when you switch back`;
}
