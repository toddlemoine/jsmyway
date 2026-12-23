import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addHost, removeHost, addRule, setRulePolicy, removeRule, inactiveNote } from '../options/model.js';
import { DEFAULT_SETTINGS } from '../src/storage.js';

test('addHost normalizes input and appends', () => {
  assert.deepEqual(addHost(['a.com'], 'https://WWW.B.com/x'), { list: ['a.com', 'b.com'], error: null });
});

test('addHost ignores duplicates without error', () => {
  assert.deepEqual(addHost(['a.com'], 'www.a.com'), { list: ['a.com'], error: null });
});

test('addHost reports invalid input and keeps the list', () => {
  const list = ['a.com'];
  const r = addHost(list, '   ');
  assert.equal(r.list, list);
  assert.match(r.error, /not a valid site/);
});

test('removeHost drops only the named host', () => {
  assert.deepEqual(removeHost(['a.com', 'b.com'], 'a.com'), ['b.com']);
});

test('addRule adds, dedupes by host, and rejects bad input', () => {
  const one = addRule([], '*.Example.com', 'block');
  assert.deepEqual(one.rules, [{ host: 'example.com', policy: 'block' }]);
  assert.deepEqual(addRule(one.rules, 'example.com', 'allow').rules, one.rules);
  assert.notEqual(addRule([], 'http://', 'allow').error, null);
});

test('setRulePolicy and removeRule edit one rule', () => {
  const rules = [{ host: 'a.com', policy: 'allow' }, { host: 'b.com', policy: 'allow' }];
  assert.deepEqual(setRulePolicy(rules, 'b.com', 'block')[1], { host: 'b.com', policy: 'block' });
  assert.deepEqual(removeRule(rules, 'a.com'), [rules[1]]);
});

test('inactiveNote reports counts and hides empty lists', () => {
  const s = { ...DEFAULT_SETTINGS, blocklist: ['a', 'b', 'c', 'd'], allowlist: ['x'] };
  assert.equal(inactiveNote(s, 'blocklist'), 'Blocklist: 4 sites, kept for when you switch back');
  assert.equal(inactiveNote(s, 'allowlist'), 'Allowlist: 1 site, kept for when you switch back');
  assert.equal(inactiveNote(s, 'custom'), null);
});
