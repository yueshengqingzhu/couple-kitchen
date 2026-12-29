import type { Item, TileState } from './types.js';

export const FIXED_TICK_DT = 1 / 30;
export const CHEF_RADIUS = 0.34;
export const BASE_SPEED = 3.6;
export const DASH_SPEED = 8.5;
export const DASH_DURATION = 0.2;
export const DASH_COOLDOWN = 0.8;

export interface ChefMotionState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  dashTimer: number;
  dashCooldown: number;
  busyAction: 'chop' | 'wash' | 'extinguish' | null;
}

export interface ChefMotionInput {
  moveX: number;
  moveY: number;
  triggerDash?: boolean;
}

export interface ChefMotionWorld {
  getTile: (tx: number, ty: number) => TileState | undefined;
  heartBoostActive: boolean;
  knockback?: { vx: number; vy: number; ttl: number };
}

export function isWalkableTile(tile: TileState | undefined): boolean {
  if (!tile) return false;
  if (
    tile.type === 'floor' ||
    tile.type === 'pressure_plate' ||
    tile.type === 'portal' ||
    tile.type === 'ice'
  ) {
    return true;
  }
  if (tile.type === 'bridge') return Boolean(tile.bridgeOpen);
  return false;
}

export function collidesWithWorld(
  x: number,
  y: number,
  getTile: (tx: number, ty: number) => TileState | undefined
): boolean {
  const minX = Math.floor(x - CHEF_RADIUS);
  const maxX = Math.floor(x + CHEF_RADIUS);
  const minY = Math.floor(y - CHEF_RADIUS);
  const maxY = Math.floor(y + CHEF_RADIUS);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (!isWalkableTile(getTile(tx, ty))) {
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

export function moveChefAxisInWorld(
  state: { x: number; y: number },
  dx: number,
  dy: number,
  getTile: (tx: number, ty: number) => TileState | undefined
): void {
  const nextX = state.x + dx;
  const nextY = state.y + dy;
  if (!collidesWithWorld(nextX, nextY, getTile)) {
    state.x = nextX;
    state.y = nextY;
    return;
  }

  // Overcooked-style gentle corner-slide assist so chefs never snag on narrow doorway/counter corners!
  const nudgeStep = Math.min(0.08, Math.max(Math.abs(dx), Math.abs(dy)) * 0.9);
  if (nudgeStep <= 1e-4) return;

  if (dx !== 0 && dy === 0) {
    const clearUp = !collidesWithWorld(nextX, state.y - 0.28, getTile);
    const clearDown = !collidesWithWorld(nextX, state.y + 0.28, getTile);
    if (clearUp && !clearDown && !collidesWithWorld(state.x, state.y - nudgeStep, getTile)) {
      state.y -= nudgeStep;
    } else if (clearDown && !clearUp && !collidesWithWorld(state.x, state.y + nudgeStep, getTile)) {
      state.y += nudgeStep;
    }
  } else if (dy !== 0 && dx === 0) {
    const clearLeft = !collidesWithWorld(state.x - 0.28, nextY, getTile);
    const clearRight = !collidesWithWorld(state.x + 0.28, nextY, getTile);
    if (clearLeft && !clearRight && !collidesWithWorld(state.x - nudgeStep, state.y, getTile)) {
      state.x -= nudgeStep;
    } else if (clearRight && !clearLeft && !collidesWithWorld(state.x + nudgeStep, state.y, getTile)) {
      state.x += nudgeStep;
    }
  }
}

export interface StepKinematicsResult {
  dashed: boolean;
  cancelledBusy: boolean;
}

/**
 * Single deterministic source of truth for chef movement physics shared by
 * both the authoritative server simulation and client-side prediction replay.
 */
export function stepChefKinematics(
  state: ChefMotionState,
  input: ChefMotionInput,
  dt: number,
  world: ChefMotionWorld
): StepKinematicsResult {
  let dashed = false;
  let cancelledBusy = false;

  if (state.dashCooldown > 0) {
    state.dashCooldown = Math.max(0, state.dashCooldown - dt);
  }

  let mx = input.moveX;
  let my = input.moveY;
  const len = Math.hypot(mx, my);
  if (len > 0.08) {
    mx /= len;
    my /= len;
    state.facingX = mx;
    state.facingY = my;
    if (state.busyAction) {
      state.busyAction = null;
      cancelledBusy = true;
    }
  } else {
    mx = 0;
    my = 0;
  }

  if (input.triggerDash && state.dashCooldown <= 0) {
    state.dashTimer = DASH_DURATION;
    state.dashCooldown = DASH_COOLDOWN;
    if (state.busyAction) {
      state.busyAction = null;
      cancelledBusy = true;
    }
    dashed = true;
  }

  const onIce = world.getTile(Math.floor(state.x), Math.floor(state.y))?.type === 'ice';
  let vx = 0;
  let vy = 0;

  if (state.dashTimer > 0) {
    state.dashTimer = Math.max(0, state.dashTimer - dt);
    vx = state.facingX * DASH_SPEED;
    vy = state.facingY * DASH_SPEED;
  } else if (!state.busyAction) {
    const boostMul = world.heartBoostActive ? 1.18 : 1.0;
    const moveSpd = BASE_SPEED * boostMul * (onIce ? 1.18 : 1.0);
    const targetVx = mx * moveSpd;
    const targetVy = my * moveSpd;
    if (onIce) {
      const glide = Math.min(1, dt * 2.8);
      vx = state.vx + (targetVx - state.vx) * glide;
      vy = state.vy + (targetVy - state.vy) * glide;
    } else {
      vx = targetVx;
      vy = targetVy;
    }
  }

  if (world.knockback && world.knockback.ttl > 0) {
    world.knockback.ttl = Math.max(0, world.knockback.ttl - dt);
    vx += world.knockback.vx;
    vy += world.knockback.vy;
  }

  state.vx = vx;
  state.vy = vy;

  moveChefAxisInWorld(state, vx * dt, 0, world.getTile);
  moveChefAxisInWorld(state, 0, vy * dt, world.getTile);

  return { dashed, cancelledBusy };
}

/**
 * Shared target-station selection logic used by both server interaction and
 * 0ms client-side highlight prediction.
 */
export function findChefTargetTile(
  chef: { x: number; y: number; facingX: number; facingY: number; holding: Item | null },
  getTile: (tx: number, ty: number) => TileState | undefined
): TileState | null {
  const cx = Math.floor(chef.x);
  const cy = Math.floor(chef.y);
  let best: TileState | null = null;
  let bestScore = -Infinity;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const tile = getTile(cx + dx, cy + dy);
      if (
        !tile ||
        tile.type === 'floor' ||
        tile.type === 'wall' ||
        tile.type === 'river' ||
        tile.type === 'highway' ||
        tile.type === 'pressure_plate' ||
        tile.type === 'bridge' ||
        tile.type === 'portal' ||
        tile.type === 'ice'
      ) {
        continue;
      }

      const tx = tile.x + 0.5;
      const ty = tile.y + 0.5;
      const vx = tx - chef.x;
      const vy = ty - chef.y;
      const dist = Math.hypot(vx, vy);
      if (dist > 1.35) continue;

      const dot = (vx / dist) * chef.facingX + (vy / dist) * chef.facingY;
      if (dot < 0.25) continue;

      let score = dot * 2.2 - dist;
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
