// Part C: "Scam drill". The model plays a pushy (made-up) scammer; the user practises saying no.
import { t } from './i18n.js';
import { api, el, cardHead } from './convo.js';

let scenariosCache;
async function getScenarios() {
  scenariosCache ??= await fetch('/api/drill/scenarios').then((r) => r.json());
  return scenariosCache;
}

function matchScenario(text, scenarios) {
  const said = text.toLowerCase();
  return scenarios.find((s) => s.keywords.some((k) => said.includes(k)));
}

async function pickScenario(ctx, scenarios) {
  const { lang } = ctx;
  ctx.buttons(scenarios.map((s) => ({ label: s.title[lang], icon: 'phone-in', value: s.id })));
  const names = scenarios.map((s, i) => `${i + 1}. ${s.title[lang]}`).join('. ');
  await ctx.say(`${t('drillPick', lang)} ${names}`);
  while (ctx.alive()) {
    const answer = await ctx.input({ auto: true });
    if (answer.action) return scenarios.find((s) => s.id === answer.action);
    const byNumber = scenarios[Number((answer.text ?? '').match(/\d/)?.[0]) - 1];
    const hit = byNumber ?? matchScenario(answer.text ?? '', scenarios);
    if (hit) return hit;
    await ctx.say(t('drillPick', lang));
  }
}

function section(cls, labelKey, lang, ...content) {
  const s = el('section', cls);
  s.append(el('span', 'label', t(labelKey, lang)), ...content);
  return s;
}

function debriefCard(d, lang) {
  const body = el('div', 'card-body');
  body.append(section('good', 'didWell', lang, el('p', null, d.didWell)));
  if (d.missedSigns.length) {
    const ul = el('ul', 'missed-list');
    d.missedSigns.forEach((s) => ul.append(el('li', null, s)));
    body.append(section('missed', 'missed', lang, ul));
  }
  body.append(section('todo', 'tip', lang, el('p', null, d.tip)));
  const c = el('div', 'debrief');
  c.append(cardHead('shield', t('debriefTitle', lang)), body);
  return c;
}

async function playCall(ctx, scenario) {
  const { lang } = ctx;
  const history = [];
  const gaveInfo = new Set();
  while (ctx.alive()) {
    const turn = await ctx.busy(api('/api/drill/turn', { lang, scenarioId: scenario.id, history }));
    turn.gaveInfo.forEach((g) => gaveInfo.add(g));
    history.push({ role: 'caller', text: turn.callerLine });
    if (!turn.ended) ctx.buttons([{ label: t('hangUp', lang), icon: 'phone-off', className: 'danger big', value: 'hangup' }]);
    await ctx.say(turn.callerLine, { voice: 'caller' }); // hang-up works mid-sentence, like a real call
    if (turn.ended) return { history, gaveInfo: [...gaveInfo], ending: turn.userRefused ? 'refused' : 'turns' };
    const answer = await ctx.input({ auto: true });
    ctx.clearButtons();
    if (answer.action === 'hangup') return { history, gaveInfo: [...gaveInfo], ending: 'hungup' };
    history.push({ role: 'user', text: answer.text });
  }
}

/** seed: a scenario id when started from a scam card on the home screen. */
export async function runDrill(ctx, seed) {
  const { lang } = ctx;
  document.getElementById('practice-banner').hidden = false;
  try {
    const scenarios = await getScenarios();
    const scenario = scenarios.find((s) => s.id === seed) ?? (await pickScenario(ctx, scenarios));
    if (!scenario) return;
    ctx.clearButtons();
    await ctx.say(t('drillStart', lang));
    const call = await playCall(ctx, scenario);
    if (!call || !ctx.alive()) return;
    const userTurns = call.history.filter((m) => m.role === 'user').length;
    if (userTurns === 0) call.history.push({ role: 'user', text: '(hung up immediately)' });
    ctx.say(t('checking', lang), { bubble: false });
    const d = await ctx.busy(api('/api/drill/debrief', { lang, scenarioId: scenario.id, ...call }));
    ctx.card(debriefCard(d, lang), d.spoken);
    ctx.buttons([{ label: t('drillAgain', lang), className: 'primary', value: 'again' }]);
    await ctx.say(d.spoken, { bubble: false });
  } catch (err) {
    console.error(err);
    await ctx.say(t('netError', lang));
    return;
  }
  const next = await ctx.input({ auto: false });
  if (ctx.alive() && next) window.dispatchEvent(new CustomEvent('kavach:start', { detail: 'drill' }));
}
