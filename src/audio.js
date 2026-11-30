// Cyberpunk WebAudio SFX Synthesizer (zero external asset dependencies)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.12, gain = 0.14, delay = 0 }) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.tone({ freq: 520, endFreq: 260, type: 'triangle', duration: 0.06, gain: 0.09 });
  }

  playRotate() {
    this.tone({ freq: 240, endFreq: 480, type: 'triangle', duration: 0.075, gain: 0.11 });
    this.tone({ freq: 720, endFreq: 620, type: 'sine', duration: 0.045, gain: 0.05, delay: 0.02 });
  }

  playConnect(count = 1) {
    const base = 440 + Math.min(count, 10) * 32;
    this.tone({ freq: base, endFreq: base * 1.25, type: 'sine', duration: 0.14, gain: 0.12 });
    this.tone({ freq: base * 1.5, type: 'triangle', duration: 0.12, gain: 0.07, delay: 0.04 });
  }

  playHint() {
    this.tone({ freq: 587.33, type: 'sine', duration: 0.12, gain: 0.12 });
    this.tone({ freq: 880, type: 'sine', duration: 0.18, gain: 0.13, delay: 0.08 });
    this.tone({ freq: 1174.66, type: 'triangle', duration: 0.22, gain: 0.09, delay: 0.16 });
  }

  playAdReward() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this.tone({ freq: f, type: 'triangle', duration: 0.16, gain: 0.12, delay: idx * 0.07 });
    });
  }

  playSurgeWin() {
    const arp = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    arp.forEach((f, idx) => {
      this.tone({ freq: f, type: 'sawtooth', duration: 0.22, gain: 0.075, delay: idx * 0.065 });
      this.tone({ freq: f * 2, type: 'sine', duration: 0.24, gain: 0.06, delay: idx * 0.065 });
    });
  }

  playTimeOut() {
    this.tone({ freq: 300, endFreq: 110, type: 'sawtooth', duration: 0.28, gain: 0.11 });
    this.tone({ freq: 210, endFreq: 75, type: 'sawtooth', duration: 0.35, gain: 0.11, delay: 0.2 });
  }
}

export const sound = new SoundEngine();
