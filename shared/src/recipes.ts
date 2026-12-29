import type {
  CookableToken,
  CookedDishId,
  CookwareItem,
  CookwareType,
  DishComponent,
  DishId,
  EmoteId,
  IngredientItem,
  IngredientType,
  PlateItem,
} from './types.js';

export interface IngredientMeta {
  label: string;
  choppable: boolean;
  directPlate: boolean;
  panCookable: boolean;
  potCookable: boolean;
}

export const INGREDIENT_META: Record<IngredientType, IngredientMeta> = {
  patty: { label: '肉饼', choppable: true, directPlate: false, panCookable: true, potCookable: false },
  bun: { label: '面包', choppable: false, directPlate: true, panCookable: false, potCookable: false },
  lettuce: { label: '生菜', choppable: true, directPlate: true, panCookable: false, potCookable: false },
  tomato: { label: '番茄', choppable: true, directPlate: true, panCookable: true, potCookable: true },
  egg: { label: '鸡蛋', choppable: false, directPlate: false, panCookable: true, potCookable: true },
  rice: { label: '生米', choppable: false, directPlate: false, panCookable: false, potCookable: true },
  salmon: { label: '三文鱼', choppable: true, directPlate: true, panCookable: false, potCookable: false },
  cucumber: { label: '黄瓜', choppable: true, directPlate: true, panCookable: false, potCookable: false },
  nori: { label: '海苔', choppable: false, directPlate: true, panCookable: false, potCookable: false },
  beef: { label: '肥牛', choppable: false, directPlate: false, panCookable: false, potCookable: true },
  mushroom: { label: '香菇', choppable: true, directPlate: false, panCookable: false, potCookable: true },
  shrimp: { label: '虾滑', choppable: false, directPlate: false, panCookable: false, potCookable: true },
  dough: { label: '面团', choppable: false, directPlate: false, panCookable: false, potCookable: false },
  cheese: { label: '芝士', choppable: true, directPlate: false, panCookable: false, potCookable: false },
};

export interface CookwareRecipe {
  cookwareType: CookwareType;
  result: CookedDishId;
  ingredients: CookableToken[];
}

export const COOKWARE_RECIPES: CookwareRecipe[] = [
  { cookwareType: 'pan', result: 'patty_cooked', ingredients: ['patty_chopped'] },
  { cookwareType: 'pan', result: 'stir_fry_tomato_egg', ingredients: ['tomato_chopped', 'egg'] },
  { cookwareType: 'pot', result: 'rice_cooked', ingredients: ['rice'] },
  { cookwareType: 'pot', result: 'tomato_egg_soup', ingredients: ['tomato_chopped', 'egg'] },
  { cookwareType: 'pot', result: 'tomato_beef_hotpot', ingredients: ['tomato_chopped', 'beef'] },
  { cookwareType: 'pot', result: 'mushroom_shrimp_hotpot', ingredients: ['mushroom_chopped', 'shrimp'] },
  { cookwareType: 'pot', result: 'deluxe_hotpot', ingredients: ['tomato_chopped', 'beef', 'shrimp'] },
  { cookwareType: 'oven_tray', result: 'margherita_pizza', ingredients: ['dough', 'tomato_chopped', 'cheese_chopped'] },
  { cookwareType: 'oven_tray', result: 'beef_pizza', ingredients: ['dough', 'cheese_chopped', 'beef'] },
  { cookwareType: 'steamer', result: 'xiaolongbao', ingredients: ['dough', 'patty_chopped'] },
  { cookwareType: 'steamer', result: 'shrimp_dumpling', ingredients: ['dough', 'shrimp'] },
];

export interface DishRecipe {
  id: DishId;
  name: string;
  baseScore: number;
  requiredItems: DishComponent[];
  rawIngredients: IngredientType[];
  levelTags: number[];
}

export const DISH_RECIPES: Record<DishId, DishRecipe> = {
  classic_burger: {
    id: 'classic_burger',
    name: '经典汉堡',
    baseScore: 50,
    requiredItems: ['bun', 'patty_cooked'],
    rawIngredients: ['bun', 'patty'],
    levelTags: [1, 5],
  },
  garden_burger: {
    id: 'garden_burger',
    name: '田园汉堡',
    baseScore: 80,
    requiredItems: ['bun', 'patty_cooked', 'lettuce_chopped', 'tomato_chopped'],
    rawIngredients: ['bun', 'patty', 'lettuce', 'tomato'],
    levelTags: [1],
  },
  tomato_egg_rice: {
    id: 'tomato_egg_rice',
    name: '番茄炒蛋饭',
    baseScore: 75,
    requiredItems: ['rice_cooked', 'stir_fry_tomato_egg'],
    rawIngredients: ['rice', 'tomato', 'egg'],
    levelTags: [2],
  },
  tomato_egg_soup: {
    id: 'tomato_egg_soup',
    name: '番茄蛋花汤',
    baseScore: 60,
    requiredItems: ['tomato_egg_soup'],
    rawIngredients: ['tomato', 'egg'],
    levelTags: [2, 5],
  },
  salmon_sushi: {
    id: 'salmon_sushi',
    name: '三文鱼寿司',
    baseScore: 65,
    requiredItems: ['rice_cooked', 'salmon_chopped', 'nori'],
    rawIngredients: ['rice', 'salmon', 'nori'],
    levelTags: [3, 5],
  },
  cucumber_roll: {
    id: 'cucumber_roll',
    name: '黄瓜卷',
    baseScore: 60,
    requiredItems: ['rice_cooked', 'cucumber_chopped', 'nori'],
    rawIngredients: ['rice', 'cucumber', 'nori'],
    levelTags: [3],
  },
  combo_sushi: {
    id: 'combo_sushi',
    name: '双拼寿司',
    baseScore: 90,
    requiredItems: ['rice_cooked', 'salmon_chopped', 'cucumber_chopped', 'nori'],
    rawIngredients: ['rice', 'salmon', 'cucumber', 'nori'],
    levelTags: [3],
  },
  tomato_beef_hotpot: {
    id: 'tomato_beef_hotpot',
    name: '番茄肥牛锅',
    baseScore: 65,
    requiredItems: ['tomato_beef_hotpot'],
    rawIngredients: ['tomato', 'beef'],
    levelTags: [4],
  },
  mushroom_shrimp_hotpot: {
    id: 'mushroom_shrimp_hotpot',
    name: '菌菇虾滑锅',
    baseScore: 65,
    requiredItems: ['mushroom_shrimp_hotpot'],
    rawIngredients: ['mushroom', 'shrimp'],
    levelTags: [4],
  },
  deluxe_hotpot: {
    id: 'deluxe_hotpot',
    name: '豪华全家福锅',
    baseScore: 95,
    requiredItems: ['deluxe_hotpot'],
    rawIngredients: ['tomato', 'beef', 'shrimp'],
    levelTags: [4],
  },
  margherita_pizza: {
    id: 'margherita_pizza',
    name: '玛格丽特披萨',
    baseScore: 90,
    requiredItems: ['margherita_pizza'],
    rawIngredients: ['dough', 'tomato', 'cheese'],
    levelTags: [6, 7],
  },
  beef_pizza: {
    id: 'beef_pizza',
    name: '肥牛芝士披萨',
    baseScore: 95,
    requiredItems: ['beef_pizza'],
    rawIngredients: ['dough', 'cheese', 'beef'],
    levelTags: [6],
  },
  xiaolongbao: {
    id: 'xiaolongbao',
    name: '鲜肉小笼包',
    baseScore: 70,
    requiredItems: ['xiaolongbao'],
    rawIngredients: ['dough', 'patty'],
    levelTags: [6, 7],
  },
  shrimp_dumpling: {
    id: 'shrimp_dumpling',
    name: '翡翠虾饺',
    baseScore: 75,
    requiredItems: ['shrimp_dumpling'],
    rawIngredients: ['dough', 'shrimp'],
    levelTags: [7],
  },
};

export const EMOTE_DEFS: Record<EmoteId, { id: EmoteId; text: string; icon: string }> = {
  1: { id: 1, text: '着火啦！🔥', icon: '🔥' },
  2: { id: 2, text: '别挡路！💢', icon: '💢' },
  3: { id: 3, text: '快接住！🍅', icon: '🍅' },
  4: { id: 4, text: '没盘子啦！🫧', icon: '🫧' },
  5: { id: 5, text: '贴贴加油！❤️', icon: '❤️' },
};

function isMultisetSubset<T extends string>(candidate: readonly T[], target: readonly T[]): boolean {
  const counts = new Map<T, number>();
  for (const item of target) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  for (const item of candidate) {
    const left = counts.get(item) ?? 0;
    if (left <= 0) return false;
    counts.set(item, left - 1);
  }
  return true;
}

function isMultisetEqual<T extends string>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && isMultisetSubset(a, b);
}

export function ingredientToCookableToken(ing: IngredientItem): CookableToken | null {
  if (ing.state === 'burnt' || ing.state === 'cooked') return null;
  const meta = INGREDIENT_META[ing.ingredient];
  if (meta.choppable) {
    if (ing.state !== 'chopped') return null;
    if (ing.ingredient === 'patty') return 'patty_chopped';
    if (ing.ingredient === 'tomato') return 'tomato_chopped';
    if (ing.ingredient === 'mushroom') return 'mushroom_chopped';
    if (ing.ingredient === 'cheese') return 'cheese_chopped';
    return null;
  }
  if (ing.ingredient === 'egg') return 'egg';
  if (ing.ingredient === 'rice') return 'rice';
  if (ing.ingredient === 'beef') return 'beef';
  if (ing.ingredient === 'shrimp') return 'shrimp';
  if (ing.ingredient === 'dough') return 'dough';
  return null;
}

export function ingredientToPlateComponent(ing: IngredientItem): DishComponent | null {
  if (ing.state === 'burnt') return null;
  if (ing.state === 'cooked') {
    if (ing.ingredient === 'patty') return 'patty_cooked';
    if (ing.ingredient === 'rice') return 'rice_cooked';
    return null;
  }
  const meta = INGREDIENT_META[ing.ingredient];
  if (!meta.directPlate) return null;
  if (meta.choppable) {
    if (ing.state !== 'chopped') return null;
    if (ing.ingredient === 'lettuce') return 'lettuce_chopped';
    if (ing.ingredient === 'tomato') return 'tomato_chopped';
    if (ing.ingredient === 'salmon') return 'salmon_chopped';
    if (ing.ingredient === 'cucumber') return 'cucumber_chopped';
    return null;
  }
  if (ing.ingredient === 'bun') return 'bun';
  if (ing.ingredient === 'nori') return 'nori';
  return null;
}

export function canAddIngredientToCookware(cookware: CookwareItem, ing: IngredientItem): boolean {
  if (cookware.state === 'burnt') return false;
  if (cookware.contents.length >= 3) return false;
  const token = ingredientToCookableToken(ing);
  if (!token) return false;
  const next = [...cookware.contents, token];
  return COOKWARE_RECIPES.some(
    (r) => r.cookwareType === cookware.cookwareType && isMultisetSubset(next, r.ingredients)
  );
}

export function resolveCookwareResult(cookware: CookwareItem): CookedDishId | null {
  if (cookware.state !== 'cooked') return null;
  const match = COOKWARE_RECIPES.find(
    (r) => r.cookwareType === cookware.cookwareType && isMultisetEqual(cookware.contents, r.ingredients)
  );
  return match ? match.result : null;
}

export function canAddToPlate(plate: PlateItem, addition: IngredientItem | CookedDishId): boolean {
  if (plate.dirty) return false;
  const comp: DishComponent | null =
    typeof addition === 'string' ? addition : ingredientToPlateComponent(addition);
  if (!comp) return false;
  const next = [...plate.contents, comp];
  return Object.values(DISH_RECIPES).some((recipe) => isMultisetSubset(next, recipe.requiredItems));
}

export function resolvePlatedDish(plate: PlateItem): DishId | null {
  if (plate.dirty || plate.contents.length === 0) return null;
  const match = Object.values(DISH_RECIPES).find((recipe) =>
    isMultisetEqual(plate.contents, recipe.requiredItems)
  );
  return match ? match.id : null;
}

export function getDishScore(dishId: DishId): number {
  return DISH_RECIPES[dishId].baseScore;
}
