// E-Chop food categories — the same list the customer app shows as tabs
// (customer app: src/constants/foodData.ts, partner app: src/constants/productCategories.ts).
export const FOOD_CATEGORIES = ['Rice Dishes', 'Swallow', 'Soups', 'Grills', 'Drinks'] as const;

export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

export function isFoodCategory(value: unknown): value is FoodCategory {
  return typeof value === 'string' && (FOOD_CATEGORIES as readonly string[]).includes(value);
}
