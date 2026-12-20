// Aurora Reef Run — entry point. Wires the flight model, renderer, HUD, input
// and sound into one loop. A complete little flight game: title screen, an
// eight-ring sunset course over a bay, a harbour city and a mountain wall,
// then a landing on runway 09 — or a crash, or darkness. Keyboard and mouse,
// chase and cockpit views, no network and no assets: everything is drawn.

import { PHASE, newFlight, resetFlight, stepFlight } from './flight.js';
import { VIEW, renderScene } from './render.js';
import { drawHud } from './hud.js';
import { drawEnd, drawPaused, drawTitle } from './screens.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { SHOT_NAMES, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const state = newFlight();
state.best = Number(localStorage.getItem('aurora-reef-run-best') || 0) || 0;
let view = VIEW.CHASE;
let paused = false;
let muted = false;
const audio = createAudio();

// Screenshot staging: ?shot=chase|cockpit|ring|runway freezes a posed frame.
const shotParam = new URLSearchParams(location.search).get('shot');
const shotMode = SHOT_NAMES.includes(shotParam) ? shotParam : null;
if (shotMode) view = stageShot(shotMode, state);

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function announce(text) {
  status.textContent = text;
}

function confirm() {
  audio.unlock();
  if (shotMode) return;
  if (state.phase === PHASE.TITLE || state.phase === PHASE.WON ||
      state.phase === PHASE.CRASHED || state.phase === PHASE.TIMEUP) {
    resetFlight(state);
    paused = false;
    announce('Takeoff. Thread the eight glowing rings, then land on runway 09.');
  }
}

const input = createInput(canvas, {
  onConfirm: confirm,
  onCamera() {
    view = view === VIEW.CHASE ? VIEW.COCKPIT : VIEW.CHASE;
    announce(view === VIEW.COCKPIT ? 'Cockpit view' : 'Chase view');
  },
  onPause() {
    if (state.phase === PHASE.FLYING) paused = !paused;
  },
  onMute() {
    muted = !muted;
    audio.setMuted(muted);
    announce(muted ? 'Sound off' : 'Sound on');
  },
});

let last = performance.now();
let titleOrbit = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const time = now / 1000;

  if (!shotMode && !paused) {
    if (state.phase === PHASE.FLYING) {
      const event = stepFlight(state, input.read(), dt);
      if (event === 'ring') { audio.ring(); announce(state.message); }
      if (event === 'win') {
        audio.win();
        localStorage.setItem('aurora-reef-run-best', String(state.best));
        announce(`Landed! Score ${state.score}.`);
      }
      if (event === 'crash') { audio.crash(); announce(state.crashReason); }
      if (event === 'timeup') announce('Darkness fell before the course was done.');
    } else if (state.phase === PHASE.TITLE) {
      // Slow cinematic orbit over the bay behind the title card.
      titleOrbit += dt * 0.045;
      state.x = 420 + Math.sin(titleOrbit) * 520;
      state.z = 1250 + Math.cos(titleOrbit) * 520;
      state.y = 300 + Math.sin(titleOrbit * 2.3) * 40;
      state.heading = titleOrbit + Math.PI * 0.62;
      state.pitch = 0.01;
      state.roll = -0.16;
      state.speed = 70;
      state.throttle = 0.7;
      state.elapsed += dt;
    } else {
      state.elapsed += dt;
      if (state.phase === PHASE.CRASHED) state.roll += (0.9 - state.roll) * dt * 1.4;
    }
  }
  audio.engine(state.throttle, state.speed, state.phase === PHASE.FLYING && !paused && !shotMode);

  const cam = renderScene(ctx, state, view, shotMode ? 12.5 : time);
  if (state.phase !== PHASE.TITLE) drawHud(ctx, state, cam, view, shotMode ? 12.5 : time);
  if (state.phase === PHASE.TITLE) drawTitle(ctx, state, canvas.width, canvas.height, time);
  else if (state.phase !== PHASE.FLYING) drawEnd(ctx, state, canvas.width, canvas.height, time);
  if (paused) drawPaused(ctx, canvas.width, canvas.height);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
