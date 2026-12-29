import type { CookwareType, Direction, IngredientType, Item, LevelDefinition, TileDef } from './types.js';

const CRATE_CHAR_MAP: Record<string, IngredientType> = {
  b: 'bun',
  p: 'patty',
  l: 'lettuce',
  t: 'tomato',
  e: 'egg',
  r: 'rice',
  s: 'salmon',
  c: 'cucumber',
  n: 'nori',
  f: 'beef',
  m: 'mushroom',
  h: 'shrimp',
  d: 'dough',
  z: 'cheese',
};

const CONVEYOR_CHAR_MAP: Record<string, Direction> = {
  '>': 'right',
  '<': 'left',
  '^': 'up',
  v: 'down',
};

function parseGrid(rows: string[]): TileDef[] {
  const tiles: TileDef[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') {
        tiles.push({ x, y, type: 'floor' });
      } else if (ch === '#') {
        tiles.push({ x, y, type: 'counter' });
      } else if (ch === '=') {
        tiles.push({ x, y, type: 'pass_counter' });
      } else if (ch === '~') {
        tiles.push({ x, y, type: 'river' });
      } else if (ch === 'H') {
        tiles.push({ x, y, type: 'highway' });
      } else if (ch === '1') {
        tiles.push({ x, y, type: 'portal', portalPairId: 1, portalColor: 'blue' });
      } else if (ch === '3') {
        tiles.push({ x, y, type: 'portal', portalPairId: 2, portalColor: 'orange' });
      } else if (ch === 'P') {
        tiles.push({ x, y, type: 'pressure_plate', bridgeGroup: 1 });
      } else if (ch === 'B') {
        tiles.push({ x, y, type: 'bridge', bridgeGroup: 1 });
      } else if (ch === 'M') {
        tiles.push({ x, y, type: 'bridge', timedBridge: true });
      } else if (ch === 'C') {
        tiles.push({ x, y, type: 'chopping' });
      } else if (ch === 'S') {
        tiles.push({ x, y, type: 'stove' });
      } else if (ch === 'V') {
        tiles.push({ x, y, type: 'oven' });
      } else if (ch === 'W') {
        tiles.push({ x, y, type: 'sink' });
      } else if (ch === 'O') {
        tiles.push({ x, y, type: 'serving' });
      } else if (ch === 'R') {
        tiles.push({ x, y, type: 'plate_return' });
      } else if (ch === 'T') {
        tiles.push({ x, y, type: 'trash' });
      } else if (ch in CRATE_CHAR_MAP) {
        tiles.push({ x, y, type: 'crate', crateIngredient: CRATE_CHAR_MAP[ch] });
      } else if (ch in CONVEYOR_CHAR_MAP) {
        tiles.push({ x, y, type: 'conveyor', conveyorDir: CONVEYOR_CHAR_MAP[ch] });
      } else {
        tiles.push({ x, y, type: 'wall' });
      }
    }
  }
  return tiles;
}

function makeCookware(id: string, cookwareType: CookwareType): Item {
  return {
    kind: 'cookware',
    id,
    cookwareType,
    contents: [],
    progress: 0,
    burnTimer: 0,
    state: 'empty',
  };
}

function makePlate(id: string): Item {
  return {
    kind: 'plate',
    id,
    dirty: false,
    contents: [],
  };
}

function makeExtinguisher(id: string): Item {
  return {
    kind: 'extinguisher',
    id,
  };
}

export const LEVELS: readonly LevelDefinition[] = [
  {
    id: 1,
    name: '恋爱汉堡屋',
    subtitle: '宽敞入门厨房 · 熟悉切菜、煎肉与装盘配合',
    theme: 'burger',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [160, 320, 500],
    orderPool: ['classic_burger', 'garden_burger'],
    spawns: [
      { x: 4, y: 2 },
      { x: 9, y: 5 },
    ],
    tiles: parseGrid([
      '###C#C##S#S###',
      'b............O',
      'p............R',
      '#....####....#',
      'l............W',
      't............T',
      '#............#',
      '##############',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l1_pan1', 'pan') },
      { x: 10, y: 0, item: makeCookware('l1_pan2', 'pan') },
      { x: 5, y: 3, item: makePlate('l1_plate1') },
      { x: 6, y: 3, item: makePlate('l1_plate2') },
      { x: 7, y: 3, item: makePlate('l1_plate3') },
      { x: 8, y: 3, item: makePlate('l1_plate4') },
      { x: 6, y: 7, item: makeExtinguisher('l1_ext') },
    ],
  },
  {
    id: 2,
    name: '隔岸传菜摊',
    subtitle: '河道隔断 + 踩踏板机关桥 · 抛菜或踩桥配合',
    theme: 'river',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [180, 340, 520],
    orderPool: ['tomato_egg_rice', 'tomato_egg_soup'],
    spawns: [
      { x: 3, y: 3 },
      { x: 10, y: 3 },
    ],
    tiles: parseGrid([
      '##C#C#~#S#S#S#',
      't.....~......O',
      'e.....=......R',
      '#.....~......#',
      'r.....=......W',
      '#....PBP.....T',
      '#.....~......#',
      '######~#######',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l2_pan1', 'pan') },
      { x: 10, y: 0, item: makeCookware('l2_pot1', 'pot') },
      { x: 12, y: 0, item: makeCookware('l2_pot2', 'pot') },
      { x: 8, y: 7, item: makePlate('l2_plate1') },
      { x: 9, y: 7, item: makePlate('l2_plate2') },
      { x: 10, y: 7, item: makePlate('l2_plate3') },
      { x: 11, y: 7, item: makePlate('l2_plate4') },
      { x: 7, y: 7, item: makeExtinguisher('l2_ext') },
    ],
  },
  {
    id: 3,
    name: '回转寿司屋',
    subtitle: '中央循环传送带 · 踩准节奏流转传盘',
    theme: 'sushi',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [180, 360, 560],
    orderPool: ['salmon_sushi', 'cucumber_roll', 'combo_sushi'],
    spawns: [
      { x: 3, y: 2 },
      { x: 10, y: 5 },
    ],
    tiles: parseGrid([
      '###C#C##S#S###',
      'r............O',
      's............R',
      '#...>>>>>v...#',
      'c...^<<<<<...W',
      'n............T',
      '#............#',
      '##############',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l3_pot1', 'pot') },
      { x: 10, y: 0, item: makeCookware('l3_pot2', 'pot') },
      { x: 5, y: 3, item: makePlate('l3_plate1') },
      { x: 7, y: 3, item: makePlate('l3_plate2') },
      { x: 8, y: 4, item: makePlate('l3_plate3') },
      { x: 6, y: 4, item: makePlate('l3_plate4') },
      { x: 6, y: 7, item: makeExtinguisher('l3_ext') },
    ],
  },
  {
    id: 4,
    name: '狭窄鸳鸯锅',
    subtitle: '窄过道易堵车 · 火锅沸腾抢锅大作战',
    theme: 'hotpot',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [180, 360, 560],
    orderPool: ['tomato_beef_hotpot', 'mushroom_shrimp_hotpot', 'deluxe_hotpot'],
    spawns: [
      { x: 2, y: 3 },
      { x: 11, y: 5 },
    ],
    tiles: parseGrid([
      '##C#C###S#S#S#',
      't..#.........O',
      'f..#..####...R',
      '#.....####...#',
      'm..#..####...W',
      'h..#.........T',
      '#..#.........#',
      '##############',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l4_pot1', 'pot') },
      { x: 10, y: 0, item: makeCookware('l4_pot2', 'pot') },
      { x: 12, y: 0, item: makeCookware('l4_pot3', 'pot') },
      { x: 6, y: 2, item: makePlate('l4_plate1') },
      { x: 7, y: 2, item: makePlate('l4_plate2') },
      { x: 8, y: 2, item: makePlate('l4_plate3') },
      { x: 9, y: 2, item: makePlate('l4_plate4') },
      { x: 6, y: 4, item: makeExtinguisher('l4_ext') },
    ],
  },
  {
    id: 5,
    name: '夜市大排档',
    subtitle: '终极综合 · 定时机关桥 + 传送带 + 三大菜系大单',
    theme: 'nightmarket',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [200, 400, 620],
    orderPool: ['classic_burger', 'tomato_egg_soup', 'salmon_sushi'],
    spawns: [
      { x: 3, y: 2 },
      { x: 11, y: 4 },
    ],
    tiles: parseGrid([
      '#b#p#C~C#S#SS#',
      't.....=......O',
      'e.....M......R',
      'r.....~>>>>..#',
      's............W',
      'n............T',
      '#....####....#',
      '##############',
    ]),
    initialItems: [
      { x: 9, y: 0, item: makeCookware('l5_pan1', 'pan') },
      { x: 11, y: 0, item: makeCookware('l5_pot1', 'pot') },
      { x: 12, y: 0, item: makeCookware('l5_pot2', 'pot') },
      { x: 5, y: 6, item: makePlate('l5_plate1') },
      { x: 6, y: 6, item: makePlate('l5_plate2') },
      { x: 7, y: 6, item: makePlate('l5_plate3') },
      { x: 8, y: 6, item: makePlate('l5_plate4') },
      { x: 12, y: 7, item: makeExtinguisher('l5_ext') },
    ],
  },
  {
    id: 6,
    name: '极速双卡车',
    subtitle: '胡闹名场面！高速双卡车周期分合 · 烤炉披萨 + 竹笼小笼包',
    theme: 'highway',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [220, 420, 640],
    orderPool: ['margherita_pizza', 'beef_pizza', 'xiaolongbao'],
    spawns: [
      { x: 3, y: 3 },
      { x: 10, y: 3 },
    ],
    tiles: parseGrid([
      '##C#C#HHV#V#S#',
      'd.....HH.....O',
      't.....HH.....R',
      'z.....MM.....#',
      'f.....MM.....W',
      'p.....HH.....T',
      '#.....HH.....#',
      '######HH######',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l6_oven1', 'oven_tray') },
      { x: 10, y: 0, item: makeCookware('l6_oven2', 'oven_tray') },
      { x: 12, y: 0, item: makeCookware('l6_steam1', 'steamer') },
      { x: 2, y: 7, item: makePlate('l6_plate1') },
      { x: 3, y: 7, item: makePlate('l6_plate2') },
      { x: 9, y: 7, item: makePlate('l6_plate3') },
      { x: 10, y: 7, item: makePlate('l6_plate4') },
      { x: 8, y: 7, item: makeExtinguisher('l6_ext') },
    ],
  },
  {
    id: 7,
    name: '量子传送门厨房',
    subtitle: '蓝橙双向空间传送门 · 人与抛出的食材都能瞬间穿越！',
    theme: 'portal',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [220, 440, 680],
    orderPool: ['xiaolongbao', 'shrimp_dumpling', 'margherita_pizza'],
    spawns: [
      { x: 3, y: 3 },
      { x: 10, y: 3 },
    ],
    tiles: parseGrid([
      '##C#C###V#S#S#',
      'd.....#......O',
      't....1#.3....R',
      'z.....#......#',
      'p.....#......W',
      'h....3#.1....T',
      '#.....#......#',
      '##############',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l7_oven1', 'oven_tray') },
      { x: 10, y: 0, item: makeCookware('l7_steam1', 'steamer') },
      { x: 12, y: 0, item: makeCookware('l7_steam2', 'steamer') },
      { x: 8, y: 7, item: makePlate('l7_plate1') },
      { x: 9, y: 7, item: makePlate('l7_plate2') },
      { x: 10, y: 7, item: makePlate('l7_plate3') },
      { x: 11, y: 7, item: makePlate('l7_plate4') },
      { x: 7, y: 7, item: makeExtinguisher('l7_ext') },
    ],
  },
];

export function getLevelById(levelId: number): LevelDefinition | undefined {
  return LEVELS.find((l) => l.id === levelId);
}
