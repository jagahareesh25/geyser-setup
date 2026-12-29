(function (global) {
  "use strict";

  const App = (global.GeyserApp = global.GeyserApp || {});
  const MUSIC_NOTES = [293.66, 369.99, 440, 369.99, 329.63, 440, 493.88, 440];

  /**
   * Minimal procedural Web Audio synthesizer.
   * Requires zero external assets and silently degrades if audio is unavailable.
   */
  class AudioSystem {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.unlocked = false;
      this.musicBus = null;
      this.ambientSources = [];
      this.musicStepTimer = 0;
      this.musicStep = 0;
      this.steamWarningCooldown = 0;
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === "suspended") this._resume();
        else this._startAmbientAudio();
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.unlocked = true;
        this._resume();
      } catch {
        this.ctx = null;
      }
    }

    _resume() {
      if (!this.ctx) return;
      try {
        const resumed = this.ctx.state === "suspended"
          ? this.ctx.resume()
          : Promise.resolve();
        resumed.then(() => this._startAmbientAudio()).catch(() => {});
      } catch {
        // Audio remains unavailable if the browser blocks resuming its context.
      }
    }

    _startAmbientAudio() {
      if (!this.ctx || this.ctx.state !== "running" || this.musicBus) return;
      const now = this.ctx.currentTime;
      const bus = this.ctx.createGain();
      bus.gain.setValueAtTime(this.muted ? 0 : 0.18, now);
      bus.connect(this.ctx.destination);
      this.musicBus = bus;

      for (const voice of [
        { frequency: 73.42, volume: 0.07, type: "sine" },
        { frequency: 110, volume: 0.035, type: "triangle" },
      ]) {
        const oscillator = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        oscillator.type = voice.type;
        oscillator.frequency.value = voice.frequency;
        gain.gain.value = voice.volume;
        oscillator.connect(gain);
        gain.connect(bus);
        oscillator.start(now);
        this.ambientSources.push(oscillator);
      }

      const noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseData.length; i++) {
        noiseData[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 620;
      const noiseGain = this.ctx.createGain();
      noiseGain.gain.value = 0.025;
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(bus);
      noise.start(now);
      this.ambientSources.push(noise);
    }

    _setAmbientVolume() {
      if (!this.ctx || !this.musicBus) return;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(this.muted ? 0 : 0.18, now, 0.08);
    }

    _playMusicNote(frequency, volume) {
      if (!this.ctx || !this.musicBus || this.muted) return;
      const now = this.ctx.currentTime;
      const oscillator = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      oscillator.connect(gain);
      gain.connect(this.musicBus);
      oscillator.start(now);
      oscillator.stop(now + 0.74);
    }

    update(dt) {
      this.steamWarningCooldown = Math.max(0, this.steamWarningCooldown - dt);
      if (!this.musicBus || this.muted || !this.ctx || this.ctx.state !== "running") return;

      this.musicStepTimer -= dt;
      if (this.musicStepTimer <= 0) {
        this._playMusicNote(MUSIC_NOTES[this.musicStep], this.musicStep % 4 === 0 ? 0.07 : 0.045);
        this.musicStep = (this.musicStep + 1) % MUSIC_NOTES.length;
        this.musicStepTimer = 0.82;
      }
    }

    destroy() {
      for (const source of this.ambientSources) {
        try {
          source.stop();
        } catch {
          // A source may already have stopped as the context is closing.
        }
      }
      this.ambientSources.length = 0;
      if (this.ctx && this.ctx.state !== "closed") {
        this.ctx.close().catch(() => {});
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this._setAmbientVolume();
    }

    toggleMute() {
      this.muted = !this.muted;
      this._setAmbientVolume();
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

    playSteamWarning(polarityId) {
      if (this.steamWarningCooldown > 0) return;
      this.steamWarningCooldown = 0.85;
      this._noiseBurst(0.2, 0.022, polarityId === 0 ? 1450 : 900);
      this._tone(polarityId === 0 ? 320 : 250, 190, 0.26, "sine", 0.022);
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
