const test = require('node:test');
const assert = require('node:assert/strict');
const food = require('../dist/receipt-week-food');
const model = require('../dist/receipt-week-model');
const ready = require('../dist/no-cook-products');
const slots = ['breakfast','lunch','dinner','snack'];

test('published recipes link to individual originals and map complete portions to real products', () => {
  assert.ok(food.published.length >= 48);
  for (const key of ['url','id']) assert.equal(new Set(food.published.map(r => r[key])).size, food.published.length);
  assert.ok(food.published.filter(r => r.portion).length >= 21);
  for (const r of food.published) {
    for (const key of ['name','author','publisher','yieldText','method']) assert.ok(r[key]?.trim(), r.id);
    assert.ok(r.minutes > 0 && slots.includes(r.slot) && r.ingredients.length, r.id);
    assert.equal(new URL(r.url).protocol, 'https:');
    if (!r.portion) {
      assert.equal(food.recipes[r.id], undefined);
      continue;
    }
    assert.deepEqual(food.recipes[r.id].grams, r.portion);
    for (const [id,g] of Object.entries(r.portion)) assert.ok(food.products[id]?.priceKop > 0 && Number.isFinite(g) && g > 0, r.id + '/' + id);
  }
});

test('swapping to sourced poached chicken keeps its proportions and avoids cooking it twice', () => {
  const state = model.create('original');
  const dish = food.published.find(r => r.id === 'pub-poached-chicken');
  const slot = slots.indexOf(dish.slot);
  const day = state.slots.findIndex((_, i) => model.preview(state,i,slot,dish.id).ok);
  assert.ok(day >= 0);
  const result = model.preview(state,day,slot,dish.id);
  assert.deepEqual(result.week.days[day].meals[slot].grams, dish.portion);
  const group = result.week.prep.find(g => g.lastDay >= day);
  assert.ok(Math.abs(group.grams.chicken - group.batchGrams.chicken - dish.portion.chicken) < 1e-7);
  const changed = structuredClone(result.state);
  changed.adjustments[day + '.' + slot] = {chicken:90};
  assert.equal(model.restore(changed), null);
});

test('a cold week enforces daily macros, whole packs, explicit budget and no heat after a swap or reload', () => {
  const seed = model.create('cold'), plan = model.evaluate(seed), {basket} = plan;
  assert.equal(plan.days.length, 7);
  assert.ok(new Set(seed.slots.flat().map(id => food.recipes[id].name)).size >= 20);
  for (const day of plan.days) {
    assert.ok(day.nutrients[0] <= 1500 && day.nutrients[1] >= 160, day.nutrients);
    assert.deepEqual(day.meals.map(m => m.slot), slots);
    assert.ok(day.meals.every(m => m.coldReady && m.minutes > 0 && m.minutes <= 5));
    for (const m of day.meals) assert.ok(!['chicken','egg','lentil','fish','pea'].some(id => id in m.grams), m.name);
  }
  assert.ok(basket.lines.some(l => l.id === 'salad') && basket.lines.some(l => l.id === 'snickers'));
  assert.equal(basket.totalKop, basket.feesKop + basket.lines.reduce((sum,l) => sum + l.costKop, 0));
  for (const l of basket.lines) {
    const p = food.products[l.id];
    assert.equal(l.units, Math.ceil(+(l.grams / (p.unitGrams * p.yieldRate)).toFixed(8)), l.id);
    const price = p.quantityOffer && l.units >= p.quantityOffer.minUnits ? p.quantityOffer.unitKop : p.priceKop;
    assert.equal(l.costKop, Math.round(l.units * price));
  }
  assert.ok(plan.ok && basket.totalKop <= 280000, plan.reason);
  assert.deepEqual(model.restore(seed), seed);
  const hot = model.create('varied').slots[0][1];
  assert.equal(model.preview(seed,0,1,hot).ok,false);
  const invalid = structuredClone(seed);
  invalid.slots[0][1] = hot;
  assert.equal(model.restore(invalid),null);
});

test('each cold meal has a different no-heat replacement within the same weekly budget', () => {
  const state = model.create('cold');
  for (const [day, ids] of state.slots.entries()) {
    ids.forEach((id, slot) => {
      assert.ok(Object.entries(food.recipes).some(([key, r]) => key !== id && r.name !== food.recipes[id].name &&
        r.slot === slots[slot] && r.coldReady && model.preview(state,day,slot,key).ok), 'Day ' + (day+1) + ', ' + id);
    });
  }
});

test('the shelf distinguishes drained weights and includes only ready sausages', () => {
  assert.ok(Object.keys(ready).length >= 15);
  assert.equal(food.products.salad.readyToEat, true);
  assert.equal(food.products.chicken.readyToEat, undefined);
  assert.deepEqual([ready.greenPeaCan.unitGrams,ready.greenPeaCan.drainedGrams], [400,245]);
  for (const p of Object.values(ready)) {
    assert.ok(p.readyToEat && p.estimated && p.servingNote);
    assert.equal(new URL(p.nutritionUrl).protocol, 'https:');
    assert.equal(new URL(p.sourceUrl).protocol, 'https:');
  }
  for (const p of [ready.readySausageChicken,ready.readySausageTurkey]) {
    assert.equal(p.unitGrams * p.nutrients[1] / 100, 31.5);
    assert.match(p.servingNote, /Варёные/);
  }
});
