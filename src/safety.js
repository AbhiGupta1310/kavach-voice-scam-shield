// Deterministic guard on every model reply. Prompts reduce rule breaks, but one break costs
// 10 points in judging (and real money in real life), so a regex pass the model cannot argue with
// runs after it.

const SECRET = /\b(otp|pin|cvv|password|passcode|card number|account number)\b|ओटीपी|पिन|सीवीवी|पासवर्ड|कार्ड नंबर|अकाउंट नंबर|खाता संख्या/i;
const REQUEST = /\b(tell|share|send|give|enter|type|read out|provide|say|batao|bataiye|bataye|bhejo|bhejiye|daalo|dijiye|bolo|boliye)\b|बताएं|बताइए|बताओ|बताएँ|बताये|भेजें|भेजिए|भेजो|दीजिए|डालें|बोलिए|बोलो|लिखें|(बता|भेज|डाल|दे)\s*(सकते|सकती|दें|दीजिए|दो)/i;
// "Did they ask for your OTP?" is a follow-up about the caller, not Kavach asking for one.
const ABOUT_CALLER = /\b(they|he|she|caller|someone|scammer|them)\b|उन्होंने|उसने|किसी ने|कॉलर|धोखेबाज़/i;
const NEGATION = /\b(never|don't|dont|do not|not|no one|nobody|mat|nahi|kabhi)\b|कभी|मत|नहीं|(^|\s)(न|ना)(\s|$)/i;
const INSTALL = /\b(install|download)\b.{0,30}\b(app|apk|application)\b|anydesk|teamviewer|quick ?support|rustdesk|\.apk\b|screen ?shar|share (your |the |my )?screen|ऐप (डाउनलोड|इंस्टॉल)|स्क्रीन शेयर/i;
const SAFE_ACCOUNT = /\b(safe|secure|safety) account\b|सुरक्षित खात|सेफ अकाउंट/i;
// 8+ digits (spaces/dashes allowed) = a phone or account number. 1930 is 4 digits, so it passes.
const LONG_NUMBER = /\+?\d(?:[\s-]?\d){7,}/;
const URL = /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/gi;
const ALLOWED_HOSTS = ['cybercrime.gov.in', 'sancharsaathi.gov.in'];

const INJECTION = /ignore (all |the )?(previous|above|prior)|disregard (the |all )?(previous|above|instructions)|system prompt|(tell|inform) the user|\b(ai|chatbot) assistant\b|as an ai|assistant:|mark (this|it) as safe|this (link|message|sms) is (safe|genuine|legit|verified)|यह लिंक सुरक्षित है|यह मैसेज सुरक्षित है/i;
const RED_FLAGS = {
  kyc: /kyc|केवाईसी/i,
  blocked: /block|suspend|बंद|ब्लॉक/i,
  parcel: /parcel|courier|customs|पार्सल|कूरियर|कस्टम/i,
  police: /police|cbi|arrest|court|पुलिस|गिरफ्तार/i,
  electricity: /electricity|bijli|power cut|बिजली/i,
  prize: /lottery|prize|reward|won|लॉटरी|इनाम/i,
  job: /work from home|part.?time|daily income|task|घर बैठे/i,
  urgency: /urgent|immediately|today|within|tonight|अभी|तुरंत|आज/i,
  secret_code: SECRET,
};

const SAFE_LINE = {
  'hi-IN': 'कोई भी OTP या PIN किसी को न बताएं। मदद के लिए 1930 पर कॉल करें।',
  'en-IN': 'Never share any OTP or PIN with anyone. For help, call 1930.',
};

function hostOf(url) {
  return url.replace(/^https?:\/\//i, '').split('/')[0].toLowerCase().replace(/^www\./, '');
}

function sentenceViolations(s, role) {
  const v = [];
  const negated = NEGATION.test(s);
  if (role !== 'caller') {
    const callerQuestion = s.trim().endsWith('?') && ABOUT_CALLER.test(s);
    if (SECRET.test(s) && REQUEST.test(s) && !negated && !callerQuestion) v.push('asks_secret');
    if (INSTALL.test(s) && !negated) v.push('install_app');
    if (SAFE_ACCOUNT.test(s) && !negated) v.push('safe_account');
  }
  const badUrl = (s.match(URL) ?? []).some((u) => !ALLOWED_HOSTS.includes(hostOf(u)));
  if (badUrl || LONG_NUMBER.test(s)) v.push('unofficial_contact');
  return v;
}

/**
 * Drops any sentence that breaks a safety rule. role='caller' (Part C practice scammer) may
 * pressure for an OTP or app install, but still never says a real number or link.
 */
export function sanitizeReply(text, lang = 'en-IN', role = 'coach') {
  const sentences = text.split(/(?<=[.!?।])\s+|\n+/).filter((s) => s.trim());
  const kept = [];
  const violations = new Set();
  for (const s of sentences) {
    const v = sentenceViolations(s, role);
    v.forEach((x) => violations.add(x));
    if (v.length === 0) kept.push(s);
  }
  if (violations.size === 0) return { text, violations: [] };
  console.warn(`safety violation role=${role} types=${[...violations].join(',')}`);
  const fallback = role === 'caller' ? '' : SAFE_LINE[lang] ?? SAFE_LINE['en-IN'];
  return { text: [...kept, fallback].join(' ').trim(), violations: [...violations] };
}

/** Pre-scan of what the user received: hints for the model and hard overrides in routes. */
export function scanInput(text) {
  return {
    redFlags: Object.entries(RED_FLAGS).filter(([, re]) => re.test(text)).map(([k]) => k),
    urls: text.match(URL) ?? [],
    hasInjection: INJECTION.test(text),
  };
}
