# CoolClock

A fullscreen clock for an old tablet. Just a clock — no dashboard, no
accounts, no server. Open the page, put it fullscreen, and it ticks
forever, including offline.

First face is a **Pong clock**: left score is the hour, right score is
the minute, and the paddles deliberately miss to advance the time.
The visuals follow the 1972 Atari arcade original (seven-segment score
digits a shade dimmer than the paddles, dashed net, square ball,
eight-segment return angles, square-wave blips at the original
pitches). A Home Pong style with border lines is in settings. More
faces (flip, word, seven-segment, ASCII effects) are planned; the
architecture is built for them — see [docs/FACES.md](docs/FACES.md).

![CoolClock Pong face preview](docs/preview.png)

## Using it

- **Tap** to change face.
- **Long-press** (or tap the top-right corner) for settings: face,
  12/24-hour, sound, night dimming, fill-screen vs authentic 4:3
  playfield, arcade vs Home Pong style.
- Settings persist on the device. Night dimming (10pm–7am) and a slow
  pixel-shift drift are on by default to be kind to an always-on
  screen.

## Running locally

No build step, no dependencies. Any static server works:

```sh
npm run serve   # python3 -m http.server 8000
npm test        # unit tests for the Pong clock logic
```

## Deploying (GitHub Pages)

Push this repo to GitHub, then in the repo: **Settings → Pages →
Deploy from a branch → `main` / (root)**. The clock is served at
`https://<username>.github.io/<repo>/`. All paths are relative, so it
works under a repo subpath, and a custom domain can be pointed at it
later.

It is a proper PWA (manifest with fullscreen display + service worker),
so on a tablet browser that supports it, "Install app" / "Add to Home
screen" gives a chrome-less fullscreen clock that keeps working
offline. On a Fire tablet, sideloaded Chrome (for PWA install) or
Fully Kiosk Browser (fullscreen + stay-awake) work better than Silk.

**After changing any file, bump `CACHE_VERSION` in `sw.js`** or
installed copies will keep serving the cached old version.

## Project layout

```
index.html            shell page
css/app.css           shell + settings styling
js/app.js             shell: settings, face switching, dimming, wake lock
js/core/settings.js   defaults, localStorage, URL overrides
js/core/time.js       time source (supports ?time= / ?speed= for testing)
js/faces/index.js     face registry — add new faces here
js/faces/pong.js      Pong clock face
js/faces/pong-logic.js  pure score/miss logic (unit tested)
js/faces/omarchy.js   Omarchy-inspired ASCII face (hand-rolled effects)
js/faces/omarchy-tte.js  Omarchy face using vendored tte.js (all 37 effects)
js/vendor/tte-js/     vendored tte.js, MIT (see its LICENSE/notices)
js/faces/flip.js      1970s flip clock face
js/faces/segment.js   1980s LED seven-segment face
js/faces/timecircuits.js  DeLorean time-circuits homage face
sw.js                 offline cache (versioned)
manifest.webmanifest  PWA manifest
tests/                node --test
docs/FACES.md         how to add a face
```

## Notes

- The name is a working title; other clock projects already use it.
  Fine for a private clock, worth renaming before any public release.
  Likewise "Pong" is an Atari trademark — this is a private homage,
  not a product.
- Licence: none yet (all rights reserved). The code is structured so
  it could be open-sourced later if that ever makes sense.
