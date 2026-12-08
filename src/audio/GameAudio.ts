/**
 * Tiny WebAudio synth — no sound files shipped, so the APK stays small and
 * every effect is generated on the device.
 */

export type SoundName = 'hit' | 'miss' | 'ui' | 'start' | 'gameover';

type Ctx = AudioContext;

interface Tone {
  type: OscillatorType;
  from: number;
  to: number;
  duration: number;
  gain: number;
  delay?: number;
}

const TONES: Record<SoundName, Tone[]> = {
  hit: [{ type: 'triangle', from: 620, to: 1180, duration: 0.11, gain: 0.16 }],
  miss: [{ type: 'sine', from: 220, to: 130, duration: 0.14, gain: 0.1 }],
  ui: [{ type: 'square', from: 520, to: 660, duration: 0.05, gain: 0.07 }],
  start: [
    { type: 'triangle', from: 520, to: 780, duration: 0.1, gain: 0.12 },
    { type: 'triangle', from: 780, to: 1180, duration: 0.14, gain: 0.12, delay: 0.1 },
  ],
  gameover: [
    { type: 'triangle', from: 880, to: 880, duration: 0.14, gain: 0.13 },
    { type: 'triangle', from: 660, to: 660, duration: 0.14, gain: 0.13, delay: 0.16 },
    { type: 'triangle', from: 440, to: 320, duration: 0.36, gain: 0.14, delay: 0.32 },
  ],
};

export class GameAudio {
  private ctx: Ctx | null = null;
  private enabled = true;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** Must be called from a user gesture the first time (Android autoplay rules). */
  unlock(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  private ensureContext(): Ctx | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    for (const tone of TONES[name]) {
      const start = now + (tone.delay ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.from, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, tone.to), start + tone.duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tone.gain, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + tone.duration + 0.02);
    }
  }
}

export const audio = new GameAudio();
