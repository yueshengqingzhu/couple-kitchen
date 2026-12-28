# 《情侣分手厨房》 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a mobile-first, 2-player real-time online cooperative Overcooked-style kitchen web game (H5/PWA) with 5 distinct levels, smooth landscape touch controls, quick couple emote bubbles, and playful post-round titles.

**Architecture:** TypeScript npm-workspaces monorepo with three packages: `shared/` (deterministic 30Hz kitchen simulation, recipes, 5 level layouts, and WebSocket protocol types), `server/` (authoritative Node.js + `ws` room server hosting both WebSocket sync and built static frontend on a single HTTP port), and `client/` (Vite + HTML5 Canvas 2D 60fps interpolated Q-style renderer, floating virtual joystick, Web Audio procedural SFX, and PWA manifest).

**Tech Stack:** TypeScript 5, Node.js 24, `ws`, Vite, HTML5 Canvas 2D, Web Audio API, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-couple-kitchen-design.md`

## Global Constraints

- Mobile landscape H5/PWA first (`16:9`–`21:9`, notch safe areas, `touch-action: none`, prevent zoom/scroll/select, portrait overlay prompt `"请将手机横过来"`).
- Desktop keyboard fallback (`WASD`/Arrows, `Space`/`J` interact, `Shift`/`K` dash/throw, `Tab` solo chef switch, `1-5` emotes) must work alongside touch.
- Zero external image/audio asset dependencies: all art via HTML5 Canvas 2D procedural drawing and all SFX via Web Audio API (with persisted mute toggle).
- Authoritative server runs at 30Hz fixed timestep; single HTTP+WS port serves both static frontend and `/ws` in production, and prints LAN URL on startup.
- Round duration fixed at `180` seconds; all `5` levels unlocked by default with local `localStorage` best stars (`0`–`3`); `30`s pause-on-disconnect grace window with `3`s resume countdown.
- All user-facing copy in Simplified Chinese matching the spec (`主厨一号`/`主厨二号`, 5 level names, 5 emote labels, 8 couple titles).

## Review Focus

1. **Simultaneous pickup/interact race on the same tile**: Two chefs pressing interact on the same counter/pot/plate on the exact same tick must grant the item to exactly one chef with zero item duplication or loss (pinned in Task 3).
2. **Rapid/overlapping disconnect and reconnect during pause or 3s resume**: If a player disconnects during the 3s resume countdown or both disconnect and reconnect within 30s, room timers and paused state must never deadlock or double-resume (pinned in Task 5).
3. **Conveyor belt backpressure on full or blocked tracks**: Moving items on a conveyor loop or into an occupied exit tile must pause without overwriting/deleting items and resume once space frees (pinned in Task 4).
4. **Thrown ingredient edge collisions (river edge, wall, occupied incompatible counter, partner holding an item)**: Thrown items must never overwrite a held item or get trapped inside solid tiles; they bounce to nearest walkable floor or splash-vanish in river tiles (pinned in Task 4).
5. **Independent mobile multi-touch tracking (`Touch.identifier`)**: Pressing/releasing/cancelling right-side interact/dash/emote buttons must never drop or snap the active left-side floating virtual joystick (pinned in Task 6).

---

## File Structure

- Root: `package.json`, `tsconfig.base.json`, `vitest.config.ts`, `.gitignore`
- `shared/`:
  - `shared/package.json`, `shared/tsconfig.json`, `shared/src/index.ts`
  - `shared/src/types.ts` — Protocol messages, entities, snapshot, stats, room & lobby types
  - `shared/src/recipes.ts` — Ingredient prep rules, pan/pot recipes, plated dishes, compatibility & scoring helpers
  - `shared/src/levels.ts` — 5 complete level definitions (`恋爱汉堡屋`, `隔岸传菜摊`, `回转寿司屋`, `狭窄鸳鸯锅`, `夜市大排档`)
  - `shared/src/simulation.ts` — Deterministic 30Hz `KitchenSimulation` + `computeMatchSummary`
  - `shared/tests/recipes.test.ts`, `shared/tests/levels.test.ts`, `shared/tests/simulation-core.test.ts`, `shared/tests/simulation-mechanics.test.ts`
- `server/`:
  - `server/package.json`, `server/tsconfig.json`
  - `server/src/roomManager.ts` — Room CRUD, ready/start (co-op & solo), 30s pause/reconnect/resume state machine, idle GC
  - `server/src/index.ts` — Single-port HTTP static + WebSocket server, 30Hz tick loop, 20Hz snapshot broadcast, LAN IP banner
  - `server/tests/roomManager.test.ts`, `server/tests/wsServer.test.ts`
- `client/`:
  - `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts`, `client/index.html`
  - `client/public/manifest.webmanifest`, `client/public/icon.svg`
  - `client/src/styles.css` — Landscape layout, portrait prompt, mobile buttons & modals
  - `client/src/net.ts` — `GameClient` WebSocket & snapshot interpolation buffer
  - `client/src/audio.ts` — `SoundEngine` procedural Web Audio SFX
  - `client/src/input.ts` — `InputController` multi-touch floating joystick, dynamic buttons, keyboard fallback
  - `client/src/renderer.ts` — `KitchenRenderer` 60fps Canvas 2D cartoon renderer & particle system
  - `client/src/ui.ts` — Lobby, HUD, order cards, pause overlay, post-round couple title modal
  - `client/src/main.ts` — App bootstrap & RAF loop
  - `client/tests/input.test.ts`, `client/tests/net.test.ts`

---

### Task 1: Workspace Scaffold, Shared Types & Recipe System

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `vitest.config.ts`, `.gitignore`
- Create: `shared/package.json`, `shared/tsconfig.json`, `shared/src/types.ts`, `shared/src/recipes.ts`, `shared/src/index.ts`
- Test: `shared/tests/recipes.test.ts`

**Interfaces:**
- Consumes: none
- Produces:
  - `shared/src/types.ts`: `IngredientType`, `IngredientState` (`'raw' | 'chopped' | 'cooked' | 'burnt'`), `CookwareType` (`'pan' | 'pot'`), `DishId`, `Item` (discriminated union: `ingredient | plate | cookware | extinguisher`), `TileType`, `TileState`, `ChefState`, `ThrownItem`, `FloorItem`, `Order`, `EmoteId` (`1 | 2 | 3 | 4 | 5`), `EmoteBubble`, `PlayerStats`, `TitleBadge`, `MatchSummary`, `GameSnapshot`, `GameEvent`, `PlayerInput`, `ChefAppearance`, `LobbyPlayer`, `RoomState`, `ClientMessage`, `ServerMessage`.
  - `shared/src/recipes.ts`:
    - `INGREDIENT_META: Record<IngredientType, { label: string; choppable: boolean; directPlate: boolean; panCookable: boolean; potCookable: boolean }>`
    - `canAddIngredientToCookware(cookware: CookwareItem, ing: IngredientItem): boolean`
    - `resolveCookwareResult(cookware: CookwareItem): CookedDishId | null`
    - `canAddToPlate(plate: PlateItem, addition: IngredientItem | CookedDishId): boolean`
    - `resolvePlatedDish(plate: PlateItem): DishId | null`
    - `DISH_RECIPES: Record<DishId, { id: DishId; name: string; baseScore: number; requiredItems: DishComponent[]; rawIngredients: IngredientType[]; levelTags: number[] }>`
    - `EMOTE_DEFS: Record<EmoteId, { id: EmoteId; text: string; icon: string }>`

- [ ] **Step 1: Initialize git repo and workspace config files**

Initialize `git init` (if not already a repo), create `.gitignore` (ignoring `node_modules/`, `dist/`, `.DS_Store`), root `package.json` with npm workspaces `["shared"]` (later Tasks 5 & 6 add `"server"` and `"client"`), scripts (`dev`, `build`, `start`, `test`), devDependencies (`typescript`, `vitest`, `tsx`, `concurrently`, `@types/node`), `tsconfig.base.json` (`strict: true`, `ES2022`, `moduleResolution: "bundler"`), `vitest.config.ts`, and `shared/package.json` + `shared/tsconfig.json`. Run `npm install`.

- [ ] **Step 2: Write the failing recipe & type tests in `shared/tests/recipes.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import {
  INGREDIENT_META,
  canAddIngredientToCookware,
  resolveCookwareResult,
  canAddToPlate,
  resolvePlatedDish,
  DISH_RECIPES,
  EMOTE_DEFS,
} from '../src/recipes';

describe('recipes system', () => {
  it('enforces exact prep rules for all 12 ingredients', () => {
    expect(INGREDIENT_META.patty.choppable).toBe(true);
    expect(INGREDIENT_META.lettuce.choppable).toBe(true);
    expect(INGREDIENT_META.tomato.choppable).toBe(true);
    expect(INGREDIENT_META.salmon.choppable).toBe(true);
    expect(INGREDIENT_META.cucumber.choppable).toBe(true);
    expect(INGREDIENT_META.mushroom.choppable).toBe(true);
    for (const k of ['bun', 'nori', 'rice', 'egg', 'beef', 'shrimp'] as const) {
      expect(INGREDIENT_META[k].choppable).toBe(false);
    }
  });

  it('distinguishes pan vs pot for tomato+egg', () => {
    const pan = { kind: 'cookware' as const, id: 'c1', cookwareType: 'pan' as const, contents: ['tomato_chopped', 'egg'] as const, progress: 1, state: 'cooked' as const };
    const pot = { kind: 'cookware' as const, id: 'c2', cookwareType: 'pot' as const, contents: ['tomato_chopped', 'egg'] as const, progress: 1, state: 'cooked' as const };
    expect(resolveCookwareResult(pan)).toBe('stir_fry_tomato_egg');
    expect(resolveCookwareResult(pot)).toBe('tomato_egg_soup');
  });

  it('allows upgrading tomato+beef hotpot with shrimp and blocks invalid combos', () => {
    const pot = { kind: 'cookware' as const, id: 'c3', cookwareType: 'pot' as const, contents: ['tomato_chopped', 'beef'] as const, progress: 1, state: 'cooked' as const };
    expect(canAddIngredientToCookware(pot, { kind: 'ingredient', id: 'i1', ingredient: 'shrimp', state: 'raw' })).toBe(true);
    expect(canAddIngredientToCookware(pot, { kind: 'ingredient', id: 'i2', ingredient: 'bun', state: 'raw' })).toBe(false);
    expect(canAddIngredientToCookware(pot, { kind: 'ingredient', id: 'i3', ingredient: 'tomato', state: 'raw' })).toBe(false);
  });

  it('validates burger, tomato-egg rice, sushi, and hotpot plating & blocks bad additions', () => {
    const plate = { kind: 'plate' as const, id: 'p1', dirty: false, contents: ['bun', 'patty_cooked'] as const };
    expect(resolvePlatedDish(plate)).toBe('classic_burger');
    expect(canAddToPlate(plate, { kind: 'ingredient', id: 'i4', ingredient: 'lettuce', state: 'chopped' })).toBe(true);
    expect(canAddToPlate(plate, { kind: 'ingredient', id: 'i5', ingredient: 'salmon', state: 'chopped' })).toBe(false);
    expect(DISH_RECIPES.deluxe_hotpot.baseScore).toBeGreaterThan(DISH_RECIPES.classic_burger.baseScore);
    expect(Object.keys(EMOTE_DEFS)).toHaveLength(5);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run shared/tests/recipes.test.ts`
Expected: FAIL because `../src/recipes` does not exist.

- [ ] **Step 4: Implement `shared/src/types.ts`, `shared/src/recipes.ts`, and `shared/src/index.ts`**

Implement all shared protocol/domain types and exact recipe tables matching Spec §5.3–5.5:
- 12 ingredients: `patty`, `bun`, `lettuce`, `tomato`, `egg`, `rice`, `salmon`, `cucumber`, `nori`, `beef`, `mushroom`, `shrimp`.
- 10 plated dishes across 5 levels: `classic_burger`, `garden_burger`, `tomato_egg_rice`, `tomato_egg_soup`, `salmon_sushi`, `cucumber_roll`, `combo_sushi`, `tomato_beef_hotpot`, `mushroom_shrimp_hotpot`, `deluxe_hotpot`.
- 5 emotes matching exact Chinese copy: `着火啦！🔥`, `别挡路！💢`, `快接住！🍅`, `没盘子啦！🫧`, `贴贴加油！❤️`.
- `canAddIngredientToCookware` accepts an ingredient iff `cookware.state !== 'burnt'`, `contents.length < 3`, and the resulting multiset is a valid subset of at least one recipe for that `cookwareType`.
- `canAddToPlate` accepts an item iff `!plate.dirty` and the resulting multiset is a valid subset of at least one `DISH_RECIPES` entry.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run shared/tests/recipes.test.ts`
Expected: PASS (all 4 tests green).

- [ ] **Step 6: Commit**

```bash
git add .gitignore package.json package-lock.json tsconfig.base.json vitest.config.ts shared
git commit -m "feat(shared): scaffold workspace, domain types, and recipe rules"
```

---

### Task 2: Five Themed Levels & Map Integrity Validation

**Files:**
- Create: `shared/src/levels.ts`
- Modify: `shared/src/index.ts`
- Test: `shared/tests/levels.test.ts`

**Interfaces:**
- Consumes: `TileType`, `IngredientType`, `CookwareType`, `DishId`, `DISH_RECIPES`, `INGREDIENT_META` from Task 1.
- Produces:
  - `LevelDefinition` type in `shared/src/types.ts` (if not already present)
  - `LEVELS: readonly LevelDefinition[]` (length 5)
  - `getLevelById(levelId: number): LevelDefinition | undefined`

- [ ] **Step 1: Write the failing level validation tests in `shared/tests/levels.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { LEVELS, getLevelById } from '../src/levels';
import { DISH_RECIPES, INGREDIENT_META } from '../src/recipes';

describe('5 kitchen levels', () => {
  it('defines all 5 named levels with 180s duration and ascending 1/2/3 star thresholds', () => {
    expect(LEVELS.map((l) => l.name)).toEqual([
      '恋爱汉堡屋',
      '隔岸传菜摊',
      '回转寿司屋',
      '狭窄鸳鸯锅',
      '夜市大排档',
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
      expect(types.has('stove')).toBe(true);
      expect(lvl.initialItems.some((i) => i.item.kind === 'extinguisher')).toBe(true);
      expect(lvl.initialItems.filter((i) => i.item.kind === 'plate').length).toBeGreaterThanOrEqual(3);

      const crates = new Set(lvl.tiles.filter((t) => t.type === 'crate').map((t) => t.crateIngredient));
      for (const dishId of lvl.orderPool) {
        const dish = DISH_RECIPES[dishId];
        for (const req of dish.rawIngredients) {
          expect(crates.has(req)).toBe(true);
        }
      }
      // Verify spawns are on walkable floor tiles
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
    // Chefs spawn on opposite banks in Level 2
    expect(l2.spawns[0].x).toBeLessThan(Math.floor(l2.width / 2));
    expect(l2.spawns[1].x).toBeGreaterThan(Math.floor(l2.width / 2));

    const l3 = getLevelById(3)!;
    expect(l3.tiles.filter((t) => t.type === 'conveyor').length).toBeGreaterThanOrEqual(8);

    const l5 = getLevelById(5)!;
    expect(l5.tiles.some((t) => t.type === 'river')).toBe(true);
    expect(l5.tiles.some((t) => t.type === 'conveyor')).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run shared/tests/levels.test.ts`
Expected: FAIL because `../src/levels` does not exist.

- [ ] **Step 3: Implement `shared/src/levels.ts` and export from `shared/src/index.ts`**

Design all 5 playable `14x8` (landscape-friendly 16:9 grid) levels with clear visual themes (`theme`: `'burger' | 'river' | 'sushi' | 'hotpot' | 'nightmarket'`):
- Level 1 (`恋爱汉堡屋`): open U-shape kitchen, crates for `bun/patty/lettuce/tomato`, 2 chopping boards, 2 stoves with 2 pans, 4 clean plates, sink, serving, plate return, trash, extinguisher.
- Level 2 (`隔岸传菜摊`): vertical river divider at column 6–7 with 2 `pass_counter` tiles; left bank has `tomato/egg/rice` crates + 2 chopping boards + chef 1 spawn; right bank has 2 pots + 1 pan on 3 stoves, sink, 4 plates, serving, plate return, trash, extinguisher + chef 2 spawn.
- Level 3 (`回转寿司屋`): central rectangular closed conveyor loop (clockwise) carrying plates/items around the room; `rice/salmon/cucumber/nori` crates, 2 pots on stoves, 2 chopping boards, sink, serving, plate return, trash, extinguisher.
- Level 4 (`狭窄鸳鸯锅`): narrow 1–2 tile corridors with central counter island and 4 stoves with 3 pots packed along top/right; `tomato/beef/mushroom/shrimp` crates, 2 chopping boards, 4 plates, sink, serving, plate return, trash, extinguisher.
- Level 5 (`夜市大排档`): partial river gap on left-center (walkable bypass far bottom or throw directly across) + 1-way conveyor belt feeding plates/ingredients + mixed pan & pot stoves + crates for `bun/patty/tomato/egg/rice/salmon/nori`, order pool `['classic_burger', 'tomato_egg_soup', 'salmon_sushi']`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run shared/tests/levels.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/levels.ts shared/src/index.ts shared/tests/levels.test.ts
git commit -m "feat(shared): add 5 themed kitchen levels with map integrity tests"
```

---

### Task 3: Authoritative Simulation — Movement, Smart Interact, Prep, Cooking, Fire & Orders

**Files:**
- Create: `shared/src/simulation.ts`
- Modify: `shared/src/index.ts`
- Test: `shared/tests/simulation-core.test.ts`

**Interfaces:**
- Consumes: `types.ts`, `recipes.ts`, `levels.ts`.
- Produces:
  - `class KitchenSimulation`:
    - `constructor(level: LevelDefinition, players: [SimPlayerInit, SimPlayerInit], opts?: { soloMode?: boolean; rngSeed?: number })`
    - `setPlayerInput(playerIndex: 0 | 1, input: PlayerInput): void`
    - `step(dt: number): GameEvent[]` (designed for `dt = 1 / 30`)
    - `getSnapshot(): GameSnapshot`
    - `isFinished(): boolean`

- [ ] **Step 1: Write failing core simulation tests in `shared/tests/simulation-core.test.ts`**

Write tests asserting exact spec constants and edge cases (including Review Focus #1):
1. `movement and dash bump`: Moving updates chef position within walkable tiles (blocked by counters/river); pressing dash gives a speed burst with `0.8s` cooldown; dashing into the other chef gently nudges them and increments `bumpCount`.
2. `simultaneous interact race (Review Focus #1)`: Two chefs facing the exact same counter holding a single plate both send `interactPressed: true` on the same tick → exactly one chef holds the plate, the other holds `null`, total plates in world remains identical.
3. `tap-to-chop auto-progress and movement cancel`: Placing `tomato` on chopping board and tapping interact once advances chop progress over `2.0s` into `chopped`; moving mid-chop cancels chopping while preserving progress so resuming finishes in the remaining time.
4. `pan cooking, 6s burn/fire grace, 8s fire spread, and 1.5s extinguish`: Placing `patty_chopped` in pan on stove cooks to `cooked` in `~5.0s`; leaving it on stove for `6.0s` more turns it `burnt` and ignites fire on that tile; ignoring fire for `8.0s` spreads fire to an adjacent counter/stove; using extinguisher toward fire puts it out in `1.5s` and increments `firesCaused` / `firesExtinguished`.
5. `superset hotpot upgrade`: On Level 4, cooking `tomato_chopped + beef` to `cooked` then adding `shrimp` during grace period resumes cooking (`+2.5s`) and yields `deluxe_hotpot` (blocks invalid `bun`).
6. `serving, combo multiplier, dirty plate return (4s), and sink wash (2s)`: Submitting a valid plated burger matching the oldest order awards `baseScore + tip` with combo `x1 → x2`, removes order, spawns a dirty plate at `plate_return` after `4.0s`, and tapping interact at `sink` washes it in `2.0s`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run shared/tests/simulation-core.test.ts`
Expected: FAIL because `../src/simulation` does not exist.

- [ ] **Step 3: Implement core `KitchenSimulation` in `shared/src/simulation.ts`**

Implement deterministic 30Hz simulation using seeded PRNG (`mulberry32`) for order generation:
- Grid tile size = `1.0` world unit; chef collision radius = `0.34`, base speed = `3.6` tiles/s, dash speed = `8.5` tiles/s for `0.2s` (`0.8s` cooldown).
- Smart-interact targeting (`findTargetTile`): inspects a forward cone (`dot > 0.35`, distance ≤ `1.25` tiles) prioritizing actionable stations (burning tile if holding extinguisher, stove/chopping/crate/counter with compatible item/serving/sink/trash) and exposes `targetTile: { x, y } | null` + `interactHint: string` on each `ChefState` in `GameSnapshot` so the mobile HUD button label & glowing tile outline stay 100% authoritative.
- Exact timers from spec: round `180s`, chop `2.0s`, wash `2.0s`, base cook `5.0s` (+`2.5s` on mid/post-cook ingredient addition), burn grace `6.0s`, fire spread `8.0s` (max 3 simultaneous fires per kitchen so map never soft-locks), extinguish `1.5s`, dirty plate return `4.0s`, wrong/expired order penalty `-15` and combo reset.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run shared/tests/simulation-core.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/simulation.ts shared/src/index.ts shared/tests/simulation-core.test.ts
git commit -m "feat(shared): implement core authoritative kitchen simulation"
```

---

### Task 4: Simulation — Throwing, Floor Items, Conveyors, Emotes, Solo Switch & Couple Titles

**Files:**
- Modify: `shared/src/simulation.ts`
- Test: `shared/tests/simulation-mechanics.test.ts`

**Interfaces:**
- Consumes: `KitchenSimulation` from Task 3.
- Produces:
  - Throwing, floor-item 2-tier targeting, conveyor belt tick (`1.4s`), emote bubbles (`2.5s`), solo dual-chef switch (`switchChefPressed`), and `computeMatchSummary(state): MatchSummary` exported from `shared/src/simulation.ts` & `shared/src/index.ts`.

- [ ] **Step 1: Write failing tests in `shared/tests/simulation-mechanics.test.ts`**

Write tests covering all remaining mechanics plus Review Focus #3 and #4:
1. `throw across Level 2 river and mid-air catch`: Chef 1 holds `tomato_chopped` facing right toward Chef 2 (empty hands) across the river, presses `dashThrowPressed` → item arcs `~3.5` tiles over river; Chef 2 catches it mid-air; `throwsCaught` increments for Chef 1.
2. `throw edge cases (Review Focus #4)`:
   - Throwing into river with no receiver splashes and removes item (`event: 'splash'`).
   - Throwing at an occupied incompatible counter or wall bounces item to nearest walkable floor tile without overwriting counter item.
   - Throwing at a partner whose hands are full does not overwrite their held item; item drops to walkable floor next to them.
3. `floor item 2-tier targeting`: Dropping/picking up items on walkable floor works when no actionable station is directly ahead, while facing a counter/station always takes priority over a nearby floor item within `1.1` tiles.
4. `conveyor belt movement and backpressure (Review Focus #3)`: On Level 3, items advance 1 tile every `1.4s` along conveyor directions; if the next tile is occupied by a non-moving tile's item or a full loop is blocked, no item is overwritten or deleted, and movement resumes when cleared.
5. `quick emote bubbles & solo chef toggle`: Pressing `emoteId: 1` attaches `{ emoteId: 1, ttl: 2.5 }` to chef and clears after `2.5s`; in `soloMode: true`, sending `switchChefPressed: true` toggles `activeChefIndex` between `0` and `1` so one player controls both banks of Level 2.
6. `couple title badges (computeMatchSummary)`: Verifies priority rules: `神仙默契搭档` (3 stars, 0 fires, 0 missed), `厨房纵火犯` (fires >= 1), `首席消防员` (extinguished >= 1), `人体路障` (bumps >= 8), `神级投手` (throwsCaught >= 3), plus fallback titles (`无情切菜机`, `端盘大师`, `洗碗小能手`) so every player always gets 1 fitting badge.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run shared/tests/simulation-mechanics.test.ts`
Expected: FAIL on missing throw/conveyor/emote/solo/summary behavior.

- [ ] **Step 3: Implement throwing, floor items, conveyors, emotes, solo switch, and `computeMatchSummary` in `shared/src/simulation.ts`**

- Throwing: speed `7.5` tiles/s, max flight `3.5` tiles (~0.47s), parabolic visual `z` height (`4 * t * (1 - t)`). On each tick check partner catch radius (`0.65` tiles, empty hands). At landing tile: if compatible pot/pan/plate or empty counter/pass_counter/conveyor → place there; if river → emit `splash` & destroy; else find nearest walkable floor tile within 1.5 tiles and spawn `FloorItem`.
- Conveyors: track timer accumulator (`1.4s`); compute next positions in a single pass with cycle/occupancy resolution so a full loop rotates cleanly if all tiles are conveyors, and blocks cleanly if an exit tile is occupied.
- `computeMatchSummary`: returns `{ levelId, score, stars, ordersCompleted, ordersMissed, maxCombo, players: [PlayerSummary, PlayerSummary], duoEasterEggTitle?: '神仙默契搭档' }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run shared/tests/simulation-mechanics.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add shared/src/simulation.ts shared/src/index.ts shared/tests/simulation-mechanics.test.ts
git commit -m "feat(shared): add throwing, floor items, conveyors, emotes, solo switch, and titles"
```

---

### Task 5: Authoritative WebSocket Server & Room Lifecycle

**Files:**
- Create: `server/package.json`, `server/tsconfig.json`
- Create: `server/src/roomManager.ts`, `server/src/index.ts`
- Test: `server/tests/roomManager.test.ts`, `server/tests/wsServer.test.ts`

**Interfaces:**
- Consumes: `shared` (`KitchenSimulation`, `LEVELS`, `getLevelById`, `ClientMessage`, `ServerMessage`, `RoomState`, `PlayerInput`).
- Produces:
  - `class RoomManager`:
    - `createRoom(connId: string, nickname: string, appearance: ChefAppearance): { room: ManagedRoom; playerToken: string; seat: 0 }`
    - `joinRoom(code: string, connId: string, nickname: string, appearance: ChefAppearance, reconnectToken?: string): JoinResult`
    - `updateProfile(connId: string, nickname: string, appearance: ChefAppearance): void`
    - `selectLevel(connId: string, levelId: number): void`
    - `setReady(connId: string, ready: boolean): void`
    - `startMatch(connId: string, soloPractice?: boolean): void`
    - `handleInput(connId: string, input: PlayerInput): void`
    - `handleDisconnect(connId: string, nowMs: number): void`
    - `endMatchEarly(connId: string): void`
    - `returnToLobby(connId: string): void`
    - `tickAll(dtSec: number, nowMs: number): void`
  - `createGameServer(opts?: { port?: number; staticDir?: string }): { start(): Promise<{ port: number; close(): Promise<void> }> }` in `server/src/index.ts`.

- [ ] **Step 1: Scaffold `server/package.json` and `server/tsconfig.json`**

Add `"server"` to root `package.json` `workspaces`, create `server/package.json` (dependencies `ws`, `@couple-kitchen/shared`; devDependencies `@types/ws`) and `server/tsconfig.json`. Run `npm install`.

- [ ] **Step 2: Write failing tests in `server/tests/roomManager.test.ts` and `server/tests/wsServer.test.ts`**

Tests must verify:
1. Room creation generates 4-char uppercase alphanumeric code (avoiding confusing `O/0/I/1`), host gets seat `0`, joining assigns seat `1`, 3rd player rejected with clear Chinese error (`房间已满`).
2. Both 2-player start (requires both ready) and 1-player `soloPractice: true` start transition room to `playing` and run 30Hz ticks.
3. **Pause & reconnect edge cases (Review Focus #2)**:
   - When Player 2 disconnects mid-match, room transitions to `paused` with `pauseRemainingSec = 30`, simulation clock freezes (`timeRemaining` unchanged across ticks).
   - Reconnecting with `reconnectToken` within 30s transitions to `resuming` (`3s` countdown), then back to `playing`.
   - If Player 1 disconnects *during* the `3s` resume countdown, room returns cleanly to `paused` (`30s`) without double-resuming or deadlocking; reconnecting resumes cleanly.
   - Letting 30s expire or online player calling `endMatchEarly` ends the match cleanly back to `lobby`.
4. `wsServer.test.ts`: Spins up `createGameServer({ port: 0 })`, connects two `ws` clients, creates room, joins via room code, readies up, starts match, receives live `snapshot` messages, sends emote input, verifies both clients receive updated emote bubble, then closes cleanly.

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run server/tests/`
Expected: FAIL because `roomManager.ts` and `index.ts` do not exist.

- [ ] **Step 4: Implement `server/src/roomManager.ts` and `server/src/index.ts`**

- Single-port HTTP server serving `client/dist` (with SPA fallback to `index.html`, correct MIME types, `/health` JSON endpoint) + `WebSocketServer({ server, path: '/ws' })`.
- Fixed 30Hz simulation loop (`33.33ms`), broadcasting `snapshot` at 20Hz + immediate flush on `events.length > 0` or phase change.
- On startup, enumerate non-internal IPv4 network interfaces (`os.networkInterfaces()`) and print both `http://localhost:<port>` and `http://<LAN_IP>:<port>` so two phones on Wi-Fi can open it immediately.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run server/tests/`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add server package-lock.json
git commit -m "feat(server): implement authoritative WebSocket room server with pause-reconnect"
```

---

### Task 6: Client Scaffold, Networking, Multi-Touch Input & Procedural Audio

**Files:**
- Create: `client/package.json`, `client/tsconfig.json`, `client/vite.config.ts`, `client/index.html`
- Create: `client/public/manifest.webmanifest`, `client/public/icon.svg`
- Create: `client/src/net.ts`, `client/src/input.ts`, `client/src/audio.ts`
- Test: `client/tests/input.test.ts`, `client/tests/net.test.ts`

**Interfaces:**
- Consumes: `shared` types (`ClientMessage`, `ServerMessage`, `GameSnapshot`, `PlayerInput`, `EmoteId`, `RoomState`, `ChefAppearance`).
- Produces:
  - `class GameClient` (`connect`, `send`, `onRoomState`, `onSnapshot`, `onEvents`, `onSummary`, `onError`, `getInterpolatedSnapshot(nowMs: number)`).
  - `class InputController` (`attachTouchZone`, `bindActionButtons`, `attachKeyboard`, `detach`, `pollInput(): PlayerInput`, `getJoystickVisual(): { active: boolean; originX: number; originY: number; knobX: number; knobY: number }`).
  - `class SoundEngine` (`unlock()`, `play(eventType)`, `setMuted(muted: boolean)`, `isMuted(): boolean`).

- [ ] **Step 1: Scaffold `client` Vite project & PWA manifest**

Add `"client"` to root `package.json` `workspaces`, create `client/package.json` (dependency `@couple-kitchen/shared`, devDependency `vite`), `client/tsconfig.json`, `client/vite.config.ts` with dev proxy `/ws` → `ws://localhost:3001` and `server: { host: true }`, and PWA `manifest.webmanifest` (`display: "standalone"`, `orientation: "landscape"`, `name: "情侣分手厨房"`). Run `npm install`.

- [ ] **Step 2: Write failing tests in `client/tests/input.test.ts` and `client/tests/net.test.ts`**

Tests must verify:
1. **Multi-touch isolation (Review Focus #5)**: Simulate `touchstart` (id=1) on left joystick zone moving right `(moveX ≈ 1, moveY ≈ 0)`, then `touchstart`/`touchend`/`touchcancel` (id=2) on the interact button → joystick vector MUST remain active `(moveX ≈ 1)` while `interactPressed` fires once; only `touchend` (id=1) resets joystick to `(0, 0)`.
2. Keyboard fallback: Pressing `KeyW` + `KeyD` normalizes diagonal `(moveX, moveY)` to length `1`; `Space` sets `interactPressed` (edge-triggered, cleared after `pollInput()`); `ShiftLeft` sets `dashThrowPressed`; `Tab` sets `switchChefPressed`; `Digit1`–`Digit5` set `emoteId`.
3. `net.test.ts`: Snapshot interpolation buffer smoothly lerps chef `(x, y)` between two snapshots (`alpha = 0.5` yields exact midpoint) and extracts `?room=AB12` from query string.

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run client/tests/`
Expected: FAIL because `net.ts` and `input.ts` do not exist.

- [ ] **Step 4: Implement `client/src/net.ts`, `client/src/input.ts`, and `client/src/audio.ts`**

- `net.ts`: Stores `roomCode` + `playerToken` in `sessionStorage` for seamless auto-reconnect on mobile tab switch/wake; exposes `ws` URL automatically derived from `window.location` (`ws://` or `wss://` + `/ws`).
- `input.ts`: Tracks active joystick `Touch.identifier` independently from button touches; floating joystick clamps knob radius to `48px` with `8px` deadzone; triggers optional subtle `navigator.vibrate?.(15)` on interact/throw/hit.
- `audio.ts`: Lazy-initializes `AudioContext` on first pointer/touch gesture; synthesizes distinct warm cartoon SFX for chop, cook_done, fire_alarm, extinguish, deliver_success, order_fail, dash, throw, splash, emote, countdown_tick, match_end; persists mute state in `localStorage`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run client/tests/`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add client package-lock.json
git commit -m "feat(client): add WebSocket client, multi-touch input controller, and procedural audio"
```

---

### Task 7: HTML5 Canvas 2D Q-Style Cartoon Renderer & Particle System

**Files:**
- Create: `client/src/renderer.ts`

**Interfaces:**
- Consumes: `GameSnapshot`, `GameEvent`, `LevelDefinition`, `ChefState`, `TileState`, `Item`, `EMOTE_DEFS` from `shared`; `getJoystickVisual()` from `InputController`.
- Produces:
  - `class KitchenRenderer`:
    - `constructor(canvas: HTMLCanvasElement)`
    - `resize(): void`
    - `ingestEvents(events: GameEvent[], snapshot: GameSnapshot): void`
    - `render(snapshot: GameSnapshot, localSeat: 0 | 1, joystickVisual: JoystickVisual, nowMs: number): void`

- [ ] **Step 1: Implement `client/src/renderer.ts`**

Build a crisp, charming, high-readability 2.5D top-down cartoon renderer:
- Responsive `devicePixelRatio` scaling centering the `14x8` kitchen grid with subtle top HUD margin and safe-area padding so nothing is clipped on 16:9–21:9 screens.
- Distinct visual palettes for all 5 themes (`burger` warm diner wood, `river` sunny bridge & animated sparkling water, `sushi` light bamboo & animated conveyor arrows, `hotpot` cozy red-gold tile, `nightmarket` vibrant warm lantern glow).
- Clear 2.5D tile depth (counter fronts, rounded edges, drop shadows), soft white glowing outline on the local chef's `targetTile` so touch targeting is effortless.
- Cute Q-style chefs: rounded body in chosen macaron apron color (6 colors), directional eyes & rosy cheeks, 4 adorable hat styles (`chef_hat`, `cat_ears`, `bear_ears`, `bow`), nickname label, active indicator ring in solo mode, and held item clearly shown in front of hands.
- Unmistakable visual art for all 12 ingredients × states (`raw` vs `chopped` slices/dices vs `cooked` golden/steaming vs `burnt` charred black), plus plated dish stacks (visible bun+patty+lettuce+tomato layers, sushi rolls, steaming hotpot bowls), progress bars (green/amber), pulsing red `!` burn warning, animated flames, and floating comic speech bubbles (`EMOTE_DEFS`).
- Lightweight particle emitter triggered by `GameEvent`: chop crumbs, dash dust puffs, pan steam, fire embers, extinguisher white foam puffs, river water splash, and order-delivered gold stars + `+score` floating text.
- Renders translucent floating virtual joystick ring + knob when `joystickVisual.active` is true.

- [ ] **Step 2: Type-check and verify client compiles cleanly**

Run: `npm run build --workspace=client`
Expected: PASS with zero TypeScript or Vite bundling errors.

- [ ] **Step 3: Commit**

```bash
git add client/src/renderer.ts
git commit -m "feat(client): add Q-style Canvas 2D kitchen renderer and particle system"
```

---

### Task 8: Mobile-First Lobby, HUD, Pause/Results UI & Full End-to-End Verification

**Files:**
- Create: `client/src/styles.css`, `client/src/ui.ts`, `client/src/main.ts`
- Modify: `client/index.html`

**Interfaces:**
- Consumes: `GameClient`, `InputController`, `SoundEngine`, `KitchenRenderer`, `LEVELS`, `DISH_RECIPES`, `EMOTE_DEFS`, `RoomState`, `GameSnapshot`, `MatchSummary`.
- Produces: Complete playable mobile H5/PWA app served via `npm run build && npm start`.

- [ ] **Step 1: Implement `client/index.html` and `client/src/styles.css`**

- Fullscreen mobile viewport (`viewport-fit=cover`, `user-scalable=no`, PWA meta tags for iOS Safari & Android Chrome).
- Portrait orientation guard (`@media (orientation: portrait)`): friendly cartoon overlay `"请将手机横过来，开始厨房大作战！📱↻"` (with a subtle dismiss/test button for narrow desktop windows if needed).
- Warm, playful couple-game aesthetic (cream/coral/mint cards, rounded pills, large ergonomic right-side thumb buttons `76px`–`88px`, non-overlapping top HUD bar, `touch-action: none`, `-webkit-user-select: none`).

- [ ] **Step 2: Implement `client/src/ui.ts` and `client/src/main.ts`**

- **Home screen**: Nickname input (persisted in `localStorage`), 6 macaron apron color swatches + 4 hat buttons with live mini preview, **创建厨房** button, 4-char room code input + **加入厨房** button (auto-joins if `?room=XXXX` in URL).
- **Waiting Lobby**: Room code display + **复制邀请链接** (with toast feedback `"链接已复制，快发给对象！"`), both chefs' avatars & ready badges, 5-level horizontal card selector showing level name, gimmick tag, recipes, and `localStorage` best stars (`★☆☆`), **准备 / 取消准备**, host **开始营业** button (enabled when both ready), and **单人练习** button (when alone in room).
- **In-Game HUD**:
  - Top-left: up to 4 compact order cards showing dish name, ingredient mini-badges, and green→yellow→red patience bar.
  - Top-right: countdown timer (`03:00`), score + combo badge (`🔥x2`), sound mute toggle, and exit button.
  - Bottom-right: ergonomic **交互** button (dynamically labeled from `localChef.interactHint`, e.g. `拿取`/`切菜`/`装盘`/`灭火！`), **冲刺/抛投** button (dynamically shows `抛投` when holding throwable ingredient, else `冲刺`), **切换厨师** pill (visible only in `soloMode`), and compact row of 5 emote buttons (`🔥💢🍅🫧❤️`).
- **Pause / Reconnect Overlay**: Triggered when `roomState.phase === 'paused'` or `'resuming'`, showing `"等待对方回到厨房… (29s)"` or `"3… 2… 1… 继续营业！"` plus **"提前结束本局"** button.
- **Post-Round Results Modal**: Displays star animation (1–3 stars), total score, completed/missed orders, max combo, optional `神仙默契搭档` banner, side-by-side couple stats & humorous title badges (`厨房纵火犯`, `人体路障`, etc.), saves best stars to `localStorage`, and provides **再来一局** / **换一关** buttons.

- [ ] **Step 3: Run full test suite and full production build**

Run: `npm test; npm run build`
Expected: All `shared`, `server`, and `client` Vitest suites PASS; `shared`, `server`, and `client` TypeScript/Vite builds succeed with exit code 0.

- [ ] **Step 4: Run live end-to-end smoke check (production server + HTTP + WebSocket)**

Start the built production server briefly in a single command, verify `GET /` returns HTTP 200 HTML, `GET /health` returns HTTP 200 JSON, and `/ws` accepts a WebSocket connection, then stop the server cleanly.

- [ ] **Step 5: Final commit**

```bash
git add client package.json
git commit -m "feat(client): complete mobile lobby, HUD, pause/results UI, and production wiring"
```
