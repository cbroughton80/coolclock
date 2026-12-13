// Pong clock face.
//
// Visuals follow the 1972 Atari arcade original, checked against
// screenshots and Stephen Edwards' circuit reconstruction
// ("Reconstructing Pong on an FPGA", Columbia, 2012):
//   - plain black field, no border lines (those are Home Pong; see the
//     "home" style below), no glow, no rounded corners
//   - dashed centre net of small square dashes
//   - square ball, plain rectangular paddles inset from the edges
//   - score digits are seven-segment rectangles (the board used a 7448
//     decoder), drawn a shade dimmer than ball/paddles/net because the
//     score signal was mixed through a higher-value resistor
//   - leading zero blanked on the hour, as on the original; minutes are
//     always two digits so the time stays readable
//   - return angle depends on which of eight paddle segments the ball
//     hits: flat from the middle, steep from the ends
//   - ball speeds up in steps during a rally, resets after a point
//   - paddles cannot quite reach the top of the screen (Alcorn's famous
//     "feature")
//   - sounds, when enabled, are square waves at the original pitches:
//     paddle ~490 Hz, wall/score ~980 Hz, score held longer
//
// Clock mechanic: left score = hour, right score = minute. The left
// paddle deliberately just-misses each minute; the right paddle
// just-misses each hour. Ball speed is gently aligned in the seconds
// before a boundary so the point lands right on the minute.

import { scoreForTime, nextMiss, sameScore, SEGMENTS } from "./pong-logic.js";

const SEGMENT_RATIOS = [-0.85, -0.55, -0.28, -0.08, 0.08, 0.28, 0.55, 0.85];

function foldY(y, lo, hi) {
  // Reflect y into [lo, hi] as if bouncing off the top/bottom walls.
  const span = hi - lo;
  if (span <= 0) return lo;
  let t = (y - lo) % (2 * span);
  if (t < 0) t += 2 * span;
  return lo + (t <= span ? t : 2 * span - t);
}

export const pongFace = {
  id: "pong",
  name: "Pong",

  mount(el, ctx) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Pong clock");
    el.appendChild(canvas);
    const g = canvas.getContext("2d");

    const settings = ctx.settings;
    const home = settings.pongStyle === "home";

    // Playfield coordinates: height is 1 unit, width is `aspect` units.
    // All sizes below are in height units, so shapes stay square/true
    // at any screen aspect.
    let W = 0; // canvas CSS pixels
    let H = 0;
    let aspect = 4 / 3;

    const PADDLE_W = 0.026;
    const PADDLE_H = 0.125;
    const BALL = 0.026;
    const PADDLE_INSET = 0.055;
    const TOP = home ? 0.045 : 0; // home style has border lines
    const BOTTOM = home ? 0.955 : 1;

    let displayed = scoreForTime(ctx.now(), settings.hour24);
    let hits = 0;
    let serveAt = 0; // timestamp (ms) when the ball re-enters after a point
    let serveDirection = 1;
    let approachOffset = { left: 0, right: 0 }; // desired hit offset per paddle
    let rallyCount = 0;
    let speedFactor = 1; // gentle alignment so points land on the minute

    const ball = { x: 0, y: 0.5, vx: 0, vy: 0, live: false };
    const paddles = {
      left: { y: 0.5 },
      right: { y: 0.5 },
    };

    function baseSpeed() {
      // Cross the playfield in about 2.8s at rally start; step up with
      // hits like the original, capped so a clock stays calm.
      const stepUp = 1 + Math.min(hits, 12) * 0.028;
      return ((aspect - 2 * PADDLE_INSET) / 2.8) * stepUp;
    }

    function rallySpeed() {
      return baseSpeed() * speedFactor;
    }

    function serve(direction) {
      rallyCount += 1;
      hits = 0;
      speedFactor = 1;
      ball.x = aspect / 2;
      ball.y = 0.35 + ((rallyCount * 37) % 30) / 100; // vary serve height
      const ratio = SEGMENT_RATIOS[(rallyCount * 3) % SEGMENT_RATIOS.length] * 0.6;
      ball.vx = direction * rallySpeed();
      ball.vy = ratio * Math.abs(ball.vx);
      ball.live = true;
      pickApproachOffsets();
    }

    function pickApproachOffsets() {
      // Where on the paddle each side aims to meet the ball, as a
      // fraction of paddle height. Varied per rally so return angles
      // change; kept off the extreme ends most of the time.
      const choices = [-0.32, -0.18, -0.06, 0.06, 0.18, 0.32];
      approachOffset.left = choices[(rallyCount * 2 + 1) % choices.length];
      approachOffset.right = choices[(rallyCount * 3 + 4) % choices.length];
    }

    // --- sound -------------------------------------------------------
    let audio = null;
    function ensureAudio() {
      if (!settings.sound || audio) return;
      try {
        audio = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        audio = null;
      }
    }
    function beep(freq, seconds) {
      if (!settings.sound || !audio) return;
      if (audio.state === "suspended") audio.resume();
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      gain.gain.value = 0.04;
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + seconds);
    }
    const onPointer = () => ensureAudio();
    window.addEventListener("pointerdown", onPointer);

    // --- sizing ------------------------------------------------------
    function resize() {
      const rect = el.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      aspect = W / H;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!ball.live && serveAt === 0) serve(1);
      ball.x = Math.min(Math.max(ball.x, 0), aspect);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    // --- simulation --------------------------------------------------
    function paddleX(side) {
      return side === "left" ? PADDLE_INSET : aspect - PADDLE_INSET - PADDLE_W;
    }

    function predictedYAt(x) {
      const t = (x - ball.x) / ball.vx;
      return foldY(ball.y + ball.vy * t, TOP + BALL / 2, BOTTOM - BALL / 2);
    }

    function clampPaddleY(y) {
      // The original paddles stop short of the top; keep that gap.
      const min = TOP + PADDLE_H / 2 + 0.035;
      const max = BOTTOM - PADDLE_H / 2;
      return Math.min(Math.max(y, min), max);
    }

    function movePaddle(side, targetY, dt) {
      const paddle = paddles[side];
      const maxStep = 0.9 * dt; // height-units per second
      const delta = clampPaddleY(targetY) - paddle.y;
      paddle.y += Math.max(-maxStep, Math.min(maxStep, delta));
    }

    function step(dt, nowDate) {
      const target = scoreForTime(nowDate, settings.hour24);
      const miss = nextMiss(nowDate);
      const msToBoundary = miss.at.getTime() - nowDate.getTime();
      const boundaryPassed = !sameScore(displayed, target);

      if (boundaryPassed && msToBoundary < 50_000) {
        // We slept/throttled through a boundary (or several). Resync
        // instantly rather than playing catch-up points.
        displayed = target;
      }

      if (!ball.live) {
        if (performance.now() >= serveAt) serve(serveDirection);
        movePaddle("left", 0.5, dt);
        movePaddle("right", 0.5, dt);
        return;
      }

      // Which paddle is about to receive the ball?
      const receiving = ball.vx < 0 ? "left" : "right";
      const other = receiving === "left" ? "right" : "left";

      // Plan the deliberate miss. `missSide` must concede at the boundary.
      const missSide = boundaryPassed
        ? target.minute === 0
          ? "right"
          : "left"
        : miss.side;
      const planning = boundaryPassed || msToBoundary < 15_000;

      // Gently align ball speed so the point lands on the boundary.
      if (planning && !boundaryPassed) {
        const exitX = missSide === "left" ? -BALL : aspect + BALL;
        let dist = Math.abs(exitX - ball.x);
        if (receiving !== missSide) {
          // Ball must be returned first, then travel to the miss side.
          const turnX =
            receiving === "left" ? paddleX("left") + PADDLE_W : paddleX("right");
          dist = Math.abs(turnX - ball.x) + Math.abs(exitX - turnX);
        }
        const desiredSeconds = Math.max(0.05, msToBoundary / 1000);
        // The scoring exit might be this approach or a later one after
        // another return; pick whichever needs the least speed change.
        const roundTrip = 2 * (aspect - 2 * PADDLE_INSET);
        let targetFactor = 1;
        let bestCost = Infinity;
        for (let extra = 0; extra <= 2; extra += 1) {
          const factor = (dist + extra * roundTrip) / desiredSeconds / baseSpeed();
          if (factor < 0.62 || factor > 1.45) continue;
          const cost = Math.abs(Math.log(factor));
          if (cost < bestCost) {
            bestCost = cost;
            targetFactor = factor;
          }
        }
        if (bestCost === Infinity) {
          targetFactor = Math.min(
            1.45,
            Math.max(0.62, dist / desiredSeconds / baseSpeed()),
          );
        }
        speedFactor += (targetFactor - speedFactor) * Math.min(1, dt * 1.5);
        const applied = rallySpeed() / Math.abs(ball.vx);
        ball.vx *= applied;
        ball.vy *= applied;
      }

      // Paddle targets.
      for (const side of ["left", "right"]) {
        if (side !== receiving) {
          // Drift back toward centre, loosely shadowing the ball.
          movePaddle(side, 0.5 + (ball.y - 0.5) * 0.35, dt);
          continue;
        }
        const faceX = side === "left" ? paddleX(side) + PADDLE_W : paddleX(side);
        const interceptY = predictedYAt(faceX);
        const exitSeconds =
          Math.abs((side === "left" ? -BALL : aspect + BALL) - ball.x) /
          Math.abs(ball.vx);
        const arrivalSeconds =
          exitSeconds - (PADDLE_INSET + PADDLE_W + BALL) / Math.abs(ball.vx);
        const commitMiss =
          planning &&
          side === missSide &&
          (boundaryPassed ||
            (exitSeconds >= msToBoundary / 1000 - 0.3 && arrivalSeconds < 0.5));
        if (commitMiss) {
          // Just miss: park the paddle so the ball grazes past its end.
          const offset = PADDLE_H / 2 + BALL * 0.8;
          const below = interceptY + offset;
          const above = interceptY - offset;
          const targetY =
            below <= BOTTOM - PADDLE_H / 2 ? below : above;
          movePaddle(side, targetY, dt);
        } else {
          movePaddle(side, interceptY - approachOffset[side] * PADDLE_H, dt);
        }
      }

      // Integrate.
      const prevX = ball.x;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Top/bottom bounce.
      if (ball.y < TOP + BALL / 2) {
        ball.y = TOP + BALL / 2;
        ball.vy = Math.abs(ball.vy);
        beep(980, 0.045);
      } else if (ball.y > BOTTOM - BALL / 2) {
        ball.y = BOTTOM - BALL / 2;
        ball.vy = -Math.abs(ball.vy);
        beep(980, 0.045);
      }

      // Paddle collisions (crossing the paddle face this frame).
      for (const side of ["left", "right"]) {
        const px = paddleX(side);
        const faceX = side === "left" ? px + PADDLE_W : px;
        const crossed =
          side === "left"
            ? ball.vx < 0 && prevX - BALL / 2 > faceX && ball.x - BALL / 2 <= faceX
            : ball.vx > 0 && prevX + BALL / 2 < faceX && ball.x + BALL / 2 >= faceX;
        if (!crossed) continue;
        const rel = (ball.y - paddles[side].y) / PADDLE_H; // -0.5..0.5 on paddle
        if (Math.abs(rel) > 0.5 + BALL / PADDLE_H / 2) continue; // missed
        hits += 1;
        const segment = Math.min(
          7,
          Math.max(0, Math.floor((rel + 0.5) * 8)),
        );
        ball.vx = (side === "left" ? 1 : -1) * rallySpeed();
        ball.vy = SEGMENT_RATIOS[segment] * Math.abs(ball.vx);
        ball.x = side === "left" ? faceX + BALL / 2 : faceX - BALL / 2;
        pickApproachOffsets();
        beep(490, 0.045);
      }

      // Point scored: ball fully out of the playfield.
      if (ball.x < -BALL || ball.x > aspect + BALL) {
        const conceder = ball.x < 0 ? "left" : "right";
        // The point is timed to land on the boundary; if it lands a
        // fraction early, show the incoming score, not the outgoing one.
        const nowDate = ctx.now();
        const upcoming = nextMiss(nowDate);
        const effective =
          upcoming.at.getTime() - nowDate.getTime() < 2000
            ? upcoming.at
            : nowDate;
        displayed = scoreForTime(effective, settings.hour24);
        ball.live = false;
        serveDirection = conceder === "left" ? -1 : 1; // serve to conceder
        serveAt = performance.now() + 700;
        beep(980, 0.24);
      }
    }

    // --- drawing -----------------------------------------------------
    function drawDigit(digit, x, y, w, h) {
      const t = h * 0.13; // segment thickness
      const segs = SEGMENTS[digit];
      const rects = {
        a: [x, y, w, t],
        g: [x, y + h / 2 - t / 2, w, t],
        d: [x, y + h - t, w, t],
        f: [x, y, t, h / 2],
        b: [x + w - t, y, t, h / 2],
        e: [x, y + h / 2, t, h / 2],
        c: [x + w - t, y + h / 2, t, h / 2],
      };
      for (const seg of segs) {
        const [rx, ry, rw, rh] = rects[seg];
        g.fillRect(rx * H, ry * H, rw * H, rh * H);
      }
    }

    function drawScore() {
      const digitH = 0.145;
      const digitW = 0.088;
      const gap = 0.026;
      const top = home ? 0.085 : 0.055;
      const groupW = digitW * 2 + gap;
      // Scores sit either side of the net, as on the original. The hour's
      // tens slot is reserved but blank under 10 (leading-zero blanking);
      // minutes always show both digits.
      const leftX = aspect / 2 - 0.09 - groupW;
      const rightX = aspect / 2 + 0.09;
      g.fillStyle = "#dcdcdc"; // score mixed slightly dimmer, as wired
      if (displayed.hour >= 10) {
        drawDigit(Math.floor(displayed.hour / 10), leftX, top, digitW, digitH);
      }
      drawDigit(displayed.hour % 10, leftX + digitW + gap, top, digitW, digitH);
      drawDigit(Math.floor(displayed.minute / 10), rightX, top, digitW, digitH);
      drawDigit(displayed.minute % 10, rightX + digitW + gap, top, digitW, digitH);
    }

    function draw() {
      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);
      g.fillStyle = "#fff";

      if (home) {
        // Home Pong border lines.
        const t = 0.02 * H;
        g.fillRect(0.02 * W, TOP * H - t, W * 0.96, t);
        g.fillRect(0.02 * W, BOTTOM * H, W * 0.96, t);
      }

      // Net: small square dashes down the centre.
      const dashH = home ? 0.032 : 0.018;
      const dashW = home ? 0.02 : 0.009;
      for (let y = TOP; y + dashH <= BOTTOM + 0.001; y += dashH * 2) {
        g.fillRect((aspect / 2 - dashW / 2) * H, y * H, dashW * H, dashH * H);
      }

      drawScore();

      // Paddles and ball: plain white rectangles, full brightness.
      g.fillStyle = "#fff";
      for (const side of ["left", "right"]) {
        g.fillRect(
          paddleX(side) * H,
          (paddles[side].y - PADDLE_H / 2) * H,
          PADDLE_W * H,
          PADDLE_H * H,
        );
      }
      if (ball.live) {
        g.fillRect(
          (ball.x - BALL / 2) * H,
          (ball.y - BALL / 2) * H,
          BALL * H,
          BALL * H,
        );
      }
    }

    // --- main loop ---------------------------------------------------
    let raf = 0;
    let last = performance.now();
    function frame(t) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (dt > 0) step(dt, ctx.now());
      draw();
    }
    raf = requestAnimationFrame(frame);

    return {
      destroy() {
        cancelAnimationFrame(raf);
        observer.disconnect();
        window.removeEventListener("pointerdown", onPointer);
        if (audio) audio.close();
        canvas.remove();
      },
    };
  },
};
