import { z } from 'zod';

export const Lang = z.enum(['hi-IN', 'en-IN']);

// ---- Part A ----
export const CheckRequest = z.object({
  lang: Lang,
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(4000) }))
    .min(1)
    .max(6),
  image: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,/)
    .max(4_000_000)
    .optional(),
});

export const CheckResult = z.object({
  kind: z.enum(['verdict', 'question', 'help', 'lost_money']),
  verdict: z.enum(['scam', 'safe', 'unsure']).nullable(),
  reason: z.string(),
  action: z.string(),
  question: z.string().nullable(),
  spoken: z.string(),
});

// ---- Part B ----
export const SLOT_NAMES = ['what', 'when', 'amount', 'method', 'scammerId', 'txnId', 'bank'];
const slotShape = Object.fromEntries(SLOT_NAMES.map((k) => [k, z.string().max(300).nullable()]));
export const ReportSlots = z.object(slotShape);

const Turns = z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(2000) }));

export const ReportTurnRequest = z.object({
  lang: Lang,
  history: Turns.min(1).max(30),
  slots: ReportSlots.partial(),
  skipped: z.array(z.enum(SLOT_NAMES)).max(SLOT_NAMES.length),
});

export const ReportTurnResult = z.object({
  slots: ReportSlots,
  skipped: z.array(z.enum(SLOT_NAMES)),
  next: z.enum(['ask', 'done', 'not_lost']),
  say: z.string(),
  messageToCheck: z.string().nullable(),
});

// ---- Part C ----
const DrillHistory = z
  .array(z.object({ role: z.enum(['caller', 'user']), text: z.string().min(1).max(1000) }))
  .max(14);

export const DrillTurnRequest = z.object({ lang: Lang, scenarioId: z.string().max(20), history: DrillHistory });

export const DrillTurnResult = z.object({
  callerLine: z.string(),
  userRefused: z.boolean(),
  gaveInfo: z.array(z.string()),
});

export const DebriefRequest = z.object({
  lang: Lang,
  scenarioId: z.string().max(20),
  history: DrillHistory.min(1),
  gaveInfo: z.array(z.string().max(100)).max(20),
  ending: z.enum(['refused', 'hungup', 'turns']),
});

export const DebriefResult = z.object({
  didWell: z.string(),
  missedSigns: z.array(z.string()),
  tip: z.string(),
  spoken: z.string(),
});
