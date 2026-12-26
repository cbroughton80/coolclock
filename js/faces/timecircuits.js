// Time Circuits face: a homage to the DeLorean dashboard display —
// DESTINATION TIME in red, PRESENT TIME in green (live), and LAST
// TIME DEPARTED in amber, each as MONTH DAY YEAR, AM/PM dots, and
// HOUR : MIN in glowing LED-style type on a brushed metal panel.
// Destination/departed presets are per-face options, shown only
// while this face is selected.

const MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];

// [year, monthIndex, day, hour, minute]
const PRESETS = {
  "1985": [1985, 9, 26, 1, 21],   // Oct 26 1985, 1:21 AM — first trip
  "1955": [1955, 10, 5, 6, 0],    // Nov 5 1955, 6:00 AM — lightning
  "2015": [2015, 9, 21, 16, 29],  // Oct 21 2015, 4:29 PM — the future
  "1885": [1885, 8, 2, 8, 0],     // Sep 2 1885 — the Old West
};

function fieldsFor(date) {
  const hour24 = date.getHours();
  return {
    month: MONTHS[date.getMonth()],
    day: String(date.getDate()).padStart(2, "0"),
    year: String(date.getFullYear()),
    am: hour24 < 12,
    hour: String(hour24 % 12 || 12).padStart(2, "0"),
    minute: String(date.getMinutes()).padStart(2, "0"),
  };
}

function presetDate(key, now) {
  if (key === "tomorrow") return new Date(now.getTime() + 24 * 3600 * 1000);
  if (key === "yesterday") return new Date(now.getTime() - 24 * 3600 * 1000);
  const p = PRESETS[key] || PRESETS["1985"];
  return new Date(p[0], p[1], p[2], p[3], p[4]);
}


// Sixteen-segment renderer: digits use the classic seven segments,
// month letters use the full sixteen (with diagonals), matching the
// movie prop's LED modules. Segments are named by their endpoints on
// a 3x3 grid (columns l/c/r, rows t/m/b).
const SEG = {
  a1:["lt","ct"], a2:["ct","rt"], b:["rt","rm"], c:["rm","rb"],
  d1:["lb","cb"], d2:["cb","rb"], e:["lm","lb"], f:["lt","lm"],
  g1:["lm","cm"], g2:["cm","rm"], h:["lt","cm"], i:["ct","cm"],
  j:["rt","cm"], k:["cm","rb"], l:["cm","cb"], m:["cm","lb"],
};
const GLYPHS = {
  "0":"a1 a2 b c d1 d2 e f", "1":"b c", "2":"a1 a2 b g1 g2 e d1 d2",
  "3":"a1 a2 b c d1 d2 g1 g2", "4":"f g1 g2 b c", "5":"a1 a2 f g1 g2 c d1 d2",
  "6":"a1 a2 f e c d1 d2 g1 g2", "7":"a1 a2 b c",
  "8":"a1 a2 b c d1 d2 e f g1 g2", "9":"a1 a2 b c d1 d2 f g1 g2",
  A:"a1 a2 b c e f g1 g2", B:"a1 a2 b c d1 d2 g1 g2 i l",
  C:"a1 a2 d1 d2 e f", D:"a1 a2 b c d1 d2 i l",
  E:"a1 a2 d1 d2 e f g1", F:"a1 a2 e f g1",
  G:"a1 a2 c d1 d2 e f g2", J:"b c d1 d2 e",
  L:"d1 d2 e f", M:"b c e f h j", N:"b c e f h k",
  O:"a1 a2 b c d1 d2 e f", P:"a1 a2 b e f g1 g2",
  R:"a1 a2 b e f g1 g2 k", S:"a1 a2 c d1 d2 f g1 g2",
  T:"a1 a2 i l", U:"b c d1 d2 e f", V:"e f j m", Y:"b f g1 g2 l",
};
const POINTS = { lt:[0,0], ct:[.5,0], rt:[1,0], lm:[0,.5], cm:[.5,.5], rm:[1,.5], lb:[0,1], cb:[.5,1], rb:[1,1] };

function drawSegments(canvas, text, colour) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const chars = [...text];
  const cellH = rect.height * 0.92;
  const cellW = cellH * 0.58;
  const gap = cellH * 0.16;
  const totalW = chars.length * cellW + (chars.length - 1) * gap;
  const startX = (rect.width - totalW) / 2;
  const startY = (rect.height - cellH) / 2;
  const slant = cellH * 0.05;
  g.lineCap = "butt";
  const strokeSegs = (segs, x) => {
    for (const name of segs) {
      const [p1, p2] = SEG[name];
      const [x1, y1] = POINTS[p1];
      const [x2, y2] = POINTS[p2];
      g.beginPath();
      g.moveTo(x + x1 * cellW + slant * (1 - y1), startY + y1 * cellH);
      g.lineTo(x + x2 * cellW + slant * (1 - y2), startY + y2 * cellH);
      g.stroke();
    }
  };
  chars.forEach((ch, idx) => {
    const x = startX + idx * (cellW + gap);
    const lit = (GLYPHS[ch] || "").split(" ").filter(Boolean);
    // Ghost of every unlit segment.
    g.strokeStyle = colour + "14";
    g.lineWidth = cellH * 0.13;
    g.shadowBlur = 0;
    strokeSegs(Object.keys(SEG).filter((n) => !lit.includes(n)), x);
    // Lit segments with glow, then a hotter core.
    g.strokeStyle = colour;
    g.shadowColor = colour;
    g.shadowBlur = cellH * 0.16;
    strokeSegs(lit, x);
    g.strokeStyle = "rgba(255,255,255,0.35)";
    g.lineWidth = cellH * 0.055;
    g.shadowBlur = cellH * 0.05;
    strokeSegs(lit, x);
  });
}

const CSS = `
.cc-tc-wrap{position:absolute;inset:0;display:grid;place-items:center;}
.cc-tc-layout{display:flex;gap:.55em;align-items:stretch;}
.cc-tc-flux{position:relative;width:5.6em;border-radius:.35em;background:repeating-linear-gradient(47deg,rgba(255,255,255,.025) 0 3px,transparent 3px 7px),repeating-linear-gradient(-53deg,rgba(0,0,0,.05) 0 4px,transparent 4px 9px),linear-gradient(180deg,#3a3d40,#232527 12%,#2c2f31 50%,#1d1f21);box-shadow:inset 0 1px 0 rgba(255,255,255,.25),inset 0 -2px 6px rgba(0,0,0,.8),0 .4em 1.2em rgba(0,0,0,.7);padding:.5em .45em .65em;display:flex;flex-direction:column;}
.cc-tc-warn{display:grid;gap:.18em;margin-bottom:.45em;}
.cc-tc-warn span{background:linear-gradient(180deg,#e8e2d4,#cfc7b2);color:#22201a;font-size:.225em;font-weight:800;letter-spacing:.08em;white-space:nowrap;text-align:center;padding:.3em .2em;border-radius:.1em;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgba(0,0,0,.6);}
.cc-tc-flux-glass{position:relative;flex:1;display:flex;}
.cc-tc-flux-glass::after{content:"";position:absolute;inset:0;border-radius:.18em;background:linear-gradient(115deg,rgba(255,255,255,.14) 0%,rgba(255,255,255,.03) 28%,transparent 45%,transparent 70%,rgba(255,255,255,.06) 100%);pointer-events:none;}
.cc-tc-flux canvas{flex:1;width:100%;min-height:0;background:radial-gradient(90% 90% at 50% 45%,#101216 0%,#050607 75%);border-radius:.18em;box-shadow:inset 0 .08em .3em rgba(0,0,0,.95);}
.cc-tc-flux .cc-tc-label{margin:.45em auto 0;font-size:.3em;letter-spacing:.16em;white-space:nowrap;}
.cc-tc-wrap{background:radial-gradient(120% 120% at 50% 40%,#17181a 0%,#050506 70%);}
.cc-tc-panel{position:relative;background:repeating-linear-gradient(47deg,rgba(255,255,255,.025) 0 3px,transparent 3px 7px),repeating-linear-gradient(-53deg,rgba(0,0,0,.05) 0 4px,transparent 4px 9px),linear-gradient(180deg,#43464a,#2a2c2e 12%,#33363a 50%,#222426);border-radius:.35em;box-shadow:inset 0 1px 0 rgba(255,255,255,.25),inset 0 -2px 6px rgba(0,0,0,.8),0 .4em 1.2em rgba(0,0,0,.7);padding:.55em .7em .65em;font-family:"Helvetica Neue",Arial,sans-serif;}
.cc-tc-screw{position:absolute;width:.32em;height:.32em;border-radius:50%;background:radial-gradient(circle at 35% 30%,#cfd3d6,#6a6e72 55%,#33363a);box-shadow:inset 0 0 2px #000;}
.cc-tc-screw::after{content:"";position:absolute;left:12%;right:12%;top:46%;height:8%;background:#22252a;transform:rotate(38deg);}
.cc-tc-head,.cc-tc-row{display:grid;grid-template-columns:2.15em 1.35em 2.9em .95em 1.5em .45em 1.5em;align-items:center;column-gap:.28em;}
.cc-tc-head{color:#f3e9e4;font-weight:700;text-align:center;margin-bottom:.14em;}
.cc-tc-head span{font-size:.32em;letter-spacing:.18em;background:linear-gradient(180deg,#7e1d12,#5d130b);padding:.22em .5em .22em .68em;border-radius:.12em;box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 1px 2px rgba(0,0,0,.7);}
.cc-tc-cell{background:linear-gradient(180deg,#0a0a0b,#141415 45%,#060607);border-radius:.06em;box-shadow:inset 0 .06em .18em rgba(0,0,0,.95),inset 0 -1px 0 rgba(255,255,255,.08);height:1.12em;padding:.05em .04em;}
.cc-tc-cell canvas{display:block;width:100%;height:100%;}
.cc-tc-red{color:#ff3b1f;text-shadow:0 0 .14em rgba(255,59,31,.95),0 0 .45em rgba(255,59,31,.55);}
.cc-tc-green{color:#39ff4d;text-shadow:0 0 .14em rgba(57,255,77,.9),0 0 .45em rgba(57,255,77,.5);}
.cc-tc-amber{color:#ffb01f;text-shadow:0 0 .14em rgba(255,176,31,.95),0 0 .45em rgba(255,176,31,.55);}
.cc-tc-colon{display:grid;gap:.34em;justify-items:center;}
.cc-tc-colon i{width:.17em;height:.17em;border-radius:50%;background:#ffd94d;box-shadow:0 0 .22em rgba(255,217,77,.9);}
.cc-tc-ampm{display:grid;gap:.14em;justify-items:center;color:#f3e9e4;font-size:.3em;font-weight:700;letter-spacing:.08em;}
.cc-tc-ampm span{background:linear-gradient(180deg,#7e1d12,#5d130b);padding:.18em .4em;border-radius:.12em;}
.cc-tc-ampm span{display:flex;align-items:center;gap:.35em;}
.cc-tc-dot{width:.85em;height:.85em;border-radius:50%;background:#2a2a28;box-shadow:inset 0 1px 2px #000;}
.cc-tc-label{margin:.32em auto .55em;width:fit-content;background:#0b0b0c;color:#f2f0e9;font-weight:700;font-size:.36em;letter-spacing:.3em;padding:.28em .9em .28em 1.2em;border-radius:.15em;box-shadow:inset 0 1px 3px #000,0 1px 0 rgba(255,255,255,.12);text-align:center;}
.cc-tc-label:last-child{margin-bottom:0;}
`;

function rowHtml(id) {
  const cell = (f) => `<div class="cc-tc-cell"><canvas data-f="${f}"></canvas></div>`;
  return `<div class="cc-tc-head"><span>MONTH</span><span>DAY</span><span>YEAR</span><span></span><span>HOUR</span><span></span><span>MIN</span></div>
  <div class="cc-tc-row" id="${id}">
    ${cell("month")}${cell("day")}${cell("year")}
    <div class="cc-tc-ampm">
      <span><i class="cc-tc-dot" data-f="amdot"></i>AM</span>
      <span><i class="cc-tc-dot" data-f="pmdot"></i>PM</span>
    </div>
    ${cell("hour")}
    <div class="cc-tc-colon"><i></i><i></i></div>
    ${cell("minute")}
  </div>`;
}

export const timeCircuitsFace = {
  id: "timecircuits",
  name: "Time Circuits",
  options: [
    {
      key: "destination",
      label: "Destination",
      default: "1985",
      choices: [
        { value: "1985", label: "Oct 26 1985" },
        { value: "1955", label: "Nov 5 1955" },
        { value: "2015", label: "Oct 21 2015" },
        { value: "1885", label: "Sep 2 1885" },
        { value: "tomorrow", label: "Tomorrow" },
      ],
    },
    {
      key: "flux",
      label: "Flux capacitor",
      default: "on",
      choices: [
        { value: "on", label: "On" },
        { value: "off", label: "Off" },
      ],
    },
    {
      key: "departed",
      label: "Last departed",
      default: "yesterday",
      choices: [
        { value: "yesterday", label: "Yesterday" },
        { value: "1985", label: "Oct 26 1985" },
        { value: "1955", label: "Nov 5 1955" },
        { value: "2015", label: "Oct 21 2015" },
      ],
    },
  ],

  mount(el, ctx) {
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    const wrap = document.createElement("div");
    wrap.className = "cc-tc-wrap";
    const showFlux = ctx.faceSettings?.flux !== "off";
    wrap.innerHTML = `
      <div class="cc-tc-layout">
      ${showFlux ? `<div class="cc-tc-flux"><div class="cc-tc-warn"><span>DISCONNECT CAPACITOR DRIVE</span><span>BEFORE OPENING</span><span>SHIELD EYES FROM LIGHT</span></div><div class="cc-tc-flux-glass"><canvas id="cc-tc-flux-canvas"></canvas></div><div class="cc-tc-label">FLUX CAPACITOR</div></div>` : ""}
      <div class="cc-tc-panel">
        <i class="cc-tc-screw" style="top:.28em;left:.28em"></i>
        <i class="cc-tc-screw" style="top:.28em;right:.28em"></i>
        <i class="cc-tc-screw" style="bottom:.28em;left:.28em"></i>
        <i class="cc-tc-screw" style="bottom:.28em;right:.28em"></i>
${rowHtml("cc-tc-dest")}
        <div class="cc-tc-label">DESTINATION TIME</div>
        ${rowHtml("cc-tc-present")}
        <div class="cc-tc-label">PRESENT TIME</div>
        ${rowHtml("cc-tc-departed")}
        <div class="cc-tc-label">LAST TIME DEPARTED</div>
      </div>
      </div>`;
    el.appendChild(wrap);
    const panel = wrap.querySelector(".cc-tc-layout");
    const fluxCanvas = wrap.querySelector("#cc-tc-flux-canvas");

    const rows = {
      dest: wrap.querySelector("#cc-tc-dest"),
      present: wrap.querySelector("#cc-tc-present"),
      departed: wrap.querySelector("#cc-tc-departed"),
    };
    const dotColours = { dest: "#ff3b1f", present: "#39ff4d", departed: "#ffb01f" };

    function setRow(rowEl, date, colour) {
      const f = fieldsFor(date);
      for (const key of ["month", "day", "year", "hour", "minute"]) {
        drawSegments(rowEl.querySelector(`[data-f="${key}"]`), f[key], colour);
      }
      for (const [key, on] of [["amdot", f.am], ["pmdot", !f.am]]) {
        const dot = rowEl.querySelector(`[data-f="${key}"]`);
        dot.style.background = on ? "#ffd94d" : "#2a2a28";
        dot.style.boxShadow = on ? "0 0 .5em rgba(255,217,77,.95)" : "inset 0 1px 2px #000";
      }
    }

    function fit() {
      const rect = el.getBoundingClientRect();
      const w = Math.min(rect.width, window.innerWidth);
      const h = Math.min(rect.height, window.innerHeight);
      // Panel is ~13.4em wide, ~7.6em tall at font-size 1em.
      panel.style.fontSize = `${Math.max(10, Math.min(w / (showFlux ? 20.6 : 14.2), h / 9.6))}px`;
      tick();
    }

    function tick() {
      const now = ctx.now();
      setRow(rows.dest, presetDate(ctx.faceSettings?.destination || "1985", now), dotColours.dest);
      setRow(rows.present, now, dotColours.present);
      setRow(rows.departed, presetDate(ctx.faceSettings?.departed || "yesterday", now), dotColours.departed);
    }


    // Flux capacitor: three glass tubes in a Y, pulses of light
    // travelling inward to the centre, like the prop idling.
    let fluxFrame = null;
    function drawFlux(nowMs) {
      if (!fluxCanvas) return;
      const rect = fluxCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) { fluxFrame = requestAnimationFrame(drawFlux); return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (fluxCanvas.width !== Math.round(rect.width * dpr)) {
        fluxCanvas.width = Math.round(rect.width * dpr);
        fluxCanvas.height = Math.round(rect.height * dpr);
      }
      const g = fluxCanvas.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = rect.width, H = rect.height;
      g.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.44;
      const ends = [[W * 0.16, H * 0.13], [W * 0.84, H * 0.13], [W * 0.5, H * 0.88]];
      const t = nowMs / 1000;
      const flicker = 0.9 + 0.1 * Math.sin(t * 47) * Math.sin(t * 31);
      for (const [ex, ey] of ends) {
        // Glass tube
        g.lineCap = "round";
        g.strokeStyle = "rgba(160,190,210,0.28)";
        g.lineWidth = W * 0.105;
        g.beginPath(); g.moveTo(ex, ey); g.lineTo(cx, cy); g.stroke();
        g.strokeStyle = "rgba(10,14,18,0.9)";
        g.lineWidth = W * 0.082;
        g.beginPath(); g.moveTo(ex, ey); g.lineTo(cx, cy); g.stroke();
        // End cap / electrode
        g.fillStyle = "#565b60";
        g.beginPath(); g.arc(ex, ey, W * 0.062, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#2c2f33";
        g.beginPath(); g.arc(ex, ey, W * 0.038, 0, Math.PI * 2); g.fill();
        // Light nodes travelling inward
        const nodes = 7;
        for (let i = 0; i < nodes; i++) {
          const frac = i / (nodes - 1); // 0 at end, 1 at centre
          const x = ex + (cx - ex) * frac;
          const y = ey + (cy - ey) * frac;
          const pulse = Math.pow(0.5 + 0.5 * Math.sin((frac * 1.6 - t * 1.4) * Math.PI * 2), 3);
          const glow = (0.25 + 0.75 * pulse) * flicker;
          g.shadowColor = "rgba(140,220,255,0.95)";
          g.shadowBlur = W * 0.09 * glow;
          g.fillStyle = `rgba(${170 + 70 * glow},${225 + 25 * glow},255,${0.35 + 0.65 * glow})`;
          g.beginPath(); g.arc(x, y, W * (0.026 + 0.02 * pulse), 0, Math.PI * 2); g.fill();
        }
        g.shadowBlur = 0;
        // Crackling lightning along the tube, re-jittered each frame
        const dx = cx - ex, dy = cy - ey;
        const len = Math.hypot(dx, dy) || 1;
        const px = -dy / len, py = dx / len;
        g.strokeStyle = `rgba(164,234,248,${0.55 * flicker})`;
        g.lineWidth = W * 0.016;
        g.shadowColor = "rgba(140,220,255,0.9)";
        g.shadowBlur = W * 0.05;
        g.beginPath();
        const steps = 9;
        for (let i = 0; i <= steps; i++) {
          const frac = i / steps;
          const jitter = (i === 0 || i === steps) ? 0 : (Math.random() - 0.5) * W * 0.055;
          const x = ex + dx * frac + px * jitter;
          const y = ey + dy * frac + py * jitter;
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
        g.shadowBlur = 0;
      }
      // Centre junction, breathing
      const core = 0.75 + 0.25 * Math.sin(t * 2.8);
      g.shadowColor = "rgba(160,230,255,1)";
      g.shadowBlur = W * 0.16 * core;
      g.fillStyle = `rgba(220,245,255,${0.85 * flicker})`;
      g.beginPath(); g.arc(cx, cy, W * 0.055, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = "rgba(190,220,235,0.5)";
      g.lineWidth = W * 0.014;
      g.beginPath(); g.arc(cx, cy, W * 0.085, 0, Math.PI * 2); g.stroke();
      fluxFrame = requestAnimationFrame(drawFlux);
    }
    if (fluxCanvas) fluxFrame = requestAnimationFrame(drawFlux);

    const observer = new ResizeObserver(fit);
    observer.observe(el);
    window.visualViewport?.addEventListener("resize", fit);
    fit();
    tick();
    const timer = setInterval(tick, 250);

    return {
      destroy() {
        clearInterval(timer);
        if (fluxFrame) cancelAnimationFrame(fluxFrame);
        observer.disconnect();
        window.visualViewport?.removeEventListener("resize", fit);
        wrap.remove();
        style.remove();
      },
    };
  },
};
