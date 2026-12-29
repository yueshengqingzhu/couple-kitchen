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
      } else if (ch === 'I') {
        tiles.push({ x, y, type: 'ice' });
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
    worldCode: '1-1',
    name: '恋爱汉堡屋',
    subtitle: '宽敞入门厨房 · 熟悉切菜、煎肉与装盘配合',
    gimmickTag: '🍔 基础流水线',
    clearRuleText: '按从左到右顺序出餐最高享x4小费连击，达1星即过关！',
    theme: 'burger',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [160, 320, 500],
    platinumThreshold: 660,
    soloStarThresholds: [120, 240, 380, 520],
    requiredTotalStars: 0,
    prepUntilFirstServe: false,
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
    worldCode: '1-2',
    name: '隔岸传菜摊',
    subtitle: '河道隔断 + 踩踏板机关桥 · 抛菜或踩桥配合',
    gimmickTag: '🌉 踏板机关桥',
    clearRuleText: '首单备菜不扣时 · 踩踏板放桥或隔河抛菜，达1星过关！',
    theme: 'river',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [180, 340, 520],
    platinumThreshold: 680,
    soloStarThresholds: [135, 255, 390, 530],
    requiredTotalStars: 1,
    prepUntilFirstServe: true,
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
    worldCode: '1-3',
    name: '回转寿司屋',
    subtitle: '中央循环传送带 · 踩准节奏流转传盘',
    gimmickTag: '🍣 环形传送带',
    clearRuleText: '首单备菜不扣时 · 借中央回转带流转米饭与盘子，达1星过关！',
    theme: 'sushi',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [180, 360, 560],
    platinumThreshold: 720,
    soloStarThresholds: [135, 270, 420, 560],
    requiredTotalStars: 2,
    prepUntilFirstServe: true,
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
    worldCode: '1-4',
    name: '狭窄鸳鸯锅',
    subtitle: '窄过道易堵车 · 火锅沸腾抢锅大作战',
    gimmickTag: '🍲 窄道抢锅',
    clearRuleText: '首单备菜不扣时 · 窄道分工切配与看火，三锅齐沸冲高星！',
    theme: 'hotpot',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [180, 360, 560],
    platinumThreshold: 740,
    soloStarThresholds: [135, 270, 420, 560],
    requiredTotalStars: 4,
    prepUntilFirstServe: true,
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
    worldCode: '2-1',
    name: '夜市大排档',
    subtitle: '定时机关桥 + 传送带 + 三大菜系大单',
    gimmickTag: '🏮 定时桥+流水带',
    clearRuleText: '首单备菜不扣时 · 盯紧定时桥闪灯提示，活用传菜带跨区！',
    theme: 'nightmarket',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [200, 400, 620],
    platinumThreshold: 800,
    soloStarThresholds: [150, 300, 465, 620],
    requiredTotalStars: 6,
    prepUntilFirstServe: true,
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
    worldCode: '2-2',
    name: '极速双卡车',
    subtitle: '胡闹名场面！高速双卡车周期分合 · 烤炉披萨 + 竹笼小笼包',
    gimmickTag: '🚛 高速双卡车',
    clearRuleText: '首单备菜不扣时 · 听鸣笛预警防掉高速，卡车分开时隔空抛菜！',
    theme: 'highway',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [220, 420, 640],
    platinumThreshold: 820,
    soloStarThresholds: [165, 315, 480, 640],
    requiredTotalStars: 8,
    prepUntilFirstServe: true,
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
    worldCode: '2-3',
    name: '量子传送门厨房',
    subtitle: '蓝橙双向空间传送门 · 人与抛出的食材都能瞬间穿越！',
    gimmickTag: '🌀 蓝橙传送门',
    clearRuleText: '首单备菜不扣时 · 人和抛出的食材都能穿越蓝橙同色传送门！',
    theme: 'portal',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [220, 440, 680],
    platinumThreshold: 860,
    soloStarThresholds: [165, 330, 510, 680],
    requiredTotalStars: 10,
    prepUntilFirstServe: true,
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
  {
    id: 8,
    worldCode: '2-4',
    name: '冰川滑冰厨房',
    subtitle: '超滑冰面漂移过河！端着滚烫火锅千万别刹不住车',
    gimmickTag: '❄️ 极地滑冰漂移',
    clearRuleText: '首单备菜不扣时 · 冰面自带低摩擦惯性，提前松摇杆刹车！',
    theme: 'ice',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [220, 420, 640],
    platinumThreshold: 820,
    soloStarThresholds: [165, 315, 480, 640],
    requiredTotalStars: 12,
    prepUntilFirstServe: true,
    orderPool: ['tomato_beef_hotpot', 'mushroom_shrimp_hotpot', 'deluxe_hotpot'],
    spawns: [
      { x: 2, y: 3 },
      { x: 11, y: 3 },
    ],
    tiles: parseGrid([
      '##C#C#~#S#S#S#',
      't.....~......O',
      'f..IIIIIIII..R',
      '#.....~......#',
      'm.....=......W',
      'h..IIIIIIII..T',
      '#.....~......#',
      '######~#######',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l8_pot1', 'pot') },
      { x: 10, y: 0, item: makeCookware('l8_pot2', 'pot') },
      { x: 12, y: 0, item: makeCookware('l8_pot3', 'pot') },
      { x: 8, y: 7, item: makePlate('l8_plate1') },
      { x: 9, y: 7, item: makePlate('l8_plate2') },
      { x: 10, y: 7, item: makePlate('l8_plate3') },
      { x: 11, y: 7, item: makePlate('l8_plate4') },
      { x: 7, y: 7, item: makeExtinguisher('l8_ext') },
    ],
  },
  {
    id: 9,
    worldCode: '3-1',
    name: '双轨寿司工厂',
    subtitle: '上下双向流水传送带 + 空间传送捷径 · 极速装配寿司',
    gimmickTag: '🏭 双轨逆向传送',
    clearRuleText: '首单备菜不扣时 · 上轨送生料、下轨回空盘，连击冲刺白金星！',
    theme: 'sushi',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [220, 440, 660],
    platinumThreshold: 840,
    soloStarThresholds: [165, 330, 495, 660],
    requiredTotalStars: 15,
    prepUntilFirstServe: true,
    orderPool: ['salmon_sushi', 'cucumber_roll', 'combo_sushi'],
    spawns: [
      { x: 2, y: 3 },
      { x: 11, y: 3 },
    ],
    tiles: parseGrid([
      '##C#C###S#S###',
      'r..1.........O',
      's..>>>>>>>>..R',
      '#............#',
      'c..<<<<<<<<..W',
      'n.........1..T',
      '#............#',
      '##############',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l9_pot1', 'pot') },
      { x: 10, y: 0, item: makeCookware('l9_pot2', 'pot') },
      { x: 5, y: 4, item: makePlate('l9_plate1') },
      { x: 7, y: 4, item: makePlate('l9_plate2') },
      { x: 9, y: 4, item: makePlate('l9_plate3') },
      { x: 10, y: 4, item: makePlate('l9_plate4') },
      { x: 6, y: 7, item: makeExtinguisher('l9_ext') },
    ],
  },
  {
    id: 10,
    worldCode: '3-2',
    name: '熔岩火山烤房',
    subtitle: '滚烫岩浆河 + 定时石桥与踏板机关桥 · 三炉齐烤披萨！',
    gimmickTag: '🌋 岩浆双机关桥',
    clearRuleText: '首单备菜不扣时 · 三座烤炉同步开烤，谨防定时石桥回缩落岩浆！',
    theme: 'volcano',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [240, 460, 680],
    platinumThreshold: 880,
    soloStarThresholds: [180, 345, 510, 680],
    requiredTotalStars: 18,
    prepUntilFirstServe: true,
    orderPool: ['margherita_pizza', 'beef_pizza'],
    spawns: [
      { x: 3, y: 3 },
      { x: 10, y: 3 },
    ],
    tiles: parseGrid([
      '##C#C#~#V#V#V#',
      'd.....~......O',
      't.....M......R',
      'z.....~......#',
      'f.....=......W',
      '#....PBP.....T',
      '#.....~......#',
      '######~#######',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l10_oven1', 'oven_tray') },
      { x: 10, y: 0, item: makeCookware('l10_oven2', 'oven_tray') },
      { x: 12, y: 0, item: makeCookware('l10_oven3', 'oven_tray') },
      { x: 8, y: 7, item: makePlate('l10_plate1') },
      { x: 9, y: 7, item: makePlate('l10_plate2') },
      { x: 10, y: 7, item: makePlate('l10_plate3') },
      { x: 11, y: 7, item: makePlate('l10_plate4') },
      { x: 7, y: 7, item: makeExtinguisher('l10_ext') },
    ],
  },
  {
    id: 11,
    worldCode: '3-3',
    name: '迷宫点心茶楼',
    subtitle: '广式早茶四合迷宫 · 窄门错身 + 蓝橙传送门传蒸笼',
    gimmickTag: '🥟 四合迷宫传送',
    clearRuleText: '首单备菜不扣时 · 善用中轴传菜台与蓝橙传送门穿梭四合院！',
    theme: 'tea_house',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [240, 460, 700],
    platinumThreshold: 900,
    soloStarThresholds: [180, 345, 525, 700],
    requiredTotalStars: 21,
    prepUntilFirstServe: true,
    orderPool: ['xiaolongbao', 'shrimp_dumpling', 'tomato_egg_soup'],
    spawns: [
      { x: 3, y: 2 },
      { x: 10, y: 2 },
    ],
    tiles: parseGrid([
      '##C#C###S#S#S#',
      'd....1#......O',
      'p.....=.3....R',
      '##.###=#.###.#',
      'h.....=......W',
      't....3#.1....T',
      'e.....#......#',
      '##############',
    ]),
    initialItems: [
      { x: 8, y: 0, item: makeCookware('l11_steam1', 'steamer') },
      { x: 10, y: 0, item: makeCookware('l11_steam2', 'steamer') },
      { x: 12, y: 0, item: makeCookware('l11_pot1', 'pot') },
      { x: 8, y: 7, item: makePlate('l11_plate1') },
      { x: 9, y: 7, item: makePlate('l11_plate2') },
      { x: 10, y: 7, item: makePlate('l11_plate3') },
      { x: 11, y: 7, item: makePlate('l11_plate4') },
      { x: 7, y: 7, item: makeExtinguisher('l11_ext') },
    ],
  },
  {
    id: 12,
    worldCode: '3-4',
    name: '终极分手大乱斗',
    subtitle: '全机关终极考验！冰面+传送门+定时桥+传送带+四大菜系',
    gimmickTag: '👑 全机关大乱斗',
    clearRuleText: '终极毕业大考 · 四大菜系混出，最后60秒客流高峰冲刺传说4星！',
    theme: 'finale',
    width: 14,
    height: 8,
    durationSec: 180,
    starThresholds: [260, 500, 760],
    platinumThreshold: 980,
    soloStarThresholds: [195, 375, 570, 760],
    requiredTotalStars: 24,
    prepUntilFirstServe: true,
    orderPool: ['classic_burger', 'margherita_pizza', 'xiaolongbao', 'tomato_egg_soup'],
    spawns: [
      { x: 2, y: 2 },
      { x: 11, y: 2 },
    ],
    tiles: parseGrid([
      '##C#C#~V#S#SS#',
      'b..1..~......O',
      'p.....M......R',
      'd..II.~>>>>..#',
      't..II.=......W',
      'z.....~...1..T',
      'e.....~......#',
      '######~#######',
    ]),
    initialItems: [
      { x: 7, y: 0, item: makeCookware('l12_oven1', 'oven_tray') },
      { x: 9, y: 0, item: makeCookware('l12_pan1', 'pan') },
      { x: 11, y: 0, item: makeCookware('l12_steam1', 'steamer') },
      { x: 12, y: 0, item: makeCookware('l12_pot1', 'pot') },
      { x: 8, y: 7, item: makePlate('l12_plate1') },
      { x: 9, y: 7, item: makePlate('l12_plate2') },
      { x: 10, y: 7, item: makePlate('l12_plate3') },
      { x: 11, y: 7, item: makePlate('l12_plate4') },
      { x: 7, y: 7, item: makeExtinguisher('l12_ext') },
    ],
  },
];

export function getLevelById(levelId: number): LevelDefinition | undefined {
  return LEVELS.find((l) => l.id === levelId);
}
