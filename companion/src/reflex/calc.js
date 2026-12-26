// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Spoken sums, worked out here with no model (local change).
// "calculate 2 + 4 * 5 + 65 / 3" -> { expr, value, line }. Usual order: brackets,
// powers, times and divide, then plus and minus. A small parser, never eval: only
// numbers and + - * / ^ % ( ) get through, anything else is not a sum (null).
const LEAD = /^\s*(?:(?:please|then|and|now|can you|could you)[\s,]+)*(?:calculate|compute|what(?:'s| is)|how much is)\s+/i;

function normalize(s) {
  return String(s || '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.').replace(/[٬](?=\d{3})/g, '').replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/[×✕]|(?<=[\d)%]\s*)x(?=\s*[\d(-])/gi, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/٪/g, '%').replace(/\*\*/g, '^')
    .replace(/(%)\s*of\s+/gi, '$1*').replace(/[\s=?.!]+$/, '').trim();
}

function evaluate(src) {
  const t = src.match(/\d+(?:\.\d+)?|\.\d+|[-+*/^%()]|\S/g) || [];
  let i = 0;
  const fail = () => { throw new Error('not a sum'); };
  const atom = () => {
    const x = t[i++];
    if (x === '(') { const v = sum(); if (t[i++] !== ')') fail(); return v; }
    if (x === undefined || !/^\d|^\.\d/.test(x)) fail();
    return Number(x);
  };
  const percent = () => { let v = atom(); while (t[i] === '%') { i++; v /= 100; } return v; };
  const signed = () => { if (t[i] === '-') { i++; return -signed(); } if (t[i] === '+') { i++; return signed(); } const b = percent(); if (t[i] === '^') { i++; return Math.pow(b, signed()); } return b; };
  const product = () => { let v = signed(); while (t[i] === '*' || t[i] === '/') { const op = t[i++]; const r = signed(); v = op === '*' ? v * r : v / r; } return v; };
  const sum = () => { let v = product(); while (t[i] === '+' || t[i] === '-') { const op = t[i++]; const r = product(); v = op === '+' ? v + r : v - r; } return v; };
  const v = sum();
  if (i !== t.length) fail();
  return v;
}

function calculation(text) {
  const m = LEAD.exec(String(text || ''));
  if (!m) return null;
  const expr = normalize(String(text).slice(m[0].length));
  // A sum has a number and something to do with it: "what is 5" is not one.
  if (expr.length > 200 || !/\d/.test(expr) || !/[\d)%]\s*[-+*/^%]/.test(expr)) return null;
  let value;
  try { value = evaluate(expr); } catch (_) { return null; }
  if (Number.isNaN(value)) return { expr, value: null, line: 'That sum has no answer.' };
  if (!Number.isFinite(value)) return { expr, value: null, line: /\/\s*0/.test(expr) ? 'Cannot divide by zero.' : 'That number is too big.' };
  const exact = Number(value.toPrecision(14));
  const short = Math.abs(exact) >= 0.01 || exact === 0 ? Number(exact.toFixed(2)) : Number(exact.toPrecision(3));
  const shown = short.toLocaleString('en-US', { maximumFractionDigits: 20 });
  const nice = expr.replace(/\s*([+*/^])\s*/g, ' $1 ').replace(/([\d)%])\s*-\s*/g, '$1 - ').replace(/\*/g, '×').replace(/\//g, '÷');
  return { expr, value: exact, line: nice + (short === exact ? ' = ' : ' ≈ ') + shown };
}
module.exports = { calculation };
