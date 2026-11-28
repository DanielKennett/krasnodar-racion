const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { recipes, eligibleRecipes, buildMenu } = require('../dist/menu.js');

const additions = recipes.filter(r => r.id.startsWith('kitchen-'));
const core = r => r.ingredients.filter(i => i.grams >= 25 && i.id !== 'oil').map(i => i.id).sort().join('|');
const foods = r => r.ingredients.map(i => i.id).filter(id => !['oil','garlic','dill','parsley','lemon'].includes(id)).sort().join('|');

test('a thousand or more recipes, with substantive new combinations and complete cards', () => {
  assert.ok(recipes.length >= 1000, recipes.length);
  assert.ok(additions.length >= 632);
  const known = new Set(recipes.filter(r => !r.id.startsWith('kitchen-')).map(core));
  const combinations = new Set(recipes.filter(r => !r.id.startsWith('kitchen-')).map(foods));
  for (const r of additions) {
    assert.ok(!known.has(core(r)), r.id);
    assert.ok(!combinations.has(foods(r)), r.id);
    known.add(core(r));
    combinations.add(foods(r));
    assert.ok(r.ingredients.length >= 3 && r.ingredients.every(i => i.name && Number.isFinite(i.grams) && i.grams > 0), r.id);
    assert.ok(r.method.split(/[.!?]\s+/).length >= 3, r.id);
    assert.ok(r.category && r.kcal > 0 && r.macros.protein >= 0, r.id);
  }
});

test('hot grill components are prepared separately from their cold accompaniments', () => {
  const {sessions} = require('../dist/grill-prep');
  const recipe = recipes.find(r => r.id === 'kitchen-open-grill-chicken-bean');
  const week = sessions([{day:'Понедельник', meals:[{...recipe, type:'lunch', servings:1}]}], 2,
    {equipment:['Электрогриль']});
  const meal = week[0].days[0].meals[0];
  assert.equal(meal.status, 'prepped');
  assert.deepEqual(meal.prepared.map(i=>i.id).sort(), ['chicken','oil']);
  assert.deepEqual(meal.fresh.map(i=>i.id).sort(), ['bean','bread','cucumber']);
});

test('the new recipes cover hot and cold options in every cooking time range', () => {
  for (const [low, high] of [[0,15],[15,30],[30,45],[45,60],[60,Infinity]]) {
    assert.ok(additions.filter(r => r.minutes > low && r.minutes <= high).length >= 12, String(low));
  }
  for (const tool of ['Электрогриль','Плита','Сковорода на плите','Духовка','Аэрогриль','Мультиварка','Микроволновка','Пароварка','Блендер']) {
    assert.ok(additions.some(r => r.equipment.includes(tool)), tool);
  }
  assert.ok(additions.filter(r => r.meals.includes('snack') && !r.equipment.length && r.minutes <= 15).length >= 15);
  const quick = eligibleRecipes({equipment:['Электрогриль'], maxCookMinutes:14, minimalCooking:true});
  assert.ok(quick.filter(r => r.id.startsWith('kitchen-') && r.equipment.includes('Электрогриль')).length >= 15);
  const favorite = quick.find(r => r.id.startsWith('kitchen-') && r.equipment.includes('Электрогриль'));
  const week = buildMenu({meals:['dinner'], equipment:['Электрогриль'], maxCookMinutes:14,
    favoriteMealIds:[favorite.id], treatDaysPerWeek:7});
  assert.equal(week.ok, true, week.message);
  assert.ok(week.days.every(d => d.meals[0].id === favorite.id));
});

test('the browser page and both workers load the same complete catalog as Node', () => {
  const dir = path.join(__dirname, '../dist');
  const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
  const contextFor = () => {
    const context = vm.createContext({});
    context.self = context;
    context.importScripts = (...files) => files.forEach(file => vm.runInContext(read(file), context, {filename:file}));
    return context;
  };
  const page = contextFor();
  const scripts = [...read('index.html').matchAll(/<script defer src="([^"]+)"/g)].map(m => m[1]);
  const dependencies = scripts.slice(0, scripts.indexOf('menu.js') + 1);
  page.importScripts(...dependencies);
  const expected = recipes.map(r => r.id);
  for (const script of ['page', 'plan-worker.js', 'protein-worker.js']) {
    const context = script === 'page' ? page : contextFor();
    if (script !== 'page') context.importScripts(script);
    assert.deepEqual(Array.from(context.MenuPlanner.recipes, r => r.id), expected);
  }
});
