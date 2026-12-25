// Omarchy TTE face: the real TerminalTextEffects catalog, via the
// vendored tte.js library (js/vendor/tte-js, MIT — see its LICENSE
// and THIRD_PARTY_NOTICES.md).
//
// Lineage: TerminalTextEffects (Python, ChrisBuilds) is the original
// engine Omarchy's screensaver used; ttfx is the Rust parity port
// Omarchy ships now; tte.js is a plain-JavaScript/Canvas adaptation
// of all 37 effects for the browser. This face feeds block-digit
// ASCII time to tte.js and runs an effect on every minute change,
// holding the final frame in between, like the screensaver loop.
//
// The hand-rolled Omarchy face (omarchy.js) stays alongside it so
// the two can be compared on the tablet.

import { createTextEffect, effectNames } from "../vendor/tte-js/index.js";
import { BLOCK_FONT, timeString } from "./omarchy.js";

const ACCENTS = {
  green: "#6effa0",
  amber: "#ffbe5a",
  cyan: "#6edcff",
  white: "#ebebeb",
};

// Curated subset for the settings panel; "random" draws from all 37.
const CURATED = [
  "decrypt",
  "matrix",
  "laseretch",
  "blackhole",
  "fireworks",
  "burn",
  "beams",
  "wipe",
];

function asciiTime(text) {
  const rows = Array.from({ length: 7 }, () => "");
  [...text].forEach((ch, i) => {
    const glyph = BLOCK_FONT[ch];
    if (!glyph) return;
    const width = ch === ":" ? 3 : 5;
    glyph.forEach((line, row) => {
      const slice = ch === ":" ? line.slice(1, 4) : line;
      rows[row] += slice.replaceAll("#", "█").replaceAll(".", " ");
      if (i < text.length - 1) rows[row] += " ";
    });
    void width;
  });
  return rows.join("\n");
}

export const omarchyTteFace = {
  id: "omarchy-tte",
  name: "Omarchy TTE",
  options: [
    {
      key: "effect",
      label: "Effect",
      default: "random",
      choices: [
        { value: "random", label: "Random (all 37)" },
        ...CURATED.map((name) => ({
          value: name,
          label: name[0].toUpperCase() + name.slice(1),
        })),
      ],
    },
    {
      key: "accent",
      label: "Accent",
      default: "green",
      choices: [
        { value: "green", label: "Green" },
        { value: "amber", label: "Amber" },
        { value: "cyan", label: "Cyan" },
        { value: "white", label: "White" },
      ],
    },
  ],

  mount(el, ctx) {
    const accent = ACCENTS[ctx.faceSettings?.accent] || ACCENTS.green;
    const chosen = ctx.faceSettings?.effect || "random";

    const wrap = document.createElement("div");
    wrap.style.cssText =
      "position:absolute;inset:0;display:flex;flex-direction:column;" +
      "align-items:center;justify-content:center;background:#000;overflow:hidden";
    const prompt = document.createElement("div");
    prompt.textContent = "$ ttfx --random-effect";
    prompt.style.cssText =
      `font-family:ui-monospace,Menlo,Consolas,monospace;color:${accent};` +
      "opacity:.75;align-self:flex-start;margin-left:7%";
    const pre = document.createElement("pre");
    pre.setAttribute("aria-label", "Omarchy TTE clock");
    pre.style.cssText =
      "margin:0;font-family:ui-monospace,Menlo,Consolas,monospace;" +
      "line-height:1.05;color:#f4f4f4;white-space:pre";
    const dateLine = document.createElement("div");
    dateLine.style.cssText =
      "font-family:ui-monospace,Menlo,Consolas,monospace;" +
      "color:rgba(255,255,255,.55);text-transform:uppercase";
    wrap.append(prompt, pre, dateLine);
    el.appendChild(wrap);

    let animation = null;
    let currentText = "";

    function fit() {
      const rect = el.getBoundingClientRect();
      const cols = Math.max(...asciiTime(currentText || "0:00").split("\n").map((r) => r.length));
      // Monospace advance is ~0.6em; fit width, cap by height.
      const byWidth = (rect.width * 0.76) / (cols * 0.66);
      const byHeight = (rect.height * 0.52) / 7 / 1.05;
      let size = Math.max(10, Math.min(byWidth, byHeight));
      pre.style.fontSize = `${size}px`;
      // Measure the real rendered width (font metrics vary) and
      // shrink until it fits with margin — estimates alone clipped
      // the last digit on some screens.
      const target = Math.min(rect.width, window.innerWidth) * 0.92;
      const rendered = pre.scrollWidth;
      if (rendered > target && rendered > 0) {
        size = Math.max(8, size * (target / rendered));
        pre.style.fontSize = `${size}px`;
      }
      prompt.style.fontSize = `${Math.max(13, rect.height * 0.026)}px`;
      prompt.style.marginBottom = `${size * 0.7}px`;
      dateLine.style.fontSize = `${Math.max(14, rect.height * 0.032)}px`;
      dateLine.style.marginTop = `${size * 0.8}px`;
    }

    function runEffect(text) {
      currentText = text;
      pre.textContent = asciiTime(text);
      fit();
      if (animation) animation.destroy();
      const effect =
        chosen === "random"
          ? effectNames()[Math.floor(Math.random() * effectNames().length)]
          : chosen;
      animation = createTextEffect(pre, {
        effect,
        duration: 2600,
        fps: 30, // plenty for a wall clock, kind to the Fire HD 10
        colors: [accent, "#ffffff"],
        background: "#000000",
        seed: Math.floor(Math.random() * 1e9),
        respectReducedMotion: false,
        // Block glyphs are wider than a monospace cell; scale the
        // canvas font so a glyph fits its cell instead of spilling
        // past the right edge.
        fontScale: 0.55,
      });
    }

    function tick() {
      const nowDate = ctx.now();
      const text = timeString(nowDate, ctx.settings.hour24);
      dateLine.textContent = nowDate.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      if (text !== currentText) runEffect(text);
    }

    const observer = new ResizeObserver(() => {
      fit();
      animation?.resize();
    });
    observer.observe(el);
    tick();
    const timer = setInterval(tick, 500);

    return {
      destroy() {
        clearInterval(timer);
        observer.disconnect();
        animation?.destroy();
        wrap.remove();
      },
    };
  },
};
