// Aurora Reef Run — flight model and game state. Arcade but honest: throttle
// drives airspeed, pitch trades speed for height, banking turns the plane, and
// flying too slowly stalls. Thread all eight rings, then land on the runway.

import { BUILDINGS, RINGS, RUNWAY, WORLD, groundHeight, isWater } from './world.js';

export const PHASE = { TITLE: 'title', FLYING: 'flying', WON: 'won', CRASHED: 'crashed', TIMEUP: 'timeup' };
export const TIME_LIMIT = 300; // five minutes of sunset

export function newFlight() {
  return {
    phase: PHASE.TITLE,
    // Start on final approach south of the runway, airborne and trimmed.
    x: RUNWAY.x, y: 190, z: RUNWAY.z + 980,
    heading: 0, pitch: 0.02, roll: 0,
    speed: 62, throttle: 0.62,
    ring: 0, score: 0, timeLeft: TIME_LIMIT, elapsed: 0,
    message: '', messageUntil: 0, stall: false, gearWarn: false,
    crashReason: '', best: 0, shake: 0,
  };
}

export function resetFlight(state) {
  const best = state.best;
  Object.assign(state, newFlight(), { best, phase: PHASE.FLYING });
  say(state, 'Thread the glowing rings — ring 1 is ahead!', 4);
}

export function say(state, text, seconds = 3) {
  state.message = text;
  state.messageUntil = state.elapsed + seconds;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Advance the flight by dt seconds. input: { pitch, roll, throttleDelta, brake }
 * with pitch/roll in -1..1 (positive pitch = nose up, positive roll = bank right).
 * Returns events: 'ring', 'win', 'crash', 'timeup' or ''.
 */
export function stepFlight(state, input, dt) {
  if (state.phase !== PHASE.FLYING) return '';
  state.elapsed += dt;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.phase = PHASE.TIMEUP;
    return 'timeup';
  }

  // Controls ease toward the pilot's hands; the plane has a little weight.
  const targetRoll = clamp(input.roll, -1, 1) * 0.95;
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.2);
  const targetPitch = clamp(input.pitch, -1, 1) * 0.52;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 2.4);
  state.throttle = clamp(state.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  // Airspeed: engine pulls toward a throttle-set cruise, climbing bleeds it off.
  const cruise = 26 + state.throttle * 92;
  state.speed += (cruise - state.speed) * dt * 0.45;
  state.speed -= Math.sin(state.pitch) * 26 * dt;
  if (input.brake) state.speed -= 34 * dt;
  state.speed = clamp(state.speed, 12, 138);

  state.stall = state.speed < 34;
  const authority = clamp(state.speed / 55, 0.35, 1.15);
  state.heading += Math.sin(state.roll) * 0.62 * authority * dt;

  const fx = Math.sin(state.heading), fz = -Math.cos(state.heading);
  const climb = Math.sin(state.pitch) * state.speed - (state.stall ? 13 : 0);
  state.x += fx * Math.cos(state.pitch) * state.speed * dt;
  state.z += fz * Math.cos(state.pitch) * state.speed * dt;
  state.y += climb * dt;
  state.y = Math.min(state.y, 760);
  state.shake = Math.max(0, state.shake - dt * 2);

  // Soft world edge: a gentle headwind turns you back toward the bay.
  const edge = Math.max(Math.abs(state.x), Math.abs(state.z));
  if (edge > WORLD.half - 60) {
    say(state, 'Turn back — the sunset ends at the map edge!', 2);
    state.x = clamp(state.x, -WORLD.half + 40, WORLD.half - 40);
    state.z = clamp(state.z, -WORLD.half + 40, WORLD.half - 40);
  }

  // Ring capture: close to the centre of the next gate, in any attitude.
  if (state.ring < RINGS.length) {
    const gate = RINGS[state.ring];
    const d = Math.hypot(state.x - gate.x, state.y - gate.y, state.z - gate.z);
    if (d < gate.radius * 0.92) {
      state.ring += 1;
      state.score += 1000;
      state.shake = Math.max(state.shake, 0.25);
      if (state.ring >= RINGS.length) say(state, 'All rings! Bring her home — land on the runway.', 5);
      else say(state, `Ring ${state.ring} of ${RINGS.length} — +1000`, 2.6);
      return 'ring';
    }
  }

  // Ground contact: a landing on the strip, or a crash everywhere else.
  const ground = Math.max(groundHeight(state.x, state.z), 0);
  const onRunway =
    Math.abs(state.x - RUNWAY.x) < RUNWAY.width / 2 + 18 &&
    Math.abs(state.z - RUNWAY.z) < RUNWAY.length / 2;
  state.gearWarn = state.ring >= RINGS.length && state.y < 130 && !onRunway;

  if (state.y <= ground + 4) {
    const aligned = Math.abs(Math.sin(state.heading)) < 0.5;
    const gentle = climb > -19 && Math.abs(state.roll) < 0.72;
    if (onRunway && aligned && gentle && state.speed < 98) {
      state.y = ground + 4;
      if (state.ring >= RINGS.length) {
        state.phase = PHASE.WON;
        state.score += Math.round(state.timeLeft) * 10 + 2500;
        state.best = Math.max(state.best, state.score);
        return 'win';
      }
      // Touch-and-go before the course is done: bounce back into the sky.
      state.y = ground + 26;
      state.pitch = Math.max(state.pitch, 0.16);
      state.speed = Math.max(state.speed, 58);
      say(state, 'Touch-and-go! Finish the rings first.', 3);
      return '';
    }
    state.phase = PHASE.CRASHED;
    state.crashReason = isWater(state.x, state.z) && ground <= 0.5
      ? 'You ditched in the bay.'
      : onRunway
        ? 'That landing was too hard, too fast, or crooked.'
        : 'You flew into the terrain.';
    state.best = Math.max(state.best, state.score);
    return 'crash';
  }

  // Buildings are solid.
  if (state.y < 240) {
    for (const b of BUILDINGS) {
      if (Math.abs(state.x - b.x) < b.w / 2 + 3 && Math.abs(state.z - b.z) < b.d / 2 + 3 && state.y < b.h + 10) {
        state.phase = PHASE.CRASHED;
        state.crashReason = 'You clipped a harbour tower.';
        state.best = Math.max(state.best, state.score);
        return 'crash';
      }
    }
  }
  return '';
}

/** Compass heading in degrees, 0 = north, clockwise. */
export function headingDegrees(state) {
  return ((state.heading * 180) / Math.PI % 360 + 360) % 360;
}

/** Where the pilot should look next: the next ring, or the runway threshold. */
export function nextTarget(state) {
  if (state.ring < RINGS.length) {
    const gate = RINGS[state.ring];
    return { x: gate.x, y: gate.y, z: gate.z, label: `RING ${state.ring + 1}` };
  }
  return { x: RUNWAY.x, y: 24, z: RUNWAY.z + RUNWAY.length / 2 - 30, label: 'RUNWAY' };
}
