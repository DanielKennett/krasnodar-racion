const test = require('node:test');
const assert = require('node:assert/strict');
const treats = require('../dist/store-treats');
const shelf = require('../dist/snack-shelf');
const food = require('../dist/receipt-week-food');
const week = require('../dist/receipt-week-model');
const magnitSeeds = require('../retail-data/magnit-seeds.json');

test('chain dessert labels are searchable without claiming a branch offer', () => {
  const catalog = {store:'five', branch:'E427', products:[]};
  const sweets = treats.products(catalog);
  assert.ok(sweets.length >= 20);
  const pastila = sweets.find(p => p.id === '3955802');
  assert.ok(treats.matches(pastila, 'пастила ванили'));
  assert.deepEqual([pastila.gramsPerPack, shelf.portion(pastila)], [180, 25]);
  assert.deepEqual(treats.dose(pastila, 25), {kcal:85, macros:{protein:0.1, fat:0, carbs:21}});
  assert.equal(pastila.priceKop, null);
  assert.equal(pastila.available, null);
  assert.equal(pastila.chainOnly, true);
  const state = {stores:['Пятёрочка'], retailBranch:'E427', diet:'all', exclusions:[]};
  assert.equal(shelf.options(catalog, state).length, 0);
  assert.deepEqual(shelf.options(catalog, state, {'ready:3955802':20}).map(s => [s.grams,s.priceKop]), [[20,null]]);
});

test('weekly portions have separate pack weights, dated prices and a selectable cold snack', () => {
  const options = Object.values(food.recipes).filter(r => r.slot === 'snack' && r.sweetSku);
  assert.ok(options.length >= 20);
  for (const recipe of options) {
    assert.ok(recipe.coldReady);
    const [[id,g]] = Object.entries(recipe.grams);
    const p = food.products[id];
    assert.ok(p.readyToEat && p.estimated && p.priceKop > 0 && g <= p.unitGrams);
    assert.ok(new URL(p.sourceUrl).pathname.endsWith('--' + recipe.sweetSku + '/'));
    assert.ok(p.sourceDate && p.nutrients.length === 4);
  }
  const original = week.create('original');
  const barni = options.find(r => r.sweetSku === '3214122');
  const id = Object.keys(food.recipes).find(key => food.recipes[key] === barni);
  assert.ok(original.slots.some((_, day) => week.preview(original, day, 3, id).ok));
});

test('Magnit keeps tracking small dessert servings and the favorite bar across stock updates', () => {
  const byId = new Map(magnitSeeds.map(seed => [seed.path.split('/product/')[1].split('-')[0], seed]));
  assert.ok(byId.has('1000085322'));
  for (const [id, kind, pack, grams] of [
    ['1000324050','gummies',30,15], ['1000070202','chocolate',80,20],
    ['3071860033','dairy',125,100], ['1000188516','cookies',38,19]
  ]) {
    const seed = byId.get(id);
    assert.equal(seed?.snackKind, kind);
    assert.equal(shelf.portion({...seed, gramsPerPack:pack}), grams);
  }
});

test('a cold dessert can be funded by an explicitly chosen second lunch change', () => {
  const state = week.create('cold'), before = week.evaluate(state), id = 'sweet-4371953';
  assert.equal(week.preview(state,6,3,id).ok, false);
  const plan = week.preview(state,6,3,id,{changeLunch:true});
  assert.equal(plan.ok, true);
  assert.equal(plan.state.slots[6][3], id);
  assert.ok(plan.changes.some(change => change.day === 1 && change.slot === 1 && change.after.id !== change.before.id));
  assert.ok(plan.changes.some(change => change.day === 6 && change.slot === 3));
  assert.deepEqual(plan.week.days[6].meals[3].nutrients, [108,1.4,6.4,11.2]);
  assert.equal(plan.week.basket.lines.find(l => l.id === id).boughtGrams,75);
  assert.equal(plan.week.basket.lines.find(l => l.id === 'salad').grams,180);
  assert.ok(plan.week.basket.totalKop <= 280000);
  assert.ok(plan.week.days.every(day => day.nutrients[0] <= 1500 && day.nutrients[1] >= 160));
  assert.deepEqual(week.restore(plan.state), plan.state);
  assert.deepEqual(week.evaluate(state), before);
});
