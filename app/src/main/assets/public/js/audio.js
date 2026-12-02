// ============================================================================
// audio.js — Procedural Web Audio Synthesizer (Engine, Weapons, Sirens, Weather)
// ============================================================================

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.65;
    this.engOsc = null;
    this.engGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.rainGain = null;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);

    // Continuous Vehicle Engine Oscillator
    this.engOsc = this.ctx.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engOsc.frequency.value = 55;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;
    this.engGain = this.ctx.createGain();
    this.engGain.gain.value = 0;
    this.engOsc.connect(lp);
    lp.connect(this.engGain);
    this.engGain.connect(this.master);
    this.engOsc.start();

    // Police Siren Oscillator
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 680;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.sirenOsc.start();

    // Rain Noise
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = buf;
    rainSrc.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1200;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(bp);
    bp.connect(this.rainGain);
    this.rainGain.connect(this.master);
    rainSrc.start();

    this.initialized = true;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  updateContinuous(inVehicle, speedRatio, gear, sirenActive, rainAmt, time) {
    if (!this.initialized) return;
    const t = this.ctx.currentTime;
    if (inVehicle) {
      const freq = 48 + speedRatio * 130 + (gear || 1) * 8;
      this.engOsc.frequency.setTargetAtTime(freq, t, 0.05);
      this.engGain.gain.setTargetAtTime(0.08 + speedRatio * 0.1, t, 0.08);
    } else {
      this.engGain.gain.setTargetAtTime(0, t, 0.08);
    }

    if (sirenActive) {
      const wail = 620 + Math.sin(time * 5.2) * 240;
      this.sirenOsc.frequency.setTargetAtTime(wail, t, 0.03);
      this.sirenGain.gain.setTargetAtTime(0.075, t, 0.08);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, t, 0.08);
    }

    this.rainGain.gain.setTargetAtTime(rainAmt * 0.09, t, 0.2);
  }

  playGunshot(kind) {
    if (!this.initialized) return;
    const t = this.ctx.currentTime;
    const dur = kind === 'shotgun' || kind === 'sniper' ? 0.28 : 0.14;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = kind === 'shotgun' ? 950 : kind === 'sniper' ? 1400 : 2100;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kind === 'smg' ? 0.22 : 0.34, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  playExplosion() {
    if (!this.initialized) return;
    const t = this.ctx.currentTime;
    const dur = 0.7;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.3));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(75, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  playTone(freq, dur = 0.14, type = 'sine', gain = 0.18) {
    if (!this.initialized) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur);
  }

  playCash() {
    this.playTone(880, 0.09, 'triangle', 0.18);
    setTimeout(() => this.playTone(1320, 0.15, 'triangle', 0.18), 70);
  }

  playMissionComplete() {
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.22, 'triangle', 0.2), idx * 110);
    });
  }
}
