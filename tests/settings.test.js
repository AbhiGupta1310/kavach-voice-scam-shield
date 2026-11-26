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

test('saved family number is shown masked, never in full', async () => {
  const { maskMobile } = await import('../public/settings.js');
  assert.equal(maskMobile('9876500000'), '••••••0000');
  assert.doesNotMatch(maskMobile('9876543210'), /98765/);
  assert.equal(maskMobile(''), '');
});

test('an old single family contact moves into the family list', async () => {
  const { migrate } = await import('../public/settings.js');
  const s = migrate({ lang: 'en-IN', familyName: 'Rahul', familyPhone: '9876543210' });
  assert.deepEqual(s.family, [{ name: 'Rahul', phone: '9876543210' }]);
  assert.equal('familyPhone' in s, false);
  assert.deepEqual(migrate({}).family, []);
});

test('adding family members: validates, refuses duplicates, stops at the limit', async () => {
  const { addFamilyMember, MAX_FAMILY, primaryFamily } = await import('../public/settings.js');
  const s = { family: [] };
  assert.equal(addFamilyMember(s, 'Rahul', '98765 43210', 'family'), null);
  assert.equal(addFamilyMember(s, 'X', '12345', 'family'), 'invalid');
  assert.equal(addFamilyMember(s, 'Again', '+91 98765-43210', 'family'), 'duplicate');
  assert.equal(addFamilyMember(s, '', '9123456789', 'family'), null);
  assert.equal(s.family[1].name, 'family');
  for (let i = s.family.length; i < MAX_FAMILY; i++) addFamilyMember(s, 'P', `90000000${10 + i}`, 'family');
  assert.equal(addFamilyMember(s, 'One more', '9988776655', 'family'), 'full');
  assert.equal(primaryFamily(s).name, 'Rahul');
});
