import {
  CHEF_RADIUS,
  FIXED_TICK_DT,
  collidesWithWorld,
  findChefTargetTile,
  isWalkableTile,
  moveChefAxisInWorld,
  stepChefKinematics,
} from './movement.js';
import {
  DISH_RECIPES,
  EMOTE_DEFS,
  INGREDIENT_META,
  canAddIngredientToCookware,
  canAddToPlate,
  ingredientToCookableToken,
  ingredientToPlateComponent,
  resolveCookwareResult,
  resolvePlatedDish,
} from './recipes.js';
import type {
  ChefAppearance,
  ChefState,
  CookwareItem,
  DifficultyMode,
  Direction,
  DishId,
  FloorItem,
  GameEvent,
  GameSnapshot,
  IngredientItem,
  Item,
  LevelDefinition,
  MatchSummary,
  Order,
  PlateItem,
  PlayerInput,
  PlayerStats,
  PlayerSummary,
  ThrownItem,
  TileState,
  TitleBadge,
} from './types.js';

export interface SimPlayerInit {
  seat: 0 | 1;
  nickname: string;
  appearance: ChefAppearance;
}

const CHOP_TIME = 2.0;
const WASH_TIME = 2.0;
const EXTINGUISH_TIME = 1.5;
const BASE_COOK_TIME = 5.0;
const EXTRA_COOK_TIME = 2.5;
const BURN_GRACE_TIME = 6.0;
const FIRE_SPREAD_TIME = 8.0;
const MAX_FIRES = 3;
const DIRTY_PLATE_RETURN_TIME = 4.0;
const MAX_ORDERS = 4;
const WRONG_ORDER_PENALTY = 15;
const THROW_SPEED = 7.5;
const THROW_MAX_DIST = 3.5;
const CONVEYOR_INTERVAL = 1.4;
const EMOTE_DURATION = 2.5;
const FLOOR_PICKUP_RADIUS = 1.1;
const TIMED_BRIDGE_CYCLE = 16.0;
const TIMED_BRIDGE_WARN = 3.0;

const DIR_DELTA: Record<Direction, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cloneItem(item: Item): Item {
  if (item.kind === 'ingredient') return { ...item };
  if (item.kind === 'plate') return { ...item, contents: [...item.contents] };
  if (item.kind === 'cookware') return { ...item, contents: [...item.contents] };
  return { ...item };
}

function emptyStats(): PlayerStats {
  return {
    chops: 0,
    dishesServed: 0,
    throwsCaught: 0,
    firesCaused: 0,
    firesExtinguished: 0,
    bumps: 0,
    washes: 0,
    emotesSent: 0,
  };
}

function idleInput(): PlayerInput {
  return {
    moveX: 0,
    moveY: 0,
    interactPressed: false,
    dashThrowPressed: false,
    switchChefPressed: false,
    emoteId: null,
  };
}

export class KitchenSimulation {
  readonly level: LevelDefinition;
  readonly soloMode: boolean;
  readonly difficulty: DifficultyMode;
  private rng: () => number;
  private nextEntityId = 1;

  private tickCount = 0;
  private timeRemaining: number;
  private prepTimeRemaining = 0;
  private rushHourAnnounced = false;
  private score = 0;
  private ordersBaseScore = 0;
  private tipsBonusScore = 0;
  private failedPenaltyScore = 0;
  private combo = 0;
  private maxCombo = 0;
  private heartBoostTimer = 0;
  private heartBoostCooldown = 0;
  private ordersCompleted = 0;
  private ordersMissed = 0;
  private activeSoloChef: 0 | 1 = 0;

  private tiles: TileState[];
  private tileGrid: (TileState | undefined)[][];
  private chefs: [ChefState, ChefState];
  private inputs: [PlayerInput, PlayerInput] = [idleInput(), idleInput()];
  private seqMode: [boolean, boolean] = [false, false];
  private lastInputSeq: [number, number] = [0, 0];
  private seqQueue: [PlayerInput[], PlayerInput[]] = [[], []];
  private pendingInstant: [
    { interactPressed: boolean; dashThrowPressed: boolean; switchChefPressed: boolean; emoteId: PlayerInput['emoteId'] },
    { interactPressed: boolean; dashThrowPressed: boolean; switchChefPressed: boolean; emoteId: PlayerInput['emoteId'] },
  ] = [
    { interactPressed: false, dashThrowPressed: false, switchChefPressed: false, emoteId: null },
    { interactPressed: false, dashThrowPressed: false, switchChefPressed: false, emoteId: null },
  ];
  private stats: [PlayerStats, PlayerStats] = [emptyStats(), emptyStats()];
  private bumpCooldown: [number, number] = [0, 0];
  private portalCooldown: [number, number] = [0, 0];
  private lastWarnHornPeriod = -1;
  private knockback: [{ vx: number; vy: number; ttl: number }, { vx: number; vy: number; ttl: number }] = [
    { vx: 0, vy: 0, ttl: 0 },
    { vx: 0, vy: 0, ttl: 0 },
  ];

  private thrownItems: ThrownItem[] = [];
  private floorItems: FloorItem[] = [];
  private orders: Order[] = [];
  private orderSpawnTimer = 10;
  private conveyorTimer = 0;
  private bridgeClock = 0;
  private pendingSoloSwitch = false;
  private dirtyReturnQueue: Array<{ readyIn: number; plateId: string }> = [];

  private cookTargetSec = new Map<string, number>();
  private cookElapsedSec = new Map<string, number>();
  private cookwareLastTouch = new Map<string, 0 | 1>();

  constructor(
    level: LevelDefinition,
    players: [SimPlayerInit, SimPlayerInit],
    opts?: { soloMode?: boolean; rngSeed?: number; difficulty?: DifficultyMode }
  ) {
    this.level = level;
    this.soloMode = opts?.soloMode ?? false;
    this.difficulty = opts?.difficulty ?? 'normal';
    this.rng = mulberry32(opts?.rngSeed ?? Date.now());
    this.timeRemaining =
      this.difficulty === 'sweet'
        ? level.durationSec + 30
        : this.difficulty === 'chaos'
          ? Math.max(120, level.durationSec - 30)
          : level.durationSec;
    // Authentic Overcooked 2 prep buffer on dynamic-gimmick levels: up to 15s calm prep until first serve!
    this.prepTimeRemaining = level.prepUntilFirstServe ? 15 : 0;

    this.tiles = level.tiles.map((t) => ({
      ...t,
      item: null,
      onFire: false,
      fireSpreadTimer: 0,
      extinguishProgress: 0,
      bridgeOpen: t.type === 'bridge' ? Boolean(t.timedBridge) : undefined,
      bridgeWarning: false,
      platePressed: false,
    }));

    this.tileGrid = Array.from({ length: level.height }, () =>
      Array.from({ length: level.width }, () => undefined)
    );
    for (const tile of this.tiles) {
      this.tileGrid[tile.y][tile.x] = tile;
    }

    for (const init of level.initialItems) {
      const tile = this.getTile(init.x, init.y);
      if (tile) {
        tile.item = cloneItem(init.item);
      }
    }

    this.chefs = [
      this.createChef(players[0], level.spawns[0].x + 0.5, level.spawns[0].y + 0.5),
      this.createChef(players[1], level.spawns[1].x + 0.5, level.spawns[1].y + 0.5),
    ];

    // Spawn 2 initial orders so players can immediately start cooking
    this.spawnOrder();
    this.spawnOrder();
    this.refreshChefTargets();
  }

  private createChef(init: SimPlayerInit, x: number, y: number): ChefState {
    return {
      seat: init.seat,
      nickname: init.nickname,
      appearance: { ...init.appearance },
      x,
      y,
      vx: 0,
      vy: 0,
      facingX: 0,
      facingY: 1,
      holding: null,
      dashTimer: 0,
      dashCooldown: 0,
      busyAction: null,
      busyTile: null,
      targetTile: null,
      targetFloorItemId: null,
      interactHint: '交互',
      emote: null,
      warpSeq: 0,
    };
  }

  private allocId(prefix: string): string {
    return `${prefix}_${this.nextEntityId++}`;
  }

  private getTile(x: number, y: number): TileState | undefined {
    if (y < 0 || y >= this.level.height || x < 0 || x >= this.level.width) return undefined;
    return this.tileGrid[y][x];
  }

  setPlayerInput(playerIndex: 0 | 1, input: PlayerInput): void {
    if (typeof input.seq === 'number' && Number.isInteger(input.seq) && input.seq > 0) {
      this.seqMode[playerIndex] = true;
      const q = this.seqQueue[playerIndex];
      // Prevent unbounded backlog under extreme stalls while never losing edge-triggered actions
      if (q.length >= 20) {
        const dropped = q.shift()!;
        const inst = this.pendingInstant[playerIndex];
        inst.interactPressed = inst.interactPressed || dropped.interactPressed;
        inst.dashThrowPressed = inst.dashThrowPressed || dropped.dashThrowPressed;
        inst.switchChefPressed = inst.switchChefPressed || Boolean(dropped.switchChefPressed);
        inst.emoteId = dropped.emoteId ?? inst.emoteId ?? null;
        if (dropped.seq && dropped.seq > this.lastInputSeq[playerIndex]) {
          this.lastInputSeq[playerIndex] = dropped.seq;
        }
      }
      q.push({
        seq: input.seq,
        moveX: input.moveX,
        moveY: input.moveY,
        interactPressed: input.interactPressed,
        dashThrowPressed: input.dashThrowPressed,
        switchChefPressed: Boolean(input.switchChefPressed),
        emoteId: input.emoteId ?? null,
      });
      return;
    }

    if (this.seqMode[playerIndex]) {
      // Mid-tick instant action tap (interact / throw / emote / switch): latch without disturbing seq movement ticks!
      const inst = this.pendingInstant[playerIndex];
      inst.interactPressed = inst.interactPressed || input.interactPressed;
      inst.dashThrowPressed = inst.dashThrowPressed || input.dashThrowPressed;
      inst.switchChefPressed = inst.switchChefPressed || Boolean(input.switchChefPressed);
      inst.emoteId = input.emoteId ?? inst.emoteId ?? null;
      return;
    }

    if (this.soloMode && playerIndex === 0 && input.switchChefPressed) {
      this.pendingSoloSwitch = true;
    }
    const targetSeat: 0 | 1 = this.soloMode && playerIndex === 0 ? this.activeSoloChef : playerIndex;
    const prev = this.inputs[targetSeat];
    this.inputs[targetSeat] = {
      moveX: input.moveX,
      moveY: input.moveY,
      interactPressed: prev.interactPressed || input.interactPressed,
      dashThrowPressed: prev.dashThrowPressed || input.dashThrowPressed,
      switchChefPressed: false,
      emoteId: input.emoteId ?? prev.emoteId ?? null,
    };
  }

  // Test helpers (prefixed with debug for explicit deterministic scenario setup)
  debugSetChefPosition(seat: 0 | 1, x: number, y: number, facingX = 0, facingY = 1): void {
    const c = this.chefs[seat];
    c.x = x;
    c.y = y;
    c.facingX = facingX;
    c.facingY = facingY;
    c.warpSeq = (c.warpSeq ?? 0) + 1;
    this.refreshChefTargets();
  }

  debugSetChefHolding(seat: 0 | 1, item: Item | null): void {
    this.chefs[seat].holding = item ? cloneItem(item) : null;
    this.refreshChefTargets();
  }

  debugSetOrders(orders: Order[]): void {
    this.orders = orders.map((o) => ({ ...o }));
  }

  debugSetTileItem(x: number, y: number, item: Item | null): void {
    const tile = this.getTile(x, y);
    if (tile) tile.item = item ? cloneItem(item) : null;
  }

  isFinished(): boolean {
    return this.timeRemaining <= 0;
  }

  step(dt: number): GameEvent[] {
    if (this.isFinished()) return [];
    const events: GameEvent[] = [];
    this.tickCount++;
    if (this.prepTimeRemaining > 0) {
      this.prepTimeRemaining = Math.max(0, this.prepTimeRemaining - dt);
    } else {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (!this.rushHourAnnounced && this.timeRemaining <= 60 && this.timeRemaining > 0) {
        this.rushHourAnnounced = true;
        events.push({
          type: 'rush_hour',
          x: this.level.width / 2,
          y: this.level.height / 2,
          text: '🔥 客流高峰！订单加速！',
        });
      }
    }

    // Handle solo chef switch before movement (legacy non-seq path)
    if (this.soloMode && this.pendingSoloSwitch) {
      this.pendingSoloSwitch = false;
      this.inputs[this.activeSoloChef] = idleInput();
      this.activeSoloChef = this.activeSoloChef === 0 ? 1 : 0;
    }

    // Decay couple heart-boost & cooldown timers
    if (this.heartBoostTimer > 0) this.heartBoostTimer = Math.max(0, this.heartBoostTimer - dt);
    if (this.heartBoostCooldown > 0) this.heartBoostCooldown = Math.max(0, this.heartBoostCooldown - dt);

    // Decay emote timers first; trigger legacy non-seq emotes here
    for (const seat of [0, 1] as const) {
      const chef = this.chefs[seat];
      if (chef.emote) {
        chef.emote.ttl -= dt;
        if (chef.emote.ttl <= 0) chef.emote = null;
      }
      const inp = this.inputs[seat];
      if (inp.emoteId) {
        this.triggerEmote(seat, inp.emoteId, events);
        inp.emoteId = null;
      }
    }

    // Process chef movement, dashes, and throwing (supports exact seq-queued commands + legacy direct mode)
    const steppedSeats = new Set<0 | 1>();
    for (const playerIndex of [0, 1] as const) {
      if (this.soloMode && playerIndex === 1) continue;
      if (this.seqMode[playerIndex]) {
        const q = this.seqQueue[playerIndex];
        const popCount = q.length >= 6 ? 3 : q.length >= 3 ? 2 : q.length >= 1 ? 1 : 0;
        if (popCount > 0) {
          for (let i = 0; i < popCount; i++) {
            const cmd = q.shift()!;
            const inst = this.pendingInstant[playerIndex];
            const switchPressed = Boolean(cmd.switchChefPressed) || inst.switchChefPressed;
            const interactPressed = cmd.interactPressed || inst.interactPressed;
            const dashThrowPressed = cmd.dashThrowPressed || inst.dashThrowPressed;
            const emoteId = cmd.emoteId ?? inst.emoteId ?? null;
            inst.interactPressed = false;
            inst.dashThrowPressed = false;
            inst.switchChefPressed = false;
            inst.emoteId = null;

            if (this.soloMode && playerIndex === 0 && switchPressed) {
              this.activeSoloChef = this.activeSoloChef === 0 ? 1 : 0;
            }
            const seat: 0 | 1 = this.soloMode && playerIndex === 0 ? this.activeSoloChef : playerIndex;
            if (emoteId) this.triggerEmote(seat, emoteId, events);
            if (interactPressed) this.inputs[seat].interactPressed = true;

            if (!cmd.seq || cmd.seq > this.lastInputSeq[playerIndex]) {
              this.stepChefMovementWithInput(
                seat,
                {
                  moveX: cmd.moveX,
                  moveY: cmd.moveY,
                  interactPressed: false,
                  dashThrowPressed,
                  switchChefPressed: false,
                  emoteId: null,
                },
                FIXED_TICK_DT,
                events
              );
              if (cmd.seq) this.lastInputSeq[playerIndex] = cmd.seq;
              steppedSeats.add(seat);
            }
          }
        } else {
          // Brief 5G jitter gap with empty queue: do NOT fabricate phantom movement ticks!
          // Still flush any instant action taps and decay knockback smoothly.
          const inst = this.pendingInstant[playerIndex];
          if (this.soloMode && playerIndex === 0 && inst.switchChefPressed) {
            this.activeSoloChef = this.activeSoloChef === 0 ? 1 : 0;
          }
          const seat: 0 | 1 = this.soloMode && playerIndex === 0 ? this.activeSoloChef : playerIndex;
          if (inst.emoteId) this.triggerEmote(seat, inst.emoteId, events);
          if (inst.interactPressed) this.inputs[seat].interactPressed = true;
          if (inst.dashThrowPressed && this.isThrowableHolding(this.chefs[seat].holding)) {
            this.performThrow(seat, events);
          }
          inst.interactPressed = false;
          inst.dashThrowPressed = false;
          inst.switchChefPressed = false;
          inst.emoteId = null;

          if (this.bumpCooldown[seat] > 0) this.bumpCooldown[seat] = Math.max(0, this.bumpCooldown[seat] - dt);
          const kb = this.knockback[seat];
          if (kb.ttl > 0) {
            kb.ttl = Math.max(0, kb.ttl - dt);
            this.moveChefAxis(this.chefs[seat], kb.vx * dt, 0);
            this.moveChefAxis(this.chefs[seat], 0, kb.vy * dt);
          }
          steppedSeats.add(seat);
        }
      } else {
        const seat: 0 | 1 = this.soloMode && playerIndex === 0 ? this.activeSoloChef : playerIndex;
        this.stepChefMovement(seat, dt, events);
        steppedSeats.add(seat);
      }
    }

    // Ensure inactive solo chef still decays timers/knockback/ice cleanly
    for (const seat of [0, 1] as const) {
      if (!steppedSeats.has(seat)) {
        this.stepChefMovementWithInput(seat, idleInput(), dt, events);
      }
    }
    this.resolveChefCollisions(events);

    // Update pressure plates & timed moving bridges (and splash-rescue any chef caught on a retracting bridge!)
    this.stepBridges(dt, events);

    // Process paired glowing portals for chefs!
    this.stepPortals(dt, events);

    this.refreshChefTargets();

    // Process edge-triggered interact sequentially (prevents race duplication!)
    for (const seat of [0, 1] as const) {
      const inp = this.inputs[seat];
      if (inp.interactPressed) {
        this.handleInteract(seat, events);
        inp.interactPressed = false;
        this.refreshChefTargets();
      }
      inp.dashThrowPressed = false;
      inp.switchChefPressed = false;
    }

    // Advance thrown items
    this.stepThrownItems(dt, events);

    // Advance ongoing busy actions (chop, wash, extinguish)
    for (const seat of [0, 1] as const) {
      this.stepBusyAction(seat, dt, events);
    }

    // Advance conveyor belts
    this.stepConveyors(dt);

    // Advance cooking, burning, fire spread
    this.stepStovesAndFire(dt, events);

    // Advance dirty plate returns
    this.stepDirtyPlateReturns(dt);

    // Advance orders & timers
    this.stepOrders(dt, events);

    this.refreshChefTargets();
    return events;
  }

  private triggerEmote(seat: 0 | 1, emoteId: NonNullable<PlayerInput['emoteId']>, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    chef.emote = { emoteId, ttl: EMOTE_DURATION };
    this.stats[seat].emotesSent++;
    events.push({
      type: 'emote',
      x: chef.x,
      y: chef.y,
      seat,
      text: EMOTE_DEFS[emoteId].text,
    });
    if (emoteId === 5 && this.heartBoostCooldown <= 0) {
      const dist = Math.hypot(this.chefs[0].x - this.chefs[1].x, this.chefs[0].y - this.chefs[1].y);
      if (dist <= 2.2) {
        this.heartBoostTimer = 6.0;
        this.heartBoostCooldown = 18.0;
        events.push({
          type: 'heart_boost',
          x: (this.chefs[0].x + this.chefs[1].x) / 2,
          y: (this.chefs[0].y + this.chefs[1].y) / 2,
          seat,
          text: '💕 甜蜜默契加速!',
        });
      }
    }
  }

  private findSoftThrowDirection(
    seat: 0 | 1,
    thrownIng: IngredientItem,
    baseDx: number,
    baseDy: number
  ): { dx: number; dy: number } {
    const chef = this.chefs[seat];
    const startX = chef.x + baseDx * 0.35;
    const startY = chef.y + baseDy * 0.35;
    const minDot = 0.927; // ~22 degree gentle cone
    const maxRange = THROW_MAX_DIST + 0.35;

    const hasWallBetween = (tx: number, ty: number): boolean => {
      const dist = Math.hypot(tx - startX, ty - startY);
      const steps = Math.max(2, Math.ceil(dist / 0.35));
      for (let i = 1; i < steps; i++) {
        const f = i / steps;
        const t = this.getTile(Math.floor(startX + (tx - startX) * f), Math.floor(startY + (ty - startY) * f));
        if (!t || t.type === 'wall') return true;
      }
      return false;
    };

    let bestScore = -Infinity;
    let bestDir: { dx: number; dy: number } | null = null;

    const consider = (tx: number, ty: number, priority: number) => {
      const vx = tx - startX;
      const vy = ty - startY;
      const dist = Math.hypot(vx, vy);
      if (dist < 0.55 || dist > maxRange) return;
      const ndx = vx / dist;
      const ndy = vy / dist;
      const dot = ndx * baseDx + ndy * baseDy;
      if (dot < minDot) return;
      if (hasWallBetween(tx, ty)) return;
      const score = priority * 10 + dot * 2 - dist * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestDir = { dx: ndx, dy: ndy };
      }
    };

    // Priority 3: Empty-handed partner chef!
    const partner = this.chefs[seat === 0 ? 1 : 0];
    if (!partner.holding) {
      consider(partner.x, partner.y, 3);
    }

    // Priority 2: Cookware or Plate that accepts this ingredient
    // Priority 1: Empty chopping board for raw choppable ingredient
    const needsChop = thrownIng.state === 'raw' && INGREDIENT_META[thrownIng.ingredient].choppable;
    for (const tile of this.tiles) {
      if (tile.item?.kind === 'cookware' && canAddIngredientToCookware(tile.item, thrownIng)) {
        consider(tile.x + 0.5, tile.y + 0.5, 2);
      } else if (tile.item?.kind === 'plate' && canAddToPlate(tile.item, thrownIng)) {
        consider(tile.x + 0.5, tile.y + 0.5, 2);
      } else if (needsChop && tile.type === 'chopping' && !tile.item) {
        consider(tile.x + 0.5, tile.y + 0.5, 1);
      }
    }

    return bestDir ?? { dx: baseDx, dy: baseDy };
  }

  private performThrow(seat: 0 | 1, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    if (!this.isThrowableHolding(chef.holding)) return;
    const thrownIng = chef.holding as IngredientItem;
    chef.holding = null;
    chef.busyAction = null;
    chef.busyTile = null;
    const flen = Math.hypot(chef.facingX, chef.facingY) || 1;
    const { dx, dy } = this.findSoftThrowDirection(
      seat,
      thrownIng,
      chef.facingX / flen,
      chef.facingY / flen
    );
    this.thrownItems.push({
      id: this.allocId('throw'),
      item: thrownIng,
      throwerSeat: seat,
      startX: chef.x,
      startY: chef.y,
      x: chef.x + dx * 0.35,
      y: chef.y + dy * 0.35,
      z: 0.25,
      dirX: dx,
      dirY: dy,
      distanceTraveled: 0,
      maxDistance: THROW_MAX_DIST,
    });
    events.push({ type: 'throw', x: chef.x, y: chef.y, seat });
  }

  private stepChefMovement(seat: 0 | 1, dt: number, events: GameEvent[]): void {
    this.stepChefMovementWithInput(seat, this.inputs[seat], dt, events);
  }

  private stepChefMovementWithInput(seat: 0 | 1, inp: PlayerInput, dt: number, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    if (this.bumpCooldown[seat] > 0) this.bumpCooldown[seat] = Math.max(0, this.bumpCooldown[seat] - dt);

    let triggerDash = false;
    if (inp.dashThrowPressed) {
      if (this.isThrowableHolding(chef.holding)) {
        // Update facing before throwing if player is also pushing a direction
        const len = Math.hypot(inp.moveX, inp.moveY);
        if (len > 0.08) {
          chef.facingX = inp.moveX / len;
          chef.facingY = inp.moveY / len;
        }
        this.performThrow(seat, events);
      } else {
        triggerDash = true;
      }
    }

    const res = stepChefKinematics(
      chef,
      { moveX: inp.moveX, moveY: inp.moveY, triggerDash },
      dt,
      {
        getTile: (tx, ty) => this.getTile(tx, ty),
        heartBoostActive: this.heartBoostTimer > 0,
        knockback: this.knockback[seat],
      }
    );
    if (res.cancelledBusy) {
      chef.busyTile = null;
    }
    if (res.dashed) {
      chef.busyTile = null;
      events.push({ type: 'dash', x: chef.x, y: chef.y, seat });
    }
  }

  private isThrowableHolding(item: Item | null): boolean {
    if (!item || item.kind !== 'ingredient') return false;
    return item.state === 'raw' || item.state === 'chopped';
  }

  private isTileWalkable(tx: number, ty: number): boolean {
    return isWalkableTile(this.getTile(tx, ty));
  }

  private findPairedPortal(tile: TileState): TileState | undefined {
    if (tile.type !== 'portal' || tile.portalPairId === undefined) return undefined;
    return this.tiles.find(
      (t) =>
        t.type === 'portal' &&
        t.portalPairId === tile.portalPairId &&
        (t.x !== tile.x || t.y !== tile.y)
    );
  }

  private stepPortals(dt: number, events: GameEvent[]): void {
    for (const seat of [0, 1] as const) {
      if (this.portalCooldown[seat] > 0) {
        this.portalCooldown[seat] = Math.max(0, this.portalCooldown[seat] - dt);
        continue;
      }
      const chef = this.chefs[seat];
      const tx = Math.floor(chef.x);
      const ty = Math.floor(chef.y);
      const tile = this.getTile(tx, ty);
      if (!tile || tile.type !== 'portal') continue;
      if (Math.hypot(chef.x - (tile.x + 0.5), chef.y - (tile.y + 0.5)) > 0.44) continue;
      const partner = this.findPairedPortal(tile);
      if (!partner) continue;

      events.push({ type: 'portal_warp', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      chef.x = partner.x + 0.5;
      chef.y = partner.y + 0.5;
      chef.busyAction = null;
      chef.busyTile = null;
      chef.warpSeq = (chef.warpSeq ?? 0) + 1;
      this.portalCooldown[seat] = 0.85;
      events.push({ type: 'portal_warp', x: partner.x + 0.5, y: partner.y + 0.5, seat, text: '传送!' });
    }
  }

  private stepBridges(dt: number, events: GameEvent[]): void {
    this.bridgeClock += dt;

    // Evaluate pressure plates
    const activeGroups = new Set<number>();
    for (const tile of this.tiles) {
      if (tile.type !== 'pressure_plate') continue;
      const pressed = this.chefs.some(
        (c) => Math.hypot(c.x - (tile.x + 0.5), c.y - (tile.y + 0.5)) < 0.56
      );
      tile.platePressed = pressed;
      if (pressed && tile.bridgeGroup !== undefined) {
        activeGroups.add(tile.bridgeGroup);
      }
    }

    // Evaluate bridge open / warning states
    const phaseInCycle = this.bridgeClock % TIMED_BRIDGE_CYCLE;
    const timedPeriodIndex = Math.floor(this.bridgeClock / TIMED_BRIDGE_CYCLE);
    const timedOpen = timedPeriodIndex % 2 === 0;
    const timedWarn = TIMED_BRIDGE_CYCLE - phaseInCycle <= TIMED_BRIDGE_WARN;

    if (timedWarn && this.level.theme === 'highway' && this.lastWarnHornPeriod !== timedPeriodIndex) {
      this.lastWarnHornPeriod = timedPeriodIndex;
      events.push({
        type: 'truck_horn',
        x: this.level.width / 2,
        y: this.level.height / 2,
        text: timedOpen ? '卡车即将分离!' : '卡车即将对接!',
      });
    }

    for (const tile of this.tiles) {
      if (tile.type !== 'bridge') continue;
      const prevOpen = Boolean(tile.bridgeOpen);
      if (tile.timedBridge) {
        tile.bridgeOpen = timedOpen;
        tile.bridgeWarning = timedWarn;
      } else if (tile.bridgeGroup !== undefined) {
        tile.bridgeOpen = activeGroups.has(tile.bridgeGroup);
        tile.bridgeWarning = false;
      }

      if (!prevOpen && tile.bridgeOpen) {
        events.push({ type: 'bridge_open', x: tile.x + 0.5, y: tile.y + 0.5 });
      }

      // If bridge just closed while a chef is standing on it -> hilarious splash rescue back to nearest bank!
      if (prevOpen && !tile.bridgeOpen) {
        for (const chef of this.chefs) {
          if (Math.floor(chef.x) === tile.x && Math.floor(chef.y) === tile.y) {
            const safe = this.findNearestFloorOnly(chef.x, chef.y, chef.seat);
            chef.x = safe.x;
            chef.y = safe.y;
            chef.vx = 0;
            chef.vy = 0;
            chef.dashTimer = 0;
            chef.warpSeq = (chef.warpSeq ?? 0) + 1;
            events.push({
              type: 'bridge_drop',
              x: tile.x + 0.5,
              y: tile.y + 0.5,
              seat: chef.seat,
              text:
                this.level.theme === 'highway'
                  ? '掉高速路啦!'
                  : this.level.theme === 'volcano'
                    ? '掉岩浆里啦!'
                    : '掉河里啦!',
            });
          }
        }
      }
    }
  }

  private findNearestFloorOnly(x: number, y: number, seat: 0 | 1): { x: number; y: number } {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;
    for (let radius = 1; radius <= 3; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const t = this.getTile(tx + dx, ty + dy);
          if (!t || t.type !== 'floor') continue;
          const cx = t.x + 0.5;
          const cy = t.y + 0.5;
          const d = Math.hypot(cx - x, cy - y);
          if (d < bestDist) {
            bestDist = d;
            best = { x: cx, y: cy };
          }
        }
      }
      if (best) return best;
    }
    const sp = this.level.spawns[seat];
    return { x: sp.x + 0.5, y: sp.y + 0.5 };
  }

  private collidesSolid(x: number, y: number): boolean {
    return collidesWithWorld(x, y, (tx, ty) => this.getTile(tx, ty));
  }

  private moveChefAxis(chef: ChefState, dx: number, dy: number): void {
    moveChefAxisInWorld(chef, dx, dy, (tx, ty) => this.getTile(tx, ty));
  }

  private resolveChefCollisions(events: GameEvent[]): void {
    const c0 = this.chefs[0];
    const c1 = this.chefs[1];
    const dx = c1.x - c0.x;
    const dy = c1.y - c0.y;
    const dist = Math.hypot(dx, dy);
    const minDist = CHEF_RADIUS * 2;
    if (dist > 0.0001 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) * 0.5;
      this.moveChefAxis(c0, -nx * overlap, -ny * overlap);
      this.moveChefAxis(c1, nx * overlap, ny * overlap);

      if (c0.dashTimer > 0 && this.bumpCooldown[0] <= 0) {
        this.knockback[1] = { vx: nx * 5.0, vy: ny * 5.0, ttl: 0.16 };
        this.stats[0].bumps++;
        this.bumpCooldown[0] = 0.4;
        events.push({ type: 'bump', x: (c0.x + c1.x) / 2, y: (c0.y + c1.y) / 2, seat: 0 });
      } else if (c1.dashTimer > 0 && this.bumpCooldown[1] <= 0) {
        this.knockback[0] = { vx: -nx * 5.0, vy: -ny * 5.0, ttl: 0.16 };
        this.stats[1].bumps++;
        this.bumpCooldown[1] = 0.4;
        events.push({ type: 'bump', x: (c0.x + c1.x) / 2, y: (c0.y + c1.y) / 2, seat: 1 });
      }
    }
  }

  private refreshChefTargets(): void {
    for (const seat of [0, 1] as const) {
      const chef = this.chefs[seat];
      const tile = this.findTargetTile(chef);
      if (tile) {
        chef.targetTile = { x: tile.x, y: tile.y };
        chef.targetFloorItemId = null;
        chef.interactHint = this.computeInteractHint(chef, tile);
      } else {
        chef.targetTile = null;
        const floorItem = !chef.holding ? this.findNearestFloorItem(chef) : null;
        chef.targetFloorItemId = floorItem ? floorItem.id : null;
        chef.interactHint = floorItem ? '捡起' : chef.holding ? '放地上' : '交互';
      }
    }
  }

  private findNearestFloorItem(chef: ChefState): FloorItem | null {
    let best: FloorItem | null = null;
    let bestDist = FLOOR_PICKUP_RADIUS;
    for (const fi of this.floorItems) {
      const d = Math.hypot(fi.x - chef.x, fi.y - chef.y);
      if (d <= bestDist) {
        bestDist = d;
        best = fi;
      }
    }
    return best;
  }

  private findTargetTile(chef: ChefState): TileState | null {
    return findChefTargetTile(chef, (tx, ty) => this.getTile(tx, ty));
  }

  private computeInteractHint(chef: ChefState, tile: TileState | null): string {
    if (!tile) return chef.holding ? '放地上' : '交互';
    if (tile.onFire && chef.holding?.kind === 'extinguisher') return '灭火！';
    if (!chef.holding) {
      if (tile.type === 'crate' && tile.crateIngredient) {
        return `拿${INGREDIENT_META[tile.crateIngredient].label}`;
      }
      if (
        tile.type === 'chopping' &&
        tile.item?.kind === 'ingredient' &&
        tile.item.state === 'raw' &&
        INGREDIENT_META[tile.item.ingredient].choppable
      ) {
        return '切菜';
      }
      if (tile.type === 'sink' && tile.item?.kind === 'plate' && tile.item.dirty) {
        return '洗盘子';
      }
      if (tile.item) return '拿取';
      return '交互';
    }
    const held = chef.holding;
    if (tile.type === 'serving' && held.kind === 'plate') {
      return !held.dirty && held.contents.length > 0 ? '出餐！' : '空盘子';
    }
    if (tile.type === 'trash') return '倒掉';
    if (tile.type === 'sink' && held.kind === 'plate' && held.dirty && !tile.item) return '放入洗';
    if (tile.item) {
      if (held.kind === 'ingredient' && tile.item.kind === 'cookware') {
        if (!canAddIngredientToCookware(tile.item, held)) return '不匹配';
        if (tile.item.cookwareType === 'oven_tray') return '放烤盘';
        if (tile.item.cookwareType === 'steamer') return '放蒸笼';
        return '下锅';
      }
      if (held.kind === 'ingredient' && tile.item.kind === 'plate') {
        return canAddToPlate(tile.item, held) ? '装盘' : '不匹配';
      }
      if (held.kind === 'plate' && tile.item.kind === 'ingredient') {
        return canAddToPlate(held, tile.item) ? '装盘' : '不匹配';
      }
      if (held.kind === 'plate' && tile.item.kind === 'cookware') {
        const res = resolveCookwareResult(tile.item);
        return res && canAddToPlate(held, res) ? '装盘' : '未就绪';
      }
      if (held.kind === 'cookware' && tile.item.kind === 'plate') {
        const res = resolveCookwareResult(held);
        return res && canAddToPlate(tile.item, res) ? '装盘' : '未就绪';
      }
      if (held.kind === 'cookware' && tile.item.kind === 'ingredient') {
        return canAddIngredientToCookware(held, tile.item) ? '装入锅' : '不匹配';
      }
      if (this.canSwapTileItems(tile, held, tile.item)) {
        return '交换';
      }
      return '已占用';
    }
    return this.canPlaceOnTile(tile, held) ? '放下' : '交互';
  }

  private canSwapTileItems(tile: TileState, held: Item, target: Item): boolean {
    if (
      tile.type !== 'counter' &&
      tile.type !== 'pass_counter' &&
      tile.type !== 'conveyor' &&
      tile.type !== 'chopping'
    ) {
      return false;
    }
    if (!this.canPlaceOnTile(tile, held)) return false;
    // Only swap non-combinable pairs so deliberate recipe/plating errors still show '不匹配'
    const isCombinePair =
      (held.kind === 'ingredient' && (target.kind === 'cookware' || target.kind === 'plate')) ||
      (target.kind === 'ingredient' && (held.kind === 'cookware' || held.kind === 'plate')) ||
      (held.kind === 'plate' && target.kind === 'cookware') ||
      (held.kind === 'cookware' && target.kind === 'plate');
    return !isCombinePair;
  }

  private handleInteract(seat: 0 | 1, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    const targetPos = chef.targetTile;
    if (!targetPos) {
      // Tier 2: floor item pickup or drop onto walkable floor
      if (!chef.holding && chef.targetFloorItemId) {
        const idx = this.floorItems.findIndex((f) => f.id === chef.targetFloorItemId);
        if (idx !== -1) {
          const picked = this.floorItems.splice(idx, 1)[0];
          chef.holding = picked.item;
          events.push({ type: 'pickup', x: picked.x, y: picked.y, seat });
        }
      } else if (chef.holding) {
        const dropPos = this.findNearestWalkablePos(
          chef.x + chef.facingX * 0.45,
          chef.y + chef.facingY * 0.45,
          chef.x,
          chef.y
        );
        this.floorItems.push({
          id: this.allocId('floor'),
          x: dropPos.x,
          y: dropPos.y,
          item: chef.holding,
        });
        chef.holding = null;
        events.push({ type: 'pickup', x: dropPos.x, y: dropPos.y, seat });
      }
      return;
    }
    const tile = this.getTile(targetPos.x, targetPos.y);
    if (!tile) return;

    // Extinguisher on burning tile
    if (tile.onFire && chef.holding?.kind === 'extinguisher') {
      chef.busyAction = 'extinguish';
      chef.busyTile = { x: tile.x, y: tile.y };
      return;
    }

    // Hands empty
    if (!chef.holding) {
      if (tile.type === 'crate' && tile.crateIngredient) {
        if (tile.item) {
          chef.holding = tile.item;
          tile.item = null;
        } else {
          chef.holding = {
            kind: 'ingredient',
            id: this.allocId('ing'),
            ingredient: tile.crateIngredient,
            state: 'raw',
            chopProgress: 0,
          };
        }
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
        return;
      }

      if (
        tile.type === 'chopping' &&
        tile.item?.kind === 'ingredient' &&
        tile.item.state === 'raw' &&
        INGREDIENT_META[tile.item.ingredient].choppable
      ) {
        chef.busyAction = 'chop';
        chef.busyTile = { x: tile.x, y: tile.y };
        return;
      }

      if (tile.type === 'sink' && tile.item?.kind === 'plate' && tile.item.dirty) {
        chef.busyAction = 'wash';
        chef.busyTile = { x: tile.x, y: tile.y };
        return;
      }

      if (tile.item) {
        if (tile.item.kind === 'cookware') {
          this.cookwareLastTouch.set(tile.item.id, seat);
        }
        chef.holding = tile.item;
        tile.item = null;
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return;
    }

    // Holding an item
    const held = chef.holding;

    // Trash can
    if (tile.type === 'trash') {
      if (held.kind === 'ingredient') {
        chef.holding = null;
      } else if (held.kind === 'plate') {
        held.contents = [];
      } else if (held.kind === 'cookware') {
        this.resetCookware(held);
      }
      events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      return;
    }

    // Serving window
    if (tile.type === 'serving') {
      if (held.kind === 'plate' && !held.dirty) {
        this.handleServePlate(seat, held, tile, events);
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return;
    }

    // Sink placement for dirty plate
    if (tile.type === 'sink') {
      if (held.kind === 'plate' && held.dirty && !tile.item) {
        tile.item = held;
        chef.holding = null;
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return;
    }

    // Interaction with an existing item on the tile
    if (tile.item) {
      if (this.tryCombineItems(seat, chef, tile, events)) return;
      return;
    }

    // Placing onto an empty surface
    if (this.canPlaceOnTile(tile, held)) {
      if (held.kind === 'cookware') {
        this.cookwareLastTouch.set(held.id, seat);
      }
      tile.item = held;
      chef.holding = null;
      events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
    } else {
      events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
    }
  }

  private canPlaceOnTile(tile: TileState, item: Item): boolean {
    if (tile.type === 'stove') {
      return item.kind === 'cookware' && item.cookwareType !== 'oven_tray';
    }
    if (tile.type === 'oven') {
      return item.kind === 'cookware' && item.cookwareType === 'oven_tray';
    }
    if (tile.type === 'chopping') return item.kind === 'ingredient';
    if (tile.type === 'counter' || tile.type === 'pass_counter' || tile.type === 'conveyor') {
      return true;
    }
    return false;
  }

  private tryCombineItems(seat: 0 | 1, chef: ChefState, tile: TileState, events: GameEvent[]): boolean {
    const held = chef.holding;
    const target = tile.item;
    if (!held || !target) return false;

    // Ingredient -> Cookware
    if (held.kind === 'ingredient' && target.kind === 'cookware') {
      if (this.addIngredientToCookware(target, held, seat)) {
        chef.holding = null;
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return true;
    }

    // Ingredient -> Plate
    if (held.kind === 'ingredient' && target.kind === 'plate') {
      if (canAddToPlate(target, held)) {
        const comp = ingredientToPlateComponent(held)!;
        target.contents.push(comp);
        chef.holding = null;
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return true;
    }

    // Plate -> Ingredient (scoop onto held plate)
    if (held.kind === 'plate' && target.kind === 'ingredient') {
      if (canAddToPlate(held, target)) {
        const comp = ingredientToPlateComponent(target)!;
        held.contents.push(comp);
        tile.item = null;
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return true;
    }

    // Plate -> Cookware (plate cooked dish from pot/pan)
    if (held.kind === 'plate' && target.kind === 'cookware') {
      const cooked = resolveCookwareResult(target);
      if (cooked && canAddToPlate(held, cooked)) {
        held.contents.push(cooked);
        this.resetCookware(target);
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return true;
    }

    // Cookware -> Plate (pour cooked dish onto plate on counter)
    if (held.kind === 'cookware' && target.kind === 'plate') {
      const cooked = resolveCookwareResult(held);
      if (cooked && canAddToPlate(target, cooked)) {
        target.contents.push(cooked);
        this.resetCookware(held);
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return true;
    }

    // Cookware -> Ingredient (scoop ingredient into held cookware)
    if (held.kind === 'cookware' && target.kind === 'ingredient') {
      if (this.addIngredientToCookware(held, target, seat)) {
        tile.item = null;
        events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      } else {
        events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return true;
    }

    // Modern Overcooked QoL: 1-tap Counter Item Swap when both hands and counter hold non-combinable items!
    if (this.canSwapTileItems(tile, held, target)) {
      if (held.kind === 'cookware') this.cookwareLastTouch.set(held.id, seat);
      if (target.kind === 'cookware') this.cookwareLastTouch.set(target.id, seat);
      tile.item = held;
      chef.holding = target;
      events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      return true;
    }

    events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
    return true;
  }

  protected addIngredientToCookware(cookware: CookwareItem, ing: IngredientItem, seat: 0 | 1): boolean {
    if (!canAddIngredientToCookware(cookware, ing)) return false;
    const token = ingredientToCookableToken(ing)!;
    const wasCooked = cookware.state === 'cooked';
    const wasEmpty = cookware.contents.length === 0;

    cookware.contents.push(token);
    cookware.burnTimer = 0;
    this.cookwareLastTouch.set(cookware.id, seat);

    if (wasEmpty) {
      cookware.state = 'cooking';
      cookware.progress = 0;
      this.cookElapsedSec.set(cookware.id, 0);
      this.cookTargetSec.set(cookware.id, BASE_COOK_TIME);
    } else if (wasCooked) {
      // Superset upgrade during grace period: resume cooking for +2.5s
      cookware.state = 'cooking';
      cookware.progress = 0;
      this.cookElapsedSec.set(cookware.id, 0);
      this.cookTargetSec.set(cookware.id, EXTRA_COOK_TIME);
    } else {
      // Added while already cooking: add +2.5s to cook target
      const prevTarget = this.cookTargetSec.get(cookware.id) ?? BASE_COOK_TIME;
      const elapsed = this.cookElapsedSec.get(cookware.id) ?? cookware.progress * prevTarget;
      const newTarget = prevTarget + EXTRA_COOK_TIME;
      this.cookTargetSec.set(cookware.id, newTarget);
      cookware.progress = Math.min(1, elapsed / newTarget);
    }
    return true;
  }

  private resetCookware(cookware: CookwareItem): void {
    cookware.contents = [];
    cookware.progress = 0;
    cookware.burnTimer = 0;
    cookware.state = 'empty';
    this.cookElapsedSec.delete(cookware.id);
    this.cookTargetSec.delete(cookware.id);
  }

  private handleServePlate(seat: 0 | 1, plate: PlateItem, tile: TileState, events: GameEvent[]): void {
    if (plate.contents.length === 0) {
      events.push({ type: 'invalid_combo', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      return;
    }
    const dishId = resolvePlatedDish(plate);
    const matchIdx = dishId ? this.orders.findIndex((o) => o.dishId === dishId) : -1;

    if (dishId && matchIdx !== -1) {
      const order = this.orders[matchIdx];
      this.orders.splice(matchIdx, 1);

      // Strict Overcooked! 2 Tip Multiplier rule:
      // Serving the leftmost priority ticket builds streak x1 -> x2 -> x3 -> x4;
      // serving out of order resets the streak back to 0!
      const wasStreak = matchIdx === 0;
      if (wasStreak) {
        this.combo = Math.min(4, this.combo + 1);
      } else {
        this.combo = 0;
      }
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      // Serving first dish immediately ends prep buffer and starts main clock
      if (this.prepTimeRemaining > 0) {
        this.prepTimeRemaining = 0;
      }

      const base = DISH_RECIPES[dishId].baseScore;
      const tip = Math.round(20 * Math.max(0, order.timeRemaining / order.maxTime));
      const multiplier = this.combo >= 1 ? 1 + (this.combo - 1) * 0.25 : 1.0;
      const diffMul = this.difficulty === 'chaos' ? 1.25 : 1.0;
      const baseEarned = Math.round(base * diffMul);
      const totalGained = Math.round((base + tip) * multiplier * diffMul);
      const tipBonus = Math.max(0, totalGained - baseEarned);

      this.ordersBaseScore += baseEarned;
      this.tipsBonusScore += tipBonus;
      this.score += totalGained;
      this.ordersCompleted++;
      this.stats[seat].dishesServed++;

      // Plate consumed and queued to return dirty in 4s
      this.chefs[seat].holding = null;
      this.dirtyReturnQueue.push({ readyIn: DIRTY_PLATE_RETURN_TIME, plateId: plate.id });
      events.push({
        type: 'deliver_success',
        x: tile.x + 0.5,
        y: tile.y + 0.5,
        seat,
        value: totalGained,
        text:
          this.combo >= 2
            ? `+${totalGained} 🔥x${this.combo}`
            : !wasStreak
              ? `+${totalGained} (乱序断连)`
              : `+${totalGained}`,
      });
    } else {
      // Wrong dish penalty
      const deducted = Math.min(this.score, WRONG_ORDER_PENALTY);
      this.score = Math.max(0, this.score - WRONG_ORDER_PENALTY);
      this.failedPenaltyScore += deducted;
      this.combo = 0;
      plate.contents = [];
      events.push({
        type: 'deliver_fail',
        x: tile.x + 0.5,
        y: tile.y + 0.5,
        seat,
        value: -WRONG_ORDER_PENALTY,
        text: `-${WRONG_ORDER_PENALTY} 上错菜啦!`,
      });
    }
  }

  private stepBusyAction(seat: 0 | 1, dt: number, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    if (!chef.busyAction || !chef.busyTile) return;
    const tile = this.getTile(chef.busyTile.x, chef.busyTile.y);
    if (!tile) {
      chef.busyAction = null;
      chef.busyTile = null;
      return;
    }

    if (chef.busyAction === 'chop') {
      if (
        tile.type !== 'chopping' ||
        tile.item?.kind !== 'ingredient' ||
        tile.item.state !== 'raw' ||
        !INGREDIENT_META[tile.item.ingredient].choppable
      ) {
        chef.busyAction = null;
        chef.busyTile = null;
        return;
      }
      const workMul = this.heartBoostTimer > 0 ? 1.25 : 1.0;
      tile.item.chopProgress = Math.min(1, (tile.item.chopProgress ?? 0) + (dt * workMul) / CHOP_TIME);
      if (tile.item.chopProgress >= 1) {
        tile.item.state = 'chopped';
        tile.item.chopProgress = 1;
        this.stats[seat].chops++;
        chef.busyAction = null;
        chef.busyTile = null;
        events.push({ type: 'chop_done', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return;
    }

    if (chef.busyAction === 'wash') {
      if (tile.type !== 'sink' || tile.item?.kind !== 'plate' || !tile.item.dirty) {
        chef.busyAction = null;
        chef.busyTile = null;
        return;
      }
      const workMul = this.heartBoostTimer > 0 ? 1.25 : 1.0;
      tile.item.washProgress = Math.min(1, (tile.item.washProgress ?? 0) + (dt * workMul) / WASH_TIME);
      if (tile.item.washProgress >= 1) {
        tile.item.dirty = false;
        tile.item.washProgress = 0;
        this.stats[seat].washes++;
        chef.busyAction = null;
        chef.busyTile = null;
        events.push({ type: 'wash_done', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
      return;
    }

    if (chef.busyAction === 'extinguish') {
      if (!tile.onFire || chef.holding?.kind !== 'extinguisher') {
        chef.busyAction = null;
        chef.busyTile = null;
        return;
      }
      tile.extinguishProgress = Math.min(1, tile.extinguishProgress + dt / EXTINGUISH_TIME);
      if (tile.extinguishProgress >= 1) {
        tile.onFire = false;
        tile.fireSpreadTimer = 0;
        tile.extinguishProgress = 0;
        this.stats[seat].firesExtinguished++;
        chef.busyAction = null;
        chef.busyTile = null;
        events.push({ type: 'extinguish_done', x: tile.x + 0.5, y: tile.y + 0.5, seat });
      }
    }
  }

  private stepStovesAndFire(dt: number, events: GameEvent[]): void {
    const newFires: TileState[] = [];
    let currentFireCount = this.tiles.filter((t) => t.onFire).length;

    for (const tile of this.tiles) {
      const canCookHere =
        (tile.type === 'stove' && tile.item?.kind === 'cookware' && tile.item.cookwareType !== 'oven_tray') ||
        (tile.type === 'oven' && tile.item?.kind === 'cookware' && tile.item.cookwareType === 'oven_tray');
      if (canCookHere && tile.item?.kind === 'cookware') {
        const cw = tile.item;
        if (cw.state === 'cooking') {
          const target = this.cookTargetSec.get(cw.id) ?? BASE_COOK_TIME;
          const elapsed = (this.cookElapsedSec.get(cw.id) ?? cw.progress * target) + dt;
          this.cookElapsedSec.set(cw.id, elapsed);
          cw.progress = Math.min(1, elapsed / target);
          if (cw.progress >= 1) {
            cw.state = 'cooked';
            cw.burnTimer = 0;
            if (resolveCookwareResult(cw) !== null) {
              events.push({ type: 'cook_done', x: tile.x + 0.5, y: tile.y + 0.5 });
            }
          }
        } else if (cw.state === 'cooked' && resolveCookwareResult(cw) !== null) {
          const burnLimit =
            this.difficulty === 'sweet' ? BURN_GRACE_TIME + 4.0 : this.difficulty === 'chaos' ? 4.5 : BURN_GRACE_TIME;
          cw.burnTimer += dt;
          if (cw.burnTimer >= burnLimit) {
            cw.state = 'burnt';
            cw.burnTimer = burnLimit;
            if (!tile.onFire) {
              tile.onFire = true;
              tile.fireSpreadTimer = 0;
              tile.extinguishProgress = 0;
              currentFireCount++;
              const culprit = this.cookwareLastTouch.get(cw.id) ?? 0;
              this.stats[culprit].firesCaused++;
              events.push({ type: 'burn_fire', x: tile.x + 0.5, y: tile.y + 0.5, seat: culprit });
            }
          }
        }
      }

      if (tile.onFire) {
        tile.fireSpreadTimer += dt;
        if (tile.fireSpreadTimer >= FIRE_SPREAD_TIME && currentFireCount < MAX_FIRES) {
          tile.fireSpreadTimer = 0;
          const neighbors = [
            this.getTile(tile.x + 1, tile.y),
            this.getTile(tile.x - 1, tile.y),
            this.getTile(tile.x, tile.y + 1),
            this.getTile(tile.x, tile.y - 1),
          ].filter(
            (n): n is TileState =>
              Boolean(n) &&
              !n!.onFire &&
              (n!.type === 'counter' ||
                n!.type === 'stove' ||
                n!.type === 'oven' ||
                n!.type === 'chopping' ||
                n!.type === 'pass_counter')
          );
          if (neighbors.length > 0) {
            newFires.push(neighbors[0]);
            currentFireCount++;
          }
        }
      }
    }

    for (const nf of newFires) {
      nf.onFire = true;
      nf.fireSpreadTimer = 0;
      nf.extinguishProgress = 0;
      events.push({ type: 'burn_fire', x: nf.x + 0.5, y: nf.y + 0.5 });
    }
  }

  private stepDirtyPlateReturns(dt: number): void {
    const returnTile = this.tiles.find((t) => t.type === 'plate_return');
    for (const entry of this.dirtyReturnQueue) {
      entry.readyIn -= dt;
    }
    if (returnTile && !returnTile.item) {
      const idx = this.dirtyReturnQueue.findIndex((e) => e.readyIn <= 0);
      if (idx !== -1) {
        const ready = this.dirtyReturnQueue.splice(idx, 1)[0];
        returnTile.item = {
          kind: 'plate',
          id: ready.plateId,
          dirty: true,
          washProgress: 0,
          contents: [],
        };
      }
    }
  }

  private stepOrders(dt: number, events: GameEvent[]): void {
    // During Overcooked 2 prep buffer, existing orders stay fresh and do not expire
    if (this.prepTimeRemaining > 0) return;

    for (let i = this.orders.length - 1; i >= 0; i--) {
      const order = this.orders[i];
      order.timeRemaining -= dt;
      if (order.timeRemaining <= 0) {
        this.orders.splice(i, 1);
        this.ordersMissed++;
        this.combo = 0;
        const deducted = Math.min(this.score, WRONG_ORDER_PENALTY);
        this.score = Math.max(0, this.score - WRONG_ORDER_PENALTY);
        this.failedPenaltyScore += deducted;
        events.push({
          type: 'order_expired',
          x: this.level.width / 2,
          y: 0.5,
          value: -WRONG_ORDER_PENALTY,
          text: `-${WRONG_ORDER_PENALTY} 漏单!`,
        });
      }
    }

    this.orderSpawnTimer -= dt;
    if (this.orders.length === 0 || (this.orderSpawnTimer <= 0 && this.orders.length < MAX_ORDERS)) {
      this.spawnOrder();
      // Final 60s Rush Hour tightens order cadence just like Overcooked! 2
      this.orderSpawnTimer = this.timeRemaining <= 60 ? 9.5 : 14;
    }
  }

  private spawnOrder(): void {
    if (this.orders.length >= MAX_ORDERS) return;
    const pool = this.level.orderPool;
    const dishId: DishId = pool[Math.floor(this.rng() * pool.length)];
    const complexity = DISH_RECIPES[dishId].requiredItems.length;
    const baseTime = complexity >= 3 ? 60 : 50;
    const maxTime =
      this.difficulty === 'sweet'
        ? Math.round(baseTime * 1.25)
        : this.difficulty === 'chaos'
          ? Math.round(baseTime * 0.85)
          : baseTime;
    this.orders.push({
      id: this.allocId('ord'),
      dishId,
      timeRemaining: maxTime,
      maxTime,
      createdAtSec: this.level.durationSec - this.timeRemaining,
    });
  }

  private findNearestWalkablePos(
    targetX: number,
    targetY: number,
    fallbackX: number,
    fallbackY: number
  ): { x: number; y: number } {
    const tx = Math.floor(targetX);
    const ty = Math.floor(targetY);
    if (this.isTileWalkable(tx, ty)) {
      return {
        x: Math.max(tx + 0.25, Math.min(tx + 0.75, targetX)),
        y: Math.max(ty + 0.25, Math.min(ty + 0.75, targetY)),
      };
    }
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;
    for (let radius = 1; radius <= 2; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = tx + dx;
          const ny = ty + dy;
          if (!this.isTileWalkable(nx, ny)) continue;
          const cx = nx + 0.5;
          const cy = ny + 0.5;
          const d = Math.hypot(cx - targetX, cy - targetY);
          if (d < bestDist) {
            bestDist = d;
            best = { x: cx, y: cy };
          }
        }
      }
      if (best) return best;
    }
    return { x: fallbackX, y: fallbackY };
  }

  private stepThrownItems(dt: number, events: GameEvent[]): void {
    for (let i = this.thrownItems.length - 1; i >= 0; i--) {
      const th = this.thrownItems[i];
      const stepDist = Math.min(THROW_SPEED * dt, th.maxDistance - th.distanceTraveled);
      const nextX = th.x + th.dirX * stepDist;
      const nextY = th.y + th.dirY * stepDist;
      th.x = nextX;
      th.y = nextY;
      th.distanceTraveled += stepDist;
      const t = Math.min(1, th.distanceTraveled / th.maxDistance);
      th.z = Math.max(0, 4 * t * (1 - t) * 0.9);

      // Check mid-air catch by partner (empty hands)
      const partnerSeat: 0 | 1 = th.throwerSeat === 0 ? 1 : 0;
      const partner = this.chefs[partnerSeat];
      if (!partner.holding && Math.hypot(partner.x - th.x, partner.y - th.y) <= 0.65) {
        partner.holding = th.item;
        this.stats[th.throwerSeat].throwsCaught++;
        events.push({ type: 'catch', x: partner.x, y: partner.y, seat: partnerSeat });
        this.thrownItems.splice(i, 1);
        continue;
      }

      // Check out-of-bounds, portal warp, or wall stop
      const tx = Math.floor(th.x);
      const ty = Math.floor(th.y);
      const tile = this.getTile(tx, ty);

      if (tile?.type === 'portal' && !th.warped) {
        const partner = this.findPairedPortal(tile);
        if (partner) {
          events.push({ type: 'portal_warp', x: tile.x + 0.5, y: tile.y + 0.5, seat: th.throwerSeat });
          th.x = partner.x + 0.5 + th.dirX * 0.35;
          th.y = partner.y + 0.5 + th.dirY * 0.35;
          th.warped = true;
          events.push({ type: 'portal_warp', x: partner.x + 0.5, y: partner.y + 0.5, seat: th.throwerSeat });
          continue;
        }
      }

      const hitBoundary = !tile || tile.type === 'wall';

      if (hitBoundary || th.distanceTraveled >= th.maxDistance - 1e-4) {
        this.resolveThrownLanding(th, tile, events);
        this.thrownItems.splice(i, 1);
      }
    }
  }

  private resolveThrownLanding(th: ThrownItem, tile: TileState | undefined, events: GameEvent[]): void {
    if (!tile) {
      const pos = this.findNearestWalkablePos(th.x, th.y, th.startX, th.startY);
      this.floorItems.push({ id: this.allocId('floor'), x: pos.x, y: pos.y, item: th.item });
      return;
    }

    if (tile.type === 'river' || tile.type === 'highway' || (tile.type === 'bridge' && !tile.bridgeOpen)) {
      events.push({ type: 'splash', x: tile.x + 0.5, y: tile.y + 0.5, seat: th.throwerSeat });
      return;
    }

    if (tile.item?.kind === 'cookware') {
      if (this.addIngredientToCookware(tile.item, th.item, th.throwerSeat)) {
        this.stats[th.throwerSeat].throwsCaught++;
        events.push({ type: 'catch', x: tile.x + 0.5, y: tile.y + 0.5, seat: th.throwerSeat });
        return;
      }
    } else if (tile.item?.kind === 'plate') {
      if (canAddToPlate(tile.item, th.item)) {
        const comp = ingredientToPlateComponent(th.item)!;
        tile.item.contents.push(comp);
        this.stats[th.throwerSeat].throwsCaught++;
        events.push({ type: 'catch', x: tile.x + 0.5, y: tile.y + 0.5, seat: th.throwerSeat });
        return;
      }
    } else if (
      !tile.item &&
      (tile.type === 'counter' ||
        tile.type === 'pass_counter' ||
        tile.type === 'conveyor' ||
        tile.type === 'chopping')
    ) {
      tile.item = th.item;
      events.push({ type: 'pickup', x: tile.x + 0.5, y: tile.y + 0.5, seat: th.throwerSeat });
      return;
    }

    // Fallback: bounce safely to nearest walkable floor tile (never overwrites occupied tile or held item)
    const pos = this.findNearestWalkablePos(th.x, th.y, th.startX, th.startY);
    this.floorItems.push({ id: this.allocId('floor'), x: pos.x, y: pos.y, item: th.item });
  }

  private stepConveyors(dt: number): void {
    this.conveyorTimer += dt;
    if (this.conveyorTimer < CONVEYOR_INTERVAL) return;
    this.conveyorTimer -= CONVEYOR_INTERVAL;

    const conveyors = this.tiles.filter((t) => t.type === 'conveyor' && t.conveyorDir && t.item !== null);
    if (conveyors.length === 0) return;

    const key = (t: TileState) => `${t.x},${t.y}`;
    const targetMap = new Map<string, TileState>();
    const moving = new Set<string>();

    for (const c of conveyors) {
      const delta = DIR_DELTA[c.conveyorDir!];
      const next = this.getTile(c.x + delta.dx, c.y + delta.dy);
      if (next && next.type === 'conveyor') {
        targetMap.set(key(c), next);
        moving.add(key(c));
      }
    }

    // Iteratively resolve both blocked destinations AND merging-track conflicts until convergence
    let changed = true;
    while (changed) {
      changed = false;
      // 1. Prune conveyors whose destination is occupied by a non-moving item
      for (const srcKey of [...moving]) {
        const dest = targetMap.get(srcKey)!;
        const destKey = key(dest);
        if (dest.item !== null && !moving.has(destKey)) {
          moving.delete(srcKey);
          changed = true;
        }
      }
      // 2. If multiple moving conveyors target the same destination, keep only the first and re-prune upstream
      const claimed = new Set<string>();
      for (const c of conveyors) {
        const srcKey = key(c);
        if (!moving.has(srcKey)) continue;
        const destKey = key(targetMap.get(srcKey)!);
        if (claimed.has(destKey)) {
          moving.delete(srcKey);
          changed = true;
        } else {
          claimed.add(destKey);
        }
      }
    }

    const moves: Array<{ src: TileState; dest: TileState; item: Item }> = [];
    for (const c of conveyors) {
      const k = key(c);
      if (!moving.has(k)) continue;
      moves.push({ src: c, dest: targetMap.get(k)!, item: c.item! });
    }

    for (const m of moves) {
      m.src.item = null;
    }
    for (const m of moves) {
      m.dest.item = m.item;
    }
  }

  getSummary(): MatchSummary {
    return computeMatchSummary({
      level: this.level,
      soloMode: this.soloMode,
      score: this.score,
      ordersBaseScore: this.ordersBaseScore,
      tipsBonusScore: this.tipsBonusScore,
      failedPenaltyScore: this.failedPenaltyScore,
      ordersCompleted: this.ordersCompleted,
      ordersMissed: this.ordersMissed,
      maxCombo: this.maxCombo,
      chefs: [
        { seat: 0, nickname: this.chefs[0].nickname, appearance: this.chefs[0].appearance },
        { seat: 1, nickname: this.chefs[1].nickname, appearance: this.chefs[1].appearance },
      ],
      stats: [this.stats[0], this.stats[1]],
    });
  }

  getSnapshot(): GameSnapshot {
    return {
      tick: this.tickCount,
      levelId: this.level.id,
      timeRemaining: this.timeRemaining,
      prepTimeRemaining: this.prepTimeRemaining,
      rushHourActive: this.rushHourAnnounced,
      score: this.score,
      combo: this.combo,
      heartBoostTimer: this.heartBoostTimer,
      soloMode: this.soloMode,
      activeSoloChef: this.activeSoloChef,
      lastInputSeq: [this.lastInputSeq[0], this.lastInputSeq[1]],
      chefs: [
        {
          ...this.chefs[0],
          appearance: { ...this.chefs[0].appearance },
          holding: this.chefs[0].holding ? cloneItem(this.chefs[0].holding) : null,
          busyTile: this.chefs[0].busyTile ? { ...this.chefs[0].busyTile } : null,
          targetTile: this.chefs[0].targetTile ? { ...this.chefs[0].targetTile } : null,
          emote: this.chefs[0].emote ? { ...this.chefs[0].emote } : null,
        },
        {
          ...this.chefs[1],
          appearance: { ...this.chefs[1].appearance },
          holding: this.chefs[1].holding ? cloneItem(this.chefs[1].holding) : null,
          busyTile: this.chefs[1].busyTile ? { ...this.chefs[1].busyTile } : null,
          targetTile: this.chefs[1].targetTile ? { ...this.chefs[1].targetTile } : null,
          emote: this.chefs[1].emote ? { ...this.chefs[1].emote } : null,
        },
      ],
      tiles: this.tiles.map((t) => ({
        ...t,
        item: t.item ? cloneItem(t.item) : null,
      })),
      thrownItems: this.thrownItems.map((th) => ({ ...th, item: { ...th.item } })),
      floorItems: this.floorItems.map((fi) => ({ ...fi, item: cloneItem(fi.item) })),
      orders: this.orders.map((o) => ({ ...o })),
    };
  }
}

export interface MatchSummaryInput {
  level: LevelDefinition;
  soloMode?: boolean;
  score: number;
  ordersBaseScore?: number;
  tipsBonusScore?: number;
  failedPenaltyScore?: number;
  ordersCompleted: number;
  ordersMissed: number;
  maxCombo: number;
  chefs: [
    { seat: 0; nickname: string; appearance: ChefAppearance },
    { seat: 1; nickname: string; appearance: ChefAppearance },
  ];
  stats: [PlayerStats, PlayerStats];
}

function pickTitleForPlayer(mine: PlayerStats, other: PlayerStats, taken: Set<string>): TitleBadge {
  const candidates: Array<{ match: boolean; badge: TitleBadge }> = [
    {
      match: mine.firesCaused >= 1 && mine.firesCaused >= other.firesCaused,
      badge: { title: '厨房纵火犯', description: `把锅点着了 ${mine.firesCaused} 次`, icon: '🔥' },
    },
    {
      match: mine.firesExtinguished >= 1 && mine.firesExtinguished >= other.firesExtinguished,
      badge: { title: '首席消防员', description: `英勇扑灭 ${mine.firesExtinguished} 处大火`, icon: '🧯' },
    },
    {
      match: mine.bumps >= 8 && mine.bumps >= other.bumps,
      badge: { title: '人体路障', description: `疯狂贴贴互撞 ${mine.bumps} 次`, icon: '💥' },
    },
    {
      match: mine.throwsCaught >= 3 && mine.throwsCaught >= other.throwsCaught,
      badge: { title: '神级投手', description: `隔空精准传菜 ${mine.throwsCaught} 次`, icon: '🎯' },
    },
    {
      match: mine.dishesServed >= 1 && mine.dishesServed >= other.dishesServed,
      badge: { title: '端盘大师', description: `稳稳送出 ${mine.dishesServed} 道好菜`, icon: '🍽️' },
    },
    {
      match: mine.chops >= 1 && mine.chops >= other.chops,
      badge: { title: '无情切菜机', description: `狂切食材 ${mine.chops} 份`, icon: '🔪' },
    },
    {
      match: mine.washes >= 1 && mine.washes >= other.washes,
      badge: { title: '洗碗小能手', description: `默默刷净 ${mine.washes} 个盘子`, icon: '🫧' },
    },
    {
      match: true,
      badge: { title: '氛围担当', description: `发送了 ${mine.emotesSent} 个可爱吐槽`, icon: '❤️' },
    },
  ];

  for (const c of candidates) {
    if (c.match && !taken.has(c.badge.title)) {
      taken.add(c.badge.title);
      return c.badge;
    }
  }
  return { title: '默契帮厨', description: '一起把厨房撑起来啦', icon: '👨‍🍳' };
}

export function computeMatchSummary(input: MatchSummaryInput): MatchSummary {
  const thresholds: [number, number, number, number] = input.soloMode
    ? [...input.level.soloStarThresholds]
    : [
        input.level.starThresholds[0],
        input.level.starThresholds[1],
        input.level.starThresholds[2],
        input.level.platinumThreshold,
      ];
  const [s1, s2, s3, s4] = thresholds;
  const stars: 0 | 1 | 2 | 3 | 4 =
    input.score >= s4 ? 4 : input.score >= s3 ? 3 : input.score >= s2 ? 2 : input.score >= s1 ? 1 : 0;
  const passed = stars >= 1;
  const totalFires = input.stats[0].firesCaused + input.stats[1].firesCaused;
  const duoEasterEggTitle =
    stars >= 3 && totalFires === 0 && input.ordersMissed === 0 ? '神仙默契搭档' : undefined;

  const taken = new Set<string>();
  const badge0 = pickTitleForPlayer(input.stats[0], input.stats[1], taken);
  const badge1 = pickTitleForPlayer(input.stats[1], input.stats[0], taken);

  const players: [PlayerSummary, PlayerSummary] = [
    {
      seat: 0,
      nickname: input.chefs[0].nickname,
      appearance: { ...input.chefs[0].appearance },
      stats: { ...input.stats[0] },
      badge: badge0,
    },
    {
      seat: 1,
      nickname: input.chefs[1].nickname,
      appearance: { ...input.chefs[1].appearance },
      stats: { ...input.stats[1] },
      badge: badge1,
    },
  ];

  return {
    levelId: input.level.id,
    worldCode: input.level.worldCode,
    levelName: input.level.name,
    passed,
    score: input.score,
    ordersBaseScore: input.ordersBaseScore ?? input.score,
    tipsBonusScore: input.tipsBonusScore ?? 0,
    failedPenaltyScore: input.failedPenaltyScore ?? 0,
    thresholds,
    stars,
    ordersCompleted: input.ordersCompleted,
    ordersMissed: input.ordersMissed,
    maxCombo: input.maxCombo,
    players,
    duoEasterEggTitle,
  };
}
