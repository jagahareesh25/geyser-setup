(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});

  /**
   * Minimal procedural Web Audio synthesizer.
   * Requires zero external assets and silently degrades if audio is unavailable.
   */
  class AudioSystem {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.unlocked = false;
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.unlocked = true;
      } catch {
        this.ctx = null;
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _canPlay() {
      return Boolean(!this.muted && this.ctx && this.ctx.state === "running");
    }

    _tone(freqStart, freqEnd, duration, type, volume, delay = 0) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    _noiseBurst(duration, volume, filterFreq = 900) {
      if (!this._canPlay()) return;
      const sampleCount = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = filterFreq;
      filter.Q.value = 1.2;

      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start(now);
      source.stop(now + duration + 0.02);
    }

    playFlip(polarityId) {
      if (polarityId === 0) {
        this._tone(420, 680, 0.09, "triangle", 0.09);
      } else {
        this._tone(560, 390, 0.09, "triangle", 0.09);
      }
    }

    playPrism(combo) {
      const base = 520 + Math.min(combo, 8) * 55;
      this._tone(base, base * 1.25, 0.12, "sine", 0.09);
      this._tone(base * 1.5, base * 1.8, 0.16, "triangle", 0.06, 0.05);
    }

    playRefractTick(combo) {
      const base = 360 + Math.min(combo, 8) * 32;
      this._tone(base, base * 1.15, 0.06, "sine", 0.032);
    }

    playErupt(polarityId) {
      this._noiseBurst(0.28, 0.05, polarityId === 0 ? 1150 : 720);
      this._tone(polarityId === 0 ? 140 : 110, 65, 0.24, "sawtooth", 0.028);
    }

    playHit() {
      this._noiseBurst(0.22, 0.11, 320);
      this._tone(190, 52, 0.24, "sawtooth", 0.11);
    }

    playHarmonicBurst() {
      this._tone(330, 660, 0.24, "sine", 0.1, 0);
      this._tone(440, 880, 0.28, "triangle", 0.09, 0.06);
      this._tone(554.37, 1108.73, 0.34, "sine", 0.09, 0.12);
    }

    playStart() {
      this._tone(330, 495, 0.14, "triangle", 0.08, 0);
      this._tone(495, 660, 0.18, "triangle", 0.08, 0.08);
    }

    playGameOver() {
      this._tone(340, 210, 0.26, "triangle", 0.09, 0);
      this._tone(230, 120, 0.38, "sawtooth", 0.07, 0.14);
    }
  }

  App.AudioSystem = AudioSystem;
})(window);
