export type AudioPreset = "neutral" | "bass" | "vocal";

/**
 * Studio Web Audio synthesizer + FFT AnalyserNode.
 * Generates a warm, royalty-free, studio-mastered ambient acoustic showcase
 * with real-time 32-bin frequency data for the GLSL Wave Shader.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private oscNodes: OscillatorNode[] = [];
  private lfoNode: OscillatorNode | null = null;
  private pulseTimer: number | null = null;
  private isPlaying = false;
  private preset: AudioPreset = "neutral";
  public readonly spectrum = new Float32Array(32);

  public get playing(): boolean {
    return this.isPlaying;
  }

  public get currentPreset(): AudioPreset {
    return this.preset;
  }

  public setPreset(preset: AudioPreset) {
    this.preset = preset;
    if (!this.ctx || !this.filterNode) return;
    const now = this.ctx.currentTime;
    if (preset === "bass") {
      this.filterNode.type = "lowpass";
      this.filterNode.frequency.setTargetAtTime(620, now, 0.25);
      this.filterNode.Q.setTargetAtTime(3.2, now, 0.25);
    } else if (preset === "vocal") {
      this.filterNode.type = "bandpass";
      this.filterNode.frequency.setTargetAtTime(1450, now, 0.25);
      this.filterNode.Q.setTargetAtTime(1.1, now, 0.25);
    } else {
      this.filterNode.type = "lowpass";
      this.filterNode.frequency.setTargetAtTime(2800, now, 0.25);
      this.filterNode.Q.setTargetAtTime(0.8, now, 0.25);
    }
  }

  public async toggle(): Promise<boolean> {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    await this.start();
    return true;
  }

  public async start() {
    if (this.isPlaying) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.82;
    this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    this.filterNode = this.ctx.createBiquadFilter();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.22, now + 0.8);

    this.filterNode.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this.setPreset(this.preset);

    // Rich studio chord pad (D minor 9th harmonic voicing)
    const freqs = [73.42, 110.0, 146.83, 220.0, 261.63, 329.63, 440.0];
    this.oscNodes = freqs.map((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx < 2 ? "sine" : idx < 4 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, now);
      osc.detune.setValueAtTime((idx - 3) * 3.5, now);
      gain.gain.setValueAtTime(idx < 2 ? 0.24 : 0.08, now);
      osc.connect(gain);
      gain.connect(this.filterNode!);
      osc.start(now);
      return osc;
    });

    // Slow breathing LFO on filter cutoff
    this.lfoNode = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    this.lfoNode.frequency.setValueAtTime(0.35, now);
    lfoGain.gain.setValueAtTime(340, now);
    this.lfoNode.connect(lfoGain);
    lfoGain.connect(this.filterNode.frequency);
    this.lfoNode.start(now);

    // Subtle studio sub-bass pulse every 750ms
    const triggerPulse = () => {
      if (!this.ctx || !this.filterNode || !this.isPlaying) return;
      const t = this.ctx.currentTime;
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = "sine";
      const baseFreq = this.preset === "bass" ? 96 : this.preset === "vocal" ? 196 : 115;
      sub.frequency.setValueAtTime(baseFreq, t);
      sub.frequency.exponentialRampToValueAtTime(42, t + 0.34);
      subGain.gain.setValueAtTime(0.001, t);
      subGain.gain.linearRampToValueAtTime(this.preset === "bass" ? 0.42 : 0.26, t + 0.03);
      subGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.58);
      sub.connect(subGain);
      subGain.connect(this.filterNode);
      sub.start(t);
      sub.stop(t + 0.62);
    };

    this.isPlaying = true;
    triggerPulse();
    this.pulseTimer = window.setInterval(triggerPulse, 750);
  }

  public stop() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    if (this.pulseTimer !== null) {
      clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
    const oscs = this.oscNodes;
    const lfo = this.lfoNode;
    this.oscNodes = [];
    this.lfoNode = null;
    window.setTimeout(() => {
      oscs.forEach((o) => {
        try { o.stop(); o.disconnect(); } catch { /* noop */ }
      });
      if (lfo) {
        try { lfo.stop(); lfo.disconnect(); } catch { /* noop */ }
      }
    }, 320);
  }

  public update(time: number): { bass: number; mid: number; high: number } {
    if (this.isPlaying && this.analyser && this.freqData) {
      this.analyser.getByteFrequencyData(this.freqData);
      for (let i = 0; i < 32; i++) {
        const val = (this.freqData[i] || 0) / 255;
        this.spectrum[i] = this.spectrum[i] * 0.7 + val * 0.3;
      }
    } else {
      // Organic studio idle harmonic wave even before audio play
      const presetBoost = this.preset === "bass" ? 1.35 : this.preset === "vocal" ? 0.9 : 1.0;
      for (let i = 0; i < 32; i++) {
        const norm = i / 31;
        const wave =
          0.32 * Math.sin(time * 2.1 - norm * 5.5) +
          0.22 * Math.cos(time * 3.4 + norm * 8.2) +
          0.46;
        const envelope = Math.exp(-Math.pow((norm - (this.preset === "vocal" ? 0.55 : 0.25)) * 2.4, 2));
        const target = Math.max(0.06, Math.min(0.88, wave * (0.35 + envelope * 0.65) * presetBoost * 0.68));
        this.spectrum[i] = this.spectrum[i] * 0.85 + target * 0.15;
      }
    }

    let bass = 0;
    let mid = 0;
    let high = 0;
    for (let i = 0; i < 6; i++) bass += this.spectrum[i];
    for (let i = 6; i < 18; i++) mid += this.spectrum[i];
    for (let i = 18; i < 32; i++) high += this.spectrum[i];
    return {
      bass: bass / 6,
      mid: mid / 12,
      high: high / 14
    };
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
