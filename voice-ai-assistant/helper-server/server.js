/* =========================================================
   Voice AI helper server  (free, runs on your PC or on the
   old phone with Termux). It talks to your Tuya / Smart Life
   bulbs on your home Wi-Fi, and reads news RSS feeds.

   Start:   npm install     (once)
            node server.js
   Options: PORT=8787 TOKEN=mysecret node server.js
   ========================================================= */
const http = require('http');
const https = require('https');
const TuyAPI = require('tuyapi');

const PORT = +process.env.PORT || 8787;
const TOKEN = process.env.TOKEN || '';   // optional: same value as "Token" in the app's Settings

/* Tuya data points (DPS) for each device profile */
const PROFILES = {
  'bulb-v2': { power: '20', mode: '21', bright: '22', temp: '23', colour: '24', bMin: 10, bMax: 1000, tMax: 1000, v2: true },
  'bulb-v1': { power: '1', mode: '2', bright: '3', temp: '4', colour: '5', bMin: 25, bMax: 255, tMax: 255, v2: false },
  plug: { power: '1' }, switch: { power: '1' }, fan: { power: '1' }
};
const NAMED = { red: '#ff0000', green: '#00ff00', blue: '#0000ff', purple: '#8000ff', orange: '#ff8000', pink: '#ff4080' };

function hexToHsv(hex) {
  const n = parseInt(hex.replace('#', ''), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: Math.round((h * 60 + 360) % 360), s: max ? d / max : 0, v: max };
}
function colourValue(hex, p, brightPct) {
  const { h, s, v } = hexToHsv(hex);
  const val = brightPct ? brightPct / 100 : v;
  if (p.v2) return h.toString(16).padStart(4, '0') + Math.round(s * 1000).toString(16).padStart(4, '0') + Math.round(val * 1000).toString(16).padStart(4, '0');
  // v1 format: rrggbb0hhhssvv
  const c = hex.replace('#', '').toLowerCase();
  return c + '0' + h.toString(16).padStart(3, '0') + Math.round(s * 255).toString(16).padStart(2, '0') + Math.round(val * 255).toString(16).padStart(2, '0');
}

function buildDps(b, p) {
  const dps = {};
  if (b.action === 'off') { dps[p.power] = false; return dps; }
  if (b.action === 'on') dps[p.power] = true;
  if (!p.bright) return dps;
  const color = (b.color || '').toLowerCase();
  if (color === 'warm' || color === 'white' || color === 'cool') {
    dps[p.mode] = 'white';
    dps[p.temp] = color === 'warm' ? 0 : color === 'cool' ? p.tMax : Math.round(p.tMax / 2);
  } else if (color) {
    const hex = color.startsWith('#') ? color : NAMED[color];
    if (hex) { dps[p.mode] = 'colour'; dps[p.colour] = colourValue(hex, p, b.brightness); }
  }
  if (b.brightness !== undefined && b.brightness !== null && b.brightness !== '' && dps[p.mode] !== 'colour') {
    const pct = Math.max(1, Math.min(100, +b.brightness));
    dps[p.bright] = Math.round(p.bMin + (p.bMax - p.bMin) * pct / 100);
  }
  return dps;
}

async function controlDevice(b) {
  if (!b.deviceId || !b.localKey) throw new Error('Device ID and local key are missing. Add them in Settings → Devices.');
  const p = PROFILES[b.profile] || PROFILES[b.type] || PROFILES['bulb-v2'];
  const device = new TuyAPI({ id: b.deviceId, key: b.localKey, ip: b.ip || undefined, version: b.version || '3.3', issueGetOnConnect: false });
  device.on('error', e => console.log('device error:', e.message));
  try {
    if (!b.ip) await device.find({ timeout: 8 });
    await device.connect();
    if (b.action === 'toggle') {
      const cur = await device.get({ dps: +p.power });
      b.action = cur ? 'off' : 'on';
    }
    const dps = buildDps(b, p);
    await device.set({ multiple: true, data: dps });
    console.log(new Date().toLocaleTimeString(), b.deviceId, JSON.stringify(dps));
    return { ok: true, sent: dps };
  } finally {
    try { device.disconnect(); } catch (e) {}
  }
}

function fetchText(url, depth = 0) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 voice-assistant-helper' }, timeout: 10000 }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) return resolve(fetchText(new URL(res.headers.location, url).href, depth + 1));
      let data = ''; res.setEncoding('utf8'); res.on('data', c => data += c); res.on('end', () => resolve(data));
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

function send(res, code, obj, type = 'application/json') {
  res.writeHead(code, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Token',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Private-Network': 'true'
  });
  res.end(typeof obj === 'string' ? obj : JSON.stringify(obj));
}

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') return send(res, 200, { ok: true, name: 'voice-ai-helper' });
  if (TOKEN && req.headers['x-token'] !== TOKEN) return send(res, 401, { ok: false, error: 'Wrong token' });
  try {
    if (url.pathname === '/device' && req.method === 'POST') {
      let body = ''; for await (const c of req) body += c;
      return send(res, 200, await controlDevice(JSON.parse(body || '{}')));
    }
    if (url.pathname === '/rss') {
      const feed = url.searchParams.get('url');
      if (!/^https?:\/\//.test(feed || '')) return send(res, 400, { ok: false, error: 'Bad url' });
      return send(res, 200, await fetchText(feed), 'application/xml; charset=utf-8');
    }
    send(res, 404, { ok: false, error: 'Not found' });
  } catch (e) {
    console.log('error:', e.message);
    send(res, 500, { ok: false, error: e.message });
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log(`Voice AI helper running on http://127.0.0.1:${PORT}`);
  console.log('Keep this window open. Press Ctrl+C to stop.');
});
