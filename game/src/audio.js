// Synthesized sound for Ember Circuit: no audio files, everything is built
// with the Web Audio API — a two-oscillator engine whose pitch follows the
// car's speed, a filtered noise burst for skids, and short blips for the
// countdown, lap chimes and the finish fanfare.

export class RaceAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
    this.started = false;
  }

  /** Must be called from a user gesture at least once. */
  ensure() {
    if (this.started) {
      if (this.context && this.context.state === 'suspended') this.context.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.context = new Ctx();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.context.destination);

      this.engineOsc1 = this.context.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 55;
      this.engineOsc2 = this.context.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 82;
      this.engineGain = this.context.createGain();
      this.engineGain.gain.value = 0;
      const engineFilter = this.context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      this.engineOsc1.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // Skid: looped white noise through a band-pass filter.
      const noiseLen = this.context.sampleRate;
      const buffer = this.context.createBuffer(1, noiseLen, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const skidFilter = this.context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidFilter.Q.value = 1.2;
      this.skidGain = this.context.createGain();
      this.skidGain.gain.value = 0;
      noise.connect(skidFilter);
      skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.master);
      noise.start();
      this.started = true;
    } catch (err) {
      // Audio is decoration: a browser without it still plays silently.
      this.started = false;
    }
  }

  /** Continuous engine + skid levels from the player's car, each frame. */
  updateEngine(speedRatio, slip, racing) {
    if (!this.started || !this.context) return;
    const t = this.context.currentTime;
    const freq = 52 + speedRatio * 165;
    this.engineOsc1.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.494, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.075 : 0.0, t, 0.08);
    this.skidGain.gain.setTargetAtTime(Math.max(0, slip - 0.5) * 0.22, t, 0.05);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.context.currentTime, 0.02);
    }
    return this.muted;
  }

  blip(frequency, duration, volume = 0.18, type = 'sine') {
    if (!this.started || !this.context) return;
    const t = this.context.currentTime;
    const osc = this.context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration);
  }

  countdownBeep(final) {
    this.blip(final ? 880 : 440, final ? 0.5 : 0.18, 0.22, 'square');
  }

  lapChime() {
    this.blip(660, 0.16, 0.2);
    setTimeout(() => this.blip(990, 0.28, 0.2), 130);
  }

  finishFanfare() {
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => this.blip(freq, 0.35, 0.22, 'triangle'), i * 140);
    });
  }
}
