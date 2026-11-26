// Settings screen: speaking speed and text size apply instantly; the family contact saves on submit.
import { t } from './i18n.js';
import { speak, stopSpeaking, setSpeed } from './voice.js';
import { TEXT_SIZES, MAX_FAMILY, saveSettings, maskMobile, addFamilyMember } from './settings.js';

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

const ERRORS = { invalid: 'familyInvalid', duplicate: 'familyDuplicate', full: 'familyFull' };

// Saved people are shown only as masked labels and the inputs always start empty, so the full
// numbers are never on screen (anyone glancing at the phone, or a screen recording, would see them).
function memberRow(member, index, settings) {
  const li = document.createElement('li');
  li.className = 'saved-contact';
  const tick = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  tick.setAttribute('class', 'ico');
  tick.innerHTML = '<use href="#i-check"/>';
  const text = document.createElement('span');
  const name = document.createElement('strong');
  name.textContent = member.name;
  const number = document.createElement('small');
  number.textContent = maskMobile(member.phone);
  text.append(name, number);
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'link-btn danger-link';
  remove.textContent = t('familyRemove', settings.lang);
  remove.addEventListener('click', () => removeFamily(settings, index));
  li.append(tick, text, remove);
  return li;
}

export function fillFamilyForm(s) {
  $('family-name').value = '';
  $('family-phone').value = '';
  $('family-error').hidden = true;
  $('saved-note').hidden = true;
  $('family-list').replaceChildren(...s.family.map((m, i) => memberRow(m, i, s)));
  $('family-empty').hidden = s.family.length > 0;
  const full = s.family.length >= MAX_FAMILY;
  $('family-full').hidden = !full;
  $('family-add').hidden = full;
}

function addFamily(settings) {
  const error = addFamilyMember(settings, $('family-name').value, $('family-phone').value, t('familyDefault', settings.lang));
  if (error) {
    $('family-error').textContent = t(ERRORS[error], settings.lang);
    $('family-error').hidden = false;
    return;
  }
  saveSettings(settings);
  fillFamilyForm(settings);
  $('saved-note').hidden = false;
}

function removeFamily(settings, index) {
  settings.family.splice(index, 1);
  saveSettings(settings);
  fillFamilyForm(settings);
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
    addFamily(settings);
  });
  $('family-form').addEventListener('input', () => { $('saved-note').hidden = true; });
}
