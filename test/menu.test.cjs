const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildMenu, recipes, tasteOptions } = require('../dist/menu.js');

const household = {
  adults: 2, children: 1, meals: ['breakfast', 'lunch', 'dinner'], shared: ['dinner'],
  budget: 6000, kcalLimit: null, diet: 'all', equipment: ['Плита', 'Духовка', 'Блендер'],
  exclusions: [], likes: [], dislikes: [], stores: ['Магнит']
};
const generate = changes => buildMenu({ ...household, ...changes });

test('seven days of full recipes; household grams reconcile with the shopping list', () => {
  const plan = generate({});
  assert.equal(plan.ok, true);
  assert.equal(plan.days.length, 7);
  const weights = new Map();
  const served = new Set();
  for (const day of plan.days) {
    assert.deepEqual(day.meals.map(meal => meal.type), household.meals);
    assert.equal(day.kcal, day.meals.reduce((sum, meal) => sum + meal.kcal, 0));
    for (const meal of day.meals) {
      const recipe = recipes.find(r => r.id === meal.id);
      served.add(recipe.id);
      assert.equal(meal.kcal, recipe.kcal);
      assert.equal(meal.servings, meal.type === 'dinner' ? 2.65 : 1);
      for (const row of meal.ingredients) {
        const raw = recipe.ingredients.find(i => i.id === row.id);
        assert.equal(row.grams, Math.round(raw.grams * meal.servings * 100) / 100);
        weights.set(row.id, (weights.get(row.id) || 0) + Math.round(row.grams * 100));
      }
    }
  }
  assert.ok(served.size >= 15);
  assert.equal(plan.shopping.length, weights.size);
  for (const row of plan.shopping) assert.equal(row.grams, weights.get(row.id) / 100);
  const kopecks = list => list.reduce((sum, row) => sum + Math.round(row.cost * 100), 0);
  assert.equal(kopecks(plan.shopping), Math.round(plan.totalCost * 100));
  assert.equal(kopecks(plan.days), Math.round(plan.totalCost * 100));
  assert.ok(plan.totalCost <= household.budget);
});

test('optional cap applies independently to every day and never shrinks portions', () => {
  const result = generate({ kcalLimit: 1450 });
  assert.equal(result.ok, true);
  for (const day of result.days) {
    assert.ok(day.kcal <= 1450);
    for (const meal of day.meals) assert.equal(meal.kcal, recipes.find(r => r.id === meal.id).kcal);
  }
  assert.equal(generate({ kcalLimit: 500 }).status, 'calories');
  const single = generate({ meals: ['dinner'], kcalLimit: 600 });
  assert.equal(single.ok, true);
  assert.ok(single.days.every(d => d.kcal <= 600 && d.meals.length === 1));
  assert.equal(generate({ kcalLimit: '' }).kcalLimit, null);
});

test('budget feasibility uses complete week, including household portions and calorie cap', () => {
  const tight = { budget: 5, kcalLimit: 1450 };
  const blocked = generate(tight);
  assert.equal(blocked.status, 'budget');
  assert.ok(blocked.minBudget > tight.budget);
  const affordable = generate({ ...tight, budget: blocked.minBudget });
  assert.equal(affordable.ok, true);
  assert.ok(affordable.totalCost <= blocked.minBudget);
  assert.ok(affordable.days.every(day => day.kcal <= tight.kcalLimit));
  assert.ok(generate({ ...tight, adults: 4, children: 3 }).minBudget > blocked.minBudget);
});

test('an affordable omnivore week rotates meat or fish into shared dinners', () => {
  const dinners = generate({}).days.map(day => day.meals.find(meal => meal.type === 'dinner'));
  assert.ok(dinners.some(meal => ['all', 'fish'].includes(recipes.find(r => r.id === meal.id).diet)));
});

test('a grill pan alone is not a heat source', () => {
  const plan = generate({ equipment: ['Сковорода-гриль'], likes: ['shakshuka'] });
  assert.equal(plan.ok, true);
  for (const meal of plan.days.flatMap(day => day.meals)) {
    assert.equal(recipes.find(r => r.id === meal.id).equipment.length, 0);
  }
});

test('known exclusions, custom ingredient names, equipment and disliked dishes are enforced', () => {
  const prefs = { diet: 'vegan', exclusions: ['Глютен', 'Лук', 'Помидоры'], equipment: ['Мультиварка'],
    likes: ['lentil-soup'], dislikes: ['lentil-soup'] };
  const result = generate(prefs);
  assert.equal(result.ok, true);
  for (const meal of result.days.flatMap(d => d.meals)) {
    const recipe = recipes.find(r => r.id === meal.id);
    assert.equal(recipe.diet, 'vegan');
    assert.ok(!recipe.tags.includes('Глютен'));
    assert.ok(!recipe.tags.includes('Лук'));
    assert.ok(!recipe.ingredients.some(i => i.id === 'tomato'));
    assert.notEqual(recipe.id, 'lentil-soup');
    assert.ok(!recipe.equipment.length || recipe.equipment.includes('Мультиварка'));
  }
  assert.equal(generate({ exclusions: ['непроверяемый компонент'] }).status, 'filters');
  assert.equal(generate({ dislikes: recipes.map(r => r.id) }).status, 'filters');
});

test('actionable failures link back to the relevant setting', () => {
  for (const [input, step] of [
    [{ adults: 0 }, 1], [{ meals: [] }, 2], [{ budget: -1 }, 3], [{ budget: 1 }, 3],
    [{ kcalLimit: -20 }, 4], [{ kcalLimit: 500 }, 4], [{ diet: 'unknown' }, 5],
    [{ exclusions: ['незнакомый ингредиент'] }, 7]
  ]) assert.equal(generate(input).editStep, step);
});

test('taste cards use catalog IDs, and a liked compatible meal appears in the menu', () => {
  assert.deepEqual(tasteOptions('vegan').map(r => r.id).sort(),
    ['hummus', 'lentil-soup', 'ratatouille', 'tabbouleh']);
  for (const card of tasteOptions('all')) assert.ok(recipes.some(r => r.id === card.id));
  const plan = generate({ likes: ['salmon-rice'] });
  assert.ok(plan.days.some(day => day.meals.some(meal => meal.id === 'salmon-rice')));
});

const nutrients = ['protein', 'fat', 'carbs'];
const absentLimits = Object.fromEntries(nutrients.map(key => [key, { min: null, max: null }]));

test('all recipe, meal and day macros reconcile on one adult portion to a tenth of a gram', () => {
  for (const recipe of recipes) {
    for (const key of nutrients) {
      const units = recipe.ingredients.reduce((sum, part) =>
        sum + part.grams * Math.round(part.macrosPer100g[key] * 100), 0);
      assert.equal(recipe.macros[key], Math.round(units / 1000) / 10);
    }
  }
  const result = generate({ shared: household.meals, adults: 4 });
  assert.deepEqual(result.macroLimits, absentLimits);
  for (const day of result.days) {
    for (const meal of day.meals) {
      assert.deepEqual(meal.macros, recipes.find(r => r.id === meal.id).macros);
      assert.ok(meal.servings > 1);
    }
    for (const key of nutrients) {
      const total = day.meals.reduce((sum, meal) => sum + Math.round(meal.macros[key] * 10), 0);
      assert.equal(day.macros[key], total / 10);
    }
  }
});

test('legacy states, empty endpoints, zero and individual lower/upper decimal endpoints', () => {
  const original = generate({});
  for (const value of [null, {}, { protein: null, fat: { min: '', max: ' ' } }]) {
    const plan = generate({ macroLimits: value });
    assert.deepEqual(plan.days, original.days);
    assert.deepEqual(plan.macroLimits, absentLimits);
  }
  const one = recipes.find(r => r.id === 'shakshuka');
  const only = { meals: ['breakfast'], dislikes: recipes.filter(r => r !== one).map(r => r.id) };
  for (const key of nutrients) {
    const grams = one.macros[key];
    for (const limits of [{ min: grams }, { max: grams }, { min: grams, max: grams }, { min: 0, max: String(grams).replace('.', ',') }]) {
      const plan = generate({ ...only, macroLimits: { [key]: limits } });
      assert.equal(plan.ok, true);
      assert.equal(plan.macroLimits[key].min, limits.min ?? null);
      assert.equal(plan.macroLimits[key].max, limits.max == null ? null : grams);
      assert.ok(plan.days.every(day => day.macros[key] === grams));
    }
    for (const limits of [{ min: (Math.round(grams * 10) + 1) / 10 }, { max: (Math.round(grams * 10) - 1) / 10 }, { max: 0 }]) {
      const result = generate({ ...only, macroLimits: { [key]: limits } });
      assert.equal(result.status, 'macros');
      assert.equal(result.editStep, 4);
      assert.ok(result.message);
    }
  }
});

test('a feasible budget recovery under simultaneous calories and all macro ranges', () => {
  const limits = { protein: { min: 70, max: 100 }, fat: { min: 30, max: 65 }, carbs: { min: 115, max: 220 } };
  const options = { budget: 1, kcalLimit: 1600, macroLimits: limits, exclusions: ['Орехи'], dislikes: ['shakshuka'] };
  const refused = generate(options);
  assert.equal(refused.status, 'budget');
  const result = generate({ ...options, budget: refused.minBudget });
  assert.equal(result.ok, true);
  assert.ok(result.totalCost <= refused.minBudget);
  for (const day of result.days) {
    assert.ok(day.kcal <= options.kcalLimit);
    for (const key of nutrients) {
      assert.ok(day.macros[key] >= limits[key].min && day.macros[key] <= limits[key].max);
    }
    assert.ok(day.meals.every(meal => meal.id !== 'shakshuka'));
  }
  assert.ok(!result.shopping.some(row => row.id === 'walnut'));
});

test('invalid macro input and impossible ranges identify the limits step', () => {
  const malformed = [[], false, { protein: 10 }, { fat: { min: -1 } }, { carbs: { max: Infinity } },
    { fat: { min: 15, max: 5 } }, { protein: { min: 'abc' } }, { carbs: { max: false } }, { carbs: { min: '12,35' } }];
  for (const macroLimits of malformed) {
    const result = generate({ macroLimits });
    assert.equal(result.status, 'invalid');
    assert.equal(result.editStep, 4);
  }
  assert.equal(generate({ macroLimits: { protein: { min: 1000 } } }).status, 'macros');
});

test('individually feasible thresholds can still be incompatible with each other or a calorie cap', () => {
  const choices = ['apple-oats', 'curd-pear'];
  const base = { meals: ['breakfast'], dislikes: recipes.filter(r => !choices.includes(r.id)).map(r => r.id) };
  const a = recipes.find(r => r.id === choices[0]);
  const b = recipes.find(r => r.id === choices[1]);
  assert.deepEqual(a.macros, { protein: 13.3, fat: 14.1, carbs: 58.3 });
  assert.deepEqual(b.macros, { protein: 33.9, fat: 22.7, carbs: 29.4 });
  const protein = { min: b.macros.protein };
  const fat = { max: a.macros.fat };
  assert.equal(generate({ ...base, macroLimits: { protein } }).ok, true);
  assert.equal(generate({ ...base, macroLimits: { fat } }).ok, true);
  assert.equal(generate({ ...base, macroLimits: { protein, fat } }).status, 'macros');
  assert.equal(generate({ ...base, kcalLimit: a.kcal, macroLimits: { protein } }).status, 'macros');
  assert.equal(generate({ ...base, kcalLimit: b.kcal, macroLimits: { protein } }).ok, true);
});
