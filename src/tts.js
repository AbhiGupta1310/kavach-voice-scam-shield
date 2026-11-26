// Optional natural voice through OpenRouter (openai/gpt-audio-mini). Off unless KAVACH_NATURAL_VOICE=on,
// because OpenRouter refuses this model while the account enforces Zero Data Retention; by default the
// phone's own voice speaks. When on, we probe once and re-check every few minutes instead of making
// every spoken line wait for a refusal.
const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const MODEL = process.env.OPENROUTER_TTS_MODEL || 'openai/gpt-audio-mini';
const TIMEOUT_MS = 9000;
const RECHECK_MS = 10 * 60_000;
const CACHE_MAX = 200;
const SAMPLE_RATE = 24000; // OpenAI streams pcm16 at 24 kHz mono

export const VOICES = { coach: 'shimmer', caller: 'ash' };
const STYLE = {
  slow: 'very slowly and clearly',
  normal: 'slowly and clearly',
  fast: 'at a natural pace',
};
// An audio model is still a language model: it must read, not answer. The transcript check below
// catches the rare case where it says something else, which would bypass our text safety filter.
const READ_ALOUD = (lang, role, speed) => `You are a text-to-speech voice, not an assistant. Read the user's text aloud exactly as written, word for word, in ${lang === 'hi-IN' ? 'Hindi with a natural Indian accent' : 'Indian English'}, ${STYLE[speed]}, in a ${role === 'caller' ? 'brisk, pushy phone-caller' : 'warm, calm and kind'} tone. Do not add, answer, translate or change anything.`;

export class TtsError extends Error {}

const cache = new Map(); // scripted app lines only; model replies may contain personal details
let available = false;
let checkedAt = 0;

function wav(pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function readStream(res) {
  const chunks = [];
  let transcript = '';
  let buffered = '';
  const decoder = new TextDecoder();
  for await (const part of res.body) {
    buffered += decoder.decode(part, { stream: true });
    let nl;
    while ((nl = buffered.indexOf('\n')) >= 0) {
      const line = buffered.slice(0, nl).trim();
      buffered = buffered.slice(nl + 1);
      if (!line.startsWith('data:') || line.endsWith('[DONE]')) continue;
      const audio = JSON.parse(line.slice(5)).choices?.[0]?.delta?.audio;
      if (audio?.data) chunks.push(Buffer.from(audio.data, 'base64'));
      if (audio?.transcript) transcript += audio.transcript;
    }
  }
  return { pcm: Buffer.concat(chunks), transcript };
}

const words = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);

/** Share of the requested words that were actually spoken. */
export function spokenOverlap(text, transcript) {
  const said = new Set(words(transcript));
  const wanted = words(text);
  return wanted.length ? wanted.filter((w) => said.has(w)).length / wanted.length : 1;
}

async function callModel({ text, lang, role, speed }) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Kavach' },
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      modalities: ['text', 'audio'],
      audio: { voice: VOICES[role], format: 'pcm16' },
      messages: [{ role: 'system', content: READ_ALOUD(lang, role, speed) }, { role: 'user', content: text }],
    }),
  });
  if (!res.ok) throw new TtsError(`openrouter status ${res.status}`);
  const { pcm, transcript } = await readStream(res);
  if (pcm.length === 0) throw new TtsError('no audio returned');
  // Below 0.6 the model said something other than our (safety-filtered) text: never play that.
  if (transcript && spokenOverlap(text, transcript) < 0.6) throw new TtsError('spoken text did not match');
  return wav(pcm);
}

let probing = null;

async function probe() {
  try {
    await callModel({ text: 'OK', lang: 'en-IN', role: 'coach', speed: 'normal' });
    available = true;
  } catch (err) {
    console.warn(`tts unavailable err=${err.message} (if 404: OpenRouter Zero Data Retention blocks ${MODEL})`);
    available = false;
  } finally {
    checkedAt = Date.now();
    probing = null;
  }
}

/**
 * Whether OpenRouter currently lets this account use the voice model. Never waits: it returns the
 * last known answer and refreshes in the background every few minutes.
 */
export function ttsAvailable() {
  if (!process.env.OPENROUTER_API_KEY || process.env.KAVACH_NATURAL_VOICE !== 'on') return false;
  if (!probing && Date.now() - checkedAt > RECHECK_MS) probing = probe();
  return available === true;
}

/** WAV bytes for text. Throws TtsError on any failure so the client falls back to the phone voice. */
export async function synthesize({ text, lang, role, speed, scripted }) {
  const key = `${lang}|${role}|${speed}|${text}`;
  if (scripted && cache.has(key)) return cache.get(key);
  const started = Date.now();
  let audio;
  try {
    audio = await callModel({ text, lang, role, speed });
  } catch (err) {
    throw err instanceof TtsError ? err : new TtsError(err.message);
  }
  console.info(`tts ok lang=${lang} role=${role} chars=${text.length} ms=${Date.now() - started}`);
  if (scripted) {
    cache.set(key, audio);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  }
  return audio;
}
