// Listening: the browser's Web Speech API. Speaking: natural server voices (Sarvam Bulbul) when
// available, with the phone's own speechSynthesis as the fallback so the app is never silent.
import { toSpeech } from './speech-text.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(SR);
const RATES = { slow: 0.75, normal: 0.9, fast: 1.05 };
const CLOUD_TIMEOUT_MS = 7000;

let voices = [];
let speed = 'normal';
let cloud = false; // set from /healthz once we know the server has a voice key
function loadVoices() {
  voices = speechSynthesis.getVoices();
}
if ('speechSynthesis' in window) {
  loadVoices();
  speechSynthesis.addEventListener('voiceschanged', loadVoices);
}

const norm = (l) => l.replace('_', '-').toLowerCase();
// On-device voices start in ~10 ms and never fail mid-conversation; network voices ("Google हिन्दी"
// on desktop Chrome) take ~1 s per sentence and, measured in Chrome, can stop starting after a
// cancel. So: on-device first, the better-sounding on-device ones ahead of the rest.
const quality = (v) => (v.localService ? 0 : 2) + (/enhanced|premium|natural|neural/i.test(v.name) ? 0 : 1);
function voicesFor(lang) {
  const exact = voices.filter((v) => norm(v.lang) === lang.toLowerCase());
  const pool = exact.length ? exact : voices.filter((v) => norm(v.lang).startsWith(lang.slice(0, 2)));
  return [...pool].sort((a, b) => quality(a) - quality(b));
}

/** True when the user will hear Hindi: a natural server voice, or a Hindi voice on the phone. */
export const hasVoice = (lang) => cloud || voicesFor(lang).length > 0;
export const setSpeed = (s) => { speed = RATES[s] ? s : 'normal'; };
export const setCloudVoice = (on) => { cloud = on; };

// ---------- Listening ----------
let recognizer = null;

/**
 * Listens once. onInterim(text) receives words as they are recognised, for live captions.
 * Resolves with the final transcript, or '' if nothing was heard.
 */
export function listen(lang, onInterim = () => {}) {
  if (!SR) return Promise.reject(new Error('no-speech-recognition'));
  stopListening();
  return new Promise((resolve, reject) => {
    const r = new SR();
    recognizer = r;
    r.lang = lang;
    r.interimResults = true;
    r.maxAlternatives = 1;
    let heard = '';
    r.onresult = (e) => {
      heard = Array.from(e.results, (res) => res[0].transcript).join('');
      onInterim(heard);
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') reject(new Error(e.error));
    };
    r.onend = () => { if (recognizer === r) recognizer = null; resolve(heard.trim()); };
    r.start();
  });
}

export function stopListening() {
  recognizer?.abort();
  recognizer = null;
}

/** Stops listening but keeps what was already heard (mic button tapped again). */
export function finishListening() {
  recognizer?.stop();
}

export const isListening = () => recognizer !== null;

// ---------- Speaking ----------
const player = new Audio();
const audioCache = new Map(); // scripted lines only: same text, same audio
let chain = Promise.resolve();
let generation = 0; // bumped by stopSpeaking() so queued lines are dropped

async function fetchAudio(text, lang, role, scripted) {
  const key = `${lang}|${role}|${speed}|${text}`;
  if (scripted && audioCache.has(key)) return audioCache.get(key);
  const pending = fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
    body: JSON.stringify({ text, lang, role, speed, scripted }),
  }).then((res) => {
    if (!res.ok) throw new Error(`tts ${res.status}`);
    return res.blob();
  }).then((blob) => URL.createObjectURL(blob));
  if (scripted) {
    audioCache.set(key, pending);
    pending.catch(() => audioCache.delete(key));
  }
  return pending;
}

function playUrl(url) {
  return new Promise((resolve, reject) => {
    player.onended = () => resolve();
    player.onerror = () => reject(new Error('audio playback failed'));
    player.src = url;
    player.play().catch(reject);
  });
}

function utterance(text, lang, role) {
  const u = new SpeechSynthesisUtterance(text);
  const options = voicesFor(lang);
  const v = role === 'caller' ? options[1] ?? options[0] : options[0];
  u.lang = lang;
  u.rate = RATES[speed] + (role === 'caller' ? 0.1 : 0);
  if (v) u.voice = v;
  return u;
}

const START_TIMEOUT_MS = 3000;
const AFTER_CANCEL_MS = 100;
// Measured in Chrome on macOS: cancel() on a line that is queued but has not started yet freezes
// speech for the whole browser until it is restarted. Cancelling a line that has started is safe.
// So we only cancel started lines; a line that hasn't started is stopped the moment it starts.
let active = null; // { started } for the line currently handed to the speech engine
let stopWhenStarted = false;
let broken = false; // the engine stopped starting lines: carry on silently instead of waiting
let lastCancelAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cancelSpeech() {
  if (!active) return;
  if (active.started) {
    speechSynthesis.cancel();
    lastCancelAt = performance.now();
  } else {
    stopWhenStarted = true;
  }
}

function speakLine(text, lang, role) {
  return new Promise((resolve) => {
    const u = utterance(text, lang, role);
    const line = { started: false };
    active = line;
    stopWhenStarted = false;
    let guard;
    const finish = () => {
      clearTimeout(guard);
      clearTimeout(startTimer);
      if (active === line) active = null;
      resolve();
    };
    const startTimer = setTimeout(() => {
      broken = true;
      console.warn('speech engine is not starting lines; continuing without voice');
      window.dispatchEvent(new Event('kavach:voice-broken'));
      finish();
    }, START_TIMEOUT_MS);
    u.onstart = () => {
      line.started = true;
      clearTimeout(startTimer);
      if (stopWhenStarted) {
        stopWhenStarted = false;
        speechSynthesis.cancel(); // safe now that it has started
        lastCancelAt = performance.now();
        return;
      }
      // Some Android builds never fire onend; don't let the conversation hang on it.
      guard = setTimeout(finish, 4000 + text.length * 110);
    };
    u.onend = finish;
    u.onerror = (e) => {
      if (!['interrupted', 'canceled'].includes(e.error)) console.error('speech error', e.error);
      finish();
    };
    browserSpeak.current = u; // keep a reference: Chrome drops utterances that get garbage-collected
    speechSynthesis.speak(u);
  });
}

/** Speaks one line with the phone's voice; resolves when it has finished (or been stopped). */
async function browserSpeak(text, lang, role, mine) {
  if (!('speechSynthesis' in window) || broken) return;
  const wait = AFTER_CANCEL_MS - (performance.now() - lastCancelAt);
  if (wait > 0) await sleep(wait);
  if (mine !== generation) return;
  await speakLine(text, lang, role);
}

async function speakOne(text, lang, role, audio, mine) {
  if (audio) {
    try {
      const url = await audio;
      if (mine !== generation) return undefined; // stopped while the audio was downloading
      return await playUrl(url);
    } catch (err) {
      console.error('natural voice failed, using phone voice', err);
    }
  }
  return mine === generation ? browserSpeak(text, lang, role, mine) : undefined;
}

/**
 * Speaks text after anything already queued. Resolves when this line has finished.
 * role 'caller' (Part C) uses a different voice. scripted=true for fixed app lines (cacheable).
 */
export function speak(text, lang, { role = 'coach', scripted = false } = {}) {
  if (!text) return Promise.resolve();
  const spoken = toSpeech(text, lang);
  const mine = generation;
  // Start fetching now so the audio is ready by the time earlier lines finish.
  const audio = cloud ? fetchAudio(spoken, lang, role, scripted) : null;
  audio?.catch(() => {});
  const turn = chain.then(() => (mine === generation ? speakOne(spoken, lang, role, audio, mine) : undefined));
  chain = turn.catch(() => {});
  return turn;
}

/** Warms the cache for a scripted line so it plays instantly later. */
export function prefetch(text, lang, role = 'coach') {
  if (cloud) fetchAudio(toSpeech(text, lang), lang, role, true).catch(() => {});
}

export function stopSpeaking() {
  generation += 1;
  player.pause();
  player.onended?.(); // resolve the line that was playing so awaiting code moves on
  cancelSpeech();
}
