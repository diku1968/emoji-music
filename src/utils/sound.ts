/**
 * Synthesized Web Audio API feedback chimes for Family Music Night.
 * Zero external audio assets required; respects user mute preference.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, startOffset = 0, gainPeak = 0.08) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTick(urgent = false) {
    this.playTone(urgent ? 880 : 540, 0.06, 'triangle', 0, urgent ? 0.07 : 0.035);
  }

  playCorrect() {
    this.playTone(523.25, 0.14, 'sine', 0, 0.09);
    this.playTone(659.25, 0.14, 'sine', 0.09, 0.09);
    this.playTone(783.99, 0.28, 'sine', 0.18, 0.1);
  }

  playWrong() {
    this.playTone(260, 0.16, 'sawtooth', 0, 0.055);
    this.playTone(205, 0.24, 'sawtooth', 0.13, 0.05);
  }

  playReveal() {
    this.playTone(440, 0.12, 'triangle', 0, 0.07);
    this.playTone(554.37, 0.12, 'triangle', 0.08, 0.07);
    this.playTone(659.25, 0.25, 'triangle', 0.16, 0.08);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.45 : 0.15, 'triangle', idx * 0.11, 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();
