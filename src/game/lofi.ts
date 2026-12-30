// Lightweight procedural Web Audio Lo-Fi Chillhop Radio (zero external MP3s, works 100% offline)

export interface LofiTrack {
  id: string;
  title: string;
  vibe: string;
  bpm: number;
  swing: number; // 0..0.35 subtle hip-hop swing on off-beat 8ths
  rootMidi: number; // reference key center
  chords: number[][]; // 4 bars of MIDI note voicings
  bass: number[]; // root MIDI per bar
  scale: number[]; // semitone offsets for sparse top melody
  rainLevel: number; // gentle ambience bed (0..1)
  crackleLevel: number; // vinyl dust level (0..1)
  filterCutoff: number; // warm tape low-pass Hz
}

export const LOFI_TRACKS: LofiTrack[] = [
  {
    id: 'sunset-blvd',
    title: 'Sunset Boulevard',
    vibe: 'Warm Rhodes · Golden Hour',
    bpm: 72,
    swing: 0.14,
    rootMidi: 60,
    chords: [
      [53, 57, 60, 64, 67], // Fmaj9
      [52, 55, 59, 62, 66], // Em9
      [50, 53, 57, 60, 64], // Dm9
      [48, 52, 55, 59, 62], // Cmaj9
    ],
    bass: [41, 40, 38, 36],
    scale: [0, 2, 4, 7, 9, 11, 12, 14],
    rainLevel: 0.0,
    crackleLevel: 0.36,
    filterCutoff: 1450,
  },
  {
    id: 'rainy-window',
    title: 'Rainy Window',
    vibe: 'Soft Keys · Rainy City',
    bpm: 68,
    swing: 0.18,
    rootMidi: 57,
    chords: [
      [57, 60, 64, 67, 71], // Am9
      [53, 57, 60, 64, 69], // Fmaj7
      [48, 52, 55, 59, 62], // Cmaj9
      [55, 59, 62, 64, 67], // G6
    ],
    bass: [33, 41, 36, 43],
    scale: [0, 3, 5, 7, 10, 12, 15],
    rainLevel: 0.42,
    crackleLevel: 0.28,
    filterCutoff: 1180,
  },
  {
    id: 'midnight-cruise',
    title: 'Midnight Cruise',
    vibe: 'Smooth Jazzhop · Night',
    bpm: 78,
    swing: 0.2,
    rootMidi: 63,
    chords: [
      [51, 55, 58, 62, 65], // Ebmaj9
      [48, 51, 55, 58, 62], // Cm9
      [53, 56, 60, 63, 67], // Fm9
      [46, 50, 56, 60, 67], // Bb13
    ],
    bass: [39, 36, 41, 34],
    scale: [0, 2, 3, 7, 9, 10, 12, 14],
    rainLevel: 0.06,
    crackleLevel: 0.44,
    filterCutoff: 1320,
  },
  {
    id: 'harbor-breeze',
    title: 'Harbor Breeze',
    vibe: 'Coastal EP · Daylight',
    bpm: 66,
    swing: 0.12,
    rootMidi: 55,
    chords: [
      [55, 59, 62, 66, 69], // Gmaj9
      [59, 62, 66, 69, 73], // Bm9
      [52, 55, 59, 62, 66], // Em9
      [48, 52, 55, 59, 64], // Cmaj7#11 feel
    ],
    bass: [43, 35, 40, 36],
    scale: [0, 2, 4, 7, 9, 11, 12, 14],
    rainLevel: 0.0,
    crackleLevel: 0.3,
    filterCutoff: 1580,
  },
  {
    id: 'tokyo-drift-chill',
    title: 'Neon Drift Chill',
    vibe: 'Dusty Boom-Bap · Late Drive',
    bpm: 82,
    swing: 0.22,
    rootMidi: 62,
    chords: [
      [50, 53, 57, 60, 64], // Dm9
      [55, 58, 62, 65, 69], // Gm9
      [48, 52, 58, 62, 64], // C9
      [53, 57, 60, 64, 67], // Fmaj9
    ],
    bass: [38, 43, 36, 41],
    scale: [0, 2, 3, 5, 7, 10, 12, 14],
    rainLevel: 0.08,
    crackleLevel: 0.48,
    filterCutoff: 1260,
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeVinylBuffer(ctx: AudioContext): AudioBuffer {
  const seconds = 3.0;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    // Gentle warm hiss
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    let sample = last * 0.42;
    // Sparse dusty vinyl pops
    const r = Math.random();
    if (r < 0.00045) {
      sample += (Math.random() * 2 - 1) * (0.45 + Math.random() * 0.45);
    } else if (r < 0.0014) {
      sample += (Math.random() * 2 - 1) * 0.14;
    }
    data[i] = Math.max(-1, Math.min(1, sample));
  }
  return buf;
}

function makeRainBuffer(ctx: AudioContext): AudioBuffer {
  const seconds = 2.8;
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.15));
  }
  return buf;
}

export class LofiPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tapeFilter: BiquadFilterNode | null = null;
  private musicBus: GainNode | null = null;
  private crackleGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private initialized = false;
  private playing = false;
  private muted = false;
  private volume = 0.45; // 0..1
  private trackIndex = 0;
  private weatherIsRain = false;

  private stepTimer: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;

  private ensureContext(): boolean {
    if (this.initialized && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return true;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume * 0.65;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Gentle master tape compressor
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 14;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.015;
      comp.release.value = 0.18;
      comp.connect(master);

      // Warm vintage tape low-pass
      const tapeFilter = ctx.createBiquadFilter();
      tapeFilter.type = 'lowpass';
      tapeFilter.frequency.value = LOFI_TRACKS[this.trackIndex].filterCutoff;
      tapeFilter.Q.value = 0.7;
      tapeFilter.connect(comp);
      this.tapeFilter = tapeFilter;

      const musicBus = ctx.createGain();
      musicBus.gain.value = 0.9;
      musicBus.connect(tapeFilter);
      this.musicBus = musicBus;

      // Shared white noise buffer for soft snare & hats
      const len = Math.floor(ctx.sampleRate * 0.4);
      const nBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < len; i++) nData[i] = Math.random() * 2 - 1;
      this.noiseBuf = nBuf;

      // Vinyl crackle loop
      const crackleSrc = ctx.createBufferSource();
      crackleSrc.buffer = makeVinylBuffer(ctx);
      crackleSrc.loop = true;
      const crackleHp = ctx.createBiquadFilter();
      crackleHp.type = 'highpass';
      crackleHp.frequency.value = 650;
      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0;
      crackleSrc.connect(crackleHp);
      crackleHp.connect(crackleGain);
      crackleGain.connect(comp);
      crackleSrc.start();
      this.crackleGain = crackleGain;

      // Rain ambience bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = makeRainBuffer(ctx);
      rainSrc.loop = true;
      const rainLp = ctx.createBiquadFilter();
      rainLp.type = 'lowpass';
      rainLp.frequency.value = 1800;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainLp);
      rainLp.connect(rainGain);
      rainGain.connect(comp);
      rainSrc.start();
      this.rainGain = rainGain;

      this.initialized = true;
      this.applyAmbience();
      return true;
    } catch {
      return false;
    }
  }

  private applyAmbience(): void {
    if (!this.ctx || !this.tapeFilter || !this.crackleGain || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const track = LOFI_TRACKS[this.trackIndex];
    this.tapeFilter.frequency.setTargetAtTime(track.filterCutoff, now, 0.2);

    const active = this.playing && !this.muted;
    this.crackleGain.gain.setTargetAtTime(active ? track.crackleLevel * 0.14 : 0, now, 0.25);

    const rainTarget = this.weatherIsRain ? Math.max(0.28, track.rainLevel) : track.rainLevel;
    this.rainGain.gain.setTargetAtTime(active ? rainTarget * 0.22 : 0, now, 0.35);
  }

  private updateMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.playing && !this.muted ? this.volume * 0.65 : 0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    this.applyAmbience();
  }

  public setPlaying(play: boolean): void {
    this.playing = play;
    if (play) {
      if (!this.ensureContext() || !this.ctx) return;
      this.nextNoteTime = this.ctx.currentTime + 0.06;
      this.startScheduler();
    } else {
      this.stopScheduler();
    }
    this.updateMasterGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateMasterGain();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.updateMasterGain();
  }

  public setTrackIndex(idx: number): void {
    const n = LOFI_TRACKS.length;
    this.trackIndex = ((idx % n) + n) % n;
    this.stepIndex = 0;
    if (this.initialized && this.ctx) {
      this.applyAmbience();
      if (this.playing) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
      }
    }
  }

  public setWeatherIsRain(isRain: boolean): void {
    this.weatherIsRain = isRain;
    this.applyAmbience();
  }

  private startScheduler(): void {
    if (this.stepTimer !== null) return;
    this.stepTimer = window.setInterval(() => this.schedulerTick(), 45);
  }

  private stopScheduler(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private schedulerTick(): void {
    if (!this.playing || !this.ctx || !this.musicBus) return;
    if (this.ctx.state !== 'running') return;

    const track = LOFI_TRACKS[this.trackIndex];
    const eighthSec = 60 / track.bpm / 2;
    const lookahead = 0.14;

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      const stepInBar = this.stepIndex % 8; // 8 eighth-notes per bar
      const barIndex = Math.floor(this.stepIndex / 8) % track.chords.length;

      // Subtle human hip-hop swing on odd 8ths
      const swingOffset = stepInBar % 2 === 1 ? eighthSec * track.swing : 0;
      const t = this.nextNoteTime + swingOffset;

      this.scheduleStep(track, barIndex, stepInBar, t, eighthSec);
      this.nextNoteTime += eighthSec;
      this.stepIndex = (this.stepIndex + 1) % (track.chords.length * 8);
    }
  }

  private scheduleStep(track: LofiTrack, bar: number, step: number, time: number, eighth: number): void {
    // 1. Lush warm Rhodes chord on beat 1 (and soft gentle re-voicing on step 5 sometimes)
    if (step === 0) {
      const chord = track.chords[bar];
      this.playChord(chord, time, eighth * 7.6, 0.068);
      this.playBass(track.bass[bar], time, eighth * 3.6, 0.2);
    } else if (step === 5 && bar % 2 === 1) {
      // Soft anticipative bass walk
      this.playBass(track.bass[bar] + 7, time, eighth * 1.8, 0.11);
    } else if (step === 4) {
      this.playBass(track.bass[bar], time, eighth * 3.1, 0.15);
    }

    // 2. Soft boom-bap lo-fi drums
    if (step === 0 || (step === 5 && bar % 2 === 0) || (step === 3 && track.id === 'tokyo-drift-chill')) {
      this.playKick(time, step === 0 ? 0.36 : 0.23);
    }
    if (step === 2 || step === 6) {
      this.playSnare(time, step === 2 ? 0.12 : 0.14);
    }
    // Gentle swung hi-hat tick
    const hatAccent = step % 2 === 0 ? 0.042 : 0.026;
    if (step !== 2 || Math.random() > 0.25) {
      this.playHat(time + (Math.random() - 0.5) * 0.006, hatAccent);
    }

    // 3. Sparse chill pentatonic melody note
    if ((step === 1 || step === 3 || step === 4 || step === 7) && Math.random() < 0.42) {
      const offset = track.scale[Math.floor(Math.random() * track.scale.length)];
      const midi = track.rootMidi + 12 + offset;
      this.playBellPluck(midi, time, eighth * (1.8 + Math.random() * 1.4), 0.055 + Math.random() * 0.025);
    }
  }

  private playChord(notes: number[], time: number, dur: number, amp: number): void {
    if (!this.ctx || !this.musicBus) return;
    const perNote = amp / Math.sqrt(notes.length);

    notes.forEach((midi, idx) => {
      if (!this.ctx || !this.musicBus) return;
      // Subtle strum spread for human electric-piano feel
      const start = time + idx * 0.018;
      const freq = midiToFreq(midi);
      // Slight warm tape pitch detune
      const detuneCents = (Math.random() - 0.5) * 9;

      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.detune.setValueAtTime(detuneCents, start);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(perNote, start + 0.045);
      g.gain.exponentialRampToValueAtTime(perNote * 0.55, start + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    });
  }

  private playBass(midi: number, time: number, dur: number, amp: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.03);
    g.gain.exponentialRampToValueAtTime(amp * 0.6, time + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private playBellPluck(midi: number, time: number, dur: number, amp: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const freq = midiToFreq(midi);
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.setValueAtTime((Math.random() - 0.5) * 8, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private playKick(time: number, amp: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + 0.26);
  }

  private playSnare(time: number, amp: number): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, time);
    filter.Q.setValueAtTime(1.1, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    src.start(time, 0, 0.16);
    src.stop(time + 0.17);
  }

  private playHat(time: number, amp: number): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5200, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.048);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    src.start(time, 0, 0.06);
    src.stop(time + 0.065);
  }

  public dispose(): void {
    this.stopScheduler();
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.initialized = false;
  }
}
