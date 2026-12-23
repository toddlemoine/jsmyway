import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildView, describeReason } from '../popup/describe.js';
import { DEFAULT_SETTINGS } from '../src/storage.js';

const none = { sites: {}, tabs: {} };
const settings = (over) => ({ ...DEFAULT_SETTINGS, ...over });

test('describeReason covers every reason kind in plain words', () => {
  assert.match(describeReason({ kind: 'session-site', host: 'a.com' }, 'allow'), /a\.com.*browser closes/);
  assert.match(describeReason({ kind: 'session-tab' }, 'allow'), /this tab/);
  assert.match(describeReason({ kind: 'rule', host: 'a.com' }, 'block'), /rule for a\.com says block/);
  assert.match(describeReason({ kind: 'default', mode: 'allowlist' }, 'block'), /allowlist/);
  assert.match(describeReason({ kind: 'unsupported' }, 'allow'), /cannot control/);
});

test('blocked by blocklist rule offers session allow and always allow, not always block', () => {
  const v = buildView('https://www.news.com/x', settings({ blocklist: ['news.com'] }), none, 1);
  assert.equal(v.host, 'news.com');
  assert.equal(v.stateLabel, 'JavaScript blocked');
  assert.deepEqual(v.actions, ['session-allow', 'always-allow']);
});

test('session allowance offers revoke and always allow; always block is hidden since the setting already blocks', () => {
  const v = buildView('https://news.com/', settings({ blocklist: ['news.com'] }), { sites: { 'news.com': true }, tabs: {} }, 1);
  assert.equal(v.policy, 'allow');
  assert.deepEqual(v.actions, ['session-revoke', 'always-allow']);
});

test('tab session allowance counts as a session allow', () => {
  const v = buildView('https://news.com/', settings({ blocklist: ['news.com'] }), { sites: {}, tabs: { 7: true } }, 7);
  assert.equal(v.policy, 'allow');
  assert.ok(v.actions.includes('session-revoke'));
});

test('allowed by default hides always allow', () => {
  const v = buildView('https://x.org/', settings(), none, 1);
  assert.deepEqual(v.actions, ['always-block']);
  assert.equal(v.modeLabel, 'Blocklist mode');
});

test('allowlist default block offers session allow and always allow', () => {
  const v = buildView('https://x.org/', settings({ mode: 'allowlist' }), none, 1);
  assert.deepEqual(v.actions, ['session-allow', 'always-allow']);
});

test('unsupported pages have no actions', () => {
  const v = buildView('about:preferences', settings(), none, 1);
  assert.equal(v.supported, false);
  assert.equal(v.actions, undefined);
});
