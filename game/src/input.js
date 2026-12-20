// Aurora Reef Run — keyboard and mouse input. Keys give crisp control; the
// mouse steers by offset from screen centre once it has moved, so a pilot can
// fly either way (the bounty asks for keyboard and mouse).

export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (!event.repeat) {
      if (key === 'enter') hooks.onConfirm();
      if (key === 'c') hooks.onCamera();
      if (key === 'p') hooks.onPause();
      if (key === 'm') hooks.onMute();
    }
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (event) => {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (event.clientY / window.innerHeight) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true;
    hooks.onConfirm();
    void event;
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });

  const held = (...names) => names.some((name) => keys.has(name));

  /** Current control deflections for stepFlight. */
  function read() {
    let pitch = 0, roll = 0;
    if (held('w', 'arrowup')) pitch += 1;
    if (held('s', 'arrowdown')) pitch -= 1;
    if (held('d', 'arrowright')) roll += 1;
    if (held('a', 'arrowleft')) roll -= 1;
    if (mouse.active && pitch === 0 && roll === 0) {
      // Dead zone in the middle so the plane flies straight hands-off.
      const dead = (v) => (Math.abs(v) < 0.14 ? 0 : (v - Math.sign(v) * 0.14) / 0.86);
      roll = dead(mouse.x) * 0.95;
      pitch = -dead(mouse.y) * 0.9;
    }
    let throttleDelta = 0;
    if (held('shift', 'r')) throttleDelta += 1;
    if (held('control', 'f')) throttleDelta -= 1;
    if (mouse.down) throttleDelta += 0.7;
    return { pitch, roll, throttleDelta, brake: held(' ') };
  }

  return { read };
}
