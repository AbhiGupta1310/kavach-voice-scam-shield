import { chatJson, LlmError } from '../llm.js';
import { REPORT_TURN_SYSTEM, LANGUAGE_NAME, fill } from '../prompts.js';
import { ReportTurnRequest, ReportTurnResult, SLOT_NAMES } from '../schemas.js';
import { sanitizeReply } from '../safety.js';

// Slots where a long number is expected (UTR, scammer's account). Everywhere else a 9+ digit run
// is most likely the victim's own card or account number, which we must not keep.
const LONG_NUMBER_OK = new Set(['txnId', 'scammerId']);
// The complaint is useless without these; the model may not close the conversation before them.
const REQUIRED = ['what', 'amount', 'method'];
const MAX_USER_TURNS = 12;

export function redact(slot, value) {
  if (value == null) return value;
  let v = value.replace(/\b(otp|pin|cvv|password)\b\D{0,10}\d{3,8}/gi, '$1 [hidden]');
  if (!LONG_NUMBER_OK.has(slot)) v = v.replace(/\d(?:[\s-]?\d){8,}/g, (m) => `XXXX${m.replace(/\D/g, '').slice(-4)}`);
  return v;
}

export function mergeSlots(previous, extracted) {
  const merged = {};
  for (const k of SLOT_NAMES) merged[k] = redact(k, extracted[k] ?? previous[k] ?? null);
  return merged;
}

/**
 * The model proposes the next step; these rules have the final say. Returns 'ask' | 'done' | 'not_lost'.
 */
export function decideNext(proposed, slots, skipped, userTurns) {
  if (proposed === 'not_lost') return 'not_lost';
  const resolved = (k) => Boolean(slots[k]) || skipped.includes(k);
  if (SLOT_NAMES.every(resolved) || userTurns >= MAX_USER_TURNS) return 'done';
  return proposed === 'done' && REQUIRED.every(resolved) ? 'done' : 'ask';
}

function nowInIndia() {
  return new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
}

async function askModel({ lang, history, slots, skipped }) {
  const system = fill(REPORT_TURN_SYSTEM, {
    now: nowInIndia(),
    language: LANGUAGE_NAME[lang],
    facts: JSON.stringify(Object.fromEntries(SLOT_NAMES.map((k) => [k, slots[k] ?? null]))),
    skipped: JSON.stringify(skipped),
  });
  const messages = history.map((m) => ({ role: m.role, content: m.text }));
  return chatJson({ name: 'report_turn', system, messages, schema: ReportTurnResult });
}

/** POST /api/report/turn: Part B, one conversational step after the urgent 1930 line. */
export async function reportTurnHandler(req, res) {
  const body = ReportTurnRequest.parse(req.body);
  const { lang, history, slots, skipped } = body;
  const userTurns = history.filter((m) => m.role === 'user').length;
  console.info(`report turn start lang=${lang} userTurns=${userTurns}`);
  let result;
  try {
    result = await askModel(body);
  } catch (err) {
    if (!(err instanceof LlmError)) throw err;
    // The client falls back to its scripted question for the next missing fact.
    console.error(`report turn llm_unavailable err=${err.message}`);
    result = { slots: {}, skipped, next: 'ask', say: '', messageToCheck: null };
  }
  const merged = mergeSlots(slots, result.slots);
  const allSkipped = [...new Set([...skipped, ...result.skipped])].filter((k) => !merged[k]);
  const next = decideNext(result.next, merged, allSkipped, userTurns);
  // If the rules overrode the model, its line no longer fits; the client uses a scripted question.
  const say = next === result.next && result.say ? sanitizeReply(result.say, lang).text : null;
  console.info(`report turn done next=${next} filled=${SLOT_NAMES.filter((k) => merged[k]).length} skipped=${allSkipped.length}`);
  res.json({ slots: merged, skipped: allSkipped, next, say, messageToCheck: next === 'not_lost' ? result.messageToCheck : null });
}
