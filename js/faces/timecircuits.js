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

const CSS = `
.cc-tc-wrap{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(120% 120% at 50% 40%,#17181a 0%,#050506 70%);}
.cc-tc-panel{position:relative;background:linear-gradient(180deg,#3a3d40,#232527 12%,#2c2f31 50%,#1d1f21);border-radius:.35em;box-shadow:inset 0 1px 0 rgba(255,255,255,.25),inset 0 -2px 6px rgba(0,0,0,.8),0 .4em 1.2em rgba(0,0,0,.7);padding:.55em .7em .65em;font-family:"Helvetica Neue",Arial,sans-serif;}
.cc-tc-screw{position:absolute;width:.32em;height:.32em;border-radius:50%;background:radial-gradient(circle at 35% 30%,#cfd3d6,#6a6e72 55%,#33363a);box-shadow:inset 0 0 2px #000;}
.cc-tc-screw::after{content:"";position:absolute;left:12%;right:12%;top:46%;height:8%;background:#22252a;transform:rotate(38deg);}
.cc-tc-head,.cc-tc-row{display:grid;grid-template-columns:2.15em 1.35em 2.9em .95em 1.5em .45em 1.5em;align-items:center;column-gap:.28em;}
.cc-tc-head{color:#e8e6df;font-weight:700;text-align:center;margin-bottom:.12em;text-shadow:0 1px 2px #000;}
.cc-tc-head span{font-size:.34em;letter-spacing:.14em;}
.cc-tc-cell{background:linear-gradient(180deg,#0a0a0b,#141415 45%,#060607);border-radius:.09em;box-shadow:inset 0 .06em .18em rgba(0,0,0,.95),inset 0 -1px 0 rgba(255,255,255,.08);text-align:center;padding:.06em 0 .1em;font-family:"Courier New",ui-monospace,monospace;font-weight:700;font-size:1em;line-height:1.05;letter-spacing:.04em;}
.cc-tc-red{color:#ff3b1f;text-shadow:0 0 .14em rgba(255,59,31,.95),0 0 .45em rgba(255,59,31,.55);}
.cc-tc-green{color:#39ff4d;text-shadow:0 0 .14em rgba(57,255,77,.9),0 0 .45em rgba(57,255,77,.5);}
.cc-tc-amber{color:#ffb01f;text-shadow:0 0 .14em rgba(255,176,31,.95),0 0 .45em rgba(255,176,31,.55);}
.cc-tc-colon{text-align:center;font-family:"Courier New",monospace;font-weight:700;font-size:1em;}
.cc-tc-ampm{display:grid;gap:.12em;justify-items:center;color:#d8d5cc;font-size:.3em;font-weight:700;letter-spacing:.08em;}
.cc-tc-ampm span{display:flex;align-items:center;gap:.35em;}
.cc-tc-dot{width:.85em;height:.85em;border-radius:50%;background:#2a2a28;box-shadow:inset 0 1px 2px #000;}
.cc-tc-label{margin:.32em auto .55em;width:fit-content;background:#0b0b0c;color:#f2f0e9;font-weight:700;font-size:.36em;letter-spacing:.3em;padding:.28em .9em .28em 1.2em;border-radius:.15em;box-shadow:inset 0 1px 3px #000,0 1px 0 rgba(255,255,255,.12);text-align:center;}
.cc-tc-label:last-child{margin-bottom:0;}
`;

function rowHtml(id, colourClass) {
  return `<div class="cc-tc-row" id="${id}">
    <div class="cc-tc-cell ${colourClass}" data-f="month">---</div>
    <div class="cc-tc-cell ${colourClass}" data-f="day">--</div>
    <div class="cc-tc-cell ${colourClass}" data-f="year">----</div>
    <div class="cc-tc-ampm">
      <span><i class="cc-tc-dot" data-f="amdot"></i>AM</span>
      <span><i class="cc-tc-dot" data-f="pmdot"></i>PM</span>
    </div>
    <div class="cc-tc-cell ${colourClass}" data-f="hour">--</div>
    <div class="cc-tc-colon ${colourClass}">:</div>
    <div class="cc-tc-cell ${colourClass}" data-f="minute">--</div>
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
    wrap.innerHTML = `
      <div class="cc-tc-panel">
        <i class="cc-tc-screw" style="top:.28em;left:.28em"></i>
        <i class="cc-tc-screw" style="top:.28em;right:.28em"></i>
        <i class="cc-tc-screw" style="bottom:.28em;left:.28em"></i>
        <i class="cc-tc-screw" style="bottom:.28em;right:.28em"></i>
        <div class="cc-tc-head"><span>MONTH</span><span>DAY</span><span>YEAR</span><span></span><span>HOUR</span><span></span><span>MIN</span></div>
        ${rowHtml("cc-tc-dest", "cc-tc-red")}
        <div class="cc-tc-label">DESTINATION TIME</div>
        ${rowHtml("cc-tc-present", "cc-tc-green")}
        <div class="cc-tc-label">PRESENT TIME</div>
        ${rowHtml("cc-tc-departed", "cc-tc-amber")}
        <div class="cc-tc-label">LAST TIME DEPARTED</div>
      </div>`;
    el.appendChild(wrap);
    const panel = wrap.querySelector(".cc-tc-panel");

    const rows = {
      dest: wrap.querySelector("#cc-tc-dest"),
      present: wrap.querySelector("#cc-tc-present"),
      departed: wrap.querySelector("#cc-tc-departed"),
    };
    const dotColours = { dest: "#ff3b1f", present: "#39ff4d", departed: "#ffb01f" };

    function setRow(rowEl, date, colour) {
      const f = fieldsFor(date);
      for (const key of ["month", "day", "year", "hour", "minute"]) {
        rowEl.querySelector(`[data-f="${key}"]`).textContent = f[key];
      }
      for (const [key, on] of [["amdot", f.am], ["pmdot", !f.am]]) {
        const dot = rowEl.querySelector(`[data-f="${key}"]`);
        dot.style.background = on ? colour : "#2a2a28";
        dot.style.boxShadow = on ? `0 0 .5em ${colour}` : "inset 0 1px 2px #000";
      }
    }

    function fit() {
      const rect = el.getBoundingClientRect();
      const w = Math.min(rect.width, window.innerWidth);
      const h = Math.min(rect.height, window.innerHeight);
      // Panel is ~13.4em wide, ~7.6em tall at font-size 1em.
      panel.style.fontSize = `${Math.max(10, Math.min(w / 14.2, h / 8.4))}px`;
    }

    function tick() {
      const now = ctx.now();
      setRow(rows.dest, presetDate(ctx.faceSettings?.destination || "1985", now), dotColours.dest);
      setRow(rows.present, now, dotColours.present);
      setRow(rows.departed, presetDate(ctx.faceSettings?.departed || "yesterday", now), dotColours.departed);
    }

    const observer = new ResizeObserver(fit);
    observer.observe(el);
    window.visualViewport?.addEventListener("resize", fit);
    fit();
    tick();
    const timer = setInterval(tick, 250);

    return {
      destroy() {
        clearInterval(timer);
        observer.disconnect();
        window.visualViewport?.removeEventListener("resize", fit);
        wrap.remove();
        style.remove();
      },
    };
  },
};
