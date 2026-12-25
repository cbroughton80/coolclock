// CoolClock shell: owns settings, face switching, night dimming,
// pixel-shift drift, wake lock, and the settings overlay. Faces only
// know how to draw themselves into an element.

import { loadSettings, saveSettings } from "./core/settings.js";
import { now } from "./core/time.js";
import { faces, faceById } from "./faces/index.js";
import { VERSION } from "./core/version.js";

const stage = document.getElementById("stage");
const faceRoot = document.getElementById("face-root");
const dimmer = document.getElementById("dimmer");
const hint = document.getElementById("hint");
const settingsEl = document.getElementById("settings");
document.getElementById("version").textContent = `v${VERSION}`;

const settings = loadSettings();
let currentFace = null;
let currentHandle = null;

function applyAspect(face) {
  // Playfield shape is a per-face option (Pong declares it); faces
  // without it always fill the screen.
  if (face && faceSettingsFor(face).playfield === "4:3") {
    faceRoot.style.width = "min(100vw, 133.333dvh)";
    faceRoot.style.height = "min(100dvh, 75vw)";
  } else {
    faceRoot.style.width = "100%";
    faceRoot.style.height = "100%";
  }
}

function faceSettingsFor(face) {
  // The face's declared option defaults, overlaid with the user's
  // saved choices for that face.
  const defaults = {};
  for (const option of face.options || []) defaults[option.key] = option.default;
  return { ...defaults, ...(settings.faceOptions?.[face.id] || {}) };
}

function mountFace(face) {
  applyAspect(face);
  if (currentHandle) currentHandle.destroy();
  faceRoot.innerHTML = "";
  const el = document.createElement("div");
  el.className = "face";
  faceRoot.appendChild(el);
  currentFace = face;
  settings.face = face.id;
  currentHandle = face.mount(el, {
    settings,
    faceSettings: faceSettingsFor(face),
    now,
  });
  refreshSettingsUi();
}

function cycleFace() {
  const index = faces.indexOf(currentFace);
  mountFace(faces[(index + 1) % faces.length]);
  saveSettings(settings);
  showHintBriefly();
}

// --- settings UI -----------------------------------------------------
const faceButtons = document.getElementById("face-buttons");
for (const face of faces) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = face.name;
  button.dataset.faceId = face.id;
  button.addEventListener("click", () => {
    mountFace(face);
    saveSettings(settings);
  });
  faceButtons.appendChild(button);
}

function bindToggle(id, key) {
  const input = document.getElementById(id);
  input.checked = Boolean(settings[key]);
  input.addEventListener("change", () => {
    settings[key] = input.checked;
    saveSettings(settings);
    mountFace(currentFace); // simplest correct way to apply everywhere
  });
}
bindToggle("set-hour24", "hour24");
bindToggle("set-sound", "sound");
bindToggle("set-night-dim", "nightDim");


function refreshSettingsUi() {
  for (const button of faceButtons.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.faceId === settings.face),
    );
  }
  renderFaceOptions();
  document.getElementById("set-hour24").checked = settings.hour24;
  document.getElementById("set-sound").checked = settings.sound;
  document.getElementById("set-night-dim").checked = settings.nightDim;
}

function renderFaceOptions() {
  // Only the current face's options are shown: Pong gets its style,
  // Omarchy gets its effects/accent, a face with none shows nothing.
  const container = document.getElementById("face-options");
  container.innerHTML = "";
  if (!currentFace?.options?.length) return;
  const values = faceSettingsFor(currentFace);
  for (const option of currentFace.options) {
    const row = document.createElement("div");
    row.className = "row";
    const label = document.createElement("span");
    label.textContent = `${currentFace.name} ${option.label.toLowerCase()}`;
    row.appendChild(label);
    const group = document.createElement("div");
    group.className = "button-group";
    for (const choice of option.choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.setAttribute(
        "aria-pressed",
        String(values[option.key] === choice.value),
      );
      button.addEventListener("click", () => {
        settings.faceOptions = settings.faceOptions || {};
        settings.faceOptions[currentFace.id] = {
          ...settings.faceOptions[currentFace.id],
          [option.key]: choice.value,
        };
        saveSettings(settings);
        mountFace(currentFace);
      });
      group.appendChild(button);
    }
    row.appendChild(group);
    container.appendChild(row);
  }
}

document.getElementById("close-settings").addEventListener("click", () => {
  settingsEl.hidden = true;
});
document.getElementById("fullscreen-button").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.();
});

// --- tap / long-press / keyboard ------------------------------------
let hintTimer = 0;
function showHintBriefly() {
  hint.textContent = `${currentFace.name} — tap to change face · long-press for settings`;
  hint.classList.add("visible");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => hint.classList.remove("visible"), 2500);
}

let pressTimer = 0;
let pressStart = null;
stage.addEventListener("pointerdown", (event) => {
  if (!settingsEl.hidden) return;
  pressStart = { x: event.clientX, y: event.clientY, t: performance.now() };
  pressTimer = setTimeout(() => {
    settingsEl.hidden = false;
    pressStart = null;
  }, 550);
});
stage.addEventListener("pointerup", (event) => {
  clearTimeout(pressTimer);
  if (!settingsEl.hidden || !pressStart) return;
  const quick = performance.now() - pressStart.t < 400;
  const corner =
    event.clientX > window.innerWidth * 0.88 &&
    event.clientY < window.innerHeight * 0.15;
  pressStart = null;
  if (!quick) return;
  if (corner) settingsEl.hidden = false;
  else cycleFace();
});
stage.addEventListener("pointercancel", () => {
  clearTimeout(pressTimer);
  pressStart = null;
});

window.addEventListener("keydown", (event) => {
  if (event.key === " " || event.key === "ArrowRight") cycleFace();
  else if (event.key.toLowerCase() === "s") settingsEl.hidden = !settingsEl.hidden;
  else if (event.key.toLowerCase() === "f") {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.requestFullscreen?.();
  } else if (event.key === "Escape") settingsEl.hidden = true;
});

// --- night dimming + pixel shift -------------------------------------
function applyAmbience() {
  const d = now();
  const hour = d.getHours();
  const night = hour >= 22 || hour < 7;
  dimmer.style.opacity = settings.nightDim && night ? "0.55" : "0";
  // Slowly drift the whole clock a few pixels to avoid image persistence
  // on a screen that shows the same layout for years.
  const step = d.getMinutes() % 5;
  const dx = [-3, -1, 0, 2, 3][step];
  const dy = [2, -2, 0, -3, 1][step];
  faceRoot.style.transform = `translate(${dx}px, ${dy}px)`;
}
applyAmbience();
setInterval(applyAmbience, 30_000);

// --- wake lock --------------------------------------------------------
let wakeLock = null;
async function requestWakeLock() {
  try {
    wakeLock = await navigator.wakeLock?.request("screen");
  } catch {
    wakeLock = null; // kiosk/browser settings are the real guarantee
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    requestWakeLock();
    mountFace(currentFace); // resync score after sleep/throttling
  }
});
window.addEventListener("pointerdown", requestWakeLock, { once: true });

// --- visible viewport -------------------------------------------------
// CSS dvh handles most browsers, but sizing the stage from the visual
// viewport API is exact everywhere it exists: the clock always fits the
// area actually on screen, whether or not an address bar / browser
// chrome is showing, in split-screen, after rotation, and in kiosk
// browsers. Faces resize themselves via ResizeObserver when this
// changes the stage size.
function applyViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  // +20px preserves the CSS overscan (stage extends 10px past the
  // visible area top and bottom; see #stage in app.css), so the
  // translateY(offsetTop) shift can never expose a light row above
  // the stage when browser chrome moves the visual viewport.
  stage.style.height = `${vv.height + 20}px`;
  stage.style.transform = vv.offsetTop
    ? `translateY(${vv.offsetTop}px)`
    : "";
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", applyViewport);
  window.visualViewport.addEventListener("scroll", applyViewport);
}
window.addEventListener("orientationchange", applyViewport);

// --- boot -------------------------------------------------------------
applyViewport();
mountFace(faceById(settings.face));
showHintBriefly();
requestWakeLock();

if ("serviceWorker" in navigator) {
  // Actively check for a newer build on every load and reload once
  // when one takes over, so a kiosk tablet picks up updates instead
  // of serving a stale cached version indefinitely.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
  let registration = null;
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js")
      .then((reg) => {
        registration = reg;
        reg.update();
        // A kiosk clock may stay open for weeks: re-check regularly
        // so new builds arrive without anyone reopening the page.
        setInterval(() => reg.update().catch(() => {}), 15 * 60 * 1000);
      })
      .catch(() => {
        // Offline cache is a bonus; the clock works without it.
      });
  });
  document.getElementById("update-button")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.textContent = "Checking…";
    button.disabled = true;
    try {
      const reg = registration || (await navigator.serviceWorker.getRegistration());
      await reg?.update();
      // Give a found update a moment to install and take over
      // (controllerchange reloads us); otherwise reload anyway so
      // the newest cached build is what is on screen.
      setTimeout(() => window.location.reload(), 1500);
    } catch {
      window.location.reload();
    }
  });
}
