// Part B complaint, built from a fixed template (not model prose) so it is always complete
// and never invents a fact. Shared by the browser and the tests.
const LABELS = {
  'hi-IN': {
    title: 'साइबर धोखाधड़ी शिकायत',
    what: 'क्या हुआ', when: 'तारीख और समय', amount: 'राशि', method: 'भुगतान का तरीका',
    scammerId: 'धोखेबाज़ का UPI ID / फ़ोन / खाता', txnId: 'ट्रांजैक्शन ID / UTR', bank: 'मेरा बैंक',
    missing: 'पता नहीं',
    footer: 'शिकायत: 1930 पर कॉल करें या cybercrime.gov.in पर दर्ज करें।',
  },
  'en-IN': {
    title: 'Cyber fraud complaint',
    what: 'What happened', when: 'Date and time', amount: 'Amount', method: 'Payment method',
    scammerId: "Scammer's UPI ID / phone / account", txnId: 'Transaction ID / UTR', bank: 'My bank',
    missing: 'Not known',
    footer: 'Report: call 1930 or file at cybercrime.gov.in.',
  },
};

export const SUMMARY_FIELDS = ['what', 'when', 'amount', 'method', 'scammerId', 'txnId', 'bank'];

/** Structured complaint for display: { title, rows: [{label, value, missing}], footer }. */
export function summaryParts(slots, lang) {
  const L = LABELS[lang] ?? LABELS['en-IN'];
  const rows = SUMMARY_FIELDS.map((k) => ({ label: L[k], value: slots[k] || L.missing, missing: !slots[k] }));
  return { title: L.title, rows, footer: L.footer };
}

/** Plain-text complaint for sharing and reading aloud. */
export function buildSummary(slots, lang) {
  const { title, rows, footer } = summaryParts(slots, lang);
  return [title, '', ...rows.map((r) => `${r.label}: ${r.value}`), '', footer].join('\n');
}
