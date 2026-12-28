import {
  DISH_RECIPES,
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
  DishId,
  FloorItem,
  GameEvent,
  GameSnapshot,
  IngredientItem,
  Item,
  LevelDefinition,
  Order,
  PlateItem,
  PlayerInput,
  PlayerStats,
  ThrownItem,
  TileState,
} from './types.js';

export interface SimPlayerInit {
  seat: 0 | 1;
  nickname: string;
  appearance: ChefAppearance;
}

const CHEF_RADIUS = 0.34;
const BASE_SPEED = 3.6;
const DASH_SPEED = 8.5;
const DASH_DURATION = 0.2;
const DASH_COOLDOWN = 0.8;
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
  private rng: () => number;
  private nextEntityId = 1;

  private tickCount = 0;
  private timeRemaining: number;
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private ordersCompleted = 0;
  private ordersMissed = 0;
  private activeSoloChef: 0 | 1 = 0;

  private tiles: TileState[];
  private tileGrid: (TileState | undefined)[][];
  private chefs: [ChefState, ChefState];
  private inputs: [PlayerInput, PlayerInput] = [idleInput(), idleInput()];
  private stats: [PlayerStats, PlayerStats] = [emptyStats(), emptyStats()];
  private bumpCooldown: [number, number] = [0, 0];
  private knockback: [{ vx: number; vy: number; ttl: number }, { vx: number; vy: number; ttl: number }] = [
    { vx: 0, vy: 0, ttl: 0 },
    { vx: 0, vy: 0, ttl: 0 },
  ];

  private thrownItems: ThrownItem[] = [];
  private floorItems: FloorItem[] = [];
  private orders: Order[] = [];
  private orderSpawnTimer = 10;
  private dirtyReturnQueue: Array<{ readyIn: number; plateId: string }> = [];

  private cookTargetSec = new Map<string, number>();
  private cookElapsedSec = new Map<string, number>();
  private cookwareLastTouch = new Map<string, 0 | 1>();

  constructor(
    level: LevelDefinition,
    players: [SimPlayerInit, SimPlayerInit],
    opts?: { soloMode?: boolean; rngSeed?: number }
  ) {
    this.level = level;
    this.soloMode = opts?.soloMode ?? false;
    this.rng = mulberry32(opts?.rngSeed ?? Date.now());
    this.timeRemaining = level.durationSec;

    this.tiles = level.tiles.map((t) => ({
      ...t,
      item: null,
      onFire: false,
      fireSpreadTimer: 0,
      extinguishProgress: 0,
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
    const targetSeat: 0 | 1 = this.soloMode && playerIndex === 0 ? this.activeSoloChef : playerIndex;
    const prev = this.inputs[targetSeat];
    this.inputs[targetSeat] = {
      moveX: input.moveX,
      moveY: input.moveY,
      interactPressed: prev.interactPressed || input.interactPressed,
      dashThrowPressed: prev.dashThrowPressed || input.dashThrowPressed,
      switchChefPressed: prev.switchChefPressed || Boolean(input.switchChefPressed),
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
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    // Process chef movement, dashes, and edge-triggered actions
    for (const seat of [0, 1] as const) {
      this.stepChefMovement(seat, dt, events);
    }
    this.resolveChefCollisions(events);

    this.refreshChefTargets();

    // Process edge-triggered interact & dash/throw sequentially (prevents race duplication!)
    for (const seat of [0, 1] as const) {
      const inp = this.inputs[seat];
      if (inp.interactPressed) {
        this.handleInteract(seat, events);
        inp.interactPressed = false;
        this.refreshChefTargets();
      }
      inp.dashThrowPressed = false;
      inp.switchChefPressed = false;
      inp.emoteId = null;
    }

    // Advance ongoing busy actions (chop, wash, extinguish)
    for (const seat of [0, 1] as const) {
      this.stepBusyAction(seat, dt, events);
    }

    // Advance cooking, burning, fire spread
    this.stepStovesAndFire(dt, events);

    // Advance dirty plate returns
    this.stepDirtyPlateReturns(dt);

    // Advance orders & timers
    this.stepOrders(dt, events);

    this.refreshChefTargets();
    return events;
  }

  private stepChefMovement(seat: 0 | 1, dt: number, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    const inp = this.inputs[seat];

    if (chef.dashCooldown > 0) chef.dashCooldown = Math.max(0, chef.dashCooldown - dt);
    if (this.bumpCooldown[seat] > 0) this.bumpCooldown[seat] = Math.max(0, this.bumpCooldown[seat] - dt);

    let mx = inp.moveX;
    let my = inp.moveY;
    const len = Math.hypot(mx, my);
    if (len > 0.08) {
      mx /= len;
      my /= len;
      chef.facingX = mx;
      chef.facingY = my;
      // Moving immediately cancels tap-to-chop / wash / extinguish
      if (chef.busyAction) {
        chef.busyAction = null;
        chef.busyTile = null;
      }
    } else {
      mx = 0;
      my = 0;
    }

    // Trigger dash when dashThrowPressed and not holding a throwable ingredient (throwing added in Task 4)
    if (inp.dashThrowPressed && chef.dashCooldown <= 0 && !this.isThrowableHolding(chef.holding)) {
      chef.dashTimer = DASH_DURATION;
      chef.dashCooldown = DASH_COOLDOWN;
      chef.busyAction = null;
      chef.busyTile = null;
      events.push({ type: 'dash', x: chef.x, y: chef.y, seat });
    }

    let vx = 0;
    let vy = 0;
    if (chef.dashTimer > 0) {
      chef.dashTimer = Math.max(0, chef.dashTimer - dt);
      vx = chef.facingX * DASH_SPEED;
      vy = chef.facingY * DASH_SPEED;
    } else if (!chef.busyAction) {
      vx = mx * BASE_SPEED;
      vy = my * BASE_SPEED;
    }

    const kb = this.knockback[seat];
    if (kb.ttl > 0) {
      kb.ttl = Math.max(0, kb.ttl - dt);
      vx += kb.vx;
      vy += kb.vy;
    }

    chef.vx = vx;
    chef.vy = vy;

    this.moveChefAxis(chef, vx * dt, 0);
    this.moveChefAxis(chef, 0, vy * dt);
  }

  private isThrowableHolding(item: Item | null): boolean {
    if (!item || item.kind !== 'ingredient') return false;
    return item.state === 'raw' || item.state === 'chopped';
  }

  private isTileWalkable(tx: number, ty: number): boolean {
    const tile = this.getTile(tx, ty);
    return tile?.type === 'floor';
  }

  private collidesSolid(x: number, y: number): boolean {
    const minX = Math.floor(x - CHEF_RADIUS);
    const maxX = Math.floor(x + CHEF_RADIUS);
    const minY = Math.floor(y - CHEF_RADIUS);
    const maxY = Math.floor(y + CHEF_RADIUS);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!this.isTileWalkable(tx, ty)) {
          const nearestX = Math.max(tx, Math.min(x, tx + 1));
          const nearestY = Math.max(ty, Math.min(y, ty + 1));
          const dx = x - nearestX;
          const dy = y - nearestY;
          if (dx * dx + dy * dy < CHEF_RADIUS * CHEF_RADIUS - 1e-6) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private moveChefAxis(chef: ChefState, dx: number, dy: number): void {
    const nextX = chef.x + dx;
    const nextY = chef.y + dy;
    if (!this.collidesSolid(nextX, nextY)) {
      chef.x = nextX;
      chef.y = nextY;
    }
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
      chef.targetTile = tile ? { x: tile.x, y: tile.y } : null;
      chef.targetFloorItemId = null;
      chef.interactHint = this.computeInteractHint(chef, tile);
    }
  }

  private findTargetTile(chef: ChefState): TileState | null {
    const cx = Math.floor(chef.x);
    const cy = Math.floor(chef.y);
    let best: TileState | null = null;
    let bestScore = -Infinity;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const tile = this.getTile(cx + dx, cy + dy);
        if (!tile || tile.type === 'floor' || tile.type === 'wall' || tile.type === 'river') continue;

        const tx = tile.x + 0.5;
        const ty = tile.y + 0.5;
        const vx = tx - chef.x;
        const vy = ty - chef.y;
        const dist = Math.hypot(vx, vy);
        if (dist > 1.35) continue;

        const dot = (vx / dist) * chef.facingX + (vy / dist) * chef.facingY;
        if (dot < 0.25) continue;

        let score = dot * 2.2 - dist;
        // Prioritize actionable stations
        if (tile.onFire && chef.holding?.kind === 'extinguisher') score += 3.0;
        else if (tile.item !== null || tile.type === 'crate' || tile.type === 'serving' || tile.type === 'trash') {
          score += 0.45;
        }
        if (score > bestScore) {
          bestScore = score;
          best = tile;
        }
      }
    }
    return best;
  }

  private computeInteractHint(chef: ChefState, tile: TileState | null): string {
    if (!tile) return chef.holding ? '放下' : '交互';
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
    if (tile.type === 'serving' && chef.holding.kind === 'plate') return '出餐！';
    if (tile.type === 'trash') return '倒掉';
    if (tile.type === 'sink' && chef.holding.kind === 'plate' && chef.holding.dirty && !tile.item) return '放入洗';
    if (tile.item?.kind === 'plate' || chef.holding.kind === 'plate') return '装盘';
    if (tile.item?.kind === 'cookware') return '下锅';
    return '放下';
  }

  private handleInteract(seat: 0 | 1, events: GameEvent[]): void {
    const chef = this.chefs[seat];
    const targetPos = chef.targetTile;
    if (!targetPos) return;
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
    if (tile.type === 'stove') return item.kind === 'cookware';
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
    const dishId = resolvePlatedDish(plate);
    const matchIdx = dishId ? this.orders.findIndex((o) => o.dishId === dishId) : -1;

    if (dishId && matchIdx !== -1) {
      const order = this.orders[matchIdx];
      this.orders.splice(matchIdx, 1);

      if (matchIdx === 0) {
        this.combo = Math.min(4, this.combo + 1);
      } else {
        this.combo = Math.max(1, this.combo);
      }
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;

      const base = DISH_RECIPES[dishId].baseScore;
      const tip = Math.round(20 * Math.max(0, order.timeRemaining / order.maxTime));
      const multiplier = 1 + (this.combo - 1) * 0.25;
      const gained = Math.round((base + tip) * multiplier);
      this.score += gained;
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
        value: gained,
        text: `+${gained}`,
      });
    } else {
      // Wrong dish penalty
      this.score = Math.max(0, this.score - WRONG_ORDER_PENALTY);
      this.combo = 0;
      plate.contents = [];
      events.push({
        type: 'deliver_fail',
        x: tile.x + 0.5,
        y: tile.y + 0.5,
        seat,
        value: -WRONG_ORDER_PENALTY,
        text: `-${WRONG_ORDER_PENALTY}`,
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
      tile.item.chopProgress = Math.min(1, (tile.item.chopProgress ?? 0) + dt / CHOP_TIME);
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
      tile.item.washProgress = Math.min(1, (tile.item.washProgress ?? 0) + dt / WASH_TIME);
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
      if (tile.type === 'stove' && tile.item?.kind === 'cookware') {
        const cw = tile.item;
        if (cw.state === 'cooking') {
          const target = this.cookTargetSec.get(cw.id) ?? BASE_COOK_TIME;
          const elapsed = (this.cookElapsedSec.get(cw.id) ?? cw.progress * target) + dt;
          this.cookElapsedSec.set(cw.id, elapsed);
          cw.progress = Math.min(1, elapsed / target);
          if (cw.progress >= 1) {
            cw.state = 'cooked';
            cw.burnTimer = 0;
            events.push({ type: 'cook_done', x: tile.x + 0.5, y: tile.y + 0.5 });
          }
        } else if (cw.state === 'cooked') {
          cw.burnTimer += dt;
          if (cw.burnTimer >= BURN_GRACE_TIME) {
            cw.state = 'burnt';
            cw.burnTimer = BURN_GRACE_TIME;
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
              (n!.type === 'counter' || n!.type === 'stove' || n!.type === 'chopping' || n!.type === 'pass_counter')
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
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const order = this.orders[i];
      order.timeRemaining -= dt;
      if (order.timeRemaining <= 0) {
        this.orders.splice(i, 1);
        this.ordersMissed++;
        this.combo = 0;
        this.score = Math.max(0, this.score - WRONG_ORDER_PENALTY);
        events.push({
          type: 'order_expired',
          x: this.level.width / 2,
          y: 0.5,
          value: -WRONG_ORDER_PENALTY,
        });
      }
    }

    this.orderSpawnTimer -= dt;
    if (this.orders.length === 0 || (this.orderSpawnTimer <= 0 && this.orders.length < MAX_ORDERS)) {
      this.spawnOrder();
      this.orderSpawnTimer = this.timeRemaining < 45 ? 10 : 14;
    }
  }

  private spawnOrder(): void {
    if (this.orders.length >= MAX_ORDERS) return;
    const pool = this.level.orderPool;
    const dishId: DishId = pool[Math.floor(this.rng() * pool.length)];
    const complexity = DISH_RECIPES[dishId].requiredItems.length;
    const maxTime = complexity >= 3 ? 60 : 50;
    this.orders.push({
      id: this.allocId('ord'),
      dishId,
      timeRemaining: maxTime,
      maxTime,
      createdAtSec: this.level.durationSec - this.timeRemaining,
    });
  }

  getSnapshot(): GameSnapshot {
    return {
      tick: this.tickCount,
      levelId: this.level.id,
      timeRemaining: this.timeRemaining,
      score: this.score,
      combo: this.combo,
      soloMode: this.soloMode,
      activeSoloChef: this.activeSoloChef,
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
