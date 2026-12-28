// Synthesized Web Audio API sound effects for Pos Ronda Malam (no external MP3 files required)
import type { SoundboardEffect } from './types';

class RondaSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private activeLoops: number[] = [];
  private ambienceWanted = false;
  private ambienceVolume = 0.35;
  private ducked = false;
  private raining = false;
  private ambienceMasterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private ambienceSources: AudioBufferSourceNode[] = [];
  private cricketTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
    if (this.ambienceWanted && !this.muted) {
      this.startAmbience();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopLoops();
      this.teardownAmbienceNodes();
    } else if (this.ambienceWanted) {
      this.startAmbience();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setAmbienceVolume(vol: number): void {
    this.ambienceVolume = Math.max(0, Math.min(1, vol));
    if (this.ambienceMasterGain && this.ctx) {
      const target = this.ambienceVolume * (this.ducked ? 0.28 : 1.0);
      this.ambienceMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }
    if (this.ambienceVolume <= 0.001) {
      this.teardownAmbienceNodes();
    } else if (this.ambienceWanted && !this.muted && !this.ambienceMasterGain) {
      this.startAmbience();
    }
  }

  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    if (this.ambienceMasterGain && this.ctx) {
      const target = this.ambienceVolume * (this.ducked ? 0.28 : 1.0);
      this.ambienceMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, ducked ? 0.08 : 0.28);
    }
  }

  getAmbienceVolume(): number {
    return this.ambienceVolume;
  }

  setRaining(isRain: boolean): void {
    this.raining = isRain;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(isRain ? 0.22 : 0.0, this.ctx.currentTime, 0.45);
    }
    if (this.breezeGain && this.ctx) {
      this.breezeGain.gain.setTargetAtTime(isRain ? 0.03 : 0.055, this.ctx.currentTime, 0.45);
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 2.5): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Slightly softened pink-ish noise
      last = (last + 0.08 * white) / 1.08;
      data[i] = last * 2.2;
    }
    return buf;
  }

  private scheduleCricketChirp(): void {
    if (this.cricketTimer !== null) {
      window.clearTimeout(this.cricketTimer);
      this.cricketTimer = null;
    }
    if (!this.ambienceWanted || this.muted || this.ambienceVolume <= 0.001) return;

    const delay = this.raining ? 2400 + Math.random() * 2800 : 1200 + Math.random() * 1900;
    this.cricketTimer = window.setTimeout(() => {
      this.cricketTimer = null;
      if (!this.ambienceWanted || this.muted || !this.ambienceMasterGain || !this.ctx) return;
      if (this.ctx.state === 'running') {
        const ctx = this.ctx;
        const master = this.ambienceMasterGain;
        const now = ctx.currentTime;
        const pulses = 2 + Math.floor(Math.random() * 3);
        const freq = 3950 + Math.random() * 480;
        const vol = this.raining ? 0.014 : 0.026;
        for (let i = 0; i < pulses; i++) {
          const t = now + i * 0.075;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(vol, t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t);
          osc.stop(t + 0.06);
        }
      }
      this.scheduleCricketChirp();
    }, delay);
  }

  private teardownAmbienceNodes(): void {
    if (this.cricketTimer !== null) {
      window.clearTimeout(this.cricketTimer);
      this.cricketTimer = null;
    }
    for (const src of this.ambienceSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore stop errors
      }
    }
    this.ambienceSources = [];
    if (this.ambienceMasterGain) {
      try {
        this.ambienceMasterGain.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.ambienceMasterGain = null;
    }
    this.rainGain = null;
    this.breezeGain = null;
  }

  startAmbience(): void {
    this.ambienceWanted = true;
    if (this.muted || this.ambienceVolume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.ambienceMasterGain) {
      this.setRaining(this.raining);
      return;
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(
      this.ambienceVolume * (this.ducked ? 0.28 : 1.0),
      ctx.currentTime
    );
    master.connect(ctx.destination);
    this.ambienceMasterGain = master;

    // Gentle night breeze
    const breezeSrc = ctx.createBufferSource();
    breezeSrc.buffer = this.createNoiseBuffer(ctx, 3.0);
    breezeSrc.loop = true;
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.setValueAtTime(340, ctx.currentTime);
    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(this.raining ? 0.03 : 0.055, ctx.currentTime);
    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(master);
    breezeSrc.start();
    this.breezeGain = breezeGain;

    // Soft rain hiss (always looped, smoothly faded in/out)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.createNoiseBuffer(ctx, 2.5);
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.setValueAtTime(1450, ctx.currentTime);
    rainFilter.Q.setValueAtTime(0.6, ctx.currentTime);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(this.raining ? 0.22 : 0.0, ctx.currentTime);
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(master);
    rainSrc.start();
    this.rainGain = rainGain;

    this.ambienceSources = [breezeSrc, rainSrc];
    this.scheduleCricketChirp();
  }

  stopAmbience(): void {
    this.ambienceWanted = false;
    this.teardownAmbienceNodes();
  }

  stopLoops(): void {
    for (const id of this.activeLoops) {
      window.clearInterval(id);
    }
    this.activeLoops = [];
  }

  // Soft bamboo footsteps / spawn greeting chime
  playSpawn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = 420 + (Math.random() - 0.5) * 40;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // Tap layar / portal energy spark
  playLikeEnergy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.07, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.2);
    });
  }

  // Gate open bell when resident enters
  playGatePass(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, now);
    osc.frequency.exponentialRampToValueAtTime(1046, now + 0.1);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  // Funny snoring sound ("ngorok") for Pak Satpam Ngantuk
  playSnore(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    for (let i = 0; i < 2; i++) {
      const t = now + i * 1.15;
      const bufferSize = Math.floor(ctx.sampleRate * 0.65);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let s = 0; s < bufferSize; s++) {
        output[s] = (Math.random() * 2 - 1) * (1 - s / bufferSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(180, t);
      filter.frequency.linearRampToValueAtTime(110, t + 0.55);
      filter.Q.setValueAtTime(4.5, t);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(17, t);
      lfoGain.gain.setValueAtTime(45, t);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.62);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      lfo.start(t);
      noise.start(t);
      lfo.stop(t + 0.64);
      noise.stop(t + 0.64);
    }
  }

  // Coffee slurp & happy sigh
  playCoffee(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.34);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  // Hollow bamboo "kentongan" hit ("tung!")
  playKentonganHit(pitchMult = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    overtone.type = 'sine';
    const base = 315 * pitchMult;
    osc.frequency.setValueAtTime(base * 1.18, now);
    osc.frequency.exponentialRampToValueAtTime(base, now + 0.04);
    overtone.frequency.setValueAtTime(base * 2.12, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.21);
    overtone.stop(now + 0.21);
  }

  // Iconic "tek-tek" nasi goreng cart sound
  playTekTek(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scheduleHit = (offset: number, pitch: number) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(pitch, t);
      filter.Q.setValueAtTime(8, t);
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.045);
      gain.gain.setValueAtTime(0.19, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    };

    const pattern = [0, 0.22, 0.56, 0.78, 1.18, 1.4, 1.62];
    pattern.forEach((off, i) => {
      scheduleHit(off, i % 2 === 0 ? 1120 : 1480);
    });
  }

  // Fighting cats meow/screech
  playCatFight(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.28, 0.58].forEach((offset, idx) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const base = idx % 2 === 0 ? 780 : 940;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(base * 0.58, t + 0.22);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, t);
      filter.Q.setValueAtTime(3.2, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  // Spooky-cute pocong boing hop
  playPocongHop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.45, 0.9, 1.35].forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.11);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.25);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.29);
    });
  }

  // Razia Gabungan: Siren + frantic kentongan pattern
  playRaziaAlarm(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Police siren sweep (3 cycles)
    const sirenOsc = ctx.createOscillator();
    const sirenGain = ctx.createGain();
    sirenOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, now);

    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.7;
      sirenOsc.frequency.setValueAtTime(640, t);
      sirenOsc.frequency.linearRampToValueAtTime(1180, t + 0.34);
      sirenOsc.frequency.linearRampToValueAtTime(640, t + 0.68);
    }

    sirenGain.gain.setValueAtTime(0.09, now);
    sirenGain.gain.setValueAtTime(0.09, now + 2.5);
    sirenGain.gain.exponentialRampToValueAtTime(0.001, now + 2.85);
    sirenOsc.connect(filter);
    filter.connect(sirenGain);
    sirenGain.connect(ctx.destination);
    sirenOsc.start(now);
    sirenOsc.stop(now + 2.9);

    // Rapid kentongan warning hits
    const hitTimes = [0, 140, 280, 420, 720, 860, 1000, 1320, 1460];
    hitTimes.forEach((ms, idx) => {
      window.setTimeout(() => {
        this.playKentonganHit(idx % 2 === 0 ? 1 : 1.08);
      }, ms);
    });
  }

  // Crisp stamp thud when checking resident KTP
  playKtpStamp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.08);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  // Playful rooster squawk + double kentongan for Maling Ayam
  playMalingAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const base = i === 0 ? 520 : 610;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.65, t + 0.09);
      osc.frequency.exponentialRampToValueAtTime(base * 0.85, t + 0.18);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, t);
      filter.Q.setValueAtTime(2.8, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    });
    window.setTimeout(() => this.playKentonganHit(1.12), 180);
    window.setTimeout(() => this.playKentonganHit(1.24), 340);
  }

  // Raspy revving exhaust sweep for Motor Knalpot Brong
  playMotorBrong(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(78, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.42);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(192, now + 1.35);
    osc.frequency.exponentialRampToValueAtTime(72, now + 2.05);

    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(18, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(2.1, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.2);
    gain.gain.setValueAtTime(0.13, now + 1.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 2.12);
    osc.stop(now + 2.12);
  }

  // Bright celebratory chord arpeggio for 50-like milestone spotlight
  playMilestoneFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  // Rolling distant thunder after lightning flash
  playThunder(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 2.2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(75, now + 1.8);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 2.05);
  }

  // Trilled security guard whistle ("priiit!")
  playWhistle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2750, now);
    lfo.frequency.setValueAtTime(34, now);
    lfoGain.gain.setValueAtTime(240, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    gain.gain.setValueAtTime(0.11, now + 0.42);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    osc.connect(gain);
    gain.connect(ctx.destination);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.58);
    osc.stop(now + 0.58);
  }

  // Playful rhythmic chuckle ("hahaha!")
  playLaugh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.14, 0.28, 0.42].forEach((off, i) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const base = 360 - i * 24;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.38, t + 0.05);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.11);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  // Guard dog double bark ("guk! guk!")
  playDogBark(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.24].forEach((off, i) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      const base = i === 0 ? 340 : 385;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.58, t + 0.12);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620, t);
      filter.Q.setValueAtTime(2.0, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  // Brief patrol siren burst for soundboard
  playShortSiren(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.linearRampToValueAtTime(1180, now + 0.35);
    osc.frequency.linearRampToValueAtTime(620, now + 0.7);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  // Warm hollow drum "bedug sahur" thump + soft resonance
  playBedug(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pattern = [0, 0.34, 0.68, 1.12];
    pattern.forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = idx === 3 ? 98 : 88;
      osc.frequency.setValueAtTime(base * 1.45, t);
      osc.frequency.exponentialRampToValueAtTime(base, t + 0.08);
      osc.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.42);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(idx === 3 ? 0.34 : 0.28, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  // Stylized rooster crow ("kukuruyuk!") for dawn 04:30 - 05:05
  playRoosterCrow(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes: Array<[number, number, number, number]> = [
      [0.0, 0.14, 620, 790],
      [0.16, 0.14, 720, 910],
      [0.32, 0.16, 680, 960],
      [0.5, 0.62, 1020, 620],
    ];
    notes.forEach(([off, dur, f0, f1]) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, t);
      filter.Q.setValueAtTime(2.6, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.095, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  // Gentle morning bird chirps during dawn transition
  playMorningBirds(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.24, 0.62, 0.9].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = idx % 2 === 0 ? 2450 : 2880;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.32, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.13);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  // Soft sparkling sky firework pop
  playFireworksPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.65);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.45);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.52);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    og.gain.setValueAtTime(0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og);
    og.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playSoundboard(effect: SoundboardEffect): void {
    switch (effect) {
      case 'kentongan':
        this.playKentonganHit(1.0);
        window.setTimeout(() => this.playKentonganHit(1.08), 145);
        break;
      case 'peluit':
        this.playWhistle();
        break;
      case 'tawa':
        this.playLaugh();
        break;
      case 'sirine':
        this.playShortSiren();
        break;
      case 'gonggong':
        this.playDogBark();
        break;
      case 'guntur':
        this.playThunder();
        break;
      case 'bedug':
        this.playBedug();
        break;
      case 'kokok':
        this.playRoosterCrow();
        break;
      case 'dehem':
        this.playClearThroat();
        break;
      case 'tingting':
        this.playTingTing();
        break;
      case 'tektek':
        this.playTekTek();
        break;
      case 'tepuk':
        this.playApplause();
        break;
    }
  }

  // Playful Indonesian guard "ehem!" clear-throat reaction cue
  playClearThroat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.16].forEach((off, idx) => {
      const t = now + off;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(idx === 0 ? 155 : 190, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 132 : 165, t + 0.11);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(idx === 0 ? 520 : 660, t);
      filter.Q.setValueAtTime(2.6, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  // Iconic metallic "ting-ting!" spoon-on-bowl chime for Tukang Bakso
  playTingTing(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const offsets = [0, 0.24, 0.62, 0.86, 1.24];
    offsets.forEach((off, idx) => {
      const t = now + off;
      const freq = idx % 2 === 0 ? 2360 : 2720;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      overtone.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      overtone.frequency.setValueAtTime(freq * 2.02, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
      osc.connect(gain);
      overtone.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.24);
      overtone.stop(t + 0.24);
    });
  }

  // Short celebratory applause burst
  playApplause(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 9; i++) {
      const t = now + i * 0.095 + Math.random() * 0.03;
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 0.08);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 + Math.random() * 750, t);
      filter.Q.setValueAtTime(1.5, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.075);
    }
  }
  playBossRoar(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.65);
    osc2.frequency.setValueAtTime(92, now);
    osc2.frequency.exponentialRampToValueAtTime(38, now + 0.65);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + 0.65);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.74);
    osc2.stop(now + 0.74);
  }

  playBossHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }
}

export const soundEngine = new RondaSoundEngine();
