/* =========================================================
   app.js  -  The brain of the voice assistant.
   Listening, speaking, understanding commands, devices,
   timers, lists, notes, music, weather, AI and more.
   ========================================================= */
'use strict';

const LS_CFG = 'vaha.cfg';
const LS_DATA = 'vaha.data';
let CFG, DATA;

/* ---------------- Storage ---------------- */
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function merge(def, saved) {
  if (saved === undefined || saved === null) return def;
  if (Array.isArray(def)) return Array.isArray(saved) ? saved : def;
  if (typeof def === 'object' && def !== null) {
    if (typeof saved !== 'object' || Array.isArray(saved)) return def;
    const out = {};
    for (const k of new Set([...Object.keys(def), ...Object.keys(saved)])) {
      out[k] = (k in def) ? merge(def[k], saved[k]) : saved[k];
    }
    return out;
  }
  return (typeof saved === typeof def || def === '') ? saved : def;
}
const DATA_DEFAULTS = { lists: { groceries: [], todo: [] }, notes: [], reminders: [], timers: [], history: [], log: [], lastSource: '', scheduleRuns: {}, autoOff: {}, batteryWarned: false };
function loadAll() {
  let c = {}, d = {};
  try { c = JSON.parse(localStorage.getItem(LS_CFG) || '{}'); } catch (e) {}
  try { d = JSON.parse(localStorage.getItem(LS_DATA) || '{}'); } catch (e) {}
  CFG = merge(clone(DEFAULTS), c);
  DATA = merge(clone(DATA_DEFAULTS), d);
  /* version 2: one language setting, free AI by default */
  if (!CFG._v2) {
    const L = CFG.language;
    if (c.language && ['en', 'ta', 'tanglish'].includes(c.language.app)) L.mode = c.language.app;
    if (CFG.ai.provider === 'gemini' && !CFG.ai.geminiKey) CFG.ai.provider = 'free';
    CFG._v2 = true;
  }
  ['app', 'reply', 'listen', 'autoSwitchListen', 'switchChanges', 'restartNote'].forEach(k => delete CFG.language[k]);
  saveCfg();
}
function saveCfg() { localStorage.setItem(LS_CFG, JSON.stringify(CFG)); }
function saveData() { localStorage.setItem(LS_DATA, JSON.stringify(DATA)); }

/* ---------------- Small helpers ---------------- */
const $ = (s) => document.querySelector(s);
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined) e.append(kid.nodeType ? kid : document.createTextNode(kid));
  return e;
}
function langMode() { const m = CFG.language.mode; return ['en', 'ta', 'tanglish'].includes(m) ? m : 'en'; }
function T(key) { const L = CFG.i18n[langMode()] || {}; return L[key] || CFG.i18n.en[key] || key; }
function fmt(s, vars = {}) {
  return String(s || '').replace(/\{(\w+)\}/g, (m, k) => (k in vars) ? vars[k] : (k === 'name' ? assistantName() : m));
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function pad(n) { return String(n).padStart(2, '0'); }
function round(n) { return Math.round(n * 100) / 100; }
function toast(msg, ms = 3500) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); }
function log(msg) {
  console.log('[assistant]', msg);
  if (!CFG.behavior.debugLog) return;
  DATA.log.unshift(new Date().toLocaleTimeString() + '  ' + msg);
  DATA.log.length = Math.min(DATA.log.length, 200);
  saveData();
  if (currentPage === 'log') renderLog();
}

/* ---------------- Text matching (ignores case and small spelling differences) ---------------- */
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFC')
    .replace(/[.,!?;:"“”‘’'()\[\]\-_/\\]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
/* folds small Tamil spelling differences (long/short vowels, ஷ/ஸ/ச, ஃ) for phrase matching */
function fold(s) {
  return s.replace(/ீ/g, 'ி').replace(/ூ/g, 'ு').replace(/ே/g, 'ெ').replace(/ோ/g, 'ொ')
    .replace(/[ஷஸ]/g, 'ச').replace(/ஃப/g, 'ப').replace(/ஃ/g, '');
}
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function sim(a, b) { return 1 - lev(a, b) / Math.max(a.length, b.length, 1); }
/* returns index of word where phrase starts, or -1 */
function phraseAt(text, phrase) {
  if (!phrase) return -1;
  text = fold(text); phrase = fold(phrase);
  const tw = text.split(' '), pw = phrase.split(' ');
  for (let i = 0; i + pw.length <= tw.length; i++) {
    const win = tw.slice(i, i + pw.length).join(' ');
    if (win === phrase) return i;
  }
  if (phrase.replace(/ /g, '').length >= 6) {
    for (let i = 0; i + pw.length <= tw.length; i++) {
      const win = tw.slice(i, i + pw.length).join(' ');
      if (sim(win, phrase) >= 0.85) return i;
    }
  }
  /* Tamil script is often joined without spaces */
  if (/[஀-௿]/.test(phrase) && text.replace(/ /g, '').includes(phrase.replace(/ /g, ''))) return 0;
  return -1;
}
/* how well a phrase matches: 1 = exact, 0.85-0.99 = small spelling difference, 0 = no match */
function phraseScore(text, phrase) {
  if (!phrase) return 0;
  text = fold(text); phrase = fold(phrase);
  const tw = text.split(' '), pw = phrase.split(' ');
  let best = 0;
  for (let i = 0; i + pw.length <= tw.length; i++) {
    const win = tw.slice(i, i + pw.length).join(' ');
    if (win === phrase) return 1;
    if (phrase.replace(/ /g, '').length >= 6) best = Math.max(best, sim(win, phrase));
  }
  if (/[\u0B80-\u0BFF]/.test(phrase) && text.replace(/ /g, '').includes(phrase.replace(/ /g, ''))) return 1;
  return best >= 0.85 ? best : 0;
}
function bestScore(text, phrases) { const t = norm(text); return Math.max(0, ...(phrases || []).map(p => phraseScore(t, norm(p)))); }
function matchAny(text, phrases) { const t = norm(text); return (phrases || []).some(p => phraseAt(t, norm(p)) >= 0); }
function splitAfter(text, phrases) {
  const t = norm(text);
  for (const p of phrases || []) {
    const np = norm(p), i = phraseAt(t, np);
    if (i >= 0) return { found: true, rest: t.split(' ').slice(i + np.split(' ').length).join(' ').trim() };
  }
  return { found: false, rest: t };
}

/* ---------------- App state ---------------- */
const S = {
  state: 'idle', paused: false, awakeUntil: 0, buffer: '', bufTimer: null,
  replyLang: 'en', pending: null, ringing: null, styleOverride: null,
  lastActivity: Date.now(), started: false, micBlocked: false, online: navigator.onLine,
  wakeMethod: 'none', lastListenLang: ''
};
let currentPage = 'home';

function setState(st) {
  S.state = st;
  const orb = $('#orb');
  orb.className = 'orb ' + st + ' style-' + CFG.look.circleStyle;
  const map = { idle: isAwake() ? 'listening' : 'idle', listening: 'listening', thinking: 'thinking', speaking: 'speaking', paused: 'paused' };
  const key = S.paused ? 'paused' : map[st];
  $('#statusText').textContent = T(key);
  $('#statusDot').className = 'dot ' + (S.paused ? 'paused' : (st === 'idle' && isAwake() ? 'listening' : st));
}
function isAwake() { return !CFG.general.wakeEnabled || Date.now() < S.awakeUntil; }

/* ---------------- Sounds ---------------- */
let audioCtx = null;
function beep(freq = 880, ms = 120, vol = 0.15) {
  if (!CFG.behavior.sounds) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = freq; g.gain.value = vol; o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + ms / 1000);
  } catch (e) {}
}

/* =========================================================
   VOICES AND SPEAKING
   ========================================================= */
let VOICES = [];
function loadVoices() { VOICES = window.speechSynthesis ? speechSynthesis.getVoices() : []; if (typeof onVoicesLoaded === 'function') onVoicesLoaded(); }
if (window.speechSynthesis) { speechSynthesis.onvoiceschanged = loadVoices; }

function guessGender(v) {
  const tag = CFG.voice.voiceTags[v.name];
  if (tag) return tag;
  const n = v.name.toLowerCase();
  if (/female|woman|zira|heera|veena|kalpana|neerja|pallavi|swara|samantha|susan|hazel|karen|moira|tessa|lekha|rishi?ka|sangeetha|aditi/.test(n)) return 'female';
  if (/\bmale\b|\bman\b|david|ravi|hemant|prabhat|valluvar|mark|george|daniel|rishi\b|madhur|arjun/.test(n)) return 'male';
  return '';
}
const LANG_NAMES = { en: 'English', ta: 'Tamil', tanglish: 'Tanglish' };
function langCode(lang) { return lang === 'ta' ? 'ta-IN' : 'en-IN'; }
function hasVoiceFor(lang) {
  if (!VOICES.length) return true; /* list not loaded yet: do not block */
  const p = lang === 'ta' ? 'ta' : 'en';
  return VOICES.some(v => v.lang.toLowerCase().replace('_', '-').startsWith(p));
}
function currentGender() {
  if (!CFG.voice.genderEnabled) return 'auto';
  return CFG.voice.gender || 'auto';
}
function inRange(from, to) {
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  const [fh, fm] = from.split(':').map(Number), [th, tm] = to.split(':').map(Number);
  const a = fh * 60 + fm, b = th * 60 + tm;
  return a <= b ? (m >= a && m < b) : (m >= a || m < b);
}
function findStyle(gender, name) {
  const list = gender === 'male' ? CFG.voice.maleStyles : CFG.voice.femaleStyles;
  return list.find(s => s.on && s.name === name) || list.find(s => s.on) || { name: 'Default', rate: 1, pitch: 1, voice: '' };
}
function parseStyleRef(ref) { /* "female:Soft and soothing" */
  if (!ref || !ref.includes(':')) return null;
  const [g, ...rest] = ref.split(':'); return { gender: g.trim(), name: rest.join(':').trim() };
}
function activeVoiceSetup(forceGender, forceStyle) {
  let gender = forceGender || currentGender();
  let styleName = null;
  const override = S.styleOverride || (CFG.kids.active ? parseStyleRef(CFG.voice.kidsModeStyle) : null);
  if (!forceGender && override && CFG.voice.genderEnabled) { gender = override.gender; styleName = override.name; }
  else if (!forceGender && CFG.voice.autoStylesOn && CFG.voice.genderEnabled) {
    const rule = CFG.voice.autoStyles.find(r => r.on && inRange(r.from, r.to));
    if (rule) { gender = rule.gender; styleName = rule.style; }
  }
  if (gender === 'auto') return { gender, style: { name: 'Default', rate: 1, pitch: 1, voice: '' } };
  if (!styleName) styleName = CFG.voice[gender + 'Style'];
  const style = forceStyle || findStyle(gender, styleName);
  return { gender, style };
}
function pickVoice(lang, gender, style) {
  const want = lang === 'ta' ? 'ta' : 'en';
  const L = LANG_NAMES[lang] || 'English';
  const ok = v => v && v.lang.toLowerCase().replace('_', '-').startsWith(want);
  const byName = n => VOICES.find(v => v.name === n);
  let v = style && style.voice ? byName(style.voice) : null;
  if (ok(v)) return { voice: v, exact: true };
  if (gender !== 'auto') { v = byName(CFG.voice['voice' + L + (gender === 'male' ? 'Male' : 'Female')]); if (ok(v)) return { voice: v, exact: true }; }
  const exactLang = VOICES.filter(x => x.lang.replace('_', '-') === (want === 'ta' ? 'ta-IN' : 'en-IN'));
  const anyLang = VOICES.filter(ok);
  for (const pool of [exactLang, anyLang]) {
    if (gender !== 'auto') { const g = pool.find(x => guessGender(x) === gender); if (g) return { voice: g, exact: true }; }
  }
  return { voice: exactLang[0] || anyLang[0] || null, exact: gender === 'auto' };
}
function voiceSettingsFor(lang, forceGender, forceStyle) {
  const { gender, style } = activeVoiceSetup(forceGender, forceStyle);
  const { voice, exact } = pickVoice(lang, gender, style);
  let rate = style.rate || 1, pitch = style.pitch || 1;
  if (gender === 'male') { rate *= CFG.voice.maleRate; pitch *= CFG.voice.malePitch; }
  if (gender === 'female') { rate *= CFG.voice.femaleRate; pitch *= CFG.voice.femalePitch; }
  if (!exact && CFG.voice.pitchFallback && gender !== 'auto') pitch *= gender === 'male' ? 0.75 : 1.2;
  return { voice, rate: Math.min(Math.max(rate, 0.3), 2.5), pitch: Math.min(Math.max(pitch, 0), 2), gender, style, approx: !exact };
}
function splitText(t) {
  const parts = String(t).match(/[^.!?।\n]+[.!?।]*|\n/g) || [t];
  const out = []; let cur = '';
  for (const p of parts) { if ((cur + p).length > 180 && cur) { out.push(cur); cur = p; } else cur += p; }
  if (cur.trim()) out.push(cur);
  return out.map(s => s.trim()).filter(Boolean);
}
let speakingNow = false;
function speak(text, opt = {}) {
  return new Promise(resolve => {
    text = String(text || '').replace(/[*#_`>]/g, '').trim();
    if (!text) return resolve();
    $('#reply').textContent = text;
    if (!window.speechSynthesis) { toast(text); return resolve(); }
    const lang = opt.lang || S.replyLang || 'en';
    const vs = voiceSettingsFor(lang, opt.gender, opt.style);
    speechSynthesis.cancel();
    speakingNow = true; stopRecognition(); setState('speaking');
    if (music.audio && !music.audio.paused) music.audio.volume = CFG.music.volume * 0.25;
    const chunks = splitText(text); let i = 0, guard = null;
    const done = () => {
      clearTimeout(guard); speakingNow = false;
      if (music.audio && !music.audio.paused) music.audio.volume = CFG.music.volume;
      setState('idle'); S.lastActivity = Date.now();
      setTimeout(startRecognition, 250); resolve();
    };
    const next = () => {
      clearTimeout(guard);
      if (i >= chunks.length) return done();
      const u = new SpeechSynthesisUtterance(chunks[i++]);
      u.lang = vs.voice ? vs.voice.lang : langCode(lang);
      if (vs.voice) u.voice = vs.voice;
      u.rate = vs.rate; u.pitch = vs.pitch;
      u.onend = next; u.onerror = next;
      guard = setTimeout(next, 4000 + u.text.length * 110);
      speechSynthesis.speak(u);
    };
    next();
  });
}
function say(text, source, vars, opt) {
  if (source) { DATA.lastSource = source; saveData(); log('route: ' + source); }
  return speak(fmt(text, vars || {}), opt);
}
function assistantName() {
  if (CFG.general.useVoiceNames && CFG.voice.genderEnabled) {
    const g = activeVoiceSetup().gender;
    if (g === 'male') return CFG.general.maleName;
    if (g === 'female') return CFG.general.femaleName;
  }
  return CFG.general.name;
}

/* =========================================================
   LISTENING (Web Speech API)
   ========================================================= */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, recRunning = false, restartDelay = 400, gotResult = false;
function listenLang() { return langMode() === 'ta' ? 'ta-IN' : 'en-IN'; }
function startRecognition() {
  if (!SR || !S.started || speakingNow || recRunning || S.micBlocked) return;
  if (!CFG.behavior.alwaysListening && !isAwake() && !S.manual) { setState('idle'); return; }
  rec = new SR();
  rec.lang = listenLang(); S.lastListenLang = rec.lang;
  rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  gotResult = false;
  rec.onresult = onResult;
  rec.onerror = (e) => {
    log('mic error: ' + e.error);
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      S.micBlocked = true; toast('Microphone is blocked. Allow microphone permission for this site, then reload.', 8000);
    }
    if (e.error === 'network') restartDelay = 3000;
  };
  rec.onend = () => {
    recRunning = false;
    if (!speakingNow && CFG.behavior.autoRestart && !S.micBlocked) setTimeout(startRecognition, restartDelay);
    restartDelay = 400;
    if (!speakingNow && S.state !== 'thinking') setState('idle');
  };
  try { rec.start(); recRunning = true; setState(S.state === 'thinking' ? 'thinking' : 'idle'); } catch (e) { recRunning = false; }
}
function stopRecognition() {
  if (rec) { rec.onend = null; rec.onresult = null; try { rec.abort(); } catch (e) {} }
  rec = null; recRunning = false;
}
function restartRecognition() { stopRecognition(); setTimeout(startRecognition, 300); }

function onResult(e) {
  if (speakingNow) return;
  gotResult = true; wakeFromScreensaver();
  let interim = '', fin = '';
  for (let i = e.resultIndex; i < e.results.length; i++) {
    const r = e.results[i];
    if (r.isFinal) fin += r[0].transcript + ' '; else interim += r[0].transcript;
  }
  const shown = (S.buffer + ' ' + (fin || interim)).trim();
  if (shown) $('#heard').textContent = '“' + shown + '”';
  if (interim && isAwake()) { clearTimeout(S.bufTimer); }
  if (fin.trim()) onFinal(fin.trim());
}

function onFinal(text) {
  log('heard: ' + text);
  /* 1. ringing alarm: stop / snooze without the wake phrase */
  if (S.ringing) {
    if (matchAny(text, CFG.timers.snoozePhrases)) return snoozeRing();
    if (matchAny(text, CFG.timers.stopPhrases)) return stopRing(true);
  }
  /* 2. paused: only the resume phrases work */
  if (S.paused) {
    if (matchAny(text, CFG.behavior.resumePhrases)) { setPaused(false); say(CFG.replies.resumed); }
    return;
  }
  /* 3. language switch works any time */
  if (CFG.language.switchByVoice && tryLanguageSwitch(text)) return;
  /* 4. waiting for a yes/no answer */
  if (S.pending) { handlePending(text); return; }
  /* 5. wake phrase */
  if (!isAwake()) {
    const w = splitAfter(text, CFG.general.wakePhrases);
    if (!w.found) return;
    S.awakeUntil = Date.now() + CFG.general.followUpSeconds * 1000;
    beep(880, 100); setState('listening');
    if (!w.rest) { if (CFG.general.wakeReplyOn) speak(fmt(CFG.general.wakeReply)); return; }
    text = w.rest;
  } else {
    const w = splitAfter(text, CFG.general.wakePhrases);
    if (w.found) text = w.rest;
    if (!text) return;
  }
  S.awakeUntil = Date.now() + CFG.general.followUpSeconds * 1000 + 15000;
  S.buffer = (S.buffer + ' ' + text).trim();
  clearTimeout(S.bufTimer);
  S.bufTimer = setTimeout(() => {
    const cmd = S.buffer; S.buffer = '';
    if (cmd) processCommand(cmd);
  }, CFG.behavior.waitSeconds * 1000);
}

function tapToTalk() {
  if (!S.started) return startApp();
  wakeFromScreensaver();
  if (S.ringing) return stopRing(true);
  if (speakingNow) { speechSynthesis.cancel(); }
  S.awakeUntil = Date.now() + CFG.general.followUpSeconds * 1000; S.manual = true;
  beep(880, 100); setState('listening');
  if (!recRunning) startRecognition();
}
function setPaused(p) {
  S.paused = p; $('#pauseBtn').textContent = p ? T('resume') : T('pause');
  setState(S.state);
}

async function processCommand(text) {
  S.manual = false;
  setState('thinking'); $('#heard').textContent = '“' + text + '”';
  try { await route(text); }
  catch (e) { console.error(e); log('error: ' + e.message); await say(CFG.replies.error); }
  S.awakeUntil = Date.now() + CFG.general.followUpSeconds * 1000;
  if (S.state === 'thinking') setState('idle');
}

/* ---------------- Language switching ---------------- */
function detectReplyLang() { return langMode(); }
function oldDetectReplyLang(raw) { /* no longer used */
  if (CFG.language.reply !== 'same') return CFG.language.reply;
  if (/[஀-௿]/.test(raw)) return 'ta';
  if (/\b(pannu|panna|sollu|enna|epdi|eppadi|iruku|irukku|venum|vendam|podu|paaru|pesu|seri|sari|naan|unaku|enaku|ennoda|la pesu|nalla)\b/i.test(raw)) return 'tanglish';
  if (CFG.language.app !== 'en' && CFG.language.listen === 'ta-IN') return 'ta';
  return 'en';
}
function tryLanguageSwitch(text) {
  const L = CFG.language;
  const scores = [['tanglish', L.phrasesTanglish], ['en', L.phrasesEnglish], ['ta', L.phrasesTamil]].map(([lang, ph]) => [lang, bestScore(text, ph)]);
  scores.sort((a, b) => b[1] - a[1]);
  if (scores[0][1] > 0) { switchLanguage(scores[0][0]); return true; }
  return false;
}
function switchLanguage(lang) {
  if (!hasVoiceFor(lang)) { say(CFG.language.noVoiceMessage, null, {}, { lang: S.replyLang }); toast(CFG.language.noVoiceMessage, 6000); return; }
  const L = CFG.language;
  L.mode = lang; S.replyLang = lang;
  saveCfg(); applyLanguage();
  const conf = { en: L.confirmEnglish, ta: L.confirmTamil, tanglish: L.confirmTanglish }[lang];
  if (L.confirmOn) say(conf, 'language switch', {}, { lang }); else restartRecognition();
}

/* =========================================================
   ROUTER: decides which part answers each command
   ========================================================= */
async function route(raw) {
  const t = norm(raw);
  S.replyLang = detectReplyLang(raw);
  if (CFG.kids.on && CFG.kids.active && CFG.kids.blockedWords.some(w => w && t.includes(norm(w)))) return say(CFG.kids.blockedReply, 'kids mode filter');
  if (matchAny(t, CFG.behavior.pausePhrases)) { await say(CFG.replies.paused, 'local'); setPaused(true); return; }
  const handlers = [hVoice, hKids, hCustom, hScene, hBriefing, hEmergency, hTimer, hReminder, hList, hNote, hMusic, hDevice, hTimeDate, hCalc, hExtras, hSourceQuestion];
  for (const h of handlers) { if (await h(raw, t)) return; }
  for (const s of CFG.sources.order) {
    const fn = SOURCES[s];
    if (fn && await fn(raw, t)) return;
  }
  if (!navigator.onLine) return say(CFG.replies.offline, 'offline');
  return say(CFG.replies.notUnderstood, 'none');
}

function handlePending(text) {
  const p = S.pending; S.pending = null; hideConfirm();
  if (matchAny(text, CFG.emergency.yesWords)) { if (p.type === 'emergency') sendEmergency(); }
  else say(T('cancel'));
}

/* ---------------- Voice gender and style ---------------- */
async function hVoice(raw, t) {
  const V = CFG.voice;
  if (!V.genderEnabled) return false;
  const pickStyle = (g) => {
    const list = g === 'male' ? V.maleStyles : V.femaleStyles;
    return list.find(s => s.on && (matchAny(t, s.phrases) || t.includes(norm(s.name))));
  };
  let g = null;
  const fs = bestScore(t, V.phrasesFemale), ms = bestScore(t, V.phrasesMale);
  if (fs || ms) g = fs >= ms ? 'female' : 'male';
  else if (matchAny(t, V.phrasesChange)) g = V.gender === 'male' ? 'female' : 'male';
  if (g) {
    V.gender = g; const st = pickStyle(g); if (st) V[g + 'Style'] = st.name; saveCfg(); refreshSettingsIfOpen();
    await say(st ? fmt(V.confirmStyle, { style: st.name }) : (g === 'male' ? V.confirmMale : V.confirmFemale), 'voice setting');
    return true;
  }
  const dir = matchAny(t, V.phrasesNextStyle) ? 1 : matchAny(t, V.phrasesPrevStyle) ? -1 : 0;
  if (dir) {
    const gg = V.gender === 'male' ? 'male' : 'female';
    const list = (gg === 'male' ? V.maleStyles : V.femaleStyles).filter(s => s.on);
    if (!list.length) return false;
    let i = list.findIndex(s => s.name === V[gg + 'Style']);
    i = (i + dir + list.length) % list.length; V[gg + 'Style'] = list[i].name; saveCfg(); refreshSettingsIfOpen();
    await say(fmt(V.confirmStyle, { style: list[i].name }), 'voice setting');
    return true;
  }
  return false;
}

/* ---------------- Kids mode ---------------- */
async function hKids(raw, t) {
  const K = CFG.kids; if (!K.on) return false;
  if (matchAny(t, K.offPhrases)) { K.active = false; saveCfg(); updateBadges(); await say(K.offReply, 'kids mode'); return true; }
  if (matchAny(t, K.onPhrases)) { K.active = true; saveCfg(); updateBadges(); await say(K.onReply, 'kids mode'); return true; }
  return false;
}

/* ---------------- Custom commands ---------------- */
async function hCustom(raw, t) {
  for (const c of CFG.customCommands) {
    if (!c.on || !matchAny(t, c.phrases)) continue;
    if (c.type === 'url') { await say('Opening.', 'custom command'); window.open(c.value, '_blank'); }
    else if (c.type === 'reply') await say(c.value, 'custom command');
    else if (c.type === 'timer') await startTimer(parseFloat(c.value || '1') * 60, c.phrases[0], 'timer');
    else if (c.type === 'device') { const [id, act] = String(c.value).split(':'); const d = deviceById(id); if (d) await deviceCommand(d, act || 'on', {}); }
    else if (c.type === 'scene') { const sc = CFG.scenes.find(s => norm(s.name) === norm(c.value)); if (sc) await runScene(sc); }
    else await say(c.value, 'custom command');
    return true;
  }
  return false;
}

/* =========================================================
   DEVICES (through the small helper server)
   ========================================================= */
function deviceById(id) { return CFG.devices.find(d => d.id === id || norm(d.name) === norm(id)); }
async function controlDevice(d, action, opts = {}) {
  const url = (CFG.helper.url || '').replace(/\/$/, '') + '/device';
  const body = { deviceId: d.deviceId, localKey: d.localKey, ip: d.ip, version: d.version, profile: d.profile, type: d.type, action, brightness: opts.brightness, color: opts.color };
  log('device ' + d.name + ' -> ' + action + (opts.brightness ? ' ' + opts.brightness + '%' : '') + (opts.color ? ' ' + opts.color : ''));
  try {
    const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 9000);
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Token': CFG.helper.token || '' }, body: JSON.stringify(body), signal: ctrl.signal });
    clearTimeout(tm);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status));
    const N = CFG.nightLampAutoOff;
    if (N.on && d.id === N.device) {
      if (action === 'on') DATA.autoOff[d.id] = Date.now() + N.minutes * 60000; else delete DATA.autoOff[d.id];
      saveData();
    }
    return true;
  } catch (e) { log('device error: ' + e.message); return false; }
}
async function deviceCommand(d, action, opts) {
  const ok = await controlDevice(d, action, opts);
  await say(ok ? CFG.deviceWords.doneReply : CFG.deviceWords.failReply, 'device control', { device: d.name, action });
}
function findAction(t) {
  const W = CFG.deviceWords;
  if (/\btoggle\b/.test(t)) return 'toggle';
  const off = bestScore(t, W.off), on = bestScore(t, W.on);
  if (!off && !on) return null;
  return off >= on ? 'off' : 'on';
}
function findColor(t) {
  const colors = { warm: ['warm', 'yellow', 'மஞ்சள்'], white: ['white', 'வெள்ளை'], cool: ['cool', 'cold white'], red: ['red', 'சிவப்பு'], green: ['green', 'பச்சை'], blue: ['blue', 'நீலம்'], purple: ['purple', 'violet'], orange: ['orange'] };
  for (const [c, words] of Object.entries(colors)) if (words.some(w => phraseAt(t, norm(w)) >= 0)) return c;
  return '';
}
async function hDevice(raw, t) {
  let best = null, bestLen = 0;
  for (const d of CFG.devices) {
    if (!d.on) continue;
    for (const a of [d.name, ...(d.aliases || [])]) {
      const na = norm(a);
      if (na && phraseAt(t, na) >= 0 && na.length > bestLen) { best = d; bestLen = na.length; }
    }
  }
  const all = /\b(all|every)\b|எல்லா/.test(t) && /(light|lights|device|devices|லைட்|everything)/.test(t);
  const action = findAction(t);
  const pct = t.match(/(\d{1,3})\s*(percent|%|சதவீதம்)/);
  const color = findColor(t);
  if (all && action) {
    const res = await Promise.all(CFG.devices.filter(d => d.on).map(d => controlDevice(d, action, {})));
    await say(res.every(Boolean) ? CFG.deviceWords.doneReply : CFG.deviceWords.failReply, 'device control', { device: 'all devices', action });
    return true;
  }
  if (!best) return false;
  if (!action && !pct && !color) return false;
  await deviceCommand(best, action || 'on', { brightness: pct ? Math.min(100, +pct[1]) : undefined, color: color || undefined });
  return true;
}

/* ---------------- Scenes and briefing ---------------- */
async function hScene(raw, t) {
  const sc = CFG.scenes.find(s => s.on && matchAny(t, s.phrases));
  if (!sc) return false;
  await runScene(sc); return true;
}
async function runScene(sc) {
  log('scene: ' + sc.name);
  const ref = parseStyleRef(sc.voiceStyle || (norm(sc.name) === 'good night' ? CFG.voice.goodNightStyle : ''));
  S.styleOverride = ref;
  let failed = [];
  for (const st of sc.steps) {
    if (!st.on) continue;
    if (+st.delaySeconds > 0) await sleep(+st.delaySeconds * 1000);
    const d = deviceById(st.device); if (!d || !d.on) continue;
    const ok = await controlDevice(d, st.action, { brightness: st.brightness === '' ? undefined : +st.brightness, color: st.color || undefined });
    if (!ok) failed.push(d.name);
  }
  if (sc.replyOn) await say(sc.reply, 'scene: ' + sc.name);
  if (failed.length) await say(CFG.deviceWords.failReply, 'scene', { device: failed.join(' and '), action: '' });
  if (sc.runBriefing) await runBriefing();
  S.styleOverride = null;
}
async function hBriefing(raw, t) {
  if (!CFG.briefing.on || !matchAny(t, CFG.briefing.phrases)) return false;
  await runBriefing(); return true;
}
async function runBriefing() {
  if (!CFG.briefing.on) return;
  const lang = S.replyLang, parts = [];
  for (const it of CFG.briefing.items) {
    if (!it.on) continue;
    try {
      if (it.item === 'greeting') parts.push(fmt(CFG.briefing.greeting));
      if (it.item === 'time') parts.push(timeText(lang));
      if (it.item === 'date') parts.push(dateText(lang));
      if (it.item === 'weather' && CFG.sources.weatherOn && navigator.onLine) parts.push(await weatherText(CFG.sources.city, false));
      if (it.item === 'reminders') parts.push(todayRemindersText());
      if (it.item === 'timers' && DATA.timers.length) parts.push('You have ' + DATA.timers.length + ' timers running.');
      if (it.item === 'news' && CFG.sources.newsOn && navigator.onLine) { const n = await newsHeadlines(3); if (n) parts.push('Top news. ' + n); }
    } catch (e) { log('briefing part failed: ' + it.item); }
  }
  await say(parts.join(' '), 'daily briefing');
}

/* ---------------- Emergency ---------------- */
async function hEmergency(raw, t) {
  const E = CFG.emergency;
  if (!E.on || !matchAny(t, E.phrases)) return false;
  if (!E.contacts.some(c => c.phone)) { await say(E.noContactReply, 'emergency'); return true; }
  if (E.confirm) { S.pending = { type: 'emergency' }; showConfirm(E.message); await say(E.confirmQuestion, 'emergency'); S.awakeUntil = Date.now() + 20000; }
  else sendEmergency();
  return true;
}
function emergencyLink(c) {
  const E = CFG.emergency, phone = String(c.phone).replace(/[^\d+]/g, ''), digits = phone.replace(/\+/g, '');
  if (E.method === 'call') return 'tel:' + phone;
  if (E.method === 'sms') return 'sms:' + phone + '?body=' + encodeURIComponent(E.message);
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(E.message);
}
function sendEmergency() {
  hideConfirm();
  const list = CFG.emergency.contacts.filter(c => c.phone);
  if (!list.length) return;
  const box = $('#confirmBox'); box.innerHTML = '';
  box.append(el('div', { class: 'cb-title' }, 'Emergency'), ...list.map(c => el('a', { class: 'btn big danger', href: emergencyLink(c), target: '_blank' }, (c.name || c.phone) + ' →')), el('button', { class: 'btn', onclick: hideConfirm }, T('cancel')));
  box.hidden = false;
  window.open(emergencyLink(list[0]), '_blank');
}
function showConfirm(msg) {
  const box = $('#confirmBox'); box.innerHTML = '';
  box.append(el('div', { class: 'cb-title' }, 'Emergency'), el('p', {}, msg),
    el('button', { class: 'btn big danger', onclick: () => { S.pending = null; sendEmergency(); } }, T('send')),
    el('button', { class: 'btn', onclick: () => { S.pending = null; hideConfirm(); } }, T('cancel')));
  box.hidden = false;
}
function hideConfirm() { $('#confirmBox').hidden = true; }

/* =========================================================
   TIMERS, ALARMS, REMINDERS
   ========================================================= */
const DUR_RE = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|மணி நேரம்|மணிநேரம்|minutes?|mins?|min|நிமிடம்|நிமிடங்கள்|நிமிஷம்|seconds?|secs?|sec|வினாடி)/;
function durationSeconds(t) {
  let total = 0, m; const re = new RegExp(DUR_RE.source, 'g');
  while ((m = re.exec(t))) {
    const n = parseFloat(m[1]), u = m[2];
    if (/^h|மணி/.test(u)) total += n * 3600; else if (/^s|வினாடி/.test(u)) total += n; else total += n * 60;
  }
  if (!total && /half an hour|அரை மணி/.test(t)) total = 1800;
  return total;
}
function parseClock(t) { /* returns Date of next occurrence or null */
  const m = t.match(/\b(\d{1,2})(?:[: ](\d{2}))?\s*(am|pm|a m|p m|மணிக்கு|மணி)?\b/);
  if (!m) return null;
  let h = +m[1], min = m[2] ? +m[2] : 0; const ap = (m[3] || '').replace(' ', '');
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (!ap && /evening|night|இரவு|சாயங்காலம்|saayangalam|raathiri/.test(t) && h < 12) h += 12;
  const d = new Date(); d.setSeconds(0, 0); d.setHours(h, min);
  if (/tomorrow|நாளை|naalaiku|naalai/.test(t)) d.setDate(d.getDate() + 1);
  else if (d <= new Date()) d.setDate(d.getDate() + 1);
  return d;
}
function whenText(ms) {
  const d = new Date(ms), s = Math.round((ms - Date.now()) / 1000);
  if (s < 3600) { const m = Math.floor(s / 60), r = s % 60; return 'in ' + (m ? m + ' minute' + (m > 1 ? 's' : '') : '') + (r && m < 5 ? (m ? ' ' : '') + r + ' seconds' : ''); }
  return 'at ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) + (d.getDate() !== new Date().getDate() ? ' tomorrow' : '');
}
async function startTimer(seconds, name, type = 'timer', at) {
  const end = at || (Date.now() + seconds * 1000);
  const label = name || (type === 'alarm' ? 'alarm' : Math.round(seconds / 60) >= 1 ? Math.round(seconds / 60) + ' minute timer' : seconds + ' second timer');
  DATA.timers.push({ id: Date.now() + Math.random(), name: label, end, type });
  saveData(); renderTimers();
  await say(CFG.timers.setReply, type, { name: label, when: whenText(end) });
}
async function hTimer(raw, t) {
  if (!CFG.timers.on) return false;
  const isTimer = /timer|டைமர்/.test(t), isAlarm = /alarm|wake me|அலாரம்|எழுப்பு|ezhuppu/.test(t);
  if (!isTimer && !isAlarm) return false;
  if (/(cancel|stop|delete|remove|ரத்து|cancel pannu)/.test(t)) {
    const all = /\ball\b|எல்லா/.test(t);
    const named = DATA.timers.find(x => t.includes(norm(x.name)));
    if (all) DATA.timers = []; else if (named) DATA.timers = DATA.timers.filter(x => x !== named); else DATA.timers.pop();
    saveData(); renderTimers(); await say(all ? 'All timers cancelled.' : 'Cancelled.', 'timer'); return true;
  }
  if (/(how much time|time left|what timers|எவ்வளவு நேரம்)/.test(t)) {
    if (!DATA.timers.length) { await say('No timers are running.', 'timer'); return true; }
    await say(DATA.timers.map(x => x.name + ' ' + whenText(x.end).replace('in ', 'has ') + ' left').join('. '), 'timer'); return true;
  }
  if (isAlarm) {
    const at = parseClock(t.replace(DUR_RE, ''));
    const secs = durationSeconds(t);
    if (!at && !secs) { await say('At what time? For example, wake me at 6.', 'alarm'); return true; }
    await startTimer(secs, 'alarm', 'alarm', at ? at.getTime() : undefined); return true;
  }
  const secs = durationSeconds(t);
  if (!secs) { await say('For how long? For example, set a 10 minute timer.', 'timer'); return true; }
  const nm = (t.match(/\b(?:for|called|named)\s+(?!\d)([a-z஀-௿ ]+)$/) || [])[1];
  await startTimer(secs, nm ? nm.trim() + ' timer' : null, 'timer'); return true;
}
async function hReminder(raw, t) {
  if (!CFG.reminders.on) return false;
  if (/(what are|read|list|tell) (my |the )?reminders|reminders today|நினைவூட்டல்கள்/.test(t)) {
    const up = DATA.reminders.filter(r => r.at > Date.now()).sort((a, b) => a.at - b.at);
    await say(up.length ? up.map(r => r.text + ' ' + whenText(r.at)).join('. ') : 'You have no reminders.', 'reminders'); return true;
  }
  const m = t.match(/remind me (?:to |about |that )?(.+)/) || t.match(/(.+) (?:nyabagapaduthu|ninaivu paduthu|நினைவூட்டு)/);
  if (!m) return false;
  let rest = m[1];
  const secs = durationSeconds(rest);
  let at = null;
  if (/\bin \d/.test(rest) && secs) at = Date.now() + secs * 1000;
  else { const c = parseClock(rest.replace(/^.*?\b(at|by)\b/, '')); if (c && /\b(at|by|tomorrow)\b|மணிக்கு/.test(rest)) at = c.getTime(); }
  if (!at) { await say('When should I remind you? For example, remind me to call mom at 5 pm.', 'reminders'); return true; }
  const text = rest.replace(/\b(in \d.*|at \d.*|by \d.*|tomorrow.*)$/, '').trim() || rest;
  DATA.reminders.push({ id: Date.now(), text, at, done: false }); saveData();
  await say(CFG.reminders.setReply, 'reminders', { text, when: whenText(at) }); return true;
}
function todayRemindersText() {
  const end = new Date(); end.setHours(23, 59, 59);
  const list = DATA.reminders.filter(r => !r.done && r.at > Date.now() && r.at <= end.getTime());
  return list.length ? 'Today\'s reminders: ' + list.map(r => r.text + ' ' + whenText(r.at)).join(', ') + '.' : 'No reminders for today.';
}
function ring(timer) {
  S.ringing = { timer, until: Date.now() + CFG.timers.ringSeconds * 1000 };
  const msg = timer.type === 'alarm' ? fmt(CFG.timers.alarmText, { time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) }) : fmt(CFG.timers.ringText, { name: timer.name });
  $('#ringText').textContent = msg; $('#ringBanner').hidden = false;
  notify(msg); wakeFromScreensaver();
  speak(msg);
}
function stopRing(spoken) { S.ringing = null; $('#ringBanner').hidden = true; if (spoken) speak('Okay.'); }
async function snoozeRing() {
  const t = S.ringing && S.ringing.timer; stopRing(false);
  if (t) await startTimer(CFG.timers.snoozeMinutes * 60, t.name, t.type);
}
async function notify(msg) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification(assistantName(), { body: msg, icon: 'icons/icon-192.png', vibrate: [200, 100, 200] });
    else new Notification(assistantName(), { body: msg });
  } catch (e) {}
}

/* =========================================================
   LISTS AND NOTES
   ========================================================= */
function resolveList(name) {
  const keys = Object.keys(DATA.lists);
  const n = norm(name || '');
  if (!n || /shopping|grocery|groceries|மளிகை|kadai/.test(n)) return keys.find(k => /grocer/.test(k)) || CFG.lists.defaultList || keys[0];
  return keys.find(k => norm(k) === n || norm(k).startsWith(n) || n.startsWith(norm(k))) || null;
}
function splitItems(s) { return s.split(/\s*(?:,| and | மற்றும் | um )\s*/).map(x => x.trim()).filter(Boolean); }
async function hList(raw, t) {
  const Lc = CFG.lists; if (!Lc.on) return false;
  if (!/(list|லிஸ்ட்|பட்டியல்)/.test(t)) return false;
  let m;
  if ((m = t.match(/(?:create|make|new) (?:a )?(?:new )?list (?:called |named )?(.+)/))) {
    const k = m[1].trim(); DATA.lists[k] = DATA.lists[k] || []; saveData(); renderListsIfOpen();
    await say('Created the ' + k + ' list.', 'lists'); return true;
  }
  if ((m = t.match(/^(?:please )?(?:add|put) (.+?) (?:to|in|on) (?:my |the )?(?:(.+?) )?list$/)) || (m = t.match(/^(.+?) (?:(\S+) )?(?:list ?la|லிஸ்ட்ல|பட்டியலில்) (?:add pannu|podu|சேர்|add|serthu)/))) {
    const key = resolveList(m[2]) || resolveList(''), items = splitItems(m[1]);
    DATA.lists[key] = DATA.lists[key] || []; items.forEach(i => DATA.lists[key].push({ text: i, done: false }));
    saveData(); renderListsIfOpen(); await say(Lc.addedReply, 'lists', { item: items.join(' and '), list: key }); return true;
  }
  if ((m = t.match(/(?:remove|delete|take off) (.+?) (?:from|off) (?:my |the )?(?:(.+?) )?list/))) {
    const key = resolveList(m[2]) || resolveList(''), items = splitItems(m[1]);
    DATA.lists[key] = (DATA.lists[key] || []).filter(x => !items.some(i => sim(norm(x.text), norm(i)) > 0.75));
    saveData(); renderListsIfOpen(); await say(Lc.removedReply, 'lists', { item: items.join(' and '), list: key }); return true;
  }
  if ((m = t.match(/clear (?:my |the )?(?:(.+?) )?list/))) {
    const key = resolveList(m[1]) || resolveList(''); DATA.lists[key] = []; saveData(); renderListsIfOpen();
    await say(Lc.clearedReply, 'lists', { list: key }); return true;
  }
  if ((m = t.match(/(?:what s|what is|whats|read|tell me)? ?(?:is |what s )?(?:on|in)? ?(?:my |the )?(?:(.+?) )?list/)) || /list(la| ல) enna/.test(t)) {
    const key = resolveList(m && m[1] ? m[1].replace(/^(what s|what is|read|on|in|my|the)\s*/g, '') : '') || resolveList('');
    const items = (DATA.lists[key] || []).filter(x => !x.done).map(x => x.text);
    await say(items.length ? 'On your ' + key + ' list: ' + items.join(', ') + '.' : fmt(Lc.emptyReply, { list: key }), 'lists'); return true;
  }
  return false;
}
async function hNote(raw, t) {
  const N = CFG.notes; if (!N.on) return false;
  let m;
  if ((m = t.match(/^(?:please )?(?:note this down|note down|take a note|make a note|write down|note that|journal|note|குறிப்பு எழுது|note pannu)\s*(?:that )?(.+)$/))) {
    const colon = raw.indexOf(':');
    const text = colon > -1 ? raw.slice(colon + 1).trim() : m[1];
    DATA.notes.unshift({ id: Date.now(), at: Date.now(), text }); saveData(); renderNotesIfOpen();
    await say(N.savedReply, 'notes'); return true;
  }
  if ((m = t.match(/search (?:my )?notes? for (.+)/))) {
    const q = norm(m[1]); const found = DATA.notes.filter(n => norm(n.text).includes(q)).slice(0, 5);
    await say(found.length ? found.map(n => n.text).join('. ') : N.noneReply, 'notes'); return true;
  }
  if (/read (?:my )?notes?|my notes|என் குறிப்புகள்/.test(t)) {
    const day = new Date(); if (/yesterday|நேற்று|netru/.test(t)) day.setDate(day.getDate() - 1);
    const specific = /today|yesterday|நேற்று|இன்று|netru|innaiku/.test(t);
    const list = DATA.notes.filter(n => !specific || new Date(n.at).toDateString() === day.toDateString()).slice(0, 5);
    await say(list.length ? list.map(n => n.text).join('. ') : N.noneReply, 'notes'); return true;
  }
  return false;
}

/* =========================================================
   MUSIC
   ========================================================= */
const music = { audio: null, index: 0, sleepAt: 0, local: [] };
function playlist() { return [...CFG.music.playlist.filter(x => x.url), ...music.local]; }
function playTrack(i) {
  const list = playlist(); if (!list.length) return false;
  music.index = (i + list.length) % list.length;
  music.audio = music.audio || new Audio();
  music.audio.src = list[music.index].url; music.audio.volume = CFG.music.volume;
  music.audio.onended = () => playTrack(music.index + 1);
  music.audio.play().catch(e => log('music error ' + e.message));
  $('#nowPlaying').textContent = '♪ ' + list[music.index].name;
  return true;
}
async function hMusic(raw, t) {
  if (!CFG.music.on) return false;
  const A = music.audio; let m;
  if (/^(play|play a song|play music|play song|play some music)\b|பாட்டு போடு|song podu|paatu podu|music podu/.test(t)) {
    const list = playlist(); const name = t.replace(/^play (a |some )?(song|music)?\s*/, '');
    let i = name ? list.findIndex(x => norm(x.name).includes(name)) : -1;
    if (!list.length) { await say('Your playlist is empty. Add songs in Settings, under Music.', 'music'); return true; }
    await say('Playing ' + list[i >= 0 ? i : music.index].name, 'music'); playTrack(i >= 0 ? i : music.index); return true;
  }
  if (!/(music|song|பாட்டு|paatu|volume|சத்தம்)/.test(t)) return false;
  if ((m = t.match(/(?:sleep timer|stop (?:the )?music in|stop (?:the )?song in)\s*(\d+)/))) { music.sleepAt = Date.now() + (+m[1]) * 60000; await say('Music will fade out in ' + m[1] + ' minutes.', 'music'); return true; }
  if (/(pause|stop)/.test(t)) { if (A) A.pause(); $('#nowPlaying').textContent = ''; await say('Music paused.', 'music'); return true; }
  if (/(resume|continue)/.test(t)) { if (A) A.play(); return true; }
  if (/next/.test(t)) { playTrack(music.index + 1); return true; }
  if (/previous|back|last/.test(t)) { playTrack(music.index - 1); return true; }
  if ((m = t.match(/volume (?:to )?(\d+)/))) { CFG.music.volume = Math.min(1, +m[1] / 100); }
  else if (/volume up|louder|increase/.test(t)) CFG.music.volume = Math.min(1, CFG.music.volume + 0.15);
  else if (/volume down|softer|lower|decrease/.test(t)) CFG.music.volume = Math.max(0.05, CFG.music.volume - 0.15);
  else return false;
  saveCfg(); if (A) A.volume = CFG.music.volume; await say('Volume ' + Math.round(CFG.music.volume * 100) + ' percent.', 'music'); return true;
}

/* =========================================================
   TIME, DATE, CALENDAR (local, no internet)
   ========================================================= */
function timeText(lang) {
  const tm = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return lang === 'ta' ? 'இப்போது நேரம் ' + tm + '.' : lang === 'tanglish' ? 'Ippo time ' + tm + '.' : 'It is ' + tm + '.';
}
function dateText(lang) {
  const o = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  if (lang === 'ta') return 'இன்று ' + new Date().toLocaleDateString('ta-IN', o) + '.';
  const d = new Date().toLocaleDateString('en-IN', o);
  return lang === 'tanglish' ? 'Innaiku ' + d + '.' : 'Today is ' + d + '.';
}
const TAMIL_MONTHS = [['Thai', 'தை', 0, 14], ['Maasi', 'மாசி', 1, 13], ['Panguni', 'பங்குனி', 2, 15], ['Chithirai', 'சித்திரை', 3, 14], ['Vaikasi', 'வைகாசி', 4, 15], ['Aani', 'ஆனி', 5, 15], ['Aadi', 'ஆடி', 6, 17], ['Aavani', 'ஆவணி', 7, 17], ['Purattasi', 'புரட்டாசி', 8, 17], ['Aippasi', 'ஐப்பசி', 9, 18], ['Karthigai', 'கார்த்திகை', 10, 17], ['Margazhi', 'மார்கழி', 11, 16]];
function tamilDate(d = new Date()) {
  let cur = null, start = null;
  for (const y of [d.getFullYear() - 1, d.getFullYear()]) for (const m of TAMIL_MONTHS) {
    const s = new Date(y, m[2], m[3]); if (s <= d && (!start || s > start)) { start = s; cur = m; }
  }
  const day = Math.floor((d - start) / 86400000) + 1;
  return { en: cur[0], ta: cur[1], day };
}
async function hTimeDate(raw, t) {
  const L = S.replyLang;
  if (/டைம்(?! செட்)|டைமு|நேரம்|மணி என்ன|மணி எத்தனை|மணி எவ்வளவு/.test(t) && !/டைமர்|அலாரம்|நிமிட/.test(t)) { await say(timeText(L), 'local clock'); return true; }
  if (/(what s the time|what is the time|what time is it|time now|current time|tell me the time|நேரம் என்ன|மணி என்ன|time enna|time sollu|மணி எத்தனை)/.test(t)) { await say(timeText(L), 'local clock'); return true; }
  if (/(tamil (month|date|calendar)|தமிழ் (மாதம்|தேதி)|tamil maasam)/.test(t)) {
    const td = tamilDate(); await say(L === 'ta' ? 'இன்று ' + td.ta + ' ' + td.day + ' (தோராயமாக).' : 'Today is ' + td.en + ' ' + td.day + ' in the Tamil calendar (approximate).', 'local calendar'); return true;
  }
  if (/டேட்|தேதி|கிழமை|இன்னைக்கு என்ன நாள்|இன்று என்ன நாள்/.test(t)) { await say(dateText(L), 'local calendar'); return true; }
  if (/(what s the date|what is the date|today s date|todays date|what day is (it|today)|which day|date today|தேதி என்ன|இன்று என்ன நாள்|date enna|கிழமை|enna kizhamai)/.test(t)) { await say(dateText(L), 'local calendar'); return true; }
  const m = t.match(/how many days (?:until|till|to|left (?:for|until)) (.+)/);
  if (m) {
    const special = { 'new year': '1 january', christmas: '25 december', pongal: '14 january', diwali: '8 november', 'independence day': '15 august', 'republic day': '26 january' };
    let target = special[m[1].trim()] || m[1];
    let d = new Date(target + ' ' + new Date().getFullYear());
    if (isNaN(d)) d = new Date(target);
    if (isNaN(d)) return false;
    if (d < new Date()) d.setFullYear(d.getFullYear() + 1);
    const days = Math.ceil((d - new Date()) / 86400000);
    await say(days + ' days until ' + m[1] + '.', 'local calendar'); return true;
  }
  return false;
}

/* =========================================================
   CALCULATOR, UNITS, CURRENCY
   ========================================================= */
const UNITS = {
  km: ['length', 1000], kilometer: ['length', 1000], kilometre: ['length', 1000], mile: ['length', 1609.344], meter: ['length', 1], metre: ['length', 1], m: ['length', 1], foot: ['length', 0.3048], feet: ['length', 0.3048], cm: ['length', 0.01], centimeter: ['length', 0.01], inch: ['length', 0.0254], inches: ['length', 0.0254],
  kg: ['mass', 1], kilogram: ['mass', 1], kilo: ['mass', 1], pound: ['mass', 0.45359237], lb: ['mass', 0.45359237], lbs: ['mass', 0.45359237], gram: ['mass', 0.001], g: ['mass', 0.001], ounce: ['mass', 0.0283495],
  liter: ['vol', 1], litre: ['vol', 1], l: ['vol', 1], gallon: ['vol', 3.78541], ml: ['vol', 0.001], milliliter: ['vol', 0.001],
  celsius: ['temp'], centigrade: ['temp'], c: ['temp'], fahrenheit: ['temp'], f: ['temp']
};
const CURR = { dollar: 'USD', dollars: 'USD', usd: 'USD', euro: 'EUR', euros: 'EUR', eur: 'EUR', rupee: 'INR', rupees: 'INR', inr: 'INR', rs: 'INR', dirham: 'AED', dirhams: 'AED', aed: 'AED', yen: 'JPY', jpy: 'JPY', ringgit: 'MYR', myr: 'MYR', sgd: 'SGD', 'singapore dollar': 'SGD', 'singapore dollars': 'SGD', pound: 'GBP', pounds: 'GBP', gbp: 'GBP', riyal: 'SAR', riyals: 'SAR', sar: 'SAR', 'australian dollar': 'AUD', aud: 'AUD', 'canadian dollar': 'CAD', cad: 'CAD' };
function unitKey(w) { w = w.trim(); if (UNITS[w]) return w; for (const s of [w.replace(/s$/, ''), w.replace(/es$/, '')]) if (UNITS[s]) return s; return null; }
function nice(n) { return Math.abs(n) >= 100 ? Math.round(n).toLocaleString('en-IN') : String(round(n)); }
let ratesCache = null;
async function getRates() {
  if (ratesCache && Date.now() - ratesCache.at < 3600000) return ratesCache.rates;
  const r = await fetch('https://open.er-api.com/v6/latest/USD'); const j = await r.json();
  ratesCache = { at: Date.now(), rates: j.rates }; return j.rates;
}
async function hCalc(raw, t) {
  if (!CFG.calculator.on) return false;
  let m;
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*(?:percent|%|சதவீதம்) (?:of|ல) (\d+(?:\.\d+)?)\s*(\w+)?/))) {
    const v = (+m[1]) * (+m[2]) / 100; await say(m[1] + ' percent of ' + m[2] + ' is ' + nice(v) + (m[3] ? ' ' + m[3] : '') + '.', 'calculator'); return true;
  }
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*([a-z]+(?: [a-z]+)?) (?:in|to|into) ([a-z]+(?: [a-z]+)?)$/))) {
    const from = m[2].trim(), to = m[3].trim().replace(/^(indian|us) /, '');
    const cf = CURR[from], ct = CURR[to];
    if (cf && ct && CFG.sources.currencyOn) {
      if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
      try { const rates = await getRates(); const v = (+m[1]) / rates[cf] * rates[ct]; await say(m[1] + ' ' + from + ' is about ' + nice(v) + ' ' + to + '.', 'open.er-api.com exchange rates'); }
      catch (e) { await say(CFG.replies.noLive, 'currency'); }
      return true;
    }
    const uf = unitKey(from), ut = unitKey(to);
    if (uf && ut && UNITS[uf][0] === UNITS[ut][0]) {
      let v;
      if (UNITS[uf][0] === 'temp') { const n = +m[1]; v = /^c/.test(uf) ? (/^f/.test(ut) ? n * 9 / 5 + 32 : n) : (/^c/.test(ut) ? (n - 32) * 5 / 9 : n); }
      else v = (+m[1]) * UNITS[uf][1] / UNITS[ut][1];
      await say(m[1] + ' ' + from + ' is ' + nice(v) + ' ' + to + '.', 'calculator'); return true;
    }
  }
  if ((m = t.match(/square root of (\d+(?:\.\d+)?)/))) { await say('The square root of ' + m[1] + ' is ' + nice(Math.sqrt(+m[1])) + '.', 'calculator'); return true; }
  let expr = t.replace(/^(what s|what is|calculate|how much is|evvalavu|எவ்வளவு)\s*/, '').replace(/\?$/, '')
    .replace(/\bplus\b|கூட்டல்/g, '+').replace(/\bminus\b|கழித்தல்/g, '-').replace(/\b(times|multiplied by|into|x|பெருக்கல்)\b/g, '*')
    .replace(/\b(divided by|by|வகுத்தல்)\b/g, '/').replace(/(\d+(?:\.\d+)?) squared/g, '($1*$1)').replace(/\s+/g, '');
  if (/^[\d.+\-*/()]+$/.test(expr) && /\d[+\-*/]\d|\)\*|\d\*\(/.test(expr)) {
    try { const v = Function('"use strict";return (' + expr + ')')(); if (isFinite(v)) { await say('That is ' + nice(v) + '.', 'calculator'); return true; } } catch (e) {}
  }
  return false;
}

/* ---------------- Fun extras ---------------- */
const JOKES = ['Why did the light bulb fail school? It was not very bright.', 'Why did the phone wear glasses? It lost its contacts.', 'I told my fan a joke. It was a big hit, it just kept spinning.', 'Why was the math book sad? It had too many problems.', 'What do you call a sleeping bull? A bulldozer.'];
const FACTS = ['Honey never spoils. Archaeologists found honey in old Egyptian tombs that was still good to eat.', 'An octopus has three hearts.', 'Bananas are berries, but strawberries are not.', 'Tamil is one of the oldest living languages in the world, with literature over two thousand years old.', 'A day on Venus is longer than a year on Venus.'];
const pick = a => a[Math.floor(Math.random() * a.length)];
async function hExtras(raw, t) {
  const X = CFG.sources; let m;
  if (X.jokeOn && /(tell me a joke|joke sollu|say a joke|another joke|ஜோக் சொல்|ஜோக்)/.test(t)) {
    if (canUseAI()) { const r = await askAI('Tell me one short, clean, original joke.', {}); if (r) { await say(r, 'AI joke'); return true; } }
    await say(pick(JOKES), 'local jokes'); return true;
  }
  if (X.interestingOn && /(something interesting|fun fact|tell me a fact|interesting fact|சுவாரஸ்யம்)/.test(t)) {
    if (canUseAI()) { const r = await askAI('Tell me one surprising, true fun fact in two short sentences.', {}); if (r) { await say(r, 'AI fact'); return true; } }
    await say(pick(FACTS), 'local facts'); return true;
  }
  if (X.singOn && /(sing a song|sing something|paatu paadu|பாட்டு பாடு)/.test(t)) {
    await say('La la la! Your lights are bright, your home is warm, I am here to help through every storm. La la la!', 'local song'); return true;
  }
  if (X.coinOn && /(flip a coin|toss a coin|coin toss|flip coin|பூவா தலையா|poova thalaiya)/.test(t)) { await say(Math.random() < 0.5 ? 'Heads!' : 'Tails!', 'local'); return true; }
  if (X.diceOn && /roll (a |the )?(dice|die)|dice podu/.test(t)) { await say('You rolled a ' + (1 + Math.floor(Math.random() * 6)) + '.', 'local'); return true; }
  if (X.randomNumberOn && (m = t.match(/random number(?: between (\d+) and (\d+))?/))) {
    const a = m[1] ? +m[1] : 1, b = m[2] ? +m[2] : 100; await say('Your number is ' + (a + Math.floor(Math.random() * (b - a + 1))) + '.', 'local'); return true;
  }
  return false;
}
async function hSourceQuestion(raw, t) {
  if (!CFG.sources.sourceQuestionOn || !matchAny(t, CFG.sources.sourcePhrases)) return false;
  await say(DATA.lastSource ? 'That came from ' + DATA.lastSource + '.' : 'I have not answered anything yet.'); return true;
}

/* =========================================================
   LIVE ANSWER SOURCES
   ========================================================= */
const WMO = { 0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'cloudy', 45: 'foggy', 48: 'foggy', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 80: 'rain showers', 81: 'rain showers', 82: 'heavy rain showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail' };
async function weatherText(city, tomorrow) {
  const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(city))).json();
  if (!g.results || !g.results.length) return 'Sorry, I could not find the city ' + city + '.';
  const p = g.results[0];
  const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`)).json();
  if (tomorrow) {
    const i = 1;
    return `Tomorrow in ${p.name}: ${WMO[w.daily.weather_code[i]] || 'mixed weather'}, between ${Math.round(w.daily.temperature_2m_min[i])} and ${Math.round(w.daily.temperature_2m_max[i])} degrees, with a ${w.daily.precipitation_probability_max[i]} percent chance of rain.`;
  }
  const c = w.current;
  return `In ${p.name} it is ${Math.round(c.temperature_2m)} degrees, ${WMO[c.weather_code] || 'mixed weather'}${c.precipitation > 0 ? ', and it is raining now' : ''}. Today: up to ${Math.round(w.daily.temperature_2m_max[0])} degrees, ${w.daily.precipitation_probability_max[0]} percent chance of rain.`;
}
async function newsHeadlines(n) {
  const base = (CFG.helper.url || '').replace(/\/$/, '');
  for (const feed of CFG.sources.newsFeeds) {
    try {
      const r = await fetch(base + '/rss?url=' + encodeURIComponent(feed), { headers: { 'X-Token': CFG.helper.token || '' } });
      if (!r.ok) continue;
      const xml = new DOMParser().parseFromString(await r.text(), 'text/xml');
      const titles = [...xml.querySelectorAll('item > title')].map(x => x.textContent.replace(/\s+-\s+[^-]+$/, '').trim()).slice(0, n);
      if (titles.length) { DATA.lastSource = 'RSS feed ' + new URL(feed).hostname; return titles.join('. ') + '.'; }
    } catch (e) { log('rss failed ' + feed); }
  }
  return '';
}
const LIVE_WORDS = /\b(today|now|latest|current|live|score|weather|price|rate|news|tonight|tomorrow|yesterday)\b/;
const SOURCES = {
  async weather(raw, t) {
    if (!CFG.sources.weatherOn || !/(weather|rain|raining|temperature|forecast|humid|hot outside|cold outside|மழை|வானிலை|வெயில்|mazhai|veyil)/.test(t)) return false;
    if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
    const m = t.match(/\b(?:in|at|for)\s+([a-z ]+?)(?:\s+(?:now|today|tomorrow|this week|right now))?$/);
    const tm = t.match(/(\S+?)(?:ல|il|la) (?:மழை|mazhai|வானிலை)/);
    const city = (m && m[1]) || (tm && tm[1]) || CFG.sources.city;
    try { await say(await weatherText(city, /tomorrow|நாளை|naalaiku/.test(t)), 'Open-Meteo weather'); }
    catch (e) { await say(CFG.replies.noLive, 'weather failed'); }
    return true;
  },
  async news(raw, t) {
    if (!CFG.sources.newsOn || !/(news|headlines|செய்தி|seithi)/.test(t)) return false;
    if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
    const h = await newsHeadlines(CFG.sources.newsCount);
    if (h) { await say('Here are the top headlines. ' + h); return true; }
    if (canUseAI() && CFG.ai.provider === 'gemini' && CFG.ai.googleSearchGrounding) {
      const r = await askAI('Give me the top ' + CFG.sources.newsCount + ' news headlines in India today, one short sentence each. If you cannot find live news, say so.', { grounding: true });
      if (r) { await say(r, 'Gemini with Google Search (the news helper server was not reachable)'); return true; }
    }
    await say('I could not get the news. Start the helper server for news feeds, or use Gemini with Google Search.', 'news failed'); return true;
  },
  async sports(raw, t) {
    if (!CFG.sources.sportsOn || !/(cricket|match|score|ipl|world cup|football|kabaddi|கிரிக்கெட்|ஸ்கோர்|மேட்ச்)/.test(t)) return false;
    if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
    if (CFG.ai.provider === 'gemini' && CFG.ai.googleSearchGrounding && canUseAI()) {
      const r = await askAI(raw + ' (Use live search results. Give the latest score or match status in two short sentences. If you cannot find live data, say clearly that you are not sure.)', { grounding: true });
      if (r) { await say(r, 'Gemini with Google Search'); return true; }
    }
    if (CFG.sources.cricApiKey) {
      try {
        const j = await (await fetch('https://api.cricapi.com/v1/currentMatches?offset=0&apikey=' + encodeURIComponent(CFG.sources.cricApiKey))).json();
        let list = (j.data || []);
        if (/india/.test(t)) list = list.filter(x => /india/i.test(x.name));
        if (list.length) { await say(list.slice(0, 3).map(x => x.name + ': ' + x.status).join('. '), 'CricAPI'); return true; }
        await say('CricAPI shows no matching live match right now.', 'CricAPI'); return true;
      } catch (e) { log('cricapi failed'); }
    }
    await say('Sorry, I do not have live scores right now. Use Gemini with Google Search or add a free CricAPI key in Settings.', 'no live sports source'); return true;
  },
  async dictionary(raw, t) {
    if (!CFG.sources.dictionaryOn) return false;
    const m = t.match(/(?:meaning of|define|definition of|what does) ([a-z]+)(?: mean)?/) || t.match(/([a-z]+) (?:meaning|artham|அர்த்தம்)/);
    if (!m) return false;
    if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
    try {
      const j = await (await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(m[1]))).json();
      const d = j[0].meanings[0];
      await say(m[1] + ', ' + d.partOfSpeech + ': ' + d.definitions[0].definition, 'Free Dictionary API'); return true;
    } catch (e) { return false; }
  },
  async wikipedia(raw, t) {
    if (!CFG.sources.wikipediaOn || LIVE_WORDS.test(t)) return false;
    const m = t.match(/^(?:who is|who was|who are|what is|what are|what was|tell me about|tell me something about)\s+(?:the |a |an )?(.+)$/) || t.match(/^(.+?)\s+(?:யார்|என்றால் என்ன|பற்றி சொல்|pathi sollu|yaar)$/);
    if (!m || m[1].split(' ').length > 6) return false;
    if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
    const lang = S.replyLang === 'ta' ? 'ta' : 'en';
    try {
      const s = await (await fetch(`https://${lang}.wikipedia.org/w/api.php?action=opensearch&limit=1&format=json&origin=*&search=` + encodeURIComponent(m[1]))).json();
      const title = s[1] && s[1][0]; if (!title) return false;
      const sum = await (await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/` + encodeURIComponent(title.replace(/ /g, '_')))).json();
      if (!sum.extract || sum.type === 'disambiguation') return false;
      const sentences = sum.extract.match(/[^.!?।]+[.!?।]+/g) || [sum.extract];
      await say(sentences.slice(0, CFG.sources.wikipediaSentences).join(' '), 'Wikipedia (' + title + ')'); return true;
    } catch (e) { return false; }
  },
  async ai(raw, t) {
    if (!CFG.ai.enabled) return false;
    if (!navigator.onLine) { await say(CFG.replies.offline, 'offline'); return true; }
    if (!aiKey()) { await say(CFG.replies.noKey, 'no AI key'); return true; }
    const r = await askAI(raw, { grounding: true, history: true, devices: true });
    if (r === null) { await say(S.aiBusy ? CFG.replies.aiBusy : CFG.replies.error, 'AI error'); return true; }
    const j = parseActionJson(r);
    if (j && j.type === 'device') {
      const d = deviceById(j.device || '');
      if (d) { await deviceCommand(d, j.action || 'on', { brightness: j.brightness, color: j.color }); return true; }
    }
    if (j && j.type === 'scene') { const sc = CFG.scenes.find(s => norm(s.name) === norm(j.scene || '')); if (sc) { await runScene(sc); return true; } }
    await say(r, aiName());
    return true;
  }
};

/* =========================================================
   AI PROVIDERS (Gemini or Groq, your own free key)
   ========================================================= */
function aiKey() { return CFG.ai.provider === 'free' ? 'free' : CFG.ai.provider === 'gemini' ? CFG.ai.geminiKey : CFG.ai.groqKey; }
function aiName() { return CFG.ai.provider === 'free' ? 'the free AI (Pollinations)' : CFG.ai.provider === 'gemini' ? 'Google Gemini' + (CFG.ai.googleSearchGrounding ? ' with Google Search' : '') : 'Groq (' + CFG.ai.groqModel + ')'; }
function canUseAI() { return CFG.ai.enabled && navigator.onLine && !!aiKey(); }
function parseActionJson(r) {
  if (!/"type"\s*:/.test(r)) return null;
  const m = r.match(/\{[\s\S]*\}/); if (!m) return null;
  try { return JSON.parse(m[0]); } catch (e) { return null; }
}
function systemPrompt(opts) {
  const A = CFG.ai;
  let s = fmt(CFG.kids.on && CFG.kids.active ? CFG.kids.prompt : A.systemPrompt);
  s += `\nYour name is ${assistantName()}. You are ${CFG.general.selfDescription}. Your replies are read aloud, so never use markdown, lists, symbols or emojis.`;
  s += `\nCurrent date and time: ${new Date().toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}. The user's city is ${CFG.sources.city}.`;
  const L = S.replyLang;
  if (L === 'ta') s += '\nReply in Tamil, written in Tamil script.';
  else if (L === 'tanglish') s += '\nReply in Tanglish: Tamil written in English letters, mixed naturally with English words (for example: "Seri, naan light on panniten"). Keep device names and numbers in English.';
  else s += '\nReply in English (Indian English is fine).';
  if (opts.devices && A.deviceJsonFromAI) {
    const devs = CFG.devices.filter(d => d.on).map(d => `${d.id} (${d.name}, ${d.room})`).join('; ');
    const scenes = CFG.scenes.filter(x => x.on).map(x => x.name).join(', ');
    s += `\nSmart home devices: ${devs}. Scenes: ${scenes}.\nIf the user asks to control a device, reply ONLY with JSON like {"type":"device","device":"<id>","action":"on"|"off","brightness":0-100 (optional),"color":"warm|white|red|..." (optional)}. If the user asks for a scene, reply ONLY with {"type":"scene","scene":"<scene name>"}. Otherwise reply with normal spoken text.`;
  }
  s += '\nIf you are not sure, or you cannot get live data, say so honestly. Never invent scores, news or weather.';
  return s;
}
async function askAI(text, opts = {}) {
  const A = CFG.ai; const sys = systemPrompt(opts);
  const hist = opts.history ? DATA.history.slice(-A.memoryMessages) : [];
  try {
    let reply = '';
    if (A.provider === 'gemini') {
      const body = {
        system_instruction: { parts: [{ text: sys }] },
        contents: [...hist.map(h => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.text }] })), { role: 'user', parts: [{ text }] }],
        generationConfig: { temperature: +A.temperature, maxOutputTokens: +A.maxReplyTokens }
      };
      if (/2\.5-flash/.test(A.geminiModel)) body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      if (opts.grounding && A.googleSearchGrounding) body.tools = [{ google_search: {} }];
      const call = (b) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(A.geminiModel)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': A.geminiKey }, body: JSON.stringify(b) });
      let r = await call(body);
      if (!r.ok && body.tools) { log('Gemini grounding not allowed, retrying without it'); delete body.tools; r = await call(body); }
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message) || 'Gemini error ' + r.status);
      reply = ((j.candidates || [])[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    } else if (A.provider === 'free') {
      S.aiBusy = false;
      const r = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'openai', messages: [{ role: 'system', content: sys }, ...hist.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.text })), { role: 'user', content: text }] })
      });
      if (r.status === 402 || r.status === 429) { S.aiBusy = true; throw new Error('free AI limit, wait a little'); }
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && (j.error.message || j.error)) || 'Free AI error ' + r.status);
      reply = (j.choices?.[0]?.message?.content || '').trim();
    } else {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + A.groqKey },
        body: JSON.stringify({ model: A.groqModel, temperature: +A.temperature, max_tokens: +A.maxReplyTokens, messages: [{ role: 'system', content: sys }, ...hist.map(h => ({ role: h.role === 'user' ? 'user' : 'assistant', content: h.text })), { role: 'user', content: text }] })
      });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message) || 'Groq error ' + r.status);
      reply = (j.choices?.[0]?.message?.content || '').trim();
    }
    reply = reply.replace(/```(?:json)?/g, '').replace(/[*#_`]/g, '').trim();
    if (opts.history) { DATA.history.push({ role: 'user', text }, { role: 'model', text: reply }); DATA.history = DATA.history.slice(-Math.max(2, A.memoryMessages)); saveData(); }
    return reply || null;
  } catch (e) { log('AI error: ' + e.message); toast('AI: ' + e.message, 6000); return null; }
}

/* =========================================================
   SCREEN: wake lock, screensaver, battery, clock
   ========================================================= */
let wakeLock = null, fallbackVideo = null;
async function syncWakeLock() {
  if (!CFG.behavior.keepScreenOn) {
    if (wakeLock) { const w = wakeLock; wakeLock = null; w.release().catch(() => {}); }
    if (fallbackVideo) { fallbackVideo.pause(); fallbackVideo.remove(); fallbackVideo = null; }
    S.wakeMethod = 'off'; return;
  }
  if (document.visibilityState !== 'visible') return;
  if ('wakeLock' in navigator) {
    try {
      if (!wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; setTimeout(syncWakeLock, 1500); });
      }
      S.wakeMethod = 'Screen Wake Lock API'; return;
    } catch (e) { log('wake lock failed: ' + e.message); }
  }
  if (CFG.behavior.screenFallbackVideo && !fallbackVideo) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 2;
      const ctx = c.getContext('2d'); let f = 0; setInterval(() => { ctx.fillStyle = (f++ % 2) ? '#000' : '#010101'; ctx.fillRect(0, 0, 2, 2); }, 1000);
      fallbackVideo = el('video', { muted: true, playsinline: true, loop: true, style: 'position:fixed;width:1px;height:1px;opacity:0.01;bottom:0;right:0;pointer-events:none' });
      fallbackVideo.muted = true; fallbackVideo.srcObject = c.captureStream(1);
      document.body.append(fallbackVideo); await fallbackVideo.play();
      S.wakeMethod = 'hidden video fallback (may not work on every phone)';
      toast('Keep-screen-on is using a fallback trick. It may not work on every phone.');
    } catch (e) { S.wakeMethod = 'not supported'; }
  }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { syncWakeLock(); if (S.started) startRecognition(); } });

function wakeFromScreensaver() { S.lastActivity = Date.now(); if (!$('#screensaver').hidden) { $('#screensaver').hidden = true; } }
function updateScreensaver() {
  const ss = $('#screensaver'), C = CFG.screensaver;
  if (!C.on) { ss.hidden = true; return; }
  if (ss.hidden && Date.now() - S.lastActivity > C.minutes * 60000 && !speakingNow && !S.ringing && currentPage === 'home') ss.hidden = false;
  if (!ss.hidden) {
    const now = new Date();
    ss.style.background = C.pureBlack ? '#000' : 'rgba(0,0,0,0.92)';
    ss.style.setProperty('--ss-op', C.dim);
    ss.className = 'ss-' + C.clockStyle;
    $('#ssClock').textContent = now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: C.clockStyle === 'digital' ? '2-digit' : undefined });
    $('#ssDate').textContent = C.clockStyle === 'minimal' ? '' : now.toLocaleDateString(langMode() === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  }
}

let battery = null;
async function initBattery() {
  if (!navigator.getBattery) return;
  try { battery = await navigator.getBattery(); battery.addEventListener('levelchange', updateBattery); battery.addEventListener('chargingchange', updateBattery); updateBattery(); } catch (e) {}
}
function updateBattery() {
  const b = $('#battery');
  if (!battery || !CFG.battery.show) { b.textContent = ''; return; }
  const lvl = Math.round(battery.level * 100);
  b.textContent = (battery.charging ? '⚡' : '🔋') + lvl + '%';
  if (CFG.battery.warnOn && battery.charging && lvl >= CFG.battery.warnAt) {
    if (!DATA.batteryWarned) { DATA.batteryWarned = true; saveData(); const msg = fmt(CFG.battery.warnText, { level: lvl }); toast(msg, 8000); if (S.started) speak(msg); }
  } else if (DATA.batteryWarned && (!battery.charging || lvl < CFG.battery.warnAt - 5)) { DATA.batteryWarned = false; saveData(); }
}

function renderTimers() {
  const bar = $('#timersBar'); bar.innerHTML = '';
  for (const tm of DATA.timers) {
    const left = Math.max(0, Math.round((tm.end - Date.now()) / 1000));
    const txt = tm.type === 'alarm' ? '⏰ ' + new Date(tm.end).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '⏱ ' + (left >= 3600 ? Math.floor(left / 3600) + ':' : '') + pad(Math.floor(left % 3600 / 60)) + ':' + pad(left % 60);
    bar.append(el('button', { class: 'chip', title: 'Tap to cancel', onclick: () => { DATA.timers = DATA.timers.filter(x => x !== tm); saveData(); renderTimers(); } }, txt + ' ' + tm.name + ' ✕'));
  }
}

let lastMinuteKey = '';
function tick() {
  const now = new Date();
  if (CFG.look.showClock) {
    $('#clock').textContent = now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: CFG.look.showSeconds ? '2-digit' : undefined });
    $('#dateLine').textContent = now.toLocaleDateString(langMode() === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  /* timers */
  const due = DATA.timers.filter(x => x.end <= Date.now());
  if (due.length) { DATA.timers = DATA.timers.filter(x => x.end > Date.now()); saveData(); if (S.started) ring(due[0]); }
  if (DATA.timers.length || due.length) renderTimers();
  if (S.ringing) {
    if (Date.now() > S.ringing.until) stopRing(false);
    else if (!speakingNow && now.getSeconds() % 2 === 0) { beep(988, 180, 0.3); setTimeout(() => beep(784, 180, 0.3), 250); }
  }
  /* reminders */
  for (const r of DATA.reminders) if (!r.done && r.at <= Date.now()) { r.done = true; saveData(); const msg = fmt(CFG.reminders.dueText, { text: r.text }); notify(msg); if (S.started) speak(msg); }
  /* night lamp auto-off */
  for (const [id, at] of Object.entries(DATA.autoOff)) if (at <= Date.now()) { delete DATA.autoOff[id]; saveData(); const d = deviceById(id); if (d && CFG.nightLampAutoOff.on) controlDevice(d, 'off'); }
  /* home schedules (once per minute) */
  const mk = now.toDateString() + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
  if (mk !== lastMinuteKey) {
    lastMinuteKey = mk;
    if (CFG.schedules.on) CFG.schedules.rules.forEach((r, i) => {
      const key = i + '|' + mk;
      if (r.on && r.time === pad(now.getHours()) + ':' + pad(now.getMinutes()) && (r.days || []).includes(now.getDay()) && !DATA.scheduleRuns[key]) {
        DATA.scheduleRuns = { [key]: 1 }; saveData();
        const d = deviceById(r.device); if (d) { log('schedule: ' + d.name + ' ' + r.action); controlDevice(d, r.action); }
      }
    });
  }
  /* music sleep timer with fade */
  if (music.sleepAt && music.audio) {
    const left = music.sleepAt - Date.now(), fade = CFG.music.fadeSeconds * 1000;
    if (left <= 0) { music.audio.pause(); music.audio.volume = CFG.music.volume; music.sleepAt = 0; $('#nowPlaying').textContent = ''; }
    else if (left < fade) music.audio.volume = CFG.music.volume * left / fade;
  }
  /* awake timeout */
  if (S.state === 'idle') setState('idle');
  updateScreensaver();
}

/* =========================================================
   LOOK, LANGUAGE AND PAGES
   ========================================================= */
function applyLook() {
  const L = CFG.look, r = document.documentElement.style;
  r.setProperty('--bg', L.background); r.setProperty('--panel', L.panel); r.setProperty('--text', L.text); r.setProperty('--accent', L.accent);
  r.setProperty('--scale', L.fontScale);
  $('#clockWrap').hidden = !L.showClock;
  document.querySelector('meta[name=theme-color]').setAttribute('content', L.background);
  $('#name').textContent = assistantName();
  setState(S.state);
}
function applyLanguage() {
  document.documentElement.lang = langMode() === 'ta' ? 'ta' : 'en';
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T(e.dataset.t); });
  $('#pauseBtn').textContent = S.paused ? T('resume') : T('pause');
  updateLangButton();
  if (S.lastListenLang && S.lastListenLang !== listenLang()) restartRecognition();
}
function updateLangButton() {
  $('#langBtn').textContent = { en: 'English', ta: 'தமிழ்', tanglish: 'Tanglish' }[langMode()];
}
function cycleLanguage() {
  const order = ['en', 'ta', 'tanglish'];
  const cur = langMode();
  switchLanguage(order[(order.indexOf(cur) + 1) % 3]);
}
function updateBadges() {
  $('#offlineBadge').hidden = navigator.onLine;
  $('#kidsBadge').hidden = !(CFG.kids.on && CFG.kids.active);
}
window.addEventListener('online', updateBadges);
window.addEventListener('offline', updateBadges);

function showPage(p) {
  currentPage = p;
  document.querySelectorAll('.page').forEach(x => x.hidden = x.id !== 'page-' + p);
  $('#home').hidden = p !== 'home';
  if (p === 'settings') renderSettings();
  if (p === 'lists') renderLists();
  if (p === 'notes') renderNotes();
  if (p === 'log') renderLog();
  if (p === 'help') renderHelp();
  window.scrollTo(0, 0);
}
function renderLog() {
  const box = $('#logBody'); box.innerHTML = '';
  box.append(el('p', { class: 'muted' }, CFG.behavior.debugLog ? 'Newest first. Shows which source answered each question.' : 'The debug log is OFF. Turn it on in Settings → Behavior → Debug log.'));
  box.append(el('pre', { class: 'log' }, DATA.log.join('\n')));
  box.append(el('button', { class: 'btn', onclick: () => { DATA.log = []; saveData(); renderLog(); } }, 'Clear log'));
}

/* ---------------- Lists page ---------------- */
let openList = null;
function renderListsIfOpen() { if (currentPage === 'lists') renderLists(); }
function renderLists() {
  const box = $('#listsBody'); box.innerHTML = '';
  const keys = Object.keys(DATA.lists); if (!openList || !DATA.lists[openList]) openList = keys[0];
  const tabs = el('div', { class: 'tabs' }, keys.map(k => el('button', { class: 'chip' + (k === openList ? ' on' : ''), onclick: () => { openList = k; renderLists(); } }, k + ' (' + DATA.lists[k].length + ')')));
  tabs.append(el('button', { class: 'chip', onclick: () => { const n = prompt(T('newList')); if (n) { DATA.lists[n.trim()] = []; openList = n.trim(); saveData(); renderLists(); } } }, '+ ' + T('newList')));
  box.append(tabs);
  if (!openList) return;
  const items = DATA.lists[openList];
  const ul = el('div', { class: 'items' });
  items.forEach((it, i) => {
    ul.append(el('div', { class: 'row' },
      el('input', { type: 'checkbox', ...(it.done ? { checked: true } : {}), onchange: e => { it.done = e.target.checked; saveData(); } }),
      el('input', { class: 'grow', value: it.text, onchange: e => { it.text = e.target.value; saveData(); } }),
      el('button', { class: 'btn sm', onclick: () => { if (i > 0) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; saveData(); renderLists(); } } }, '↑'),
      el('button', { class: 'btn sm danger', onclick: () => { items.splice(i, 1); saveData(); renderLists(); } }, '✕')));
  });
  box.append(ul);
  const inp = el('input', { class: 'grow', placeholder: T('addItem') });
  const add = () => { if (inp.value.trim()) { items.push({ text: inp.value.trim(), done: false }); saveData(); renderLists(); } };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  box.append(el('div', { class: 'row' }, inp, el('button', { class: 'btn', onclick: add }, T('add'))));
  box.append(el('div', { class: 'row' },
    el('button', { class: 'btn', onclick: () => { DATA.lists[openList] = []; saveData(); renderLists(); } }, T('clearList')),
    el('button', { class: 'btn', onclick: () => { const n = prompt('Rename list', openList); if (n && n !== openList) { DATA.lists[n] = DATA.lists[openList]; delete DATA.lists[openList]; openList = n; saveData(); renderLists(); } } }, 'Rename'),
    el('button', { class: 'btn danger', onclick: () => { if (confirm('Delete the list "' + openList + '"?')) { delete DATA.lists[openList]; openList = null; saveData(); renderLists(); } } }, T('del') + ' list')));
}

/* ---------------- Notes page ---------------- */
function renderNotesIfOpen() { if (currentPage === 'notes') renderNotes(); }
function renderNotes(q = '') {
  const box = $('#notesBody'); box.innerHTML = '';
  const search = el('input', { class: 'grow', placeholder: T('search'), value: q, oninput: e => { renderNotesList(e.target.value); } });
  const newNote = el('textarea', { rows: 2, placeholder: 'Write a note…' });
  box.append(el('div', { class: 'row' }, search),
    el('div', { class: 'row' }, newNote, el('button', { class: 'btn', onclick: () => { if (newNote.value.trim()) { DATA.notes.unshift({ id: Date.now(), at: Date.now(), text: newNote.value.trim() }); saveData(); renderNotes(); } } }, T('add'))),
    el('div', { id: 'notesList' }),
    el('button', { class: 'btn', onclick: exportNotes }, T('exportNotes')));
  renderNotesList(q);
}
function renderNotesList(q) {
  const list = $('#notesList'); list.innerHTML = '';
  DATA.notes.filter(n => !q || norm(n.text).includes(norm(q))).forEach(n => {
    list.append(el('div', { class: 'note' }, el('div', { class: 'muted' }, new Date(n.at).toLocaleString('en-IN')),
      el('textarea', { rows: 2, onchange: e => { n.text = e.target.value; saveData(); } }, n.text),
      el('button', { class: 'btn sm danger', onclick: () => { DATA.notes = DATA.notes.filter(x => x !== n); saveData(); renderNotesList(q); } }, T('del'))));
  });
}
function download(name, text, type = 'text/plain') {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove();
}
function exportNotes() { download('my-notes.txt', DATA.notes.map(n => new Date(n.at).toLocaleString('en-IN') + '\n' + n.text).join('\n\n')); }

/* =========================================================
   START
   ========================================================= */
async function startApp() {
  if (S.started) return;
  S.started = true; $('#startOverlay').hidden = true;
  loadVoices();
  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  syncWakeLock();
  if (!SR) toast('This browser cannot listen. Please use Google Chrome on Android.', 10000);
  if (CFG.general.greetingOn) await speak(fmt(CFG.general.greeting)); else startRecognition();
  if (!speakingNow) startRecognition();
}

function init() {
  loadAll();
  S.replyLang = langMode();
  applyLook(); applyLanguage(); updateBadges(); initBattery(); renderTimers();
  $('#talkBtn').onclick = tapToTalk;
  $('#orb').onclick = tapToTalk;
  $('#pauseBtn').onclick = () => { setPaused(!S.paused); if (!S.paused) startRecognition(); };
  $('#langBtn').onclick = cycleLanguage;
  document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => showPage(b.dataset.page));
  $('#ringStop').onclick = () => stopRing(false);
  $('#ringSnooze').onclick = snoozeRing;
  $('#startOverlay').onclick = startApp;
  $('#screensaver').onclick = () => wakeFromScreensaver();
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { S.lastActivity = Date.now(); }, true));
  setInterval(tick, 1000); tick();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(e => log('service worker failed: ' + e.message));
  if (typeof loadLocalMusic === 'function') loadLocalMusic();
}
document.addEventListener('DOMContentLoaded', init);
