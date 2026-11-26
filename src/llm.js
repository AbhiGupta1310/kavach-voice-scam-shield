import OpenAI from 'openai';
import { z } from 'zod';

const DEFAULT_MODEL = 'google/gemini-3.1-flash-lite';
const FALLBACK_MODEL = 'anthropic/claude-haiku-5.5';
// 8s per attempt keeps the worst case (primary + fallback) under the spec's 20s answer budget.
const TIMEOUT_MS = 8000;

export class LlmError extends Error {}

let client;
function getClient() {
  if (!process.env.OPENROUTER_API_KEY) throw new LlmError('OPENROUTER_API_KEY is not set');
  client ??= new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY,
    timeout: TIMEOUT_MS,
    maxRetries: 0,
    defaultHeaders: { 'X-Title': 'Kavach' },
  });
  return client;
}

function jsonSchemaFor(schema) {
  const { $schema, ...rest } = z.toJSONSchema(schema);
  return rest;
}

// Some models wrap JSON in ```json fences even in structured-output mode.
function parseJson(content) {
  return JSON.parse(content.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
}

async function callOnce(model, { name, system, messages, schema }) {
  const started = Date.now();
  const res = await getClient().chat.completions.create({
    model,
    temperature: 0.2,
    messages: [{ role: 'system', content: system }, ...messages],
    response_format: {
      type: 'json_schema',
      json_schema: { name, strict: true, schema: jsonSchemaFor(schema) },
    },
  });
  const out = schema.parse(parseJson(res.choices[0].message.content ?? ''));
  console.info(`llm ok name=${name} model=${model} ms=${Date.now() - started}`);
  return out;
}

async function callModel(opts) {
  const models = [
    process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
    process.env.OPENROUTER_FALLBACK_MODEL || FALLBACK_MODEL,
  ];
  for (const model of models) {
    try {
      return await callOnce(model, opts);
    } catch (err) {
      if (err instanceof LlmError) throw err;
      console.error(`llm fail name=${opts.name} model=${model} err=${err.message}`);
    }
  }
  throw new LlmError(`all models failed for ${opts.name}`);
}

let impl = callModel;

/** Test seam: swap the model call for a stub. Pass nothing to restore. */
export function setLlm(fn) {
  impl = fn ?? callModel;
}

/**
 * One structured-output call. messages use OpenAI chat format (content may include image_url parts).
 * Returns the zod-parsed object or throws LlmError.
 */
export function chatJson(opts) {
  return impl(opts);
}
