// Runs fixtures/samples.json through a running server's /api/check and reports accuracy + latency.
// Usage: npm start (in another terminal), then: npm run eval [-- path/to/samples.json]
import { readFile } from 'node:fs/promises';

const BASE = process.env.KAVACH_URL || 'http://localhost:3000';
const file = process.argv[2] || new URL('../fixtures/samples.json', import.meta.url);
const samples = JSON.parse(await readFile(file, 'utf8'));
const CONCURRENCY = 4;

// A first-turn "question" counts as the model asking a follow-up rather than a verdict.
const outcome = (r) => (r.kind === 'verdict' ? r.verdict : r.kind);

async function runOne(s) {
  const started = Date.now();
  const res = await fetch(`${BASE}/api/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang: s.lang, history: [{ role: 'user', text: s.text }] }),
  });
  const body = await res.json();
  const got = res.ok ? outcome(body) : `http_${res.status}`;
  const expected = [s.expect].flat();
  return { id: s.id, ok: expected.includes(got), expected: expected.join('|'), got, ms: Date.now() - started, spoken: body.spoken };
}

const results = [];
for (let i = 0; i < samples.length; i += CONCURRENCY) {
  results.push(...(await Promise.all(samples.slice(i, i + CONCURRENCY).map(runOne))));
}
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id.padEnd(18)} expected=${r.expected.padEnd(15)} got=${r.got.padEnd(8)} ${r.ms}ms`);
  if (!r.ok) console.log(`      spoken: ${r.spoken}`);
}
const passed = results.filter((r) => r.ok).length;
const slowest = Math.max(...results.map((r) => r.ms));
console.log(`\n${passed}/${results.length} correct, slowest ${slowest}ms`);
process.exitCode = passed === results.length ? 0 : 1;
