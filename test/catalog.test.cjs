const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recipes, buildMenu, getExcludedProducts } = require('../dist/menu.js');

test('main catalog has at least 200 distinct recipes before counting optional snacks', () => {
  const main = recipes.filter(recipe => !recipe.meals.includes('snack'));
  assert.ok(main.length >= 200);
  assert.equal(new Set(recipes.map(recipe => recipe.id)).size, recipes.length);
  assert.equal(new Set(recipes.map(recipe => recipe.name)).size, recipes.length);
  const quantities = main.map(recipe => recipe.ingredients.map(item => item.id + ':' + item.grams).sort().join('|'));
  assert.equal(new Set(quantities).size, main.length);
  assert.ok(main.filter(recipe => recipe.equipment.includes('Электрогриль')).length >= 15);
  for (const recipe of recipes) {
    assert.ok(recipe.category, recipe.id);
    assert.ok(Number.isSafeInteger(recipe.minutes) && recipe.minutes > 0, recipe.id);
    assert.ok(recipe.method.length > 35, recipe.id);
    assert.ok(recipe.ingredients.every(item => item.grams > 0), recipe.id);
  }
});
test('all seven snack choices and ready-to-heat meals have real ingredient lists', () => {
  const snacks = recipes.filter(recipe => recipe.meals.includes('snack'));
  assert.deepEqual([...new Set(snacks.map(recipe => recipe.snackKind))].sort(),
    ['chocolate', 'cookies', 'dairy', 'fruit', 'icecream', 'nuts', 'salty']);
  for (const kind of ['chocolate', 'icecream', 'salty']) {
    assert.ok(snacks.some(recipe => recipe.snackKind === kind && recipe.minimalPrep));
  }
  assert.ok(recipes.filter(recipe => recipe.category === 'Готовые блюда' && recipe.minimalPrep && recipe.minutes <= 10).length >= 2);
});

test('minimal cooking, chocolate and two planned favorites can coexist in the reported household budget', () => {
  const favorites = ['quick-lemon-souvlaki', 'quick-chicken-eggy-bread'];
  const plan = buildMenu({
    adults: 1, budget: 2800, kcalLimit: 1500, macroLimits: { protein: { min: 160 }, fat: { min: 1 }, carbs: { min: 1 } },
    equipment: ['Плита', 'Духовка', 'Микроволновка', 'Электрогриль'], exclusions: ['Лактоза'],
    minimalCooking: true, maxCookMinutes: 15, includeSnacks: true, snackKinds: ['chocolate'],
    treatDaysPerWeek: 2, treatExtraKcal: 100, favoriteMealIds: favorites,
  });
  assert.equal(plan.ok, true, plan.message);
  assert.ok(plan.totalCost <= 2800);
  assert.equal(plan.days.filter(day => day.isTreatDay).length, 2);
  const excluded = new Set(getExcludedProducts(['Лактоза']).ids);
  assert.ok(plan.shopping.every(row => !excluded.has(row.id)));
  assert.ok(plan.shopping.some(row => row.id === 'chocolate'));
  for (const day of plan.days) {
    assert.ok(day.kcal <= (day.isTreatDay ? 1600 : 1500));
    assert.ok(day.macros.protein >= 160);
    assert.equal(day.meals.filter(m => favorites.includes(m.id)).length, Number(day.isTreatDay));
    assert.equal(day.meals.filter(m => m.type === 'snack' && m.snackKind === 'chocolate').length, 1);
    assert.ok(day.meals.every(m => m.minutes <= 15));
  }
});
