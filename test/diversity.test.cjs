const test = require('node:test');
const assert = require('node:assert/strict');
const {buildMenu, recipes} = require('../dist/menu.js');
const retail = require('../dist/retail-shop.js');

// Relevant observed offers from Магнит Семейный, Московская, 142, 27 Nov 2026.
// Freeze them so future price refreshes don't change the regression case.
const offers = [
  ['3412070012','tomato',500,23999], ['9072651210','potato',2000,4199],
  ['9072651205','cabbage',3000,6599], ['9072651204','onion',700,4599],
  ['1445100176','carrot',1000,8999,7], ['3412080023','dill',50,6999,19],
  ['3062160105','garlic',100,6999,14], ['2400023187','apple',800,10439],
  ['9072651504','lemon',400,20999], ['1000146531','oat',400,5299,12],
  ['1000252272','bulgur',500,10999,2], ['1391400234','bread',380,6999,5],
  ['1000175566','pasta',450,9999,7], ['1342500003','lentil',450,19999,1],
  ['1000329800','chicken',450,30999,2], ['1000200904','pollock',400,34699,4],
  ['2400010295','oil',920,14499,1], ['1000233680','seeds',50,3999,9],
  ['1000048834','flatbread',300,7699,9], ['1000233462','chicken',1000,48499],
  ['1921259012','chicken',900,62900], ['1000076535','pollock',300,54999],
  ['1000239562','pollock',600,36799,3], ['1000574325','pollock',300,23999,3],
  ['3284010204','oat',400,1999,9], ['3060830554','bean',240,13999,33],
  ['1000299642','pasta',450,6499,21]
].map(([id,ingredientId,weight,priceKop,stockPacks]) => stockPacks
  ? {id,ingredientId,unit:'pack',gramsPerPack:weight,priceKop,stockPacks,available:true}
  : {id,ingredientId,unit:'kg',stepGrams:weight,priceKop,available:true});

const input = {adults:1, meals:['breakfast','lunch','dinner'], equipment:['Плита','Духовка','Микроволновка','Электрогриль'],
  exclusions:['Лактоза'], maxCookMinutes:15, budget:2800, kcalLimit:1500,
  macroLimits:{protein:{min:160},fat:{min:1},carbs:{min:1}}, retailProducts:offers};

test('the lactose-free 15-minute week rotates distinct dishes within the whole-pack budget', () => {
  const week = buildMenu(input);
  assert.ok(week.ok);
  const meals = week.days.flatMap(d => d.meals);
  const cost = retail.quote(week.shopping, offers).totalKop;
  assert.ok(cost > 0 && cost <= 280000, String(cost));
  assert.ok(week.days.every(d => d.kcal <= 1500 && d.macros.protein >= 160));
  assert.ok(meals.every(m => m.minutes <= 15 && !recipes.find(r => r.id === m.id).tags.includes('Лактоза')));
  assert.ok(new Set(meals.map(m => m.id)).size >= 10, meals.map(m => m.id).join(' '));
  assert.ok(week.days.every(d => new Set(d.meals.map(m => m.id)).size === d.meals.length));
});

test('changing the week rotates meals and the same date reproduces the same plan', () => {
  const dated = {...input, weekStart:'2026-11-23', budget:6000, kcalLimit:1900, macroLimits:{protein:{min:90}}};
  const ids = options => buildMenu(options).days.flatMap(day => day.meals.map(meal => meal.id));
  const current = ids(dated);
  assert.equal(new Set(current).size, 21);
  assert.deepEqual(ids(dated),current);
  assert.notDeepEqual(ids({...dated,weekStart:'2026-11-30'}),current);
});

test('pantry grams can cover a week of a recipe even when the branch lacks its ingredients', () => {
  const id = 'savory-chicken-oats';
  const input = {meals:['breakfast'],equipment:['Плита'],budget:0,retailProducts:[],
    retailPantry:{chicken:1435,oat:280,carrot:315},dislikes:recipes.filter(r => r.id !== id).map(r => r.id)};
  const result = buildMenu(input);
  assert.ok(result.ok);
  assert.equal(retail.withPantry(input.retailPantry).quote(result.shopping,[]).totalKop,0);
  assert.ok(result.days.every(d => d.meals[0].id === id));
});

const limitedMenu = (ids, options = {}) => buildMenu({
  meals:['breakfast'], includeSnacks:true, equipment:['Плита'], budget:3000,
  dislikes:recipes.filter(r=>!ids.includes(r.id)).map(r=>r.id), ...options
});

test('prior-week dishes leave every ordinary slot, including snacks, while a chosen treat stays scheduled', () => {
  const ids = ['shakshuka','apple-oats','banana-oats','snack-apple-fan','snack-cookie-apple'];
  const week = limitedMenu(ids,{previousDishIds:['shakshuka','banana-oats','snack-apple-fan'],
    treatDaysPerWeek:1,favoriteMealIds:['shakshuka']});
  assert.ok(week.ok);
  assert.equal(week.days.filter(d=>d.isTreatDay).length,1);
  for (const d of week.days) assert.deepEqual(d.meals.map(m=>m.id),
    [d.isTreatDay ? 'shakshuka' : 'apple-oats','snack-cookie-apple']);
});

test('when one slot must repeat, other ordinary slots still use alternatives', () => {
  const week = limitedMenu(['apple-oats','banana-oats','snack-apple-fan'],{
    previousDishIds:['banana-oats','snack-apple-fan']});
  assert.ok(week.ok);
  for (const day of week.days) assert.deepEqual(day.meals.map(m=>m.id),['apple-oats','snack-apple-fan']);
});

test('previous dishes remain available when only their purchased packs can meet the budget and protein floor', () => {
  const dish = 'savory-chicken-oats';
  const options = {meals:['breakfast'],equipment:['Плита'],budget:0,retailProducts:[],kcalLimit:650,
    macroLimits:{protein:{min:40}},retailPantry:{chicken:1435,oat:280,carrot:315},
    previousDishIds:[dish],dislikes:recipes.filter(r=>r.id!==dish && r.id!=='apple-oats').map(r=>r.id)};
  const week = buildMenu(options);
  assert.ok(week.ok);
  assert.equal(week.retailQuote.totalKop,0);
  assert.ok(week.days.every(d=>d.meals[0].id===dish && d.macros.protein>=40 && d.kcal<=650));
});
