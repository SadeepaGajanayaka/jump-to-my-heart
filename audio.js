/**
 * Joyful Kawaii Platformer Audio Engine (Web Audio API)
 * Crisp bouncy jump SFX, ascending combo heart chimes, spring BOINGs,
 * cheerful chiptune-musicbox BGM loop, and reunion victory fanfare!
 */
(function () {
  class KawaiiAudio {
    constructor() {
      this.ctx = null;
      this.sfxEnabled = true;
      this.musicEnabled = true;
      this.bgmTimer = null;
      this.bgmStep = 0;
      // Sweet upbeat pastel melody (C major / G major bouncy lullaby-pop)
      this.melody = [
        523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 0,
        587.33, 698.46, 880.0, 783.99, 659.25, 587.33, 523.25, 0,
        523.25, 659.25, 783.99, 1046.5, 987.77, 880.0, 783.99, 659.25,
        698.46, 659.25, 587.33, 659.25, 523.25, 0, 523.25, 0,
      ];
      this.bass = [
        261.63, 0, 329.63, 0, 220.0, 0, 261.63, 0,
        293.66, 0, 349.23, 0, 196.0, 0, 246.94, 0,
        261.63, 0, 329.63, 0, 220.0, 0, 329.63, 0,
        174.61, 0, 196.0, 0, 261.63, 0, 261.63, 0,
      ];
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.startBGM();
    }

    toggleMusic() {
      this.musicEnabled = !this.musicEnabled;
      return this.musicEnabled;
    }

    toggleSFX() {
      this.sfxEnabled = !this.sfxEnabled;
      return this.sfxEnabled;
    }

    tone(freq, { dur = 0.2, gain = 0.08, delay = 0, type = "triangle", endFreq = null } = {}) {
      if (!this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(gain, now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    playJump() {
      if (!this.sfxEnabled) return;
      this.init();
      this.tone(330, { dur: 0.14, gain: 0.09, type: "sine", endFreq: 660 });
    }

    playDoubleJump() {
      if (!this.sfxEnabled) return;
      this.init();
      this.tone(520, { dur: 0.12, gain: 0.08, type: "triangle", endFreq: 880 });
      this.tone(780, { dur: 0.16, gain: 0.06, delay: 0.05, type: "sine", endFreq: 1175 });
    }

    playSpring() {
      if (!this.sfxEnabled) return;
      this.init();
      this.tone(240, { dur: 0.24, gain: 0.11, type: "sine", endFreq: 960 });
      this.tone(523.25, { dur: 0.18, gain: 0.06, delay: 0.08, type: "triangle", endFreq: 1046.5 });
    }

    playHeart(combo = 1) {
      if (!this.sfxEnabled) return;
      this.init();
      const semitones = Math.min(combo - 1, 10);
      const base = 587.33 * Math.pow(2, semitones / 12);
      this.tone(base, { dur: 0.14, gain: 0.08, type: "triangle" });
      this.tone(base * 1.5, { dur: 0.2, gain: 0.06, delay: 0.055, type: "sine" });
    }

    playBopCloud() {
      if (!this.sfxEnabled) return;
      this.init();
      this.tone(260, { dur: 0.09, gain: 0.1, type: "sine", endFreq: 520 });
      this.tone(659.25, { dur: 0.16, gain: 0.08, delay: 0.06, type: "triangle" });
      this.tone(987.77, { dur: 0.22, gain: 0.07, delay: 0.12, type: "sine" });
    }

    playGoldenLetter() {
      if (!this.sfxEnabled) return;
      this.init();
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => {
        this.tone(n, { dur: 0.36, gain: 0.085, delay: i * 0.07, type: "triangle" });
      });
    }

    playCheckpoint() {
      if (!this.sfxEnabled) return;
      this.init();
      [523.25, 659.25, 783.99].forEach((n, i) => {
        this.tone(n, { dur: 0.24, gain: 0.075, delay: i * 0.08, type: "triangle" });
      });
    }

    playBubbleRescue() {
      if (!this.sfxEnabled) return;
      this.init();
      this.tone(440, { dur: 0.18, gain: 0.07, type: "sine", endFreq: 310 });
      this.tone(360, { dur: 0.22, gain: 0.06, delay: 0.1, type: "sine", endFreq: 540 });
    }

    playLevelClear() {
      if (!this.sfxEnabled) return;
      this.init();
      const jingle = [
        { f: 523.25, d: 0.14, t: 0 },
        { f: 659.25, d: 0.14, t: 0.11 },
        { f: 783.99, d: 0.14, t: 0.22 },
        { f: 1046.5, d: 0.42, t: 0.34 },
        { f: 880.0, d: 0.16, t: 0.56 },
        { f: 1046.5, d: 0.55, t: 0.72 },
      ];
      jingle.forEach((n) => this.tone(n.f, { dur: n.d, gain: 0.09, delay: n.t, type: "triangle" }));
    }

    playHugFinale() {
      if (!this.sfxEnabled) return;
      this.init();
      const notes = [
        { f: 523.25, t: 0.0, d: 0.22 },
        { f: 659.25, t: 0.14, d: 0.22 },
        { f: 783.99, t: 0.28, d: 0.25 },
        { f: 1046.5, t: 0.44, d: 0.45 },
        { f: 987.77, t: 0.74, d: 0.2 },
        { f: 1046.5, t: 0.92, d: 0.22 },
        { f: 1318.5, t: 1.12, d: 0.75 },
        { f: 1567.98, t: 1.32, d: 0.85 },
      ];
      notes.forEach((n) => this.tone(n.f, { dur: n.d, gain: 0.085, delay: n.t, type: "triangle" }));
    }

    startBGM() {
      if (this.bgmTimer) return;
      const stepMs = 240;
      this.bgmTimer = window.setInterval(() => {
        if (!this.musicEnabled || !this.ctx || this.ctx.state !== "running" || document.hidden) return;
        const idx = this.bgmStep % this.melody.length;
        const m = this.melody[idx];
        const b = this.bass[idx];
        if (m) this.tone(m, { dur: 0.24, gain: 0.026, type: "sine" });
        if (b) this.tone(b, { dur: 0.3, gain: 0.02, type: "triangle" });
        this.bgmStep++;
      }, stepMs);
    }
  }

  window.KawaiiAudio = new KawaiiAudio();
})();

