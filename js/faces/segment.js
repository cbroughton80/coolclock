// 1980s LED alarm-clock face: seven-segment digits (plus the
// decimal-point eighth segment, used for the PM dot) behind smoked
// plastic, with unlit-segment ghosting, a blinking colon, and a
// soft LED glow. Self-contained module; declares its own options
// (colour, glow, seconds) so the shell only shows them while this
// face is selected.

import { SEGMENTS } from "./pong-logic.js";

const COLOURS = {
  red: { lit: "#ff2a1a", core: "#ffb3a3", ghost: "rgba(255,42,26,0.07)" },
  amber: { lit: "#ff9a1f", core: "#ffd9a3", ghost: "rgba(255,154,31,0.07)" },
  green: { lit: "#2aff5a", core: "#b3ffc4", ghost: "rgba(42,255,90,0.06)" },
  cyan: { lit: "#1fd8ff", core: "#a3ecff", ghost: "rgba(31,216,255,0.06)" },
};

const GLOW = { off: 0, subtle: 0.16, strong: 0.34 };

// Segment polygons in digit space: width 0.58, height 1, thickness t.
// Slight rightward slant at the top, like real LED modules.
function segmentPath(g, seg, x, y, h) {
  const w = h * 0.58;
  const t = h * 0.13;
  const slant = h * 0.045;
  const sx = (yy) => x + slant * (1 - (yy - y) / h);
  const horiz = (cy) => {
    const left = sx(cy) + t * 0.55;
    const right = sx(cy) + w - t * 0.55;
    g.beginPath();
    g.moveTo(left, cy);
    g.lineTo(left + t / 2, cy - t / 2);
    g.lineTo(right - t / 2, cy - t / 2);
    g.lineTo(right, cy);
    g.lineTo(right - t / 2, cy + t / 2);
    g.lineTo(left + t / 2, cy + t / 2);
    g.closePath();
  };
  const vert = (cx, top, bottom) => {
    g.beginPath();
    g.moveTo(sx(top) + cx, top + t * 0.55);
    g.lineTo(sx(top) + cx + t / 2, top + t * 0.55 + t / 2);
    g.lineTo(sx(bottom) + cx + t / 2, bottom - t * 0.55 - t / 2);
    g.lineTo(sx(bottom) + cx, bottom - t * 0.55);
    g.lineTo(sx(bottom) + cx - t / 2, bottom - t * 0.55 - t / 2);
    g.lineTo(sx(top) + cx - t / 2, top + t * 0.55 + t / 2);
    g.closePath();
  };
  const mid = y + h / 2;
  switch (seg) {
    case "a": horiz(y + t / 2); break;
    case "g": horiz(mid); break;
    case "d": horiz(y + h - t / 2); break;
    case "f": vert(t / 2, y, mid); break;
    case "b": vert(w - t / 2, y, mid); break;
    case "e": vert(t / 2, mid, y + h); break;
    case "c": vert(w - t / 2, mid, y + h); break;
  }
}

export const segmentFace = {
  id: "segment",
  name: "LED Segment",
  options: [
    {
      key: "colour",
      label: "Colour",
      default: "red",
      choices: [
        { value: "red", label: "Red" },
        { value: "amber", label: "Amber" },
        { value: "green", label: "Green" },
        { value: "cyan", label: "Cyan" },
      ],
    },
    {
      key: "glow",
      label: "Glow",
      default: "subtle",
      choices: [
        { value: "off", label: "Off" },
        { value: "subtle", label: "Subtle" },
        { value: "strong", label: "Strong" },
      ],
    },
    {
      key: "seconds",
      label: "Seconds",
      default: "off",
      choices: [
        { value: "off", label: "Off" },
        { value: "on", label: "On" },
      ],
    },
  ],

  mount(el, ctx) {
    const colour = COLOURS[ctx.faceSettings?.colour] || COLOURS.red;
    const glowAmount = GLOW[ctx.faceSettings?.glow] ?? GLOW.subtle;
    const showSeconds = ctx.faceSettings?.seconds === "on";

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "LED segment clock");
    el.appendChild(canvas);
    const g = canvas.getContext("2d");
    let W = 0;
    let H = 0;

    function resize() {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // Cap to the visible window: after rotation the stage can
      // briefly report a taller box than what is on screen, which
      // would push the panel below centre.
      W = Math.min(rect.width, window.innerWidth);
      H = Math.min(rect.height, window.innerHeight);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function drawDigit(ch, x, y, h) {
      const lit = SEGMENTS[ch] || "";
      // Ghost of the unlit segments, visible through smoked plastic.
      g.fillStyle = colour.ghost;
      g.shadowBlur = 0;
      for (const seg of "abcdefg") {
        if (!lit.includes(seg)) {
          segmentPath(g, seg, x, y, h);
          g.fill();
        }
      }
      if (!lit) return;
      // Glow pass, then a hotter core so the middle of each segment
      // looks brighter than its edges, like a real LED.
      g.shadowColor = colour.lit;
      g.shadowBlur = h * glowAmount;
      g.fillStyle = colour.lit;
      for (const seg of lit) {
        segmentPath(g, seg, x, y, h);
        g.fill();
      }
      g.shadowBlur = h * glowAmount * 0.4;
      g.globalAlpha = 0.55;
      g.fillStyle = colour.core;
      for (const seg of lit) {
        segmentPath(g, seg, x + h * 0.012, y + h * 0.012, h * 0.976);
        g.fill();
      }
      g.globalAlpha = 1;
      g.shadowBlur = 0;
    }

    function drawDot(cx, cy, r, on) {
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      if (on) {
        g.shadowColor = colour.lit;
        g.shadowBlur = r * glowAmount * 6;
        g.fillStyle = colour.lit;
      } else {
        g.shadowBlur = 0;
        g.fillStyle = colour.ghost;
      }
      g.fill();
      g.shadowBlur = 0;
    }

    function draw() {
      if (!W || !H) return;
      const nowDate = ctx.now();
      let hour = nowDate.getHours();
      const pm = hour >= 12;
      if (!ctx.settings.hour24) hour = hour % 12 || 12;
      const hourText = ctx.settings.hour24
        ? String(hour).padStart(2, "0")
        : String(hour).padStart(2, " ");
      const minuteText = String(nowDate.getMinutes()).padStart(2, "0");
      const secondText = String(nowDate.getSeconds()).padStart(2, "0");
      const colonOn = nowDate.getSeconds() % 2 === 0;

      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#101012");
      bg.addColorStop(0.5, "#080809");
      bg.addColorStop(1, "#0d0d0f");
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);

      // Layout in digit-height units.
      const digitW = 0.58;
      const gap = 0.16;
      const colonW = 0.3;
      const secScale = 0.55;
      const mainUnits = digitW * 4 + gap * 3 + colonW;
      const secUnits = showSeconds
        ? gap + colonW * secScale + (digitW * 2 + gap) * secScale
        : 0;
      const totalUnits = mainUnits + secUnits + 0.35; // PM dot room
      const h = Math.min((W * 0.94) / (totalUnits + 0.44), H * 0.66);
      const totalW = totalUnits * h;
      let x = (W - totalW) / 2;
      const y = (H - h) / 2;

      // Smoked-plastic panel behind the digits.
      const pad = h * 0.22;
      const panel = g.createLinearGradient(0, y - pad, 0, y + h + pad);
      panel.addColorStop(0, "#1a1a1c");
      panel.addColorStop(0.5, "#0c0c0e");
      panel.addColorStop(1, "#141416");
      g.fillStyle = panel;
      g.beginPath();
      g.roundRect(x - pad, y - pad, totalW + pad * 2, h + pad * 2, h * 0.09);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.07)";
      g.stroke();

      const drawPair = (text, startX, digitH, topY) => {
        let cx = startX;
        for (const ch of text) {
          drawDigit(ch, cx, topY, digitH);
          cx += (digitW + gap) * digitH;
        }
        return cx - gap * digitH;
      };

      x = drawPair(hourText, x, h, y);
      // Colon
      drawDot(x + (colonW * h) / 2, y + h * 0.34, h * 0.055, colonOn);
      drawDot(x + (colonW * h) / 2, y + h * 0.66, h * 0.055, colonOn);
      x += colonW * h;
      x = drawPair(minuteText, x, h, y);

      if (showSeconds) {
        const sh = h * secScale;
        const sy = y + h - sh;
        x += gap * h;
        drawDot(x + (colonW * sh) / 2, sy + sh * 0.34, sh * 0.055, colonOn);
        drawDot(x + (colonW * sh) / 2, sy + sh * 0.66, sh * 0.055, colonOn);
        x += colonW * sh;
        x = drawPair(secondText, x, sh, sy);
      }

      // PM indicator: the eighth segment, as a dot plus label.
      if (!ctx.settings.hour24) {
        const dotX = x + h * 0.18;
        drawDot(dotX, y + h * 0.12, h * 0.045, pm);
        g.fillStyle = pm ? colour.lit : colour.ghost;
        g.font = `700 ${h * 0.11}px "Helvetica Neue", Arial, sans-serif`;
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText("PM", dotX + h * 0.09, y + h * 0.12);
      }
    }

    const observer = new ResizeObserver(resize);
    observer.observe(el);
    window.visualViewport?.addEventListener("resize", resize);
    resize();
    const timer = setInterval(draw, 100);

    return {
      destroy() {
        clearInterval(timer);
        observer.disconnect();
        window.visualViewport?.removeEventListener("resize", resize);
        canvas.remove();
      },
    };
  },
};
