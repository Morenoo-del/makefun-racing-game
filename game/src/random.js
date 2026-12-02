// Emberline GP — random.js
// A tiny seeded random number generator (mulberry32) so screenshot states
// and the self-test drive the exact same race every time they run.

/** Make a deterministic random function from an integer seed. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a seeded generator. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one item of an array from a seeded generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Pick an integer in [min, max] from a seeded generator. */
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** A stable hash of a short string, for turning names into seeds. */
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
