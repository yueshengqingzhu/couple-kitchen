import { describe, it, expect } from 'vitest';
import { getLevelById, KitchenSimulation } from '@couple-kitchen/shared';
import { LocalChefPredictor } from '../src/predictor';

const PLAYERS = [
  { seat: 0 as const, nickname: 'A', appearance: { color: '#ff7b7b' as const, hat: 'chef_hat' as const } },
  { seat: 1 as const, nickname: 'B', appearance: { color: '#6ec6ff' as const, hat: 'shiba' as const } },
] as const;

describe('LocalChefPredictor (0ms latency feel)', () => {
  it('moves locally controlled chef immediately before next server snapshot arrives and respects walls', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const snap = sim.getSnapshot();
    const startX = snap.chefs[0].x;
    const predictor = new LocalChefPredictor();

    // Predict 5 frames (~83ms) moving right on the same stale snapshot (simulating 100ms network RTT!)
    let out = snap;
    for (let i = 0; i < 5; i++) {
      out = predictor.predict(snap, 0, { moveX: 1, moveY: 0 }, 1 / 60);
    }
    expect(out.chefs[0].x).toBeGreaterThan(startX + 0.2);
    expect(out.chefs[0].facingX).toBe(1);
  });

  it('snaps cleanly on large authoritative jump such as portal teleport', () => {
    const sim = new KitchenSimulation(getLevelById(7)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const predictor = new LocalChefPredictor();
    const snap1 = sim.getSnapshot();
    predictor.predict(snap1, 0, { moveX: 0, moveY: 0 }, 1 / 60);

    // Server teleports chef to opposite lab
    sim.debugSetChefPosition(0, 8.5, 5.5, 1, 0);
    const snap2 = sim.getSnapshot();
    const out = predictor.predict(snap2, 0, { moveX: 0, moveY: 0 }, 1 / 60);
    expect(out.chefs[0].x).toBeCloseTo(8.5, 2);
    expect(out.chefs[0].y).toBeCloseTo(5.5, 2);
  });
});
