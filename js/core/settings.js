// Settings: defaults + localStorage persistence + URL-parameter overrides.
// URL parameters win over stored settings and are not persisted, which makes
// them handy for testing and for kiosk start URLs, e.g.
//   ?face=pong&hour24=1&aspect=4:3&pongStyle=home

export const DEFAULT_SETTINGS = {
  face: "pong",
  hour24: false,
  sound: false,
  nightDim: true,
  aspect: "fill", // "fill" | "4:3"
  pongStyle: "arcade", // "arcade" | "home"
};

const STORAGE_KEY = "coolclock-settings-v1";

function fromUrl(params) {
  const out = {};
  if (params.has("face")) out.face = params.get("face");
  if (params.has("hour24")) out.hour24 = params.get("hour24") === "1";
  if (params.has("sound")) out.sound = params.get("sound") === "1";
  if (params.has("nightDim")) out.nightDim = params.get("nightDim") === "1";
  if (params.has("aspect")) out.aspect = params.get("aspect");
  if (params.has("pongStyle")) out.pongStyle = params.get("pongStyle");
  return out;
}

export function loadSettings() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    stored = {};
  }
  const params = new URLSearchParams(location.search);
  return { ...DEFAULT_SETTINGS, ...stored, ...fromUrl(params) };
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / storage full: settings just won't persist.
  }
}
