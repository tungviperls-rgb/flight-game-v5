// Aurora Reef Run — HUD and cockpit. Altitude, speed and heading are always on
// screen (the bounty asks for them), with a compass tape, a minimap, a target
// arrow, and — in cockpit view — a full lit instrument panel with working
// gauges: airspeed, artificial horizon, altimeter, compass and throttle.

import { PHASE, headingDegrees, nextTarget } from './flight.js';
import { RINGS, RUNWAY } from './world.js';
import { VIEW, project } from './render.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = 'rgba(10,18,36,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour = '#ffd696', align = 'center', weight = 'bold') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function drawCompassTape(ctx, state, width) {
  const w = Math.min(460, width * 0.44), x = width / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 44, 10);
  const heading = headingDegrees(state);
  const points = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 3, w - 8, 38, 8);
  ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round((heading + d) / 5) * 5) % 360 + 360) % 360;
    const offset = ((deg - heading + 540) % 360) - 180;
    const px = width / 2 + offset * (w / 130);
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#ffd696' : 'rgba(200,220,255,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + 30);
    ctx.lineTo(px, y + (major ? 16 : 23));
    ctx.stroke();
    if (major) label(ctx, points[deg], px, y + 10, 13, deg === 0 ? '#ff9d7a' : '#eaf2ff');
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, '0'), px, y + 10, 10, 'rgba(220,232,255,0.8)');
  }
  ctx.restore();
  // Centre lubber line and digital heading.
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + 44);
  ctx.lineTo(width / 2 + 8, y + 44);
  ctx.lineTo(width / 2, y + 54);
  ctx.closePath();
  ctx.fillStyle = '#ffc440';
  ctx.fill();
  label(ctx, `HDG ${String(Math.round(heading)).padStart(3, '0')}°`, width / 2, y + 68, 17, '#ffffff');
}

function drawFlightData(ctx, state, width, height) {
  const altFt = Math.round(state.y * 3.28);
  const knots = Math.round(state.speed * 1.94);
  const vsi = Math.round(Math.sin(state.pitch) * state.speed * 3.28 * 60 / 100) * 100;
  // Left: airspeed tape. Right: altitude tape. Big, readable at thumbnail size.
  for (const side of [-1, 1]) {
    const w = 118, h = 196;
    const x = side < 0 ? 18 : width - w - 18;
    const y = height * 0.34;
    panel(ctx, x, y, w, h, 14);
    const value = side < 0 ? knots : altFt;
    label(ctx, side < 0 ? 'SPEED' : 'ALTITUDE', x + w / 2, y + 24, 15, '#9fd8ff');
    label(ctx, String(value), x + w / 2, y + 62, 42, '#ffffff');
    label(ctx, side < 0 ? 'knots' : 'feet', x + w / 2, y + 92, 14, '#c8d8f0', 'center', 'normal');
    // Mini tape ticks scrolling with the value.
    const step = side < 0 ? 20 : 200;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 10, y + 108, w - 20, 62, 8);
    ctx.clip();
    for (let i = -3; i <= 3; i++) {
      const tickValue = Math.round(value / step) * step + i * step;
      if (tickValue < 0) continue;
      const ty = y + 139 - ((tickValue - value) / step) * 17;
      ctx.strokeStyle = 'rgba(180,210,255,0.6)';
      ctx.beginPath(); ctx.moveTo(x + 18, ty); ctx.lineTo(x + 40, ty); ctx.stroke();
      label(ctx, String(tickValue), x + 72, ty, 12, 'rgba(220,232,255,0.85)');
    }
    ctx.restore();
    ctx.strokeStyle = '#ffc440';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 12, y + 139); ctx.lineTo(x + w - 12, y + 139); ctx.stroke();
  }
  // Vertical speed chip under the altitude box.
  const vx = width - 136, vy = height * 0.34 + 206;
  panel(ctx, vx, vy, 118, 40, 10);
  label(ctx, `VS ${vsi >= 0 ? '+' : ''}${vsi}`, vx + 59, vy + 20, 16, vsi >= 0 ? '#8ff0b3' : '#ffb0a0');

  // Throttle bar, bottom left.
  const tx = 18, ty = height - 58;
  panel(ctx, tx, ty, 210, 42, 10);
  label(ctx, 'THROTTLE', tx + 52, ty + 21, 13, '#9fd8ff');
  ctx.beginPath();
  ctx.roundRect(tx + 104, ty + 13, 92, 16, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(tx + 104, ty + 13, 92 * state.throttle, 16, 8);
  ctx.fillStyle = state.throttle > 0.85 ? '#ff9d5c' : '#57d9a3';
  ctx.fill();
}

function drawScoreBar(ctx, state, width) {
  const w = 404, x = width - w - 18, y = 16;
  panel(ctx, x, y, w, 76, 12);
  label(ctx, `SCORE ${state.score.toLocaleString('en-US')}`, x + 16, y + 24, 21, '#ffffff', 'left');
  const mins = Math.max(0, Math.floor(state.timeLeft / 60));
  const secs = Math.max(0, Math.floor(state.timeLeft % 60));
  label(ctx, `⏱ ${mins}:${String(secs).padStart(2, '0')}`, x + w - 16, y + 24, 21,
    state.timeLeft < 45 ? '#ff8a7a' : '#ffe9a8', 'right');
  // Ring pips.
  for (let i = 0; i < RINGS.length; i++) {
    const px = x + 26 + i * 36, py = y + 56;
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ring ? '#57d9a3' : i === state.ring ? '#ffc440' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,224,0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    label(ctx, i < state.ring ? '✓' : String(i + 1), px, py + 1, 12, i === state.ring ? '#3a2403' : '#ffffff');
  }
  if (state.ring >= RINGS.length) label(ctx, 'LAND!', x + w - 42, y + 56, 17, '#8ff0b3');
}

function drawMinimap(ctx, state, width, height) {
  const size = 168, x = width - size - 18, y = height - size - 18;
  panel(ctx, x - 6, y - 26, size + 12, size + 34, 14);
  label(ctx, 'AURORA BAY', x + size / 2, y - 13, 12, '#9fd8ff');
  const map = (wx, wz) => [x + ((wx + 2300) / 4600) * size, y + ((wz + 2300) / 4600) * size];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 10);
  ctx.clip();
  ctx.fillStyle = '#3d6b46';
  ctx.fillRect(x, y, size, size);
  // Bay and river.
  ctx.beginPath();
  const [bx, by] = map(1420, 980);
  ctx.ellipse(bx, by, (1080 / 4600) * size, (980 / 4600) * size, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#2b7fa8';
  ctx.fill();
  ctx.strokeStyle = '#2b7fa8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  [[-980, -1350], [-760, -980], [-860, -620], [-560, -300], [-300, -60], [40, 140], [330, 330], [640, 520], [930, 700], [1180, 880]]
    .forEach(([wx, wz], i) => {
      const [px, py] = map(wx, wz);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
  ctx.stroke();
  // Mountain shading, city block, runway.
  ctx.fillStyle = 'rgba(244,246,251,0.55)';
  for (const [wx, wz] of [[-1650, -1500], [-1050, -1750], [-420, -1600], [180, -1750]]) {
    const [px, py] = map(wx, wz);
    ctx.beginPath(); ctx.arc(px, py, 8.5, 0, Math.PI * 2); ctx.fill();
  }
  const [cx0, cy0] = map(-330, 430), [cx1, cy1] = map(430, 1420);
  ctx.fillStyle = 'rgba(200,190,175,0.9)';
  ctx.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0);
  const [rx, ry] = map(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#22242c';
  ctx.fillRect(rx - 2.5, ry - (RUNWAY.length / 4600) * size / 2, 5, (RUNWAY.length / 4600) * size);
  ctx.fillStyle = '#57ff8a';
  ctx.fillRect(rx - 2.5, ry + (RUNWAY.length / 4600) * size / 2 - 3, 5, 3);
  // Rings.
  RINGS.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.beginPath();
    ctx.arc(px, py, i === state.ring ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ring ? '#57d9a3' : i === state.ring ? '#ffc440' : 'rgba(160,220,255,0.85)';
    ctx.fill();
    ctx.strokeStyle = '#10203c';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });
  // The plane, as a little arrow.
  const [px, py] = map(state.x, state.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-6.5, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e4572e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 10);
  ctx.strokeStyle = 'rgba(255,214,150,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  label(ctx, 'N ↑', x + size - 18, y + 14, 12, '#ffffff');
}

function drawTargetArrow(ctx, state, cam) {
  if (state.phase !== PHASE.FLYING) return;
  const target = nextTarget(state);
  const [px, py, depth] = project(cam, target.x, target.y, target.z);
  const dist = Math.hypot(target.x - state.x, target.y - state.y, target.z - state.z);
  const { width, height } = cam;
  const onScreen = depth > 0 && px > 90 && px < width - 90 && py > 110 && py < height - 130;
  if (onScreen) {
    // Bracket the gate itself.
    const r = clamp(5200 / Math.max(depth, 1), 26, 84);
    ctx.strokeStyle = 'rgba(255,196,64,0.9)';
    ctx.lineWidth = 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(px + sx * r, py + sy * r * 0.72);
      ctx.lineTo(px + sx * r * 0.62, py + sy * r * 0.72);
      ctx.moveTo(px + sx * r, py + sy * r * 0.72);
      ctx.lineTo(px + sx * r, py + sy * r * 0.34);
      ctx.stroke();
    }
    label(ctx, `${target.label} · ${Math.round(dist)} m`, px, py - r * 0.72 - 18, 16, '#ffe9a8');
  } else {
    // Edge arrow pointing the way to turn.
    const bearing = Math.atan2(target.x - state.x, -(target.z - state.z));
    let rel = bearing - state.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const ax = width / 2 + Math.sin(rel) * width * 0.34;
    const ay = height * 0.3 - Math.cos(rel) * height * 0.12 + (depth < 0 ? height * 0.22 : 0);
    ctx.save();
    ctx.translate(clamp(ax, 90, width - 90), clamp(ay, 120, height - 170));
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(17, 14); ctx.lineTo(0, 5); ctx.lineTo(-17, 14);
    ctx.closePath();
    ctx.fillStyle = '#ffc440';
    ctx.fill();
    ctx.strokeStyle = '#7a4d03';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    label(ctx, `${target.label} ${Math.round(dist)} m`, clamp(ax, 90, width - 90), clamp(ay, 120, height - 170) + 34, 15, '#ffe9a8');
  }
}

function drawWarnings(ctx, state, width, height, time, view) {
  const flash = Math.sin(time * 7) > -0.2;
  if (state.stall && state.phase === PHASE.FLYING && flash) {
    panel(ctx, width / 2 - 150, height * 0.62, 300, 48, 12);
    label(ctx, '⚠ STALL — nose down, add power!', width / 2, height * 0.62 + 24, 18, '#ff8a7a');
  } else if (state.gearWarn && flash) {
    panel(ctx, width / 2 - 190, height * 0.62, 380, 48, 12);
    label(ctx, 'LOW — line up with the runway to land', width / 2, height * 0.62 + 24, 17, '#ffe9a8');
  }
  if (state.message && state.elapsed < state.messageUntil && state.phase === PHASE.FLYING) {
    const w = Math.min(640, 30 + state.message.length * 11.5);
    // In the cockpit the message floats over the glareshield, clear of gauges.
    const my = view === VIEW.COCKPIT ? height * 0.575 : height - 92;
    panel(ctx, width / 2 - w / 2, my, w, 46, 12);
    label(ctx, state.message, width / 2, my + 23, 19, '#ffffff');
  }
}

// ---- Cockpit: windshield frame, glareshield, six lit gauges, yoke ----

function gauge(ctx, x, y, r, title, drawFace) {
  ctx.beginPath();
  ctx.arc(x, y, r + 7, 0, Math.PI * 2);
  ctx.fillStyle = '#141a28';
  ctx.fill();
  ctx.strokeStyle = '#3d4a63';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  drawFace(x, y, r);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,214,150,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  label(ctx, title, x, y + r * 0.62, Math.max(11, r * 0.24), '#ffd696');
}

function needle(ctx, x, y, r, angle, colour = '#ffb347') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, r * 0.18);
  ctx.lineTo(0, -r * 0.82);
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(3, r * 0.07);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = '#e8e2d4';
  ctx.fill();
}

export function drawCockpit(ctx, state, width, height, time) {
  // Windshield pillars and roof.
  ctx.fillStyle = '#1c2436';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(width * 0.16, 0); ctx.lineTo(width * 0.055, height * 0.66); ctx.lineTo(0, height * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, 0); ctx.lineTo(width * 0.84, 0); ctx.lineTo(width * 0.945, height * 0.66); ctx.lineTo(width, height * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, width, height * 0.045);
  ctx.fillRect(width / 2 - 7, 0, 14, height * 0.16);
  // Nose cowling peeking over the panel, prop blur above it.
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.665, width * 0.115, height * 0.055, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#e4572e';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.615, width * 0.19, height * 0.028, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(35,32,42,0.28)';
  ctx.fill();

  // Instrument panel.
  const panelY = height * 0.66;
  const grad = ctx.createLinearGradient(0, panelY, 0, height);
  grad.addColorStop(0, '#2a3448');
  grad.addColorStop(0.12, '#1d2536');
  grad.addColorStop(1, '#121826');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,110,0.5)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Warm backlight wash so the instruments read as lit.
  const wash = ctx.createRadialGradient(width / 2, height * 0.86, 40, width / 2, height * 0.86, width * 0.55);
  wash.addColorStop(0, 'rgba(255,180,90,0.20)');
  wash.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, panelY, width, height - panelY);

  const gy = height * 0.845;
  const r = Math.min(height * 0.105, width * 0.062);
  const spacing = r * 2.55;
  const cx = width / 2;
  const knots = state.speed * 1.94;
  const altFt = state.y * 3.28;

  // Airspeed indicator with green/yellow/red arcs.
  gauge(ctx, cx - spacing * 1.5, gy, r, 'KNOTS', (x, y, rr) => {
    ctx.fillStyle = '#0d1422'; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    const arcFor = (from, to, colour) => {
      ctx.beginPath();
      ctx.arc(x, y, rr * 0.86, Math.PI * 0.75 + (from / 280) * Math.PI * 1.5, Math.PI * 0.75 + (to / 280) * Math.PI * 1.5);
      ctx.strokeStyle = colour; ctx.lineWidth = rr * 0.13; ctx.stroke();
    };
    arcFor(55, 200, '#3fae6a'); arcFor(200, 245, '#e8c33c'); arcFor(245, 280, '#d64541');
    for (let v = 0; v <= 280; v += 20) {
      const a = Math.PI * 0.75 + (v / 280) * Math.PI * 1.5;
      label(ctx, String(v), x + Math.cos(a) * rr * 0.64, y + Math.sin(a) * rr * 0.64, rr * 0.21, '#eaf2ff');
    }
    needle(ctx, x, y, rr, Math.PI * 1.25 + (clamp(knots, 0, 280) / 280) * Math.PI * 1.5);
  });

  // Artificial horizon: sky, ground, pitch ladder, fixed wings.
  gauge(ctx, cx - spacing * 0.5, gy, r, 'HORIZON', (x, y, rr) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-state.roll);
    const pitchPx = clamp(state.pitch, -0.6, 0.6) * rr * 1.5;
    ctx.fillStyle = '#3d7ea6'; ctx.fillRect(-rr * 1.5, -rr * 1.5 + pitchPx, rr * 3, rr * 1.5);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(-rr * 1.5, pitchPx, rr * 3, rr * 1.5);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-rr * 1.5, pitchPx - 1.5, rr * 3, 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    for (const p of [-20, -10, 10, 20]) {
      const py = pitchPx - p * rr * 0.045;
      const wHalf = (Math.abs(p) === 10 ? 0.34 : 0.2) * rr;
      ctx.beginPath(); ctx.moveTo(-wHalf, py); ctx.lineTo(wHalf, py); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - rr * 0.72, y); ctx.lineTo(x - rr * 0.22, y); ctx.lineTo(x - rr * 0.22, y + rr * 0.14);
    ctx.moveTo(x + rr * 0.72, y); ctx.lineTo(x + rr * 0.22, y); ctx.lineTo(x + rr * 0.22, y + rr * 0.14);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#ffc440'; ctx.fill();
  });

  // Altimeter: long needle hundreds, short needle thousands, drum readout.
  gauge(ctx, cx + spacing * 0.5, gy, r, 'ALT FT', (x, y, rr) => {
    ctx.fillStyle = '#0d1422'; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    for (let v = 0; v < 10; v++) {
      const a = -Math.PI / 2 + (v / 10) * Math.PI * 2;
      label(ctx, String(v), x + Math.cos(a) * rr * 0.72, y + Math.sin(a) * rr * 0.72, rr * 0.3, '#eaf2ff');
    }
    needle(ctx, x, y, rr * 0.62, ((altFt / 1000) % 10) / 10 * Math.PI * 2, '#9fd8ff');
    needle(ctx, x, y, rr, ((altFt % 1000) / 1000) * Math.PI * 2);
    ctx.beginPath();
    ctx.roundRect(x - rr * 0.42, y + rr * 0.3, rr * 0.84, rr * 0.34, 5);
    ctx.fillStyle = '#1c2a44'; ctx.fill();
    label(ctx, String(Math.round(altFt)).padStart(4, '0'), x, y + rr * 0.48, rr * 0.3, '#8ff0b3');
  });

  // Heading indicator with a lubber line and plane symbol.
  gauge(ctx, cx + spacing * 1.5, gy, r, 'HEADING', (x, y, rr) => {
    ctx.fillStyle = '#0d1422'; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    const heading = headingDegrees(state);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-heading * Math.PI / 180);
    const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let d = 0; d < 360; d += 30) {
      const a = d * Math.PI / 180 - Math.PI / 2;
      ctx.strokeStyle = '#c8d8f0'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rr * 0.82, Math.sin(a) * rr * 0.82);
      ctx.lineTo(Math.cos(a) * rr * 0.94, Math.sin(a) * rr * 0.94);
      ctx.stroke();
      label(ctx, names[d] || String(d / 10).padStart(2, '0'),
        Math.cos(a) * rr * 0.62, Math.sin(a) * rr * 0.62, rr * 0.26,
        d === 0 ? '#ff9d7a' : '#eaf2ff');
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(x - 8, y - rr - 2); ctx.lineTo(x + 8, y - rr - 2); ctx.lineTo(x, y - rr + 11);
    ctx.closePath(); ctx.fillStyle = '#ffc440'; ctx.fill();
    ctx.fillStyle = '#ffc440';
    ctx.beginPath();
    ctx.moveTo(x, y - rr * 0.34); ctx.lineTo(x + rr * 0.3, y + rr * 0.3); ctx.lineTo(x, y + rr * 0.16); ctx.lineTo(x - rr * 0.3, y + rr * 0.3);
    ctx.closePath(); ctx.fill();
  });

  // Smaller gauges: RPM and fuel, flanking the big four.
  const sr = r * 0.58;
  gauge(ctx, cx - spacing * 2.32, gy + r * 0.18, sr, 'RPM', (x, y, rr) => {
    ctx.fillStyle = '#0d1422'; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    needle(ctx, x, y, rr, Math.PI * 1.25 + state.throttle * Math.PI * 1.5, '#8ff0b3');
    label(ctx, String(Math.round(600 + state.throttle * 1900)), x, y + rr * 0.34, rr * 0.34, '#8ff0b3');
  });
  gauge(ctx, cx + spacing * 2.32, gy + r * 0.18, sr, 'FUEL', (x, y, rr) => {
    ctx.fillStyle = '#0d1422'; ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    const fuel = clamp(state.timeLeft / 300, 0, 1);
    needle(ctx, x, y, rr, Math.PI * 1.25 + fuel * Math.PI * 1.5, fuel < 0.18 ? '#ff8a7a' : '#9fd8ff');
    label(ctx, fuel < 0.18 ? 'LOW' : 'OK', x, y + rr * 0.34, rr * 0.34, fuel < 0.18 ? '#ff8a7a' : '#9fd8ff');
  });

  // Yoke, turning with roll, and a throttle quadrant at its right.
  ctx.save();
  ctx.translate(cx, height * 1.005);
  ctx.rotate(state.roll * 0.75);
  ctx.strokeStyle = '#0c101c';
  ctx.lineWidth = Math.min(17, height * 0.024);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-width * 0.085, -height * 0.055);
  ctx.quadraticCurveTo(0, -height * 0.115, width * 0.085, -height * 0.055);
  ctx.stroke();
  ctx.strokeStyle = '#46536e';
  ctx.lineWidth = Math.min(7, height * 0.01);
  ctx.beginPath();
  ctx.moveTo(-width * 0.085, -height * 0.058);
  ctx.quadraticCurveTo(0, -height * 0.118, width * 0.085, -height * 0.058);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -height * 0.082, Math.min(21, height * 0.03), 0, Math.PI * 2);
  ctx.fillStyle = '#e4572e';
  ctx.fill();
  label(ctx, 'R', 0, -height * 0.082 + 1, Math.min(19, height * 0.027), '#fff3c4');
  ctx.restore();

  const qx = cx + spacing * 2.32, qy = height * 0.955;
  ctx.beginPath();
  ctx.roundRect(qx - 52, qy - 15, 104, 30, 9);
  ctx.fillStyle = 'rgba(10,16,30,0.8)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.4)';
  ctx.stroke();
  label(ctx, 'THR', qx - 32, qy + 1, 12, '#9fd8ff');
  ctx.beginPath();
  ctx.roundRect(qx - 12, qy - 6, 56, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(qx - 12, qy - 6, 56 * state.throttle, 12, 6);
  ctx.fillStyle = '#57d9a3';
  ctx.fill();
  void time;
}

/** Everything drawn over the 3D scene. */
export function drawHud(ctx, state, cam, view, time) {
  const { width, height } = cam;
  if (view === VIEW.COCKPIT) drawCockpit(ctx, state, width, height, time);
  drawCompassTape(ctx, state, width);
  drawScoreBar(ctx, state, width);
  // The cockpit gauges already show speed, altitude, heading and throttle;
  // the side tapes and minimap would only cover them.
  if (view !== VIEW.COCKPIT) {
    drawFlightData(ctx, state, width, height);
    drawMinimap(ctx, state, width, height);
  }
  drawTargetArrow(ctx, state, cam);
  drawWarnings(ctx, state, width, height, time, view);
  // Controls reminder, bottom centre-left, quiet.
  label(ctx, 'W/S pitch · A/D bank · Shift/Ctrl throttle · mouse steers · C camera',
    width / 2, height - 20, 14, 'rgba(234,242,255,0.78)', 'center', 'normal');
}
