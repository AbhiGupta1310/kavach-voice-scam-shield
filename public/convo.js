// The chat every part runs on: Kavach and caller messages on the left (with a replay button),
// the user's on the right, a typing indicator, quick-reply buttons, and the shared composer.
import { listen, speak, stopListening, finishListening, stopSpeaking, isListening, canListen } from './voice.js';
import { t, isScripted } from './i18n.js';

const $ = (id) => document.getElementById(id);
let session = 0;

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** A line icon from the sprite in index.html. */
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

/** Coloured header row of a result card: icon + title. */
export function cardHead(iconName, text) {
  const head = el('div', 'card-head');
  head.append(icon(iconName), el('span', null, text));
  return head;
}

export function showTyping() {
  $('typed').focus();
}

export async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`api ${path} status ${res.status}`);
  return res.json();
}

/** Stops everything the previous part was doing. Called when leaving the conversation screen. */
export function endSession() {
  session += 1;
  stopListening();
  stopSpeaking();
}

export function setMic(state, lang) {
  $('mic').dataset.state = state;
  $('mic-label').textContent = t({ idle: 'micTap', listening: 'micListening', busy: 'micWait' }[state], lang);
  $('mic-label').classList.toggle('listening', state === 'listening');
}

const AVATAR = { kavach: 'shield', caller: 'phone-in' };

/** One chat row. from: 'kavach' | 'caller' | 'user'. content: a string or a DOM node (cards). */
function messageRow(from, content, { lang, replayText } = {}) {
  const row = el('div', `msg from-${from}`);
  if (AVATAR[from]) {
    const avatar = el('span', 'avatar');
    avatar.append(icon(AVATAR[from]));
    row.append(avatar);
  }
  const body = typeof content === 'string' ? el('div', 'bubble') : content;
  if (typeof content === 'string') {
    if (from === 'caller') body.append(el('span', 'who', t('fakeCaller', lang)));
    body.append(el('p', null, content));
  }
  row.append(body);
  if (replayText) {
    const replay = el('button', 'replay');
    replay.setAttribute('aria-label', t('repeat', lang));
    replay.append(icon('volume'));
    replay.addEventListener('click', () => {
      stopSpeaking();
      speak(replayText, lang, { role: from === 'caller' ? 'caller' : 'coach', scripted: isScripted(replayText) });
    });
    row.append(replay);
  }
  return row;
}

class Convo {
  constructor(lang) {
    endSession();
    this.id = session;
    this.lang = lang;
    this.log = $('log');
    this.actions = $('actions');
    this.pending = null; // resolver for the input the part is waiting for
    this.queued = null; // input given before the part asked for it (e.g. typed while the app talked)
    this.log.replaceChildren();
    this.actions.replaceChildren();
    setMic('busy', lang);
  }

  alive() {
    return this.id === session;
  }

  append(row) {
    this.log.append(row);
    row.scrollIntoView({ behavior: 'smooth', block: 'end' });
    return row;
  }

  /** who: 'coach' | 'caller' | 'user'. */
  bubble(text, who) {
    const from = who === 'coach' ? 'kavach' : who;
    return this.append(messageRow(from, text, { lang: this.lang, replayText: who === 'user' ? null : text }));
  }

  /** A result card (verdict, complaint, debrief) sent as a Kavach message. replayText: spoken summary. */
  card(node, replayText) {
    node.classList.add('card');
    return this.append(messageRow('kavach', node, { lang: this.lang, replayText }));
  }

  async say(text, { voice = 'coach', bubble = true } = {}) {
    if (!this.alive() || !text) return;
    if (bubble) this.bubble(text, voice);
    await speak(text, this.lang, { role: voice, scripted: isScripted(text) });
  }

  deliver(value) {
    if (!this.alive()) return;
    if (!this.pending) { this.queued = value; return; }
    const resolve = this.pending;
    this.pending = null;
    setMic('busy', this.lang);
    resolve(value);
  }

  async startListening() {
    if (!this.alive()) return;
    if (!canListen) { showTyping(); return this.say(t('noMic', this.lang)); }
    stopSpeaking(); // the user wants to talk now; don't make them wait for the app to finish
    setMic('listening', this.lang);
    navigator.vibrate?.(30); // a small buzz tells them the phone is now listening
    try {
      // Live caption: older users trust the app more when they see their words appear.
      const text = await listen(this.lang, (partial) => { if (this.alive()) $('mic-label').textContent = partial; });
      if (!this.alive()) return;
      if (text) { this.bubble(text, 'user'); return this.deliver({ text }); }
      setMic('idle', this.lang);
      await this.say(t('notHeard', this.lang), { bubble: false });
    } catch (err) {
      console.error('listen failed', err);
      setMic('idle', this.lang);
      if (err.message === 'not-allowed') showTyping();
    }
  }

  /**
   * Waits for the user's next answer: speech (auto-started when auto=true), typed text, a photo,
   * or one of the reply buttons. Resolves {text} | {image} | {action}.
   */
  input({ auto = true } = {}) {
    if (this.queued) {
      const value = this.queued;
      this.queued = null;
      return Promise.resolve(value);
    }
    return new Promise((resolve) => {
      this.pending = resolve;
      setMic('idle', this.lang);
      if (auto) this.startListening();
    });
  }

  /** Reply buttons under the chat. Ones with `value` answer input(); ones with `href` are links. */
  buttons(list) {
    this.actions.replaceChildren(...list.map((b) => this.button(b)));
    this.actions.scrollIntoView({ behavior: 'smooth', block: 'end' }); // never hidden under the composer
  }

  button(b) {
    const node = el(b.href ? 'a' : 'button', `act ${b.className ?? ''}`);
    if (b.icon) node.append(icon(b.icon));
    node.append(el('span', null, b.label));
    if (b.href) { node.href = b.href; if (b.external) node.target = '_blank'; }
    if (b.onClick) node.addEventListener('click', b.onClick);
    if (b.value !== undefined) {
      node.addEventListener('click', () => { stopListening(); stopSpeaking(); this.deliver({ action: b.value }); });
    }
    return node;
  }

  /** Kavach "typing…" bubble; returns a function that removes it. */
  thinking() {
    const dots = el('div', 'bubble');
    const typing = el('div', 'typing');
    typing.setAttribute('role', 'status');
    typing.setAttribute('aria-label', t('micWait', this.lang));
    typing.append(el('span'), el('span'), el('span'));
    dots.append(typing);
    const row = this.append(messageRow('kavach', dots, { lang: this.lang }));
    return () => row.remove();
  }

  /** Awaits a promise with the typing bubble showing. */
  async busy(promise) {
    const done = this.thinking();
    try { return await promise; } finally { done(); }
  }

  /** Part B question progress, e.g. "Question 3 of 7". */
  progress(n, total) {
    $('progress').hidden = false;
    $('progress-label').textContent = t('progress', this.lang, { n, total });
    $('progress-fill').style.width = `${Math.round((n / total) * 100)}%`;
  }

  clearButtons() { this.actions.replaceChildren(); }
  micPressed() { return isListening() ? finishListening() : this.startListening(); }
  submitText(text) { stopSpeaking(); this.bubble(text, 'user'); this.deliver({ text }); }
  /** The user's screenshot, shown as a thumbnail in their own message bubble. */
  photo(dataUrl) {
    const bubble = el('div', 'bubble bubble-photo');
    const img = el('img');
    img.src = dataUrl;
    img.alt = t('photoSent', this.lang);
    bubble.append(img);
    return this.append(messageRow('user', bubble, { lang: this.lang }));
  }

  submitImage(image) { stopSpeaking(); this.photo(image); this.deliver({ image }); }
}

export function createConvo(lang) {
  return new Convo(lang);
}
