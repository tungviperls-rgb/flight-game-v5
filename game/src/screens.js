// Aurora Reef Run — title, victory and crash screens, drawn over the live
// sunset scene so the game behind them is always the real game.

import { PHASE } from './flight.js';
import { RINGS } from './world.js';

function centred(ctx, text, x, y, size, colour, weight = 'bold') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function card(ctx, width, height, w, h) {
  const x = width / 2 - w / 2, y = height / 2 - h / 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fillStyle = 'rgba(10,16,34,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,110,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y };
}

export function drawTitle(ctx, state, width, height, time) {
  ctx.fillStyle = 'rgba(12,16,38,0.30)';
  ctx.fillRect(0, 0, width, height);
  const titleY = height * 0.20;
  ctx.save();
  ctx.shadowColor = 'rgba(255,140,60,0.85)';
  ctx.shadowBlur = 34;
  centred(ctx, 'AURORA REEF RUN', width / 2, titleY, Math.min(84, width * 0.068), '#fff3c4');
  ctx.restore();
  centred(ctx, 'Thread eight glowing rings over the sunset bay — then land before dark.',
    width / 2, titleY + 58, 22, '#ffe9d2', 'normal');

  const { y } = card(ctx, width, height, Math.min(680, width * 0.86), 300);
  const rows = [
    ['🛩  Fly', 'W / S pitch · A / D bank · mouse steers too'],
    ['🔥  Power', 'Shift / Ctrl (or R / F) throttle · Space air-brake'],
    ['🎯  Course', 'Follow the gold arrow through rings 1–8, in order'],
    ['🛬  Land', 'Slow, level and lined up on runway 09 to finish'],
    ['📷  Views', 'C switches chase ⇄ cockpit · P pause · M sound'],
  ];
  rows.forEach(([head, body], i) => {
    const ry = y + 44 + i * 44;
    centred(ctx, head, width / 2 - 250, ry, 20, '#ffc440');
    ctx.fillStyle = '#eaf2ff';
    ctx.font = '19px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(body, width / 2 - 170, ry);
  });
  if (state.best > 0) centred(ctx, `Best score ${state.best.toLocaleString('en-US')}`, width / 2, y + 272, 17, '#9fd8ff');

  const pulse = 0.72 + 0.28 * Math.sin(time * 3.2);
  ctx.globalAlpha = pulse;
  centred(ctx, 'Press ENTER or click to take off', width / 2, height * 0.90, 30, '#ffffff');
  ctx.globalAlpha = 1;
}

export function drawEnd(ctx, state, width, height, time) {
  ctx.fillStyle = state.phase === PHASE.WON ? 'rgba(16,40,30,0.34)' : 'rgba(38,12,16,0.42)';
  ctx.fillRect(0, 0, width, height);
  const won = state.phase === PHASE.WON;
  const title = won ? '🏆  PERFECT SUNSET LANDING!' : state.phase === PHASE.TIMEUP ? '🌆  DARKNESS WINS' : '💥  CRASHED';
  ctx.save();
  ctx.shadowColor = won ? 'rgba(110,255,170,0.8)' : 'rgba(255,90,70,0.8)';
  ctx.shadowBlur = 30;
  centred(ctx, title, width / 2, height * 0.24, Math.min(62, width * 0.05), won ? '#c9ffe0' : '#ffd9d2');
  ctx.restore();

  const { y } = card(ctx, width, height, Math.min(560, width * 0.84), 262);
  const lines = won
    ? [
        `All ${RINGS.length} rings threaded and home before dark.`,
        `Time to spare: ${Math.max(0, Math.floor(state.timeLeft / 60))}:${String(Math.max(0, Math.floor(state.timeLeft % 60))).padStart(2, '0')}`,
      ]
    : state.phase === PHASE.TIMEUP
      ? [`The sun set with ${RINGS.length - state.ring} ring${RINGS.length - state.ring === 1 ? '' : 's'} still to fly.`]
      : [state.crashReason || 'The little plane came down hard.', `Rings threaded: ${state.ring} of ${RINGS.length}`];
  lines.forEach((line, i) => centred(ctx, line, width / 2, y + 52 + i * 36, 21, '#eaf2ff', 'normal'));
  centred(ctx, `SCORE  ${state.score.toLocaleString('en-US')}`, width / 2, y + 150, 40, '#ffc440');
  centred(ctx, `Best  ${Math.max(state.best, state.score).toLocaleString('en-US')}`, width / 2, y + 196, 19, '#9fd8ff');
  const pulse = 0.72 + 0.28 * Math.sin(time * 3.2);
  ctx.globalAlpha = pulse;
  centred(ctx, 'Press ENTER or click to fly again', width / 2, height * 0.90, 28, '#ffffff');
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx, width, height) {
  ctx.fillStyle = 'rgba(10,14,30,0.5)';
  ctx.fillRect(0, 0, width, height);
  centred(ctx, '⏸  PAUSED', width / 2, height / 2 - 24, 52, '#ffffff');
  centred(ctx, 'Press P to keep flying', width / 2, height / 2 + 32, 22, '#c8d8f0', 'normal');
}
