// Time source. Faces should always ask here instead of calling Date.now()
// directly, so the displayed time can be faked for testing:
//
//   ?time=11:59:50     start at that local time today
//   ?speed=60          run 60x fast (a minute boundary every second)
//
// With no parameters this is just the real clock. The score/time a face
// shows must always be derived from now() — never accumulated — so the
// clock self-corrects after sleep, throttling, or a time change.

const params = new URLSearchParams(location.search);
const speed = Number(params.get("speed")) || 1;

let offsetMs = 0;
const fake = params.get("time");
if (fake) {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(fake);
  if (match) {
    const start = new Date();
    start.setHours(Number(match[1]), Number(match[2]), Number(match[3] || 0), 0);
    offsetMs = start.getTime() - Date.now();
  }
}

const realStart = Date.now();
const fakeStart = realStart + offsetMs;

export function now() {
  return new Date(fakeStart + (Date.now() - realStart) * speed);
}

export function isFakeTime() {
  return offsetMs !== 0 || speed !== 1;
}
