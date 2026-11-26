// Part B: "I've just been scammed". Urgent steps first (scripted, no network), then one question
// at a time, then a complaint the user can read out on the 1930 call or share.
import { t } from './i18n.js';
import { api, el, cardHead } from './convo.js';
import { buildSummary, summaryParts, SUMMARY_FIELDS } from './summary.js';
import { loadSettings, primaryFamily } from './settings.js';

const MAX_TURNS = 12;

/** First fact that is neither known nor skipped (for the scripted fallback question). */
function firstOpen(state) {
  return SUMMARY_FIELDS.find((k) => !state.slots[k] && !state.skipped.includes(k)) ?? null;
}

function showProgress(ctx, state) {
  const done = SUMMARY_FIELDS.filter((k) => state.slots[k] || state.skipped.includes(k)).length;
  ctx.progress(Math.min(done + 1, SUMMARY_FIELDS.length), SUMMARY_FIELDS.length);
}

/**
 * One conversational step: the server's model reads the whole conversation and decides what to say.
 * If the model is unreachable, keep the user's words for the fact we last asked about and continue
 * with scripted questions, so the complaint still gets made.
 */
async function nextTurn(ctx, state, askedSlot, text) {
  try {
    const res = await ctx.busy(api('/api/report/turn', {
      lang: ctx.lang, history: state.history, slots: state.slots, skipped: state.skipped,
    }));
    state.slots = res.slots;
    state.skipped = res.skipped;
    return res;
  } catch (err) {
    console.error('report turn failed, using scripted questions', err);
    if (askedSlot) state.slots[askedSlot] = text;
    return { next: firstOpen(state) ? 'ask' : 'done', say: null };
  }
}

/** Talks with the user until the complaint facts are collected. Returns false if it handed off. */
async function converse(ctx, state, seed) {
  let pendingAnswer = seed ? { text: seed } : null;
  let askedSlot = null;
  for (let turn = 0; turn < MAX_TURNS && ctx.alive(); turn++) {
    const answer = pendingAnswer ?? (await ctx.input({ auto: true }));
    pendingAnswer = null;
    if (!answer.text) continue;
    state.history.push({ role: 'user', text: answer.text });
    const res = await nextTurn(ctx, state, askedSlot, answer.text);
    if (!ctx.alive()) return false;
    if (res.next === 'not_lost') {
      // No money gone: reassure, then check the message or call they described.
      await ctx.say(res.say);
      const message = res.messageToCheck || state.history.filter((m) => m.role === 'user').map((m) => m.text).join('\n');
      window.dispatchEvent(new CustomEvent('kavach:start', { detail: { part: 'check', seed: message, note: res.say } }));
      return false;
    }
    if (res.next === 'done') {
      if (res.say) await ctx.say(res.say);
      return true;
    }
    askedSlot = res.say ? null : firstOpen(state);
    const line = res.say || t(`q_${askedSlot}`, ctx.lang);
    state.history.push({ role: 'assistant', text: line });
    showProgress(ctx, state);
    await ctx.say(line);
  }
  return ctx.alive();
}

async function share(text, settings) {
  const primary = primaryFamily(settings);
  if (primary) {
    window.open(`https://wa.me/91${primary.phone}?text=${encodeURIComponent(text)}`, '_blank');
    return;
  }
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
}

function complaintCard(slots, lang) {
  const { title, rows, footer } = summaryParts(slots, lang);
  const dl = el('dl');
  for (const r of rows) {
    const row = el('div', 'row');
    row.append(el('dt', null, r.label), el('dd', r.missing ? 'missing' : null, r.value));
    dl.append(row);
  }
  const body = el('div', 'card-body');
  body.append(dl, el('p', 'foot', footer));
  const c = el('div', 'complaint');
  c.append(cardHead('shield', title), body);
  return c;
}

function finishButtons(ctx, text) {
  const { lang } = ctx;
  const settings = loadSettings();
  const primary = primaryFamily(settings);
  const shareLabel = primary ? t('sendFamily', lang, { name: primary.name }) : t('shareFamily', lang);
  ctx.buttons([
    { label: shareLabel, icon: 'share', className: 'primary', onClick: () => share(text, settings) },
    { label: t('call1930', lang), icon: 'phone', className: 'danger', href: 'tel:1930' },
    { label: t('openPortal', lang), icon: 'external', href: 'https://cybercrime.gov.in', external: true },
  ]);
}

/** seed: what the user already said on the home screen; it is their first answer. */
export async function runReport(ctx, seed) {
  const { lang } = ctx;
  document.getElementById('sticky-1930').hidden = false;
  if (seed) ctx.bubble(seed, 'user');
  // Spoken before anything else, with no network call, so it lands in the first seconds.
  await ctx.say(t('urgent', lang));
  const state = { slots: {}, skipped: [], history: [{ role: 'assistant', text: t('reportAsk', lang) }] };
  if (!seed) await ctx.say(t('reportAsk', lang));
  if (!(await converse(ctx, state, seed)) || !ctx.alive()) return;
  document.getElementById('progress').hidden = true;

  const text = buildSummary(state.slots, lang);
  ctx.card(complaintCard(state.slots, lang), text.replace(/\n+/g, '. '));
  finishButtons(ctx, text);
  await ctx.say(t('summaryReady', lang));
  await ctx.say(text.replace(/\n+/g, '. '), { bubble: false });
}
