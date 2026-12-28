import { describe, it, expect } from 'vitest';
import { InputController } from '../src/input';

describe('InputController multi-touch isolation & keyboard fallback', () => {
  it('keeps active left-side joystick intact when right-side action button fires touchstart/touchend/touchcancel (Review Focus #5)', () => {
    const ctrl = new InputController();
    // Simulate left thumb starting joystick at (100, 200) and dragging right to (148, 200)
    ctrl.handleJoystickTouchStart(1, 100, 200);
    ctrl.handleJoystickTouchMove(1, 148, 200);

    let inp = ctrl.pollInput();
    expect(inp.moveX).toBeGreaterThan(0.9);
    expect(Math.abs(inp.moveY)).toBeLessThan(0.05);
    expect(ctrl.getJoystickVisual().active).toBe(true);

    // Right thumb (identifier 2) presses interact button, then cancels/ends
    ctrl.triggerInteract();
    ctrl.handleJoystickTouchEnd(2); // unrelated touch identifier must NOT drop joystick!
    ctrl.handleJoystickTouchCancel(2);

    inp = ctrl.pollInput();
    expect(inp.interactPressed).toBe(true);
    expect(inp.moveX).toBeGreaterThan(0.9);
    expect(ctrl.getJoystickVisual().active).toBe(true);

    // Subsequent poll clears edge-triggered interactPressed while keeping joystick vector
    inp = ctrl.pollInput();
    expect(inp.interactPressed).toBe(false);
    expect(inp.moveX).toBeGreaterThan(0.9);

    // Releasing identifier 1 resets joystick cleanly
    ctrl.handleJoystickTouchEnd(1);
    inp = ctrl.pollInput();
    expect(inp.moveX).toBe(0);
    expect(inp.moveY).toBe(0);
    expect(ctrl.getJoystickVisual().active).toBe(false);
  });

  it('normalizes diagonal keyboard movement and edge-triggers interact, dash/throw, solo switch, and emotes', () => {
    const ctrl = new InputController();
    ctrl.handleKeyDown('KeyW');
    ctrl.handleKeyDown('KeyD');
    ctrl.handleKeyDown('Space');
    ctrl.handleKeyDown('ShiftLeft');
    ctrl.handleKeyDown('Tab');
    ctrl.handleKeyDown('Digit3');

    const inp1 = ctrl.pollInput();
    expect(Math.hypot(inp1.moveX, inp1.moveY)).toBeCloseTo(1, 3);
    expect(inp1.moveX).toBeGreaterThan(0);
    expect(inp1.moveY).toBeLessThan(0);
    expect(inp1.interactPressed).toBe(true);
    expect(inp1.dashThrowPressed).toBe(true);
    expect(inp1.switchChefPressed).toBe(true);
    expect(inp1.emoteId).toBe(3);

    const inp2 = ctrl.pollInput();
    expect(inp2.interactPressed).toBe(false);
    expect(inp2.dashThrowPressed).toBe(false);
    expect(inp2.switchChefPressed).toBe(false);
    expect(inp2.emoteId).toBeNull();

    ctrl.handleKeyUp('KeyW');
    ctrl.handleKeyUp('KeyD');
    const inp3 = ctrl.pollInput();
    expect(inp3.moveX).toBe(0);
    expect(inp3.moveY).toBe(0);
  });
});
