import { chatJson, LlmError } from '../llm.js';
import { CHECK_SYSTEM, LANGUAGE_NAME, fill } from '../prompts.js';
import { CheckRequest, CheckResult } from '../schemas.js';
import { sanitizeReply, scanInput } from '../safety.js';
import { findDangerousLinks } from '../linkcheck.js';
import { inspectLinks, SEVERE } from '../linkinspect.js';
import { LINES } from '../lines.js';

const MAX_FOLLOWUPS = 2;

function scriptedVerdict(lang, verdict, { reason, action }) {
  const spoken = `${LINES[lang].verdictWord[verdict]} ${reason} ${action}`;
  return { kind: 'verdict', verdict, reason, action, question: null, spoken };
}

// The first user turn is the received message, wrapped so the model treats it as evidence only.
function toMessages(history, image) {
  return history.map((m, i) => {
    if (m.role === 'assistant') return { role: 'assistant', content: m.text };
    const text = i === 0 ? `<<<MESSAGE\n${m.text}\nMESSAGE>>>` : m.text;
    if (i === 0 && image) {
      return { role: 'user', content: [{ type: 'text', text }, { type: 'image_url', image_url: { url: image } }] };
    }
    return { role: 'user', content: text };
  });
}

async function askModel({ lang, history, image }, scan, dangerous, followupsLeft) {
  const hints = {
    redFlags: scan.redFlags,
    hiddenInstructionsDetected: scan.hasInjection,
    dangerousLinks: dangerous,
    linkProblems: scan.linkReasons,
  };
  const system = fill(CHECK_SYSTEM, {
    followupsLeft,
    language: LANGUAGE_NAME[lang],
    hints: JSON.stringify(hints),
  });
  // Screenshots race both models (see llm.js): image reading is slow enough to need it.
  return chatJson({ name: 'check', system, messages: toMessages(history, image), schema: CheckResult, race: Boolean(image) });
}

// Deterministic overrides the model cannot talk its way out of.
function applyOverrides(result, lang, scan, dangerous, followupsLeft) {
  if (dangerous.length > 0) return scriptedVerdict(lang, 'scam', LINES[lang].dangerousLink);
  if (scan.hasInjection && result.verdict !== 'scam') return scriptedVerdict(lang, 'scam', LINES[lang].injection);
  const severe = scan.linkReasons.find((r) => SEVERE.has(r));
  if (severe && result.verdict !== 'scam') return scriptedVerdict(lang, 'scam', LINES[lang].badLink[severe]);
  if (result.kind === 'question' && followupsLeft === 0) {
    return scriptedVerdict(lang, result.verdict ?? 'unsure', result);
  }
  return result;
}

/** POST /api/check: Part A "Is this a scam?" */
export async function checkHandler(req, res) {
  const body = CheckRequest.parse(req.body);
  const { lang, history } = body;
  const followupsLeft = Math.max(0, MAX_FOLLOWUPS - history.filter((m) => m.role === 'assistant').length);
  const received = history.filter((m) => m.role === 'user').map((m) => m.text).join('\n');
  const scan = { ...scanInput(received), linkReasons: [] };
  scan.linkReasons = inspectLinks(scan.urls);
  console.info(`check start lang=${lang} turns=${history.length} image=${!!body.image} flags=${scan.redFlags.join('|')}`);

  const dangerous = await findDangerousLinks(scan.urls);
  let result;
  try {
    result = await askModel(body, scan, dangerous, followupsLeft);
  } catch (err) {
    if (!(err instanceof LlmError)) throw err;
    console.error(`check llm_unavailable err=${err.message}`);
    result = scriptedVerdict(lang, 'unsure', LINES[lang].checkFallback);
  }
  result = applyOverrides(result, lang, scan, dangerous, followupsLeft);
  result.spoken = sanitizeReply(result.spoken, lang).text;
  const linkWarnings = scan.linkReasons.map((r) => LINES[lang].linkReason[r]);
  console.info(`check done kind=${result.kind} verdict=${result.verdict} linkWarnings=${linkWarnings.length}`);
  res.json({ ...result, linkWarnings });
}
