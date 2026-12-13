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

function applyAspect() {
  if (settings.aspect === "4:3") {
    faceRoot.style.width = "min(100vw, 133.333dvh)";
    faceRoot.style.height = "min(100dvh, 75vw)";
  } else {
    faceRoot.style.width = "100%";
    faceRoot.style.height = "100%";
  }
}

function mountFace(face) {
  if (currentHandle) currentHandle.destroy();
  faceRoot.innerHTML = "";
  const el = document.createElement("div");
  el.className = "face";
  faceRoot.appendChild(el);
  currentFace = face;
  settings.face = face.id;
  currentHandle = face.mount(el, { settings, now });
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

function bindButtonGroup(id, key, dataAttr, onChange) {
  const group = document.getElementById(id);
  group.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    settings[key] = button.dataset[dataAttr];
    saveSettings(settings);
    if (onChange) onChange();
    mountFace(currentFace);
  });
}
bindButtonGroup("aspect-buttons", "aspect", "aspect", applyAspect);
bindButtonGroup("pong-style-buttons", "pongStyle", "pongStyle");

function refreshSettingsUi() {
  for (const button of faceButtons.querySelectorAll("button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.faceId === settings.face),
    );
  }
  for (const button of document.querySelectorAll("#aspect-buttons button")) {
    button.setAttribute("aria-pressed", String(button.dataset.aspect === settings.aspect));
  }
  for (const button of document.querySelectorAll("#pong-style-buttons button")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.pongStyle === settings.pongStyle),
    );
  }
  document.getElementById("set-hour24").checked = settings.hour24;
  document.getElementById("set-sound").checked = settings.sound;
  document.getElementById("set-night-dim").checked = settings.nightDim;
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
  stage.style.height = `${vv.height}px`;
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
applyAspect();
mountFace(faceById(settings.face));
showHintBriefly();
requestWakeLock();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      // Offline cache is a bonus; the clock works without it.
    });
  });
}
