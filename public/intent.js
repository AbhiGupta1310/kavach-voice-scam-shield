// Obvious phrases on the home screen open the right part instantly, with no network call.
// Money-lost is checked first: sending a victim to the wrong place costs them time they don't have.
// Anything else goes to the scam check, whose model also answers "lost_money" when it applies.
const QUICK = [
  ['report', /पैसे (चले|कट|निकल) गए|पैसे भेज दिए|ठग लिया|धोखा हो गया|OTP (बता|दे) दिया|paise (chale|kat) gaye|bhej diye|lost (my )?money|money (was |got )?(debited|deducted|gone)|i (have )?paid|got scammed|been scammed/i],
  ['drill', /अभ्यास|प्रैक्टिस|practi[cs]e|abhyas/i],
];

export function quickIntent(text) {
  return QUICK.find(([, re]) => re.test(text))?.[0] ?? null;
}
