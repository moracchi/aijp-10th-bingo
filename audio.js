/* ==========================================================================
   AIJP 10周年 グランドフィナーレ BINGOルーレット — Web Audio Synthesizer
   Zero external assets: procedural casino ticks, tension risers, pachinko
   "Kyuin!" chimes, brass fanfares, coin glints, and firework pops.
   ========================================================================== */

(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.compressor = null;
      this.noiseBuffer = null;
      this.enabled = true;
      this.tensionNodes = [];
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();

        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

        this.master = this.ctx.createGain();
        this.master.gain.setValueAtTime(this.enabled ? 0.78 : 0, this.ctx.currentTime);

        this.master.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        this._buildNoiseBuffer();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return Boolean(this.ctx);
    }

    _buildNoiseBuffer() {
      if (!this.ctx) return;
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.enabled ? 0.78 : 0, this.ctx.currentTime, 0.02);
      }
      if (!this.enabled) {
        this.stopTension();
      }
    }

    isEnabled() {
      return this.enabled;
    }

    _ready() {
      if (!this.enabled) return false;
      return this.unlock();
    }

    /* Warm golden harp chime on start screen entry */
    playOpeningChime() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.07;
        this._bellNote(freq, t, 0.65, 0.14);
      });
    }

    /* Ignition punch when starting a draw */
    playSpinStart() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      // Sub impact drop
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, now);
      sub.frequency.exponentialRampToValueAtTime(42, now + 0.24);
      subGain.gain.setValueAtTime(0.45, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      sub.connect(subGain);
      subGain.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.3);

      // Rising sparkle sweep
      const sweep = this.ctx.createOscillator();
      const sweepGain = this.ctx.createGain();
      sweep.type = 'triangle';
      sweep.frequency.setValueAtTime(320, now);
      sweep.frequency.exponentialRampToValueAtTime(1320, now + 0.26);
      sweepGain.gain.setValueAtTime(0.18, now);
      sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      sweep.connect(sweepGain);
      sweepGain.connect(this.master);
      sweep.start(now);
      sweep.stop(now + 0.32);

      // Crisp whoosh noise
      this._noiseBurst(now, 0.22, 600, 2600, 0.16);
    }

    /* Crisp casino roulette peg click */
    playTick(progress, tier) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const p = Math.max(0, Math.min(1, progress || 0));

      // Climb pitch with suspense
      const baseFreq = tier === 'rainbow' ? 680 : tier === 'crimson' ? 590 : 510;
      const freq = baseFreq + p * 540;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.042);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.05);

      // Short wooden/metallic click transient
      this._noiseBurst(now, 0.022, 1800 + p * 1400, 3200, 0.14);
    }

    /* Rising suspense jet + snare/timpani swell */
    playTensionSwell(durationSec, tier) {
      if (!this._ready()) return;
      this.stopTension();
      const now = this.ctx.currentTime;
      const dur = Math.max(0.6, durationSec);

      // Filtered noise riser
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(3.2, now);
        filter.frequency.setValueAtTime(280, now);
        filter.frequency.exponentialRampToValueAtTime(tier === 'rainbow' ? 3800 : 2600, now + dur);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.16, now + dur * 0.88);
        gain.gain.linearRampToValueAtTime(0.001, now + dur);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        src.start(now);
        src.stop(now + dur + 0.05);
        this.tensionNodes.push({ src, gain });
      }

      // Rising harmonic synth drone
      const drone = this.ctx.createOscillator();
      const droneFilter = this.ctx.createBiquadFilter();
      const droneGain = this.ctx.createGain();

      drone.type = 'sawtooth';
      const startFreq = tier === 'crimson' ? 146.83 : tier === 'rainbow' ? 196.0 : 130.81;
      drone.frequency.setValueAtTime(startFreq, now);
      drone.frequency.exponentialRampToValueAtTime(startFreq * 2.0, now + dur);

      droneFilter.type = 'lowpass';
      droneFilter.frequency.setValueAtTime(420, now);
      droneFilter.frequency.exponentialRampToValueAtTime(2200, now + dur);

      droneGain.gain.setValueAtTime(0.001, now);
      droneGain.gain.linearRampToValueAtTime(0.11, now + dur * 0.85);
      droneGain.gain.linearRampToValueAtTime(0.001, now + dur);

      drone.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(this.master);
      drone.start(now);
      drone.stop(now + dur + 0.05);
      this.tensionNodes.push({ src: drone, gain: droneGain });
    }

    stopTension() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.tensionNodes.forEach(({ src, gain }) => {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0.0001, now, 0.015);
          src.stop(now + 0.06);
        } catch (_) {}
      });
      this.tensionNodes = [];
    }

    /* Celebratory Pachinko-style "Kyuin! Kyuin!" sparkle alert */
    playKyuin(isDouble) {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const strikes = isDouble ? [0, 0.19] : [0];

      strikes.forEach((offset, idx) => {
        const t = now + offset;
        const base = idx === 0 ? 1180 : 1480;

        // Primary bright chirp
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc1.type = 'sine';
        osc2.type = 'triangle';

        osc1.frequency.setValueAtTime(base, t);
        osc1.frequency.exponentialRampToValueAtTime(base * 2.35, t + 0.09);
        osc1.frequency.exponentialRampToValueAtTime(base * 1.9, t + 0.24);

        osc2.frequency.setValueAtTime(base * 1.5, t);
        osc2.frequency.exponentialRampToValueAtTime(base * 3.1, t + 0.1);
        osc2.frequency.exponentialRampToValueAtTime(base * 2.5, t + 0.24);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.26, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.master);

        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + 0.36);
        osc2.stop(t + 0.36);
      });
    }

    /* High-voltage snap for Zudon slide-stop tease */
    playSlipZap() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1900, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(2400, now + 0.16);

      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.2);

      this._noiseBurst(now, 0.12, 2400, 5000, 0.22);
    }

    /* Triumphant Reveal Fanfare scaled by Excitement Tier */
    playRevealFanfare(tier) {
      if (!this._ready()) return;
      this.stopTension();
      const now = this.ctx.currentTime;

      // 1. Massive low-end Impact Boom
      const boom = this.ctx.createOscillator();
      const boomGain = this.ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(tier === 'rainbow' ? 160 : 130, now);
      boom.frequency.exponentialRampToValueAtTime(34, now + 0.42);
      boomGain.gain.setValueAtTime(tier === 'rainbow' ? 0.65 : 0.52, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      boom.connect(boomGain);
      boomGain.connect(this.master);
      boom.start(now);
      boom.stop(now + 0.55);

      // Crash shimmer noise
      this._noiseBurst(now, 0.55, 1400, 7200, 0.24);

      if (tier === 'rainbow') {
        // Grand 10th Anniversary Symphony Fanfare!
        const melody = [
          { f: 523.25, t: 0.0, d: 0.18 },  // C5
          { f: 659.25, t: 0.11, d: 0.18 }, // E5
          { f: 783.99, t: 0.22, d: 0.18 }, // G5
          { f: 1046.5, t: 0.34, d: 0.95 }, // C6!
          { f: 1174.66, t: 0.52, d: 0.2 }, // D6
          { f: 1318.51, t: 0.68, d: 1.1 }, // E6!!
        ];
        melody.forEach((n) => this._brassNote(n.f, now + n.t, n.d, 0.17));

        // Lush warm major-9 chord backing
        [261.63, 329.63, 392.0, 493.88, 587.33].forEach((freq) => {
          this._brassNote(freq, now + 0.34, 1.4, 0.075);
        });

        // Coin & diamond cascade chimes
        const sparkles = [1568, 1760, 2093, 2349, 2637, 3136, 2637, 3136];
        sparkles.forEach((f, idx) => {
          this._bellNote(f, now + 0.4 + idx * 0.075, 0.55, 0.1);
        });
      } else if (tier === 'crimson') {
        // Fiery heroic D-major fanfare!
        const melody = [
          { f: 440.0, t: 0.0, d: 0.14 },   // A4
          { f: 587.33, t: 0.1, d: 0.16 },  // D5
          { f: 739.99, t: 0.2, d: 0.16 },  // F#5
          { f: 880.0, t: 0.31, d: 0.85 },  // A5
          { f: 1174.66, t: 0.44, d: 0.95 } // D6
        ];
        melody.forEach((n) => this._brassNote(n.f, now + n.t, n.d, 0.16));

        [293.66, 369.99, 440.0, 587.33].forEach((freq) => {
          this._brassNote(freq, now + 0.3, 1.15, 0.07);
        });

        [1480, 1760, 2349, 2960].forEach((f, idx) => {
          this._bellNote(f, now + 0.35 + idx * 0.07, 0.5, 0.1);
        });
      } else {
        // Golden Gala Fanfare (bright C-major9 sparkle)
        [261.63, 329.63, 392.0, 523.25].forEach((freq) => {
          this._brassNote(freq, now, 0.82, 0.1);
        });

        const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        arp.forEach((f, idx) => {
          this._bellNote(f, now + 0.04 + idx * 0.065, 0.65, 0.13);
        });
      }
    }

    /* Distant celebratory firework burst */
    playFireworkPop() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;

      const thump = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(115 + Math.random() * 40, now);
      thump.frequency.exponentialRampToValueAtTime(38, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      thump.connect(gain);
      gain.connect(this.master);
      thump.start(now);
      thump.stop(now + 0.22);

      // Crackle sparkle tail
      this._noiseBurst(now + 0.02, 0.24, 1800, 6200, 0.09);
    }

    /* Grand Finale Complete Chord when all numbers finish */
    playAllComplete() {
      if (!this._ready()) return;
      const now = this.ctx.currentTime;
      const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
      chord.forEach((f, i) => {
        this._brassNote(f, now + i * 0.06, 2.1, 0.09);
        this._bellNote(f * 2, now + 0.15 + i * 0.08, 1.4, 0.08);
      });
    }

    /* Internal synthesis helpers */
    _brassNote(freq, startTime, duration, volume) {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 1.005, startTime); // subtle warm detune

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 1.6, startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.min(7200, freq * 6.5), startTime + 0.06);
      filter.frequency.exponentialRampToValueAtTime(freq * 2.4, startTime + duration);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
      gain.gain.setValueAtTime(volume * 0.82, startTime + Math.min(0.14, duration * 0.5));
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.05);
      osc2.stop(startTime + duration + 0.05);
    }

    _bellNote(freq, startTime, duration, volume) {
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      overtone.frequency.setValueAtTime(freq * 2, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      const ovGain = this.ctx.createGain();
      ovGain.gain.setValueAtTime(volume * 0.25, startTime);
      ovGain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration * 0.55);

      osc.connect(gain);
      overtone.connect(ovGain);
      ovGain.connect(this.master);
      gain.connect(this.master);

      osc.start(startTime);
      overtone.start(startTime);
      osc.stop(startTime + duration + 0.04);
      overtone.stop(startTime + duration + 0.04);
    }

    _noiseBurst(startTime, duration, lowFreq, highFreq, volume) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((lowFreq + highFreq) * 0.5, startTime);
      filter.Q.setValueAtTime(1.1, startTime);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);

      src.start(startTime);
      src.stop(startTime + duration + 0.03);
    }
  }

  global.SoundEngine = SoundEngine;
})(window);
