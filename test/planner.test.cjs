const test = require('node:test');
const assert = require('node:assert/strict');
const { buildMenu, recipes, getExcludedProducts, eligibleRecipes, eligibleSnackKinds } = require('../dist/menu.js');
const setup = { adults: 2, children: 1, meals: ['breakfast', 'lunch', 'dinner'], shared: ['dinner'],
  budget: 6000, equipment: ['Плита', 'Духовка', 'Микроволновка'], diet: 'all' };
const highProtein = { protein: { min: 160 }, fat: { min: 1 }, carbs: { min: 1 } };

test('exact favorite-day count, optional calorie allowance, daily counted snack, and weekly cost', () => {
  for (const amount of [0, 1, 3, 7]) {
    const input = { ...setup, kcalLimit: 1650, macroLimits: { protein: { min: 50 } }, treatDaysPerWeek: amount,
      favoriteMealIds: ['shakshuka'], treatExtraKcal: 200, includeSnacks: true, snackKinds: ['fruit'] };
    const plan = buildMenu(input);
    assert.equal(plan.ok, true, plan.message);
    assert.equal(plan.days.filter(d => d.isTreatDay).length, amount);
    for (const day of plan.days) {
      assert.equal(day.meals.length, 4);
      assert.equal(day.kcalLimit, 1650 + (day.isTreatDay ? 200 : 0));
      assert.ok(day.kcal <= day.kcalLimit);
      const marked = day.meals.filter(m => m.isTreatMeal);
      assert.equal(marked.length, day.isTreatDay ? 1 : 0);
      if (amount > 0) assert.equal(day.meals.filter(m => input.favoriteMealIds.includes(m.id)).length, day.isTreatDay ? 1 : 0);
      if (marked.length) assert.equal(marked[0].id, 'shakshuka');
      assert.equal(day.meals[3].type, 'snack');
      assert.equal(day.meals[3].snackKind, 'fruit');
      assert.equal(day.meals[3].servings, 1);
      assert.equal(day.kcal, day.meals.reduce((n, m) => n + m.kcal, 0));
      assert.equal(day.macros.protein, day.meals.reduce((n, m) => n + Math.round(10 * m.macros.protein), 0) / 10);
    }
    assert.ok(plan.totalCost <= setup.budget);
  }
});

test('days with no named favorite stay editable and respect nutrition, snack and budget settings', () => {
  const settings = { ...setup, adults: 1, children: 0, budget: 2800, kcalLimit: 1500,
    macroLimits: highProtein, favoriteMealIds: [], likes: ['shakshuka'], treatExtraKcal: 0 };
  for (const amount of [0, 2, 7]) {
    const week = buildMenu({ ...settings, treatDaysPerWeek: amount });
    assert.equal(week.ok, true, week.message);
    assert.deepEqual(week.favoriteMealIds, []);
    assert.equal(week.days.filter(day => day.isTreatDay).length, amount);
    assert.ok(week.totalCost <= settings.budget);
    for (const day of week.days) {
      assert.equal(day.meals.length, 3);
      assert.ok(day.meals.every(meal => !meal.isTreatMeal));
      assert.ok(day.kcal <= 1500 && day.macros.protein >= 160);
    }
  }
  const week = buildMenu({ ...setup, kcalLimit: 1500, treatDaysPerWeek: 2, treatExtraKcal: 100,
    favoriteMealIds: [], includeSnacks: true, snackKinds: [] });
  assert.equal(week.ok, true, week.message);
  assert.equal(week.days.filter(day => day.isTreatDay).length, 2);
  for (const day of week.days) {
    assert.equal(day.kcalLimit, day.isTreatDay ? 1600 : 1500);
    assert.ok(day.kcal <= day.kcalLimit);
    assert.equal(day.meals.filter(meal => meal.type === 'snack').length, 1);
  }
});

test('favorites filling every available slot are allowed daily but require alternatives on ordinary days', () => {
  const only = { ...setup, meals: ['breakfast'], favoriteMealIds: ['shakshuka'],
    dislikes: recipes.filter(r => r.id !== 'shakshuka').map(r => r.id) };
  assert.equal(buildMenu({ ...only, treatDaysPerWeek: 7 }).ok, true);
  assert.equal(buildMenu({ ...only, treatDaysPerWeek: 0 }).ok, true);
  const fail = buildMenu({ ...only, treatDaysPerWeek: 2 });
  assert.equal(fail.status, 'treat');
  assert.equal(fail.editStep, 9);
  assert.ok(fail.message);
});

test('favorite meals and snacks respect diet and minimal preparation', () => {
  const minimal = { ...setup, minimalCooking: true, includeSnacks: true, snackKinds: ['fruit'], maxCookMinutes: 10 };
  const plan = buildMenu(minimal);
  assert.equal(plan.ok, true, plan.message);
  assert.ok(plan.days.every(d => d.meals.every(m => recipes.find(r => r.id === m.id).minimalPrep && m.minutes <= 10)));
  const rejected = buildMenu({ ...minimal, treatDaysPerWeek: 1, favoriteMealIds: ['kuban-borscht'] });
  assert.equal(rejected.status, 'treat');
  assert.equal(rejected.editStep, 9);
  assert.equal(buildMenu({ ...setup, includeSnacks: true, snackKinds: ['nuts'], exclusions: ['Орехи'] }).status, 'snack');
  assert.equal(buildMenu({ ...setup, treatDaysPerWeek: 8 }).status, 'invalid');
});

test('catalog helpers and all seven snack kinds share planner exclusions', () => {
  assert.deepEqual(eligibleSnackKinds(setup).sort(), ['chocolate', 'cookies', 'dairy', 'fruit', 'icecream', 'nuts', 'salty']);
  const blocked = getExcludedProducts(['Лактоза', 'неизвестный продукт']);
  assert.ok(blocked.ids.includes('milk') && blocked.ids.includes('curd'));
  assert.deepEqual(blocked.unknown, ['неизвестный продукт']);
  assert.deepEqual(eligibleRecipes({ ...setup, exclusions: blocked.unknown }), []);
  const list = eligibleRecipes({ ...setup, exclusions: ['Лактоза'], minimalCooking: true, meals: ['dinner'], maxCookMinutes: 8 });
  assert.ok(list.length && list.every(r => !r.tags.includes('Лактоза') && r.meals.includes('dinner') && r.minimalPrep && r.minutes <= 8));
});

test('combined week minimum accounts for both day types and every snack', () => {
  const config = { ...setup, meals: ['dinner'], budget: 1, includeSnacks: true, snackKinds: ['salty'],
    treatDaysPerWeek: 2, favoriteMealIds: ['salmon-rice'], kcalLimit: 1000, treatExtraKcal: 100 };
  const fail = buildMenu(config);
  assert.equal(fail.status, 'budget');
  const filled = buildMenu({ ...config, budget: fail.minBudget });
  assert.ok(filled.ok && filled.totalCost <= fail.minBudget);
  const snackAmounts = new Map();
  for (const day of filled.days) {
    const snacks = day.meals.filter(meal => meal.snackKind === 'salty');
    assert.equal(snacks.length, 1);
    for (const part of snacks[0].ingredients) snackAmounts.set(part.id, (snackAmounts.get(part.id) || 0) + part.grams);
  }
  for (const [id, grams] of snackAmounts) {
    assert.ok(filled.shopping.find(part => part.id === id).grams >= grams);
  }
  assert.equal(filled.days.filter(day => day.isTreatDay).length, 2);
  assert.equal(buildMenu({ ...config, budget: fail.minBudget - 0.01 }).status, 'budget');
});

test('the reported 1500 kcal and 160 g minima generate seven full days without relaxing any bounds', () => {
  const plan = buildMenu({ ...setup, adults: 1, children: 0, budget: 2800, exclusions: ['Лактоза'],
    equipment: [...setup.equipment, 'Электрогриль'], kcalLimit: 1500, macroLimits: highProtein });
  assert.equal(plan.ok, true, plan.message);
  assert.equal(plan.days.length, 7);
  assert.ok(plan.totalCost <= 2800);
  assert.ok(!plan.shopping.some(item => ['milk', 'curd', 'feta', 'cheese'].includes(item.id)));
  const dishes = new Set();
  for (const day of plan.days) {
    assert.ok(day.kcal <= 1500);
    assert.ok(day.macros.protein >= 160 && day.macros.fat >= 1 && day.macros.carbs >= 1);
    assert.equal(day.meals.length, 3);
    for (const meal of day.meals) {
      dishes.add(meal.id);
      const base = recipes.find(r => r.id === meal.id);
      assert.ok(base && meal.minutes === base.minutes);
      for (const key of ['protein', 'fat', 'carbs']) {
        const units = meal.ingredients.reduce((sum, part) => {
          const original = base.ingredients.find(i => i.id === part.id);
          return sum + Math.round(part.grams / meal.servings) * Math.round(original.macrosPer100g[key] * 100);
        }, 0);
        assert.equal(meal.macros[key], Math.round(units / 1000) / 10);
      }
    }
  }
  assert.ok(dishes.size >= 10);
  assert.ok(plan.totalCost <= setup.budget);
});

test('infeasible nutrition offers a concrete feasible edit while preserving other household settings', () => {
  const input = { ...setup, kcalLimit: 1550, budget: 4200, macroLimits: { protein: { min: 500 }, fat: { max: 52 }, carbs: { min: 120 } },
    exclusions: ['Орехи'], dislikes: ['shakshuka'], maxCookMinutes: 45 };
  const original = JSON.stringify(input);
  const error = buildMenu(input);
  assert.equal(error.status, 'macros');
  assert.equal(JSON.stringify(input), original);
  const proposal = error.suggestion;
  assert.ok(proposal.changes.length > 0 && proposal.message);
  const applied = buildMenu({ ...input, macroLimits: proposal.macroLimits });
  assert.equal(applied.ok, true, applied.message);
  assert.ok(applied.totalCost <= input.budget);
  assert.ok(applied.days.every(d => d.kcal <= 1550 && d.meals.every(m => m.minutes <= 45 && m.id !== 'shakshuka')));
});

test('preparation time uses elapsed minutes to serving and kitchen errors identify their step', () => {
  assert.ok(recipes.every(r => Number.isSafeInteger(r.minutes) && r.minutes > 0));
  assert.ok(recipes.find(r => r.id === 'banana-oats').minutes >= 240);
  assert.equal(buildMenu({ ...setup, maxCookMinutes: 1 }).editStep, 8);
  assert.equal(buildMenu({ ...setup, maxCookMinutes: -1 }).status, 'invalid');
  assert.equal(buildMenu({ ...setup, maxCookMinutes: 0 }).maxCookMinutes, null);
  const short = buildMenu({ ...setup, maxCookMinutes: 25 });
  assert.equal(short.ok, true, short.message);
  assert.ok(short.days.every(d => d.meals.every(m => m.minutes <= 25)));
});

test('electric grill as the only appliance can serve hot meals across a complete week', () => {
  const options = { ...setup, equipment: ['Электрогриль'] };
  const plan = buildMenu(options);
  assert.equal(plan.ok, true);
  const dishes = plan.days.flatMap(d => d.meals).map(m => recipes.find(r => r.id === m.id));
  assert.ok(dishes.every(d => !d.equipment.length || d.equipment.includes('Электрогриль')));
  assert.ok(new Set(dishes.filter(d => d.equipment.includes('Электрогриль')).map(d => d.id)).size >= 6);
});

test('adapted recipe retains its food list and recomputes household quantities, kcal, macros and budget', () => {
  const base = recipes.find(d => d.id === 'chicken-buckwheat');
  const filter = { ...setup, meals: ['dinner'], dislikes: recipes.filter(d => d.id !== base.id).map(d => d.id),
    macroLimits: { protein: { min: base.macros.protein + 8 } } };
  const plan = buildMenu(filter);
  assert.equal(plan.ok, true, plan.message);
  const meal = plan.days[0].meals[0];
  assert.ok(meal.portionNote && meal.servings === 2.65);
  assert.deepEqual(meal.ingredients.map(i => i.id), base.ingredients.map(i => i.id));
  for (const part of meal.ingredients) {
    const grams = Math.round(part.grams / meal.servings);
    if (part.id === 'chicken') assert.ok(grams > 150 && grams <= 255);
    if (part.id === 'buckwheat') assert.ok(grams >= 45 && grams < 95);
    assert.equal(plan.shopping.find(r => r.id === part.id).grams, Math.round(part.grams * 100) * 7 / 100);
  }
  const one = plan.days[0];
  assert.equal(one.kcal, meal.kcal);
  assert.deepEqual(one.macros, meal.macros);
  const required = buildMenu({ ...filter, budget: 1 });
  assert.equal(required.status, 'budget');
  assert.equal(buildMenu({ ...filter, budget: required.minBudget }).ok, true);
});

test('when even unrestricted food is unaffordable the combined macro/budget proposal is attainable', () => {
  const input = { ...setup, budget: 1, meals: ['dinner'], maxCookMinutes: 35, macroLimits: { protein: { min: 999 }, carbs: { max: 0 } } };
  const result = buildMenu(input);
  assert.equal(result.status, 'macros');
  const { budget, macroLimits, changes } = result.suggestion;
  assert.ok(budget > input.budget && changes.length);
  const recovered = buildMenu({ ...input, budget, macroLimits });
  assert.equal(recovered.ok, true, recovered.message);
  assert.ok(recovered.totalCost <= budget);
});
