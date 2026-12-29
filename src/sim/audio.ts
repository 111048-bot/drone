/**
 * Zero-dependency Web Audio synthesizer for Drone Soccer:
 * - 4-channel blended brushless motor whine synced to real motor RPMs
 * - High-speed prop-wash airflow bandpass noise
 * - Collision thuds (net / rim / defender cage)
 * - Stall overload chirp, gear shift click, and goal horn buzzer
 */
export class DroneAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private motorOscs: OscillatorNode[] = [];
  private motorGains: GainNode[] = [];
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private muted = false;
  private started = false;

  public unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.22;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Subtle low-pass so motor whine feels silky rather than harsh
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 1850;
      lpf.Q.value = 0.7;
      lpf.connect(master);

      // 4 brushless motors slightly detuned for realistic harmonic beating
      const detunes = [-8, 5, -3, 10];
      for (let i = 0; i < 4; i++) {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = 110;
        osc.detune.value = detunes[i];

        const gain = ctx.createGain();
        gain.gain.value = 0.0;

        osc.connect(gain);
        gain.connect(lpf);
        osc.start();

        this.motorOscs.push(osc);
        this.motorGains.push(gain);
      }

      // Prop-wash airflow noise buffer (2 seconds looped)
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 1.1;
      this.noiseFilter = bp;

      const nGain = ctx.createGain();
      nGain.gain.value = 0;
      this.noiseGain = nGain;

      noiseSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(master);
      noiseSrc.start();

      this.started = true;
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.22, this.ctx.currentTime, 0.03);
    }
  }

  public updateMotors(rpmNorms: [number, number, number, number], airspeedMs: number, stalled: boolean): void {
    if (!this.started || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    let sumNorm = 0;
    for (let i = 0; i < 4; i++) {
      const n = Math.max(0, Math.min(1.2, rpmNorms[i]));
      sumNorm += n;
      // Brushless pitch tracks RPM (idle ~130Hz, full throttle ~580Hz)
      const targetFreq = stalled ? 75 : 120 + n * 440;
      const targetVol = stalled ? 0.008 : 0.015 + Math.pow(n, 1.35) * 0.055;
      this.motorOscs[i].frequency.setTargetAtTime(targetFreq, now, 0.03);
      this.motorGains[i].gain.setTargetAtTime(targetVol, now, 0.035);
    }

    if (this.noiseFilter && this.noiseGain) {
      const avg = sumNorm / 4;
      const windFreq = 260 + avg * 520 + Math.min(16, airspeedMs) * 45;
      const windVol = Math.min(0.14, avg * 0.045 + airspeedMs * 0.006);
      this.noiseFilter.frequency.setTargetAtTime(windFreq, now, 0.05);
      this.noiseGain.gain.setTargetAtTime(windVol, now, 0.05);
    }
  }

  public playImpact(kind: 'net' | 'rim' | 'drone', intensity: number): void {
    if (!this.started || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.05, Math.min(1, intensity));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (kind === 'rim') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
      gain.gain.setValueAtTime(0.32 * amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else if (kind === 'drone') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.11);
      gain.gain.setValueAtTime(0.24 * amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      gain.gain.setValueAtTime(0.2 * amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    }

    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playGoalHorn(): void {
    if (!this.started || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.28, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playStallAlert(): void {
    if (!this.started || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.12;
      osc.frequency.setValueAtTime(880, t);
      osc.frequency.setValueAtTime(620, t + 0.055);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  public playClick(pitch = 640): void {
    if (!this.started || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.035);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.motorOscs = [];
    this.motorGains = [];
    this.started = false;
  }
}
