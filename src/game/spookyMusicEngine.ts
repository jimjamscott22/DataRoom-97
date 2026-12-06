/**
 * Procedural Spooky Dark-Ambient & Analog-VHS Horror Soundtrack for DATAROOM 97.
 *
 * Musical palette:
 * - Key: D Phrygian / D Harmonic Minor with unsettling tritone & minor-second tensions
 * - Tape-warped stereo delay (subtle VHS wow & flutter pitch drift)
 * - Procedural 4.4s cavernous concrete-corridor ConvolverNode reverb
 * - Layer 1: Breathing sub-bass & dark minor-second drone pads
 * - Layer 2: Generative haunting VHS synth phrases (mournful, sparse, tape-degraded)
 * - Layer 3: Distant brittle celesta / detuned music-box echoes
 * - Layer 4: Ghostly bowed-metal / waterphone spectral swells
 * - Layer 5: Dynamic anomaly dissonance cluster & vanish sub-boom stinger
 */

export interface SpookyMusicContext {
  dt: number;
  elapsed: number;
  isPlaying: boolean;
  isPaused: boolean;
  anomalyNearby: boolean;
  isDark: boolean;
  nightVision: boolean;
  depthFactor: number; // 0..1 based on distance from entry sector
}

// MIDI note to Hz
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Curated haunting phrases in D Phrygian / D Harmonic Minor (MIDI notes + durations in seconds)
interface MotifNote {
  midi: number;
  dur: number;
  gap: number;
  vel: number;
}

const SPOOKY_MOTIFS: MotifNote[][] = [
  // Mournful Phrygian descent: D4 -> Eb4 -> C4 -> A3
  [
    { midi: 62, dur: 2.8, gap: 2.3, vel: 0.72 },
    { midi: 63, dur: 2.4, gap: 2.0, vel: 0.65 },
    { midi: 60, dur: 3.1, gap: 2.6, vel: 0.58 },
    { midi: 57, dur: 4.2, gap: 3.6, vel: 0.62 },
  ],
  // Liminal VHS lullaby: A3 -> Bb3 -> F3 -> E3 -> D3
  [
    { midi: 57, dur: 2.6, gap: 2.1, vel: 0.65 },
    { midi: 58, dur: 2.2, gap: 1.9, vel: 0.7 },
    { midi: 53, dur: 2.9, gap: 2.5, vel: 0.6 },
    { midi: 52, dur: 2.4, gap: 2.0, vel: 0.55 },
    { midi: 50, dur: 4.5, gap: 3.8, vel: 0.68 },
  ],
  // Uncanny tritone question: D4 -> Ab4 -> G4 -> F4 -> Eb4
  [
    { midi: 62, dur: 2.4, gap: 2.0, vel: 0.62 },
    { midi: 68, dur: 3.0, gap: 2.6, vel: 0.56 },
    { midi: 67, dur: 2.5, gap: 2.1, vel: 0.6 },
    { midi: 65, dur: 2.6, gap: 2.2, vel: 0.55 },
    { midi: 63, dur: 4.0, gap: 3.4, vel: 0.64 },
  ],
  // Distant memory fragment: F4 -> E4 -> C#4 -> D4
  [
    { midi: 65, dur: 2.6, gap: 2.2, vel: 0.6 },
    { midi: 64, dur: 2.3, gap: 1.9, vel: 0.58 },
    { midi: 61, dur: 3.2, gap: 2.8, vel: 0.54 },
    { midi: 62, dur: 4.6, gap: 3.9, vel: 0.66 },
  ],
  // Hollow corridor fifths: D3 -> A3 -> Bb3 -> A3 -> Eb3
  [
    { midi: 50, dur: 3.0, gap: 2.4, vel: 0.68 },
    { midi: 57, dur: 2.6, gap: 2.1, vel: 0.62 },
    { midi: 58, dur: 2.8, gap: 2.5, vel: 0.65 },
    { midi: 57, dur: 2.2, gap: 1.9, vel: 0.52 },
    { midi: 51, dur: 4.4, gap: 3.8, vel: 0.6 },
  ],
];

// High-register eerie music-box / abandoned-office bell pitches (D Phrygian + tritone)
const BELL_SCALE_MIDI = [74, 75, 77, 79, 80, 81, 82, 86];

// Deep drone root progressions (D1, Bb0, C1, Eb1) for slow harmonic movement
const DRONE_ROOTS_HZ = [36.71, 38.89, 32.7, 36.71, 29.14]; // D1, Eb1, C1, D1, Bb0

export class SpookyMusicEngine {
  private ctx: AudioContext;
  private musicBus: GainNode;
  private masterFilter: BiquadFilterNode;
  private reverbSend: GainNode;
  private tapeSend: GainNode;

  // Continuous dark drone layers
  private droneGain: GainNode;
  private droneFilter: BiquadFilterNode;
  private droneRootOsc: OscillatorNode;
  private droneDetuneOsc: OscillatorNode;
  private droneFifthOsc: OscillatorNode;
  private droneSubOsc: OscillatorNode;

  // Anomaly dissonance cluster (silent until anomaly nearby)
  private anomalyGain: GainNode;
  private anomalyOscA: OscillatorNode;
  private anomalyOscB: OscillatorNode;
  private anomalyOscC: OscillatorNode;

  // Playback & scheduler state
  private isEnabled = true;
  private currentMotifIdx = 0;
  private currentNoteIdx = 0;
  private nextNoteTimer = 2.4; // First haunting phrase enters smoothly shortly after starting
  private bellTimer = 7.5;
  private swellTimer = 11.0;
  private droneShiftTimer = 22.0;
  private droneRootIndex = 0;
  private tensionSmooth = 0;
  private isDisposed = false;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    // Master music gain + pause muffling lowpass filter
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.0001;

    this.masterFilter = ctx.createBiquadFilter();
    this.masterFilter.type = 'lowpass';
    this.masterFilter.frequency.value = 3400;
    this.masterFilter.Q.value = 0.7;

    this.musicBus.connect(this.masterFilter);
    this.masterFilter.connect(destination);

    // 1. Procedural cavernous stereo ConvolverNode reverb (4.4s dark concrete hall)
    const convolver = ctx.createConvolver();
    convolver.buffer = this.createDarkHallImpulse(ctx, 4.4, 2.8);
    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.value = 1850;
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.62;

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1.0;
    this.reverbSend.connect(convolver);
    convolver.connect(reverbFilter);
    reverbFilter.connect(reverbWet);
    reverbWet.connect(this.musicBus);

    // 2. VHS Tape Wow & Flutter Echo Bus (modulated feedback delay for analog degradation)
    this.tapeSend = ctx.createGain();
    this.tapeSend.gain.value = 0.48;

    const tapeDelay = ctx.createDelay(1.5);
    tapeDelay.delayTime.value = 0.42;

    const tapeFeedback = ctx.createGain();
    tapeFeedback.gain.value = 0.46;

    const tapeTone = ctx.createBiquadFilter();
    tapeTone.type = 'bandpass';
    tapeTone.frequency.value = 920;
    tapeTone.Q.value = 0.65;

    // Slow VHS wow LFO modulating delay time for subtle pitch warble
    const wowLfo = ctx.createOscillator();
    wowLfo.type = 'sine';
    wowLfo.frequency.value = 0.34;
    const wowDepth = ctx.createGain();
    wowDepth.gain.value = 0.0045;
    wowLfo.connect(wowDepth);
    wowDepth.connect(tapeDelay.delayTime);
    wowLfo.start();

    // Subtle flutter LFO
    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'triangle';
    flutterLfo.frequency.value = 4.7;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0.00055;
    flutterLfo.connect(flutterDepth);
    flutterDepth.connect(tapeDelay.delayTime);
    flutterLfo.start();

    this.tapeSend.connect(tapeDelay);
    tapeDelay.connect(tapeTone);
    tapeTone.connect(tapeFeedback);
    tapeFeedback.connect(tapeDelay);
    tapeTone.connect(this.musicBus);
    tapeTone.connect(this.reverbSend);

    // 3. Continuous Dark Sub-Bass & Phrygian Pad Drone
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 190;
    this.droneFilter.Q.value = 1.6;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.22;

    const rootHz = DRONE_ROOTS_HZ[0]; // D1 = 36.71Hz

    this.droneSubOsc = ctx.createOscillator();
    this.droneSubOsc.type = 'sine';
    this.droneSubOsc.frequency.value = rootHz;

    this.droneRootOsc = ctx.createOscillator();
    this.droneRootOsc.type = 'sawtooth';
    this.droneRootOsc.frequency.value = rootHz * 2; // D2

    this.droneDetuneOsc = ctx.createOscillator();
    this.droneDetuneOsc.type = 'sawtooth';
    this.droneDetuneOsc.frequency.value = rootHz * 2;
    this.droneDetuneOsc.detune.value = -9;

    this.droneFifthOsc = ctx.createOscillator();
    this.droneFifthOsc.type = 'triangle';
    this.droneFifthOsc.frequency.value = rootHz * 3; // A2 (perfect fifth above D2)
    this.droneFifthOsc.detune.value = 6;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    const sawGainA = ctx.createGain();
    sawGainA.gain.value = 0.24;
    const sawGainB = ctx.createGain();
    sawGainB.gain.value = 0.22;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.2;

    this.droneSubOsc.connect(subGain);
    this.droneRootOsc.connect(sawGainA);
    this.droneDetuneOsc.connect(sawGainB);
    this.droneFifthOsc.connect(fifthGain);

    subGain.connect(this.droneFilter);
    sawGainA.connect(this.droneFilter);
    sawGainB.connect(this.droneFilter);
    fifthGain.connect(this.droneFilter);

    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.musicBus);
    this.droneGain.connect(this.reverbSend);

    this.droneSubOsc.start();
    this.droneRootOsc.start();
    this.droneDetuneOsc.start();
    this.droneFifthOsc.start();

    // 4. Anomaly Proximity Dissonant Cluster (tritone + minor second shimmer)
    const anomalyFilter = ctx.createBiquadFilter();
    anomalyFilter.type = 'bandpass';
    anomalyFilter.frequency.value = 620;
    anomalyFilter.Q.value = 2.1;

    this.anomalyGain = ctx.createGain();
    this.anomalyGain.gain.value = 0.0001;

    this.anomalyOscA = ctx.createOscillator();
    this.anomalyOscA.type = 'sawtooth';
    this.anomalyOscA.frequency.value = midiToFreq(50); // D3

    this.anomalyOscB = ctx.createOscillator();
    this.anomalyOscB.type = 'sawtooth';
    this.anomalyOscB.frequency.value = midiToFreq(51); // Eb3 (minor second clash)
    this.anomalyOscB.detune.value = 11;

    this.anomalyOscC = ctx.createOscillator();
    this.anomalyOscC.type = 'triangle';
    this.anomalyOscC.frequency.value = midiToFreq(56); // Ab3 (tritone)
    this.anomalyOscC.detune.value = -14;

    this.anomalyOscA.connect(anomalyFilter);
    this.anomalyOscB.connect(anomalyFilter);
    this.anomalyOscC.connect(anomalyFilter);
    anomalyFilter.connect(this.anomalyGain);
    this.anomalyGain.connect(this.reverbSend);
    this.anomalyGain.connect(this.musicBus);

    this.anomalyOscA.start();
    this.anomalyOscB.start();
    this.anomalyOscC.start();
  }

  private createDarkHallImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency absorption makes the tail dark & cavernous
        const alpha = 0.08 + (1 - t) * 0.24;
        lp += alpha * (white - lp);
        channelData[i] = lp * env;
      }
    }
    return impulse;
  }

  public setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    if (this.isDisposed) return;
    const now = this.ctx.currentTime;
    if (!enabled) {
      this.musicBus.gain.setTargetAtTime(0.0001, now, 0.22);
    }
  }

  public update(state: SpookyMusicContext): void {
    if (this.isDisposed || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const { dt, elapsed, isPlaying, isPaused, anomalyNearby, isDark, nightVision, depthFactor } = state;

    // Smooth target volume & muffling filter based on game state
    if (!this.isEnabled || !isPlaying) {
      this.musicBus.gain.setTargetAtTime(0.0001, now, 0.35);
      return;
    }

    const baseLevel = isPaused ? 0.16 : 0.44;
    const filterTarget = isPaused ? 580 : (isDark ? 2600 : 3400);
    this.musicBus.gain.setTargetAtTime(baseLevel, now, 0.45);
    this.masterFilter.frequency.setTargetAtTime(filterTarget, now, 0.35);

    if (isPaused) return;

    // Tension rises subtly with darkness, night vision, exploration depth, and spikes near anomalies
    const targetTension = Math.min(
      1,
      (isDark ? 0.22 : 0.06) +
        (nightVision ? 0.18 : 0) +
        depthFactor * 0.25 +
        (anomalyNearby ? 0.65 : 0),
    );
    this.tensionSmooth += (targetTension - this.tensionSmooth) * Math.min(1, dt * 1.4);

    // 1. Modulate dark drone breathing & periodic root shifts
    const droneBreath = Math.sin(elapsed * 0.17) * 0.5 + 0.5;
    const droneCutoff = 145 + droneBreath * 125 + this.tensionSmooth * 170;
    this.droneFilter.frequency.setTargetAtTime(droneCutoff, now, 0.25);
    this.droneGain.gain.setTargetAtTime(0.20 + this.tensionSmooth * 0.11, now, 0.3);

    this.droneShiftTimer -= dt;
    if (this.droneShiftTimer <= 0) {
      this.droneShiftTimer = 18 + Math.random() * 14;
      this.droneRootIndex = (this.droneRootIndex + 1) % DRONE_ROOTS_HZ.length;
      const rootHz = DRONE_ROOTS_HZ[this.droneRootIndex];
      // Slow unsettling tape-glide to the new drone harmony
      this.droneSubOsc.frequency.setTargetAtTime(rootHz, now, 2.6);
      this.droneRootOsc.frequency.setTargetAtTime(rootHz * 2, now, 2.6);
      this.droneDetuneOsc.frequency.setTargetAtTime(rootHz * 2, now, 2.6);
      // Alternate between hollow fifth and eerie tritone in deeper sectors
      const upperRatio = this.tensionSmooth > 0.52 && Math.random() < 0.45 ? 2.8284 : 3.0;
      this.droneFifthOsc.frequency.setTargetAtTime(rootHz * upperRatio, now, 3.0);
    }

    // 2. Anomaly dissonance cluster swell
    const anomalyLevel = anomalyNearby ? 0.13 + Math.sin(elapsed * 2.8) * 0.025 : 0.0001;
    this.anomalyGain.gain.setTargetAtTime(anomalyLevel, now, anomalyNearby ? 0.45 : 1.1);
    if (anomalyNearby) {
      this.anomalyOscB.detune.setTargetAtTime(10 + Math.sin(elapsed * 1.9) * 18, now, 0.15);
      this.anomalyOscC.detune.setTargetAtTime(-12 + Math.cos(elapsed * 1.3) * 20, now, 0.15);
    }

    // 3. Schedule generative VHS dark-ambient synth phrases
    this.nextNoteTimer -= dt;
    if (this.nextNoteTimer <= 0) {
      const motif = SPOOKY_MOTIFS[this.currentMotifIdx];
      const note = motif[this.currentNoteIdx];

      // Subtle random octave drop occasionally for cavernous gravity
      const octaveShift = Math.random() < 0.18 ? -12 : 0;
      this.playGhostSynthNote(note.midi + octaveShift, note.dur, note.vel);

      this.currentNoteIdx++;
      if (this.currentNoteIdx >= motif.length) {
        this.currentNoteIdx = 0;
        // Pick a different haunting motif next and leave a tense atmospheric pause
        const nextIdx = (this.currentMotifIdx + 1 + Math.floor(Math.random() * (SPOOKY_MOTIFS.length - 1))) % SPOOKY_MOTIFS.length;
        this.currentMotifIdx = nextIdx;
        this.nextNoteTimer = note.gap + 3.2 + Math.random() * 4.5;
      } else {
        // Slight rubato timing variance so it feels ghostly & unquantized
        this.nextNoteTimer = note.gap * (0.9 + Math.random() * 0.25);
      }
    }

    // 4. Occasional distant music-box / brittle celesta echo
    this.bellTimer -= dt;
    if (this.bellTimer <= 0) {
      const midi = BELL_SCALE_MIDI[Math.floor(Math.random() * BELL_SCALE_MIDI.length)];
      this.playDistantBell(midi);
      // Occasionally trigger a haunting second ghost note ~1.2s later
      if (Math.random() < 0.35) {
        const secondMidi = BELL_SCALE_MIDI[Math.floor(Math.random() * BELL_SCALE_MIDI.length)];
        this.playDistantBell(secondMidi, 1.05 + Math.random() * 0.55);
      }
      this.bellTimer = 9.5 + Math.random() * 11.0 - this.tensionSmooth * 2.5;
    }

    // 5. Spectral bowed-metal / waterphone corridor swells
    this.swellTimer -= dt;
    if (this.swellTimer <= 0) {
      this.playBowedMetalSwell(0.7 + this.tensionSmooth * 0.5);
      this.swellTimer = 13.5 + Math.random() * 12.0 - this.tensionSmooth * 3.5;
    }
  }

  /**
   * Warm-yet-warped analog VHS poly-synth voice with tape sag at onset.
   */
  private playGhostSynthNote(midi: number, duration: number, velocity: number): void {
    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'triangle';
    // Slight downward VHS tape sag settling into pitch
    oscA.frequency.setValueAtTime(freq * 0.992, now);
    oscA.frequency.exponentialRampToValueAtTime(freq, now + 0.35);
    oscA.frequency.linearRampToValueAtTime(freq * (0.996 + Math.random() * 0.008), now + duration);

    const oscB = this.ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(freq * 2.0, now); // Soft upper harmonic
    oscB.detune.value = (Math.random() - 0.5) * 18;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1180, now + Math.min(0.9, duration * 0.35));
    filter.frequency.exponentialRampToValueAtTime(280, now + duration + 1.2);
    filter.Q.value = 1.2;

    const harmonicGain = this.ctx.createGain();
    harmonicGain.gain.value = 0.22;

    const env = this.ctx.createGain();
    const peak = 0.145 * velocity;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.42);
    env.gain.exponentialRampToValueAtTime(peak * 0.52, now + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration + 1.4);

    // Subtle stereo placement
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = (Math.random() - 0.5) * 0.65;

    oscA.connect(filter);
    oscB.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this.musicBus);
    panner.connect(this.reverbSend);
    panner.connect(this.tapeSend);

    const stopAt = now + duration + 1.5;
    oscA.start(now);
    oscB.start(now);
    oscA.stop(stopAt);
    oscB.stop(stopAt);
  }

  /**
   * Distant, slightly detuned music-box / celesta chime echoing down a corridor.
   */
  private playDistantBell(midi: number, delayOffset = 0): void {
    const start = this.ctx.currentTime + delayOffset;
    const freq = midiToFreq(midi);

    const carrier = this.ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, start);
    carrier.detune.setValueAtTime((Math.random() - 0.5) * 26, start);
    // Subtle eerie downward pitch drift as the bell rings out
    carrier.detune.linearRampToValueAtTime(-16 + (Math.random() - 0.5) * 14, start + 2.4);

    // Metallic inharmonic overtone (2.76x ratio like a real bell/tine)
    const overtone = this.ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.756, start);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.032, start);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.075, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 2.6);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = (Math.random() - 0.5) * 1.1;

    carrier.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(panner);
    // Heavily wet so it sounds far away in the labyrinth
    panner.connect(this.reverbSend);
    panner.connect(this.tapeSend);

    carrier.start(start);
    overtone.start(start);
    carrier.stop(start + 2.75);
    overtone.stop(start + 0.7);
  }

  /**
   * Ghostly bowed-metal / horror waterphone swell using slow FM modulation.
   */
  private playBowedMetalSwell(intensity = 1.0): void {
    const now = this.ctx.currentTime;
    const dur = 5.2 + Math.random() * 2.8;

    // Pick an eerie high-mid pitch from D Phrygian / tritone
    const eerieMidis = [63, 68, 70, 73, 75, 80];
    const baseFreq = midiToFreq(eerieMidis[Math.floor(Math.random() * eerieMidis.length)]);

    const carrier = this.ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(baseFreq, now);
    carrier.frequency.linearRampToValueAtTime(
      baseFreq * (Math.random() < 0.5 ? 1.032 : 0.968),
      now + dur,
    );

    const mod = this.ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(baseFreq * 1.414, now); // Inharmonic metallic FM ratio

    const modGain = this.ctx.createGain();
    modGain.gain.setValueAtTime(0.01, now);
    modGain.gain.linearRampToValueAtTime(baseFreq * 0.28, now + dur * 0.5);
    modGain.gain.linearRampToValueAtTime(0.01, now + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(baseFreq * 1.1, now);
    filter.Q.value = 3.2;

    const env = this.ctx.createGain();
    const peak = 0.055 * intensity;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + dur * 0.48);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const panner = this.ctx.createStereoPanner();
    const startPan = (Math.random() - 0.5) * 1.2;
    panner.pan.setValueAtTime(startPan, now);
    panner.pan.linearRampToValueAtTime(-startPan * 0.7, now + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(filter);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this.reverbSend);
    panner.connect(this.tapeSend);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + dur + 0.1);
    mod.stop(now + dur + 0.1);
  }

  /**
   * Spine-tingling dark sub-boom + metallic dissonance sting when an anomaly vanishes.
   */
  public triggerAnomalySting(): void {
    if (this.isDisposed || !this.isEnabled || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Deep sub impact drop
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(86, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 1.8);

    const subEnv = this.ctx.createGain();
    subEnv.gain.setValueAtTime(0.0001, now);
    subEnv.gain.linearRampToValueAtTime(0.34, now + 0.03);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

    sub.connect(subEnv);
    subEnv.connect(this.musicBus);
    subEnv.connect(this.reverbSend);
    sub.start(now);
    sub.stop(now + 2.5);

    // Shrill ghostly tritone scrape fading into reverb
    const scrape = this.ctx.createOscillator();
    scrape.type = 'sawtooth';
    scrape.frequency.setValueAtTime(midiToFreq(75), now); // Eb5
    scrape.frequency.exponentialRampToValueAtTime(midiToFreq(74) * 0.98, now + 1.6);

    const scrapeFilter = this.ctx.createBiquadFilter();
    scrapeFilter.type = 'bandpass';
    scrapeFilter.frequency.setValueAtTime(1450, now);
    scrapeFilter.Q.value = 5.0;

    const scrapeEnv = this.ctx.createGain();
    scrapeEnv.gain.setValueAtTime(0.0001, now);
    scrapeEnv.gain.linearRampToValueAtTime(0.085, now + 0.04);
    scrapeEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    scrape.connect(scrapeFilter);
    scrapeFilter.connect(scrapeEnv);
    scrapeEnv.connect(this.reverbSend);
    scrape.start(now);
    scrape.stop(now + 2.0);
  }

  public dispose(): void {
    this.isDisposed = true;
    try {
      this.droneSubOsc.stop();
      this.droneRootOsc.stop();
      this.droneDetuneOsc.stop();
      this.droneFifthOsc.stop();
      this.anomalyOscA.stop();
      this.anomalyOscB.stop();
      this.anomalyOscC.stop();
    } catch {
      // Already stopped or context closed
    }
  }
}
