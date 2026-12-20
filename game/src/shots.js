// Aurora Reef Run — screenshot staging behind ?shot=chase|cockpit|ring|runway.
// Each scene puts the real flight state somewhere photogenic and lets the real
// renderer draw it, frozen mid-flight, so a screenshot is the game itself.

import { PHASE, say } from './flight.js';
import { VIEW } from './render.js';

export const SHOT_NAMES = ['chase', 'cockpit', 'ring', 'runway'];

/** Pose `state` for the named shot; returns the view to render. */
export function stageShot(name, state) {
  state.phase = PHASE.FLYING;
  state.elapsed = 42;
  state.timeLeft = 258;
  if (name === 'cockpit') {
    // Banked over the harbour, city and bay ahead, gauges alive.
    Object.assign(state, {
      x: -120, y: 265, z: 1560, heading: -0.32, pitch: 0.05, roll: -0.34,
      speed: 74, throttle: 0.72, ring: 2, score: 2000,
    });
    say(state, 'Ring 2 of 8 — +1000', 99);
    return VIEW.COCKPIT;
  }
  if (name === 'ring') {
    // Lined up on the gold gate over the river bend, fields below.
    Object.assign(state, {
      x: -430, y: 222, z: 190, heading: 0.4, pitch: 0.03, roll: 0.22,
      speed: 79, throttle: 0.78, ring: 1, score: 1000,
    });
    say(state, 'Thread the glowing rings — ring 2 is ahead!', 99);
    return VIEW.CHASE;
  }
  if (name === 'runway') {
    // On final for runway 09 at dusk, city lights on the right.
    Object.assign(state, {
      x: -360, y: 175, z: 1980, heading: -0.24, pitch: -0.1, roll: -0.14,
      speed: 48, throttle: 0.32, ring: 8, score: 8000,
    });
    say(state, 'All rings! Bring her home — land on the runway.', 99);
    return VIEW.CHASE;
  }
  // chase (the cover): climbing out over the bay toward the harbour city,
  // mountains and the first ring ahead, sun low on the left.
  Object.assign(state, {
    x: -180, y: 218, z: 760, heading: -0.47, pitch: 0.06, roll: -0.3,
    speed: 82, throttle: 0.84, ring: 0, score: 0,
  });
  say(state, 'Thread the glowing rings — ring 1 is ahead!', 99);
  return VIEW.CHASE;
}
