import { z } from 'zod';
import { Lang } from '../schemas.js';
import { synthesize, ttsAvailable, TtsError } from '../tts.js';

const TtsRequest = z.object({
  text: z.string().min(1).max(1500),
  lang: Lang,
  role: z.enum(['coach', 'caller']).default('coach'),
  speed: z.enum(['slow', 'normal', 'fast']).default('normal'),
  scripted: z.boolean().default(false),
});

/** POST /api/tts: WAV of the text in a natural voice. 503/502 tell the client to use the phone's voice. */
export async function ttsHandler(req, res) {
  const body = TtsRequest.parse(req.body);
  if (!ttsAvailable()) return res.status(503).json({ error: 'tts_unavailable' });
  try {
    const audio = await synthesize(body);
    res.set({ 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' }).send(audio);
  } catch (err) {
    if (!(err instanceof TtsError)) throw err;
    console.error(`tts fail err=${err.message}`);
    res.status(502).json({ error: 'tts_failed' });
  }
}
