import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decisionUrl } from '../frame.js';

const own = 'https://ads.example/frame';
const top = 'https://news.example/';

test('top-level frames always use their own URL', () => {
  assert.equal(decisionUrl('inherit', true, top, undefined), top);
  assert.equal(decisionUrl('own', true, top, 'https://x.example/'), top);
});

test('inherit subframes use the top-level URL', () => {
  assert.equal(decisionUrl('inherit', false, own, top), top);
});

test('own subframes use their own URL', () => {
  assert.equal(decisionUrl('own', false, own, top), own);
});

test('inherit falls back to the frame URL when the top URL is unknown', () => {
  assert.equal(decisionUrl('inherit', false, own, undefined), own);
});
