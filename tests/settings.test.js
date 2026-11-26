import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMobile } from '../public/settings.js';

test('normalizes common Indian mobile formats', () => {
  assert.equal(normalizeMobile('98765 43210'), '9876543210');
  assert.equal(normalizeMobile('+91-98765-43210'), '9876543210');
  assert.equal(normalizeMobile('098765 43210'), '9876543210');
});

test('rejects numbers that are not Indian mobiles', () => {
  assert.equal(normalizeMobile('12345'), '');
  assert.equal(normalizeMobile('1234567890'), '');
  assert.equal(normalizeMobile(''), '');
});
