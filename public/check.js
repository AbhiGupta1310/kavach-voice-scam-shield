// Part A: "Is this a scam?"
import { t } from './i18n.js';
import { api, el, cardHead } from './convo.js';
import { loadSettings, hasFamily, primaryFamily } from './settings.js';

const VERDICT = {
  scam: { key: 'verdictScam', cls: 'scam', icon: 'alert' },
  safe: { key: 'verdictSafe', cls: 'safe', icon: 'shield' },
  unsure: { key: 'verdictUnsure', cls: 'unsure', icon: 'help' },
  help: { key: 'verdictHelp', cls: 'help', icon: 'lifebuoy' },
};

function verdictCard(res, lang) {
  const v = VERDICT[res.kind === 'help' ? 'help' : res.verdict ?? 'unsure'];
  const body = el('div', 'card-body');
  body.append(el('span', 'label', t('reasonLabel', lang)), el('p', null, res.reason));
  if (res.linkWarnings?.length) {
    const ul = el('ul', 'link-warnings');
    res.linkWarnings.forEach((w) => ul.append(el('li', null, w)));
    body.append(el('span', 'label', t('linkCheck', lang)), ul);
  }
  const todo = el('div', 'todo');
  todo.append(el('span', 'label', t('whatToDo', lang)), el('p', null, res.action));
  body.append(todo);
  const c = el('div', `verdict ${v.cls}`);
  c.append(cardHead(v.icon, t(v.key, lang)), body);
  return c;
}

/** Sends the conversation to the server; returns the reply, or null after telling the user. */
async function ask(ctx, history, image) {
  ctx.say(t('checking', ctx.lang), { bubble: false }); // instant, while the model thinks
  try {
    return await ctx.busy(api('/api/check', { lang: ctx.lang, history, image }));
  } catch (err) {
    console.error(err);
    await ctx.say(t('netError', ctx.lang));
    return null;
  }
}

/** A call button for each saved family member, and a WhatsApp alert to the first one added. */
function familyButtons(res, received, lang, settings) {
  const primary = primaryFamily(settings);
  const alert = t('familyAlert', lang, { name: primary.name, reason: res.reason, message: received.slice(0, 300) });
  return [
    ...settings.family.map((m) => ({ label: t('callFamily', lang, { name: m.name }), icon: 'phone', href: `tel:+91${m.phone}` })),
    { label: t('tellFamily', lang, { name: primary.name }), icon: 'share', href: `https://wa.me/91${primary.phone}?text=${encodeURIComponent(alert)}`, external: true },
  ];
}

async function showVerdict(ctx, res, received) {
  const { lang } = ctx;
  const settings = loadSettings();
  const worried = res.verdict === 'scam' || res.verdict === 'unsure';
  const withFamily = worried && hasFamily(settings);
  document.getElementById('photo-label').hidden = true;
  ctx.card(verdictCard(res, lang), res.spoken);
  if (res.verdict === 'scam') navigator.vibrate?.([80, 60, 80]);
  ctx.buttons([
    ...(withFamily ? familyButtons(res, received, lang, settings) : []),
    { label: t('checkAnother', lang), className: 'primary', value: 'again' },
  ]);
  await ctx.say(res.spoken, { bubble: false });
  if (withFamily) await ctx.say(t('askFamily', lang, { name: primaryFamily(settings).name }), { bubble: false });
}

/** seed: text the user already gave (home box, share), or { image } for a screenshot from home. */
export async function runCheck(ctx, seed) {
  const { lang } = ctx;
  const history = [];
  let image;
  let first = null;
  document.getElementById('photo-label').hidden = false;
  if (seed?.image) {
    first = { image: seed.image };
    ctx.photo(seed.image);
  } else if (seed) {
    first = { text: seed };
    ctx.bubble(seed, 'user');
  } else {
    await ctx.say(t('checkIntro', lang));
  }

  while (ctx.alive()) {
    const answer = first ?? (await ctx.input({ auto: true }));
    first = null;
    if (answer.image) image = answer.image;
    history.push({ role: 'user', text: answer.text || '(screenshot attached)' });
    const res = await ask(ctx, history, image);
    if (!ctx.alive()) return;
    if (!res) { history.pop(); continue; }
    history.push({ role: 'assistant', text: res.spoken });
    if (res.kind === 'lost_money') {
      window.dispatchEvent(new CustomEvent('kavach:start', { detail: { part: 'report', seed: history[0].text } }));
      return;
    }
    if (res.kind === 'question') {
      await ctx.say(res.spoken);
      continue;
    }
    await showVerdict(ctx, res, history[0].text);
    break;
  }
  if (!ctx.alive()) return;
  const next = await ctx.input({ auto: false });
  if (ctx.alive() && next) window.dispatchEvent(new CustomEvent('kavach:start', { detail: 'check' }));
}
