// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Ready-made commands (local change): one exact phrase in, one action out, no model.
// The Persian ears (persian-ears.js) and the helper (persian-brain.js) are shown the
// first phrase of every line, so whatever way it was said in Persian arrives as one of these.
// Nothing here sends, buys, deletes a file, or turns the computer off.
const K = { BACK: 0x08, TAB: 0x09, ENTER: 0x0D, SHIFT: 0x10, CTRL: 0x11, ALT: 0x12, ESC: 0x1B, SPACE: 0x20, END: 0x23, HOME: 0x24, LEFT: 0x25, UP: 0x26, RIGHT: 0x27, DOWN: 0x28, WIN: 0x5B, F4: 0x73, F5: 0x74, F11: 0x7A, PLUS: 0xBB, MINUS: 0xBD, DOT: 0xBE };
const key = (c) => (typeof c === 'number' ? c : c.charCodeAt(0));
const keys = (...combos) => ({ keys: combos.map((c) => c.map(key)) });
const c = (...x) => [K.CTRL, ...x], w = (...x) => [K.WIN, ...x];
const page = (p) => ({ start: ['explorer.exe', 'ms-settings:' + p] });
const folder = (p) => ({ start: ['explorer.exe', 'shell:' + p] });

// [ phrases (first one is the wording the models use), Persian label, action ]
const LIST = [
  // text
  ['copy|copy that|copy selection|copy text', 'کپی شد', keys(c('C'))],
  ['cut|cut that|cut selection', 'بریده شد', keys(c('X'))],
  ['paste|paste that|paste it here|paste here', 'چسبوندم', keys(c('V'))],
  ['paste as plain text|paste without formatting', 'متن ساده چسبوندم', keys(c(K.SHIFT, 'V'))],
  ['undo|undo that', 'برگردوندم', keys(c('Z'))],
  ['redo|redo that', 'دوباره انجام شد', keys(c('Y'))],
  ['select all|select everything', 'همه انتخاب شد', keys(c('A'))],
  ['select line|select current line', 'خط انتخاب شد', keys([K.HOME], [K.SHIFT, K.END])],
  ['select previous word|select last word', 'کلمهٔ قبلی انتخاب شد', keys(c(K.SHIFT, K.LEFT))],
  ['delete last word|delete previous word', 'کلمهٔ آخر پاک شد', keys(c(K.BACK))],
  ['save|save file|save document', 'ذخیره شد', keys(c('S'))],
  ['save as', 'ذخیره با اسم جدید', keys(c(K.SHIFT, 'S'))],
  ['print|print page', 'پنجرهٔ چاپ', keys(c('P'))],
  ['find on page|find in page|open find', 'جست‌وجو توی صفحه', keys(c('F'))],
  ['bold|make bold|bold selection', 'پررنگ', keys(c('B'))],
  ['italic|make italic', 'کج', keys(c('I'))],
  ['underline|underline selection', 'زیرخط‌دار', keys(c('U'))],
  ['press enter|press return', 'اینتر', keys([K.ENTER])],
  ['press escape|press esc', 'اسکیپ', keys([K.ESC])],
  ['press tab', 'تب', keys([K.TAB])],
  ['press space|press spacebar', 'فاصله', keys([K.SPACE])],
  ['press backspace', 'بک‌اسپیس', keys([K.BACK])],
  ['press up|press up arrow', 'بالا', keys([K.UP])],
  ['press down|press down arrow', 'پایین', keys([K.DOWN])],
  ['press left|press left arrow', 'چپ', keys([K.LEFT])],
  ['press right|press right arrow', 'راست', keys([K.RIGHT])],
  ['start of line|beginning of line', 'اول خط', keys([K.HOME])],
  ['end of line', 'آخر خط', keys([K.END])],
  ['open clipboard history|clipboard history', 'چیزهای کپی‌شده', keys(w('V'))],
  ['open emoji panel|emoji panel|open emojis', 'شکلک‌ها', keys(w(K.DOT))],
  ['change keyboard language|switch keyboard language|switch input language', 'زبان کیبورد عوض شد', keys(w(K.SPACE))],
  // pages and the browser
  ['scroll to top|go to top|top of page', 'اول صفحه', keys(c(K.HOME))],
  ['scroll to bottom|go to bottom|bottom of page', 'آخر صفحه', keys(c(K.END))],
  ['scroll down a little|scroll down a bit', 'یه کم پایین', { hands: ['mouse.here', { dy: -3 }] }],
  ['scroll up a little|scroll up a bit', 'یه کم بالا', { hands: ['mouse.here', { dy: 3 }] }],
  ['previous tab', 'تب قبلی', keys(c(K.SHIFT, K.TAB))],
  ['reopen closed tab|reopen tab|restore closed tab', 'تب بسته‌شده برگشت', keys(c(K.SHIFT, 'T'))],
  ['first tab|go to first tab', 'تب اول', keys(c('1'))],
  ['last tab|go to last tab', 'تب آخر', keys(c('9'))],
  ['refresh page|refresh|reload page|reload', 'تازه شد', keys([K.F5])],
  ['browser back|go back page|previous page', 'صفحهٔ قبل', keys([K.ALT, K.LEFT])],
  ['browser forward|next page', 'صفحهٔ بعد', keys([K.ALT, K.RIGHT])],
  ['address bar|go to address bar', 'نوار آدرس', keys(c('L'))],
  ['zoom in', 'بزرگ‌تر', keys(c(K.PLUS))],
  ['zoom out', 'کوچک‌تر', keys(c(K.MINUS))],
  ['reset zoom', 'اندازهٔ عادی', keys(c('0'))],
  ['full screen|toggle full screen|exit full screen', 'تمام‌صفحه', keys([K.F11])],
  ['open private window|open incognito window|new private window|new incognito window', 'پنجرهٔ خصوصی', keys(c(K.SHIFT, 'N'))],
  ['bookmark page', 'نشان کردن صفحه', keys(c('D'))],
  ['open browser downloads|show browser downloads', 'دانلودهای مرورگر', keys(c('J'))],
  ['open browser history|show browser history', 'تاریخچهٔ مرورگر', keys(c('H'))],
  // windows
  ['close window|close current window', 'پنجره بسته شد', { hands: ['win.close', { front: true }] }],
  ['show desktop|go to desktop', 'دسکتاپ', keys(w('D'))],
  ['switch window|switch to last window|previous window', 'پنجرهٔ قبلی', keys([K.ALT, K.TAB])],
  ['show all windows|task view|open task view', 'همهٔ پنجره‌ها', keys(w(K.TAB))],
  ['minimize all windows|minimize everything', 'همه رفت پایین', keys(w('M'))],
  ['restore all windows|bring back all windows', 'همه برگشت', keys(w(K.SHIFT, 'M'))],
  ['move window to other monitor|move window to other screen', 'رفت مانیتور دیگه', keys(w(K.SHIFT, K.RIGHT))],
  ['new desktop|new virtual desktop', 'دسکتاپ جدید', keys(w(K.CTRL, 'D'))],
  ['next desktop', 'دسکتاپ بعدی', keys(w(K.CTRL, K.RIGHT))],
  ['previous desktop', 'دسکتاپ قبلی', keys(w(K.CTRL, K.LEFT))],
  ['open start menu|start menu', 'منوی استارت', keys(c(K.ESC))],
  ['open windows search|windows search', 'جست‌وجوی ویندوز', keys(w('S'))],
  ['open run dialog|run dialog', 'پنجرهٔ Run', keys(w('R'))],
  ['open quick settings|quick settings', 'تنظیمات سریع', keys(w('A'))],
  ['show notifications|open notifications|notification center', 'اعلان‌ها', keys(w('N'))],
  ['open task manager|task manager', 'مدیر برنامه‌ها', keys(c(K.SHIFT, K.ESC))],
  ['select area screenshot|partial screenshot|screenshot of an area', 'یه تکه از صفحه رو انتخاب کن', keys(w(K.SHIFT, 'S'))],
  ['record screen|start screen recording|screen recording', 'ضبط صفحه', keys(w(K.SHIFT, 'R'))],
  ['open projection menu|second screen settings', 'صفحهٔ دوم', keys(w('P'))],
  ['open cast menu|cast screen', 'پخش روی تلویزیون', keys(w('K'))],
  ['lock computer|lock screen|lock pc', 'قفل شد', { start: ['rundll32.exe', 'user32.dll,LockWorkStation'] }],
  // sound, light, pointer
  ['next track|next song|skip song', 'آهنگ بعدی', { hands: ['media', { key: 'next' }] }],
  ['previous track|previous song|last song', 'آهنگ قبلی', { hands: ['media', { key: 'previous' }] }],
  ['brightness up|increase brightness|brighter', 'نور بیشتر', { hands: ['brightness', { by: 20 }] }],
  ['brightness down|decrease brightness|dimmer', 'نور کمتر', { hands: ['brightness', { by: -20 }] }],
  ['click|click here', 'کلیک', { hands: ['mouse.here', { button: 'left' }] }],
  ['double click|double click here', 'دوبار کلیک', { hands: ['mouse.here', { button: 'left', double: true }] }],
  ['right click|right click here', 'کلیک راست', { hands: ['mouse.here', { button: 'right' }] }],
  // folders
  ['open downloads folder|open downloads', 'پوشهٔ دانلودها', folder('Downloads')],
  ['open documents folder|open documents', 'پوشهٔ مدارک', folder('Personal')],
  ['open desktop folder', 'پوشهٔ دسکتاپ', folder('Desktop')],
  ['open pictures folder|open pictures', 'پوشهٔ عکس‌ها', folder('My Pictures')],
  ['open videos folder|open videos', 'پوشهٔ ویدیوها', folder('My Video')],
  ['open music folder', 'پوشهٔ آهنگ‌ها', folder('My Music')],
  ['open screenshots folder|open screenshots', 'پوشهٔ عکس‌های صفحه', folder('Screenshots')],
  ['open recycle bin|open trash', 'سطل زباله', folder('RecycleBinFolder')],
  ['open this pc|open my computer', 'کامپیوتر من', folder('MyComputerFolder')],
  // settings pages
  ['open windows settings|open settings|open pc settings', 'تنظیمات ویندوز', { start: ['explorer.exe', 'ms-settings:'] }],
  ['open wifi settings', 'تنظیمات وای‌فای', page('network-wifi')],
  ['open bluetooth settings', 'تنظیمات بلوتوث', page('bluetooth')],
  ['open vpn settings', 'تنظیمات VPN', page('network-vpn')],
  ['open hotspot settings', 'هات‌اسپات', page('network-mobilehotspot')],
  ['open airplane mode settings', 'حالت هواپیما', page('network-airplanemode')],
  ['open display settings|open screen settings', 'تنظیمات صفحه', page('display')],
  ['open night light settings', 'نور شب', page('nightlight')],
  ['open sound settings', 'تنظیمات صدا', page('sound')],
  ['open battery settings|open power settings', 'تنظیمات باتری', page('powersleep')],
  ['open storage settings', 'فضای کامپیوتر', page('storagesense')],
  ['open windows update|check for updates', 'به‌روزرسانی ویندوز', page('windowsupdate')],
  ['open apps settings|uninstall an app|open installed apps', 'برنامه‌های نصب‌شده', page('appsfeatures')],
  ['open default apps settings', 'برنامه‌های پیش‌فرض', page('defaultapps')],
  ['open startup apps settings', 'برنامه‌های شروع ویندوز', page('startupapps')],
  ['open wallpaper settings|change wallpaper', 'عکس پس‌زمینه', page('personalization-background')],
  ['open dark mode settings|open theme settings|open color settings', 'حالت تیره و رنگ‌ها', page('colors')],
  ['open language settings', 'زبان ویندوز', page('regionlanguage')],
  ['open date and time settings', 'ساعت و تاریخ', page('dateandtime')],
  ['open printer settings|open printers', 'چاپگرها', page('printers')],
  ['open mouse settings', 'تنظیمات ماوس', page('mousetouchpad')],
  ['open notification settings', 'تنظیمات اعلان‌ها', page('notifications')],
  ['open microphone settings', 'تنظیمات میکروفون', page('privacy-microphone')],
  ['open computer information|about this computer', 'مشخصات کامپیوتر', page('about')],
  // answers worked out here
  ['what time is it|tell time|what is time', '', { answer: 'time' }],
  ['what is date today|what day is it|tell date|what is date|what is today', '', { answer: 'date' }],
  ['turn bluetooth off|turn off bluetooth|disable bluetooth', 'بلوتوث خاموش شد', { hands: ['bluetooth', { state: 'off' }] }],
  ['turn bluetooth on|turn on bluetooth|enable bluetooth', 'بلوتوث روشن شد', { hands: ['bluetooth', { state: 'on' }] }],
  ['battery level|how much battery is left|what is battery level', '', { hands: ['battery', {}], answer: 'battery' }],
  ['repeat last command|do it again|again', 'دوباره', { again: true }],
];

const LEAD = /^\s*(?:(?:please|now|just|can you|could you|would you|then|and|hey|ok|okay)[\s,]+)*/i;
const squash = (s) => String(s || '').replace(LEAD, '').toLowerCase().replace(/[-_]/g, ' ').replace(/[^\p{L}\p{N}\s%]/gu, '').replace(/\b(?:the|my|this|a|please|for me)\b/g, ' ').replace(/\s+/g, ' ').trim();
const TABLE = new Map();
for (const [phrases, label, act] of LIST) { const all = phrases.split('|'); for (const p of all) TABLE.set(squash(p), { id: all[0], label, act }); }

// Phrases with something in them. The wording shown to the models is in PATTERNS.
const PATTERNS = ['go to tab N', 'set volume to N%', 'set brightness to N%', 'close APP', 'snap left APP', 'snap right APP', 'maximize APP', 'minimize APP', 'switch to APP', 'translate TEXT to LANGUAGE', 'show PLACE on the map', 'directions to PLACE', 'search images for WORDS', 'weather in PLACE', 'set a timer for N minutes', 'remind me in N minutes to TEXT'];
const LANGS = { english: 'en', persian: 'fa', farsi: 'fa', arabic: 'ar', turkish: 'tr', german: 'de', french: 'fr', spanish: 'es', portuguese: 'pt', italian: 'it', russian: 'ru', chinese: 'zh-CN', japanese: 'ja', korean: 'ko', hindi: 'hi', dutch: 'nl' };
const url = (u) => ({ url: u });
const enc = encodeURIComponent;
const faDigits = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
function withWords(raw) {
  const t = String(raw || '').replace(LEAD, '').replace(/[\s.!?]+$/, '').trim();
  let m;
  if ((m = /^(?:go|switch) to tab (?:number )?([1-8])$/i.exec(t))) return { id: 'tab ' + m[1], label: 'تب ' + faDigits(m[1]), act: keys(c(m[1])) };
  if ((m = /^set (?:the )?volume (?:to|at) (\d{1,3}) ?(?:%|percent)?$/i.exec(t)) && +m[1] <= 100) return { id: t, label: 'صدا روی ' + faDigits(m[1]) + '٪', act: { hands: ['volume', { to: +m[1] }] } };
  if ((m = /^set (?:the )?brightness (?:to|at) (\d{1,3}) ?(?:%|percent)?$/i.exec(t)) && +m[1] <= 100) return { id: t, label: 'نور روی ' + faDigits(m[1]) + '٪', act: { hands: ['brightness', { to: +m[1] }] } };
  if ((m = /^translate (.+) (?:to|into) ([a-z]+)$/i.exec(t)) && LANGS[m[2].toLowerCase()]) return { id: t, label: 'ترجمه: ' + m[1].slice(0, 30), act: url('https://translate.google.com/?sl=auto&tl=' + LANGS[m[2].toLowerCase()] + '&text=' + enc(m[1]) + '&op=translate') };
  if ((m = /^(?:show|find) (.+) on (?:the |a )?(?:google )?maps?$/i.exec(t))) return { id: t, label: 'نقشه: ' + m[1].slice(0, 30), act: url('https://www.google.com/maps/search/' + enc(m[1])) };
  if ((m = /^(?:get |show )?directions to (.+)$/i.exec(t))) return { id: t, label: 'مسیر تا ' + m[1].slice(0, 30), act: url('https://www.google.com/maps/dir/?api=1&destination=' + enc(m[1])) };
  if ((m = /^search (?:for )?images (?:for|of) (.+)$/i.exec(t))) return { id: t, label: 'عکس: ' + m[1].slice(0, 30), act: url('https://www.google.com/search?udm=2&q=' + enc(m[1])) };
  if ((m = /^(?:what(?:'s| is) the |show )?weather(?: forecast)?(?: (?:in|for) (.+))?$/i.exec(t))) return { id: t, label: 'هوا', act: url('https://www.google.com/search?q=' + enc('weather ' + (m[1] || '')).replace(/%20$/, '')) };
  if ((m = /^(?:close|quit|exit) (?:the |my )?(.{2,40}?)(?: app| application| program)?$/i.exec(t)) && !/\b(?:tab|tabs|window|windows|document|everything|all|and|it|this|that)\b/i.test(m[1])) return { id: t, label: '', closes: m[1], act: null };
  // One program's own window. Without the name these are keys for whatever is in front: "Chrome to the left,
  // Obsidian to the right" moved the same window twice (25 Dec 2026).
  const place = (name, how) => (/\b(?:tab|tabs|window|windows|document|screen|everything|all|and|it|this|that|current|active|other)\b/i.test(name) || /^(?:to|the|left|right)$/i.test(name) ? null : { id: t, label: '', places: name.replace(/^(?:the|my) | (?:app|application|program)$/gi, ''), how, act: null });
  if ((m = /^(?:snap|move|put) (?:to the )?(left|right) (.{2,40})$/i.exec(t))) return place(m[2], m[1].toLowerCase());
  if ((m = /^(?:snap|move|put) (.{2,40}?) (?:(?:to|on) (?:the )?)?(left|right)(?: (?:side|half))?(?: of (?:the )?screen)?$/i.exec(t))) return place(m[1], m[2].toLowerCase());
  if ((m = /^(maximi[sz]e|minimi[sz]e|hide) (.{2,40})$/i.exec(t))) return place(m[2], /^max/i.test(m[1]) ? 'max' : 'min');
  if ((m = /^(?:switch to|bring up) (.{2,40})$/i.exec(t))) return place(m[1], 'front');
  return null;
}
const WHERE = { left: ' سمت چپ', right: ' سمت راست', max: ' تمام‌صفحه شد', min: ' رفت پایین', front: '' };
// A window command with a name in it that is no program here: not one for the window in front.
function placesUnknown(text, apps) { const h = TABLE.get(squash(text)) || withWords(text); return Boolean(h && h.places && h.how !== 'front' && !instant(text, apps)); }

// The app whose full name (or Persian name) was given, however long it is; null if none.
const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function appNamed(name, apps) { const n = plain(name); return (n.length > 1 && (apps || []).find((a) => plain(a.name) === n || (a.localName && plain(a.localName) === n))) || null; }
// "Chrome" is Google Chrome when no other program has that word in its name.
function appCalled(name, apps) { const w = (s) => ' ' + String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; const n = w(name); const hits = n.trim().length > 2 ? (apps || []).filter((a) => w(a.name).includes(n) || (a.localName && w(a.localName).includes(n))) : []; return appNamed(name, apps) || (hits.length === 1 ? hits[0] : null); }
function opensNamed(text, apps) { const m = /^\s*(?:open|launch|start|switch to)\s+(.+?)[\s.!]*$/i.exec(String(text || '')); return m ? appNamed(m[1], apps) : null; }

// -> { id, label, act } for a phrase that is exactly one of these, else null.
// apps: the app list, needed only for "close APP".
function instant(text, apps) {
  const hit = TABLE.get(squash(text)) || withWords(text);
  if (!hit || !(hit.closes || hit.places)) return hit || null;
  const { soundsLike } = require('./soundslike');
  const said = hit.closes || hit.places, named = appCalled(said, apps);
  const heard = named ? { app: named } : hit.how === 'front' ? null : soundsLike('open ' + said, apps || []);
  if (!heard) return null;
  if (hit.places) return { id: hit.id, label: heard.app.name + WHERE[hit.how], act: { hands: ['win.place', { ...closeWords(heard.app), do: hit.how }], opens: /^(?:max|min)$/.test(hit.how) ? null : heard.app } };
  return { id: hit.id, label: heard.app.name + ' بسته شد', act: { hands: ['win.close', closeWords(heard.app)] } };
}
// Is every step of the sentence one that runs here? (No app list needed.)
function isInstant(text) { const h = TABLE.get(squash(text)) || withWords(text); return Boolean(h && h.how !== 'front'); }

// The program behind a window when its name is not the app's name.
const EXE = { word: 'winword', powerpoint: 'powerpnt', 'microsoft edge': 'msedge', 'microsoft teams': 'ms-teams', 'google chrome': 'chrome', 'visual studio code': 'code', 'opera gx browser': 'opera', terminal: 'windowsterminal', paint: 'mspaint', 'file explorer': 'explorer', access: 'msaccess', 'outlook (classic)': 'outlook', 'outlook (new)': 'olk', 'command prompt': 'cmd', 'windows powershell': 'powershell' };
function closeWords(app) {
  const name = String(app.name || '');
  return { titles: [name, app.localName].filter(Boolean), exe: EXE[name.toLowerCase()] || name.toLowerCase().replace(/[^a-z0-9]/g, '') };
}

function answerFor(kind, result, now = new Date()) {
  if (kind === 'time') return 'ساعت ' + faDigits(now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0')) + ' است.';
  if (kind === 'date') { const p = (o) => new Intl.DateTimeFormat('fa-IR', o).format(now); return 'امروز ' + p({ weekday: 'long' }) + ' ' + p({ day: 'numeric' }) + ' ' + p({ month: 'long' }) + ' (' + new Intl.DateTimeFormat('fa-IR-u-ca-gregory', { day: 'numeric', month: 'long' }).format(now) + ')'; }
  if (kind === 'battery') return result && result.percent >= 0 ? 'باتری ' + faDigits(result.percent) + '٪ است' + (result.charging ? ' و داره شارژ می‌شه.' : '.') : 'باتری پیدا نشد.';
  return '';
}

const PHRASES = LIST.map(([p]) => p.split('|')[0]);
module.exports = { opensNamed, placesUnknown, instant, isInstant, answerFor, closeWords, PHRASES, PATTERNS, LIST };
