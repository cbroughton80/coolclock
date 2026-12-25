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
  options: [
    {
      key: "style",
      label: "Style",
      default: "arcade",
      choices: [
        { value: "arcade", label: "1972 arcade" },
        { value: "home", label: "Home Pong" },
      ],
    },
    {
      key: "playfield",
      label: "Playfield",
      default: "fill",
      choices: [
        { value: "fill", label: "Fill screen" },
        { value: "4:3", label: "Authentic 4:3" },
      ],
    },
  ],

  mount(el, ctx) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Pong clock");
    el.appendChild(canvas);
    const g = canvas.getContext("2d");

    const settings = ctx.settings;
    const home = ctx.faceSettings?.style === "home";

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
    let rallyCount = 0;
    let approachId = 0; // increments every serve/hit; plans key off it
    let simTime = 0; // seconds of simulation, for paddle behaviour
    let speedFactor = 1; // gentle alignment so points land on the minute

    const ball = { x: 0, y: 0.5, vx: 0, vy: 0, live: false };
    const paddles = {
      left: { y: 0.5, vel: 0, plan: null, lastOffset: 0, phase: 0 },
      right: { y: 0.5, vel: 0, plan: null, lastOffset: 0, phase: 2.1 },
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
      approachId += 1;
      hits = 0;
      speedFactor = 1;
      ball.x = aspect / 2;
      ball.y = 0.35 + ((rallyCount * 37) % 30) / 100; // vary serve height
      const ratio =
        SEGMENT_RATIOS[Math.floor(Math.random() * SEGMENT_RATIOS.length)] * 0.6;
      ball.vx = direction * rallySpeed();
      ball.vy = ratio * Math.abs(ball.vx);
      ball.live = true;
      limitReturnAngle(direction > 0 ? "left" : "right");
    }

    // --- human-ish paddle behaviour ----------------------------------
    // Each approach gets a plan, like a person playing: where on the
    // paddle they mean to meet the ball (any of the eight segments,
    // ends included, so return angles genuinely vary), a reaction
    // delay, an imperfect first read that sharpens as the ball nears,
    // and a style — steady, eager, or a last-minute dash. A safety
    // lunge guarantees the save unless the point is the deliberate
    // clock miss.
    function makePlan(side) {
      const paddle = paddles[side];
      const centres = [-0.42, -0.3, -0.18, -0.06, 0.06, 0.18, 0.3, 0.42];
      const weights = [2, 3, 3, 2, 2, 3, 3, 2];
      let offset = 0;
      for (let tries = 0; tries < 8; tries += 1) {
        let r = Math.random() * weights.reduce((a, b) => a + b, 0);
        let i = 0;
        while (r > weights[i]) { r -= weights[i]; i += 1; }
        offset = centres[i] + (Math.random() - 0.5) * 0.05;
        // Don't repeat (nearly) the same contact point as last time.
        if (Math.abs(offset - paddle.lastOffset) > 0.12) break;
      }
      const roll = Math.random();
      const plan = {
        approachId,
        offset: Math.max(-0.4, Math.min(0.4, offset)),
        startedAt: simTime,
        reactDelay: 0.12 + Math.random() * 0.33,
        readError: (Math.random() - 0.5) * 0.16,
        style: roll < 0.25 ? "late" : roll < 0.45 ? "eager" : "steady",
        dashAt: 0.35 + Math.random() * 0.3, // seconds before arrival
        maxSpeed: 0.75 + Math.random() * 0.45,
        accel: 3.5 + Math.random() * 2.5,
        missBelow: Math.random() < 0.5,
        feints: [],
        feintEndArrival: 0, // seconds before arrival when feinting stops
      };

      // Feints: like a person who hasn't quite read the ball yet, the
      // paddle first drifts to one or two random spots that are
      // clearly not the intercept, then commits to the save. Count
      // varies (sometimes none) so it never becomes a pattern. All
      // feinting ends at least ~0.95s before arrival — before the
      // safety-lunge window — and targets stay within easy reach of
      // the save spot, so a feint can never cause a whiff. Short or
      // fast approaches (serves, late rally) get fewer or no feints.
      const faceX = side === "left" ? paddleX(side) + PADDLE_W : paddleX(side);
      const interceptY = predictedYAt(faceX);
      const saveY = clampPaddleY(interceptY - plan.offset * PADDLE_H);
      const arrivalAtPlan =
        Math.abs(faceX - ball.x) / Math.max(0.001, Math.abs(ball.vx));
      const feintRoll = Math.random();
      let feintCount = feintRoll < 0.15 ? 0 : feintRoll < 0.6 ? 1 : 2;
      // Reserve enough time to get from the last feint to the save.
      plan.feintEndArrival = 0.95 + Math.random() * 0.3;
      const feintWindow =
        arrivalAtPlan - plan.reactDelay - plan.feintEndArrival;
      if (feintWindow < 0.35) feintCount = 0;
      else if (feintWindow < 0.9) feintCount = Math.min(feintCount, 1);

      let fromY = paddle.y;
      for (let i = 0; i < feintCount; i += 1) {
        let feintY = null;
        for (let tries = 0; tries < 24 && feintY === null; tries += 1) {
          const candidate = 0.16 + Math.random() * 0.68;
          if (Math.abs(candidate - saveY) < 0.15) continue; // not the save
          if (Math.abs(candidate - saveY) > 0.48) continue; // still reachable
          if (Math.abs(candidate - fromY) < 0.14) continue; // actually move
          if (Math.abs(candidate - fromY) > 0.42) continue; // arrive in time
          feintY = candidate;
        }
        if (feintY === null) {
          // Fall back to a spot offset from the save, on whichever
          // side has room.
          const dir = saveY > 0.5 ? -1 : 1;
          feintY = saveY + dir * (0.22 + Math.random() * 0.12);
        }
        feintY = clampPaddleY(feintY);
        plan.feints.push({
          y: feintY,
          startAt: plan.reactDelay + (feintWindow * i) / feintCount,
          endAt: plan.reactDelay + (feintWindow * (i + 1)) / feintCount,
        });
        fromY = feintY;
      }

      paddle.plan = plan;
      return paddle.plan;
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

    function limitReturnAngle(fromSide) {
      // The paddles stop short of the top (like the original), so a
      // ball arriving in the very top strip cannot be returned at
      // all. Flatten steep returns that would land there, so rallies
      // only end at the deliberate clock miss.
      const other = fromSide === "left" ? "right" : "left";
      const faceX = other === "left" ? paddleX(other) + PADDLE_W : paddleX(other);
      let guard = 0;
      while (guard < 12) {
        const intercept = predictedYAt(faceX);
        if (intercept >= TOP + 0.05 && intercept <= BOTTOM - 0.02) break;
        ball.vy *= 0.72;
        guard += 1;
      }
    }

    function clampPaddleY(y) {
      // The original paddles stop short of the top; keep that gap.
      const min = TOP + PADDLE_H / 2 + 0.035;
      const max = BOTTOM - PADDLE_H / 2;
      return Math.min(Math.max(y, min), max);
    }

    function movePaddle(side, targetY, dt, maxSpeed = 0.9, accel = 5, gain = 6) {
      // Velocity-based movement with acceleration, so paddles speed
      // up, settle, and overshoot a touch like a hand on a knob
      // rather than gliding at one constant rate.
      const paddle = paddles[side];
      const delta = clampPaddleY(targetY) - paddle.y;
      const desired = Math.max(-maxSpeed, Math.min(maxSpeed, delta * gain));
      const dv = desired - paddle.vel;
      const maxDv = accel * dt;
      paddle.vel += Math.max(-maxDv, Math.min(maxDv, dv));
      paddle.y += paddle.vel * dt;
      const clamped = clampPaddleY(paddle.y);
      if (clamped !== paddle.y) {
        paddle.y = clamped;
        paddle.vel = 0;
      }
    }

    function step(dt, nowDate) {
      simTime += dt;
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
        if (receiving === missSide && msToBoundary < 7000) {
          // Final approach to the conceding paddle: align this exit
          // directly with the boundary so the miss decision and the
          // clock agree, even after a lively rally.
          const exitNow =
            Math.abs((missSide === "left" ? -BALL : aspect + BALL) - ball.x) /
            Math.abs(ball.vx);
          const desired = Math.max(0.05, msToBoundary / 1000);
          const direct = speedFactor * (exitNow / desired);
          if (direct > 0.55 && direct < 1.55) {
            speedFactor += (direct - speedFactor) * Math.min(1, dt * 4);
          }
        }
        const applied = rallySpeed() / Math.abs(ball.vx);
        ball.vx *= applied;
        ball.vy *= applied;
      }

      // Paddle targets.
      for (const side of ["left", "right"]) {
        const paddle = paddles[side];
        if (side !== receiving) {
          // Idle: drift home, loosely shadow the ball, small wander —
          // never frozen waiting.
          const idleY =
            0.5 +
            (ball.y - 0.5) * 0.25 +
            Math.sin(simTime * 0.7 + paddle.phase) * 0.045;
          movePaddle(side, idleY, dt, 0.4, 2.5);
          continue;
        }
        if (!paddle.plan || paddle.plan.approachId !== approachId) {
          makePlan(side);
        }
        const plan = paddle.plan;
        const faceX = side === "left" ? paddleX(side) + PADDLE_W : paddleX(side);
        const interceptY = predictedYAt(faceX);
        const exitSeconds =
          Math.abs((side === "left" ? -BALL : aspect + BALL) - ball.x) /
          Math.abs(ball.vx);
        const arrivalSeconds =
          exitSeconds - (PADDLE_INSET + PADDLE_W + BALL) / Math.abs(ball.vx);
        // Latch the decision: ball-speed alignment can make the
        // timing condition flicker, and un-committing mid-lunge
        // would accidentally return the ball.
        if (
          planning &&
          side === missSide &&
          (boundaryPassed ||
            (exitSeconds >= msToBoundary / 1000 - 0.5 && arrivalSeconds < 0.9))
        ) {
          plan.committedMiss = true;
        }
        const commitMiss = plan.committedMiss === true;
        if (commitMiss) {
          // Just miss, but look like you tried: lunge so the ball
          // grazes past the paddle's end.
          const offset = PADDLE_H / 2 + BALL * 1.8;
          const below = interceptY + offset;
          const above = interceptY - offset;
          const preferBelow = plan.missBelow
            ? below <= BOTTOM - PADDLE_H / 2
            : !(above >= TOP + PADDLE_H / 2 + 0.035);
          const missTarget = preferBelow ? below : above;
          movePaddle(side, missTarget, dt, 2.2, 14, 14);
          if (arrivalSeconds < 0.3) {
            // Settle exactly on the just-miss spot; overshoot here
            // would accidentally return the ball and break the clock.
            paddle.y += (clampPaddleY(missTarget) - paddle.y) *
              Math.min(1, dt * 20);
            paddle.vel = 0;
          }
          continue;
        }
        // Imperfect first read, sharpening as the ball approaches.
        const readError =
          plan.readError * Math.min(1, Math.max(0, arrivalSeconds) / 1.6);
        // Near the top/bottom the paddle cannot centre on the ball
        // (it stops short of the top, like the original), so meet it
        // with the near end of the paddle instead of whiffing.
        let effectiveOffset = plan.offset;
        if (interceptY < TOP + 0.17) effectiveOffset = Math.min(effectiveOffset, -0.28);
        if (interceptY > BOTTOM - 0.17) effectiveOffset = Math.max(effectiveOffset, 0.28);
        let targetY = interceptY - effectiveOffset * PADDLE_H + readError;
        const elapsed = simTime - plan.startedAt;
        const distance = Math.abs(clampPaddleY(targetY) - paddle.y);
        // Active feint, if any. The arrivalSeconds guard is a hard
        // stop: whatever the elapsed-time schedule says (ball speed
        // alignment can change arrival), feinting always ends before
        // the safety-lunge window so the save stays guaranteed.
        const feint =
          arrivalSeconds > plan.feintEndArrival
            ? plan.feints.find(
                (f) => elapsed >= f.startAt && elapsed < f.endAt,
              )
            : null;
        if (feint) {
          const feintSpeed =
            plan.maxSpeed * (plan.style === "eager" ? 1.1 : 0.9);
          movePaddle(side, feint.y, dt, feintSpeed, plan.accel);
        } else if (elapsed < plan.reactDelay && arrivalSeconds > 0.9) {
          // Still reacting: keep drifting like the idle paddle.
          movePaddle(side, 0.5 + (ball.y - 0.5) * 0.25, dt, 0.4, 2.5);
        } else if (
          plan.style === "late" &&
          arrivalSeconds > plan.dashAt &&
          distance / Math.max(0.1, arrivalSeconds - 0.08) < 1.15
        ) {
          // Last-minute save in the making: amble, don't commit yet.
          movePaddle(side, targetY, dt, 0.22, 2);
        } else {
          let maxSpeed = plan.style === "eager"
            ? plan.maxSpeed * 1.25
            : plan.maxSpeed;
          if (arrivalSeconds < 0.9) {
            // Safety lunge: whatever the style, actually make the save.
            // If the planned contact point is no longer reachable,
            // abandon the fancy angle and just get centred on the ball.
            const reachable = 2.6 * arrivalSeconds * 0.75;
            if (distance > reachable) targetY = interceptY - effectiveOffset * PADDLE_H;
            const distNow = Math.abs(clampPaddleY(targetY) - paddle.y);
            const needed =
              (distNow / Math.max(0.05, arrivalSeconds - 0.02)) * 1.25;
            maxSpeed = Math.min(2.8, Math.max(maxSpeed, needed));
          }
          movePaddle(side, targetY, dt, maxSpeed, plan.accel);
          if (arrivalSeconds < 0.3) {
            // Final settle on the planned contact point, so a stylish
            // approach never turns into an accidental whiff.
            paddle.y += (clampPaddleY(targetY) - paddle.y) *
              Math.min(1, dt * 20);
            paddle.vel = 0;
          }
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
        limitReturnAngle(side);
        paddles[side].lastOffset = rel;
        approachId += 1;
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
      // Black overscan past every edge: fractional CSS size x DPR
      // rounding can leave a hairline of unpainted canvas, and the
      // pixel-shift drift can expose an edge — neither should ever
      // show anything but black.
      g.fillStyle = "#000";
      g.fillRect(-4, -4, W + 8, H + 8);
      g.fillStyle = "#fff";

      if (home) {
        // Home Pong border lines.
        const t = 0.02 * H;
        g.fillRect(0.02 * W, TOP * H - t, W * 0.96, t);
        g.fillRect(0.02 * W, BOTTOM * H, W * 0.96, t);
      }

      // Net: small square dashes down the centre. Start one dash
      // below the top so no dash touches the screen edge — a dash
      // flush with y=0 reads as a stray white line at the top of
      // the tablet (and the pixel-shift drift can clip it there).
      const dashH = home ? 0.032 : 0.018;
      const dashW = home ? 0.02 : 0.009;
      for (let y = TOP + dashH; y + dashH <= BOTTOM + 0.001; y += dashH * 2) {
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

      // Black edge mask, painted last: a few CSS pixels on every
      // side. On Christopher's tablet a 1px white line ran the full
      // width of the top edge in arcade style, where nothing in the
      // scene paints a full-width line — an unpainted/compositing
      // edge row showing light from behind the canvas. Masking the
      // outermost rows guarantees the playfield edge is black
      // whatever the tablet's scaler does; at 3px it is invisible
      // against the black field and clips nothing that matters
      // (net dashes already start below the top).
      g.fillStyle = "#000";
      g.fillRect(-4, -4, W + 8, 7); // top
      g.fillRect(-4, H - 3, W + 8, 7); // bottom
      g.fillRect(-4, -4, 7, H + 8); // left
      g.fillRect(W - 3, -4, 7, H + 8); // right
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
