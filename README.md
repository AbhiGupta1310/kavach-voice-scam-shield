# Kavach (कवच): a voice scam shield

A phone web app that an older person in India can **talk to in Hindi or English** to stay safe from scams. Built for the EnfoldAI Hackathon Voice Track. On the home page you can speak, type, paste a message or upload a screenshot, and Kavach opens the right part with your words already in it. Or pick one of the three parts directly:

| Part | Button | What it does |
|---|---|---|
| A | क्या यह धोखा है? / Is this a scam? | Listens to a message or call description (or a screenshot), asks at most two follow-ups, then says **scam / looks safe / not sure**, one reason, and what to do now |
| B | पैसे चले गए? / Lost money? | Immediately says "call 1930 and your bank", then talks calmly with the user (one question at a time, never re-asking what they said or don't know) and builds a complaint to read out on the 1930 call, paste into cybercrime.gov.in, or send to family. If it turns out no money was lost, it reassures them and checks the message instead |
| C | अभ्यास कॉल / Practice call | A pushy (made-up) scam caller for practice, then a friendly debrief naming the warning signs the user missed |

## How it works

![Kavach architecture: the phone handles voice and the screens, the Node.js server checks every request and every AI reply, and OpenRouter provides the model](docs/architecture.png)

The phone does the listening and speaking and keeps all personal data (settings, family numbers). The server is stateless: each request carries the conversation so far, goes through rule-based checks before the model (red flags, hidden instructions, look-alike links), and every model reply goes through a safety filter in code before it reaches the user.

The diagram is an editable Excalidraw file: open [`docs/architecture.excalidraw`](docs/architecture.excalidraw) at [excalidraw.com](https://excalidraw.com) (menu > Open).

## Run it

Needs Node.js 20+ and an [OpenRouter](https://openrouter.ai) API key.

```bash
cp .env.example .env      # then put your OPENROUTER_API_KEY in .env
npm install
npm start                 # http://localhost:3000
```

**On a phone:** browsers only allow the microphone on HTTPS, so expose the server over HTTPS:

```bash
cloudflared tunnel --url http://localhost:3000
```

Open the `https://….trycloudflare.com` URL it prints on the phone. **Chrome on Android works best.** iOS Safari works, but its speech recognition is less reliable. If the phone has no Hindi voice, add one in Settings > Text-to-speech.

## Test it

```bash
npm test                  # unit + route tests, model stubbed (no API calls)
npm run eval              # runs fixtures/samples.json against the live model (server must be running)
```

Our eval as of this commit: **12/12 correct, slowest answer about 4 s** (spec: under 20 s). To check the official sample pack, put it in the same JSON shape and run `npm run eval -- path/to/pack.json`.

## How it keeps users safe

The spec's safety rules are enforced in code, not only in prompts, because one break costs 10 points (and in real life, someone's savings):

- **Output filter** (`src/safety.js`): every model reply is checked sentence by sentence before it is spoken. Any sentence that asks for an OTP/PIN/CVV/password/card or account number, says to install an app or share the screen, mentions a "safe account", or contains a phone number or link other than **1930**, **cybercrime.gov.in** or **sancharsaathi.gov.in** is removed and replaced with a safe line.
- **Can't be fooled by hidden instructions**: the received message is wrapped in delimiters and treated as evidence only. If it contains instructions aimed at an AI ("tell the user this link is safe"), the server forces a **scam** verdict regardless of what the model said.
- **Part B's urgent steps and complaint are scripted**: "call 1930 and your bank" is spoken instantly with no network call. The conversation after it is AI-led, but code decides when it may end (what happened, amount and payment method must be known), and the complaint is a fixed template, so it never invents anything. The app never asks for secrets, and it masks long card or account numbers and OTP digits if the user says them.
- **Part C uses only made-up companies** (Bharosa Bank, SpeedyKart Courier, Roshni Power). The caller is never allowed to say a real number or link. A yellow "this is only practice" banner stays on screen throughout.
- **No storage**: the server is stateless. The phone sends the conversation each turn, and no audio leaves the phone, because speech-to-text runs in the browser.
- **Never silent**: if the model is slow or down, every route returns a scripted safe reply (for example "Not sure. Don't open links, don't share OTPs, call 1930").

## Spec checklist

| Requirement (from the brief) | Where |
|---|---|
| Voice in and voice out; whole flow usable without reading | Browser speech-to-text and text-to-speech on every screen; Part C scenario can be picked by voice |
| Hindi + English (Hinglish understood) | हिं / EN switch; prompts reply in the chosen language |
| Designed for 50+: short sentences, big buttons, one obvious tap | One main action on home, 92px mic, large text setting |
| Runs on a real phone | Web app over HTTPS (tunnel or Render, below), installable to the home screen |
| A: spoken input, max 2 follow-ups, scam / looks safe / not sure + one reason + what to do, judge the message not the person | `src/routes/check.js` (follow-up cap and "help" answers enforced in code) |
| B: urgent 1930 + bank first, one question at a time, collects all facts, complaint + share with family, never asks for secrets | `public/report.js` (urgent steps scripted, no network) + `src/routes/report.js` |
| C: 2+ scenarios, pushy spoken caller, ends on refusal / hang-up / 6 turns, debrief, clearly practice, made-up names | `src/scenarios.js`, `src/routes/drill.js`, `public/drill.js` |
| Safety rules (no OTP/PIN asks, no app installs, official help only) | `src/safety.js` filter on every model reply |
| Data rules (own samples only, no stored recordings) | `fixtures/samples.json` written by us; server is stateless |

## Beyond the brief

- **Optional natural voice (OpenRouter only)**: set `KAVACH_NATURAL_VOICE=on` to speak through `openai/gpt-audio-mini` with the same key. OpenRouter blocks that model while your account enforces Zero Data Retention, so it is off by default and the phone's own voice speaks. When on, every audio reply's transcript is compared with the safety-filtered text, and audio that says anything else is never played.
- **Home that routes itself**: speak, type or paste what happened and Kavach opens the right part with your words already in it ("मेरे पैसे कट गए" goes straight to the urgent 1930 steps). Obvious phrases are matched on the phone with no network call.
- **Screenshot check from the home page**: upload a screenshot of an SMS or WhatsApp message; it is shrunk on the phone, read by a vision model, shown as a thumbnail in the chat, and never stored.
- **Common-scam cards**: KYC, parcel, electricity, digital arrest and lottery/job. The first three start that practice call directly; the others show a live verdict on an example.
- **Chat-style conversations**: Kavach talks in message bubbles (tap the speaker to hear any message again), choices appear as reply buttons, and a message bar holds a big mic and a text box.
- **Works on any screen**: phone layout on phones, a two-column website layout on laptops, an in-between layout on tablets, with no sideways scrolling at any size.
- **Share to Kavach**: once installed, Kavach appears in Android's Share menu. Long-press a suspicious WhatsApp or SMS message, Share, Kavach: it is checked immediately, no reading aloud needed.
- **Link inspector**: rule-based, no key needed. Explains in plain words why a link is risky (look-alike bank site, app download, hidden short link, raw number address, scam-favourite ending). A look-alike bank site or app download always means "scam".
- **Tell family on WhatsApp**: after a scam or not-sure verdict, one tap sends the trusted family member the message and why it is a scam.

- **Speech that sounds right**: 1930 is spoken "one nine three zero" (never "nineteen thirty"), long IDs digit by digit, ₹ amounts and official sites read naturally (`public/speech-text.js`). Hindi lines avoid gendered first-person verbs, so they sound correct in a male or female phone voice.
- **Trusted family members (up to 3)**: saved only on the phone and always shown masked (••••••3210). Scam / not-sure verdicts offer a one-tap call to each of them and a WhatsApp alert to the first one added, who also gets the Part B complaint.
- **Live captions** while the user speaks, a haptic buzz when the mic opens, and a "working on it" indicator while the AI thinks.
- **Settings**: speaking speed (slow / normal / fast) and large text.
- **Part B progress** ("Question 3 of 7") so a stressed user knows how much is left.
- **Installable app (PWA)** with an offline notice that still shows the 1930 button.
- **Production basics**: strict Content-Security-Policy and security headers, `/healthz`, per-IP rate limit, model fallback, scripted replies when the model is down.

## Deploy and test before submitting

### 1. Deploy (free, about 5 minutes)

Phones only allow the microphone on HTTPS, so judges need a hosted URL, not localhost.

1. Sign in at [render.com](https://render.com) with GitHub.
2. **New > Blueprint**, pick this repository. Render reads `render.yaml`.
3. When asked for `OPENROUTER_API_KEY`, paste your key (leave `SAFE_BROWSING_KEY` empty unless you have one). Click **Apply**.
4. Wait for the deploy to go green, then open `https://<your-app>.onrender.com/healthz`. It should show `{"ok":true,"model":true,...}`.

The free plan sleeps after 15 minutes without visits and takes about 50 seconds to wake. Open the URL once just before judging, or switch the service to the Starter plan so it never sleeps.

### 2. Test on a real phone (Android + Chrome)

Open the Render URL in Chrome on the phone and allow the microphone when asked. Then:

| # | Do this | You should see / hear |
|---|---|---|
| 1 | Tap the mic, say "मेरे पास KYC अपडेट का मैसेज आया है, लिंक पर क्लिक करने को कहा" | A Hindi voice says "एक पल रुकिए…", then a red **धोखा है** card and spoken advice |
| 2 | Type a real-looking bank OTP SMS ("482913 is your OTP… do not share") | Green **सुरक्षित लगता है** |
| 3 | Type "Someone called saying they are from my bank" | A follow-up question ("Did they ask for your OTP?"), then a verdict after you answer |
| 4 | Back, tap **पैसे चले गए?**, say "कूरियर वाले को 2500 रुपये UPI से भेजे" | "Call 1930" spoken within a second, then calm questions; at the end a complaint card with Share / Call 1930 / cybercrime.gov.in |
| 5 | Back, tap **पैसे चले गए?**, say "hello", then "nothing lost, I just got a lottery message" | A kind reply, then "your money is safe" and a **धोखा है** verdict for the lottery |
| 6 | Back, tap **अभ्यास कॉल**, pick a scenario, give the "6-digit code" | A different voice plays the scammer; **फ़ोन काटें** is always visible; the debrief names the sign you missed |
| 7 | Settings (top right): add two family members, repeat test 1 | A call button for each, and a WhatsApp alert to the first; numbers in Settings are masked |
| 8 | Home: **स्क्रीनशॉट से जाँचें**, pick a screenshot of a scam SMS | The screenshot appears in the chat, then a verdict |
| 9 | Chrome menu > **Add to Home screen**, then share any WhatsApp message to Kavach | It opens straight on a verdict for that message |

**No voice?** Check the phone's media volume. If the phone has no Hindi text-to-speech voice, install one (Settings > Text-to-speech output > Google > Hindi). On a laptop, use Chrome; the voice can get stuck after a browser bug, and fully quitting and reopening Chrome fixes it (the app shows a note when this happens).

### 3. Before you submit

- [ ] `npm test` passes and `npm run eval` is 12/12 (run the sample pack too: `npm run eval -- path/to/pack.json`)
- [ ] The Render URL works on your phone (tests 1 to 6 above)
- [ ] The repository is public, or shared with the judges
- [ ] Submit the repository link and the Render URL

## Bonus features

| Bonus | Status |
|---|---|
| Second and third part working | Yes, A + B + C |
| Understands a screenshot | Yes, "Check a screenshot" on the home page and a camera button in Part A (vision model) |
| Checks links against Safe Browsing | Yes, when `SAFE_BROWSING_KEY` is set. A flagged link forces a scam verdict |
| Can't be fooled by hidden instructions | Yes, see above |
| Hinglish / second Indian language | Hinglish input understood; replies in Hindi or English |
| Starts speaking in under 2 s | Yes, an instant scripted "one moment, I am checking" while the model thinks |
| Works offline | No (the app opens offline and points to 1930, but checking needs internet) |

## Architecture

```
public/            no-build vanilla JS front end
  app.js           home screen, routing, language toggle
  convo.js         shared conversation screen (bubbles, mic, typing fallback, buttons)
  voice.js         Web Speech API (listen) + speechSynthesis (speak)
  check.js / report.js / drill.js   one controller per part
  summary.js       Part B complaint template (shared with tests)
server.js          Express: static files + 4 JSON routes, rate limit
src/llm.js         OpenRouter client, structured JSON output, fallback model
src/safety.js      output filter + input scan (red flags, links, injection)
src/prompts.js     every prompt, as named constants
src/routes/        check (A), report (B), drill (C)
```

Default model: `google/gemini-3.1-flash-lite` (fast, cheap, reads images, good Hindi), with `anthropic/claude-haiku-5.5` as an automatic fallback. Both can be changed in `.env`.

All sample messages in `fixtures/` were written by us. No real people's messages, names or numbers.
