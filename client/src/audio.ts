import type { GameEventType } from '@couple-kitchen/shared';

const MUTE_KEY = 'ck_audio_muted';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    this.muted = this.loadMute();
  }

  private loadMute(): boolean {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // ignore
    }
  }

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delay = 0,
    endFreq?: number
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(eventType: GameEventType | 'countdown' | 'match_end'): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    switch (eventType) {
      case 'pickup':
        this.tone(420, 0.06, 'triangle', 0.1, 0, 560);
        break;
      case 'chop_done':
        this.tone(520, 0.06, 'square', 0.08, 0, 660);
        this.tone(720, 0.09, 'triangle', 0.1, 0.06);
        break;
      case 'wash_done':
        this.tone(580, 0.08, 'sine', 0.1, 0, 880);
        this.tone(920, 0.12, 'sine', 0.1, 0.08);
        break;
      case 'cook_done':
        this.tone(660, 0.1, 'triangle', 0.14, 0);
        this.tone(880, 0.16, 'triangle', 0.15, 0.1);
        break;
      case 'burn_fire':
        this.tone(520, 0.12, 'sawtooth', 0.12, 0, 380);
        this.tone(520, 0.14, 'sawtooth', 0.12, 0.15, 340);
        break;
      case 'extinguish_done':
        this.tone(320, 0.18, 'triangle', 0.12, 0, 740);
        break;
      case 'deliver_success':
        this.tone(523, 0.09, 'triangle', 0.15, 0);
        this.tone(659, 0.09, 'triangle', 0.15, 0.08);
        this.tone(784, 0.12, 'triangle', 0.16, 0.16);
        this.tone(1046, 0.22, 'triangle', 0.18, 0.25);
        break;
      case 'deliver_fail':
      case 'order_expired':
        this.tone(260, 0.14, 'sawtooth', 0.11, 0, 170);
        this.tone(180, 0.2, 'sawtooth', 0.11, 0.14, 120);
        break;
      case 'invalid_combo':
        this.tone(220, 0.08, 'square', 0.07, 0, 180);
        break;
      case 'dash':
        this.tone(300, 0.1, 'sine', 0.09, 0, 620);
        break;
      case 'bump':
        this.tone(190, 0.1, 'triangle', 0.16, 0, 95);
        break;
      case 'throw':
        this.tone(360, 0.12, 'sine', 0.11, 0, 720);
        break;
      case 'catch':
        this.tone(620, 0.08, 'triangle', 0.13, 0, 930);
        break;
      case 'splash':
        this.tone(440, 0.18, 'sine', 0.12, 0, 140);
        break;
      case 'emote':
        this.tone(700, 0.07, 'sine', 0.11, 0, 980);
        break;
      case 'countdown':
        this.tone(540, 0.08, 'triangle', 0.12);
        break;
      case 'match_end':
        this.tone(523, 0.12, 'triangle', 0.15, 0);
        this.tone(659, 0.12, 'triangle', 0.15, 0.12);
        this.tone(784, 0.12, 'triangle', 0.15, 0.24);
        this.tone(1046, 0.35, 'triangle', 0.18, 0.36);
        break;
    }
  }
}
