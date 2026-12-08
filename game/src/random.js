// A small seeded random source so a match can be replayed exactly.
// Mulberry32: short, fast, and good enough for a game's dice rolls.

export function createRandom(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
    // A bell-ish value in [-1, 1] for shot error and bounces.
    wobble() {
      return (this.next() + this.next() + this.next() - 1.5) / 1.5;
    },
  };
}
