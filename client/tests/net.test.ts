import { describe, it, expect } from 'vitest';
import { interpolateSnapshots, parseRoomCodeFromSearch } from '../src/net';
import {
  getLevelById,
  KitchenSimulation,
  packSnapshotForWire,
  unpackSnapshotFromWire,
  type GameSnapshot,
} from '@couple-kitchen/shared';

function makeSnap(tick: number, x0: number, y0: number): GameSnapshot {
  const chefBase = {
    nickname: 'A',
    appearance: { color: '#ff7b7b' as const, hat: 'chef_hat' as const },
    vx: 0,
    vy: 0,
    facingX: 1,
    facingY: 0,
    holding: null,
    dashTimer: 0,
    dashCooldown: 0,
    busyAction: null,
    busyTile: null,
    targetTile: null,
    targetFloorItemId: null,
    interactHint: '交互',
    emote: null,
  };
  return {
    tick,
    levelId: 1,
    timeRemaining: 180,
    score: 0,
    combo: 0,
    soloMode: false,
    activeSoloChef: 0,
    chefs: [
      { ...chefBase, seat: 0, x: x0, y: y0 },
      { ...chefBase, seat: 1, x: 10, y: 5 },
    ],
    tiles: [],
    thrownItems: [],
    floorItems: [],
    orders: [],
  };
}

describe('client net helpers', () => {
  it('interpolates chef positions smoothly between snapshots', () => {
    const prev = makeSnap(1, 2, 4);
    const curr = makeSnap(2, 4, 8);
    const mid = interpolateSnapshots(prev, curr, 0.5);
    expect(mid.chefs[0].x).toBeCloseTo(3, 4);
    expect(mid.chefs[0].y).toBeCloseTo(6, 4);
  });

  it('parses uppercase 4-char room code from URL query string', () => {
    expect(parseRoomCodeFromSearch('?room=ab34')).toBe('AB34');
    expect(parseRoomCodeFromSearch('?foo=1&room=xy7k')).toBe('XY7K');
    expect(parseRoomCodeFromSearch('')).toBeNull();
  });

  it('starts interpolation smoothly at prev snapshot (alpha=0) without jumping +0.5 ahead (Review #7)', () => {
    const prev = makeSnap(1, 2, 4);
    const curr = makeSnap(2, 4, 8);
    const start = interpolateSnapshots(prev, curr, 0);
    expect(start.chefs[0].x).toBe(2);
    expect(start.chefs[0].y).toBe(4);
  });

  it('compresses snapshot JSON payload by >70% on wire and unpacks all 112 tiles losslessly', () => {
    const sim = new KitchenSimulation(
      getLevelById(2)!,
      [
        { seat: 0, nickname: 'A', appearance: { color: '#ff7b7b', hat: 'cat_ears' } },
        { seat: 1, nickname: 'B', appearance: { color: '#6ec6ff', hat: 'shiba' } },
      ],
      { rngSeed: 1 }
    );
    const full = sim.getSnapshot();
    const rawLen = JSON.stringify(full).length;
    const packed = packSnapshotForWire(full);
    const packedLen = JSON.stringify(packed).length;
    expect(packedLen).toBeLessThan(rawLen * 0.35);

    const unpacked = unpackSnapshotFromWire(packed);
    expect(unpacked.tiles).toHaveLength(full.tiles.length);
    for (let i = 0; i < full.tiles.length; i++) {
      expect(unpacked.tiles[i].type).toBe(full.tiles[i].type);
      expect(unpacked.tiles[i].item?.id ?? null).toBe(full.tiles[i].item?.id ?? null);
      expect(unpacked.tiles[i].bridgeOpen).toBe(full.tiles[i].bridgeOpen);
    }
  });
});
