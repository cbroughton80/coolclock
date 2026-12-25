// Settings: defaults + localStorage persistence + URL-parameter overrides.
// URL parameters win over stored settings and are not persisted, which makes
// them handy for testing and for kiosk start URLs, e.g.
//   ?face=pong&hour24=1&aspect=4:3
// Face-specific options live under faceOptions, keyed by face id,
// e.g. { pong: { style: "home" }, omarchy: { accent: "amber" } }.
// Each face declares its own options (see docs/FACES.md); the shell
// renders settings rows only for the currently selected face.

export const DEFAULT_SETTINGS = {
  face: "pong",
  hour24: false,
  sound: false,
  nightDim: true,
  faceOptions: {},
};

const STORAGE_KEY = "coolclock-settings-v1";

function fromUrl(params) {
  const out = {};
  if (params.has("face")) out.face = params.get("face");
  if (params.has("hour24")) out.hour24 = params.get("hour24") === "1";
  if (params.has("sound")) out.sound = params.get("sound") === "1";
  if (params.has("nightDim")) out.nightDim = params.get("nightDim") === "1";
  // Legacy ?pongStyle=home, plus generic ?opt.<face>.<key>=<value>.
  const faceOptions = {};
  if (params.has("pongStyle")) {
    faceOptions.pong = { style: params.get("pongStyle") };
  }
  // Legacy ?aspect=4:3: playfield shape is a Pong face option now.
  if (params.has("aspect")) {
    faceOptions.pong = { ...faceOptions.pong, playfield: params.get("aspect") };
  }
  for (const [key, value] of params) {
    const match = key.match(/^opt\.([\w-]+)\.([\w-]+)$/);
    if (match) {
      faceOptions[match[1]] = { ...faceOptions[match[1]], [match[2]]: value };
    }
  }
  if (Object.keys(faceOptions).length) out.faceOptions = faceOptions;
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
  const url = fromUrl(params);
  // Migrate the pre-faceOptions pongStyle setting.
  const storedFaceOptions = { ...(stored.faceOptions || {}) };
  if (stored.pongStyle && !storedFaceOptions.pong) {
    storedFaceOptions.pong = { style: stored.pongStyle };
  }
  // Migrate the old global aspect setting to Pong's playfield option.
  if (stored.aspect && !storedFaceOptions.pong?.playfield) {
    storedFaceOptions.pong = { ...storedFaceOptions.pong, playfield: stored.aspect };
  }
  const faceOptions = { ...storedFaceOptions };
  for (const [faceId, opts] of Object.entries(url.faceOptions || {})) {
    faceOptions[faceId] = { ...faceOptions[faceId], ...opts };
  }
  const merged = { ...DEFAULT_SETTINGS, ...stored, ...url, faceOptions };
  delete merged.pongStyle;
  delete merged.aspect;
  return merged;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / storage full: settings just won't persist.
  }
}
