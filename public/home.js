// Home is a chat with Kavach: say (or type) what happened in the composer, and Kavach opens the
// right part with those words already in it.
import { t } from './i18n.js';
import { listen, stopSpeaking, stopListening, isListening, finishListening, canListen } from './voice.js';
import { quickIntent } from './intent.js';

const $ = (id) => document.getElementById(id);

function setState(state, text) {
  $('mic').dataset.state = state;
  $('mic-label').textContent = text;
  $('mic-label').classList.toggle('listening', state === 'listening');
}

/** Opens the part the user needs, carrying their words in, without an extra AI call. */
export function homeText(text, lang, start) {
  start(quickIntent(text) ?? 'check', text);
}

export async function homeMic(lang, start) {
  if (!canListen) return $('typed').focus();
  if (isListening()) return finishListening();
  stopSpeaking();
  setState('listening', t('micListening', lang));
  navigator.vibrate?.(30);
  try {
    const text = await listen(lang, (partial) => setState('listening', partial));
    if (text) return homeText(text, lang, start);
    setState('idle', t('notHeard', lang));
  } catch (err) {
    console.error('home listen failed', err);
    setState('idle', t('homeMic', lang));
    if (err.message === 'not-allowed') $('typed').focus();
  }
}

/** Resting state of the composer on the home screen. */
export function resetHome(lang) {
  stopListening();
  setState('idle', t('homeMic', lang));
}
