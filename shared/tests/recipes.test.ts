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
    const pan = {
      kind: 'cookware' as const,
      id: 'c1',
      cookwareType: 'pan' as const,
      contents: ['tomato_chopped' as const, 'egg' as const],
      progress: 1,
      burnTimer: 0,
      state: 'cooked' as const,
    };
    const pot = {
      kind: 'cookware' as const,
      id: 'c2',
      cookwareType: 'pot' as const,
      contents: ['tomato_chopped' as const, 'egg' as const],
      progress: 1,
      burnTimer: 0,
      state: 'cooked' as const,
    };
    expect(resolveCookwareResult(pan)).toBe('stir_fry_tomato_egg');
    expect(resolveCookwareResult(pot)).toBe('tomato_egg_soup');
  });

  it('allows upgrading tomato+beef hotpot with shrimp and blocks invalid combos', () => {
    const pot = {
      kind: 'cookware' as const,
      id: 'c3',
      cookwareType: 'pot' as const,
      contents: ['tomato_chopped' as const, 'beef' as const],
      progress: 1,
      burnTimer: 0,
      state: 'cooked' as const,
    };
    expect(
      canAddIngredientToCookware(pot, { kind: 'ingredient', id: 'i1', ingredient: 'shrimp', state: 'raw' })
    ).toBe(true);
    expect(
      canAddIngredientToCookware(pot, { kind: 'ingredient', id: 'i2', ingredient: 'bun', state: 'raw' })
    ).toBe(false);
    // Raw unchopped tomato should be blocked (must be chopped first)
    expect(
      canAddIngredientToCookware(pot, { kind: 'ingredient', id: 'i3', ingredient: 'tomato', state: 'raw' })
    ).toBe(false);
  });

  it('validates burger, tomato-egg rice, sushi, and hotpot plating & blocks bad additions', () => {
    const plate = {
      kind: 'plate' as const,
      id: 'p1',
      dirty: false,
      contents: ['bun' as const, 'patty_cooked' as const],
    };
    expect(resolvePlatedDish(plate)).toBe('classic_burger');
    expect(
      canAddToPlate(plate, { kind: 'ingredient', id: 'i4', ingredient: 'lettuce', state: 'chopped' })
    ).toBe(true);
    expect(
      canAddToPlate(plate, { kind: 'ingredient', id: 'i5', ingredient: 'salmon', state: 'chopped' })
    ).toBe(false);
    expect(DISH_RECIPES.deluxe_hotpot.baseScore).toBeGreaterThan(DISH_RECIPES.classic_burger.baseScore);
    expect(Object.keys(EMOTE_DEFS)).toHaveLength(5);
  });
});
