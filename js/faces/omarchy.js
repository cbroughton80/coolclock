// Omarchy-inspired ASCII face.
//
// Omarchy's screensaver is ASCII art run through TerminalTextEffects
// (tte), picking a random effect each loop: decrypt, matrix rain,
// laser etch, wipe, and friends, white on black in a fullscreen
// terminal. This face recreates that feel for a clock: the time as
// big block digits, and on every minute change a random effect
// animates the new time in, then holds the final frame — exactly
// like the screensaver holding its art between loops.
//
// Effects are implemented directly on a character grid (no vendored
// dependency), each cell revealing on its own schedule.

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+<>/\\|";

// 5x7 block digit font, '#' = filled cell.
export const BLOCK_FONT = {
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..#..", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", "..#.."],
  ":": [".....", "..#..", "..#..", ".....", "..#..", "..#..", "....."],
};

const EFFECTS = ["decrypt", "matrix", "laser", "wipe", "rain", "sparkle"];

export function timeString(date, hour24) {
  let h = date.getHours();
  const m = String(date.getMinutes()).padStart(2, "0");
  if (!hour24) {
    h = h % 12;
    if (h === 0) h = 12;
  }
  return `${hour24 ? String(h).padStart(2, "0") : h}:${m}`;
}

const ACCENTS = {
  green: "110,255,160",
  amber: "255,190,90",
  cyan: "110,220,255",
  white: "235,235,235",
};

export const omarchyFace = {
  id: "omarchy",
  name: "Omarchy",
  options: [
    {
      key: "effect",
      label: "Effect",
      default: "random",
      choices: [
        { value: "random", label: "Random" },
        { value: "decrypt", label: "Decrypt" },
        { value: "matrix", label: "Matrix" },
        { value: "laser", label: "Laser" },
        { value: "wipe", label: "Wipe" },
        { value: "rain", label: "Rain" },
        { value: "sparkle", label: "Sparkle" },
        { value: "none", label: "None" },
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
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", "Omarchy ASCII clock");
    el.appendChild(canvas);
    const g = canvas.getContext("2d");

    let W = 0;
    let H = 0;
    let cells = []; // {col,row,colon,seed}
    let cols = 0;
    let rows = 7;
    let currentText = "";
    let effect = "decrypt";
    let effectStart = performance.now();
    const EFFECT_MS = 1700;

    function buildCells(text) {
      cells = [];
      let cursor = 0;
      [...text].forEach((ch) => {
        const glyph = BLOCK_FONT[ch];
        if (!glyph) return;
        const width = ch === ":" ? 3 : 5; // colon sits tighter
        glyph.forEach((line, row) => {
          [...line].forEach((px, col) => {
            if (px !== "#") return;
            cells.push({
              col: cursor + col - (ch === ":" ? 1 : 0),
              row,
              colon: ch === ":",
              seed: Math.random(),
              glyph: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
            });
          });
        });
        cursor += width + 1;
      });
      cols = cursor - 1;
    }

    const accent = ACCENTS[ctx.faceSettings?.accent] || ACCENTS.green;
    const accentCss = (alpha) => `rgba(${accent},${alpha})`;

    function startEffect(text) {
      currentText = text;
      buildCells(text);
      const chosen = ctx.faceSettings?.effect || "random";
      effect =
        chosen === "random"
          ? EFFECTS[Math.floor(Math.random() * EFFECTS.length)]
          : chosen;
      effectStart = performance.now();
    }

    function resize() {
      const rect = el.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    startEffect(timeString(ctx.now(), ctx.settings.hour24));

    // When does this cell reveal, as 0..1 of the effect?
    function revealAt(cell) {
      switch (effect) {
        case "matrix":
          return (cell.row / rows) * 0.55 + cell.seed * 0.2;
        case "laser":
          return (cell.col / cols) * 0.85;
        case "wipe":
          return ((cell.col / cols) + (cell.row / rows)) / 2 * 0.9;
        case "rain":
          return cell.seed * 0.45;
        case "sparkle":
          return cell.seed * 0.8;
        case "decrypt":
        default:
          return cell.seed * 0.75;
      }
    }

    function draw(nowDate) {
      const text = timeString(nowDate, ctx.settings.hour24);
      if (text !== currentText) startEffect(text);

      const p = effect === "none" ? 1 : Math.min(1, (performance.now() - effectStart) / EFFECT_MS);
      const cell = Math.min((W * 0.86) / cols, (H * 0.52) / rows);
      const gridW = cell * cols;
      const gridH = cell * rows;
      const originX = (W - gridW) / 2;
      const originY = (H - gridH) / 2 - H * 0.04;
      const colonDim = nowDate.getSeconds() % 2 === 1 && p >= 1;

      g.fillStyle = "#000";
      g.fillRect(0, 0, W, H);

      // Faint terminal backdrop: sparse dots, very dim.
      g.fillStyle = accentCss(0.05);
      const step = Math.max(26, cell * 0.9);
      for (let x = step / 2; x < W; x += step) {
        for (let y = step / 2; y < H; y += step) {
          g.fillRect(x, y, 2, 2);
        }
      }

      // Prompt line, like a terminal about to print the time.
      g.font = `${Math.max(13, H * 0.026)}px ui-monospace, Menlo, Consolas, monospace`;
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillStyle = accentCss(0.75);
      g.fillText("$ date +%H:%M", originX, originY - cell * 1.1);

      g.textAlign = "center";
      g.font = `700 ${cell * 1.04}px ui-monospace, Menlo, Consolas, monospace`;

      for (const c of cells) {
        const reveal = revealAt(c);
        const x = originX + (c.col + 0.5) * cell;
        let y = originY + (c.row + 0.5) * cell;
        if (p < reveal) {
          // Not yet revealed: effect-specific placeholder.
          if (effect === "decrypt" && p > reveal - 0.35) {
            if (Math.random() < 0.3) {
              c.glyph = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            }
            g.fillStyle = accentCss(0.55);
            g.fillText(c.glyph, x, y);
          } else if (effect === "matrix") {
            const head = (p / 0.75) * rows;
            if (c.row < head && head - c.row < 2.2) {
              g.fillStyle = accentCss(0.8);
              g.fillText(
                GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
                x,
                y,
              );
            }
          }
          continue;
        }
        const age = p - reveal; // how long since this cell landed
        if (effect === "rain" && age < 0.35) {
          // Falls into place with a little ease-out.
          const t = age / 0.35;
          y -= (1 - t) * (1 - t) * cell * 3.2;
        }
        if (c.colon && colonDim) {
          g.fillStyle = "rgba(255,255,255,0.25)";
        } else if (age < 0.12 && p < 1) {
          g.fillStyle = accentCss(0.95); // landing flash in the accent
        } else if (age < 0.3 && p < 1) {
          g.fillStyle = "#e8fff0";
        } else {
          g.fillStyle = "#f4f4f4";
        }
        // Filled block per cell (the █ glyph's proportions vary too
        // much between monospace fonts to trust for the digits).
        const block = cell * 0.84;
        g.fillRect(x - block / 2, y - block / 2, block, block);
      }

      // Laser scan line while etching.
      if (effect === "laser" && p < 1) {
        const x = originX + gridW * Math.min(1, p / 0.85);
        g.fillStyle = accentCss(0.85);
        g.fillRect(x, originY - cell * 0.4, 2, gridH + cell * 0.8);
      }

      // Date line under the digits.
      const dateText = nowDate
        .toLocaleDateString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
        .toUpperCase();
      g.font = `${Math.max(14, H * 0.032)}px ui-monospace, Menlo, Consolas, monospace`;
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.fillText(dateText, W / 2, originY + gridH + cell * 1.25);
    }

    let raf = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      draw(ctx.now());
    }
    raf = requestAnimationFrame(frame);

    return {
      destroy() {
        cancelAnimationFrame(raf);
        observer.disconnect();
        canvas.remove();
      },
    };
  },
};
