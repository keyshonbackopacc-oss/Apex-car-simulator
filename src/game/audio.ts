import type { CarSpec } from './types';

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(1, amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Smooth asymmetric exhaust tube saturation for warm combustion grit
    const shaped = ((1 + k * 0.14) * x) / (1 + k * 0.14 * Math.abs(x));
    curve[i] = Math.tanh(shaped * (1.25 + x * 0.18));
  }
  return curve;
}

function makeNoiseBuffer(ctx: AudioContext, seconds = 2.0, pink = false): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  if (!pink) {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
  // Paul Kellet pink-ish filter for natural intake/exhaust air texture
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.950 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.9));
  }
  return buf;
}

export class EngineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  // Combustion oscillator bank
  private oscMain: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscHarm1: OscillatorNode | null = null;
  private oscHarm2: OscillatorNode | null = null;
  private harm1Gain: GainNode | null = null;
  private harm2Gain: GainNode | null = null;
  private subGain: GainNode | null = null;

  // Idle firing-pulse wobble LFO
  private lfo: OscillatorNode | null = null;
  private lfoDepth: GainNode | null = null;

  // Exhaust saturation + dual formant EQ
  private shaper: WaveShaperNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private formant: BiquadFilterNode | null = null;
  private formantGain: GainNode | null = null;
  private engineGain: GainNode | null = null;

  // Filtered noise layers (exhaust roar, turbo spool, tire screech)
  private pinkNoiseBuf: AudioBuffer | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private exhaustGain: GainNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;

  private enabled = true;
  private initialized = false;
  private currentProfile: CarSpec['audioProfile'] = 'v8_tt';
  private lastStepTime = 0;
  private prevThrottle = 0;
  private lastPopTime = 0;
  private smoothedBoost = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Dynamics compressor keeps phone speakers clean & punchy without distortion clipping
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.14;
      this.compressor = compressor;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? 0.42 : 0;
      compressor.connect(master);
      master.connect(ctx.destination);
      this.masterGain = master;

      this.pinkNoiseBuf = makeNoiseBuffer(ctx, 2.2, true);
      this.whiteNoiseBuf = makeNoiseBuffer(ctx, 1.5, false);

      // Engine harmonic mixer -> asymmetric soft-clipper -> dual filters -> master
      const mix = ctx.createGain();
      mix.gain.value = 0.9;

      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(14);
      shaper.oversample = 'none';
      this.shaper = shaper;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 420;
      lowpass.Q.value = 1.6;
      this.lowpass = lowpass;

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.value = 650;
      formant.Q.value = 2.8;
      this.formant = formant;

      const formantGain = ctx.createGain();
      formantGain.gain.value = 0.35;
      this.formantGain = formantGain;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      this.engineGain = engineGain;

      mix.connect(shaper);
      shaper.connect(lowpass);
      lowpass.connect(engineGain);

      // Parallel mid-range exhaust bark formant
      shaper.connect(formant);
      formant.connect(formantGain);
      formantGain.connect(engineGain);

      engineGain.connect(compressor);

      // Fundamental firing oscillator
      const oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.value = 45;
      const mainGain = ctx.createGain();
      mainGain.gain.value = 0.55;
      oscMain.connect(mainGain);
      mainGain.connect(mix);
      oscMain.start();
      this.oscMain = oscMain;

      // Sub crank thump (gives real chest weight)
      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 22.5;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.62;
      oscSub.connect(subGain);
      subGain.connect(mix);
      oscSub.start();
      this.oscSub = oscSub;
      this.subGain = subGain;

      // Harmonic 1 (cylinder firing order grit / rotary lobe)
      const oscHarm1 = ctx.createOscillator();
      oscHarm1.type = 'sawtooth';
      oscHarm1.frequency.value = 90;
      const harm1Gain = ctx.createGain();
      harm1Gain.gain.value = 0.34;
      oscHarm1.connect(harm1Gain);
      harm1Gain.connect(mix);
      oscHarm1.start();
      this.oscHarm1 = oscHarm1;
      this.harm1Gain = harm1Gain;

      // Harmonic 2 (upper intake/exhaust metallic bite)
      const oscHarm2 = ctx.createOscillator();
      oscHarm2.type = 'square';
      oscHarm2.frequency.value = 135;
      const harm2Gain = ctx.createGain();
      harm2Gain.gain.value = 0.14;
      oscHarm2.connect(harm2Gain);
      harm2Gain.connect(mix);
      oscHarm2.start();
      this.oscHarm2 = oscHarm2;
      this.harm2Gain = harm2Gain;

      // Subtle low-RPM idle rumble / rotary brap modulation
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 7.5;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.08;
      lfo.connect(lfoDepth);
      lfoDepth.connect(mix.gain);
      lfo.start();
      this.lfo = lfo;
      this.lfoDepth = lfoDepth;

      // Exhaust & intake air roar layer (filtered pink noise)
      const exhaustSrc = ctx.createBufferSource();
      exhaustSrc.buffer = this.pinkNoiseBuf;
      exhaustSrc.loop = true;
      const exhaustFilter = ctx.createBiquadFilter();
      exhaustFilter.type = 'bandpass';
      exhaustFilter.frequency.value = 480;
      exhaustFilter.Q.value = 1.1;
      const exhaustGain = ctx.createGain();
      exhaustGain.gain.value = 0;
      exhaustSrc.connect(exhaustFilter);
      exhaustFilter.connect(exhaustGain);
      exhaustGain.connect(compressor);
      exhaustSrc.start();
      this.exhaustFilter = exhaustFilter;
      this.exhaustGain = exhaustGain;

      // Realistic turbo air spool (high-Q bandpass filtered noise, NOT a sine whistle!)
      const turboSrc = ctx.createBufferSource();
      turboSrc.buffer = this.whiteNoiseBuf;
      turboSrc.loop = true;
      const turboFilter = ctx.createBiquadFilter();
      turboFilter.type = 'bandpass';
      turboFilter.frequency.value = 1900;
      turboFilter.Q.value = 9.0;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboSrc.connect(turboFilter);
      turboFilter.connect(turboGain);
      turboGain.connect(compressor);
      turboSrc.start();
      this.turboFilter = turboFilter;
      this.turboGain = turboGain;

      // Tire screech noise loop
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = this.whiteNoiseBuf;
      tireSrc.loop = true;
      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1520;
      tireFilter.Q.value = 6.2;
      const tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(compressor);
      tireSrc.start();
      this.tireFilter = tireFilter;
      this.tireGain = tireGain;

      this.initialized = true;
      this.setProfile(this.currentProfile);
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.42 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public setProfile(profile: CarSpec['audioProfile']): void {
    this.currentProfile = profile;
    if (!this.oscMain || !this.oscSub || !this.oscHarm1 || !this.oscHarm2 || !this.shaper) return;
    if (profile === 'v8_tt') {
      // Deep, muscular cross-plane twin-turbo V8
      this.oscMain.type = 'sawtooth';
      this.oscSub.type = 'triangle';
      this.oscHarm1.type = 'sawtooth';
      this.oscHarm2.type = 'square';
      this.shaper.curve = makeDistortionCurve(17);
      if (this.subGain) this.subGain.gain.value = 0.72;
      if (this.harm1Gain) this.harm1Gain.gain.value = 0.36;
      if (this.harm2Gain) this.harm2Gain.gain.value = 0.14;
      if (this.formantGain) this.formantGain.gain.value = 0.42;
    } else {
      // Smooth, screaming high-RPM twin-rotor rotary
      this.oscMain.type = 'sawtooth';
      this.oscSub.type = 'sine';
      this.oscHarm1.type = 'triangle';
      this.oscHarm2.type = 'sawtooth';
      this.shaper.curve = makeDistortionCurve(11);
      if (this.subGain) this.subGain.gain.value = 0.4;
      if (this.harm1Gain) this.harm1Gain.gain.value = 0.46;
      if (this.harm2Gain) this.harm2Gain.gain.value = 0.22;
      if (this.formantGain) this.formantGain.gain.value = 0.52;
    }
  }

  private playExhaustPop(intensity = 0.7): void {
    if (!this.ctx || !this.compressor || !this.pinkNoiseBuf || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(this.currentProfile === 'v8_tt' ? 280 + Math.random() * 220 : 520 + Math.random() * 320, now);
    filter.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24 * intensity, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065 + Math.random() * 0.05);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 1.4, 0.14);
    src.stop(now + 0.14);
  }

  private playWastegateFlutter(intensity = 0.7): void {
    if (!this.ctx || !this.compressor || !this.whiteNoiseBuf || !this.enabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.24);
    filter.Q.value = 4.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11 * intensity, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    // Subtle flutter chop using quick amplitude dips
    g.gain.setValueAtTime(0.09 * intensity, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.015 * intensity, now + 0.095);
    g.gain.linearRampToValueAtTime(0.065 * intensity, now + 0.125);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 0.8, 0.26);
    src.stop(now + 0.26);
  }

  public update(rpm: number, redline: number, throttle: number, tireSlip: number, inCar: boolean): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.oscMain ||
      !this.oscSub ||
      !this.oscHarm1 ||
      !this.oscHarm2 ||
      !this.lfo ||
      !this.lfoDepth ||
      !this.lowpass ||
      !this.formant ||
      !this.engineGain ||
      !this.exhaustFilter ||
      !this.exhaustGain ||
      !this.turboFilter ||
      !this.turboGain ||
      !this.tireFilter ||
      !this.tireGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const normRpm = Math.max(0.09, Math.min(1.08, rpm / redline));
    const thr = Math.max(0, Math.min(1, throttle));

    // Smooth turbo boost lags slightly behind throttle like a real spooling charger
    const boostTarget = this.currentProfile === 'v8_tt' ? Math.max(0, normRpm - 0.26) * (0.3 + thr * 0.95) : 0;
    this.smoothedBoost += (boostTarget - this.smoothedBoost) * (boostTarget > this.smoothedBoost ? 0.08 : 0.14);

    // Automatic deceleration burble / exhaust crackles when lifting off gas at speed
    if (inCar && this.prevThrottle > 0.45 && thr < 0.12 && normRpm > 0.42 && now - this.lastPopTime > 0.16) {
      this.lastPopTime = now;
      this.playExhaustPop(Math.min(1, normRpm * 0.9));
      if (this.currentProfile === 'v8_tt' && this.smoothedBoost > 0.28) {
        this.playWastegateFlutter(Math.min(1, this.smoothedBoost));
      }
    }
    this.prevThrottle = thr;

    if (!inCar) {
      // Muffled external idle rumble when standing outside on foot
      const idleBase = this.currentProfile === 'v8_tt' ? 31 : 52;
      this.oscMain.frequency.setTargetAtTime(idleBase, now, 0.08);
      this.oscSub.frequency.setTargetAtTime(idleBase * 0.5, now, 0.08);
      this.oscHarm1.frequency.setTargetAtTime(idleBase * 2.0, now, 0.08);
      this.oscHarm2.frequency.setTargetAtTime(idleBase * 3.0, now, 0.08);
      this.lowpass.frequency.setTargetAtTime(210, now, 0.1);
      this.formant.frequency.setTargetAtTime(340, now, 0.1);
      this.engineGain.gain.setTargetAtTime(0.08, now, 0.12);
      this.exhaustGain.gain.setTargetAtTime(0.025, now, 0.12);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0, now, 0.08);
      this.lfo.frequency.setTargetAtTime(this.currentProfile === 'v8_tt' ? 7.2 : 12.5, now, 0.1);
      this.lfoDepth.gain.setTargetAtTime(this.currentProfile === 'v8_tt' ? 0.18 : 0.14, now, 0.1);
      return;
    }

    // Nonlinear RPM-to-frequency curve gives much more authentic low-end growl & thrilling top-end scream
    const curvedRpm = Math.pow(normRpm, 1.18);

    if (this.currentProfile === 'v8_tt') {
      const baseFreq = 29 + curvedRpm * 165;
      // Slight cross-plane detune creates thick V8 chorus rumble instead of flat synth buzz
      this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.028);
      this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.028);
      this.oscHarm1.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.028);
      this.oscHarm2.frequency.setTargetAtTime(baseFreq * 2.985, now, 0.028);

      // Idle lope & firing pulse wobble (calms smoothly at high RPM)
      const idleFactor = Math.max(0, 1 - normRpm * 1.9);
      this.lfo.frequency.setTargetAtTime(6.8 + normRpm * 28, now, 0.05);
      this.lfoDepth.gain.setTargetAtTime(0.025 + idleFactor * 0.22 + thr * 0.03, now, 0.05);

      // Load-sensitive exhaust tone opens aggressively under throttle
      this.lowpass.frequency.setTargetAtTime(190 + curvedRpm * 1650 + thr * 920, now, 0.035);
      this.lowpass.Q.setTargetAtTime(1.4 + thr * 1.1, now, 0.05);
      this.formant.frequency.setTargetAtTime(320 + curvedRpm * 1120 + thr * 420, now, 0.04);
      this.formant.Q.setTargetAtTime(2.6, now, 0.05);

      const engLevel = 0.22 + thr * 0.28 + curvedRpm * 0.16;
      this.engineGain.gain.setTargetAtTime(engLevel, now, 0.035);

      // Filtered pink-noise exhaust air rush
      this.exhaustFilter.frequency.setTargetAtTime(240 + curvedRpm * 1850 + thr * 680, now, 0.04);
      this.exhaustFilter.Q.setTargetAtTime(0.95, now, 0.05);
      this.exhaustGain.gain.setTargetAtTime(0.06 + thr * 0.22 + curvedRpm * 0.16, now, 0.04);

      // Twin-turbo air spool (bandpass noise rushing cleanly with boost)
      this.turboFilter.frequency.setTargetAtTime(1550 + this.smoothedBoost * 2900, now, 0.05);
      this.turboGain.gain.setTargetAtTime(this.smoothedBoost * 0.14, now, 0.05);
    } else {
      // TrizenR high-revving twin-rotor wankel scream
      const baseFreq = 50 + curvedRpm * 245;
      this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.022);
      this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.022);
      this.oscHarm1.frequency.setTargetAtTime(baseFreq * 2.008, now, 0.022);
      this.oscHarm2.frequency.setTargetAtTime(baseFreq * 3.012, now, 0.022);

      // Signature rotary brap pulse at low RPM
      const idleFactor = Math.max(0, 1 - normRpm * 2.1);
      this.lfo.frequency.setTargetAtTime(11.5 + normRpm * 34, now, 0.05);
      this.lfoDepth.gain.setTargetAtTime(0.02 + idleFactor * 0.2 + thr * 0.02, now, 0.05);

      this.lowpass.frequency.setTargetAtTime(340 + curvedRpm * 2400 + thr * 760, now, 0.03);
      this.lowpass.Q.setTargetAtTime(2.0 + thr * 0.9, now, 0.05);
      this.formant.frequency.setTargetAtTime(620 + curvedRpm * 1750 + thr * 360, now, 0.035);
      this.formant.Q.setTargetAtTime(3.2, now, 0.05);

      const engLevel = 0.18 + thr * 0.24 + curvedRpm * 0.16;
      this.engineGain.gain.setTargetAtTime(engLevel, now, 0.03);

      this.exhaustFilter.frequency.setTargetAtTime(520 + curvedRpm * 2600 + thr * 550, now, 0.035);
      this.exhaustFilter.Q.setTargetAtTime(1.3, now, 0.05);
      this.exhaustGain.gain.setTargetAtTime(0.04 + thr * 0.18 + curvedRpm * 0.14, now, 0.035);
      this.turboGain.gain.setTargetAtTime(0, now, 0.05);
    }

    const clampedSlip = Math.min(1, Math.max(0, tireSlip));
    this.tireGain.gain.setTargetAtTime(clampedSlip * 0.24, now, 0.04);
    this.tireFilter.frequency.setTargetAtTime(1320 + clampedSlip * 620, now, 0.05);
  }

  public playShiftClunk(upshift = true): void {
    if (!this.ctx || !this.compressor || !this.enabled) return;
    const now = this.ctx.currentTime;

    // Crisp mechanical DCT/dog-box thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(upshift ? 165 : 122, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.085);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.1);

    // Exhaust shift bark / crack
    this.playExhaustPop(upshift ? 0.85 : 0.65);

    // Realistic filtered noise wastegate psssh/flutter on Farazo 910 upshift
    if (this.currentProfile === 'v8_tt' && upshift) {
      this.playWastegateFlutter(0.85);
    }
  }

  public playDoorToggle(): void {
    if (!this.ctx || !this.compressor || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.12);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playParkingSuccess(): void {
    if (!this.ctx || !this.compressor || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.compressor) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playFootstep(sprinting: boolean): void {
    if (!this.ctx || !this.compressor || !this.enabled) return;
    const now = this.ctx.currentTime;
    const interval = sprinting ? 0.31 : 0.48;
    if (now - this.lastStepTime < interval) return;
    this.lastStepTime = now;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.055);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.initialized = false;
  }
}
