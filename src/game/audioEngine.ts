import { AudioSourceData } from './types';
import { SpookyMusicContext, SpookyMusicEngine } from './spookyMusicEngine';

/**
 * 100% Procedural Web Audio API Spatial Soundscape & Spooky Score for DATAROOM 97.
 * Layers:
 * - Procedural spooky dark-ambient VHS horror soundtrack (SpookyMusicEngine)
 * - Global HVAC ventilation airflow bed (filtered brown/pink noise)
 * - 60Hz / 120Hz electrical transformer hum
 * - Proximity-reactive server rack cooling fan banks
 * - Proximity-reactive stochastic hard-drive seek clicks/chatter
 * - Proximity-reactive fluorescent ballast buzz + flicker crackles
 * - Raised-floor hollow metallic footsteps
 * - Camcorder mechanical switch clicks, zoom motor whirr, and tape static glitch bursts
 */
export class DataCenterAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Ambient beds
  private ventGain: GainNode | null = null;
  private ventFilter: BiquadFilterNode | null = null;
  private humGain: GainNode | null = null;

  // Proximity reactive layers
  private serverFanGain: GainNode | null = null;
  private serverFanFilter: BiquadFilterNode | null = null;
  private serverWhineGain: GainNode | null = null;
  private fluorGain: GainNode | null = null;
  private fluorFilter: BiquadFilterNode | null = null;

  // Zoom servo hum
  private zoomOsc: OscillatorNode | null = null;
  private zoomGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private spookyMusic: SpookyMusicEngine | null = null;

  private isInitialized = false;
  private isMuted = false;
  private musicEnabled = true;
  private hddTimer = 0;
  private crackleCooldown = 0;
  private lastFlickerVal = 1;

  public init(): void {
    if (this.isInitialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.isMuted ? 0 : 0.72;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Pre-generate 4 seconds of white noise & brown noise buffers
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 4;
    const whiteBuf = ctx.createBuffer(1, len, sampleRate);
    const brownBuf = ctx.createBuffer(1, len, sampleRate);
    const wData = whiteBuf.getChannelData(0);
    const bData = brownBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      wData[i] = white;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      bData[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
    }
    this.noiseBuffer = whiteBuf;
    this.brownBuffer = brownBuf;

    // 1. Ventilation / HVAC low-frequency air-handling bed
    const ventSrc = ctx.createBufferSource();
    ventSrc.buffer = brownBuf;
    ventSrc.loop = true;
    const ventFilter = ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 135;
    ventFilter.Q.value = 0.85;
    const ventGain = ctx.createGain();
    ventGain.gain.value = 0.24;
    ventSrc.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(master);
    ventSrc.start();
    this.ventFilter = ventFilter;
    this.ventGain = ventGain;

    // 2. Electrical 60Hz / 120Hz transformer hum
    const humGain = ctx.createGain();
    humGain.gain.value = 0.045;
    const hum60 = ctx.createOscillator();
    hum60.type = 'sine';
    hum60.frequency.value = 60;
    const hum120 = ctx.createOscillator();
    hum120.type = 'triangle';
    hum120.frequency.value = 120.2;
    const hum120Sub = ctx.createGain();
    hum120Sub.gain.value = 0.35;
    hum60.connect(humGain);
    hum120.connect(hum120Sub);
    hum120Sub.connect(humGain);
    humGain.connect(master);
    hum60.start();
    hum120.start();
    this.humGain = humGain;

    // 3. Server rack cooling fans (bandpass noise + high-RPM bearing whine)
    const fanSrc = ctx.createBufferSource();
    fanSrc.buffer = whiteBuf;
    fanSrc.loop = true;
    const fanFilter = ctx.createBiquadFilter();
    fanFilter.type = 'bandpass';
    fanFilter.frequency.value = 520;
    fanFilter.Q.value = 0.7;
    const fanGain = ctx.createGain();
    fanGain.gain.value = 0.015;
    fanSrc.connect(fanFilter);
    fanFilter.connect(fanGain);
    fanGain.connect(master);
    fanSrc.start();
    this.serverFanFilter = fanFilter;
    this.serverFanGain = fanGain;

    const whineOsc = ctx.createOscillator();
    whineOsc.type = 'sine';
    whineOsc.frequency.value = 312;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.002;
    whineOsc.connect(whineGain);
    whineGain.connect(master);
    whineOsc.start();
    this.serverWhineGain = whineGain;

    // 4. Fluorescent ballast buzz (proximity reactive)
    const fluorOsc = ctx.createOscillator();
    fluorOsc.type = 'sawtooth';
    fluorOsc.frequency.value = 120;
    const fluorFilter = ctx.createBiquadFilter();
    fluorFilter.type = 'bandpass';
    fluorFilter.frequency.value = 640;
    fluorFilter.Q.value = 2.6;
    const fluorGain = ctx.createGain();
    fluorGain.gain.value = 0.005;
    fluorOsc.connect(fluorFilter);
    fluorFilter.connect(fluorGain);
    fluorGain.connect(master);
    fluorOsc.start();
    this.fluorFilter = fluorFilter;
    this.fluorGain = fluorGain;

    // 5. Camcorder optical zoom servo hum (silent until zooming)
    const zoomOsc = ctx.createOscillator();
    zoomOsc.type = 'triangle';
    zoomOsc.frequency.value = 410;
    const zoomGain = ctx.createGain();
    zoomGain.gain.value = 0;
    zoomOsc.connect(zoomGain);
    zoomGain.connect(master);
    zoomOsc.start();
    this.zoomOsc = zoomOsc;
    this.zoomGain = zoomGain;

    // 6. Procedural spooky dark-ambient VHS soundtrack
    this.spookyMusic = new SpookyMusicEngine(ctx, master);
    this.spookyMusic.setEnabled(this.musicEnabled);

    this.isInitialized = true;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.05);
    }
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.spookyMusic?.setEnabled(enabled);
  }

  public updateMusic(state: SpookyMusicContext): void {
    if (!this.isInitialized || !this.spookyMusic) return;
    this.spookyMusic.update(state);
  }

  public triggerAnomalySting(): void {
    if (!this.isInitialized || !this.spookyMusic || this.isMuted) return;
    this.spookyMusic.triggerAnomalySting();
  }

  public updateSpatial(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    sources: AudioSourceData[],
    isZooming: boolean,
  ): void {
    if (!this.isInitialized || !this.ctx || this.ctx.state !== 'running') return;

    let serverProx = 0;
    let fluorProx = 0;
    let ventProx = 0;
    let elecProx = 0;
    let nearestFlickerIntensity = 1;
    let nearestFlickerDist = 999;

    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const dx = s.x - playerX;
      const dz = s.z - playerZ;
      const distSq = dx * dx + dz * dz;
      if (distSq > 225) continue; // > 15m ignored

      const dist = Math.sqrt(distSq);
      const atten = Math.max(0, 1 - dist / 14.0);
      const shaped = atten * atten * s.intensity;

      if (s.type === 'server_rack') {
        serverProx += shaped;
      } else if (s.type === 'fluorescent') {
        const live = s.fixtureRef ? s.fixtureRef.currentIntensity : 1;
        fluorProx += shaped * (0.2 + live * 0.8);
        if (s.fixtureRef && s.fixtureRef.behavior === 'flicker' && dist < nearestFlickerDist) {
          nearestFlickerDist = dist;
          nearestFlickerIntensity = live;
        }
      } else if (s.type === 'vent') {
        ventProx += shaped;
      } else if (s.type === 'electrical') {
        elecProx += shaped;
      }
    }

    const now = this.ctx.currentTime;

    // Clamp summed proximity curves cleanly
    const serverLevel = Math.min(1.0, serverProx * 0.42);
    const fluorLevel = Math.min(1.0, fluorProx * 0.65);
    const ventLevel = Math.min(1.0, ventProx * 0.55);
    const elecLevel = Math.min(1.0, elecProx * 0.7);

    // Modulate ventilation bed with slow air-handler breathing + proximity to ceiling ducts
    if (this.ventGain && this.ventFilter) {
      const breath = 0.22 + Math.sin(elapsed * 0.27) * 0.03 + ventLevel * 0.26;
      this.ventGain.gain.setTargetAtTime(breath, now, 0.14);
      this.ventFilter.frequency.setTargetAtTime(125 + ventLevel * 190, now, 0.18);
    }

    // Electrical hum grows near junction boxes / transformers
    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(0.036 + elecLevel * 0.085, now, 0.12);
    }

    // Server rack fan roar & bearing whine
    if (this.serverFanGain && this.serverFanFilter && this.serverWhineGain) {
      this.serverFanGain.gain.setTargetAtTime(0.015 + serverLevel * 0.24, now, 0.12);
      this.serverFanFilter.frequency.setTargetAtTime(420 + serverLevel * 580, now, 0.15);
      this.serverWhineGain.gain.setTargetAtTime(0.001 + serverLevel * 0.016, now, 0.12);
    }

    // Fluorescent ballast buzz
    if (this.fluorGain && this.fluorFilter) {
      this.fluorGain.gain.setTargetAtTime(0.004 + fluorLevel * 0.052, now, 0.08);
      this.fluorFilter.frequency.setTargetAtTime(520 + fluorLevel * 420, now, 0.1);
    }

    // Trigger fluorescent crackle when nearby flickering tube stutters sharply
    this.crackleCooldown = Math.max(0, this.crackleCooldown - dt);
    if (nearestFlickerDist < 9.5) {
      const deltaLight = Math.abs(nearestFlickerIntensity - this.lastFlickerVal);
      if (deltaLight > 0.42 && this.crackleCooldown <= 0) {
        const gain = Math.max(0.02, (1 - nearestFlickerDist / 9.5) * 0.14);
        this.playFlickerCrackle(gain);
        this.crackleCooldown = 0.09 + Math.random() * 0.14;
      }
    }
    this.lastFlickerVal = nearestFlickerIntensity;

    // Stochastic hard-drive seek chatter when close to active server racks
    this.hddTimer -= dt;
    if (serverLevel > 0.14 && this.hddTimer <= 0) {
      this.playHardDriveClick(serverLevel);
      this.hddTimer = 0.055 + Math.random() * (0.38 - serverLevel * 0.24);
    }

    // Camcorder zoom motor whirr
    if (this.zoomGain && this.zoomOsc) {
      this.zoomGain.gain.setTargetAtTime(isZooming ? 0.022 : 0.0, now, 0.04);
      if (isZooming) {
        this.zoomOsc.frequency.setTargetAtTime(380 + Math.sin(elapsed * 24) * 14, now, 0.05);
      }
    }
  }

  private playHardDriveClick(proximity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.isMuted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2400 + Math.random() * 2600;
    filter.Q.value = 5.5;

    const gain = this.ctx.createGain();
    const vol = (0.02 + Math.random() * 0.055) * proximity;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.018);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 2.5, 0.024);
  }

  private playFlickerCrackle(volume: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.isMuted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 2.0, 0.05);
  }

  public playFootstep(isSprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.brownBuffer || this.isMuted) return;
    const now = this.ctx.currentTime;

    // Hollow raised-floor tile thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = (isSprinting ? 102 : 84) + Math.random() * 16;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.095);

    const thudGain = this.ctx.createGain();
    const vol = isSprinting ? 0.14 : 0.085;
    thudGain.gain.setValueAtTime(vol, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(thudGain);
    thudGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Subtle shoe scuff on perforated metal tile
    const scuff = this.ctx.createBufferSource();
    scuff.buffer = this.noiseBuffer ?? this.brownBuffer;
    const scuffFilter = this.ctx.createBiquadFilter();
    scuffFilter.type = 'bandpass';
    scuffFilter.frequency.value = 1250 + Math.random() * 450;
    scuffFilter.Q.value = 2.0;

    const scuffGain = this.ctx.createGain();
    scuffGain.gain.setValueAtTime(vol * 0.28, now);
    scuffGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

    scuff.connect(scuffFilter);
    scuffFilter.connect(scuffGain);
    scuffGain.connect(this.masterGain);
    scuff.start(now, Math.random() * 2.0, 0.07);
  }

  public playCamcorderClick(high = true): void {
    if (!this.ctx || !this.masterGain || this.isMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(high ? 1450 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(high ? 620 : 410, now + 0.025);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playTapeGlitch(intensity = 0.6): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.isMuted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.09 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.24);
  }

  public dispose(): void {
    this.spookyMusic?.dispose();
    this.spookyMusic = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.isInitialized = false;
  }
}
