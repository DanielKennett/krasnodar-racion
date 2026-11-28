const {test} = require('node:test');
const assert = require('node:assert/strict');
const model = require('../dist/receipt-week-model');
const food = require('../dist/receipt-week-food');
const store = require('../dist/receipt-store-model');

const week = model.create('cold');
const plan = model.evaluate(week);
test('replacing a product sends the new SKU quantity and portions, including insufficient stock', () => {
  const draft = quote(), tuna = draft.offers.naturalTunaCan;
  draft.offers.naturalTunaCan = {...tuna,sku:'new-fish',name:'Новый тунец',unitGrams:200,edibleGrams:160,stock:1};
  draft.offers.salad = {stock:0};
  const checked = store.evaluate(week,draft);
  const rows = store.shoppingRows(plan,checked,draft.offers);
  const fish = rows.find(row=>row.name==='Новый тунец');
  assert.ok(fish.missing && rows.some(row=>row.name===food.products.salad.name && row.missing));
  assert.ok(!rows.some(row=>row.name===tuna.name));
  assert.deepEqual(fish.pack,[Math.ceil(fish.portions.slice(2).reduce((a,b)=>a+b,0)/160),200]);
  assert.equal(fish.weight,fish.pack[0]*200);
});
// Synthetic observations solely for exercising the reconciliation calculations.
function quote() {
  const offers = {};
  for (const {id, units, costKop} of plan.basket.lines) {
    const p = food.products[id];
    offers[id] = {sku:id, name:p.name, unitGrams:p.unitGrams, edibleGrams:p.unitGrams * p.yieldRate,
      priceKop:costKop / units, stock:units, nutrients:p.nutrients.slice(), ready:true};
  }
  return {store:'Тестовый магазин', offers};
}
function checked(draft, changes = {}) {
  const result = store.evaluate(week, draft);
  const checkout = {feesKop:11800, totalKop:result.subtotalKop + 11800,
    discountKop:0, accepted:false, code:'', ...changes};
  return {...draft, checkout:store.checkoutFor(result, checkout)};
}

test('no estimate, default store fee or unconfirmed promo becomes an observed price', () => {
  const result = store.evaluate(week, {store:'Магазин', offers:{}});
  assert.equal(result.ok, false);
  assert.equal(result.totalKop, null);
  assert.equal(result.days[0].nutrients, null);
  assert.equal(store.exportText(result), '');
  const draft = quote();
  assert.equal(store.evaluate(week, checked(draft)).ok, true);
  const unaccepted = checked(draft, {discountKop:20000, code:'КОД', totalKop:259695});
  assert.equal(store.evaluate(week, unaccepted).ok, false);
});

test('an actual replacement changes package count, labels, daily nutrients and the exported shopping list', () => {
  const draft = quote();
  draft.offers.naturalTunaCan = {...draft.offers.naturalTunaCan, name:'Тунец на замену', sku:'T-200',
    unitGrams:210, edibleGrams:190, priceKop:14000, stock:2, nutrients:[90,28,1,0]};
  let result = store.evaluate(week, draft);
  const tuna = result.lines.find(line => line.sku === 'T-200');
  assert.equal(tuna.units, 3);
  assert.equal(tuna.costKop, 42000);
  assert.equal(result.stockOK, false);
  draft.offers.naturalTunaCan.stock = 3;
  result = store.evaluate(week, draft);
  assert.equal(result.days.length, 7);
  const tunaDay = plan.days.findIndex(d => d.meals.some(m => m.grams.naturalTunaCan));
  assert.ok(result.days[tunaDay].nutrients[1] > plan.days[tunaDay].nutrients[1]);
  const totalKop = result.subtotalKop + 11800 - 20000;
  const final = checked(draft, {totalKop, accepted:true, discountKop:20000, code:'КОД'});
  result = store.evaluate(week, final);
  assert.equal(result.ok, true, result.problems.join('; '));
  assert.equal(result.totalKop, totalKop);
  assert.match(store.exportText(result), /Тунец на замену.*T-200.*3 × 210 г/);
  assert.doesNotMatch(store.exportText(result), /Тунец Вкусные Консервы/);
  final.offers.naturalTunaCan.priceKop++;
  assert.equal(store.evaluate(week, final).totalKop, null);
});

test('stock, daily limits, heating and payment mismatch each block final export', () => {
  for (const change of [
    d => {d.offers.woops = null; delete d.offers.iwashiCan;},
    d => {d.offers.partnerLeanCurd.stock--;},
    d => {d.offers.partnerLeanCurd.nutrients = [250,4,18,3];},
    d => {d.offers.partnerLeanCurd.ready = false;},
    d => {d.offers.partnerLeanCurd.priceKop += 1000;}
  ]) {
    const draft = quote();
    change(draft);
    const result = store.evaluate(week, checked(draft));
    assert.equal(result.ok, false);
    assert.equal(store.exportText(result), '');
  }
  const mismatch = store.evaluate(week, checked(quote(), {totalKop:1}));
  assert.equal(mismatch.ok, false);
  assert.ok(mismatch.problems.some(s => s.includes('касс')));
});

test('shared SKUs are rounded and counted once, with one common stock limit and consistent facts', () => {
  const draft = quote();
  draft.offers.pinkSalmonCan = {...draft.offers.iwashiCan, stock:4};
  draft.offers.iwashiCan = {...draft.offers.pinkSalmonCan};
  let result = store.evaluate(week, draft);
  const shared = result.lines.find(l => l.sku === 'iwashiCan');
  assert.equal(shared.units, 5);
  assert.equal(shared.grams, 1215);
  assert.equal(result.stockOK, false);
  draft.offers.pinkSalmonCan.stock = 10;
  result = store.evaluate(week, draft);
  assert.ok(result.problems.some(s => s.includes('разные данные')));
});

test('a missing fish switches to an observed compatible SKU only when seven days, stock and price fit', () => {
  const draft = quote();
  draft.offers.tunaCan = {...draft.offers.naturalTunaCan, sku:'other-tuna', stock:20, priceKop:1000, nutrients:[100,24,1,0]};
  draft.offers.naturalTunaCan = {stock:0};
  draft.lastFeesKop = 11800;
  const match = store.replacement(week, draft, 'naturalTunaCan');
  assert.equal(match?.sku, 'other-tuna');
  const next = store.evaluate(week,{...draft,offers:{...draft.offers,naturalTunaCan:match}});
  assert.ok(next.stockOK && next.days.every(day => day.ok));
  assert.equal(next.totalKop, null);
  draft.offers.tunaCan.nutrients = [100,24,12,15];
  assert.equal(store.replacement(week,draft,'naturalTunaCan'), null);
  draft.offers.tunaCan.nutrients = [100,24,1,0];
  draft.offers.tunaCan.stock = 0;
  assert.equal(store.replacement(week,draft,'naturalTunaCan'), null);
  draft.offers.tunaCan.stock = 20;
  draft.lastFeesKop = 280000;
  assert.equal(store.replacement(week,draft,'naturalTunaCan'), null);
});
