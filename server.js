import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { checkHandler } from './src/routes/check.js';
import { reportTurnHandler } from './src/routes/report.js';
import { scenariosHandler, turnHandler, debriefHandler } from './src/routes/drill.js';
import { ttsHandler } from './src/routes/tts.js';
import { ttsAvailable } from './src/tts.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const RATE_LIMIT = 90; // model and voice requests per IP per minute (each spoken line is one request)
const hits = new Map();

// Forget old rate-limit entries so the map cannot grow without bound on a long-running server.
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of hits) if (entry.reset < now) hits.delete(ip);
}, 60_000).unref();

// Strict CSP: only our own scripts run; Google Fonts is the one outside origin (styles + fonts).
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function securityHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'microphone=(self), camera=(self), geolocation=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  next();
}

function rateLimit(req, res, next) {
  const now = Date.now();
  const entry = hits.get(req.ip);
  if (!entry || entry.reset < now) hits.set(req.ip, { count: 1, reset: now + 60_000 });
  else if (++entry.count > RATE_LIMIT) return res.status(429).json({ error: 'Too many requests, please wait a minute.' });
  next();
}

// Express 4 does not forward rejected promises to the error handler on its own.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind cloudflared / Render, so req.ip is the phone, not the proxy
app.use(securityHeaders);
app.use(express.json({ limit: '5mb' }));
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));

app.get('/healthz', (req, res) => res.json({ ok: true, model: Boolean(process.env.OPENROUTER_API_KEY), tts: ttsAvailable() }));
// Android "Share to Kavach" lands here (see manifest share_target); the page reads the shared text.
app.get('/share', (req, res) => res.sendFile(fileURLToPath(new URL('./public/index.html', import.meta.url))));
app.get('/api/drill/scenarios', scenariosHandler);
app.post('/api/tts', rateLimit, wrap(ttsHandler));
app.post('/api/check', rateLimit, wrap(checkHandler));
app.post('/api/report/turn', rateLimit, wrap(reportTurnHandler));
app.post('/api/drill/turn', rateLimit, wrap(turnHandler));
app.post('/api/drill/debrief', rateLimit, wrap(debriefHandler));

app.use((err, req, res, next) => {
  if (err instanceof ZodError) return res.status(400).json({ error: 'Invalid request', issues: err.issues });
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(`request fail path=${req.path} err=${err.stack}`);
  res.status(500).json({ error: 'Something went wrong' });
});

export default app;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.info(`kavach listening port=${port}`));
  ttsAvailable(); // start the background voice check now, so the first page load doesn't wait
}
