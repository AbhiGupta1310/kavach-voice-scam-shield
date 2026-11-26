// Rewrites text so a text-to-speech voice reads it the way a person would say it aloud.
// Screen text stays unchanged; only what is spoken goes through here. Shared with the tests.
const DIGITS = {
  'hi-IN': ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
  'en-IN': ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
};
const SITES = {
  'hi-IN': { 'cybercrime.gov.in': 'साइबर क्राइम डॉट जी ओ वी डॉट इन', 'sancharsaathi.gov.in': 'संचार साथी डॉट जी ओ वी डॉट इन' },
  'en-IN': { 'cybercrime.gov.in': 'cybercrime dot gov dot in', 'sancharsaathi.gov.in': 'sanchar saathi dot gov dot in' },
};
const RUPEES = { 'hi-IN': 'रुपये', 'en-IN': 'rupees' };

const spellDigits = (num, lang) => [...num].map((d) => DIGITS[lang][Number(d)]).join(' ');

export function toSpeech(text, lang) {
  const L = DIGITS[lang] ? lang : 'en-IN';
  let out = text;
  for (const [site, spoken] of Object.entries(SITES[L])) out = out.split(site).join(spoken);
  // Helpline numbers must be heard digit by digit ("one nine three zero"), never as a year.
  out = out.replace(/(?<!\d)1930(?!\d)/g, spellDigits('1930', L));
  // Long IDs (UTR, phone, reference numbers) are read digit by digit, not as huge amounts.
  out = out.replace(/\d{5,}/g, (m) => spellDigits(m, L));
  // "₹2,500" -> "2,500 rupees" so the amount and unit come out in spoken order.
  out = out.replace(/₹\s?([\d,]+(?:\.\d+)?)/g, `$1 ${RUPEES[L]}`);
  return out;
}
