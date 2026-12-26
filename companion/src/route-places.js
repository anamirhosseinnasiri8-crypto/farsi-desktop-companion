// Modified in the Farsi Desktop Companion derivative (2026). See README and LICENSE.
'use strict';
// Where the route answers quickly. It sends all questions of one session to the same place, and the places differ a lot:
// 25 Dec 2026, eight sessions with the same question at the same time: the first words after 3 s at some, after 9 to 16 s
// at others, with as many words thought and the same model; ten minutes later still the same ones. The program took one
// session by chance and stayed there until it was closed. Now it keeps a few, knows how quick each was lately, asks at the
// quickest, and asks somewhere else when an answer is late. A tiny question tells the quick ones from the slow ones.
const { randomUUID } = require('crypto');
const UNKNOWN = 6000, OLD_MS = 12 * 60000, WORST = 30000;
function createPlaces({ count = 6, now = Date.now, names = Array.from({ length: count }, randomUUID) } = {}) {
  const list = names.map((id) => ({ id, ms: null, at: 0 }));
  // What was seen long ago counts less and less: a slow place gets another chance, a quick one has to prove itself.
  const worth = (p) => { if (p.ms == null) return UNKNOWN; const age = Math.min(1, Math.max(0, now() - p.at) / OLD_MS); return p.ms + (UNKNOWN - p.ms) * age * age; };
  const order = () => list.map((p, i) => [worth(p), i, p.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  const at = (id) => list.find((p) => p.id === id);
  return {
    order, best: () => order()[0], expected: (id) => { const p = at(id); return p ? worth(p) : UNKNOWN; },
    // The first step came after so many ms. atLeast: nothing had come by then, so it can only be worse than that.
    told(id, ms, { atLeast = false } = {}) {
      const p = at(id); if (!p || !(ms >= 0)) return; const v = Math.min(WORST, ms);
      if (atLeast && p.ms != null && now() - p.at < OLD_MS && p.ms >= v) return;
      p.ms = p.ms == null || now() - p.at > OLD_MS ? v : p.ms * 0.4 + v * 0.6; p.at = now();
    },
    stale: () => !list.some((p) => p.ms != null && now() - p.at < OLD_MS * 0.8),
    seen: () => list.map((p) => (p.ms == null ? '?' : (p.ms / 1000).toFixed(1))).join(' '),
    ids: () => list.map((p) => p.id),
  };
}
module.exports = { createPlaces, UNKNOWN, OLD_MS };
