// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// What the multi-step helper may do alone, what it asks first, and what it leaves to the
// person. Code, not prompt: the words on a page can steer a model, not this file.
const { riskyLabel } = require('../hands/consent');
const { sensitiveTarget } = require('../guide/sensitive');
const MONEY = /\b(?:buy|purchase|pay|payment|checkout|check out|place (?:your )?order|order now|confirm order|donate|top ?up|withdraw|deposit|comprar|pagar|pagamento|finalizar compra|encomendar|trade|swap|send money|transfer(?:ir)?)\b|پرداخت|خرید|سفارش|واریز|برداشت|انتقال وجه/i;
const RISKY = /(?:^|\s)(?:ارسال|بفرست|حذف|پاک|انتشار|منتشر|خروج|لغو اشتراک)|\b(?:enviar|eliminar|apagar|excluir|remover|publicar|partilhar|terminar sessão|sair|unsubscribe|deactivate|allow|accept|agree|aceitar|permitir|install|instalar|sign up|create account|criar conta|registar)\b|قبول|موافق|اجازه|نصب|ثبت.?نام/i;
// Chat boxes of AI assistants: writing there is what the person asked for, nobody else reads it.
const AI_CHAT = /\b(?:chatgpt|claude|gemini|copilot|perplexity|grok|deepseek|mistral|le chat|qwen|kimi|ai studio|codex)\b/i;
const PEOPLE = /\b(?:message|messages|chat|reply|comment|compose|e-?mail|mail|post|tweet|status|dm|whatsapp|telegram|messenger|instagram|discord|slack|teams|outlook|gmail|linkedin|signal|mensagem|comentário)\b|پیام|نظر|ایمیل|تلگرام|واتساپ/i;
// Windows that are neither read nor touched.
const PRIVATE_WINDOW = /\b(?:1password|bitwarden|keepass\w*|lastpass|dashlane|nordpass|enpass|authenticator|password manager|metamask|ledger live|exodus|electrum|online banking|homebanking|net ?banco|caixadirecta|millennium ?bcp|santander|novo banco|activobank|revolut|binance|coinbase|kraken|paypal)\b/i;
const NEVER_KEYS = /^(?:alt\+f4|ctrl\+shift\+delete|win\+.*|ctrl\+alt\+.*|shift\+delete)$/;

const appOf = (w) => [w && w.title, w && w.process].filter(Boolean).join(' ');
const privateWindow = (w) => PRIVATE_WINDOW.test(appOf(w));
const isAiChat = (w) => AI_CHAT.test(appOf(w));
// Is a program or site called that one where people or assistants are written to?
const chatApp = (words) => AI_CHAT.test(words) || /\b(?:whatsapp|telegram|messenger|instagram|discord|slack|teams|outlook|gmail|linkedin|signal|mail)\b/i.test(words);
// -> 'ok' | 'ask' | 'never'
function judgePress(control, win) {
  const name = String((control && control.name) || '');
  if (!control || sensitiveTarget(control)) return 'never';
  if (/^(?:Button|Hyperlink|MenuItem|SplitButton|ListItem|DataItem|Group|TabItem|CheckBox|RadioButton|Word|Part)$/.test(control.type) && name.length <= 60 && MONEY.test(name) && control.type !== 'TabItem') return 'never';
  if (control.type === 'TabItem' || control.type === 'Edit') return 'ok';
  if (/^(?:send|submit|send (?:message|prompt)|enviar(?: mensagem)?|ارسال.*)$/i.test(name.trim()) && isAiChat(win)) return 'ok';
  if (name.length <= 80 && (riskyLabel(name) || RISKY.test(name))) return 'ask';
  return 'ok';
}
function judgeType({ control, win, enter }) {
  if (control && sensitiveTarget(control)) return 'never';
  if (!enter || isAiChat(win)) return 'ok';
  if (/address and search|search|جست/i.test((control && control.name) || '')) return 'ok';
  return PEOPLE.test([(control && control.name) || '', appOf(win)].join(' ')) ? 'ask' : 'ok';
}
// A box where a message is written, to a person or to an assistant (not a search box, not a page of notes).
const EDITOR = /^(?:obsidian|notepad|notepad\+\+|code|cursor|winword|excel|powerpnt|wordpad|onenote|notion|fl64|fl)$/i;
function messageBox({ control, win }) {
  if (!control || control.type === 'Document' || EDITOR.test(String((win && win.process) || '').replace(/\.exe$/i, '')) || sensitiveTarget(control)) return false;
  const name = control.name || ''; if (/address and search|search|find|جست/i.test(name)) return false;
  return isAiChat(win) || PEOPLE.test([name, appOf(win)].join(' '));
}
function judgeKeys(keys, win) {
  const k = String(keys || '').toLowerCase().replace(/\s+/g, '');
  if (NEVER_KEYS.test(k)) return 'never';
  if (/^(?:ctrl\+)?(?:enter|return)$/.test(k)) return isAiChat(win) ? 'ok' : PEOPLE.test(appOf(win)) ? 'ask' : 'ok';
  return /^(?:delete|ctrl\+d|ctrl\+q)$/.test(k) ? 'ask' : 'ok';
}
// Only plain web addresses, and none that carries a load of text out in its query.
function judgeUrl(url) { let u; try { u = new URL(url); } catch (_) { return 'never'; } return !/^https?:$/.test(u.protocol) || u.username || PRIVATE_WINDOW.test(u.hostname.replace(/[.-]/g, ' ')) ? 'never' : (u.search + u.hash).length > 300 ? 'ask' : 'ok'; }
const YES = /^\s*(?:(?:yes|yeah|yep|sure|ok|okay|go ahead|do it|confirm|send it|آره|اره|بله|باشه|حتما|اوکی|انجام بده|بفرست|بزن|برو)[\s.!،,]*)+$/i;
const NO = /^\s*(?:(?:no|nope|not now|stop|cancel|don't|do not|نه|نکن|ولش کن|بی.?خیال|وایسا|نمی‌?خوام|لازم نیست)[\s.!،,]*)+$/i;
const readAnswer = (t) => (YES.test(t || '') ? 'yes' : NO.test(t || '') ? 'no' : null);
module.exports = { judgePress, judgeType, judgeKeys, judgeUrl, privateWindow, isAiChat, readAnswer, messageBox, chatApp };
