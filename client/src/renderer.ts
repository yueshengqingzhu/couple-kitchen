import {
  EMOTE_DEFS,
  getLevelById,
  resolveCookwareResult,
  type ChefState,
  type CookwareItem,
  type DishComponent,
  type GameEvent,
  type GameSnapshot,
  type IngredientItem,
  type IngredientType,
  type Item,
  type LevelTheme,
  type PlateItem,
  type TileState,
} from '@couple-kitchen/shared';
import type { JoystickVisual } from './input.js';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'circle' | 'star' | 'text';
  text?: string;
}

interface ThemePalette {
  bg: string;
  floorA: string;
  floorB: string;
  counterTop: string;
  counterSide: string;
  accent: string;
}

const THEMES: Record<LevelTheme, ThemePalette> = {
  burger: {
    bg: '#3a261f',
    floorA: '#fcebd7',
    floorB: '#f5dec2',
    counterTop: '#e7b98a',
    counterSide: '#b87d4b',
    accent: '#ff7b7b',
  },
  river: {
    bg: '#1f3644',
    floorA: '#f7f1df',
    floorB: '#ece3ca',
    counterTop: '#deb587',
    counterSide: '#a57649',
    accent: '#4ecdc4',
  },
  sushi: {
    bg: '#263238',
    floorA: '#f4f0e4',
    floorB: '#e7e1cf',
    counterTop: '#d7c49e',
    counterSide: '#9e8963',
    accent: '#ff8a65',
  },
  hotpot: {
    bg: '#3d1c1a',
    floorA: '#fae5d3',
    floorB: '#f3d2b9',
    counterTop: '#c97b63',
    counterSide: '#8c4734',
    accent: '#e63946',
  },
  nightmarket: {
    bg: '#1c1b29',
    floorA: '#f3e4d2',
    floorB: '#e7d3bc',
    counterTop: '#d49a6a',
    counterSide: '#8f5830',
    accent: '#ffd166',
  },
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export class KitchenRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 960;
  private height = 540;
  private dpr = 1;

  private tileSize = 56;
  private offsetX = 0;
  private offsetY = 0;

  private particles: Particle[] = [];
  private lastRenderMs = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');
    this.ctx = ctx;
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(200, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  ingestEvents(events: GameEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'chop_done':
          this.spawnBurst(ev.x, ev.y, '#95d5b2', 10, 'circle');
          break;
        case 'wash_done':
          this.spawnBurst(ev.x, ev.y, '#80edff', 10, 'circle');
          break;
        case 'cook_done':
          this.spawnBurst(ev.x, ev.y, '#ffd166', 12, 'star');
          break;
        case 'burn_fire':
          this.spawnBurst(ev.x, ev.y, '#ff595e', 14, 'circle');
          break;
        case 'extinguish_done':
          this.spawnBurst(ev.x, ev.y, '#ffffff', 16, 'circle');
          break;
        case 'deliver_success':
          this.spawnBurst(ev.x, ev.y, '#ffd166', 18, 'star');
          this.spawnFloatingText(ev.x, ev.y - 0.3, ev.text ?? '+50', '#2ec4b6');
          break;
        case 'deliver_fail':
        case 'order_expired':
          this.spawnFloatingText(ev.x, ev.y, ev.text ?? '-15', '#ff595e');
          break;
        case 'dash':
          this.spawnBurst(ev.x, ev.y + 0.2, 'rgba(255,255,255,0.85)', 6, 'circle');
          break;
        case 'bump':
          this.spawnBurst(ev.x, ev.y, '#ffd166', 10, 'star');
          this.spawnFloatingText(ev.x, ev.y - 0.3, '哎哟!', '#ff7b7b');
          break;
        case 'catch':
          this.spawnBurst(ev.x, ev.y, '#a8f0c6', 8, 'star');
          this.spawnFloatingText(ev.x, ev.y - 0.4, '接住!', '#38b000');
          break;
        case 'splash':
          this.spawnBurst(ev.x, ev.y, '#64dfdf', 14, 'circle');
          this.spawnFloatingText(ev.x, ev.y - 0.3, '扑通!', '#48bfe3');
          break;
        case 'invalid_combo':
          this.spawnFloatingText(ev.x, ev.y - 0.3, '配不上', '#ff6b6b');
          break;
      }
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, kind: 'circle' | 'star'): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.0 + Math.random() * 2.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.5,
        size: 3 + Math.random() * 4,
        color,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        kind,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: -1.1,
      size: 16,
      color,
      life: 1.0,
      maxLife: 1.0,
      kind: 'text',
      text,
    });
  }

  private stepParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind !== 'text') {
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
    }
  }

  render(snapshot: GameSnapshot, localSeat: 0 | 1, joystick: JoystickVisual, nowMs: number): void {
    const dt = this.lastRenderMs ? Math.min(0.05, (nowMs - this.lastRenderMs) / 1000) : 1 / 60;
    this.lastRenderMs = nowMs;
    this.stepParticles(dt);

    const level = getLevelById(snapshot.levelId);
    const cols = level?.width ?? 14;
    const rows = level?.height ?? 8;
    const palette = THEMES[level?.theme ?? 'burger'];

    // Reserve top space for HUD orders bar & slight bottom padding
    const padTop = 74;
    const padBottom = 14;
    const padX = 16;
    const availW = Math.max(200, this.width - padX * 2);
    const availH = Math.max(120, this.height - padTop - padBottom);
    this.tileSize = Math.floor(Math.min(availW / cols, availH / rows));
    this.offsetX = Math.floor((this.width - this.tileSize * cols) / 2);
    this.offsetY = Math.floor(padTop + (availH - this.tileSize * rows) / 2);

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Background fill
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, this.width, this.height);

    // Outer kitchen frame shadow
    drawRoundRect(
      ctx,
      this.offsetX - 8,
      this.offsetY - 8,
      cols * this.tileSize + 16,
      rows * this.tileSize + 16,
      16
    );
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();

    const activeSeat: 0 | 1 = snapshot.soloMode ? snapshot.activeSoloChef : localSeat;
    const localChef = snapshot.chefs[activeSeat];

    // 1. Draw tiles & station bases
    for (const tile of snapshot.tiles) {
      this.drawTile(ctx, tile, palette, nowMs);
    }

    // 2. Highlight local chef's smart-targeted tile
    if (localChef.targetTile) {
      const tx = this.offsetX + localChef.targetTile.x * this.tileSize;
      const ty = this.offsetY + localChef.targetTile.y * this.tileSize;
      const pulse = 0.65 + 0.35 * Math.sin(nowMs * 0.01);
      ctx.save();
      drawRoundRect(ctx, tx + 2, ty + 2, this.tileSize - 4, this.tileSize - 4, 8);
      ctx.strokeStyle = `rgba(255, 255, 255, ${pulse})`;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Draw items sitting on tiles & fires
    for (const tile of snapshot.tiles) {
      const cx = this.offsetX + (tile.x + 0.5) * this.tileSize;
      const cy = this.offsetY + (tile.y + 0.5) * this.tileSize;
      if (tile.item) {
        this.drawItem(ctx, tile.item, cx, cy - this.tileSize * 0.06, this.tileSize * 0.72, nowMs, tile.type === 'stove');
      }
      if (tile.onFire) {
        this.drawFire(ctx, cx, cy, tile.extinguishProgress, nowMs);
      }
    }

    // 4. Draw floor items
    for (const fi of snapshot.floorItems) {
      const cx = this.offsetX + fi.x * this.tileSize;
      const cy = this.offsetY + fi.y * this.tileSize;
      if (localChef.targetFloorItemId === fi.id) {
        ctx.beginPath();
        ctx.arc(cx, cy, this.tileSize * 0.36, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      this.drawItem(ctx, fi.item, cx, cy, this.tileSize * 0.62, nowMs, false);
    }

    // 5. Draw chefs sorted by Y for natural 2.5D overlap
    const chefsSorted = [...snapshot.chefs].sort((a, b) => a.y - b.y);
    for (const chef of chefsSorted) {
      const isControlled = chef.seat === activeSeat;
      this.drawChef(ctx, chef, isControlled, snapshot.soloMode, nowMs);
    }

    // 6. Draw thrown items in arc
    for (const th of snapshot.thrownItems) {
      const cx = this.offsetX + th.x * this.tileSize;
      const cy = this.offsetY + th.y * this.tileSize;
      // Ground shadow
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, this.tileSize * 0.22, this.tileSize * 0.11, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fill();
      this.drawItem(ctx, th.item, cx, cy - th.z * this.tileSize * 0.9, this.tileSize * 0.68, nowMs, false);
    }

    // 7. Draw emote bubbles above everything
    for (const chef of snapshot.chefs) {
      if (chef.emote) {
        this.drawEmoteBubble(ctx, chef);
      }
    }

    // 8. Draw particles
    this.drawParticles(ctx);

    // 9. Draw floating virtual joystick if active
    if (joystick.active) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(joystick.originX, joystick.originY, 52, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(joystick.knobX, joystick.knobY, 24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawTile(
    ctx: CanvasRenderingContext2D,
    tile: TileState,
    palette: ThemePalette,
    nowMs: number
  ): void {
    const s = this.tileSize;
    const x = this.offsetX + tile.x * s;
    const y = this.offsetY + tile.y * s;

    if (tile.type === 'floor') {
      ctx.fillStyle = (tile.x + tile.y) % 2 === 0 ? palette.floorA : palette.floorB;
      ctx.fillRect(x, y, s, s);
      return;
    }

    if (tile.type === 'river') {
      ctx.fillStyle = '#3ab7c6';
      ctx.fillRect(x, y, s, s);
      const wave = Math.sin(nowMs * 0.004 + tile.y * 1.1) * 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.18, y + s * 0.35 + wave * 0.3);
      ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.22 + wave, x + s * 0.82, y + s * 0.35 + wave * 0.3);
      ctx.moveTo(x + s * 0.2, y + s * 0.7 - wave * 0.3);
      ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.58 - wave, x + s * 0.8, y + s * 0.7 - wave * 0.3);
      ctx.stroke();
      return;
    }

    // 2.5D counter base
    ctx.fillStyle = palette.counterSide;
    ctx.fillRect(x, y, s, s);
    drawRoundRect(ctx, x + 2, y + 2, s - 4, s - 8, 6);
    ctx.fillStyle = tile.type === 'pass_counter' ? '#f4d35e' : palette.counterTop;
    ctx.fill();

    if (tile.type === 'pass_counter') {
      ctx.strokeStyle = '#b87d4b';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (tile.type === 'crate' && tile.crateIngredient) {
      drawRoundRect(ctx, x + 5, y + 5, s - 10, s - 14, 6);
      ctx.fillStyle = '#c88d55';
      ctx.fill();
      ctx.strokeStyle = '#8b5a2b';
      ctx.lineWidth = 2;
      ctx.stroke();
      this.drawIngredientIcon(ctx, tile.crateIngredient, 'raw', x + s * 0.5, y + s * 0.46, s * 0.46);
    } else if (tile.type === 'chopping') {
      drawRoundRect(ctx, x + s * 0.14, y + s * 0.14, s * 0.72, s * 0.62, 5);
      ctx.fillStyle = '#f8e6c8';
      ctx.fill();
      ctx.strokeStyle = '#b98952';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Little knife handle mark
      ctx.fillStyle = '#7f8c8d';
      ctx.fillRect(x + s * 0.68, y + s * 0.22, s * 0.1, s * 0.28);
    } else if (tile.type === 'stove') {
      drawRoundRect(ctx, x + 4, y + 4, s - 8, s - 12, 6);
      ctx.fillStyle = '#4a4e69';
      ctx.fill();
      const cooking = tile.item?.kind === 'cookware' && (tile.item.state === 'cooking' || tile.item.state === 'cooked');
      ctx.beginPath();
      ctx.arc(x + s * 0.5, y + s * 0.45, s * 0.27, 0, Math.PI * 2);
      ctx.strokeStyle = cooking ? '#ff7b00' : '#22223b';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (tile.type === 'sink') {
      drawRoundRect(ctx, x + 6, y + 6, s - 12, s - 16, 8);
      ctx.fillStyle = '#72d6f5';
      ctx.fill();
      ctx.strokeStyle = '#9aa5b1';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (tile.type === 'serving') {
      drawRoundRect(ctx, x + 3, y + 3, s - 6, s - 10, 6);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.font = `bold ${Math.round(s * 0.36)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('出餐', x + s * 0.5, y + s * 0.46);
    } else if (tile.type === 'plate_return') {
      drawRoundRect(ctx, x + 4, y + 4, s - 8, s - 12, 6);
      ctx.fillStyle = '#b8e0d2';
      ctx.fill();
      ctx.fillStyle = '#3a6b5c';
      ctx.font = `bold ${Math.round(s * 0.3)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('回盘', x + s * 0.5, y + s * 0.46);
    } else if (tile.type === 'trash') {
      drawRoundRect(ctx, x + 6, y + 6, s - 12, s - 14, 6);
      ctx.fillStyle = '#495057';
      ctx.fill();
      ctx.fillStyle = '#dee2e6';
      ctx.font = `bold ${Math.round(s * 0.34)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🗑', x + s * 0.5, y + s * 0.46);
    } else if (tile.type === 'conveyor' && tile.conveyorDir) {
      drawRoundRect(ctx, x + 2, y + 2, s - 4, s - 6, 4);
      ctx.fillStyle = '#3d405b';
      ctx.fill();
      ctx.save();
      ctx.translate(x + s * 0.5, y + s * 0.48);
      const rot =
        tile.conveyorDir === 'right'
          ? 0
          : tile.conveyorDir === 'down'
            ? Math.PI / 2
            : tile.conveyorDir === 'left'
              ? Math.PI
              : -Math.PI / 2;
      ctx.rotate(rot);
      const shift = ((nowMs * 0.03) % 14) - 7;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(shift - 6, -7);
      ctx.lineTo(shift + 3, 0);
      ctx.lineTo(shift - 6, 7);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawItem(
    ctx: CanvasRenderingContext2D,
    item: Item,
    cx: number,
    cy: number,
    size: number,
    nowMs: number,
    onStove: boolean
  ): void {
    if (item.kind === 'ingredient') {
      this.drawIngredientIcon(ctx, item.ingredient, item.state, cx, cy, size);
      if (item.chopProgress && item.chopProgress > 0 && item.state === 'raw') {
        this.drawBar(ctx, cx, cy - size * 0.65, size * 0.9, item.chopProgress, '#52b788');
      }
      return;
    }

    if (item.kind === 'plate') {
      this.drawPlate(ctx, item, cx, cy, size);
      if (item.dirty && item.washProgress && item.washProgress > 0) {
        this.drawBar(ctx, cx, cy - size * 0.65, size * 0.9, item.washProgress, '#4cc9f0');
      }
      return;
    }

    if (item.kind === 'cookware') {
      this.drawCookware(ctx, item, cx, cy, size, nowMs, onStove);
      return;
    }

    if (item.kind === 'extinguisher') {
      ctx.save();
      drawRoundRect(ctx, cx - size * 0.22, cy - size * 0.34, size * 0.44, size * 0.68, 6);
      ctx.fillStyle = '#e63946';
      ctx.fill();
      ctx.strokeStyle = '#780000';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f1faee';
      ctx.fillRect(cx - size * 0.14, cy - size * 0.1, size * 0.28, size * 0.22);
      ctx.fillStyle = '#2b2d42';
      ctx.fillRect(cx - size * 0.08, cy - size * 0.46, size * 0.16, size * 0.14);
      ctx.restore();
    }
  }

  private drawPlate(
    ctx: CanvasRenderingContext2D,
    plate: PlateItem,
    cx: number,
    cy: number,
    size: number
  ): void {
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = plate.dirty ? '#c9b79c' : '#ffffff';
    ctx.fill();
    ctx.strokeStyle = plate.dirty ? '#8c7355' : '#ced4da';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (plate.dirty) {
      ctx.fillStyle = '#8b5e34';
      ctx.beginPath();
      ctx.arc(cx - size * 0.12, cy - size * 0.05, size * 0.1, 0, Math.PI * 2);
      ctx.arc(cx + size * 0.12, cy + size * 0.08, size * 0.08, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Draw stacked dish components visibly on plate
    plate.contents.forEach((comp, idx) => {
      const oy = cy - idx * 3;
      this.drawDishComponent(ctx, comp, cx, oy, size * 0.7);
    });
  }

  private drawCookware(
    ctx: CanvasRenderingContext2D,
    cw: CookwareItem,
    cx: number,
    cy: number,
    size: number,
    nowMs: number,
    onStove: boolean
  ): void {
    // Handle
    ctx.strokeStyle = '#343a40';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + size * 0.32, cy);
    ctx.lineTo(cx + size * 0.62, cy - size * 0.15);
    ctx.stroke();

    // Body (pan = dark iron wide circle, pot = steel blue-gray with twin ears)
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = cw.cookwareType === 'pan' ? '#2b2d42' : '#6c757d';
    ctx.fill();
    ctx.strokeStyle = cw.cookwareType === 'pan' ? '#495057' : '#adb5bd';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Contents inside cookware
    if (cw.state === 'burnt') {
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#1a1a1a';
      ctx.fill();
    } else if (cw.contents.length > 0) {
      const res = resolveCookwareResult(cw);
      if (res) {
        this.drawDishComponent(ctx, res, cx, cy, size * 0.68);
      } else {
        cw.contents.forEach((tok, idx) => {
          const ox = cx + (idx - (cw.contents.length - 1) / 2) * (size * 0.22);
          const ing = tok.replace('_chopped', '') as IngredientType;
          this.drawIngredientIcon(ctx, ing, tok.endsWith('_chopped') ? 'chopped' : 'raw', ox, cy, size * 0.42);
        });
      }
    }

    // Progress bar / Cooked checkmark / Incomplete '+' / Burn warning !
    if (cw.state === 'cooking') {
      this.drawBar(ctx, cx, cy - size * 0.68, size * 0.95, cw.progress, '#ff9f1c');
    } else if (cw.state === 'cooked') {
      const hasFinishedDish = resolveCookwareResult(cw) !== null;
      if (!hasFinishedDish) {
        ctx.beginPath();
        ctx.arc(cx + size * 0.3, cy - size * 0.35, size * 0.17, 0, Math.PI * 2);
        ctx.fillStyle = '#ff9f1c';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(size * 0.24)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', cx + size * 0.3, cy - size * 0.34);
      } else if (onStove && cw.burnTimer > 2.0) {
        const blink = Math.sin(nowMs * 0.025) > 0;
        if (blink) {
          ctx.beginPath();
          ctx.arc(cx, cy - size * 0.68, size * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = '#e63946';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.round(size * 0.32)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', cx, cy - size * 0.67);
        }
      } else {
        ctx.beginPath();
        ctx.arc(cx + size * 0.3, cy - size * 0.35, size * 0.16, 0, Math.PI * 2);
        ctx.fillStyle = '#2ec4b6';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(size * 0.22)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✓', cx + size * 0.3, cy - size * 0.34);
      }
    }
  }

  private drawDishComponent(
    ctx: CanvasRenderingContext2D,
    comp: DishComponent,
    cx: number,
    cy: number,
    size: number
  ): void {
    switch (comp) {
      case 'bun':
        this.drawIngredientIcon(ctx, 'bun', 'raw', cx, cy, size);
        break;
      case 'nori':
        this.drawIngredientIcon(ctx, 'nori', 'raw', cx, cy, size);
        break;
      case 'lettuce_chopped':
        this.drawIngredientIcon(ctx, 'lettuce', 'chopped', cx, cy, size);
        break;
      case 'tomato_chopped':
        this.drawIngredientIcon(ctx, 'tomato', 'chopped', cx, cy, size);
        break;
      case 'salmon_chopped':
        this.drawIngredientIcon(ctx, 'salmon', 'chopped', cx, cy, size);
        break;
      case 'cucumber_chopped':
        this.drawIngredientIcon(ctx, 'cucumber', 'chopped', cx, cy, size);
        break;
      case 'patty_cooked':
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#6f3b1e';
        ctx.fill();
        break;
      case 'rice_cooked':
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#fffdf7';
        ctx.fill();
        ctx.strokeStyle = '#e5e5e5';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      case 'stir_fry_tomato_egg':
        ctx.beginPath();
        ctx.arc(cx - size * 0.08, cy, size * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = '#ffbe0b';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + size * 0.1, cy - size * 0.05, size * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = '#e63946';
        ctx.fill();
        break;
      case 'tomato_egg_soup':
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = '#ff6b4a';
        ctx.fill();
        ctx.fillStyle = '#ffe66d';
        ctx.beginPath();
        ctx.arc(cx - 4, cy - 2, size * 0.14, 0, Math.PI * 2);
        ctx.arc(cx + 5, cy + 3, size * 0.1, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'tomato_beef_hotpot':
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
        ctx.fillStyle = '#d62828';
        ctx.fill();
        ctx.fillStyle = '#bc4749';
        ctx.fillRect(cx - size * 0.2, cy - size * 0.12, size * 0.4, size * 0.22);
        break;
      case 'mushroom_shrimp_hotpot':
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
        ctx.fillStyle = '#e9c46a';
        ctx.fill();
        ctx.fillStyle = '#ff8fab';
        ctx.beginPath();
        ctx.arc(cx + 4, cy, size * 0.16, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'deluxe_hotpot':
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = '#c1121f';
        ctx.fill();
        ctx.fillStyle = '#ffbe0b';
        ctx.beginPath();
        ctx.arc(cx - 5, cy - 3, size * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff8fab';
        ctx.beginPath();
        ctx.arc(cx + 5, cy + 3, size * 0.13, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
  }

  private drawIngredientIcon(
    ctx: CanvasRenderingContext2D,
    type: IngredientType,
    state: 'raw' | 'chopped' | 'cooked' | 'burnt',
    cx: number,
    cy: number,
    size: number
  ): void {
    const r = size * 0.36;
    ctx.save();
    if (state === 'chopped') {
      // Draw 3 neat little chopped slices/chunks to distinguish clearly from whole raw item
      const offsets = [
        { dx: -r * 0.45, dy: -r * 0.25 },
        { dx: r * 0.4, dy: -r * 0.2 },
        { dx: 0, dy: r * 0.35 },
      ];
      for (const o of offsets) {
        this.drawRawShape(ctx, type, cx + o.dx, cy + o.dy, r * 0.58);
      }
    } else {
      this.drawRawShape(ctx, type, cx, cy, r);
    }
    ctx.restore();
  }

  private drawRawShape(
    ctx: CanvasRenderingContext2D,
    type: IngredientType,
    cx: number,
    cy: number,
    r: number
  ): void {
    switch (type) {
      case 'bun':
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#f4a261';
        ctx.fill();
        ctx.fillStyle = '#fff3d6';
        ctx.fillRect(cx - r * 0.3, cy - r * 0.3, 3, 2);
        ctx.fillRect(cx + r * 0.15, cy - r * 0.15, 3, 2);
        break;
      case 'patty':
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#c85a53';
        ctx.fill();
        break;
      case 'lettuce':
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#70e000';
        ctx.fill();
        break;
      case 'tomato':
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ef233c';
        ctx.fill();
        ctx.fillStyle = '#38b000';
        ctx.fillRect(cx - 2, cy - r, 4, 4);
        break;
      case 'egg':
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 0.85, r, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#fff8e7';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy + 1, r * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = '#ffb703';
        ctx.fill();
        break;
      case 'rice':
        drawRoundRect(ctx, cx - r * 0.8, cy - r * 0.7, r * 1.6, r * 1.4, 5);
        ctx.fillStyle = '#f8f9fa';
        ctx.fill();
        ctx.strokeStyle = '#adb5bd';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      case 'salmon':
        drawRoundRect(ctx, cx - r, cy - r * 0.65, r * 2, r * 1.3, 4);
        ctx.fillStyle = '#ff7d54';
        ctx.fill();
        ctx.strokeStyle = '#ffd8cc';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.4, cy - r * 0.5);
        ctx.lineTo(cx - r * 0.1, cy + r * 0.5);
        ctx.moveTo(cx + r * 0.2, cy - r * 0.5);
        ctx.lineTo(cx + r * 0.5, cy + r * 0.5);
        ctx.stroke();
        break;
      case 'cucumber':
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = '#2d6a4f';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
        ctx.fillStyle = '#b7e4c7';
        ctx.fill();
        break;
      case 'nori':
        drawRoundRect(ctx, cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7, 3);
        ctx.fillStyle = '#1b4332';
        ctx.fill();
        break;
      case 'beef':
        drawRoundRect(ctx, cx - r, cy - r * 0.65, r * 2, r * 1.3, 6);
        ctx.fillStyle = '#b51736';
        ctx.fill();
        ctx.fillStyle = '#ffccd5';
        ctx.fillRect(cx - r * 0.6, cy - 1.5, r * 1.2, 3);
        break;
      case 'mushroom':
        ctx.beginPath();
        ctx.arc(cx, cy - r * 0.1, r * 0.85, Math.PI, 0);
        ctx.fillStyle = '#8d6e63';
        ctx.fill();
        ctx.fillStyle = '#efebe9';
        ctx.fillRect(cx - r * 0.3, cy - r * 0.1, r * 0.6, r * 0.75);
        break;
      case 'shrimp':
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = '#ff9ebb';
        ctx.fill();
        break;
    }
  }

  private drawChef(
    ctx: CanvasRenderingContext2D,
    chef: ChefState,
    isControlled: boolean,
    soloMode: boolean,
    nowMs: number
  ): void {
    const s = this.tileSize;
    const cx = this.offsetX + chef.x * s;
    const bob = Math.hypot(chef.vx, chef.vy) > 0.2 ? Math.sin(nowMs * 0.02) * 2.5 : 0;
    const cy = this.offsetY + chef.y * s + bob;
    const r = s * 0.36;

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(cx, this.offsetY + chef.y * s + r * 0.75, r * 0.95, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();

    // Active control ring
    if (isControlled) {
      ctx.beginPath();
      ctx.arc(cx, this.offsetY + chef.y * s + r * 0.4, r * 1.15, 0, Math.PI * 2);
      ctx.strokeStyle = soloMode ? '#ffd166' : 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Body / Apron
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = chef.appearance.color;
    ctx.fill();
    ctx.strokeStyle = '#3b2f2f';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Cute face circle shifted slightly in facing direction
    const fx = chef.facingX * r * 0.24;
    const fy = chef.facingY * r * 0.24;
    ctx.beginPath();
    ctx.arc(cx + fx, cy - r * 0.1 + fy, r * 0.66, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe5cc';
    ctx.fill();

    // Eyes
    const ex = cx + fx * 1.45;
    const ey = cy - r * 0.12 + fy * 1.3;
    ctx.fillStyle = '#2b2118';
    ctx.beginPath();
    ctx.arc(ex - r * 0.22, ey, 2.6, 0, Math.PI * 2);
    ctx.arc(ex + r * 0.22, ey, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 110, 130, 0.45)';
    ctx.beginPath();
    ctx.arc(ex - r * 0.34, ey + 4, 3, 0, Math.PI * 2);
    ctx.arc(ex + r * 0.34, ey + 4, 3, 0, Math.PI * 2);
    ctx.fill();

    // Hat
    this.drawHat(ctx, chef.appearance.hat, cx + fx * 0.5, cy - r * 0.72 + fy * 0.4, r);

    // Held item in front of hands
    if (chef.holding) {
      const hx = cx + chef.facingX * r * 1.15;
      const hy = cy + chef.facingY * r * 1.05;
      this.drawItem(ctx, chef.holding, hx, hy, s * 0.62, nowMs, false);
    }

    // Nickname tag
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelW = ctx.measureText(chef.nickname).width + 10;
    drawRoundRect(ctx, cx - labelW / 2, this.offsetY + chef.y * s + r + 3, labelW, 16, 6);
    ctx.fillStyle = 'rgba(30, 22, 18, 0.7)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(chef.nickname, cx, this.offsetY + chef.y * s + r + 5);
  }

  private drawHat(ctx: CanvasRenderingContext2D, hat: ChefState['appearance']['hat'], x: number, y: number, r: number): void {
    ctx.save();
    if (hat === 'chef_hat') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.15, r * 0.32, 0, Math.PI * 2);
      ctx.arc(x, y - r * 0.28, r * 0.36, 0, Math.PI * 2);
      ctx.arc(x + r * 0.28, y - r * 0.15, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x - r * 0.45, y - r * 0.05, r * 0.9, r * 0.26);
      ctx.stroke();
    } else if (hat === 'cat_ears') {
      ctx.fillStyle = '#3b2f2f';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + dir * r * 0.18, y + r * 0.08);
        ctx.lineTo(x + dir * r * 0.56, y - r * 0.42);
        ctx.lineTo(x + dir * r * 0.62, y + r * 0.12);
        ctx.closePath();
        ctx.fill();
      }
    } else if (hat === 'bear_ears') {
      ctx.fillStyle = '#8d5524';
      ctx.beginPath();
      ctx.arc(x - r * 0.45, y - r * 0.1, r * 0.28, 0, Math.PI * 2);
      ctx.arc(x + r * 0.45, y - r * 0.1, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (hat === 'bow') {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.26, y - r * 0.12, r * 0.26, r * 0.18, -0.3, 0, Math.PI * 2);
      ctx.ellipse(x + r * 0.26, y - r * 0.12, r * 0.26, r * 0.18, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y - r * 0.12, r * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = '#ffccd5';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFire(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    extinguishProgress: number,
    nowMs: number
  ): void {
    const flicker = Math.sin(nowMs * 0.025 + cx) * 4;
    const r = this.tileSize * 0.35;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r + flicker * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 89, 0, 0.78)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy - 3, r * 0.6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    if (extinguishProgress > 0) {
      this.drawBar(ctx, cx, cy - r * 1.4, this.tileSize * 0.75, extinguishProgress, '#ffffff');
    }
    ctx.restore();
  }

  private drawEmoteBubble(ctx: CanvasRenderingContext2D, chef: ChefState): void {
    if (!chef.emote) return;
    const def = EMOTE_DEFS[chef.emote.emoteId];
    const cx = this.offsetX + chef.x * this.tileSize;
    const cy = this.offsetY + chef.y * this.tileSize - this.tileSize * 0.95;

    ctx.save();
    ctx.font = 'bold 13px sans-serif';
    const w = Math.max(72, ctx.measureText(def.text).width + 20);
    const h = 28;
    drawRoundRect(ctx, cx - w / 2, cy - h / 2, w, h, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#ff7b7b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#3b2f2f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.text, cx, cy + 1);
    ctx.restore();
  }

  private drawBar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    w: number,
    progress: number,
    color: string
  ): void {
    const h = 7;
    drawRoundRect(ctx, cx - w / 2, cy, w, h, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fill();
    drawRoundRect(ctx, cx - w / 2 + 1, cy + 1, Math.max(0, (w - 2) * progress), h - 2, 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      const px = this.offsetX + p.x * this.tileSize;
      const py = this.offsetY + p.y * this.tileSize;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'text' && p.text) {
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.strokeText(p.text, px, py);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, py);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
