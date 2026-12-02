// Emberline GP — audio.js
// Every sound is synthesised with WebAudio — no audio files, no network.
// An engine hum that follows speed, a skid hiss when the tyres slide,
// countdown beeps, and a short fanfare at the finish.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidSource = null;
    this.skidGain = null;
    this.muted = false;
    this.started = false;
  }

  /** Create the audio graph on the first user gesture. */
  ensure() {
    if (this.started) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);

      // Engine: two detuned sawtooth oscillators through a low-pass filter.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const engineOsc2 = this.ctx.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 82;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      this.engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      engineOsc2.start();
      this.engineOsc2 = engineOsc2;

      // Skid: looped white noise through a band-pass, silent until sliding.
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = buffer;
      this.skidSource.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 0.8;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSource.connect(band);
      band.connect(this.skidGain);
      this.skidGain.connect(this.master);
      this.skidSource.start();

      this.started = true;
    } catch {
      this.ctx = null;
    }
  }

  /** Resume after a user gesture (browsers start suspended). */
  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /** Engine pitch and volume follow the car's speed and throttle. */
  setEngine(speed, topSpeed, throttle, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const ratio = Math.max(0, Math.min(1, Math.abs(speed) / topSpeed));
    const freq = 52 + ratio * 165 + (throttle > 0 ? 8 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5, t, 0.06);
    const vol = racing ? 0.05 + ratio * 0.075 : 0;
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : vol, t, 0.08);
  }

  /** Skid hiss follows how hard the tyres are sliding. */
  setSkid(amount) {
    if (!this.ctx || !this.skidGain) return;
    const t = this.ctx.currentTime;
    this.skidGain.gain.setTargetAtTime(this.muted ? 0 : amount * 0.12, t, 0.05);
  }

  /** A short beep at a frequency, for the countdown and the finish. */
  beep(freq, duration, when = 0, volume = 0.22) {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime + when;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(this.muted ? 0 : volume, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + duration + 0.05);
    } catch {
      // Sound is garnish; never let it break the race.
    }
  }

  /** Three low beeps and a high one: the start lights. */
  countdown() {
    this.beep(440, 0.16, 0, 0.2);
    this.beep(440, 0.16, 1, 0.2);
    this.beep(440, 0.16, 2, 0.2);
    this.beep(880, 0.5, 3, 0.26);
  }

  /** A rising four-note fanfare for the finish line. */
  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => this.beep(freq, 0.32, i * 0.13, 0.22));
  }

  /** A rising whoosh the moment the nitro opens. */
  nitroWhoosh() {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.4, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.setValueAtTime(500, t);
      band.frequency.exponentialRampToValueAtTime(3200, t + 0.35);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this.muted ? 0 : 0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      src.connect(band);
      band.connect(gain);
      gain.connect(this.master);
      src.start(t);
    } catch {
      // Sound is garnish; never let it break the race.
    }
  }

  /** A dull thud when two cars touch. */
  thud(strength) {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.min(0.3, 0.1 + strength * 0.3), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.16);
    } catch {
      // Sound is garnish; never let it break the race.
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
