// Pure Pong-clock logic, kept separate from rendering so it can be unit
// tested with `node --test` (see tests/pong-logic.test.js).
//
// The clock mechanic, from the original Pong clock:
//   left score = hour, right score = minute.
//   Each minute the LEFT paddle deliberately misses, so the right player
//   scores and the minute increments.
//   Each hour the RIGHT paddle deliberately misses, so the left player
//   scores, the hour increments, and the minute resets to 00.

/** Score that should be on screen for a given Date. */
export function scoreForTime(date, hour24) {
  const hours = date.getHours();
  return {
    hour: hour24 ? hours : hours % 12 || 12,
    minute: date.getMinutes(),
  };
}

/**
 * Which paddle must miss next, and when, for the score to advance.
 * Returns { side: "left" | "right", at: Date } where `side` is the paddle
 * that misses and `at` is the boundary the score changes on.
 */
export function nextMiss(date) {
  const at = new Date(date);
  at.setSeconds(0, 0);
  at.setMinutes(at.getMinutes() + 1);
  // Rolling into a new hour: right paddle misses, left scores the hour.
  const side = at.getMinutes() === 0 ? "right" : "left";
  return { side, at };
}

export function sameScore(a, b) {
  return a.hour === b.hour && a.minute === b.minute;
}

// Seven-segment patterns, segments labelled in the usual way:
//     a
//   f   b
//     g
//   e   c
//     d
// The 1972 arcade board drove its score digits from a 7448 BCD-to-seven-
// segment decoder, so these patterns (including a plain right-hand bar
// for "1") are the authentic digit shapes.
export const SEGMENTS = {
  0: "abcdef",
  1: "bc",
  2: "abdeg",
  3: "abcdg",
  4: "bcfg",
  5: "acdfg",
  6: "acdefg",
  7: "abc",
  8: "abcdefg",
  9: "abcdfg",
};
