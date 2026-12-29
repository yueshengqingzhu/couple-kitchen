import type { GameSnapshot, TileState } from '@couple-kitchen/shared';

const CHEF_RADIUS = 0.34;
const BASE_SPEED = 3.6;
const DASH_SPEED = 8.5;

export class LocalChefPredictor {
  private lastLevelId = -1;
  private lastSeat: 0 | 1 = 0;
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private facingX = 0;
  private facingY = 1;
  private initialized = false;
  private tileMap = new Map<string, TileState>();
  private lastTickSeen = -1;

  reset(): void {
    this.initialized = false;
    this.lastLevelId = -1;
    this.lastTickSeen = -1;
    this.tileMap.clear();
  }

  private isWalkable(tx: number, ty: number): boolean {
    const t = this.tileMap.get(`${tx},${ty}`);
    if (!t) return false;
    if (t.type === 'floor' || t.type === 'pressure_plate' || t.type === 'portal' || t.type === 'ice') return true;
    if (t.type === 'bridge') return Boolean(t.bridgeOpen);
    return false;
  }

  private collides(x: number, y: number): boolean {
    const minX = Math.floor(x - CHEF_RADIUS);
    const maxX = Math.floor(x + CHEF_RADIUS);
    const minY = Math.floor(y - CHEF_RADIUS);
    const maxY = Math.floor(y + CHEF_RADIUS);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!this.isWalkable(tx, ty)) {
          const nx = Math.max(tx, Math.min(x, tx + 1));
          const ny = Math.max(ty, Math.min(y, ty + 1));
          const dx = x - nx;
          const dy = y - ny;
          if (dx * dx + dy * dy < CHEF_RADIUS * CHEF_RADIUS - 1e-6) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private moveAxis(dx: number, dy: number): void {
    const nx = this.x + dx;
    const ny = this.y + dy;
    if (!this.collides(nx, ny)) {
      this.x = nx;
      this.y = ny;
      return;
    }
    const nudge = Math.min(0.08, Math.max(Math.abs(dx), Math.abs(dy)) * 0.9);
    if (nudge <= 1e-4) return;
    if (dx !== 0 && dy === 0) {
      const up = !this.collides(nx, this.y - 0.28);
      const dn = !this.collides(nx, this.y + 0.28);
      if (up && !dn && !this.collides(this.x, this.y - nudge)) this.y -= nudge;
      else if (dn && !up && !this.collides(this.x, this.y + nudge)) this.y += nudge;
    } else if (dy !== 0 && dx === 0) {
      const lt = !this.collides(this.x - 0.28, ny);
      const rt = !this.collides(this.x + 0.28, ny);
      if (lt && !rt && !this.collides(this.x - nudge, this.y)) this.x -= nudge;
      else if (rt && !lt && !this.collides(this.x + nudge, this.y)) this.x += nudge;
    }
  }

  predict(
    snapshot: GameSnapshot,
    localSeat: 0 | 1,
    moveInput: { moveX: number; moveY: number },
    dt: number
  ): GameSnapshot {
    const activeSeat: 0 | 1 = snapshot.soloMode ? snapshot.activeSoloChef : localSeat;
    const auth = snapshot.chefs[activeSeat];

    if (this.lastTickSeen !== snapshot.tick || this.lastLevelId !== snapshot.levelId) {
      this.lastTickSeen = snapshot.tick;
      this.tileMap.clear();
      for (const t of snapshot.tiles) {
        this.tileMap.set(`${t.x},${t.y}`, t);
      }
    }

    if (!this.initialized || this.lastLevelId !== snapshot.levelId || this.lastSeat !== activeSeat) {
      this.initialized = true;
      this.lastLevelId = snapshot.levelId;
      this.lastSeat = activeSeat;
      this.x = auth.x;
      this.y = auth.y;
      this.vx = auth.vx;
      this.vy = auth.vy;
      this.facingX = auth.facingX;
      this.facingY = auth.facingY;
    }

    // Reconcile smoothly against authoritative server state (snap on teleport/splash/large knockback!)
    const errX = auth.x - this.x;
    const errY = auth.y - this.y;
    const errDist = Math.hypot(errX, errY);

    let mx = moveInput.moveX;
    let my = moveInput.moveY;
    const mLen = Math.hypot(mx, my);
    const hasMove = mLen > 0.08;
    if (hasMove) {
      mx /= mLen;
      my /= mLen;
      this.facingX = mx;
      this.facingY = my;
    } else {
      mx = 0;
      my = 0;
    }

    if (errDist > 1.35) {
      this.x = auth.x;
      this.y = auth.y;
      this.vx = auth.vx;
      this.vy = auth.vy;
    } else if (errDist > 0.01) {
      // Gentle reconciliation while moving so high-latency RTT never rubber-bands; faster settle when stopped!
      const pull = Math.min(1, dt * (hasMove ? 4.8 : 11.5));
      const stepX = errX * pull;
      const stepY = errY * pull;
      if (!this.collides(this.x + stepX, this.y + stepY)) {
        this.x += stepX;
        this.y += stepY;
      }
    }

    // Immediate 0ms client-side movement prediction!
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const onIce = this.tileMap.get(`${Math.floor(this.x)},${Math.floor(this.y)}`)?.type === 'ice';
    const boostMul = (snapshot.heartBoostTimer ?? 0) > 0 ? 1.18 : 1.0;

    if (auth.dashTimer > 0) {
      this.vx = this.facingX * DASH_SPEED;
      this.vy = this.facingY * DASH_SPEED;
    } else if (!auth.busyAction || hasMove) {
      const targetSpd = BASE_SPEED * boostMul * (onIce ? 1.18 : 1.0);
      const tvx = mx * targetSpd;
      const tvy = my * targetSpd;
      if (onIce) {
        const glide = Math.min(1, clampedDt * 2.8);
        this.vx += (tvx - this.vx) * glide;
        this.vy += (tvy - this.vy) * glide;
      } else {
        this.vx = tvx;
        this.vy = tvy;
      }
    } else {
      this.vx = 0;
      this.vy = 0;
    }

    this.moveAxis(this.vx * clampedDt, 0);
    this.moveAxis(0, this.vy * clampedDt);

    const patchedChef = {
      ...auth,
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facingX: this.facingX,
      facingY: this.facingY,
      busyAction: hasMove ? null : auth.busyAction,
    };

    const nextChefs: [typeof auth, typeof auth] =
      activeSeat === 0 ? [patchedChef, snapshot.chefs[1]] : [snapshot.chefs[0], patchedChef];

    return {
      ...snapshot,
      chefs: nextChefs,
    };
  }
}
