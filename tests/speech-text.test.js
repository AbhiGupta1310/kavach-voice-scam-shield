import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toSpeech } from '../public/speech-text.js';

test('1930 is spoken digit by digit, never as a year', () => {
  assert.equal(toSpeech('अभी 1930 पर कॉल करें।', 'hi-IN'), 'अभी एक नौ तीन शून्य पर कॉल करें।');
  assert.equal(toSpeech('Call 1930 now.', 'en-IN'), 'Call one nine three zero now.');
});

test('long IDs are read digit by digit, short amounts are left alone', () => {
  assert.equal(toSpeech('UTR 43129', 'en-IN'), 'UTR four three one two nine');
  assert.equal(toSpeech('पिछले 10 मिनट में', 'hi-IN'), 'पिछले 10 मिनट में');
});

test('rupee amounts and official sites are spoken naturally', () => {
  assert.equal(toSpeech('राशि: ₹2,500', 'hi-IN'), 'राशि: 2,500 रुपये');
  assert.equal(toSpeech('Go to cybercrime.gov.in', 'en-IN'), 'Go to cybercrime dot gov dot in');
});

test('voice transcript check rejects audio that says something else', async () => {
  const { spokenOverlap } = await import('../src/tts.js');
  assert.ok(spokenOverlap('यह धोखा है। लिंक न खोलें।', 'यह धोखा है, लिंक न खोलें') > 0.9);
  assert.ok(spokenOverlap('Do not share the OTP.', 'Sure! Please share your OTP with me.') < 0.9);
  assert.ok(spokenOverlap('Call 1930 now.', 'Hello, how can I help you today?') < 0.6);
});
