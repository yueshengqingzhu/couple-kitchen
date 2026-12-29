import type { GameEventType } from '@couple-kitchen/shared';

const MUTE_KEY = 'ck_audio_muted';

// 3 distinct cheerful Overcooked-inspired melodies matched to kitchen theme!
const BGM_TRACKS = {
  bistro: {
    mel: [
      523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
      523.25, 587.33, 659.25, 783.99, 880.0, 0, 783.99, 0,
      698.46, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 659.25,
      523.25, 659.25, 587.33, 493.88, 523.25, 0, 0, 0,
    ],
    bass: [
      130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0,
      130.81, 0, 164.81, 0, 174.61, 0, 196.0, 0,
      174.61, 0, 220.0, 0, 196.0, 0, 164.81, 0,
      146.83, 0, 196.0, 0, 130.81, 0, 196.0, 0,
    ],
  },
  asian: {
    // Bright pentatonic koto/marimba groove for Sushi, Hotpot, Nightmarket & Tea House!
    mel: [
      587.33, 659.25, 880.0, 659.25, 987.77, 880.0, 659.25, 587.33,
      440.0, 587.33, 659.25, 880.0, 987.77, 0, 880.0, 0,
      1174.66, 987.77, 880.0, 659.25, 587.33, 659.25, 880.0, 0,
      659.25, 587.33, 440.0, 587.33, 659.25, 0, 0, 0,
    ],
    bass: [
      146.83, 0, 220.0, 0, 146.83, 0, 220.0, 0,
      110.0, 0, 164.81, 0, 146.83, 0, 220.0, 0,
      196.0, 0, 220.0, 0, 146.83, 0, 220.0, 0,
      110.0, 0, 164.81, 0, 146.83, 0, 220.0, 0,
    ],
  },
  action: {
    // High-octane syncopated rush for Highway Trucks, Quantum Portals, Glacier & Volcano!
    mel: [
      659.25, 0, 783.99, 659.25, 987.77, 0, 880.0, 783.99,
      659.25, 783.99, 880.0, 987.77, 1046.5, 0, 987.77, 0,
      880.0, 783.99, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
      587.33, 659.25, 783.99, 659.25, 659.25, 0, 0, 0,
    ],
    bass: [
      164.81, 164.81, 0, 196.0, 146.83, 146.83, 0, 196.0,
      130.81, 130.81, 0, 164.81, 174.61, 0, 196.0, 0,
      174.61, 174.61, 0, 220.0, 196.0, 196.0, 0, 164.81,
      146.83, 0, 196.0, 0, 164.81, 0, 196.0, 0,
    ],
  },
} as const;

export type BgmStyle = keyof typeof BGM_TRACKS;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmRunning = false;
  private bgmUrgent = false;
  private bgmStyle: BgmStyle = 'bistro';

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
    if (muted) this.stopBgmTimer();
    else if (this.bgmRunning) this.scheduleBgmLoop();
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // ignore
    }
  }

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.bgmRunning && this.bgmTimer === null) {
      this.scheduleBgmLoop();
    }
  }

  startBgm(style: BgmStyle = 'bistro'): void {
    this.bgmStyle = style;
    this.bgmRunning = true;
    this.bgmStep = 0;
    this.stopBgmTimer();
    if (!this.muted) this.scheduleBgmLoop();
  }

  vibrate(pattern: number | number[]): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // ignore on unsupported devices
    }
  }

  stopBgm(): void {
    this.bgmRunning = false;
    this.bgmUrgent = false;
    this.stopBgmTimer();
  }

  setUrgentTempo(urgent: boolean): void {
    if (this.bgmUrgent === urgent) return;
    this.bgmUrgent = urgent;
    if (this.bgmRunning && !this.muted) {
      this.stopBgmTimer();
      this.scheduleBgmLoop();
    }
  }

  private stopBgmTimer(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmLoop(): void {
    if (typeof window === 'undefined' || this.bgmTimer !== null) return;
    const stepMs = this.bgmUrgent ? 165 : this.bgmStyle === 'action' ? 195 : 220;
    this.bgmTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const track = BGM_TRACKS[this.bgmStyle];
      const idx = this.bgmStep % track.mel.length;
      const mel = track.mel[idx];
      const bass = track.bass[idx];
      if (mel > 0) this.tone(mel, 0.14, this.bgmStyle === 'action' ? 'square' : 'triangle', this.bgmStyle === 'action' ? 0.028 : 0.042);
      if (bass > 0) this.tone(bass, 0.18, 'sine', 0.055);
      // Light rhythmic kitchen woodblock tick
      if (idx % 2 === 1) this.tone(idx % 4 === 1 ? 920 : 1240, 0.025, 'square', 0.015);
      this.bgmStep++;
    }, stepMs);
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delay = 0,
    endFreq?: number
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, gainPeak = 0.08): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  play(
    eventType: GameEventType | 'countdown' | 'go_bell' | 'final_tick' | 'chop_tick' | 'burn_warn' | 'match_end'
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    switch (eventType) {
      case 'pickup':
        this.tone(420, 0.06, 'triangle', 0.11, 0, 620);
        break;
      case 'chop_done':
        this.noiseBurst(0.06, 0.07);
        this.tone(540, 0.07, 'triangle', 0.1, 0, 740);
        this.tone(820, 0.1, 'triangle', 0.11, 0.06);
        break;
      case 'wash_done':
        this.tone(620, 0.08, 'sine', 0.11, 0, 960);
        this.tone(1040, 0.14, 'sine', 0.11, 0.08);
        break;
      case 'cook_done':
        this.tone(740, 0.09, 'triangle', 0.15, 0);
        this.tone(987.77, 0.18, 'triangle', 0.16, 0.09);
        break;
      case 'burn_fire':
        this.noiseBurst(0.18, 0.09);
        this.tone(580, 0.11, 'sawtooth', 0.12, 0, 420);
        this.tone(580, 0.13, 'sawtooth', 0.12, 0.14, 360);
        break;
      case 'extinguish_done':
        this.noiseBurst(0.22, 0.1);
        this.tone(360, 0.18, 'triangle', 0.12, 0, 780);
        break;
      case 'deliver_success':
        // Service bell ding + triumphant chord!
        this.tone(1318.5, 0.16, 'sine', 0.14, 0);
        this.tone(523.25, 0.09, 'triangle', 0.15, 0.04);
        this.tone(659.25, 0.09, 'triangle', 0.15, 0.11);
        this.tone(783.99, 0.12, 'triangle', 0.16, 0.18);
        this.tone(1046.5, 0.24, 'triangle', 0.18, 0.26);
        break;
      case 'deliver_fail':
      case 'order_expired':
        this.tone(250, 0.14, 'sawtooth', 0.11, 0, 165);
        this.tone(175, 0.22, 'sawtooth', 0.11, 0.14, 115);
        break;
      case 'invalid_combo':
        this.tone(230, 0.07, 'square', 0.07, 0, 180);
        break;
      case 'dash':
        this.noiseBurst(0.08, 0.05);
        this.tone(300, 0.1, 'sine', 0.09, 0, 650);
        break;
      case 'bump':
        this.tone(210, 0.11, 'triangle', 0.17, 0, 90);
        break;
      case 'throw':
        this.tone(380, 0.11, 'sine', 0.11, 0, 760);
        break;
      case 'catch':
        this.tone(640, 0.08, 'triangle', 0.14, 0, 960);
        break;
      case 'splash':
      case 'bridge_drop':
        this.noiseBurst(0.16, 0.09);
        this.tone(440, 0.18, 'sine', 0.12, 0, 140);
        break;
      case 'bridge_open':
        this.tone(330, 0.08, 'triangle', 0.1, 0, 520);
        break;
      case 'portal_warp':
        this.tone(420, 0.14, 'sine', 0.14, 0, 1280);
        this.tone(840, 0.14, 'triangle', 0.1, 0.06, 1680);
        break;
      case 'truck_horn':
        // Classic Overcooked semi-truck dual-tone air horn!
        this.tone(185, 0.28, 'sawtooth', 0.13, 0);
        this.tone(233, 0.28, 'sawtooth', 0.12, 0);
        this.tone(185, 0.34, 'sawtooth', 0.13, 0.34);
        this.tone(233, 0.34, 'sawtooth', 0.12, 0.34);
        break;
      case 'heart_boost':
        // Sweet magical ascending couple harp sparkle!
        this.tone(523.25, 0.1, 'sine', 0.14, 0);
        this.tone(659.25, 0.1, 'sine', 0.14, 0.06);
        this.tone(783.99, 0.12, 'sine', 0.15, 0.12);
        this.tone(1046.5, 0.22, 'triangle', 0.16, 0.18);
        this.tone(1318.5, 0.26, 'sine', 0.15, 0.24);
        break;
      case 'rush_hour':
        this.tone(440, 0.1, 'triangle', 0.15, 0);
        this.tone(587.33, 0.1, 'triangle', 0.15, 0.1);
        this.tone(880, 0.22, 'triangle', 0.17, 0.2);
        break;
      case 'emote':
        this.tone(720, 0.07, 'sine', 0.12, 0, 1020);
        break;
      case 'countdown':
        this.tone(587.33, 0.11, 'triangle', 0.16);
        break;
      case 'go_bell':
        this.tone(880, 0.12, 'triangle', 0.18, 0);
        this.tone(1318.5, 0.28, 'sine', 0.18, 0.07);
        break;
      case 'final_tick':
        this.tone(980, 0.06, 'square', 0.09);
        break;
      case 'chop_tick':
        // Crisp wooden cutting-board chop thunk!
        this.noiseBurst(0.035, 0.065);
        this.tone(320, 0.04, 'triangle', 0.08, 0, 180);
        break;
      case 'burn_warn':
        // Classic Overcooked pre-fire urgent beep!
        this.tone(880, 0.07, 'square', 0.09);
        this.tone(1174, 0.08, 'square', 0.09, 0.09);
        break;
      case 'match_end':
        this.tone(523.25, 0.12, 'triangle', 0.15, 0);
        this.tone(659.25, 0.12, 'triangle', 0.15, 0.12);
        this.tone(783.99, 0.12, 'triangle', 0.15, 0.24);
        this.tone(1046.5, 0.36, 'triangle', 0.18, 0.36);
        break;
    }
  }
}
