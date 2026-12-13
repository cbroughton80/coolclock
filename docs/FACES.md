# Adding a clock face

A face is one ES module in `js/faces/` exporting an object:

```js
export const myFace = {
  id: "my-face",        // used in settings and ?face=my-face
  name: "My Face",      // shown in settings
  // Optional face-specific settings. The shell renders a settings
  // row per option, but only while this face is selected, persists
  // choices under faceOptions[faceId], and passes the resolved
  // values to mount() as ctx.faceSettings.
  options: [
    {
      key: "style",
      label: "Style",
      default: "plain",
      choices: [
        { value: "plain", label: "Plain" },
        { value: "fancy", label: "Fancy" },
      ],
    },
  ],
  mount(el, ctx) {
    // Draw into `el`. It is sized to the playfield (full screen, or
    // 4:3 if the user picked that). Use a ResizeObserver if you need
    // pixel dimensions.
    //
    // ctx.settings — global settings (hour24, sound, nightDim, ...)
    // ctx.faceSettings — this face's option values (defaults applied)
    // ctx.now()    — the time to display. Always derive the shown time
    //                from this; never accumulate it yourself, so the
    //                clock self-corrects after sleep or throttling.
    return {
      destroy() {
        // Cancel animation frames, intervals, observers, listeners.
      },
    };
  },
};
```

Then register it in `js/faces/index.js`:

```js
import { myFace } from "./my-face.js";
export const faces = [pongFace, digitalFace, myFace];
```

That's it. The shell picks it up for tap-to-cycle, the settings
buttons, and `?face=` URLs. If the face adds files, add them to
`APP_SHELL` in `sw.js` and bump `CACHE_VERSION` there.

## Testing a face

No build step. Serve the folder and open it:

```sh
npm run serve   # http://localhost:8000
```

Handy URL parameters (they override settings without saving them):

- `?face=pong` — start on a specific face
- `?time=11:59:50` — start at a fake local time
- `?speed=60` — run time 60× fast (watch minute/hour rollovers)
- `?hour24=1`, `?sound=1`, `?nightDim=0`
- `?aspect=4:3`
- `?opt.pong.style=home`, `?opt.omarchy.accent=amber` — face options

Example: `http://localhost:8000/?time=11:59:40&speed=10` shows the
hour rollover in a few seconds.
