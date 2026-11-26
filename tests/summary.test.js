import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummary, SUMMARY_FIELDS } from '../public/summary.js';
import { SLOT_NAMES } from '../src/schemas.js';

test('client complaint fields match the server slot names', () => {
  assert.deepEqual(SUMMARY_FIELDS, SLOT_NAMES);
});

test('summary lists every field and marks missing ones', () => {
  const text = buildSummary({ what: 'Fake courier fee', amount: '₹2,500', method: 'UPI' }, 'en-IN');
  assert.match(text, /What happened: Fake courier fee/);
  assert.match(text, /Amount: ₹2,500/);
  assert.match(text, /Transaction ID \/ UTR: Not known/);
  assert.match(text, /1930/);
});

test('Hindi summary uses Hindi labels', () => {
  assert.match(buildSummary({ amount: '₹500' }, 'hi-IN'), /राशि: ₹500/);
});
