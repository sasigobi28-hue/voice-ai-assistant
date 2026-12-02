/* =========================================================
   config.js  -  All default settings and screen words.
   You never need to edit this file: everything here can be
   changed from the Settings screen inside the app.
   ========================================================= */

const MALE_STYLES = [
  { on: true, name: 'Deep and calm', voice: '', rate: 0.85, pitch: 0.7, phrases: ['deep and calm', 'deep voice', 'calm voice'], sample: 'Hello. I am here, calm and relaxed. Have a peaceful night.' },
  { on: true, name: 'Friendly and cheerful', voice: '', rate: 1.0, pitch: 1.0, phrases: ['friendly', 'cheerful', 'happy voice'], sample: 'Hi there! Great to hear from you. How can I help today?' },
  { on: true, name: 'Energetic', voice: '', rate: 1.2, pitch: 1.15, phrases: ['energetic', 'excited', 'fast voice'], sample: 'Let us go! I am ready and full of energy!' },
  { on: true, name: 'Formal and professional', voice: '', rate: 0.95, pitch: 0.9, phrases: ['formal', 'professional', 'news reader'], sample: 'Good evening. Here is the latest update for you.' },
  { on: true, name: 'Funny and playful', voice: '', rate: 1.1, pitch: 1.25, phrases: ['funny', 'playful', 'joking voice'], sample: 'Ha ha! Did you hear the one about the sleepy light bulb?' }
];
const FEMALE_STYLES = [
  { on: true, name: 'Soft and soothing', voice: '', rate: 0.85, pitch: 1.05, phrases: ['soft', 'soothing', 'bedtime voice'], sample: 'Close your eyes and relax. Once upon a time, there was a little star.' },
  { on: true, name: 'Friendly and cheerful', voice: '', rate: 1.0, pitch: 1.15, phrases: ['friendly', 'cheerful', 'happy voice'], sample: 'Hi there! Great to hear from you. How can I help today?' },
  { on: true, name: 'Energetic', voice: '', rate: 1.2, pitch: 1.3, phrases: ['energetic', 'excited', 'fast voice'], sample: 'Let us go! I am ready and full of energy!' },
  { on: true, name: 'Formal and professional', voice: '', rate: 0.95, pitch: 1.0, phrases: ['formal', 'professional', 'news reader'], sample: 'Good evening. Here is the latest update for you.' },
  { on: true, name: 'Funny and playful', voice: '', rate: 1.1, pitch: 1.4, phrases: ['funny', 'playful', 'joking voice'], sample: 'Ha ha! Did you hear the one about the sleepy light bulb?' }
];

const PRESETS = {
  friendly: 'You are {name}, a friendly personal home assistant. Answer in short, warm, spoken-style sentences (1 to 3 sentences). No markdown, no lists, no emojis.',
  funny: 'You are {name}, a funny and cheerful home assistant. Add light jokes, but keep answers short and spoken-style. No markdown, no emojis.',
  formal: 'You are {name}, a formal and polite home assistant. Answer clearly and briefly, like a professional. No markdown.',
  short: 'You are {name}. Answer in one short sentence only. No markdown.',
  teacher: 'You are {name}, a patient teacher. Explain simply, step by step, in a few short spoken sentences. No markdown.'
};

const DEFAULTS = {
  general: {
    name: 'Jarvis',
    useVoiceNames: false,
    maleName: 'Jarvis',
    femaleName: 'Sasi',
    selfDescription: 'your personal home assistant',
    wakeEnabled: true,
    wakePhrases: ['hey ai', 'hey jarvis', 'ஹே ஏஐ', 'ஹே ஜார்விஸ்'],
    wakeReplyOn: false,
    wakeReply: 'Yes?',
    followUpSeconds: 8,
    greetingOn: true,
    greeting: 'Hi, I am {name}. Say the wake phrase and ask me anything.'
  },
  behavior: {
    alwaysListening: true,
    autoRestart: true,
    keepScreenOn: true,
    screenFallbackVideo: true,
    sounds: true,
    waitSeconds: 1.5,
    debugLog: false,
    pausePhrases: ['pause listening', 'stop listening', 'கேட்பதை நிறுத்து', 'pause pannu'],
    resumePhrases: ['resume listening', 'start listening', 'கேள்', 'listen pannu']
  },
  language: {
    mode: 'en',
    switchByVoice: true,
    confirmOn: true,
    phrasesEnglish: ['english mode', 'speak in english', 'english la pesu', 'இங்கிலீஷ்ல பேசு', 'இங்கிலீஷ் மோட்', 'இங்கிலிஷ் மோட்', 'இங்கிலீஸ் மோட்'],
    phrasesTamil: ['tamil mode', 'speak in tamil', 'tamil la pesu', 'தமிழ்ல பேசு', 'தமிழ் மோட்'],
    phrasesTanglish: ['tanglish mode', 'speak in tanglish', 'tanglish la pesu', 'தங்கிலீஷ்ல பேசு', 'தங்கிலீஷ் மோட்'],
    confirmEnglish: 'Okay, English mode on.',
    confirmTamil: 'சரி, தமிழ் மோட் ஆன்.',
    confirmTanglish: 'Okay, Tanglish mode on aachu.',
    noVoiceMessage: 'This phone has no voice for that language, so I kept the previous language.'
  },
  voice: {
    genderEnabled: true,
    gender: 'female',
    maleStyle: 'Friendly and cheerful',
    femaleStyle: 'Friendly and cheerful',
    maleRate: 1, malePitch: 1, femaleRate: 1, femalePitch: 1,
    pitchFallback: true,
    voiceEnglishMale: '', voiceEnglishFemale: '',
    voiceTamilMale: '', voiceTamilFemale: '',
    voiceTanglishMale: '', voiceTanglishFemale: '',
    phrasesMale: ['male voice', 'ஆண் குரல்', 'male voice la pesu'],
    phrasesFemale: ['female voice', 'பெண் குரல்', 'female voice la pesu'],
    phrasesChange: ['change your voice', 'குரலை மாற்று', 'voice maathu'],
    phrasesNextStyle: ['next voice style', 'அடுத்த குரல்', 'next voice'],
    phrasesPrevStyle: ['previous voice style', 'முந்தைய குரல்', 'previous voice'],
    confirmMale: 'Okay, now speaking in a male voice.',
    confirmFemale: 'Okay, now speaking in a female voice.',
    confirmStyle: 'Okay, {style} voice.',
    maleStyles: MALE_STYLES,
    femaleStyles: FEMALE_STYLES,
    autoStylesOn: false,
    autoStyles: [
      { on: true, from: '22:00', to: '06:00', gender: 'female', style: 'Soft and soothing' },
      { on: true, from: '06:00', to: '10:00', gender: 'female', style: 'Friendly and cheerful' }
    ],
    kidsModeStyle: 'female:Friendly and cheerful',
    goodNightStyle: 'female:Soft and soothing',
    voiceTags: {}
  },
  ai: {
    enabled: true,
    provider: 'free',
    geminiKey: '',
    geminiModel: 'gemini-2.5-flash',
    groqKey: '',
    groqModel: 'llama-3.3-70b-versatile',
    temperature: 0.7,
    maxReplyTokens: 300,
    googleSearchGrounding: true,
    memoryMessages: 10,
    personality: 'friendly',
    systemPrompt: PRESETS.friendly,
    presets: PRESETS,
    deviceJsonFromAI: true
  },
  sources: {
    order: ['wikipedia', 'weather', 'news', 'sports', 'dictionary', 'ai'],
    wikipediaOn: true,
    wikipediaSentences: 2,
    weatherOn: true,
    city: 'Chennai',
    newsOn: true,
    newsCount: 5,
    newsFeeds: ['https://www.thehindu.com/news/national/feeder/default.rss', 'https://feeds.bbci.co.uk/news/world/rss.xml', 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en'],
    sportsOn: true,
    cricApiKey: '',
    dictionaryOn: true,
    currencyOn: true,
    sourceQuestionOn: true,
    sourcePhrases: ['where did you get that', 'what is the source', 'எங்கிருந்து கிடைத்தது'],
    jokeOn: true, interestingOn: true, singOn: true, coinOn: true, diceOn: true, randomNumberOn: true
  },
  helper: {
    url: 'http://127.0.0.1:8787',
    token: ''
  },
  deviceWords: {
    on: ['turn on', 'switch on', 'on', 'ஆன் பண்ணு', 'ஆன்', 'on pannu', 'podu', 'போடு'],
    off: ['turn off', 'switch off', 'off', 'ஆஃப் பண்ணு', 'ஆஃப்', 'ஆப்', 'off pannu', 'anai', 'அணை'],
    doneReply: 'Okay, {device} {action}.',
    failReply: 'I could not reach {device}. Please check the helper server.'
  },
  devices: [
    { on: true, id: 'led', name: 'LED light', room: 'Hall', type: 'bulb', profile: 'bulb-v2', ip: '', deviceId: '', localKey: '', version: '3.3', aliases: ['led light', 'led', 'light', 'லைட்', 'எல்இடி லைட்'] },
    { on: true, id: 'lamp', name: 'Night lamp', room: 'Bedroom', type: 'bulb', profile: 'bulb-v2', ip: '', deviceId: '', localKey: '', version: '3.3', aliases: ['night lamp', 'lamp', 'bulb', 'நைட் லேம்ப்', 'விளக்கு'] }
  ],
  nightLampAutoOff: { on: false, device: 'lamp', minutes: 60 },
  scenes: [
    { on: true, name: 'Good night', phrases: ['good night', 'sleep mode', 'nite', 'குட் நைட்', 'good night sollu'], replyOn: true, reply: 'Good night. Sweet dreams.', runBriefing: false, voiceStyle: 'female:Soft and soothing',
      steps: [
        { on: true, device: 'led', action: 'off', brightness: '', color: '', delaySeconds: 0 },
        { on: true, device: 'lamp', action: 'on', brightness: 10, color: 'warm', delaySeconds: 0 }
      ] },
    { on: true, name: 'Good morning', phrases: ['good morning', 'குட் மார்னிங்'], replyOn: false, reply: 'Good morning!', runBriefing: true, voiceStyle: '',
      steps: [
        { on: true, device: 'lamp', action: 'off', brightness: '', color: '', delaySeconds: 0 },
        { on: true, device: 'led', action: 'on', brightness: 100, color: 'white', delaySeconds: 0 }
      ] },
    { on: true, name: "I'm leaving", phrases: ["i'm leaving", 'i am leaving', 'going out', 'வெளியே போறேன்'], replyOn: true, reply: 'Okay, all lights off. See you soon.', runBriefing: false, voiceStyle: '',
      steps: [
        { on: true, device: 'led', action: 'off', brightness: '', color: '', delaySeconds: 0 },
        { on: true, device: 'lamp', action: 'off', brightness: '', color: '', delaySeconds: 0 }
      ] },
    { on: true, name: "I'm back", phrases: ["i'm back", 'i am back', 'i am home', 'வந்துட்டேன்'], replyOn: true, reply: 'Welcome back!', runBriefing: false, voiceStyle: '',
      steps: [
        { on: true, device: 'led', action: 'on', brightness: 100, color: 'white', delaySeconds: 0 }
      ] }
  ],
  briefing: {
    on: true,
    phrases: ['daily briefing', 'briefing', 'இன்றைய செய்தி சுருக்கம்'],
    items: [
      { on: true, item: 'greeting' }, { on: true, item: 'time' }, { on: true, item: 'date' },
      { on: true, item: 'weather' }, { on: true, item: 'reminders' }, { on: false, item: 'news' }
    ],
    greeting: 'Good morning! Here is your briefing.'
  },
  timers: {
    on: true,
    ringText: 'Your {name} is done.',
    alarmText: 'Wake up! It is {time}.',
    setReply: 'Okay, {name} set. It will ring {when}.',
    snoozeMinutes: 5,
    ringSeconds: 60,
    stopPhrases: ['stop', 'cancel alarm', 'stop alarm', 'நிறுத்து', 'stop pannu'],
    snoozePhrases: ['snooze', 'ஸ்னூஸ்', 'snooze pannu']
  },
  reminders: { on: true, setReply: 'Okay, I will remind you to {text} {when}.', dueText: 'Reminder: {text}' },
  lists: { on: true, defaultList: 'groceries', addedReply: 'Added {item} to {list}.', removedReply: 'Removed {item} from {list}.', emptyReply: 'Your {list} list is empty.', clearedReply: 'Cleared the {list} list.' },
  notes: { on: true, savedReply: 'Saved your note.', noneReply: 'No notes found.' },
  music: { on: true, volume: 0.7, playlist: [{ name: 'Sample song', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' }], fadeSeconds: 20 },
  schedules: {
    on: true,
    rules: [
      { on: false, time: '22:00', days: [0, 1, 2, 3, 4, 5, 6], device: 'lamp', action: 'on' },
      { on: false, time: '06:00', days: [0, 1, 2, 3, 4, 5, 6], device: 'led', action: 'on' }
    ]
  },
  calculator: { on: true },
  emergency: {
    on: true,
    phrases: ['emergency', 'அவசரம்', 'help help'],
    method: 'whatsapp',
    contacts: [{ name: 'Family', phone: '' }],
    message: 'EMERGENCY! I need help. Please call me now.',
    confirm: true,
    confirmQuestion: 'Should I send the emergency message? Say yes or no.',
    yesWords: ['yes', 'ok', 'send', 'ஆம்', 'ஆமா', 'sari', 'சரி'],
    noContactReply: 'Please add a family phone number in Settings first.'
  },
  kids: {
    on: true,
    active: false,
    onPhrases: ['kids mode on', 'kids mode', 'குழந்தைகள் மோட்'],
    offPhrases: ['kids mode off', 'normal mode'],
    prompt: 'You are {name}, a gentle friend for young children. Use very simple words and short sentences. You can tell short stories, riddles and easy quizzes. Never talk about violence, scary or adult topics; gently change the subject instead.',
    blockedWords: ['kill', 'gun', 'drugs', 'sex', 'blood', 'murder'],
    blockedReply: 'Let us talk about something fun instead! Want a riddle?',
    onReply: 'Kids mode on! Let us have fun.',
    offReply: 'Kids mode off.'
  },
  screensaver: { on: true, minutes: 2, dim: 0.35, clockStyle: 'big', pureBlack: false },
  look: { background: '#0b0f17', panel: '#151b27', text: '#e8eef7', accent: '#4fd1c5', fontScale: 1, circleStyle: 'pulse', showClock: true, showSeconds: false },
  battery: { show: true, warnOn: false, warnAt: 90, warnText: 'Battery is at {level} percent. You can unplug the charger.' },
  customCommands: [
    { on: true, phrases: ['open youtube', 'youtube open pannu'], type: 'url', value: 'https://www.youtube.com' },
    { on: true, phrases: ['who made you'], type: 'reply', value: 'Sasi built me, with a little help from Claude.' },
    { on: true, phrases: ['tea timer'], type: 'timer', value: '3' },
    { on: true, phrases: ['light on fast'], type: 'device', value: 'led:on' }
  ],
  replies: {
    offline: 'I am offline right now. Device control, timers, lists and time still work, but general questions need the internet.',
    error: 'Sorry, something went wrong.',
    notUnderstood: 'Sorry, I did not catch that.',
    noKey: 'Please add your AI key in Settings, or choose Free AI there.',
    aiBusy: 'The free AI allows one answer every 45 seconds. Please ask again in a little while.',
    paused: 'Listening paused.',
    resumed: 'I am listening again.',
    noLive: 'Sorry, I could not get live information for that right now.'
  },
  i18n: {
    en: { settings: 'Settings', lists: 'Lists', notes: 'Notes', help: 'Help', log: 'Log', back: 'Back', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking', paused: 'Paused', idle: 'Say the wake phrase', offline: 'Offline', tapToTalk: 'Tap to talk', pause: 'Pause', resume: 'Resume', exportBtn: 'Export settings', importBtn: 'Import settings', resetAll: 'Reset whole app', resetSection: 'Reset to default', deleteAll: 'Delete all my data', add: 'Add', del: 'Delete', up: 'Up', down: 'Down', test: 'Test', addItem: 'Add item', newList: 'New list', clearList: 'Clear list', exportNotes: 'Export notes', search: 'Search', stopAlarm: 'Stop', snooze: 'Snooze', send: 'Send', cancel: 'Cancel', privacy: 'Privacy', voicesOnPhone: 'Voices on this phone' },
    ta: { settings: 'அமைப்புகள்', lists: 'பட்டியல்கள்', notes: 'குறிப்புகள்', help: 'உதவி', log: 'பதிவு', back: 'பின்', listening: 'கேட்கிறேன்', thinking: 'யோசிக்கிறேன்', speaking: 'பேசுகிறேன்', paused: 'நிறுத்தப்பட்டது', idle: 'அழைப்புச் சொல்லைச் சொல்லுங்கள்', offline: 'இணையம் இல்லை', tapToTalk: 'பேச தொடவும்', pause: 'நிறுத்து', resume: 'தொடர்', exportBtn: 'ஏற்றுமதி', importBtn: 'இறக்குமதி', resetAll: 'முழு ஆப் மீட்டமை', resetSection: 'இயல்புநிலை', deleteAll: 'என் தரவை அழி', add: 'சேர்', del: 'அழி', up: 'மேல்', down: 'கீழ்', test: 'சோதனை', addItem: 'பொருள் சேர்', newList: 'புதிய பட்டியல்', clearList: 'பட்டியல் அழி', exportNotes: 'குறிப்புகள் ஏற்றுமதி', search: 'தேடு', stopAlarm: 'நிறுத்து', snooze: 'ஸ்னூஸ்', send: 'அனுப்பு', cancel: 'ரத்து', privacy: 'தனியுரிமை', voicesOnPhone: 'இந்த போனில் உள்ள குரல்கள்' },
    tanglish: { settings: 'Settings', lists: 'Listgal', notes: 'Notes', help: 'Udhavi', log: 'Log', back: 'Pinnadi', listening: 'Kekkuren', thinking: 'Yosikkuren', speaking: 'Pesuren', paused: 'Pause aagiduchu', idle: 'Wake word sollunga', offline: 'Net illa', tapToTalk: 'Pesa thottunga', pause: 'Pause', resume: 'Continue', exportBtn: 'Export pannu', importBtn: 'Import pannu', resetAll: 'Full app reset', resetSection: 'Default ku maathu', deleteAll: 'En data ellam azhi', add: 'Add', del: 'Delete', up: 'Mela', down: 'Keela', test: 'Test', addItem: 'Item add pannu', newList: 'Pudhu list', clearList: 'List clear pannu', exportNotes: 'Notes export', search: 'Thedu', stopAlarm: 'Nirutthu', snooze: 'Snooze', send: 'Anuppu', cancel: 'Cancel', privacy: 'Privacy', voicesOnPhone: 'Phone la irukura voices' }
  }
};

/* Choices for drop-down menus in Settings */
const OPTIONS = {
  'language.mode': ['en', 'ta', 'tanglish'],
  'voice.gender': ['male', 'female', 'auto'],
  'voice.autoStyles.gender': ['male', 'female'],
  'ai.provider': ['free', 'gemini', 'groq'],
  'devices.type': ['bulb', 'fan', 'plug', 'switch'],
  'devices.profile': ['bulb-v2', 'bulb-v1', 'plug', 'switch', 'fan'],
  'devices.version': ['3.1', '3.3', '3.4', '3.5'],
  'customCommands.type': ['url', 'reply', 'timer', 'device', 'scene'],
  'scenes.steps.action': ['on', 'off', 'toggle'],
  'scenes.steps.color': ['', 'warm', 'white', 'cool', 'red', 'green', 'blue', 'purple', 'orange'],
  'schedules.rules.action': ['on', 'off', 'toggle'],
  'nightLampAutoOff.device': null,
  'emergency.method': ['whatsapp', 'call', 'sms'],
  'screensaver.clockStyle': ['big', 'digital', 'minimal'],
  'look.circleStyle': ['pulse', 'ring', 'wave', 'none'],
  'lists.defaultList': null,
  'briefing.items.item': ['greeting', 'time', 'date', 'weather', 'reminders', 'timers', 'news']
};

/* Friendly names shown in drop-down menus */
const OPTION_LABELS = { en: 'English', ta: 'தமிழ் (Tamil)', tanglish: 'Tanglish', free: 'Free AI (no key needed)', gemini: 'Google Gemini (your key)', groq: 'Groq (your key)' };

/* Section titles shown in Settings (editable here only if you really want) */
const SECTION_TITLES = {
  general: 'Name and wake phrase', behavior: 'Behavior', language: 'Language (English / தமிழ் / Tanglish)', voice: 'Voice (male / female and styles)',
  ai: 'AI provider and personality', sources: 'Answer sources (Wikipedia, weather, news...)', helper: 'Device helper server',
  deviceWords: 'Device command words', devices: 'Devices', nightLampAutoOff: 'Night lamp auto-off', scenes: 'Scenes',
  briefing: 'Daily briefing', timers: 'Timers and alarms', reminders: 'Reminders', lists: 'Shopping and to-do lists',
  notes: 'Notes and journal', music: 'Music', schedules: 'Home schedules', calculator: 'Calculator and units',
  emergency: 'Emergency message', kids: 'Kids mode', screensaver: 'Screensaver', look: 'Look and feel', battery: 'Battery',
  customCommands: 'Custom commands', replies: 'Spoken replies and messages', i18n: 'Screen words (translation table)'
};
