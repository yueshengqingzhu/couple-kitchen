import type { EmoteId, PlayerInput } from '@couple-kitchen/shared';

export interface JoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
}

const MAX_RADIUS = 48;
const DEADZONE = 8;

export class InputController {
  private activeTouchId: number | null = null;
  private originX = 0;
  private originY = 0;
  private knobX = 0;
  private knobY = 0;
  private joyX = 0;
  private joyY = 0;

  private keysDown = new Set<string>();
  private pendingInteract = false;
  private pendingDashThrow = false;
  private pendingSwitchChef = false;
  private pendingEmote: EmoteId | null = null;
  private onInstantAction?: (kind: 'interact' | 'dash_throw' | 'switch' | 'emote') => void;

  private cleanupFns: Array<() => void> = [];

  setInstantActionHandler(fn: (kind: 'interact' | 'dash_throw' | 'switch' | 'emote') => void): void {
    this.onInstantAction = fn;
  }

  private haptic(ms = 12): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // iOS Safari ignores vibrate
      }
    }
  }

  handleJoystickTouchStart(identifier: number, x: number, y: number): void {
    if (this.activeTouchId !== null) return;
    this.activeTouchId = identifier;
    this.originX = x;
    this.originY = y;
    this.knobX = x;
    this.knobY = y;
    this.joyX = 0;
    this.joyY = 0;
  }

  handleJoystickTouchMove(identifier: number, x: number, y: number): void {
    if (this.activeTouchId !== identifier) return;
    const dx = x - this.originX;
    const dy = y - this.originY;
    const dist = Math.hypot(dx, dy);
    if (dist < DEADZONE) {
      this.knobX = x;
      this.knobY = y;
      this.joyX = 0;
      this.joyY = 0;
      return;
    }
    const clamped = Math.min(dist, MAX_RADIUS);
    const nx = dx / dist;
    const ny = dy / dist;
    this.knobX = this.originX + nx * clamped;
    this.knobY = this.originY + ny * clamped;
    const mag = clamped / MAX_RADIUS;
    this.joyX = nx * mag;
    this.joyY = ny * mag;
  }

  handleJoystickTouchEnd(identifier: number): void {
    if (this.activeTouchId !== identifier) return;
    this.resetJoystick();
  }

  handleJoystickTouchCancel(identifier: number): void {
    if (this.activeTouchId !== identifier) return;
    this.resetJoystick();
  }

  resetJoystick(): void {
    this.activeTouchId = null;
    this.joyX = 0;
    this.joyY = 0;
  }

  triggerInteract(): void {
    this.pendingInteract = true;
    this.haptic(12);
    this.onInstantAction?.('interact');
  }

  triggerDashThrow(): void {
    this.pendingDashThrow = true;
    this.haptic(18);
    this.onInstantAction?.('dash_throw');
  }

  triggerSwitchChef(): void {
    this.pendingSwitchChef = true;
    this.haptic(10);
    this.onInstantAction?.('switch');
  }

  triggerEmote(id: EmoteId): void {
    this.pendingEmote = id;
    this.haptic(10);
    this.onInstantAction?.('emote');
  }

  handleKeyDown(code: string): void {
    const isRepeat = this.keysDown.has(code);
    this.keysDown.add(code);
    if (isRepeat) return;

    if (code === 'Space' || code === 'KeyJ') {
      this.pendingInteract = true;
      this.onInstantAction?.('interact');
    } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
      this.pendingDashThrow = true;
      this.onInstantAction?.('dash_throw');
    } else if (code === 'Tab') {
      this.pendingSwitchChef = true;
      this.onInstantAction?.('switch');
    } else if (code === 'Digit1') {
      this.pendingEmote = 1;
      this.onInstantAction?.('emote');
    } else if (code === 'Digit2') {
      this.pendingEmote = 2;
      this.onInstantAction?.('emote');
    } else if (code === 'Digit3') {
      this.pendingEmote = 3;
      this.onInstantAction?.('emote');
    } else if (code === 'Digit4') {
      this.pendingEmote = 4;
      this.onInstantAction?.('emote');
    } else if (code === 'Digit5') {
      this.pendingEmote = 5;
      this.onInstantAction?.('emote');
    }
  }

  handleKeyUp(code: string): void {
    this.keysDown.delete(code);
  }

  attachTouchZone(el: HTMLElement): void {
    const onStart = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        this.handleJoystickTouchStart(t.identifier, t.clientX, t.clientY);
      }
    };
    const onMove = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        this.handleJoystickTouchMove(t.identifier, t.clientX, t.clientY);
      }
    };
    const onEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        this.handleJoystickTouchEnd(e.changedTouches[i].identifier);
      }
    };
    const onCancel = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        this.handleJoystickTouchCancel(e.changedTouches[i].identifier);
      }
    };

    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('touchcancel', onCancel, { passive: true });

    this.cleanupFns.push(() => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onCancel);
    });
  }

  attachKeyboard(): void {
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      this.handleKeyDown(e.code);
    };
    const onUp = (e: KeyboardEvent) => this.handleKeyUp(e.code);
    const onBlur = () => {
      this.keysDown.clear();
      this.resetJoystick();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    this.cleanupFns.push(() => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    });
  }

  detach(): void {
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
  }

  getJoystickVisual(): JoystickVisual {
    return {
      active: this.activeTouchId !== null,
      originX: this.originX,
      originY: this.originY,
      knobX: this.knobX,
      knobY: this.knobY,
    };
  }

  getMoveVector(): { moveX: number; moveY: number } {
    let moveX = this.joyX;
    let moveY = this.joyY;

    if (this.activeTouchId === null) {
      let kx = 0;
      let ky = 0;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) ky -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) ky += 1;
      const len = Math.hypot(kx, ky);
      if (len > 0) {
        moveX = kx / len;
        moveY = ky / len;
      }
    }
    return { moveX, moveY };
  }

  /**
   * Consume ONLY non-movement instant action flags (used to fire 0ms mid-tick
   * Interact / Emote / Throw packets without advancing movement seq ticks).
   */
  pollInstantActionsOnly(includeDashThrow: boolean): PlayerInput {
    const input: PlayerInput = {
      moveX: 0,
      moveY: 0,
      interactPressed: this.pendingInteract,
      dashThrowPressed: includeDashThrow ? this.pendingDashThrow : false,
      switchChefPressed: false,
      emoteId: this.pendingEmote,
    };
    this.pendingInteract = false;
    if (includeDashThrow) this.pendingDashThrow = false;
    this.pendingEmote = null;
    return input;
  }

  pollInput(): PlayerInput {
    const { moveX, moveY } = this.getMoveVector();

    const input: PlayerInput = {
      moveX,
      moveY,
      interactPressed: this.pendingInteract,
      dashThrowPressed: this.pendingDashThrow,
      switchChefPressed: this.pendingSwitchChef,
      emoteId: this.pendingEmote,
    };

    this.pendingInteract = false;
    this.pendingDashThrow = false;
    this.pendingSwitchChef = false;
    this.pendingEmote = null;
    return input;
  }
}
