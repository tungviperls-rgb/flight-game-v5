// Aurora Reef Run — renderer. A hand-rolled perspective painter on Canvas 2D:
// every terrain tile, building, boat and ring is projected from the same 3D
// world the flight model flies through, sorted far-to-near, and drawn flat with
// sunset shading. Chase view shows the little plane; cockpit view swaps it for
// a lit instrument panel. No images, no libraries, no network.

import {
  BOATS, BUILDINGS, CLOUDS, LIGHTHOUSE, RINGS, RUNWAY, TREES, TURBINES,
  groundColour, groundHeight, hash2,
} from './world.js';

export const VIEW = { CHASE: 'chase', COCKPIT: 'cockpit' };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * factor), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * factor), 0, 255);
  const b = clamp(Math.round((n & 255) * factor), 0, 255);
  return `rgb(${r},${g},${b})`;
}

// Sunset haze: distant things melt toward the horizon colour.
const HAZE = [238, 166, 118];
function haze(hex, depth) {
  const t = clamp((depth - 1250) / 3600, 0, 0.52);
  if (t <= 0) return hex;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(lerp((n >> 16) & 255, HAZE[0], t));
  const g = Math.round(lerp((n >> 8) & 255, HAZE[1], t));
  const b = Math.round(lerp(n & 255, HAZE[2], t));
  return `rgb(${r},${g},${b})`;
}

/** Build the camera basis for a flight state and view. */
export function makeCamera(state, view, width, height, time) {
  const fx = Math.sin(state.heading), fz = -Math.cos(state.heading);
  const rx = Math.cos(state.heading), rz = Math.sin(state.heading);
  const pitch = state.pitch * 0.82 - (view === VIEW.CHASE ? 0.055 : 0);
  const F = [fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch)];
  let R = [rx, 0, rz];
  // U = R x F, then roll the R/U pair around F so banking tilts the horizon.
  let U = [
    R[1] * F[2] - R[2] * F[1],
    R[2] * F[0] - R[0] * F[2],
    R[0] * F[1] - R[1] * F[0],
  ];
  const roll = state.roll * (view === VIEW.CHASE ? 0.62 : 0.92);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const R2 = R.map((v, i) => v * cr + U[i] * sr);
  const U2 = U.map((v, i) => U[i] * cr - R[i] * sr);
  R = R2; U = U2;
  const back = view === VIEW.CHASE ? 34 : 0;
  const lift = view === VIEW.CHASE ? 11.5 : 2.2;
  const shake = state.shake * 2.2;
  const cam = {
    x: state.x - fx * back + (shake ? Math.sin(time * 61) * shake : 0),
    y: state.y + lift + (shake ? Math.cos(time * 53) * shake : 0),
    z: state.z - fz * back,
    F, R, U,
    focal: height * 0.92,
    cx: width / 2,
    cy: height * (view === VIEW.CHASE ? 0.46 : 0.44),
    width, height,
  };
  return cam;
}

/** Project a world point; returns [screenX, screenY, depth] (depth < 0 is behind). */
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * cam.F[0] + dy * cam.F[1] + dz * cam.F[2];
  const sx = dx * cam.R[0] + dy * cam.R[1] + dz * cam.R[2];
  const sy = dx * cam.U[0] + dy * cam.U[1] + dz * cam.U[2];
  const s = cam.focal / Math.max(depth, 0.001);
  return [cam.cx + sx * s, cam.cy - sy * s, depth];
}

// Clip a 3D polygon against the near plane so ground tiles under the camera
// do not tear a hole in the bottom of the frame.
function clipNear(cam, points) {
  const out = [];
  const depthOf = (p) =>
    (p[0] - cam.x) * cam.F[0] + (p[1] - cam.y) * cam.F[1] + (p[2] - cam.z) * cam.F[2];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const da = depthOf(a), db = depthOf(b);
    if (da >= 2) out.push(a);
    if ((da >= 2) !== (db >= 2)) {
      const t = (2 - da) / (db - da);
      out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    }
  }
  return out;
}

function drawPolygon(ctx, cam, points, fill) {
  const clipped = clipNear(cam, points);
  if (clipped.length < 3) return;
  ctx.beginPath();
  clipped.forEach((p, i) => {
    const [sx, sy] = project(cam, p[0], p[1], p[2]);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, cam, state, time) {
  const { width, height } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#1d2a5e');
  grad.addColorStop(0.34, '#4a4a8f');
  grad.addColorStop(0.55, '#c65f7d');
  grad.addColorStop(0.72, '#f08a4b');
  grad.addColorStop(0.86, '#ffc46b');
  grad.addColorStop(1, '#ffe3a1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Early stars up top, fading as the sky warms.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 7) * width;
    const y = hash2(i, 13) * height * 0.3;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * (1 - y / (height * 0.34));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun hangs low in the west; project its direction so it tracks heading.
  const sunDir = [-0.82, 0.16, -0.42];
  const [sx, sy, depth] = project(cam, cam.x + sunDir[0] * 4000, cam.y + sunDir[1] * 4000, cam.z + sunDir[2] * 4000);
  if (depth > 0 && sx > -300 && sx < width + 300 && sy > -300 && sy < height + 200) {
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 330);
    glow.addColorStop(0, 'rgba(255,236,170,0.95)');
    glow.addColorStop(0.18, 'rgba(255,190,110,0.55)');
    glow.addColorStop(1, 'rgba(255,160,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 340, sy - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(sx, sy, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  }
  void state;
}

const TILE = 115, RANGE = 2600;

function collectTerrain(ctx, cam, state, items) {
  const x0 = Math.floor((state.x - RANGE) / TILE) * TILE;
  const z0 = Math.floor((state.z - RANGE) / TILE) * TILE;
  for (let gx = x0; gx < state.x + RANGE; gx += TILE) {
    for (let gz = z0; gz < state.z + RANGE; gz += TILE) {
      const cxp = gx + TILE / 2, czp = gz + TILE / 2;
      const dist = Math.hypot(cxp - cam.x, czp - cam.z);
      if (dist > RANGE + 200) continue;
      // Skip tiles wholly behind the camera.
      const [, , depth] = project(cam, cxp, 0, czp);
      if (depth < -TILE * 1.4) continue;
      const corners = [
        [gx, gz], [gx + TILE, gz], [gx + TILE, gz + TILE], [gx, gz + TILE],
      ].map(([x, z]) => [x, Math.max(groundHeight(x, z), 0), z]);
      const centreH = groundHeight(cxp, czp);
      const base = groundColour(cxp, czp, centreH);
      // Slope shading from the height gradient: west faces catch the sun.
      const slope = (groundHeight(cxp - 40, czp) - groundHeight(cxp + 40, czp)) / 80;
      const lift = clamp(0.86 + slope * 0.55 + clamp(centreH, 0, 420) / 2600, 0.55, 1.22);
      const fill = centreH < 1.5 ? haze(base, dist) : haze(shade(base, lift).startsWith('rgb') ? base : base, dist);
      const shaded = centreH < 1.5 ? fill : shade(base, lift);
      const finalFill = centreH < 1.5 ? fill : blendHaze(shaded, dist);
      items.push({
        depth: dist,
        draw: () => {
          drawPolygon(ctx, cam, corners, finalFill);
          // Sun glitter on the water: a few bright flecks per tile.
          if (centreH < 1.5 && dist < 1900) {
            ctx.fillStyle = 'rgba(255,214,150,0.5)';
            for (let i = 0; i < 3; i++) {
              const fx = gx + hash2(gx + i * 31, gz) * TILE;
              const fz = gz + hash2(gx, gz + i * 47) * TILE;
              const [px, py, pd] = project(cam, fx, 0.6, fz);
              if (pd > 4) ctx.fillRect(px, py, clamp(900 / pd, 1, 9), 1.6);
            }
          }
        },
      });
    }
  }
}

function blendHaze(rgb, depth) {
  const t = clamp((depth - 1250) / 3600, 0, 0.52);
  if (t <= 0) return rgb;
  const m = rgb.match(/\d+/g).map(Number);
  return `rgb(${Math.round(lerp(m[0], HAZE[0], t))},${Math.round(lerp(m[1], HAZE[1], t))},${Math.round(lerp(m[2], HAZE[2], t))})`;
}

function collectRunway(ctx, cam, items, time) {
  const { x, z, length, width } = RUNWAY;
  const y = 9.2;
  const hw = width / 2, hl = length / 2;
  // The strip is queued in slices along its length, each with its own depth,
  // so nearer terrain tiles cannot paint over the far half (or vice versa).
  const slices = 8;
  for (let s = 0; s < slices; s++) {
    const zA = z - hl + (s * length) / slices;
    const zB = z - hl + ((s + 1) * length) / slices;
    items.push({
      // Bias toward the camera so the strip paints over the ground tiles it
      // sits on, whose centres can be nearer than the slice's own centre.
      depth: Math.hypot(x - cam.x, (zA + zB) / 2 - cam.z) - 150,
      draw: () => {
        drawPolygon(ctx, cam, [[x - hw - 46, y - 0.4, zA - 6], [x + hw + 46, y - 0.4, zA - 6], [x + hw + 46, y - 0.4, zB + 6], [x - hw - 46, y - 0.4, zB + 6]], '#6f6c74');
        drawPolygon(ctx, cam, [[x - hw, y, zA], [x + hw, y, zA], [x + hw, y, zB], [x - hw, y, zB]], '#33363f');
        // Centreline dashes that fall inside this slice.
        for (let dz = -hl + 80; dz < hl - 60; dz += 76) {
          if (z + dz < zA || z + dz > zB) continue;
          drawPolygon(ctx, cam, [[x - 2, y + 0.2, z + dz], [x + 2, y + 0.2, z + dz], [x + 2, y + 0.2, z + dz + 38], [x - 2, y + 0.2, z + dz + 38]], '#ffd76a');
        }
        // Edge lights along this slice; green threshold, red far end.
        for (let dz = -hl; dz <= hl; dz += 63) {
          if (z + dz < zA - 1 || z + dz > zB + 1) continue;
          for (const side of [-1, 1]) {
            const [px, py, pd] = project(cam, x + side * (hw + 7), y + 2.4, z + dz);
            if (pd < 4) continue;
            ctx.beginPath();
            ctx.arc(px, py, clamp(300 / pd, 1.4, 5.5), 0, Math.PI * 2);
            ctx.fillStyle = dz > hl - 70 ? '#57ff8a' : dz < -hl + 70 ? '#ff5a4e' : '#ffe9a8';
            ctx.globalAlpha = 0.78 + 0.22 * Math.sin(time * 3 + dz * 0.05);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      },
    });
  }
  const dist = Math.hypot(x - cam.x, z - cam.z);
  items.push({
    depth: dist - 190,
    draw: () => {
      // Threshold bars at both ends.
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const bx = x + i * 8.4;
        drawPolygon(ctx, cam, [[bx - 2.4, y + 0.2, z + hl - 54], [bx + 2.4, y + 0.2, z + hl - 54], [bx + 2.4, y + 0.2, z + hl - 14], [bx - 2.4, y + 0.2, z + hl - 14]], '#f5f2e8');
        drawPolygon(ctx, cam, [[bx - 2.4, y + 0.2, z - hl + 14], [bx + 2.4, y + 0.2, z - hl + 14], [bx + 2.4, y + 0.2, z - hl + 54], [bx - 2.4, y + 0.2, z - hl + 54]], '#f5f2e8');
      }
      // Runway numbers, painted big at the south threshold.
      const [nx, ny, nd] = project(cam, x, y + 0.3, z + hl - 105);
      if (nd > 10 && nd < 1600) {
        ctx.save();
        ctx.translate(nx, ny);
        ctx.scale(clamp(520 / nd, 0.25, 2.4), clamp(240 / nd, 0.12, 1.1));
        ctx.fillStyle = 'rgba(245,242,232,0.92)';
        ctx.font = 'bold 44px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('09', 0, 14);
        ctx.restore();
      }
      // Little terminal + control tower beside the strip.
      drawBox(ctx, cam, x - hw - 120, 8, z + 120, 86, 30, 54, '#c8b8a6', '#8a7a68');
      drawBox(ctx, cam, x - hw - 120, 8, z - 60, 20, 74, 20, '#d8cfc0', '#9a8c7c');
      drawBox(ctx, cam, x - hw - 120, 82, z - 60, 30, 13, 30, '#2b4a66', '#1c3247');
    },
  });
}

function drawBox(ctx, cam, x, baseY, z, w, h, d, wall, roof) {
  const hw = w / 2, hd = d / 2, top = baseY + h;
  const faces = [
    { pts: [[x - hw, baseY, z + hd], [x + hw, baseY, z + hd], [x + hw, top, z + hd], [x - hw, top, z + hd]], c: shade(wall, 1.0) },
    { pts: [[x + hw, baseY, z - hd], [x - hw, baseY, z - hd], [x - hw, top, z - hd], [x + hw, top, z - hd]], c: shade(wall, 0.72) },
    { pts: [[x - hw, baseY, z - hd], [x - hw, baseY, z + hd], [x - hw, top, z + hd], [x - hw, top, z - hd]], c: shade(wall, 1.14) },
    { pts: [[x + hw, baseY, z + hd], [x + hw, baseY, z - hd], [x + hw, top, z - hd], [x + hw, top, z + hd]], c: shade(wall, 0.58) },
    { pts: [[x - hw, top, z - hd], [x + hw, top, z - hd], [x + hw, top, z + hd], [x - hw, top, z + hd]], c: shade(roof, 1.05) },
  ];
  const dist = Math.hypot(x - cam.x, z - cam.z);
  for (const face of faces) drawPolygon(ctx, cam, face.pts, blendHaze(face.c, dist));
}

const BUILDING_WALLS = ['#cbb79e', '#b8c4cc', '#d9c6b2', '#a8b6c4', '#e0d2ba', '#c4a88e'];
const BUILDING_ROOFS = ['#6e5a4e', '#54626e', '#7a6656', '#4e5a66'];

function collectBuildings(ctx, cam, state, items) {
  for (const b of BUILDINGS) {
    const dist = Math.hypot(b.x - cam.x, b.z - cam.z);
    if (dist > 3000) continue;
    const wall = BUILDING_WALLS[Math.floor(b.tone * BUILDING_WALLS.length) % BUILDING_WALLS.length];
    const roof = BUILDING_ROOFS[Math.floor(b.tone * 7) % BUILDING_ROOFS.length];
    items.push({
      depth: dist,
      draw: () => {
        drawBox(ctx, cam, b.x, 8, b.z, b.w, b.h, b.d, wall, roof);
        // Lit windows on the two faces the camera can see, denser downtown.
        if (dist > 1900) return;
        const rows = Math.max(2, Math.floor(b.h / 17));
        const cols = Math.max(2, Math.floor(b.w / 13));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (hash2(b.x * 3 + c * 17, b.z * 5 + r * 29) < 0.42) continue;
            const wy = 16 + r * 17;
            const wx = b.x - b.w / 2 + 7 + c * 13;
            for (const zz of [b.z + b.d / 2 + 0.4]) {
              const [px, py, pd] = project(cam, wx, wy, zz);
              if (pd < 6) continue;
              const s = clamp(760 / pd, 1.3, 7);
              ctx.fillStyle = hash2(c, r + b.x) > 0.25 ? 'rgba(255,205,120,0.95)' : 'rgba(170,220,255,0.9)';
              ctx.fillRect(px - s / 2, py - s * 0.7, s, s * 1.4);
            }
            const wz = b.z - b.d / 2 + 7 + c * 13;
            const [qx, qy, qd] = project(cam, b.x - b.w / 2 - 0.4, wy, wz);
            if (qd > 6) {
              const s = clamp(760 / qd, 1.3, 7);
              ctx.fillStyle = 'rgba(255,205,120,0.9)';
              ctx.fillRect(qx - s / 2, qy - s * 0.7, s, s * 1.4);
            }
          }
        }
        // Red aircraft-warning beacon on the tall towers.
        if (b.h > 110) {
          const [px, py, pd] = project(cam, b.x, 8 + b.h + 4, b.z);
          if (pd > 6) {
            ctx.beginPath();
            ctx.arc(px, py, clamp(300 / pd, 1.4, 4.5), 0, Math.PI * 2);
            ctx.fillStyle = Math.sin(state.elapsed * 2.4 + b.x) > 0 ? '#ff4444' : '#7a1d1d';
            ctx.fill();
          }
        }
      },
    });
  }
}

function collectScenery(ctx, cam, state, items, time) {
  for (const tree of TREES) {
    const dist = Math.hypot(tree.x - cam.x, tree.z - cam.z);
    if (dist > 2400) continue;
    items.push({
      depth: dist,
      draw: () => {
        const s = tree.s * 15;
        const top = [tree.x, tree.h + s * 1.7, tree.z];
        const colour = tree.tone > 0.5 ? '#2c6339' : '#35784a';
        drawPolygon(ctx, cam, [[tree.x - s * 0.62, tree.h, tree.z], [tree.x + s * 0.62, tree.h, tree.z], top], blendHaze(shade(colour, 1.05), dist));
        drawPolygon(ctx, cam, [[tree.x, tree.h, tree.z - s * 0.62], [tree.x, tree.h, tree.z + s * 0.62], top], blendHaze(shade(colour, 0.72), dist));
      },
    });
  }

  for (const boat of BOATS) {
    const dist = Math.hypot(boat.x - cam.x, boat.z - cam.z);
    if (dist > 3000) continue;
    items.push({
      depth: dist,
      draw: () => {
        const fx = Math.sin(boat.heading), fz = -Math.cos(boat.heading);
        const rx = Math.cos(boat.heading), rz = Math.sin(boat.heading);
        const P = (a, y, b) => [boat.x + fx * a + rx * b, y, boat.z + fz * a + rz * b];
        drawPolygon(ctx, cam, [P(26, 2, 0), P(-20, 2, 9), P(-20, 2, -9)], '#e8e2d4');
        drawPolygon(ctx, cam, [P(20, 5, 0), P(-16, 5, 7), P(-16, 5, -7)], '#b04a3a');
        drawPolygon(ctx, cam, [P(2, 6, 0), P(2, 40, 0), P(-17, 7, 0)], 'rgba(250,246,235,0.96)');
        drawPolygon(ctx, cam, [P(4, 6, 0), P(4, 34, 0), P(19, 7, 0)], 'rgba(240,220,190,0.95)');
        // Wake
        drawPolygon(ctx, cam, [P(-20, 0.7, 4), P(-20, 0.7, -4), P(-95, 0.7, -13), P(-95, 0.7, 13)], 'rgba(255,240,210,0.28)');
      },
    });
  }

  // Lighthouse on the point, sweeping its beam over the bay.
  {
    const { x, z } = LIGHTHOUSE;
    const dist = Math.hypot(x - cam.x, z - cam.z);
    items.push({
      depth: dist,
      draw: () => {
        for (let i = 0; i < 5; i++) {
          drawBox(ctx, cam, x, 4 + i * 17, z, 22 - i * 2.2, 17, 22 - i * 2.2, i % 2 ? '#c23b2e' : '#f2ead8', '#8a2d22');
        }
        drawBox(ctx, cam, x, 89, z, 15, 11, 15, '#ffe9a8', '#33363f');
        const ang = time * 0.55;
        const [lx, ly, ld] = project(cam, x, 94, z);
        const [ex, ey, ed] = project(cam, x + Math.sin(ang) * 620, 26, z - Math.cos(ang) * 620);
        if (ld > 5 && ed > 5) {
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(ex, ey - 16);
          ctx.lineTo(ex, ey + 16);
          ctx.closePath();
          ctx.fillStyle = 'rgba(255,238,170,0.16)';
          ctx.fill();
        }
      },
    });
  }

  for (const turbine of TURBINES) {
    const dist = Math.hypot(turbine.x - cam.x, turbine.z - cam.z);
    if (dist > 3200) continue;
    const base = groundHeight(turbine.x, turbine.z);
    items.push({
      depth: dist,
      draw: () => {
        const [bx, by, bd] = project(cam, turbine.x, base, turbine.z);
        const [tx, ty, td] = project(cam, turbine.x, base + 105, turbine.z);
        if (bd < 5 || td < 5) return;
        ctx.strokeStyle = 'rgba(240,242,246,0.95)';
        ctx.lineWidth = clamp(520 / td, 1, 6);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
        const blade = clamp(5200 / td, 6, 64);
        ctx.lineWidth = clamp(300 / td, 1, 4);
        for (let i = 0; i < 3; i++) {
          const a = time * 1.5 + (i * Math.PI * 2) / 3 + turbine.x;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(tx + Math.cos(a) * blade, ty + Math.sin(a) * blade);
          ctx.stroke();
        }
      },
    });
  }

  // Clouds drift slowly; drawn as soft stacked ellipses, pink underneath.
  for (const cloud of CLOUDS) {
    const cxp = cloud.x + ((time * 7) % 4800);
    const wrapped = ((cxp + 2400) % 4800) - 2400;
    const dist = Math.hypot(wrapped - cam.x, cloud.z - cam.z);
    if (dist > 4200) continue;
    items.push({
      depth: dist + 600,
      draw: () => {
        const [px, py, pd] = project(cam, wrapped, cloud.y, cloud.z);
        if (pd < 30) return;
        const s = (cloud.s * cam.focal) / pd;
        if (s < 8 || px < -s * 2 || px > cam.width + s * 2) return;
        ctx.fillStyle = 'rgba(255,183,165,0.42)';
        for (const [ox, oy, r] of [[-0.55, 0.1, 0.55], [0, -0.12, 0.78], [0.55, 0.08, 0.6], [0.1, 0.22, 0.66]]) {
          ctx.beginPath();
          ctx.ellipse(px + ox * s, py + oy * s * 0.42, r * s, r * s * 0.36, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,232,220,0.75)';
        ctx.beginPath();
        ctx.ellipse(px, py - s * 0.14, s * 0.62, s * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
      },
    });
  }
  void state;
}

function collectRings(ctx, cam, state, items, time) {
  RINGS.forEach((ring, index) => {
    const dist = Math.hypot(ring.x - cam.x, ring.z - cam.z);
    const isNext = index === state.ring;
    const done = index < state.ring;
    items.push({
      depth: dist,
      draw: () => {
        const rx = Math.cos(ring.face), rz = Math.sin(ring.face);
        const points = [];
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          points.push([
            ring.x + rx * Math.cos(a) * ring.radius,
            ring.y + Math.sin(a) * ring.radius,
            ring.z + rz * Math.cos(a) * ring.radius,
          ]);
        }
        const projected = points.map((p) => project(cam, p[0], p[1], p[2]));
        if (projected.some((p) => p[2] < 3)) return;
        // Translucent disc so the gate reads at a glance.
        ctx.beginPath();
        projected.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.closePath();
        ctx.fillStyle = done ? 'rgba(110,255,170,0.07)' : isNext ? 'rgba(255,196,64,0.16)' : 'rgba(120,220,255,0.08)';
        ctx.fill();
        const pulse = isNext ? 1 + Math.sin(time * 4) * 0.16 : 1;
        ctx.lineJoin = 'round';
        for (const [widthScale, style] of [
          [3.4, done ? 'rgba(110,255,170,0.25)' : isNext ? 'rgba(255,170,40,0.38)' : 'rgba(90,200,255,0.25)'],
          [1.5, done ? '#5fe8a0' : isNext ? '#ffc440' : '#7fd4ff'],
          [0.55, '#fff7e0'],
        ]) {
          ctx.beginPath();
          projected.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
          ctx.closePath();
          ctx.strokeStyle = style;
          ctx.lineWidth = clamp((ring.radius * cam.focal) / Math.max(dist, 1), 2, 26) * 0.16 * widthScale * pulse;
          ctx.stroke();
        }
        // Number badge at the top of the gate.
        const [tx, ty, td] = project(cam, ring.x, ring.y + ring.radius + 16, ring.z);
        if (td > 5 && dist < 2600) {
          const r = clamp(1500 / td, 9, 30);
          ctx.beginPath();
          ctx.arc(tx, ty, r, 0, Math.PI * 2);
          ctx.fillStyle = isNext ? '#ffc440' : done ? '#2e8f5f' : 'rgba(24,44,74,0.85)';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#fff7e0';
          ctx.stroke();
          ctx.fillStyle = isNext ? '#3a2403' : '#ffffff';
          ctx.font = `bold ${Math.round(r * 1.15)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(done ? '✓' : String(index + 1), tx, ty + 1);
        }
        // A pillar of light marks the next gate from across the map.
        if (isNext) {
          const [bx, by, bd] = project(cam, ring.x, ring.y - ring.radius, ring.z);
          const [ux, uy, ud] = project(cam, ring.x, ring.y + 460, ring.z);
          if (bd > 5 && ud > 5) {
            const grad = ctx.createLinearGradient(bx, by, ux, uy);
            grad.addColorStop(0, 'rgba(255,196,64,0.34)');
            grad.addColorStop(1, 'rgba(255,196,64,0)');
            ctx.strokeStyle = grad;
            ctx.lineWidth = clamp(2600 / dist, 3, 30);
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ux, uy); ctx.stroke();
          }
        }
      },
    });
  });
}

/** The little plane from behind: cream fuselage, teal wings, spinning prop. */
function drawPlaneChase(ctx, cam, state, time) {
  const { width, height } = cam;
  const bob = Math.sin(time * 2.1) * 3;
  const cx = width / 2, cy = height * 0.665 + bob;
  const s = Math.min(width, height) / 685;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.55);
  ctx.scale(s, s);

  // Ground shadow is drawn in world space elsewhere; here, exhaust puffs.
  for (let i = 0; i < 5; i++) {
    const t = ((time * 2.4 + i / 5) % 1);
    ctx.beginPath();
    ctx.arc(Math.sin(i * 7 + time * 3) * 6, 66 + t * 120, 7 + t * 17, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,240,225,${0.20 * (1 - t)})`;
    ctx.fill();
  }

  // Wings with sunset-lit tips and navigation lights.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 238, 34);
    ctx.lineTo(side * 252, 58);
    ctx.lineTo(side * 40, 44);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, -10, 0, 62);
    grad.addColorStop(0, '#1d7f86');
    grad.addColorStop(1, '#0f4c5c');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(side * 196, 24);
    ctx.lineTo(side * 238, 34);
    ctx.lineTo(side * 252, 58);
    ctx.lineTo(side * 205, 50);
    ctx.closePath();
    ctx.fillStyle = '#ffb347';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 246, 46, 7, 0, Math.PI * 2);
    ctx.fillStyle = side < 0 ? '#ff4b3e' : '#3eff7a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  wing(-1); wing(1);

  // Tailplane and fin.
  ctx.beginPath();
  ctx.moveTo(-88, 118); ctx.lineTo(88, 118); ctx.lineTo(70, 142); ctx.lineTo(-70, 142);
  ctx.closePath();
  ctx.fillStyle = '#14616e';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 128); ctx.lineTo(0, 52); ctx.lineTo(15, 128);
  ctx.closePath();
  ctx.fillStyle = '#ffb347';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(2, 96, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#0f4c5c';
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('R', 2, 101);

  // Fuselage: a tapered body with a coral cheatline.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#e8dcc4');
  body.addColorStop(0.42, '#fff6e3');
  body.addColorStop(1, '#cbb894');
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(38, -96, 48, -30, 42, 44);
  ctx.bezierCurveTo(38, 104, 20, 140, 0, 146);
  ctx.bezierCurveTo(-20, 140, -38, 104, -42, 44);
  ctx.bezierCurveTo(-48, -30, -38, -96, 0, -118);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(190,150,105,0.35)';
  ctx.fillRect(14, -120, 40, 270);
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(-48, 58, 96, 15);
  ctx.fillStyle = '#ffb347';
  ctx.fillRect(-48, 76, 96, 7);
  ctx.restore();
  ctx.strokeStyle = 'rgba(90,60,30,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Canopy glass with a sunset reflection streak.
  ctx.beginPath();
  ctx.ellipse(0, -34, 27, 52, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-27, -86, 27, 18);
  glass.addColorStop(0, '#bfe9ff');
  glass.addColorStop(0.45, '#3d7ea6');
  glass.addColorStop(1, '#173d5c');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-9, -52, 8, 30, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,214,150,0.75)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, -34, 27, 52, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-27, -34); ctx.lineTo(27, -34);
  ctx.stroke();

  // Propeller blur disc at the nose.
  ctx.beginPath();
  ctx.ellipse(0, -122, 74, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,36,44,0.30)';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -122, 74, 15, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,220,170,0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const bladeA = time * 46;
  ctx.strokeStyle = 'rgba(30,28,36,0.8)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * -70, -122 + Math.sin(bladeA) * 13);
  ctx.lineTo(Math.cos(bladeA) * 70, -122 - Math.sin(bladeA) * 13);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -120, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#e4572e';
  ctx.fill();

  // Fixed gear legs and wheel spats.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#4a4038';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(side * 30, 34);
    ctx.lineTo(side * 62, 96);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 66, 108, 15, 24, side * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = '#1d7f86';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 66, 118, 10, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#22242c';
    ctx.fill();
  }
  ctx.restore();
}

function drawPlaneShadow(ctx, cam, state) {
  const ground = Math.max(groundHeight(state.x, state.z), 0);
  const heightAbove = state.y - ground;
  if (heightAbove > 420) return;
  const [px, py, pd] = project(cam, state.x + heightAbove * 0.55, ground + 1.2, state.z + heightAbove * 0.18);
  if (pd < 5) return;
  const s = clamp(9000 / pd, 8, 130) * clamp(1 - heightAbove / 520, 0.25, 1);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-state.heading * 0.4);
  ctx.fillStyle = `rgba(20,24,40,${0.34 * clamp(1 - heightAbove / 480, 0.15, 1)})`;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.16, s * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -s * 0.1, s * 0.95, s * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, s * 0.55, s * 0.42, s * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Draw the whole 3D scene for one frame (HUD lives in hud.js). */
export function renderScene(ctx, state, view, time) {
  const { width, height } = ctx.canvas;
  const cam = makeCamera(state, view, width, height, time);
  drawSky(ctx, cam, state, time);
  const items = [];
  collectTerrain(ctx, cam, state, items);
  collectRunway(ctx, cam, items, time);
  collectBuildings(ctx, cam, state, items);
  collectScenery(ctx, cam, state, items, time);
  collectRings(ctx, cam, state, items, time);
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();
  drawPlaneShadow(ctx, cam, state);
  if (view === VIEW.CHASE) drawPlaneChase(ctx, cam, state, time);
  return cam;
}
