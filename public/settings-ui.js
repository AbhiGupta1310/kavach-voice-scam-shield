// Settings screen: speaking speed and text size apply instantly; the family contact saves on submit.
import { t } from './i18n.js';
import { speak, stopSpeaking, setSpeed } from './voice.js';
import { TEXT_SIZES, saveSettings, normalizeMobile } from './settings.js';

const $ = (id) => document.getElementById(id);

/** Applies speed and text size everywhere and syncs the toggle buttons. */
export function applySettings(s) {
  setSpeed(s.speed);
  document.documentElement.style.fontSize = TEXT_SIZES[s.textSize] ?? TEXT_SIZES.normal;
  document.querySelectorAll('.seg[data-setting]').forEach((seg) => {
    seg.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.value === s[seg.dataset.setting]));
    });
  });
}

export function fillFamilyForm(s) {
  $('family-name').value = s.familyName;
  $('family-phone').value = s.familyPhone;
  $('family-error').hidden = true;
  $('saved-note').hidden = true;
}

function saveFamily(settings) {
  const name = $('family-name').value.trim();
  const raw = $('family-phone').value.trim();
  const phone = raw ? normalizeMobile(raw) : '';
  $('family-error').hidden = !raw || Boolean(phone);
  if (raw && !phone) return;
  // A number without a name still works; the buttons then say "Call family".
  Object.assign(settings, { familyName: phone ? name || t('familyDefault', settings.lang) : '', familyPhone: phone });
  saveSettings(settings);
  $('saved-note').hidden = false;
}

export function bindSettings(settings) {
  document.querySelectorAll('.seg[data-setting] button').forEach((b) => {
    b.addEventListener('click', () => {
      settings[b.parentElement.dataset.setting] = b.dataset.value;
      saveSettings(settings);
      applySettings(settings);
    });
  });
  $('test-voice').addEventListener('click', () => {
    stopSpeaking();
    speak(t('voiceSample', settings.lang), settings.lang);
  });
  $('family-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveFamily(settings);
  });
  $('family-form').addEventListener('input', () => { $('saved-note').hidden = true; });
}
