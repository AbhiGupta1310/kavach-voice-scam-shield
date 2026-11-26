// User preferences, kept only in this browser (never sent to the server).
const KEY = 'kavach-settings';
const DEFAULTS = { lang: 'hi-IN', speed: 'normal', textSize: 'normal', familyName: '', familyPhone: '' };
export const TEXT_SIZES = { normal: '20px', large: '23px' };

export function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS }; // private mode or blocked storage: defaults still work
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage blocked: settings last for this visit only */
  }
}

/** Indian mobile as 10 digits ("98765 43210", "+91-98765-43210", "098765 43210"), or '' if invalid. */
export function normalizeMobile(input) {
  const digits = String(input).replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

export const hasFamily = (s) => Boolean(s.familyName && s.familyPhone);
