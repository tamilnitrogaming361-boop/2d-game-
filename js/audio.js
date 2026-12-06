/**
 * audio.js
 * Self-contained Web Audio API sound synthesizer for Tennis Angle.
 * Zero external audio files required.
 */
(function (global) {
  'use strict';

  const TA = (global.TennisAngle = global.TennisAngle || {});

  class SoundEngine {
    constructor(config) {
      this.config = config;
      this.ctx = null;
      this.muted = false;
      this._loadMutePref();
    }

    _loadMutePref() {
      try {
        const saved = global.localStorage.getItem(this.config.STORAGE_KEY_MUTED);
        this.muted = saved === 'true';
      } catch (_err) {
        this.muted = false;
      }
    }

    _saveMutePref() {
      try {
        global.localStorage.setItem(this.config.STORAGE_KEY_MUTED, String(this.muted));
      } catch (_err) {
        // Ignore storage errors in restricted environments
      }
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      this._saveMutePref();
      return this.muted;
    }

    isMuted() {
      return this.muted;
    }

    _canPlay() {
      if (this.muted) return false;
      if (!this.ctx) this.unlock();
      return Boolean(this.ctx && this.ctx.state !== 'closed');
    }

    _playNoiseBurst(duration, filterFreq, q, gainPeak, startTime) {
      const ctx = this.ctx;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.45));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, startTime);
      filter.Q.setValueAtTime(q, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainPeak, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      noise.start(startTime);
      noise.stop(startTime + duration);
    }

    playServe() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(250, now);
      osc.frequency.exponentialRampToValueAtTime(88, now + 0.11);

      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);

      this._playNoiseBurst(0.07, 1300, 1.4, 0.15, now);
    }

    playBounce(intensity = 1) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const vol = Math.min(0.28, Math.max(0.07, 0.18 * intensity));

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.085);

      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);

      this._playNoiseBurst(0.04, 720, 1.8, vol * 0.45, now);
    }

    playHit(isSwing, isSweetSpot) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;

      // String impact transient
      const baseFreq = isSweetSpot ? 440 : isSwing ? 360 : 285;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.11);

      gain.gain.setValueAtTime(isSwing ? 0.28 : 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);

      // Taut string snap noise
      this._playNoiseBurst(0.065, isSweetSpot ? 1950 : 1450, 2.2, isSwing ? 0.24 : 0.14, now);

      // Extra harmonic chime for sweet-spot swing
      if (isSweetSpot) {
        const ping = this.ctx.createOscillator();
        const pingGain = this.ctx.createGain();
        ping.type = 'sine';
        ping.frequency.setValueAtTime(880, now);
        ping.frequency.exponentialRampToValueAtTime(1120, now + 0.09);
        pingGain.gain.setValueAtTime(0.09, now);
        pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        ping.connect(pingGain);
        pingGain.connect(this.ctx.destination);
        ping.start(now);
        ping.stop(now + 0.12);
      }
    }

    playNet() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);

      this._playNoiseBurst(0.09, 520, 1.1, 0.14, now);
    }

    playScore() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.06;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    }

    playMiss() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.24);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, now);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    playLevelClear() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.085;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.25);
      });
    }

    playGameOver() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const notes = [392.0, 329.63, 261.63];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.14;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.29);
      });
    }
  }

  TA.SoundEngine = SoundEngine;
})(window);
