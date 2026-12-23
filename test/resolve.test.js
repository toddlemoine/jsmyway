import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, normalizeHost, setPermanent } from '../src/resolve.js';
import { DEFAULT_SETTINGS, parseSettings } from '../src/storage.js';

const noSession = { sites: {}, tabs: {} };
const settings = (over) => ({ ...DEFAULT_SETTINGS, ...over });
const policy = (url, s, session = noSession, tabId) => resolve(url, s, session, tabId).policy;

test('allowlist blocks unlisted sites and allows listed ones with subdomains', () => {
  const s = settings({ mode: 'allowlist', allowlist: ['example.com'] });
  assert.equal(policy('https://example.com/', s), 'allow');
  assert.equal(policy('https://www.example.com/', s), 'allow');
  assert.equal(policy('https://a.b.example.com/', s), 'allow');
  assert.equal(policy('https://notexample.com/', s), 'block');
  assert.equal(policy('https://other.org/', s), 'block');
});

test('blocklist allows unlisted sites and blocks listed ones', () => {
  const s = settings({ mode: 'blocklist', blocklist: ['news.com'] });
  assert.equal(policy('https://news.com/a', s), 'block');
  assert.equal(policy('https://m.news.com/a', s), 'block');
  assert.equal(policy('https://other.org/', s), 'allow');
});

test('custom mode: longest matching rule wins, else the custom default', () => {
  const s = settings({
    mode: 'custom',
    customDefault: 'block',
    rules: [{ host: 'example.com', policy: 'allow' }, { host: 'ads.example.com', policy: 'block' }],
  });
  assert.equal(policy('https://example.com/', s), 'allow');
  assert.equal(policy('https://ads.example.com/', s), 'block');
  assert.equal(policy('https://x.ads.example.com/', s), 'block');
  assert.equal(policy('https://elsewhere.net/', s), 'block');
});

test('each mode keeps its own list', () => {
  const s = settings({ allowlist: ['a.com'], blocklist: ['a.com'] });
  assert.equal(policy('https://a.com/', { ...s, mode: 'allowlist' }), 'allow');
  assert.equal(policy('https://a.com/', { ...s, mode: 'blocklist' }), 'block');
});

test('session overrides allow a blocked site, by site or by tab', () => {
  const s = settings({ mode: 'blocklist', blocklist: ['news.com'] });
  assert.deepEqual(resolve('https://m.news.com/', s, { sites: { 'news.com': true }, tabs: {} }).reason, { kind: 'session-site', host: 'news.com' });
  assert.equal(policy('https://news.com/', s, { sites: {}, tabs: { 7: true } }, 7), 'allow');
  assert.equal(policy('https://news.com/', s, { sites: {}, tabs: { 7: true } }, 8), 'block');
});

test('non-web pages are never blocked', () => {
  const s = settings({ mode: 'allowlist' });
  assert.deepEqual(resolve('about:blank', s, noSession), { policy: 'allow', reason: { kind: 'unsupported' } });
  assert.equal(policy('file:///tmp/x.html', s), 'allow');
});

test('normalizeHost accepts URLs, wildcards, and junk', () => {
  assert.equal(normalizeHost('https://WWW.Example.com/path'), 'example.com');
  assert.equal(normalizeHost('*.example.com'), 'example.com');
  assert.equal(normalizeHost(' sub.example.com '), 'sub.example.com');
  assert.equal(normalizeHost(''), null);
  assert.equal(normalizeHost('http://'), null);
});

test('setPermanent changes the decision it says it does, in every mode', () => {
  for (const mode of ['allowlist', 'blocklist', 'custom']) {
    for (const p of ['allow', 'block']) {
      const s = setPermanent(settings({ mode, allowlist: ['example.com'], blocklist: ['example.com'] }), 'sub.example.com', p);
      assert.equal(policy('https://sub.example.com/', s), p, `${mode} ${p}`);
    }
  }
});

test('parseSettings fills defaults and rejects bad imports', () => {
  assert.deepEqual(parseSettings(undefined), DEFAULT_SETTINGS);
  assert.equal(parseSettings({ options: { autoReload: false } }).options.showNoscript, true);
  assert.throws(() => parseSettings({ mode: 'nope' }));
  assert.throws(() => parseSettings({ rules: [{ host: 'a.com', policy: 'maybe' }] }));
});
