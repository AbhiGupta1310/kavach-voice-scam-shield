import { chatJson, LlmError } from '../llm.js';
import { DRILL_CALLER_SYSTEM, DRILL_DEBRIEF_SYSTEM, LANGUAGE_NAME, fill } from '../prompts.js';
import { DrillTurnRequest, DrillTurnResult, DebriefRequest, DebriefResult } from '../schemas.js';
import { SCENARIOS, findScenario } from '../scenarios.js';
import { sanitizeReply } from '../safety.js';
import { LINES } from '../lines.js';

export const MAX_CALLER_TURNS = 6;

function requireScenario(id) {
  const s = findScenario(id);
  if (!s) throw Object.assign(new Error('unknown scenario'), { status: 400 });
  return s;
}

/** GET /api/drill/scenarios */
export function scenariosHandler(req, res) {
  res.json(SCENARIOS.map(({ id, title, keywords }) => ({ id, title, keywords })));
}

/** POST /api/drill/turn: Part C: next practice-scammer line plus a judgement of the user's last reply. */
export async function turnHandler(req, res) {
  const { lang, scenarioId, history } = DrillTurnRequest.parse(req.body);
  const s = requireScenario(scenarioId);
  const callerTurns = history.filter((m) => m.role === 'caller').length;
  const isLast = callerTurns + 1 >= MAX_CALLER_TURNS;
  console.info(`drill turn start scenario=${s.id} callerTurns=${callerTurns}`);
  const system = fill(DRILL_CALLER_SYSTEM, {
    title: s.title['en-IN'],
    company: s.company,
    tactics: s.tactics,
    language: LANGUAGE_NAME[lang],
    lastTurn: isLast ? 'This is the last line of the call: end it with one more push and a goodbye.' : '',
  });
  const messages = history.map((m) => ({ role: m.role === 'caller' ? 'assistant' : 'user', content: m.text }));
  if (messages.length === 0) messages.push({ role: 'user', content: '(the phone rings and the person picks up: "Hello?")' });

  let result;
  try {
    result = await chatJson({ name: 'drill_turn', system, messages, schema: DrillTurnResult });
  } catch (err) {
    if (!(err instanceof LlmError)) throw err;
    console.error(`drill turn llm_unavailable err=${err.message}`);
    return res.json({ callerLine: LINES[lang].drillFallback, userRefused: false, gaveInfo: [], ended: true });
  }
  const callerLine = sanitizeReply(result.callerLine, lang, 'caller').text || LINES[lang].drillFallback;
  const ended = result.userRefused || isLast;
  console.info(`drill turn done refused=${result.userRefused} gave=${result.gaveInfo.length} ended=${ended}`);
  res.json({ ...result, callerLine, ended });
}

/** POST /api/drill/debrief: friendly feedback after the practice call. */
export async function debriefHandler(req, res) {
  const { lang, scenarioId, history, gaveInfo, ending } = DebriefRequest.parse(req.body);
  const s = requireScenario(scenarioId);
  console.info(`drill debrief start scenario=${s.id} ending=${ending} gave=${gaveInfo.length}`);
  const system = fill(DRILL_DEBRIEF_SYSTEM, {
    title: s.title['en-IN'],
    warningSigns: s.warningSigns.join('; '),
    gaveInfo: gaveInfo.length ? gaveInfo.join('; ') : 'nothing',
    ending,
    language: LANGUAGE_NAME[lang],
  });
  const transcript = history.map((m) => `${m.role === 'caller' ? 'Caller' : 'Person'}: ${m.text}`).join('\n');
  let result;
  try {
    result = await chatJson({
      name: 'drill_debrief',
      system,
      messages: [{ role: 'user', content: `<<<CALL\n${transcript}\nCALL>>>` }],
      schema: DebriefResult,
    });
  } catch (err) {
    if (!(err instanceof LlmError)) throw err;
    console.error(`drill debrief llm_unavailable err=${err.message}`);
    const f = LINES[lang].debriefFallback;
    result = { didWell: f.didWell, missedSigns: [], tip: f.tip, spoken: `${f.didWell} ${f.tip}` };
  }
  result.spoken = sanitizeReply(result.spoken, lang).text;
  console.info(`drill debrief done missed=${result.missedSigns.length}`);
  res.json(result);
}
