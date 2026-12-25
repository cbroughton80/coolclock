// 1970s flip clock face, in the spirit of the Copal / Solari
// bedside flip clocks: separate hour and minute card windows in a
// rounded case, white numerals on black cards, a hairline split
// across the middle, and a card that physically flips down when a
// digit changes. Self-contained module; declares its own options
// (card colour, case finish, seconds window) so the shell only
// shows them while this face is selected.

const CARD_THEMES = {
  black: { card: "#151515", cardEdge: "#2c2c2c", digit: "#f5f1e6", split: "#000" },
  cream: { card: "#efe6d0", cardEdge: "#d8cbb0", digit: "#26221a", split: "#c9b995" },
  orange: { card: "#e8641b", cardEdge: "#c44e12", digit: "#fff7ea", split: "#a63f0d" },
};

const CASE_THEMES = {
  black: "linear-gradient(160deg,#2b2b2e,#101012 60%,#1b1b1e)",
  walnut:
    "linear-gradient(160deg,#5a3a22,#3c2513 45%,#4e3018 70%,#2e1c0d)",
  cream: "linear-gradient(160deg,#e8dfc9,#cfc2a4 60%,#ded2b6)",
};

const STYLE = `
.cc-flip-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#000}
.cc-flip-case{border-radius:6% / 10%;padding:4.5% 5%;box-shadow:inset 0 2px 3px rgba(255,255,255,.18),inset 0 -6px 14px rgba(0,0,0,.55),0 18px 50px rgba(0,0,0,.8);display:flex;align-items:center;gap:.18em}
.cc-flip-window{display:flex;gap:.06em;background:rgba(0,0,0,.45);border-radius:.08em;padding:.07em;box-shadow:inset 0 3px 10px rgba(0,0,0,.85),inset 0 -1px 2px rgba(255,255,255,.12)}
.cc-flip-unit{position:relative;width:.72em;height:1em;perspective:3.2em;font-family:"Helvetica Neue",Arial,sans-serif;font-weight:700}
.cc-flip-half{position:absolute;left:0;width:100%;height:50%;overflow:hidden}
.cc-flip-half span{position:absolute;left:0;width:100%;height:1em;line-height:1em;text-align:center;font-size:1em}
.cc-flip-top{top:0;border-radius:.07em .07em 0 0}
.cc-flip-top span{top:0}
.cc-flip-bottom{bottom:0;border-radius:0 0 .07em .07em}
.cc-flip-bottom span{top:-.5em}
.cc-flip-flap{z-index:2;backface-visibility:hidden}
.cc-flip-flap-top{top:0;transform-origin:bottom;animation:cc-flip-down .32s ease-in forwards}
.cc-flip-flap-bottom{bottom:0;transform-origin:top;transform:rotateX(90deg);animation:cc-flip-land .34s .3s ease-out forwards}
@keyframes cc-flip-down{to{transform:rotateX(-90deg)}}
@keyframes cc-flip-land{0%{transform:rotateX(90deg)}70%{transform:rotateX(-8deg)}100%{transform:rotateX(0)}}
.cc-flip-split{position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;z-index:3;opacity:.85}
.cc-flip-colon{color:#d8d2c2;font-weight:700;align-self:center;line-height:1;opacity:.85}
.cc-flip-ampm{color:#d8d2c2;font-family:"Helvetica Neue",Arial,sans-serif;font-weight:700;letter-spacing:.08em;align-self:flex-end}
.cc-flip-seconds{opacity:.92}
`;

function unitHtml(theme) {
  const bg = `background:linear-gradient(180deg,${theme.cardEdge},${theme.card} 18%,${theme.card});color:${theme.digit}`;
  const bgBottom = `background:linear-gradient(180deg,${theme.card},${theme.card} 82%,${theme.cardEdge});color:${theme.digit}`;
  return { bg, bgBottom };
}

export const flipFace = {
  id: "flip",
  name: "Flip Clock",
  options: [
    {
      key: "cards",
      label: "Cards",
      default: "black",
      choices: [
        { value: "black", label: "Black" },
        { value: "cream", label: "Cream" },
        { value: "orange", label: "Orange" },
      ],
    },
    {
      key: "case",
      label: "Case",
      default: "walnut",
      choices: [
        { value: "walnut", label: "Walnut" },
        { value: "black", label: "Black" },
        { value: "cream", label: "Cream" },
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
    const theme = CARD_THEMES[ctx.faceSettings?.cards] || CARD_THEMES.black;
    const caseBg = CASE_THEMES[ctx.faceSettings?.case] || CASE_THEMES.walnut;
    const showSeconds = ctx.faceSettings?.seconds === "on";
    const { bg, bgBottom } = unitHtml(theme);

    const style = document.createElement("style");
    style.textContent = STYLE;
    const wrap = document.createElement("div");
    wrap.className = "cc-flip-wrap";
    wrap.innerHTML = `
      <div class="cc-flip-case" style="background:${caseBg}">
        <div class="cc-flip-window" data-part="hour"></div>
        <div class="cc-flip-colon">:</div>
        <div class="cc-flip-window" data-part="minute"></div>
        ${showSeconds ? '<div class="cc-flip-window cc-flip-seconds" data-part="second"></div>' : ""}
        <div class="cc-flip-ampm" data-part="ampm"></div>
      </div>`;
    el.append(style, wrap);

    const caseEl = wrap.querySelector(".cc-flip-case");
    const ampmEl = wrap.querySelector('[data-part="ampm"]');
    const windows = {
      hour: wrap.querySelector('[data-part="hour"]'),
      minute: wrap.querySelector('[data-part="minute"]'),
      second: wrap.querySelector('[data-part="second"]'),
    };
    // Two digit units per window.
    const units = {};
    for (const [part, win] of Object.entries(windows)) {
      if (!win) continue;
      units[part] = [0, 1].map(() => {
        const unit = document.createElement("div");
        unit.className = "cc-flip-unit";
        unit.dataset.value = "";
        win.appendChild(unit);
        return unit;
      });
    }

    let audio = null;
    function clack() {
      if (!ctx.settings.sound) return;
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        const t = audio.currentTime;
        const buffer = audio.createBuffer(1, audio.sampleRate * 0.05, audio.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        }
        const source = audio.createBufferSource();
        source.buffer = buffer;
        const filter = audio.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1800;
        const gain = audio.createGain();
        gain.gain.setValueAtTime(0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
        source.connect(filter).connect(gain).connect(audio.destination);
        source.start();
      } catch {
        // Sound is a bonus; never break the clock for it.
      }
    }

    function renderUnit(unit, value, animate) {
      const old = unit.dataset.value;
      if (old === value) return;
      unit.dataset.value = value;
      const shown = value === " " ? "&nbsp;" : value;
      const oldShown = old === " " || old === "" ? "&nbsp;" : old;
      if (!animate || old === "") {
        unit.innerHTML = `
          <div class="cc-flip-half cc-flip-top" style="${bg}"><span>${shown}</span></div>
          <div class="cc-flip-half cc-flip-bottom" style="${bgBottom}"><span>${shown}</span></div>
          <div class="cc-flip-split" style="background:${theme.split}"></div>`;
        return;
      }
      unit.innerHTML = `
        <div class="cc-flip-half cc-flip-top" style="${bg}"><span>${shown}</span></div>
        <div class="cc-flip-half cc-flip-bottom" style="${bgBottom}"><span>${oldShown}</span></div>
        <div class="cc-flip-half cc-flip-top cc-flip-flap cc-flip-flap-top" style="${bg}"><span>${oldShown}</span></div>
        <div class="cc-flip-half cc-flip-bottom cc-flip-flap cc-flip-flap-bottom" style="${bgBottom}"><span>${shown}</span></div>
        <div class="cc-flip-split" style="background:${theme.split}"></div>`;
      setTimeout(() => {
        if (unit.dataset.value === value) {
          unit.dataset.value = "";
          renderUnit(unit, value, false);
        }
      }, 700);
    }

    function fit() {
      const rect = el.getBoundingClientRect();
      // Case content is ~4.6 digit-heights wide (5.6 with seconds).
      const widthUnits = showSeconds ? 5.9 : 4.7;
      const size = Math.min(rect.width / widthUnits, rect.height / 1.55);
      caseEl.style.fontSize = `${Math.max(24, size)}px`;
      ampmEl.style.fontSize = `${Math.max(12, size * 0.16)}px`;
      if (windows.second) windows.second.style.fontSize = "0.55em";
    }

    let first = true;
    function tick() {
      const nowDate = ctx.now();
      let hour = nowDate.getHours();
      const ampm = hour >= 12 ? "PM" : "AM";
      if (!ctx.settings.hour24) hour = hour % 12 || 12;
      const hourText = ctx.settings.hour24
        ? String(hour).padStart(2, "0")
        : String(hour).padStart(2, " ");
      const minuteText = String(nowDate.getMinutes()).padStart(2, "0");
      const secondText = String(nowDate.getSeconds()).padStart(2, "0");
      const animate = !first;
      let changed = false;
      const apply = (part, text) => {
        [...text].forEach((ch, i) => {
          if (units[part][i].dataset.value !== ch) changed = true;
          renderUnit(units[part][i], ch, animate);
        });
      };
      apply("hour", hourText);
      apply("minute", minuteText);
      if (showSeconds) apply("second", secondText);
      ampmEl.textContent = ctx.settings.hour24 ? "" : ampm;
      if (changed && animate) clack();
      first = false;
    }

    const observer = new ResizeObserver(fit);
    observer.observe(el);
    fit();
    tick();
    const timer = setInterval(tick, 200);

    return {
      destroy() {
        clearInterval(timer);
        observer.disconnect();
        style.remove();
        wrap.remove();
      },
    };
  },
};
