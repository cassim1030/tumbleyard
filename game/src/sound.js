// Tiny synthesised sounds, no audio files: a thunk for impacts, a crack for a
// snapping beam, a chime for a goal. Everything is guarded so the game plays
// silently (and screenshotted) in a browser that has had no user gesture yet.

export function createSound() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }

  function noise(dur, gain) {
    if (!enabled) return;
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    try {
      const len = Math.floor(ac.sampleRate * dur);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      src.connect(g);
      g.connect(ac.destination);
      src.start();
    } catch { /* sound is decoration; never break the game */ }
  }

  return {
    unlock() { ensure(); },
    click() { tone(660, 0.05, 'square', 0.04); },
    thunk() { tone(120, 0.12, 'sine', 0.12, 55); },
    crack() { noise(0.09, 0.16); tone(220, 0.07, 'sawtooth', 0.05, 90); },
    boom() { noise(0.5, 0.3); tone(70, 0.5, 'sine', 0.22, 30); },
    chime() { tone(523, 0.18, 'sine', 0.1); setTimeout(() => tone(784, 0.3, 'sine', 0.1), 90); },
    setEnabled(v) { enabled = v; },
    isEnabled() { return enabled; },
  };
}
