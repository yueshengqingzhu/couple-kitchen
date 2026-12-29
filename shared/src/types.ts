export type IngredientType =
  | 'patty'
  | 'bun'
  | 'lettuce'
  | 'tomato'
  | 'egg'
  | 'rice'
  | 'salmon'
  | 'cucumber'
  | 'nori'
  | 'beef'
  | 'mushroom'
  | 'shrimp'
  | 'dough'
  | 'cheese';

export type IngredientState = 'raw' | 'chopped' | 'cooked' | 'burnt';

export type CookwareType = 'pan' | 'pot' | 'oven_tray' | 'steamer';

export type CookwareState = 'empty' | 'cooking' | 'cooked' | 'burnt';

export type CookableToken =
  | 'patty_chopped'
  | 'tomato_chopped'
  | 'egg'
  | 'rice'
  | 'beef'
  | 'mushroom_chopped'
  | 'shrimp'
  | 'dough'
  | 'cheese_chopped';

export type CookedDishId =
  | 'patty_cooked'
  | 'stir_fry_tomato_egg'
  | 'tomato_egg_soup'
  | 'rice_cooked'
  | 'tomato_beef_hotpot'
  | 'mushroom_shrimp_hotpot'
  | 'deluxe_hotpot'
  | 'margherita_pizza'
  | 'beef_pizza'
  | 'xiaolongbao'
  | 'shrimp_dumpling';

export type DishComponent =
  | 'bun'
  | 'nori'
  | 'lettuce_chopped'
  | 'tomato_chopped'
  | 'salmon_chopped'
  | 'cucumber_chopped'
  | CookedDishId;

export type DishId =
  | 'classic_burger'
  | 'garden_burger'
  | 'tomato_egg_rice'
  | 'tomato_egg_soup'
  | 'salmon_sushi'
  | 'cucumber_roll'
  | 'combo_sushi'
  | 'tomato_beef_hotpot'
  | 'mushroom_shrimp_hotpot'
  | 'deluxe_hotpot'
  | 'margherita_pizza'
  | 'beef_pizza'
  | 'xiaolongbao'
  | 'shrimp_dumpling';

export interface IngredientItem {
  kind: 'ingredient';
  id: string;
  ingredient: IngredientType;
  state: IngredientState;
  chopProgress?: number;
}

export interface PlateItem {
  kind: 'plate';
  id: string;
  dirty: boolean;
  washProgress?: number;
  contents: DishComponent[];
}

export interface CookwareItem {
  kind: 'cookware';
  id: string;
  cookwareType: CookwareType;
  contents: CookableToken[];
  progress: number; // 0..1
  burnTimer: number; // seconds past cooked before burning (max 6s)
  state: CookwareState;
}

export interface ExtinguisherItem {
  kind: 'extinguisher';
  id: string;
}

export type Item = IngredientItem | PlateItem | CookwareItem | ExtinguisherItem;

export type TileType =
  | 'floor'
  | 'wall'
  | 'counter'
  | 'pass_counter'
  | 'crate'
  | 'chopping'
  | 'stove'
  | 'oven'
  | 'sink'
  | 'serving'
  | 'plate_return'
  | 'trash'
  | 'conveyor'
  | 'river'
  | 'highway'
  | 'pressure_plate'
  | 'bridge'
  | 'portal'
  | 'ice';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface TileDef {
  x: number;
  y: number;
  type: TileType;
  crateIngredient?: IngredientType;
  conveyorDir?: Direction;
  bridgeGroup?: number;
  timedBridge?: boolean;
  portalPairId?: number;
  portalColor?: 'blue' | 'orange';
}

export interface TileState extends TileDef {
  item: Item | null;
  onFire: boolean;
  fireSpreadTimer: number;
  extinguishProgress: number; // 0..1
  bridgeOpen?: boolean;
  bridgeWarning?: boolean;
  platePressed?: boolean;
}

export type LevelTheme =
  | 'burger'
  | 'river'
  | 'sushi'
  | 'hotpot'
  | 'nightmarket'
  | 'highway'
  | 'portal'
  | 'ice'
  | 'volcano'
  | 'tea_house'
  | 'finale';

export interface LevelDefinition {
  id: number;
  worldCode: string;
  name: string;
  subtitle: string;
  gimmickTag: string;
  clearRuleText: string;
  theme: LevelTheme;
  width: number;
  height: number;
  durationSec: number;
  starThresholds: [number, number, number];
  platinumThreshold: number;
  soloStarThresholds: [number, number, number, number];
  requiredTotalStars: number;
  prepUntilFirstServe?: boolean;
  orderPool: DishId[];
  spawns: [{ x: number; y: number }, { x: number; y: number }];
  tiles: TileDef[];
  initialItems: Array<{ x: number; y: number; item: Item }>;
}

export type ApronColor = '#ff7b7b' | '#6ec6ff' | '#ffd166' | '#95d5b2' | '#c792ea' | '#ff9f68';
export type HatStyle = 'chef_hat' | 'cat_ears' | 'bear_ears' | 'shiba' | 'penguin' | 'bow';

export interface ChefAppearance {
  color: ApronColor;
  hat: HatStyle;
}

export type EmoteId = 1 | 2 | 3 | 4 | 5;

export interface EmoteBubble {
  emoteId: EmoteId;
  ttl: number;
}

export interface ChefState {
  seat: 0 | 1;
  nickname: string;
  appearance: ChefAppearance;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  holding: Item | null;
  dashTimer: number;
  dashCooldown: number;
  busyAction: 'chop' | 'wash' | 'extinguish' | null;
  busyTile: { x: number; y: number } | null;
  targetTile: { x: number; y: number } | null;
  targetFloorItemId: string | null;
  interactHint: string;
  emote: EmoteBubble | null;
  warpSeq?: number;
}

export interface ThrownItem {
  id: string;
  item: IngredientItem;
  throwerSeat: 0 | 1;
  startX: number;
  startY: number;
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirY: number;
  distanceTraveled: number;
  maxDistance: number;
  warped?: boolean;
}

export interface FloorItem {
  id: string;
  x: number;
  y: number;
  item: Item;
}

export interface Order {
  id: string;
  dishId: DishId;
  timeRemaining: number;
  maxTime: number;
  createdAtSec: number;
}

export interface PlayerStats {
  chops: number;
  dishesServed: number;
  throwsCaught: number;
  firesCaused: number;
  firesExtinguished: number;
  bumps: number;
  washes: number;
  emotesSent: number;
}

export interface TitleBadge {
  title: string;
  description: string;
  icon: string;
}

export interface PlayerSummary {
  seat: 0 | 1;
  nickname: string;
  appearance: ChefAppearance;
  stats: PlayerStats;
  badge: TitleBadge;
}

export interface MatchSummary {
  levelId: number;
  worldCode: string;
  levelName: string;
  passed: boolean;
  score: number;
  ordersBaseScore: number;
  tipsBonusScore: number;
  failedPenaltyScore: number;
  thresholds: [number, number, number, number];
  stars: 0 | 1 | 2 | 3 | 4;
  ordersCompleted: number;
  ordersMissed: number;
  maxCombo: number;
  players: [PlayerSummary, PlayerSummary];
  duoEasterEggTitle?: string;
}

export type GameEventType =
  | 'chop_done'
  | 'wash_done'
  | 'cook_done'
  | 'burn_fire'
  | 'extinguish_done'
  | 'deliver_success'
  | 'deliver_fail'
  | 'order_expired'
  | 'dash'
  | 'bump'
  | 'throw'
  | 'catch'
  | 'splash'
  | 'invalid_combo'
  | 'emote'
  | 'pickup'
  | 'bridge_open'
  | 'bridge_drop'
  | 'portal_warp'
  | 'truck_horn'
  | 'heart_boost'
  | 'rush_hour';

export interface GameEvent {
  type: GameEventType;
  x: number;
  y: number;
  seat?: 0 | 1;
  value?: number;
  text?: string;
}

export type DifficultyMode = 'sweet' | 'normal' | 'chaos';

export interface GameSnapshot {
  tick: number;
  levelId: number;
  timeRemaining: number;
  prepTimeRemaining?: number;
  rushHourActive?: boolean;
  score: number;
  combo: number;
  heartBoostTimer?: number;
  soloMode: boolean;
  activeSoloChef: 0 | 1;
  lastInputSeq?: [number, number];
  chefs: [ChefState, ChefState];
  tiles: TileState[];
  thrownItems: ThrownItem[];
  floorItems: FloorItem[];
  orders: Order[];
}

export interface PlayerInput {
  seq?: number;
  moveX: number;
  moveY: number;
  interactPressed: boolean;
  dashThrowPressed: boolean;
  switchChefPressed?: boolean;
  emoteId?: EmoteId | null;
}

export interface LobbyPlayer {
  seat: 0 | 1;
  nickname: string;
  appearance: ChefAppearance;
  ready: boolean;
  connected: boolean;
}

export type RoomPhase = 'lobby' | 'playing' | 'paused' | 'resuming' | 'finished';

export interface RoomState {
  code: string;
  phase: RoomPhase;
  levelId: number;
  difficulty?: DifficultyMode;
  hostSeat: 0 | 1;
  soloMode: boolean;
  players: LobbyPlayer[];
  pauseRemainingSec: number;
  resumeCountdownSec: number;
  disconnectedName?: string;
}

export type ClientMessage =
  | { type: 'create_room'; nickname: string; appearance: ChefAppearance }
  | { type: 'join_room'; code: string; nickname: string; appearance: ChefAppearance; reconnectToken?: string }
  | { type: 'update_profile'; nickname: string; appearance: ChefAppearance }
  | { type: 'select_level'; levelId: number }
  | { type: 'select_difficulty'; difficulty: DifficultyMode }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'start_match'; soloPractice?: boolean }
  | { type: 'input'; input: PlayerInput }
  | { type: 'end_match_early' }
  | { type: 'return_to_lobby' }
  | { type: 'leave_room' };

export type ServerMessage =
  | { type: 'joined'; room: RoomState; seat: 0 | 1; playerToken: string }
  | { type: 'room_state'; room: RoomState }
  | { type: 'snapshot'; snapshot: GameSnapshot; events: GameEvent[] }
  | { type: 'match_summary'; summary: MatchSummary; room: RoomState }
  | { type: 'error'; message: string };
