import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreForTime, nextMiss, SEGMENTS } from "../js/faces/pong-logic.js";

test("score is hour:minute, 12-hour by default", () => {
  assert.deepEqual(scoreForTime(new Date(2026, 0, 1, 13, 5), false), {
    hour: 1,
    minute: 5,
  });
  assert.deepEqual(scoreForTime(new Date(2026, 0, 1, 0, 0), false), {
    hour: 12,
    minute: 0,
  });
  assert.deepEqual(scoreForTime(new Date(2026, 0, 1, 13, 5), true), {
    hour: 13,
    minute: 5,
  });
});

test("left paddle misses each minute, right paddle each hour", () => {
  const minute = nextMiss(new Date(2026, 0, 1, 10, 30, 45));
  assert.equal(minute.side, "left");
  assert.equal(minute.at.getMinutes(), 31);

  const hour = nextMiss(new Date(2026, 0, 1, 10, 59, 45));
  assert.equal(hour.side, "right");
  assert.equal(hour.at.getHours(), 11);
  assert.equal(hour.at.getMinutes(), 0);
});

test("every digit has a seven-segment pattern", () => {
  for (let digit = 0; digit <= 9; digit += 1) {
    assert.match(SEGMENTS[digit], /^[a-g]+$/);
  }
  assert.equal(SEGMENTS[1], "bc"); // plain right-hand bar, as on the original
});
