# Voice AI Home Assistant

A free, private voice assistant that runs in Chrome on an old Android phone. It speaks English, Tamil and Tanglish, controls your Wi-Fi lights, and answers questions using your own free AI key.

**Live app:** https://sasigobi28-hue.github.io/voice-ai-assistant/

## What is inside

| File | What it does |
|---|---|
| `index.html` | The screen |
| `styles.css` | Dark, big-text look |
| `config.js` | All default settings and words (all editable in the app's Settings) |
| `app.js` | Listening, speaking, commands, devices, timers, lists, notes, music, weather, AI |
| `settings.js` | Settings screen, Help page, backup, reset, privacy |
| `manifest.json`, `service-worker.js`, `icons/` | Make it install like an app and work offline |
| `helper-server/` | Small free Node.js program that switches your Tuya / Smart Life bulbs |

## Install on the Android phone

1. Open the live link above in **Google Chrome** on the phone.
2. Tap **Tap to start** and allow the microphone.
3. Chrome menu ⋮ → **Add to Home screen** (or **Install app**). Open it from that icon from now on.
4. In the app: **Settings → AI provider** → paste your free key:
   - Gemini: https://aistudio.google.com/apikey
   - Groq: https://console.groq.com/keys
5. Phone settings: screen timeout to the longest, Chrome battery use **Unrestricted**, microphone **Allow**, keep the phone plugged in.
6. For Tamil speech: Settings → Text-to-speech output → Speech Services by Google → Install voice data → **Tamil (India)**.

## Switch on your lights (helper server)

Chrome only lets an HTTPS app talk to `http://127.0.0.1`, so run the helper **on the same phone** with Termux:

```
pkg install nodejs
termux-setup-storage
cd ~/storage/downloads/helper-server      # wherever you copied the folder
npm install
node server.js
```

Keep Termux running (its notification → "Acquire wakelock"). In the app, keep the helper URL as `http://127.0.0.1:8787`.

Then add each bulb's **Device ID** and **local key** in Settings → Devices. The app's **Help** page explains how to get them for free from https://iot.tuya.com (or with `python -m tinytuya wizard` on a PC).

## Honest limits

- The microphone stops when the screen locks, so the app keeps the screen on and dims it instead.
- Chrome listens for one language at a time; say "Tamil mode" / "English mode" to switch.
- Free AI tiers have daily limits.
- Never put API keys in these files. Keys are typed in the app and stay on the phone.

## Update the app

Change files, upload them to this repository, and change `VERSION` in `service-worker.js` (for example `v2`) so phones pick up the new version.
