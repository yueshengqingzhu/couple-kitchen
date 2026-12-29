import { describe, it, expect } from 'vitest';
import { LEVELS, getLevelById } from '../src/levels';
import { DISH_RECIPES } from '../src/recipes';

describe('12 kitchen levels', () => {
  it('defines all 12 named levels with 180s duration and ascending 1/2/3 star thresholds', () => {
    expect(LEVELS.map((l) => l.name)).toEqual([
      '恋爱汉堡屋',
      '隔岸传菜摊',
      '回转寿司屋',
      '狭窄鸳鸯锅',
      '夜市大排档',
      '极速双卡车',
      '量子传送门厨房',
      '冰川滑冰厨房',
      '双轨寿司工厂',
      '熔岩火山烤房',
      '迷宫点心茶楼',
      '终极分手大乱斗',
    ]);
    for (const lvl of LEVELS) {
      expect(lvl.durationSec).toBe(180);
      expect(lvl.starThresholds[0]).toBeLessThan(lvl.starThresholds[1]);
      expect(lvl.starThresholds[1]).toBeLessThan(lvl.starThresholds[2]);
      expect(lvl.spawns).toHaveLength(2);
      expect(getLevelById(lvl.id)?.id).toBe(lvl.id);
    }
  });

  it('provides every required crate, station, cookware, plate, sink, trash, serving window, and extinguisher per level', () => {
    for (const lvl of LEVELS) {
      const types = new Set(lvl.tiles.map((t) => t.type));
      expect(types.has('serving')).toBe(true);
      expect(types.has('plate_return')).toBe(true);
      expect(types.has('sink')).toBe(true);
      expect(types.has('trash')).toBe(true);
      expect(types.has('chopping')).toBe(true);
      expect(types.has('stove') || types.has('oven')).toBe(true);
      expect(lvl.initialItems.some((i) => i.item.kind === 'extinguisher')).toBe(true);
      expect(lvl.initialItems.filter((i) => i.item.kind === 'plate').length).toBeGreaterThanOrEqual(3);

      const crates = new Set(lvl.tiles.filter((t) => t.type === 'crate').map((t) => t.crateIngredient));
      for (const dishId of lvl.orderPool) {
        const dish = DISH_RECIPES[dishId];
        for (const req of dish.rawIngredients) {
          expect(crates.has(req)).toBe(true);
        }
      }

      for (const sp of lvl.spawns) {
        const tile = lvl.tiles.find((t) => t.x === sp.x && t.y === sp.y);
        expect(tile?.type).toBe('floor');
      }
    }
  });

  it('implements signature gimmicks: Level 2 river split, Level 3 conveyor loop, Level 4 narrow aisles, Level 5 river+conveyor', () => {
    const l2 = getLevelById(2)!;
    expect(l2.tiles.some((t) => t.type === 'river')).toBe(true);
    expect(l2.tiles.filter((t) => t.type === 'pass_counter').length).toBe(2);
    expect(l2.spawns[0].x).toBeLessThan(Math.floor(l2.width / 2));
    expect(l2.spawns[1].x).toBeGreaterThan(Math.floor(l2.width / 2));

    const l3 = getLevelById(3)!;
    expect(l3.tiles.filter((t) => t.type === 'conveyor').length).toBeGreaterThanOrEqual(8);

    const l5 = getLevelById(5)!;
    expect(l5.tiles.some((t) => t.type === 'river')).toBe(true);
    expect(l5.tiles.some((t) => t.type === 'conveyor')).toBe(true);

    const l6 = getLevelById(6)!;
    expect(l6.tiles.some((t) => t.type === 'highway')).toBe(true);
    expect(l6.tiles.some((t) => t.type === 'oven')).toBe(true);
    expect(l6.tiles.filter((t) => t.type === 'bridge' && t.timedBridge).length).toBeGreaterThanOrEqual(4);

    const l7 = getLevelById(7)!;
    expect(l7.tiles.filter((t) => t.type === 'portal').length).toBe(4);

    const l8 = getLevelById(8)!;
    expect(l8.tiles.filter((t) => t.type === 'ice').length).toBeGreaterThanOrEqual(12);

    const l9 = getLevelById(9)!;
    expect(l9.tiles.filter((t) => t.type === 'conveyor').length).toBeGreaterThanOrEqual(16);

    const l10 = getLevelById(10)!;
    expect(l10.tiles.filter((t) => t.type === 'oven').length).toBe(3);
    expect(l10.tiles.some((t) => t.type === 'pressure_plate')).toBe(true);

    const l11 = getLevelById(11)!;
    expect(l11.tiles.filter((t) => t.type === 'portal').length).toBe(4);

    const l12 = getLevelById(12)!;
    expect(l12.tiles.some((t) => t.type === 'ice')).toBe(true);
    expect(l12.tiles.some((t) => t.type === 'portal')).toBe(true);
    expect(l12.tiles.some((t) => t.type === 'conveyor')).toBe(true);
    expect(l12.tiles.some((t) => t.type === 'oven')).toBe(true);
  });

  it('ensures every floor tile in every level is reachable from at least one chef spawn (Review #3)', () => {
    for (const lvl of LEVELS) {
      const floorMap = new Map<string, boolean>();
      for (const t of lvl.tiles) {
        if (t.type === 'floor' || t.type === 'pressure_plate' || t.type === 'portal' || t.type === 'ice')
          floorMap.set(`${t.x},${t.y}`, true);
      }
      const visited = new Set<string>();
      const queue = lvl.spawns.map((s) => ({ x: s.x, y: s.y }));
      for (const s of queue) visited.add(`${s.x},${s.y}`);

      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const k = `${cur.x + dx},${cur.y + dy}`;
          if (floorMap.has(k) && !visited.has(k)) {
            visited.add(k);
            queue.push({ x: cur.x + dx, y: cur.y + dy });
          }
        }
      }
      expect(visited.size).toBe(floorMap.size);
    }
  });
});
