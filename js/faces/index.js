// Face registry. To add a face: write a module exporting
// { id, name, mount(el, ctx) -> { destroy() } }, import it here, and
// add it to the list. Nothing else needs to change — the shell builds
// the settings buttons and tap-to-cycle order from this list.
// See docs/FACES.md.

import { pongFace } from "./pong.js";
import { flipFace } from "./flip.js";
import { segmentFace } from "./segment.js";
import { timeCircuitsFace } from "./timecircuits.js";
import { omarchyFace } from "./omarchy.js";
import { omarchyTteFace } from "./omarchy-tte.js";

export const faces = [pongFace, omarchyFace, omarchyTteFace, flipFace, segmentFace, timeCircuitsFace];

export function faceById(id) {
  return faces.find((face) => face.id === id) || faces[0];
}
