import { t } from './i18n.js';
import { speak, stopSpeaking, hasVoice, setCloudVoice, prefetch } from './voice.js';
import { homeMic, homeText, resetHome } from './home.js';
import { createConvo, endSession } from './convo.js';
import { loadSettings, saveSettings } from './settings.js';
import { applySettings, bindSettings, fillFamilyForm } from './settings-ui.js';
import { runCheck } from './check.js';
import { runReport } from './report.js';
import { runDrill } from './drill.js';

const $ = (id) => document.getElementById(id);
const PARTS = { check: runCheck, report: runReport, drill: runDrill };
const TITLES = { check: 'partA', report: 'partB', drill: 'partC', settings: 'settings' };
const settings = loadSettings();
let ctx = null;

function applyLang() {
  const { lang } = settings;
  document.documentElement.lang = lang.slice(0, 2);
  document.querySelectorAll('[data-t]').forEach((node) => { node.textContent = t(node.dataset.t, lang); });
  document.querySelectorAll('[data-t-placeholder]').forEach((node) => { node.placeholder = t(node.dataset.tPlaceholder, lang); });
  document.querySelectorAll('[data-t-aria]').forEach((node) => node.setAttribute('aria-label', t(node.dataset.tAria, lang)));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  document.title = t('appName', lang);
}

/** screen: 'home' | 'convo' | 'settings'. title: i18n key for the top bar on inner screens. */
function show(screen, title) {
  const home = screen === 'home';
  $('home').hidden = !home;
  $('convo').hidden = screen !== 'convo';
  $('settings').hidden = screen !== 'settings';
  $('dock').hidden = screen !== 'convo';
  $('topbar').hidden = !home;
  $('home-btn').hidden = home;
  $('lang-switch').hidden = !home;
  $('settings-btn').hidden = !home;
  $('screen-title').textContent = t(title ?? 'tagline', settings.lang);
  window.scrollTo(0, 0);
}

function goHome() {
  endSession();
  ctx = null;
  resetHome();
  show('home');
}

/**
 * seed: words the user already said (home mic) or shared into the app, passed to the part.
 * note: a line Kavach already spoke on the previous screen, shown first so the chat stays continuous.
 */
function start(part, seed, note) {
  show('convo', TITLES[part]);
  ['photo-label', 'sticky-1930', 'practice-banner', 'progress'].forEach((id) => { $(id).hidden = true; });
  ctx = createConvo(settings.lang);
  if (note) ctx.bubble(note, 'coach');
  if (settings.lang === 'hi-IN' && !hasVoice('hi-IN')) ctx.bubble(t('noVoice', settings.lang), 'coach');
  PARTS[part](ctx, seed).catch((err) => console.error(`part ${part} failed`, err));
}

function openSettings() {
  fillFamilyForm(settings);
  show('settings', 'settings');
}

function readImage(file) {
  // Downscale so the upload stays small on mobile data; 1024px keeps SMS text readable (tested on real
  // screenshots) and lowers image tokens, so the check answers faster.
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1024 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// The composer grows with the text (up to its max height) and shows Send only when there is text.
function fitComposer() {
  const box = $('typed');
  box.style.height = 'auto';
  box.style.height = `${box.scrollHeight}px`;
  $('send-btn').hidden = !box.value.trim();
}

function sendTyped() {
  const text = $('typed').value.trim();
  if (!text) return;
  $('typed').value = '';
  fitComposer();
  ctx?.submitText(text);
}

function updateOnline() {
  $('offline').hidden = navigator.onLine;
}

function bindEvents() {
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    settings.lang = b.dataset.lang;
    saveSettings(settings);
    applyLang();
    resetHome();
    warmVoice();
  }));
  $('home-btn').addEventListener('click', goHome);
  $('settings-btn').addEventListener('click', openSettings);
  $('hear-help').addEventListener('click', () => { stopSpeaking(); speak(t('homeSpoken', settings.lang), settings.lang); });
  $('mic').addEventListener('click', () => ctx?.micPressed());
  $('home-mic').addEventListener('click', () => homeMic(settings.lang, start));
  $('home-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('home-text').value.trim();
    if (!text) return $('home-text').focus();
    $('home-text').value = '';
    homeText(text, settings.lang, start);
  });
  // Journey steps and scam cards: data-seed is a drill scenario or literal text, data-seed-t an i18n key.
  document.querySelectorAll('[data-part]').forEach((b) => b.addEventListener('click', () => {
    const seed = b.dataset.seedT ? t(b.dataset.seedT, settings.lang) : b.dataset.seed;
    start(b.dataset.part, seed);
  }));
  $('typed-form').addEventListener('submit', (e) => { e.preventDefault(); sendTyped(); });
  $('typed').addEventListener('input', fitComposer);
  $('typed').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendTyped(); }
  });
  $('home-photo').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { start('check', { image: await readImage(file) }); } catch (err) { console.error('photo read failed', err); }
  });
  $('photo').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !ctx) return;
    try { ctx.submitImage(await readImage(file)); } catch (err) { console.error('photo read failed', err); }
  });
  window.addEventListener('kavach:start', (e) => (typeof e.detail === 'string' ? start(e.detail) : start(e.detail.part, e.detail.seed, e.detail.note)));
  window.addEventListener('kavach:voice-broken', () => { $('voice-notice').hidden = false; });
  window.addEventListener('online', updateOnline);
  window.addEventListener('offline', updateOnline);
}

// Natural voices are used only when the server has a voice key; otherwise the phone's voice speaks.
async function warmVoice() {
  try {
    const { tts } = await fetch('/healthz').then((r) => r.json());
    setCloudVoice(tts);
    ['checking', 'checkIntro', 'urgent', 'reportAsk', 'notHeard'].forEach((k) => prefetch(t(k, settings.lang), settings.lang));
  } catch (err) {
    console.error('voice check failed, using the phone voice', err);
  }
}

// Android "Share to Kavach" opens /share?text=...; check the shared message straight away.
function handleShare() {
  if (location.pathname !== '/share') return;
  const params = new URLSearchParams(location.search);
  const shared = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n').trim();
  history.replaceState(null, '', '/');
  if (shared) start('check', shared);
}

bindEvents();
bindSettings(settings);
applySettings(settings);
applyLang();
updateOnline();
resetHome();
show('home');
warmVoice();
handleShare();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.error('service worker registration failed', err));
}
