import { describe, it, expect } from 'vitest';
import { RoomManager } from '../src/roomManager';
import type { ChefAppearance } from '@couple-kitchen/shared';

const A1: ChefAppearance = { color: '#ff7b7b', hat: 'cat_ears' };
const A2: ChefAppearance = { color: '#6ec6ff', hat: 'chef_hat' };

describe('RoomManager lifecycle & pause-reconnect state machine', () => {
  it('creates 4-char unambiguous room codes, joins 2nd player, and rejects 3rd player', () => {
    const rm = new RoomManager();
    const c1 = rm.createRoom('conn1', '小甜', A1);
    expect(c1.room.code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
    expect(c1.seat).toBe(0);

    const c2 = rm.joinRoom(c1.room.code, 'conn2', '小憨', A2);
    expect(c2.ok).toBe(true);
    if (c2.ok) {
      expect(c2.seat).toBe(1);
    }

    const c3 = rm.joinRoom(c1.room.code, 'conn3', '第三者', A1);
    expect(c3.ok).toBe(false);
    if (!c3.ok) {
      expect(c3.error).toContain('满');
    }
  });

  it('starts 2-player co-op only when both ready, and allows 1-player solo practice immediately', () => {
    const rm = new RoomManager();
    const solo = rm.createRoom('solo1', '单人厨', A1);
    const soloStart = rm.startMatch('solo1', true);
    expect(soloStart.ok).toBe(true);
    expect(rm.getRoomState(solo.room.code)?.phase).toBe('playing');
    expect(rm.getRoomState(solo.room.code)?.soloMode).toBe(true);

    const duo = rm.createRoom('p1', '甲', A1);
    rm.joinRoom(duo.room.code, 'p2', '乙', A2);
    expect(rm.startMatch('p1', false).ok).toBe(false);
    rm.setReady('p1', true);
    rm.setReady('p2', true);
    expect(rm.startMatch('p1', false).ok).toBe(true);
    expect(rm.getRoomState(duo.room.code)?.phase).toBe('playing');
  });

  it('pauses on disconnect (freezing sim clock), resumes with 3s countdown, and handles overlapping disconnect during resume (Review Focus #2)', () => {
    const rm = new RoomManager();
    const { room, playerToken: tok1 } = rm.createRoom('p1', '甲', A1);
    const j2 = rm.joinRoom(room.code, 'p2', '乙', A2);
    if (!j2.ok) throw new Error('expected join');
    const tok2 = j2.playerToken;

    rm.setReady('p1', true);
    rm.setReady('p2', true);
    rm.startMatch('p1', false);

    // Advance 1s of gameplay
    for (let i = 0; i < 30; i++) rm.tickAll(1 / 30, 1000 + i * 33);
    const timeBeforeDisconnect = room.simulation!.getSnapshot().timeRemaining;
    expect(timeBeforeDisconnect).toBeLessThan(180);

    // Player 2 disconnects -> paused, 30s grace, simulation clock frozen
    rm.handleDisconnect('p2', 2000);
    expect(rm.getRoomState(room.code)?.phase).toBe('paused');
    expect(rm.getRoomState(room.code)?.pauseRemainingSec).toBeCloseTo(30, 0);

    for (let i = 0; i < 60; i++) rm.tickAll(1 / 30, 2000 + i * 33);
    expect(room.simulation!.getSnapshot().timeRemaining).toBe(timeBeforeDisconnect);
    expect(rm.getRoomState(room.code)?.pauseRemainingSec).toBeCloseTo(28, 0);

    // Player 2 reconnects -> enters 3s resuming countdown
    const r2 = rm.joinRoom(room.code, 'p2_new', '乙', A2, tok2);
    expect(r2.ok).toBe(true);
    expect(rm.getRoomState(room.code)?.phase).toBe('resuming');
    expect(rm.getRoomState(room.code)?.resumeCountdownSec).toBeCloseTo(3, 0);

    // Advance 1s into resuming, then Player 1 disconnects -> cleanly returns to paused (30s) without deadlocking
    for (let i = 0; i < 30; i++) rm.tickAll(1 / 30, 4000 + i * 33);
    rm.handleDisconnect('p1', 5000);
    expect(rm.getRoomState(room.code)?.phase).toBe('paused');
    expect(rm.getRoomState(room.code)?.pauseRemainingSec).toBeCloseTo(30, 0);

    // Player 1 reconnects -> resuming 3s -> after 3.1s back to playing and clock ticks again
    const r1 = rm.joinRoom(room.code, 'p1_new', '甲', A1, tok1);
    expect(r1.ok).toBe(true);
    expect(rm.getRoomState(room.code)?.phase).toBe('resuming');

    for (let i = 0; i < 100; i++) rm.tickAll(1 / 30, 6000 + i * 33);
    expect(rm.getRoomState(room.code)?.phase).toBe('playing');
    expect(room.simulation!.getSnapshot().timeRemaining).toBeLessThan(timeBeforeDisconnect);

    // Early exit during pause returns cleanly to lobby
    rm.handleDisconnect('p2_new', 10000);
    expect(rm.getRoomState(room.code)?.phase).toBe('paused');
    rm.endMatchEarly('p1_new');
    expect(rm.getRoomState(room.code)?.phase).toBe('lobby');
  });

  it('allows host instant 2-player rematch from finished phase without soft-lock (Review #1)', () => {
    const rm = new RoomManager();
    const { room } = rm.createRoom('p1', '甲', A1);
    rm.joinRoom(room.code, 'p2', '乙', A2);
    rm.setReady('p1', true);
    rm.setReady('p2', true);
    rm.startMatch('p1', false);

    // Run match to completion (180s)
    for (let i = 0; i < 180 * 30 + 5; i++) {
      rm.tickAll(1 / 30, 1000 + i * 33);
    }
    expect(rm.getRoomState(room.code)?.phase).toBe('finished');

    // Host clicks rematch immediately without needing lobby ready toggle
    const rematch = rm.startMatch('p1', false);
    expect(rematch.ok).toBe(true);
    expect(rm.getRoomState(room.code)?.phase).toBe('playing');
  });

  it('updates disconnectedName accurately when both players drop and one returns first (Review #5)', () => {
    const rm = new RoomManager();
    const { room, playerToken: tok1 } = rm.createRoom('p1', '甲', A1);
    const j2 = rm.joinRoom(room.code, 'p2', '乙', A2);
    if (!j2.ok) throw new Error('expected join');
    rm.setReady('p1', true);
    rm.setReady('p2', true);
    rm.startMatch('p1', false);

    rm.handleDisconnect('p2', 1000);
    rm.handleDisconnect('p1', 1100);
    expect(rm.getRoomState(room.code)?.disconnectedName).toBe('甲');

    // Player 1 returns first -> still waiting on Player 2 ('乙'), NOT '甲'!
    const r1 = rm.joinRoom(room.code, 'p1_back', '甲', A1, tok1);
    expect(r1.ok).toBe(true);
    expect(rm.getRoomState(room.code)?.phase).toBe('paused');
    expect(rm.getRoomState(room.code)?.disconnectedName).toBe('乙');
  });
});
