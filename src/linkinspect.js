// Rule-based link checks that work without any API key and explain themselves in plain words.
// The brand list exists only to spot look-alikes; the app never shows these domains to users.
const OFFICIAL = {
  sbi: ['sbi.co.in', 'onlinesbi.sbi', 'sbi.bank.in'],
  hdfc: ['hdfcbank.com'],
  icici: ['icicibank.com'],
  axis: ['axisbank.com'],
  kotak: ['kotak.com'],
  pnb: ['pnbindia.in'],
  paytm: ['paytm.com'],
  phonepe: ['phonepe.com'],
  amazon: ['amazon.in', 'amazon.com'],
  flipkart: ['flipkart.com'],
  indiapost: ['indiapost.gov.in'],
  epfo: ['epfindia.gov.in'],
  incometax: ['incometax.gov.in'],
  aadhaar: ['uidai.gov.in'],
  uidai: ['uidai.gov.in'],
  // No official site uses these words in its name, so any match is a look-alike.
  kyc: [],
  refund: [],
  customs: [],
};
const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 'rb.gy', 't.ly', 'is.gd', 'shorturl.at', 'tiny.cc', 'ow.ly', 'rebrand.ly'];
const RISKY_TLDS = ['xyz', 'top', 'click', 'link', 'online', 'site', 'live', 'icu', 'buzz', 'shop', 'vip', 'info', 'rest', 'cfd'];

// Reasons that alone make a message a scam, whatever the model thinks.
export const SEVERE = new Set(['impersonation', 'apk']);

function parse(raw) {
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(withScheme);
    return { host: u.hostname.toLowerCase().replace(/^www\./, ''), path: u.pathname.toLowerCase(), http: /^http:\/\//i.test(raw) };
  } catch {
    return null;
  }
}

const onDomain = (host, domain) => host === domain || host.endsWith(`.${domain}`);

function reasonsFor(raw) {
  const u = parse(raw);
  if (!u) return [];
  const reasons = [];
  const squashed = u.host.replace(/[-.]/g, '');
  const brand = Object.keys(OFFICIAL).find((b) => squashed.includes(b));
  if (brand && !OFFICIAL[brand].some((d) => onDomain(u.host, d))) reasons.push('impersonation');
  if (u.path.endsWith('.apk')) reasons.push('apk');
  if (SHORTENERS.some((d) => onDomain(u.host, d))) reasons.push('shortener');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(u.host)) reasons.push('ip_address');
  if (u.host.includes('xn--')) reasons.push('lookalike_letters');
  if (RISKY_TLDS.includes(u.host.split('.').pop())) reasons.push('risky_ending');
  if (u.http) reasons.push('not_secure');
  return reasons;
}

/** Unique reason codes across all links, most serious first. */
export function inspectLinks(urls) {
  const all = new Set(urls.flatMap(reasonsFor));
  return [...all].sort((a, b) => Number(SEVERE.has(b)) - Number(SEVERE.has(a)));
}
