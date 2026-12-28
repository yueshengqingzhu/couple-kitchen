import { describe, it, expect } from 'vitest';
import { getLevelById } from '../src/levels';
import { KitchenSimulation } from '../src/simulation';
import type { PlayerInput } from '../src/types';

const IDLE: PlayerInput = {
  moveX: 0,
  moveY: 0,
  interactPressed: false,
  dashThrowPressed: false,
};

const PLAYERS = [
  { seat: 0 as const, nickname: '小甜', appearance: { color: '#ff7b7b' as const, hat: 'cat_ears' as const } },
  { seat: 1 as const, nickname: '小憨', appearance: { color: '#6ec6ff' as const, hat: 'chef_hat' as const } },
] as const;

function stepSeconds(sim: KitchenSimulation, seconds: number, dt = 1 / 30) {
  const steps = Math.round(seconds / dt);
  const events = [];
  for (let i = 0; i < steps; i++) {
    events.push(...sim.step(dt));
  }
  return events;
}

describe('KitchenSimulation core mechanics', () => {
  it('moves chefs smoothly within walkable bounds and triggers dash bump with 0.8s cooldown', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Place chefs adjacent to test dash bump
    sim.debugSetChefPosition(0, 5.0, 2.0, 1, 0);
    sim.debugSetChefPosition(1, 5.9, 2.0, -1, 0);

    sim.setPlayerInput(0, { ...IDLE, moveX: 1, dashThrowPressed: true });
    const events = stepSeconds(sim, 0.25);
    expect(events.some((e) => e.type === 'dash')).toBe(true);
    expect(events.some((e) => e.type === 'bump')).toBe(true);

    const snap = sim.getSnapshot();
    expect(snap.chefs[1].x).toBeGreaterThan(5.9);
    expect(snap.chefs[0].dashCooldown).toBeGreaterThan(0);

    // Attempting second dash immediately should not dash
    sim.setPlayerInput(0, { ...IDLE, moveX: 1, dashThrowPressed: true });
    const ev2 = sim.step(1 / 30);
    expect(ev2.some((e) => e.type === 'dash')).toBe(false);
  });

  it('resolves simultaneous interact race on the same tile cleanly without item duplication (Review Focus #1)', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Plate 1 is at (5, 3). Place Chef 0 above at (5, 2) facing down, Chef 1 below at (5, 4) facing up.
    sim.debugSetChefPosition(0, 5.5, 2.4, 0, 1);
    sim.debugSetChefPosition(1, 5.5, 4.6, 0, -1);

    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.setPlayerInput(1, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);

    const snap = sim.getSnapshot();
    const heldCount = (snap.chefs[0].holding ? 1 : 0) + (snap.chefs[1].holding ? 1 : 0);
    expect(heldCount).toBe(1);
    const tile = snap.tiles.find((t) => t.x === 5 && t.y === 3)!;
    expect(tile.item).toBeNull();
  });

  it('auto-chops on tap in 2.0s and pauses/preserves progress when chef moves away', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Chopping board at (3, 0). Stand at (3.5, 1.4) facing up.
    sim.debugSetChefPosition(0, 3.5, 1.4, 0, -1);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 't1', ingredient: 'tomato', state: 'raw' });

    // Place tomato on chopping board
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    expect(sim.getSnapshot().chefs[0].holding).toBeNull();

    // Tap interact once to start chopping
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);
    stepSeconds(sim, 1.0);

    let tile = sim.getSnapshot().tiles.find((t) => t.x === 3 && t.y === 0)!;
    expect(tile.item?.kind).toBe('ingredient');
    if (tile.item?.kind === 'ingredient') {
      expect(tile.item.state).toBe('raw');
      expect(tile.item.chopProgress).toBeGreaterThan(0.4);
    }

    // Move away -> cancels chopping, preserves progress
    sim.setPlayerInput(0, { ...IDLE, moveY: 1 });
    sim.step(1 / 30);
    expect(sim.getSnapshot().chefs[0].busyAction).toBeNull();

    // Return & resume for remaining ~1.1s -> finishes
    sim.debugSetChefPosition(0, 3.5, 1.4, 0, -1);
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);
    const ev = stepSeconds(sim, 1.2);
    expect(ev.some((e) => e.type === 'chop_done')).toBe(true);

    tile = sim.getSnapshot().tiles.find((t) => t.x === 3 && t.y === 0)!;
    if (tile.item?.kind === 'ingredient') {
      expect(tile.item.state).toBe('chopped');
    }
  });

  it('cooks patty in pan (5s), burns & ignites after 6s grace, spreads after 8s, and extinguishes in 1.5s', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Stove + pan at (8, 0). Stand at (8.5, 1.4) facing up.
    sim.debugSetChefPosition(0, 8.5, 1.4, 0, -1);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'p1', ingredient: 'patty', state: 'chopped' });

    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);

    const cookEvents = stepSeconds(sim, 5.2);
    expect(cookEvents.some((e) => e.type === 'cook_done')).toBe(true);
    let stove = sim.getSnapshot().tiles.find((t) => t.x === 8 && t.y === 0)!;
    expect(stove.item?.kind === 'cookware' && stove.item.state).toBe('cooked');
    expect(stove.onFire).toBe(false);

    // Wait 6.2s -> burns and catches fire
    const burnEvents = stepSeconds(sim, 6.2);
    expect(burnEvents.some((e) => e.type === 'burn_fire')).toBe(true);
    stove = sim.getSnapshot().tiles.find((t) => t.x === 8 && t.y === 0)!;
    expect(stove.onFire).toBe(true);
    expect(stove.item?.kind === 'cookware' && stove.item.state).toBe('burnt');

    // Wait 8.2s -> fire spreads to an adjacent tile
    stepSeconds(sim, 8.2);
    const burningTiles = sim.getSnapshot().tiles.filter((t) => t.onFire);
    expect(burningTiles.length).toBeGreaterThanOrEqual(2);

    // Extinguish stove in 1.5s
    sim.debugSetChefHolding(0, { kind: 'extinguisher', id: 'ext_test' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);
    const extEvents = stepSeconds(sim, 1.7);
    expect(extEvents.some((e) => e.type === 'extinguish_done')).toBe(true);
    stove = sim.getSnapshot().tiles.find((t) => t.x === 8 && t.y === 0)!;
    expect(stove.onFire).toBe(false);
  });

  it('upgrades cooked tomato+beef hotpot with shrimp during grace window and rejects invalid bun', () => {
    const sim = new KitchenSimulation(getLevelById(4)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 2 });
    // Stove + pot at (8, 0)
    sim.debugSetChefPosition(0, 8.5, 1.4, 0, -1);

    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 't1', ingredient: 'tomato', state: 'chopped' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);

    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'b1', ingredient: 'beef', state: 'raw' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);

    stepSeconds(sim, 7.6);
    let stove = sim.getSnapshot().tiles.find((t) => t.x === 8 && t.y === 0)!;
    expect(stove.item?.kind === 'cookware' && stove.item.state).toBe('cooked');

    // Invalid bun is gently rejected
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'bad', ingredient: 'bun', state: 'raw' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    const badEv = sim.step(1 / 30);
    expect(badEv.some((e) => e.type === 'invalid_combo')).toBe(true);
    expect(sim.getSnapshot().chefs[0].holding).not.toBeNull();

    // Valid shrimp upgrades to deluxe_hotpot after +2.5s
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 's1', ingredient: 'shrimp', state: 'raw' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);
    expect(sim.getSnapshot().chefs[0].holding).toBeNull();

    stepSeconds(sim, 2.7);
    stove = sim.getSnapshot().tiles.find((t) => t.x === 8 && t.y === 0)!;
    expect(stove.item?.kind === 'cookware' && stove.item.state).toBe('cooked');
    expect(stove.item?.kind === 'cookware' && stove.item.contents).toHaveLength(3);
  });

  it('scores serving with combo multiplier, returns dirty plate after 4s, and washes plate in 2s', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    sim.debugSetOrders([
      { id: 'o1', dishId: 'classic_burger', timeRemaining: 45, maxTime: 50, createdAtSec: 0 },
      { id: 'o2', dishId: 'classic_burger', timeRemaining: 50, maxTime: 50, createdAtSec: 2 },
    ]);

    // Serving window at (13, 1); plate_return at (13, 2); sink at (13, 4)
    sim.debugSetChefPosition(0, 12.4, 1.5, 1, 0);
    sim.debugSetChefHolding(0, {
      kind: 'plate',
      id: 'pl1',
      dirty: false,
      contents: ['bun', 'patty_cooked'],
    });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    const ev1 = sim.step(1 / 30);
    expect(ev1.some((e) => e.type === 'deliver_success')).toBe(true);
    const score1 = sim.getSnapshot().score;
    expect(score1).toBeGreaterThanOrEqual(50);
    expect(sim.getSnapshot().combo).toBe(1);

    // Deliver second oldest order -> combo x2 gives higher score delta
    sim.debugSetChefHolding(0, {
      kind: 'plate',
      id: 'pl2',
      dirty: false,
      contents: ['bun', 'patty_cooked'],
    });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);
    expect(sim.getSnapshot().combo).toBe(2);
    expect(sim.getSnapshot().score - score1).toBeGreaterThan(score1);

    // Wait 4.2s -> dirty plate appears at plate_return (13, 2)
    stepSeconds(sim, 4.2);
    const returnTile = sim.getSnapshot().tiles.find((t) => t.x === 13 && t.y === 2)!;
    expect(returnTile.item?.kind).toBe('plate');
    expect(returnTile.item?.kind === 'plate' && returnTile.item.dirty).toBe(true);

    // Pick up dirty plate and wash at sink (13, 4) in 2.0s
    sim.debugSetChefPosition(0, 12.4, 2.5, 1, 0);
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.debugSetChefPosition(0, 12.4, 4.5, 1, 0);
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    // Tap interact at sink to wash
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);
    const washEv = stepSeconds(sim, 2.2);
    expect(washEv.some((e) => e.type === 'wash_done')).toBe(true);
    const sinkTile = sim.getSnapshot().tiles.find((t) => t.x === 13 && t.y === 4)!;
    expect(sinkTile.item?.kind === 'plate' && sinkTile.item.dirty).toBe(false);
  });

  it('does not emit cook_done for incomplete single-ingredient cookware (Review #4)', () => {
    const sim = new KitchenSimulation(getLevelById(4)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Put ONLY chopped tomato into hotpot at (8, 0) — needs beef too before it is a complete dish
    sim.debugSetChefPosition(0, 8.5, 1.4, 0, -1);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'only_tom', ingredient: 'tomato', state: 'chopped' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);

    const ev = stepSeconds(sim, 5.5);
    expect(ev.some((e) => e.type === 'cook_done')).toBe(false);
  });

  it('gives accurate interactHint and does not penalize serving an empty plate (Review #8)', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Hold clean empty plate facing empty counter (1, 0) -> hint should be '放下', not '装盘'
    sim.debugSetChefPosition(0, 1.5, 1.4, 0, -1);
    sim.debugSetChefHolding(0, { kind: 'plate', id: 'ep1', dirty: false, contents: [] });
    expect(sim.getSnapshot().chefs[0].interactHint).toBe('放下');

    // Hold raw unchopped tomato facing pan at (8, 0) -> hint should NOT say '下锅'
    sim.debugSetChefPosition(0, 8.5, 1.4, 0, -1);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'rt', ingredient: 'tomato', state: 'raw' });
    expect(sim.getSnapshot().chefs[0].interactHint).not.toBe('下锅');

    // Serve empty clean plate at (13, 1) -> invalid_combo, zero score/combo penalty
    sim.debugSetOrders([
      { id: 'o1', dishId: 'classic_burger', timeRemaining: 45, maxTime: 50, createdAtSec: 0 },
    ]);
    sim.debugSetChefPosition(0, 12.4, 1.5, 1, 0);
    sim.debugSetChefHolding(0, { kind: 'plate', id: 'pl_ok', dirty: false, contents: ['bun', 'patty_cooked'] });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    const scoreBefore = sim.getSnapshot().score;
    const comboBefore = sim.getSnapshot().combo;

    sim.debugSetChefHolding(0, { kind: 'plate', id: 'pl_empty', dirty: false, contents: [] });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    const ev = sim.step(1 / 30);
    expect(ev.some((e) => e.type === 'invalid_combo')).toBe(true);
    expect(ev.some((e) => e.type === 'deliver_fail')).toBe(false);
    expect(sim.getSnapshot().score).toBe(scoreBefore);
    expect(sim.getSnapshot().combo).toBe(comboBefore);
  });
});
