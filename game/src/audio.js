// Aurora Reef Run — generated sound, no files: a puttering engine whose pitch
// follows the throttle, a bright chime for each ring, a soft thud for a crash
// and a little fanfare for the landing. Starts on the first user gesture.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function tone(freq, start, length, type = 'sine', volume = 0.16) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + start;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  return {
    unlock() { ensure(); },
    setMuted(value) {
      muted = value;
      if (engineGain && ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    engine(throttle, speed, flying) {
      if (!ctx || !engineOsc) return;
      const rpm = 55 + throttle * 95 + speed * 0.25;
      engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(muted || !flying ? 0 : 0.028 + throttle * 0.05, ctx.currentTime, 0.12);
    },
    ring() { tone(880, 0, 0.35); tone(1318, 0.09, 0.45); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.55, 'triangle', 0.2)); },
    crash() { tone(90, 0, 0.7, 'triangle', 0.3); tone(55, 0.05, 0.9, 'sine', 0.32); },
  };
}
