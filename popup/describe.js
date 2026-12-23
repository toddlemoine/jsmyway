// Pure view model for the popup: no DOM, no browser APIs.
import { resolve, hostOf } from '../src/resolve.js';

const MODE_LABEL = {
  allowlist: 'Allowlist mode',
  blocklist: 'Blocklist mode',
  custom: 'Custom rules mode',
};

const DEFAULT_SENTENCE = {
  allowlist: { block: 'Not on your allowlist, so JavaScript is blocked.', allow: 'On your allowlist.' },
  blocklist: { block: 'On your blocklist.', allow: 'Not on your blocklist, so JavaScript is allowed.' },
  custom: {
    block: 'No rule matches, and your custom default is to block.',
    allow: 'No rule matches, and your custom default is to allow.',
  },
};

/** One plain-words sentence for why `policy` applies. */
export function describeReason(reason, policy) {
  switch (reason.kind) {
    case 'unsupported':
      return 'JS My Way cannot control this kind of page.';
    case 'session-tab':
      return 'You allowed JavaScript for this tab until the browser closes.';
    case 'session-site':
      return `You allowed JavaScript for ${reason.host} until the browser closes.`;
    case 'rule':
      return `Your rule for ${reason.host} says ${policy === 'allow' ? 'allow' : 'block'}.`;
    case 'default':
      return DEFAULT_SENTENCE[reason.mode][policy];
    default:
      throw new Error(`unknown reason: ${reason.kind}`);
  }
}

/**
 * Everything the popup renders. `permanent` is what the settings alone decide,
 * which is what "Always allow" and "Always block" change.
 * @returns {{ supported: false, sentence: string } | {
 *   supported: true, host: string, policy: 'allow'|'block', stateLabel: string, sentence: string,
 *   modeLabel: string, actions: Array<'session-allow'|'session-revoke'|'always-allow'|'always-block'> }}
 */
export function buildView(url, settings, session, tabId) {
  const { policy, reason } = resolve(url, settings, session, tabId);
  if (reason.kind === 'unsupported') return { supported: false, sentence: describeReason(reason, policy) };
  const permanent = resolve(url, settings, { sites: {}, tabs: {} }, tabId).policy;
  const bySession = reason.kind === 'session-site' || reason.kind === 'session-tab';
  const actions = [];
  if (policy === 'block') actions.push('session-allow');
  if (bySession) actions.push('session-revoke');
  if (permanent !== 'allow') actions.push('always-allow');
  if (permanent !== 'block') actions.push('always-block');
  return {
    supported: true,
    host: hostOf(url),
    policy,
    stateLabel: policy === 'allow' ? 'JavaScript allowed' : 'JavaScript blocked',
    sentence: describeReason(reason, policy),
    modeLabel: MODE_LABEL[settings.mode],
    actions,
  };
}
