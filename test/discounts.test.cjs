const test = require('node:test');
const assert = require('node:assert/strict');
const retail = require('../dist/retail-shop.js');
const pack = {id:'a',ingredientId:'grain',unit:'pack',gramsPerPack:100,available:true,priceKop:10000};
const rows = grams => [{id:'grain',grams}];
const promotion = (kind, extra={}) => ({kind,regularPriceKop:10000,salePriceKop:6000,...extra});
test('whole packs record regular and public discounted cost, expiration restores regular price', () => {
  const p = {...pack,priceKop:6000,promotion:promotion('public',{validUntil:'2026-12-05'})};
  const q = retail.quote(rows(150),[p],{},[],{},{at:'2026-12-05T20:59:59Z'});
  assert.equal(q.totalKop,12000);
  assert.equal(q.regularSubtotalKop,20000);
  assert.equal(q.savingsKop,8000);
  assert.equal(q.lines[0].unitPriceKop,6000);
  assert.equal(retail.quote(rows(150),[p],{},[],{},{at:'2026-12-05T21:00:00Z'}).totalKop,20000);
});
test('card and minimum quantities apply to the whole SKU including extras, independently by store', () => {
  const p = {...pack,promotion:promotion('card-quantity',{minPacks:3})};
  const alternate = {...pack,id:'b',priceKop:7500};
  assert.equal(retail.quote(rows(150),[p,alternate],{a:1}).totalKop,25000);
  const q = retail.quote(rows(150),[p,alternate],{a:1},[],{},{hasCard:true});
  assert.equal(q.totalKop,18000);
  assert.equal(q.lines[0].savingsKop,12000);
  assert.equal(retail.quote(rows(100),[p],{a:1},[],{},{hasCard:true}).totalKop,20000);
  assert.equal(retail.pricing({stores:['Магнит'],retailCards:{five:true}}).hasCard,false);
});
test('mixed SKUs can qualify one SKU for a discount while respecting stock', () => {
  const p = {...pack,stockPacks:2,promotion:promotion('quantity',{minPacks:2})};
  const alt = {...pack,id:'b',priceKop:7500};
  assert.equal(retail.quote(rows(290),[p,alt]).totalKop,19500);
  assert.equal(retail.quote(rows(200),[p,alt],{a:1}).totalKop,19500);
});
test('the physical packs selected for a threshold are retained when the other SKU supplies enough grams', () => {
  const a = {...pack,gramsPerPack:50.5,priceKop:2099,promotion:{kind:'card-quantity',regularPriceKop:2099,salePriceKop:1049,minPacks:2}};
  const b = {...pack,id:'b',gramsPerPack:80,priceKop:2126,promotion:{kind:'quantity',regularPriceKop:2126,salePriceKop:1063,minPacks:3}};
  const q = retail.quote(rows(223),[a,b],{a:1},[],{},{hasCard:true});
  assert.equal(q.totalKop,5287);
  assert.equal(q.lines.find(line => line.product.id === 'a').quantity,2);
  assert.equal(q.lines.find(line => line.product.id === 'b').quantity,3);
  assert.equal(q.lines.reduce((sum,line) => sum + line.grams,0),223);
});
test('manual offer requires a real base price and sufficient quantity, editing clears old offers', () => {
  global.dispatchEvent = () => {};
  const state={stores:['Магнит']};
  assert.equal(retail.setManual(state,'grain','Крупа','pack',100,10000,{},promotion('public')),true);
  assert.equal(retail.manualRows(state)[0].priceKop,6000);
  assert.equal(retail.setManual(state,'grain','Крупа','pack',100,5000,{},promotion('card')),false);
  assert.equal(retail.setManual(state,'grain','Крупа','pack',100,10000,{},promotion('quantity',{minPacks:1})),false);
  assert.equal(retail.setManual(state,'grain','Крупа','pack',100,9000,retail.manualRows(state)[0]),true);
  assert.equal(retail.manualRows(state)[0].promotion,undefined);
});
test('ready SKU overrides preserve two offers for the same recipe ingredient and allow independent removal', () => {
  global.dispatchEvent = () => {};
  const state = {stores:['Пятёрочка']};
  for (const id of ['pilaf-1','pilaf-2']) {
    assert.ok(retail.setManual(state,'readyPilaf',id,'pack',200,10000,{id,readyConfirmed:true},
      promotion('card-quantity',{minPacks:2}),'ready-sku-' + id));
  }
  assert.deepEqual(retail.manualRows(state).map(p => p.id),['pilaf-1','pilaf-2']);
  retail.removeManual(state,'pilaf-1');
  assert.deepEqual(retail.manualRows(state).map(p => p.id),['pilaf-2']);
});
