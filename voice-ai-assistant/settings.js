/* =========================================================
   settings.js  -  The Settings screen, the Help page,
   backup (export / import), reset and privacy tools.
   Every option is built automatically from config.js,
   so every switch, word and list is editable here.
   ========================================================= */
'use strict';

const openSections = new Set();
const LONG_KEYS = /prompt|message|greeting|sample|reply|text|description|note|question|Message/i;
const SLIDERS = { temperature: [0, 1.5, 0.05], rate: [0.3, 2, 0.05], pitch: [0, 2, 0.05], maleRate: [0.5, 1.5, 0.05], malePitch: [0.5, 1.5, 0.05], femaleRate: [0.5, 1.5, 0.05], femalePitch: [0.5, 1.5, 0.05], volume: [0, 1, 0.05], dim: [0.05, 1, 0.05], fontScale: [0.7, 1.8, 0.05] };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HIDDEN_KEYS = ['voiceTags'];
const HINTS = {
  'general.wakePhrases': 'The words that wake the assistant. Add as many as you like, in English, Tamil or Tanglish.',
  'ai.geminiKey': 'Free key: aistudio.google.com → Get API key. It is saved only on this phone.',
  'ai.groqKey': 'Free key: console.groq.com → API Keys. It is saved only on this phone.',
  'helper.url': 'Best: run the helper in Termux on this same phone and keep http://127.0.0.1:8787. A PC address (http://192.168.x.x) is usually blocked by Chrome because this app runs on HTTPS. See Help.',
  'language.mode': 'One choice for everything: the screen words, the language it speaks, and the language the microphone listens for. Tanglish listens in English.',
  'ai.provider': 'Free AI works with no key (about one answer every 45 seconds). For faster answers, get a free Gemini or Groq key and choose it here.',
  'voice.pitchFallback': 'If the phone has no voice of the chosen gender, shift the pitch instead. This is only an approximation.',
  'sources.order': 'The order in which answer sources are tried for questions.',
  'sources.cricApiKey': 'Optional free key from cricapi.com for live cricket scores.',
  'sources.newsFeeds': 'RSS feed links. News needs the helper server (browsers cannot read RSS feeds directly).',
  'devices': 'deviceId and localKey come from the free Tuya IoT portal (see Help). Aliases are other names you may say for the device.',
  'customCommands': 'type: url (open a website), reply (say text), timer (minutes), device (id:on or id:off), scene (scene name).',
  'scenes': 'voiceStyle example: female:Soft and soothing. Leave empty for the normal voice.',
  'voice.kidsModeStyle': 'Format gender:Style name, for example female:Friendly and cheerful.',
  'emergency.contacts': 'Use the full number with country code, for example +919876543210.'
};

function humanize(k) {
  return String(k).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase()).replace(/\bOn$/, '(ON/OFF)').replace(/\bAi\b/, 'AI').replace(/\bUrl\b/, 'URL').replace(/\bIp\b/, 'IP');
}
function gpath(path) { return path.filter(x => typeof x !== 'number').join('.'); }
function getAt(path) { return path.reduce((o, k) => o[k], CFG); }
function setAt(path, v) { const o = getAt(path.slice(0, -1)); o[path[path.length - 1]] = v; }
function defaultAt(path) { try { return path.reduce((o, k) => o[k], DEFAULTS); } catch (e) { return undefined; } }

function changed(path, v) {
  setAt(path, v); saveCfg();
  const p = path.join('.');
  if (p === 'ai.personality' && CFG.ai.presets[v]) { CFG.ai.systemPrompt = CFG.ai.presets[v]; saveCfg(); rerenderSection('ai'); }
  if (path[0] === 'look' || p.startsWith('general.name') || p.startsWith('battery')) { applyLook(); updateBattery(); }
  if (path[0] === 'language' || path[0] === 'i18n') { S.replyLang = langMode(); applyLanguage(); if (path[1] === 'mode') renderSettings(); }
  if (p === 'behavior.keepScreenOn' || p === 'behavior.screenFallbackVideo') syncWakeLock();
  if (p === 'behavior.alwaysListening' || p === 'behavior.autoRestart') { if (CFG.behavior.alwaysListening) startRecognition(); }
  if (path[0] === 'kids') updateBadges();
  if (path[0] === 'music' && music.audio) music.audio.volume = CFG.music.volume;
}
function rerenderSection(key) {
  const d = document.querySelector(`details[data-sec="${key}"]`);
  if (!d) return;
  const body = d.querySelector('.secbody'); body.innerHTML = '';
  body.append(sectionBody(key));
}
function refreshSettingsIfOpen() { if (currentPage === 'settings') ['voice'].forEach(rerenderSection); }
function onVoicesLoaded() { if (currentPage === 'settings') { rerenderSection('voice'); const p = $('#voicesPanel'); if (p) p.replaceWith(voicesPanel()); } }

/* ---------- field builders ---------- */
function sw(path, val) {
  return el('label', { class: 'switch' }, el('input', { type: 'checkbox', ...(val ? { checked: true } : {}), onchange: e => changed(path, e.target.checked) }), el('span', { class: 'slider' }));
}
function voiceOptions(current) {
  const s = el('select', {});
  s.append(el('option', { value: '' }, '(automatic)'));
  for (const v of VOICES) s.append(el('option', { value: v.name, ...(v.name === current ? { selected: true } : {}) }, `${v.name} (${v.lang})${guessGender(v) ? ' ' + guessGender(v) : ''}`));
  if (current && !VOICES.some(v => v.name === current)) s.append(el('option', { value: current, selected: true }, current + ' (not on this phone)'));
  return s;
}
function field(key, val, path) {
  const full = path.join('.');
  let input;
  if (typeof val === 'boolean') input = sw(path, val);
  else if (typeof val === 'number' && SLIDERS[key]) {
    const [mn, mx, st] = SLIDERS[key], out = el('span', { class: 'val' }, String(val));
    input = el('span', { class: 'rangewrap' }, el('input', { type: 'range', min: mn, max: mx, step: st, value: val, oninput: e => { out.textContent = e.target.value; }, onchange: e => changed(path, +e.target.value) }), out);
  }
  else if (typeof val === 'number') input = el('input', { type: 'number', step: 'any', value: val, onchange: e => changed(path, e.target.value === '' ? 0 : +e.target.value) });
  else if (key === 'days' && Array.isArray(val)) {
    input = el('span', { class: 'days' }, DAY_NAMES.map((d, i) => el('label', { class: 'day' }, el('input', { type: 'checkbox', ...(val.includes(i) ? { checked: true } : {}), onchange: e => { const s = new Set(getAt(path)); e.target.checked ? s.add(i) : s.delete(i); changed(path, [...s].sort()); } }), d)));
  }
  else if (key === 'order' && Array.isArray(val)) input = orderList(path, val);
  else if (Array.isArray(val)) input = arrayEditor(key, path, val);
  else if (typeof val === 'object' && val !== null) input = objectEditor(val, path);
  else if (OPTIONS[gpath(path)] || key === 'personality') {
    const opts = key === 'personality' ? Object.keys(CFG.ai.presets) : OPTIONS[gpath(path)];
    input = el('select', { onchange: e => changed(path, e.target.value) }, opts.map(o => el('option', { value: o, ...(o === val ? { selected: true } : {}) }, o === '' ? '(none)' : (OPTION_LABELS[o] || o))));
  }
  else if (key === 'device') {
    input = el('select', { onchange: e => changed(path, e.target.value) }, CFG.devices.map(d => el('option', { value: d.id, ...(d.id === val ? { selected: true } : {}) }, d.name + ' (' + d.id + ')')));
  }
  else if (key === 'voice' || /^voice(English|Tamil|Tanglish)/.test(key)) { input = voiceOptions(val); input.onchange = e => changed(path, e.target.value); }
  else if ((key === 'maleStyle' || key === 'femaleStyle')) {
    const list = key === 'maleStyle' ? CFG.voice.maleStyles : CFG.voice.femaleStyles;
    input = el('select', { onchange: e => changed(path, e.target.value) }, list.map(s => el('option', { value: s.name, ...(s.name === val ? { selected: true } : {}) }, s.name)));
  }
  else if (/^#[0-9a-f]{6}$/i.test(val)) input = el('input', { type: 'color', value: val, onchange: e => changed(path, e.target.value) });
  else if (['time', 'from', 'to'].includes(key)) input = el('input', { type: 'time', value: val, onchange: e => changed(path, e.target.value) });
  else if (/key|token/i.test(key) && !/^(id|deviceId)$/.test(key)) {
    const i = el('input', { type: 'password', value: val, autocomplete: 'off', onchange: e => changed(path, e.target.value.trim()) });
    input = el('span', { class: 'row' }, i, el('button', { class: 'btn sm', type: 'button', onclick: () => { i.type = i.type === 'password' ? 'text' : 'password'; } }, '👁'));
  }
  else if ((LONG_KEYS.test(key) && String(val).length > 40) || String(val).length > 80 || key === 'systemPrompt') input = el('textarea', { rows: Math.min(8, Math.ceil(String(val).length / 60) + 1), onchange: e => changed(path, e.target.value) }, val);
  else input = el('input', { type: 'text', value: val, onchange: e => changed(path, e.target.value) });

  const wrap = el('div', { class: 'field' + ((typeof val === 'object' && val !== null) ? ' block' : '') }, el('div', { class: 'flabel' }, humanize(key)), input);
  if (HINTS[full]) wrap.append(el('div', { class: 'hint' }, HINTS[full]));
  if (full === 'helper.url' && location.protocol === 'https:' && /^http:\/\/(?!127\.0\.0\.1|localhost)/.test(val)) wrap.append(el('div', { class: 'warn' }, 'Warning: Chrome usually blocks this address from an HTTPS app. Run the helper on this phone (127.0.0.1) instead.'));
  return wrap;
}
function orderList(path, arr) {
  const box = el('div', { class: 'order' });
  arr.forEach((v, i) => box.append(el('div', { class: 'row' }, el('span', { class: 'grow' }, (i + 1) + '. ' + v),
    el('button', { class: 'btn sm', type: 'button', onclick: () => { if (i > 0) { const a = [...arr];[a[i - 1], a[i]] = [a[i], a[i - 1]]; changed(path, a); box.replaceWith(orderList(path, a)); } } }, '↑'),
    el('button', { class: 'btn sm', type: 'button', onclick: () => { if (i < arr.length - 1) { const a = [...arr];[a[i + 1], a[i]] = [a[i], a[i + 1]]; changed(path, a); box.replaceWith(orderList(path, a)); } } }, '↓'))));
  return box;
}
function arrayEditor(key, path, arr) {
  const box = el('div', { class: 'arr' });
  const redraw = () => box.replaceWith(arrayEditor(key, path, getAt(path)));
  const isObj = arr.length ? typeof arr[0] === 'object' : (Array.isArray(defaultAt(path)) && typeof (defaultAt(path) || [])[0] === 'object');
  const moveBtns = (i) => [
    el('button', { class: 'btn sm', type: 'button', title: T('up'), onclick: () => { if (i > 0) { const a = getAt(path);[a[i - 1], a[i]] = [a[i], a[i - 1]]; saveCfg(); redraw(); } } }, '↑'),
    el('button', { class: 'btn sm', type: 'button', title: T('down'), onclick: () => { const a = getAt(path); if (i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; saveCfg(); redraw(); } } }, '↓'),
    el('button', { class: 'btn sm danger', type: 'button', title: T('del'), onclick: () => { if (!isObj || confirm(T('del') + '?')) { getAt(path).splice(i, 1); saveCfg(); redraw(); } } }, '✕')];
  arr.forEach((item, i) => {
    if (isObj) {
      const title = item.name || item.item || item.phrases?.[0] || item.time || item.device || ('#' + (i + 1));
      const card = el('div', { class: 'card' }, el('div', { class: 'cardhead' }, el('b', { class: 'grow' }, title), ...moveBtns(i)));
      if ('sample' in item) {
        const gender = path.includes('maleStyles') ? 'male' : 'female';
        const used = pickVoice(S.replyLang === 'ta' ? 'ta' : 'en', gender, item).voice;
        card.append(el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => speak(item.sample, { gender, style: item, lang: 'en' }) }, '▶ ' + T('test')),
          el('span', { class: 'muted' }, 'Uses: ' + (used ? used.name : 'default voice'))));
      }
      card.append(objectEditor(item, [...path, i]));
      box.append(card);
    } else {
      box.append(el('div', { class: 'row' }, el('input', { class: 'grow', type: 'text', value: item, onchange: e => { getAt(path)[i] = e.target.value; saveCfg(); } }), ...moveBtns(i)));
    }
  });
  box.append(el('button', { class: 'btn', type: 'button', onclick: () => {
    const a = getAt(path);
    if (isObj) { const tpl = clone(a[a.length - 1] || (defaultAt(path) || [])[0] || {}); if ('name' in tpl) tpl.name = (tpl.name || 'New') + ' copy'; if ('id' in tpl) tpl.id = 'dev' + Date.now().toString(36).slice(-4); a.push(tpl); }
    else a.push('');
    saveCfg(); redraw();
  } }, '+ ' + T('add')));
  return box;
}
function objectEditor(obj, path) {
  const box = el('div', { class: 'obj' });
  for (const [k, v] of Object.entries(obj)) {
    if (HIDDEN_KEYS.includes(k)) continue;
    box.append(field(k, v, [...path, k]));
  }
  return box;
}

/* ---------- special panels ---------- */
function voicesPanel() {
  const box = el('div', { id: 'voicesPanel', class: 'card' }, el('b', {}, T('voicesOnPhone') + ' (' + VOICES.length + ')'));
  box.append(el('p', { class: 'hint' }, 'Browsers do not say if a voice is male or female. Tag each voice yourself so the Male / Female choice works. The phone only offers the voices installed in its text-to-speech settings.'));
  if (VOICES.length && !VOICES.some(v => v.lang.toLowerCase().startsWith('ta'))) box.append(el('div', { class: 'warn' }, 'No Tamil voice found on this phone. Install one: Android Settings → Accessibility (or System → Languages) → Text-to-speech output → Speech Services by Google → ⚙ → Install voice data → Tamil (India). Then restart Chrome.'));
  const list = VOICES.filter(v => /^(en|ta)/i.test(v.lang));
  for (const v of (list.length ? list : VOICES)) {
    const sel = el('select', { onchange: e => { if (e.target.value) CFG.voice.voiceTags[v.name] = e.target.value; else delete CFG.voice.voiceTags[v.name]; saveCfg(); } },
      ['', 'male', 'female'].map(o => el('option', { value: o, ...((CFG.voice.voiceTags[v.name] || '') === o ? { selected: true } : {}) }, o || ('auto: ' + (guessGender(v) || 'unknown')))));
    box.append(el('div', { class: 'row' }, el('span', { class: 'grow small' }, v.name + ' · ' + v.lang), sel,
      el('button', { class: 'btn sm', type: 'button', onclick: () => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(v.lang.startsWith('ta') ? 'வணக்கம், நான் உங்கள் உதவியாளர்.' : 'Hello, I am your assistant.'); u.voice = v; u.lang = v.lang; speechSynthesis.speak(u); } }, '▶')));
  }
  return box;
}
function privacyPanel() {
  const sizes = [[LS_CFG, 'Settings (including your API keys)'], [LS_DATA, 'Your lists, notes, reminders, timers, chat memory and log']];
  const box = el('div', { class: 'card' }, el('b', {}, T('privacy')));
  box.append(el('p', {}, 'Everything is stored only in this browser on this phone:'));
  box.append(el('ul', {}, sizes.map(([k, label]) => el('li', {}, label + ': ' + Math.round((localStorage.getItem(k) || '').length / 1024 * 10) / 10 + ' KB')), el('li', {}, 'Songs you added from this phone (browser database): ' + music.local.length + ' files')));
  box.append(el('p', { class: 'hint' }, 'Data leaves the phone only when needed: your question text goes to the AI you chose (Free AI = Pollinations, or Gemini, or Groq); city names go to Open-Meteo; search words go to Wikipedia or the dictionary; currency questions go to open.er-api.com; device commands go to your own helper server. Nothing else is sent anywhere, and there is no tracking.'));
  box.append(el('button', { class: 'btn danger', type: 'button', onclick: deleteAllData }, T('deleteAll')));
  return box;
}
function musicFilesPanel() {
  const box = el('div', { class: 'card' }, el('b', {}, 'Songs stored on this phone'));
  const inp = el('input', { type: 'file', accept: 'audio/*', multiple: true, onchange: async e => { for (const f of e.target.files) await idbPut(f); await loadLocalMusic(); rerenderSection('music'); } });
  box.append(inp);
  music.local.forEach(t => box.append(el('div', { class: 'row' }, el('span', { class: 'grow' }, t.name), el('button', { class: 'btn sm danger', type: 'button', onclick: async () => { await idbDelete(t.id); await loadLocalMusic(); rerenderSection('music'); } }, '✕'))));
  return box;
}
function sectionBody(key) {
  const frag = el('div', {});
  if (key === 'voice') frag.append(voicesPanel());
  if (key === 'music') frag.append(musicFilesPanel());
  const val = CFG[key];
  if (Array.isArray(val)) frag.append(arrayEditor(key, [key], val));
  else frag.append(objectEditor(val, [key]));
  if (HINTS[key]) frag.prepend(el('p', { class: 'hint' }, HINTS[key]));
  frag.append(el('button', { class: 'btn', type: 'button', onclick: () => { if (confirm(T('resetSection') + ': ' + (SECTION_TITLES[key] || key) + '?')) { CFG[key] = clone(DEFAULTS[key]); saveCfg(); applyLook(); applyLanguage(); rerenderSection(key); } } }, '↺ ' + T('resetSection')));
  return frag;
}

/* ---------- main settings page ---------- */
function renderSettings() {
  const box = $('#settingsBody'); box.innerHTML = '';
  const fileIn = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: importSettings });
  box.append(el('div', { class: 'row wrap' },
    el('button', { class: 'btn', onclick: exportSettings }, '⬇ ' + T('exportBtn')),
    el('button', { class: 'btn', onclick: () => fileIn.click() }, '⬆ ' + T('importBtn')), fileIn,
    el('button', { class: 'btn danger', onclick: () => { if (confirm(T('resetAll') + '? (Your lists and notes are kept.)')) { CFG = clone(DEFAULTS); saveCfg(); applyLook(); applyLanguage(); updateBadges(); renderSettings(); } } }, '↺ ' + T('resetAll'))));
  box.append(el('p', { class: 'muted' }, 'Changes are saved at once. Keep screen on: ' + S.wakeMethod + '.'));
  for (const key of Object.keys(SECTION_TITLES)) {
    if (!(key in CFG)) continue;
    const d = el('details', { 'data-sec': key, ...(openSections.has(key) ? { open: true } : {}) }, el('summary', {}, SECTION_TITLES[key]), el('div', { class: 'secbody' }));
    d.addEventListener('toggle', () => { if (d.open) { openSections.add(key); const b = d.querySelector('.secbody'); if (!b.childNodes.length) b.append(sectionBody(key)); } else openSections.delete(key); });
    if (d.open) d.querySelector('.secbody').append(sectionBody(key));
    box.append(d);
  }
  box.append(privacyPanel());
}
function exportSettings() {
  download('voice-assistant-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: 'voice-ai-assistant', version: 1, settings: CFG, data: DATA }, null, 2), 'application/json');
  toast('Backup saved. It contains your API keys, so keep it private.');
}
async function importSettings(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    CFG = merge(clone(DEFAULTS), j.settings || j); saveCfg();
    if (j.data) { DATA = merge(clone(DATA_DEFAULTS), j.data); saveData(); }
    applyLook(); applyLanguage(); updateBadges(); renderTimers(); renderSettings(); toast('Settings imported.');
  } catch (err) { toast('That file is not a valid backup.'); }
}
async function deleteAllData() {
  if (!confirm('Delete ALL settings, keys, lists, notes, reminders and songs from this phone? This cannot be undone.')) return;
  localStorage.removeItem(LS_CFG); localStorage.removeItem(LS_DATA);
  try { indexedDB.deleteDatabase('vaha-music'); } catch (e) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
  location.reload();
}

/* ---------- songs stored on the phone (IndexedDB) ---------- */
function idb() {
  return new Promise((res, rej) => { const r = indexedDB.open('vaha-music', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function idbPut(file) { const db = await idb(); return new Promise(r => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').add({ name: file.name.replace(/\.[^.]+$/, ''), blob: file }); tx.oncomplete = r; }); }
async function idbDelete(id) { const db = await idb(); return new Promise(r => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').delete(id); tx.oncomplete = r; }); }
async function loadLocalMusic() {
  try {
    const db = await idb();
    const all = await new Promise(r => { const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => r(q.result); q.onerror = () => r([]); });
    music.local.forEach(t => URL.revokeObjectURL(t.url));
    music.local = all.map(x => ({ id: x.id, name: x.name, url: URL.createObjectURL(x.blob) }));
  } catch (e) { music.local = []; }
}

/* ---------- help page ---------- */
function renderHelp() {
  $('#helpBody').innerHTML = `
<h3>Quick start</h3>
<ol>
<li>AI answers work at once with <b>Free AI</b> (no key, about one answer every 45 seconds). For faster answers, open <b>Settings → AI provider</b> and paste a free key. Gemini: <a href="https://aistudio.google.com/apikey" target="_blank">aistudio.google.com/apikey</a>. Groq: <a href="https://console.groq.com/keys" target="_blank">console.groq.com/keys</a>.</li>
<li>Say <b>"${CFG.general.wakePhrases[0] || 'hey ai'}"</b>, then your command. Or tap the circle and speak.</li>
<li>Try: "what time is it", "set a 10 minute timer", "add milk to the list", "good night", "weather in Madurai tomorrow", "Tamil mode", "female voice, soft and soothing".</li>
</ol>
<h3>Phone settings for an always-on assistant</h3>
<ul>
<li>Keep the phone plugged in. Settings → Display → Screen timeout → the longest time.</li>
<li>Settings → Apps → Chrome → Battery → <b>Unrestricted</b> (or "Don't optimise").</li>
<li>Settings → Apps → Chrome → Permissions → Microphone → <b>Allow</b>. In Chrome, site settings for this page → Microphone → Allow.</li>
<li>Install the app: Chrome menu ⋮ → <b>Add to Home screen</b> / <b>Install app</b>, then always open it from that icon.</li>
<li>For Tamil speech: Settings → Text-to-speech output → Speech Services by Google → Install voice data → Tamil (India).</li>
</ul>
<h3>Honest limits (and the best workaround)</h3>
<ul>
<li><b>Screen lock stops the microphone.</b> Browsers cannot listen with the screen off. That is why this app keeps the screen on (now using: ${S.wakeMethod}) and dims it with the screensaver instead.</li>
<li><b>Short beeps / pauses:</b> Chrome stops listening every so often. The app restarts it automatically, forever. A short gap is normal.</li>
<li><b>Choose the language you will speak.</b> The language button at the top changes everything together: English, தமிழ் or Tanglish. In தமிழ் mode the microphone writes English words in Tamil letters, so speak Tamil in Tamil mode and English in English mode.</li>
<li><b>HTTPS:</b> Chrome only allows the microphone on HTTPS sites, which is why the app is on GitHub Pages.</li>
<li><b>Devices from an HTTPS page:</b> Chrome blocks calls to a plain http address on your Wi-Fi (like a PC at 192.168.1.5). Chrome does allow <b>http://127.0.0.1</b>, so the simplest setup is to run the helper server on this same phone with Termux.</li>
<li><b>Voices:</b> The browser only uses voices installed on the phone, so some voice styles may sound alike. Speed and pitch make the difference.</li>
<li><b>Free tiers</b> of Gemini and Groq have daily limits. If you hit one, wait or switch provider in Settings.</li>
</ul>
<h3>Device helper server (free)</h3>
<ol>
<li>On this phone install <b>Termux</b> from F-Droid (the Play Store version is old).</li>
<li>In Termux run: <code>pkg install nodejs</code></li>
<li>Copy the <code>helper-server</code> folder to the phone (for example into Download), then: <code>termux-setup-storage</code>, <code>cd ~/storage/downloads/helper-server</code>, <code>npm install</code>, <code>node server.js</code></li>
<li>Keep Termux running (pull down its notification → "Acquire wakelock").</li>
<li>In Settings → Device helper server, keep <code>http://127.0.0.1:8787</code>.</li>
</ol>
<h3>Getting the Tuya device ID and local key (free)</h3>
<ol>
<li>Make a free account at <a href="https://iot.tuya.com" target="_blank">iot.tuya.com</a> and create a Cloud project (choose "Smart Home", your data centre: India).</li>
<li>In the project, open <b>Devices → Link Tuya App Account</b> and scan the QR code with the Smart Life app (Me → scan icon).</li>
<li>Your bulbs appear with their <b>Device ID</b>. For the <b>local key</b>: Cloud → API Explorer → Device Management → "Query device details" → enter the Device ID → copy <code>local_key</code>.</li>
<li>Easier alternative on a PC with Python: <code>pip install tinytuya</code> then <code>python -m tinytuya wizard</code> lists every device with its ID, IP and key.</li>
<li>Find each bulb's IP in your Wi-Fi router's device list (optional; the helper can also search for it).</li>
<li>Enter ID, key and IP in Settings → Devices. If the bulb does not respond, try profile <b>bulb-v1</b> or version <b>3.4</b>/<b>3.5</b>. If you re-pair the bulb in Smart Life, the local key changes.</li>
</ol>
<h3>Backups</h3>
<p>Settings → Export saves everything (settings, keys, lists, notes) in one file. Import brings it back on any phone.</p>`;
}
