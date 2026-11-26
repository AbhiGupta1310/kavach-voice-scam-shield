// User preferences, kept only in this browser (never sent to the server).
const KEY = 'kavach-settings';
const DEFAULTS = { lang: 'hi-IN', speed: 'normal', textSize: 'normal', family: [] };
// Kept small on purpose: more than three call buttons on a scam warning is hard for an older user.
export const MAX_FAMILY = 3;
export const TEXT_SIZES = { normal: '20px', large: '23px' };

/** Older versions stored one contact as familyName/familyPhone; move it into the family list. */
export function migrate(stored) {
  const { familyName, familyPhone, ...rest } = stored;
  const family = Array.isArray(rest.family) ? rest.family : [];
  if (familyPhone && !family.length) family.push({ name: familyName || '', phone: familyPhone });
  return { ...DEFAULTS, ...rest, family };
}

export function loadSettings() {
  try {
    return migrate(JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch {
    return { ...DEFAULTS, family: [] }; // private mode or blocked storage: defaults still work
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

/** "••••••0000": enough to recognise the number, without showing it in full on screen. */
export function maskMobile(phone) {
  return phone ? `••••••${phone.slice(-4)}` : '';
}

export const hasFamily = (s) => s.family.length > 0;

/** The person who gets the WhatsApp alert and the complaint: the first one added. */
export const primaryFamily = (s) => s.family[0] ?? null;

/**
 * Adds a family member in place. Returns null on success, or why it was refused:
 * 'invalid' (not a mobile number), 'duplicate' (already added) or 'full' (MAX_FAMILY reached).
 */
export function addFamilyMember(settings, name, rawPhone, defaultName) {
  const phone = normalizeMobile(rawPhone);
  if (!phone) return 'invalid';
  if (settings.family.some((m) => m.phone === phone)) return 'duplicate';
  if (settings.family.length >= MAX_FAMILY) return 'full';
  settings.family.push({ name: name.trim() || defaultName, phone });
  return null;
}
