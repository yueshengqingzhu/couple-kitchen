import { describe, it, expect } from 'vitest';
import { getLevelById } from '../src/levels';
import { KitchenSimulation, computeMatchSummary } from '../src/simulation';
import type { PlayerInput, PlayerStats } from '../src/types';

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

describe('KitchenSimulation throwing, floor items, conveyors, emotes, solo & titles', () => {
  it('throws chopped tomato across Level 2 river and partner catches mid-air', () => {
    const sim = new KitchenSimulation(getLevelById(2)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // River is at x=6; Chef 0 on left bank (5.2, 3.5) facing right, Chef 1 on right bank (8.0, 3.5)
    sim.debugSetChefPosition(0, 5.2, 3.5, 1, 0);
    sim.debugSetChefPosition(1, 8.0, 3.5, -1, 0);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'tom1', ingredient: 'tomato', state: 'chopped' });

    sim.setPlayerInput(0, { ...IDLE, dashThrowPressed: true });
    const ev = stepSeconds(sim, 0.5);
    expect(ev.some((e) => e.type === 'throw')).toBe(true);
    expect(ev.some((e) => e.type === 'catch')).toBe(true);
    const snap = sim.getSnapshot();
    expect(snap.chefs[0].holding).toBeNull();
    expect(snap.chefs[1].holding?.kind).toBe('ingredient');
    expect(sim.getSummary().players[0].stats.throwsCaught).toBe(1);
  });

  it('handles throw edge cases: river splash, occupied counter bounce, and full-handed partner (Review Focus #4)', () => {
    const sim = new KitchenSimulation(getLevelById(2)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });

    // Case A: throw straight into river with no receiver -> splashes and disappears
    sim.debugSetChefPosition(0, 3.0, 3.5, 1, 0); // 3.0 + 3.5 = 6.5 -> inside river tile (6, 3)!
    sim.debugSetChefPosition(1, 11.5, 6.5, -1, 0);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 't_river', ingredient: 'tomato', state: 'raw' });
    sim.setPlayerInput(0, { ...IDLE, dashThrowPressed: true });
    const evRiver = stepSeconds(sim, 0.6);
    expect(evRiver.some((e) => e.type === 'splash')).toBe(true);
    expect(sim.getSnapshot().floorItems).toHaveLength(0);

    // Case B: throw at partner whose hands are full -> does NOT overwrite partner's item, drops to walkable floor
    sim.debugSetChefPosition(0, 5.2, 3.5, 1, 0);
    sim.debugSetChefPosition(1, 8.0, 3.5, -1, 0);
    sim.debugSetChefHolding(1, { kind: 'plate', id: 'keep_plate', dirty: false, contents: [] });
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 't_drop', ingredient: 'tomato', state: 'chopped' });
    sim.setPlayerInput(0, { ...IDLE, dashThrowPressed: true });
    stepSeconds(sim, 0.6);
    const snapB = sim.getSnapshot();
    expect(snapB.chefs[1].holding?.id).toBe('keep_plate');
    expect(snapB.floorItems.some((f) => f.item.id === 't_drop')).toBe(true);

    // Case C: throw directly onto occupied incompatible counter (extinguisher at (7,7)) -> lands at (7,7), bounces to floor, never overwrites
    sim.debugSetChefPosition(1, 7.5, 3.65, 0, 1); // 3.65 + 0.35 + 3.5 = 7.5 -> lands squarely on (7, 7)!
    sim.debugSetChefHolding(1, { kind: 'ingredient', id: 't_wall', ingredient: 'tomato', state: 'raw' });
    sim.setPlayerInput(1, { ...IDLE, dashThrowPressed: true });
    stepSeconds(sim, 0.55);
    const snapC = sim.getSnapshot();
    const extTile = snapC.tiles.find((t) => t.x === 7 && t.y === 7)!;
    expect(extTile.item?.kind).toBe('extinguisher');
    expect(snapC.floorItems.some((f) => f.item.id === 't_wall')).toBe(true);
  });

  it('supports floor item drop/pickup with two-tier targeting priority (station over floor)', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Stand in middle of open floor (4.5, 2.5) facing right -> no station ahead -> drops item on floor
    sim.debugSetChefPosition(0, 4.5, 2.5, 1, 0);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'fl1', ingredient: 'bun', state: 'raw' });
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    expect(sim.getSnapshot().chefs[0].holding).toBeNull();
    expect(sim.getSnapshot().floorItems).toHaveLength(1);

    // Pick it back up from floor
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    expect(sim.getSnapshot().chefs[0].holding?.id).toBe('fl1');
    expect(sim.getSnapshot().floorItems).toHaveLength(0);

    // Two-tier priority: drop item near counter (5,3) which holds plate1, then face counter -> targets counter, not floor
    sim.debugSetChefPosition(0, 5.5, 2.3, 0, -1); // face away from counter to drop on floor
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    expect(sim.getSnapshot().floorItems).toHaveLength(1);
    sim.debugSetChefPosition(0, 5.5, 2.4, 0, 1); // now face counter (5,3)
    expect(sim.getSnapshot().chefs[0].targetTile).toEqual({ x: 5, y: 3 });
  });

  it('advances Level 3 conveyor belt every 1.4s and respects backpressure without overwriting items (Review Focus #3)', () => {
    const sim = new KitchenSimulation(getLevelById(3)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Level 3 has a closed loop: (4,3)->(5,3)->...->(9,3)->(9,4)->...->(4,4)->(4,3)
    // Initially plate1 is at (5,3). After 1.45s it should advance to (6,3).
    stepSeconds(sim, 1.45);
    let snap = sim.getSnapshot();
    expect(snap.tiles.find((t) => t.x === 6 && t.y === 3)?.item?.id).toBe('l3_plate1');

    // Now test backpressure on Level 5 one-way conveyor: (7,3)->(8,3)->(9,3)->(10,3), next tile (11,3) is floor (not a counter)
    const sim5 = new KitchenSimulation(getLevelById(5)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    sim5.debugSetTileItem(9, 3, { kind: 'ingredient', id: 'conv_a', ingredient: 'bun', state: 'raw' });
    sim5.debugSetTileItem(10, 3, { kind: 'ingredient', id: 'conv_b', ingredient: 'nori', state: 'raw' });
    stepSeconds(sim5, 1.5);
    snap = sim5.getSnapshot();
    // (10,3) is end of conveyor belt -> blocked; (9,3) must pause behind it, neither deleted or overwritten!
    expect(snap.tiles.find((t) => t.x === 10 && t.y === 3)?.item?.id).toBe('conv_b');
    expect(snap.tiles.find((t) => t.x === 9 && t.y === 3)?.item?.id).toBe('conv_a');

    // Clear (10,3) -> (9,3) resumes advancing to (10,3)
    sim5.debugSetTileItem(10, 3, null);
    stepSeconds(sim5, 1.5);
    snap = sim5.getSnapshot();
    expect(snap.tiles.find((t) => t.x === 10 && t.y === 3)?.item?.id).toBe('conv_a');

    // Merging conveyor tracks: A(2,1)->D(3,1) and B(3,2)->D(3,1) with Y(3,3)->B(3,2) must NEVER overwrite B's item (Review #6)
    const mergeLevel = {
      ...getLevelById(1)!,
      tiles: getLevelById(1)!.tiles.map((t) => {
        if (t.x === 2 && t.y === 1) return { ...t, type: 'conveyor' as const, conveyorDir: 'right' as const };
        if (t.x === 3 && t.y === 1) return { ...t, type: 'conveyor' as const, conveyorDir: 'right' as const };
        if (t.x === 3 && t.y === 2) return { ...t, type: 'conveyor' as const, conveyorDir: 'up' as const };
        if (t.x === 3 && t.y === 3) return { ...t, type: 'conveyor' as const, conveyorDir: 'up' as const };
        return t;
      }),
    };
    const simMerge = new KitchenSimulation(mergeLevel, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    simMerge.debugSetTileItem(2, 1, { kind: 'ingredient', id: 'm_a', ingredient: 'bun', state: 'raw' });
    simMerge.debugSetTileItem(3, 1, null);
    simMerge.debugSetTileItem(3, 2, { kind: 'ingredient', id: 'm_b', ingredient: 'nori', state: 'raw' });
    simMerge.debugSetTileItem(3, 3, { kind: 'ingredient', id: 'm_y', ingredient: 'egg', state: 'raw' });
    stepSeconds(simMerge, 1.45);
    const mergedSnap = simMerge.getSnapshot();
    const ids = [
      mergedSnap.tiles.find((t) => t.x === 2 && t.y === 1)?.item?.id,
      mergedSnap.tiles.find((t) => t.x === 3 && t.y === 1)?.item?.id,
      mergedSnap.tiles.find((t) => t.x === 3 && t.y === 2)?.item?.id,
      mergedSnap.tiles.find((t) => t.x === 3 && t.y === 3)?.item?.id,
    ].filter(Boolean);
    expect(new Set(ids)).toEqual(new Set(['m_a', 'm_b', 'm_y']));
  });

  it('triggers 2.5s emote bubbles and supports solo-mode dual-chef toggle on Level 2', () => {
    const sim = new KitchenSimulation(getLevelById(2)!, [PLAYERS[0], PLAYERS[1]], { soloMode: true, rngSeed: 1 });
    sim.setPlayerInput(0, { ...IDLE, emoteId: 1 });
    const ev = sim.step(1 / 30);
    expect(ev.some((e) => e.type === 'emote')).toBe(true);
    expect(sim.getSnapshot().chefs[0].emote?.emoteId).toBe(1);

    stepSeconds(sim, 2.6);
    expect(sim.getSnapshot().chefs[0].emote).toBeNull();

    // Switch to chef 1 in solo mode and move chef 1 on the right bank
    const chef1StartX = sim.getSnapshot().chefs[1].x;
    sim.setPlayerInput(0, { ...IDLE, switchChefPressed: true });
    sim.step(1 / 30);
    expect(sim.getSnapshot().activeSoloChef).toBe(1);
    sim.setPlayerInput(0, { ...IDLE, moveX: 1 });
    stepSeconds(sim, 0.25);
    expect(sim.getSnapshot().chefs[1].x).toBeGreaterThan(chef1StartX);
  });

  it('assigns playful couple titles accurately in computeMatchSummary', () => {
    const level = getLevelById(1)!;
    const baseStats: PlayerStats = {
      chops: 2,
      dishesServed: 2,
      throwsCaught: 0,
      firesCaused: 0,
      firesExtinguished: 0,
      bumps: 0,
      washes: 1,
      emotesSent: 1,
    };

    // Easter egg duo title: 3 stars, 0 fires, 0 missed
    const perfect = computeMatchSummary({
      level,
      score: 520,
      ordersCompleted: 8,
      ordersMissed: 0,
      maxCombo: 4,
      chefs: [
        { seat: 0, nickname: 'A', appearance: PLAYERS[0].appearance },
        { seat: 1, nickname: 'B', appearance: PLAYERS[1].appearance },
      ],
      stats: [
        { ...baseStats, chops: 12 },
        { ...baseStats, dishesServed: 6 },
      ],
    });
    expect(perfect.stars).toBe(3);
    expect(perfect.duoEasterEggTitle).toBe('神仙默契搭档');
    expect(perfect.players[0].badge.title).toBe('无情切菜机');
    expect(perfect.players[1].badge.title).toBe('端盘大师');

    // Chaos round: arsonist + firefighter
    const chaos = computeMatchSummary({
      level,
      score: 200,
      ordersCompleted: 3,
      ordersMissed: 2,
      maxCombo: 1,
      chefs: [
        { seat: 0, nickname: 'A', appearance: PLAYERS[0].appearance },
        { seat: 1, nickname: 'B', appearance: PLAYERS[1].appearance },
      ],
      stats: [
        { ...baseStats, firesCaused: 2 },
        { ...baseStats, firesExtinguished: 2 },
      ],
    });
    expect(chaos.duoEasterEggTitle).toBeUndefined();
    expect(chaos.players[0].badge.title).toBe('厨房纵火犯');
    expect(chaos.players[1].badge.title).toBe('首席消防员');

    // Bumper + thrower
    const playful = computeMatchSummary({
      level,
      score: 340,
      ordersCompleted: 5,
      ordersMissed: 0,
      maxCombo: 2,
      chefs: [
        { seat: 0, nickname: 'A', appearance: PLAYERS[0].appearance },
        { seat: 1, nickname: 'B', appearance: PLAYERS[1].appearance },
      ],
      stats: [
        { ...baseStats, bumps: 9 },
        { ...baseStats, throwsCaught: 4 },
      ],
    });
    expect(playful.players[0].badge.title).toBe('人体路障');
    expect(playful.players[1].badge.title).toBe('神级投手');
  });

  it('activates pressure-plate drawbridge in Level 2 and splashes chef safely back to bank if partner steps off', () => {
    const sim = new KitchenSimulation(getLevelById(2)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const snap0 = sim.getSnapshot();
    const plateTile = snap0.tiles.find((t) => t.type === 'pressure_plate');
    const bridgeTile = snap0.tiles.find((t) => t.type === 'bridge');
    expect(plateTile).toBeDefined();
    expect(bridgeTile).toBeDefined();
    expect(bridgeTile?.bridgeOpen).toBe(false);

    // Chef 0 steps onto the pressure plate -> bridge opens!
    sim.debugSetChefPosition(0, plateTile!.x + 0.5, plateTile!.y + 0.5, 1, 0);
    sim.step(1 / 30);
    expect(sim.getSnapshot().tiles.find((t) => t.x === bridgeTile!.x && t.y === bridgeTile!.y)?.bridgeOpen).toBe(true);

    // Chef 1 can now walk onto the open bridge!
    sim.debugSetChefPosition(1, bridgeTile!.x + 0.5, bridgeTile!.y + 0.5, -1, 0);
    sim.step(1 / 30);

    // Chef 0 steps off the pressure plate -> bridge closes and Chef 1 splashes safely back to nearest bank!
    sim.debugSetChefPosition(0, 2.5, 2.5, 1, 0);
    const ev = sim.step(1 / 30);
    expect(ev.some((e) => e.type === 'bridge_drop')).toBe(true);
    const snapAfter = sim.getSnapshot();
    expect(snapAfter.tiles.find((t) => t.x === bridgeTile!.x && t.y === bridgeTile!.y)?.bridgeOpen).toBe(false);
    // Chef 1 is safely back on a walkable floor tile (not trapped on the closed bridge!)
    const c1Tile = snapAfter.tiles.find(
      (t) => t.x === Math.floor(snapAfter.chefs[1].x) && t.y === Math.floor(snapAfter.chefs[1].y)
    );
    expect(c1Tile?.type).toBe('floor');
  });

  it('cycles timed moving bridge on Level 5 with warning state', () => {
    const sim = new KitchenSimulation(getLevelById(5)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const timedBridge = sim.getSnapshot().tiles.find((t) => t.type === 'bridge' && t.timedBridge);
    expect(timedBridge).toBeDefined();
    const initialOpen = timedBridge!.bridgeOpen;
    // Advance 14s -> warning triggers before 16s toggle
    stepSeconds(sim, 14.2);
    const warnTile = sim.getSnapshot().tiles.find((t) => t.x === timedBridge!.x && t.y === timedBridge!.y)!;
    expect(warnTile.bridgeWarning).toBe(true);
    // Advance past 16s -> bridge toggles state!
    stepSeconds(sim, 2.5);
    const toggledTile = sim.getSnapshot().tiles.find((t) => t.x === timedBridge!.x && t.y === timedBridge!.y)!;
    expect(toggledTile.bridgeOpen).toBe(!initialOpen);
  });

  it('bakes margherita_pizza in oven_tray on oven tile and steams xiaolongbao in steamer on Level 6', () => {
    const sim = new KitchenSimulation(getLevelById(6)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Oven with oven_tray is at (8, 0). Stand at (8.5, 1.4) facing up.
    sim.debugSetChefPosition(1, 8.5, 1.4, 0, -1);

    for (const ing of [
      { kind: 'ingredient' as const, id: 'd1', ingredient: 'dough' as const, state: 'raw' as const },
      { kind: 'ingredient' as const, id: 't1', ingredient: 'tomato' as const, state: 'chopped' as const },
      { kind: 'ingredient' as const, id: 'z1', ingredient: 'cheese' as const, state: 'chopped' as const },
    ]) {
      sim.debugSetChefHolding(1, ing);
      sim.setPlayerInput(1, { ...IDLE, interactPressed: true });
      sim.step(1 / 30);
    }
    sim.setPlayerInput(1, IDLE);

    const bakeEvents = stepSeconds(sim, 10.5);
    expect(bakeEvents.some((e) => e.type === 'cook_done')).toBe(true);
    const ovenTile = sim.getSnapshot().tiles.find((t) => t.x === 8 && t.y === 0)!;
    expect(ovenTile.item?.kind === 'cookware' && ovenTile.item.state).toBe('cooked');

    // Plate the baked pizza!
    sim.debugSetChefHolding(1, { kind: 'plate', id: 'pl_piz', dirty: false, contents: [] });
    sim.setPlayerInput(1, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    const heldPlate = sim.getSnapshot().chefs[1].holding;
    expect(heldPlate?.kind === 'plate' && heldPlate.contents).toEqual(['margherita_pizza']);

    // Also test bamboo steamer on stove (12, 0) for xiaolongbao!
    sim.debugSetChefPosition(1, 12.5, 1.4, 0, -1);
    sim.debugSetChefHolding(1, { kind: 'ingredient', id: 'd2', ingredient: 'dough', state: 'raw' });
    sim.setPlayerInput(1, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.debugSetChefHolding(1, { kind: 'ingredient', id: 'p2', ingredient: 'patty', state: 'chopped' });
    sim.setPlayerInput(1, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(1, IDLE);

    const steamEvents = stepSeconds(sim, 8.0);
    expect(steamEvents.some((e) => e.type === 'cook_done')).toBe(true);
    const stoveTile = sim.getSnapshot().tiles.find((t) => t.x === 12 && t.y === 0)!;
    expect(stoveTile.item?.kind === 'cookware' && stoveTile.item.state).toBe('cooked');
  });

  it('emits truck_horn warning before Level 6 highway trucks split', () => {
    const sim = new KitchenSimulation(getLevelById(6)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    const events = stepSeconds(sim, 14.0);
    expect(events.some((e) => e.type === 'truck_horn')).toBe(true);
  });

  it('teleports both chefs and thrown ingredients across paired portals on Level 7 without infinite loop', () => {
    const sim = new KitchenSimulation(getLevelById(7)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Blue portal pair 1: (5, 2) <-> (8, 5)
    sim.debugSetChefPosition(0, 5.5, 2.5, 1, 0);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'd_warp', ingredient: 'dough', state: 'raw' });
    const ev1 = sim.step(1 / 30);
    expect(ev1.some((e) => e.type === 'portal_warp')).toBe(true);
    const c0 = sim.getSnapshot().chefs[0];
    expect(Math.floor(c0.x)).toBe(8);
    expect(Math.floor(c0.y)).toBe(5);
    expect(c0.holding?.kind).toBe('ingredient');

    // Next tick should NOT immediately bounce back due to cooldown!
    sim.step(1 / 30);
    expect(Math.floor(sim.getSnapshot().chefs[0].x)).toBe(8);

    // Throw an ingredient from (4.2, 2.5) right into Blue portal (5, 2) -> warps out near (8.5, 5.5)!
    sim.debugSetChefPosition(1, 4.2, 2.5, 1, 0);
    sim.debugSetChefHolding(1, { kind: 'ingredient', id: 'th_warp', ingredient: 'tomato', state: 'raw' });
    sim.setPlayerInput(1, { ...IDLE, dashThrowPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(1, IDLE);
    const throwEv = stepSeconds(sim, 0.35);
    expect(throwEv.some((e) => e.type === 'portal_warp')).toBe(true);
  });

  it('glides with low-friction momentum on Level 8 glacial ice tiles after releasing movement input', () => {
    const sim = new KitchenSimulation(getLevelById(8)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Stand on ice bridge at (4.5, 2.5) and skate right
    sim.debugSetChefPosition(0, 4.5, 2.5, 1, 0);
    sim.setPlayerInput(0, { ...IDLE, moveX: 1 });
    stepSeconds(sim, 0.4);
    const xAtRelease = sim.getSnapshot().chefs[0].x;

    // Release input -> chef should keep gliding forward across the ice!
    sim.setPlayerInput(0, IDLE);
    stepSeconds(sim, 0.25);
    expect(sim.getSnapshot().chefs[0].x).toBeGreaterThan(xAtRelease + 0.15);
  });

  it('gently corner-slides chefs around narrow 1-tile doorways instead of snagging (Level 11)', () => {
    const sim = new KitchenSimulation(getLevelById(11)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Doorway at (2, 3) flanked by counters at (1, 3) and (3, 3). Approach slightly off-center at x=2.72, y=2.55 moving down!
    sim.debugSetChefPosition(0, 2.72, 2.55, 0, 1);
    sim.setPlayerInput(0, { ...IDLE, moveY: 1 });
    stepSeconds(sim, 0.65);
    // Corner-slide assist should guide chef cleanly through the doorway past y > 3.2!
    expect(sim.getSnapshot().chefs[0].y).toBeGreaterThan(3.2);
  });

  it('activates 6s Couple Heart Boost when sending ❤️ emote nearby and respects sweet/chaos difficulty timers', () => {
    const sweetSim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], {
      rngSeed: 1,
      difficulty: 'sweet',
    });
    expect(sweetSim.getSnapshot().timeRemaining).toBe(210);

    const chaosSim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], {
      rngSeed: 1,
      difficulty: 'chaos',
    });
    expect(chaosSim.getSnapshot().timeRemaining).toBe(150);

    // Place both chefs close together and send emote 5 (❤️ 贴贴加油!)
    sweetSim.debugSetChefPosition(0, 5.0, 2.5, 1, 0);
    sweetSim.debugSetChefPosition(1, 5.8, 2.5, -1, 0);
    sweetSim.setPlayerInput(0, { ...IDLE, emoteId: 5 });
    const ev = sweetSim.step(1 / 30);
    expect(ev.some((e) => e.type === 'heart_boost')).toBe(true);
    expect(sweetSim.getSnapshot().heartBoostTimer).toBeGreaterThan(5.5);
  });

  it('gently steers slightly off-angle throws toward empty-handed partner (soft magnetic aim-assist)', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Chef 0 at (2.5, 2.5) throws almost straight right (facing ~15 deg off), while Chef 1 stands slightly south at (5.0, 3.0)
    sim.debugSetChefPosition(0, 2.5, 2.5, 1, 0);
    sim.debugSetChefPosition(1, 5.0, 3.0, -1, 0);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'aim_tom', ingredient: 'tomato', state: 'raw' });
    sim.debugSetChefHolding(1, null);

    sim.setPlayerInput(0, { ...IDLE, dashThrowPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);

    const events = stepSeconds(sim, 0.7);
    expect(events.some((e) => e.type === 'catch')).toBe(true);
    expect(sim.getSnapshot().chefs[1].holding?.kind).toBe('ingredient');
  });

  it('swaps non-combinable items between chef and full counter in 1 tap (Counter Item Swap)', () => {
    const sim = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    // Level 1 has counter at (5, 3); place raw lettuce on it, hold raw tomato
    sim.debugSetTileItem(5, 3, { kind: 'ingredient', id: 'c_let', ingredient: 'lettuce', state: 'raw' });
    sim.debugSetChefPosition(0, 5.5, 2.4, 0, 1);
    sim.debugSetChefHolding(0, { kind: 'ingredient', id: 'h_tom', ingredient: 'tomato', state: 'raw' });

    expect(sim.getSnapshot().chefs[0].interactHint).toBe('交换');
    sim.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim.step(1 / 30);
    sim.setPlayerInput(0, IDLE);

    const snap = sim.getSnapshot();
    expect(snap.chefs[0].holding?.kind === 'ingredient' && snap.chefs[0].holding.ingredient).toBe('lettuce');
    const counter = snap.tiles.find((t) => t.x === 5 && t.y === 3)!;
    expect(counter.item?.kind === 'ingredient' && counter.item.ingredient).toBe('tomato');
  });

  it('enforces authentic Overcooked 2 prep buffer, out-of-order combo reset, itemized receipt, 4-star platinum & solo thresholds', () => {
    // Level 2 has prepUntilFirstServe: true -> clock stays paused for up to 15s until first serve
    const sim2 = new KitchenSimulation(getLevelById(2)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    expect(sim2.getSnapshot().prepTimeRemaining).toBe(15);
    stepSeconds(sim2, 3.0);
    expect(sim2.getSnapshot().timeRemaining).toBe(180);
    expect(sim2.getSnapshot().prepTimeRemaining).toBeCloseTo(12, 0);

    // Out-of-order serve on Level 1 resets Tip Multiplier combo back to 0!
    const sim1 = new KitchenSimulation(getLevelById(1)!, [PLAYERS[0], PLAYERS[1]], { rngSeed: 1 });
    sim1.debugSetOrders([
      { id: 'first', dishId: 'garden_burger', timeRemaining: 50, maxTime: 60, createdAtSec: 0 },
      { id: 'second', dishId: 'classic_burger', timeRemaining: 50, maxTime: 50, createdAtSec: 1 },
    ]);
    sim1.debugSetChefPosition(0, 12.4, 1.5, 1, 0);
    sim1.debugSetChefHolding(0, { kind: 'plate', id: 'p_oo', dirty: false, contents: ['bun', 'patty_cooked'] });
    sim1.setPlayerInput(0, { ...IDLE, interactPressed: true });
    sim1.step(1 / 30);
    expect(sim1.getSnapshot().combo).toBe(0);

    const summary = sim1.getSummary();
    expect(summary.ordersBaseScore).toBeGreaterThan(0);
    expect(summary.tipsBonusScore).toBeGreaterThan(0);
    expect(summary.passed).toBe(false); // 1 dish < 160 1-star threshold

    // 4-star Platinum & Solo calibration check via computeMatchSummary
    const platDuo = computeMatchSummary({
      level: getLevelById(1)!,
      soloMode: false,
      score: 700,
      ordersBaseScore: 500,
      tipsBonusScore: 200,
      failedPenaltyScore: 0,
      ordersCompleted: 9,
      ordersMissed: 0,
      maxCombo: 4,
      chefs: [PLAYERS[0], PLAYERS[1]],
      stats: [
        { chops: 5, dishesServed: 5, throwsCaught: 1, firesCaused: 0, firesExtinguished: 0, bumps: 0, washes: 2, emotesSent: 1 },
        { chops: 4, dishesServed: 4, throwsCaught: 1, firesCaused: 0, firesExtinguished: 0, bumps: 0, washes: 2, emotesSent: 1 },
      ],
    });
    expect(platDuo.passed).toBe(true);
    expect(platDuo.stars).toBe(4);
    expect(platDuo.duoEasterEggTitle).toBe('神仙默契搭档');

    const soloPass = computeMatchSummary({
      level: getLevelById(1)!,
      soloMode: true,
      score: 130, // >= 120 solo 1★ threshold (even though < 160 duo 1★ threshold!)
      ordersCompleted: 2,
      ordersMissed: 0,
      maxCombo: 2,
      chefs: [PLAYERS[0], PLAYERS[1]],
      stats: [
        { chops: 2, dishesServed: 2, throwsCaught: 0, firesCaused: 0, firesExtinguished: 0, bumps: 0, washes: 0, emotesSent: 0 },
        { chops: 0, dishesServed: 0, throwsCaught: 0, firesCaused: 0, firesExtinguished: 0, bumps: 0, washes: 0, emotesSent: 0 },
      ],
    });
    expect(soloPass.passed).toBe(true);
    expect(soloPass.stars).toBe(1);
  });
});
