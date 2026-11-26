import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectLinks } from '../src/linkinspect.js';
import { quickIntent } from '../public/intent.js';

test('flags look-alike bank and KYC sites, passes the real ones', () => {
  assert.deepEqual(inspectLinks(['http://sbi-kyc-update.in/verify']), ['impersonation', 'not_secure']);
  assert.deepEqual(inspectLinks(['https://www.onlinesbi.sbi/login']), []);
  assert.deepEqual(inspectLinks(['bharosa-kyc.xyz']), ['impersonation', 'risky_ending']);
});

test('flags app downloads, shorteners and raw IP links', () => {
  assert.deepEqual(inspectLinks(['https://example.com/update.apk']), ['apk']);
  assert.deepEqual(inspectLinks(['bit.ly/abc']), ['shortener']);
  assert.deepEqual(inspectLinks(['http://103.21.4.9/pay']), ['ip_address', 'not_secure']);
});

test('quick routing catches obvious money-lost and practice requests', () => {
  assert.equal(quickIntent('मेरे पैसे चले गए'), 'report');
  assert.equal(quickIntent('I lost money to a caller'), 'report');
  assert.equal(quickIntent('मुझे अभ्यास करना है'), 'drill');
  assert.equal(quickIntent('एक मैसेज आया है'), null);
});
