const test = require('node:test');
const assert = require('node:assert/strict');
const retail = require('../dist/retail-shop.js');
const {buildMenu,recipes} = require('../dist/menu.js');
const pack = {id:'r1',ingredientId:'rice',name:'Рис 600 г',unit:'pack',gramsPerPack:600,priceKop:12345,available:true};
const bulk = {id:'a1',ingredientId:'apple',name:'Яблоки',unit:'kg',stepGrams:100,priceKop:9990,available:true};
test('weekly gram demand is merged before choosing and paying for whole packages', () => {
  const q = retail.quote([{id:'rice',grams:400},{id:'rice',grams:150}], [pack,{...pack,id:'r2',gramsPerPack:400,priceKop:8500}],{r1:1});
  assert.equal(q.lines.length,1);
  assert.equal(q.lines[0].quantity,2);
  assert.equal(q.totalKop,24690);
});
test('weight increments, extras, already bought and missing prices have separate totals', () => {
  const inputs = [{id:'apple',grams:150},{id:'rice',name:'Рис',grams:100}];
  const q = retail.quote(inputs,[bulk,{...pack,available:false}],{a1:100});
  assert.equal(q.lines[0].quantity,300);
  assert.equal(q.subtotalKop,2997);
  assert.equal(q.totalKop,null);
  assert.deepEqual(q.missing.map(row=>row.id),['rice']);
  assert.equal(retail.quote(inputs,[bulk],{a1:100},['apple','rice']).totalKop,999);
  assert.equal(retail.quote([],[],{gone:1}).totalKop,null);
});
test('different package sizes can combine on the same weekly list', () => {
  const small = {...pack,id:'small',gramsPerPack:450,priceKop:30999};
  const large = {...pack,id:'large',unit:'kg',stepGrams:1000,priceKop:48499};
  const q = retail.quote([{id:'rice',grams:4095}],[large,small]);
  assert.equal(q.totalKop,4 * 48499 + 30999);
  assert.equal(q.lines.reduce((total,line)=>total + line.grams,0),4095);
});
test('a sold-out SKU can only use grams still at home and is never quoted at its old price', () => {
  const p={...pack,available:false,readyConfirmed:true};
  const inventory={'ready:r1':100};
  const need={id:'ready:r1',sku:'r1',name:p.name,grams:120,readyProduct:p};
  const q=retail.quote([need],[p],{r1:1},[],inventory);
  assert.equal(q.lines.length,0);
  assert.equal(q.used[0].grams,100);
  assert.equal(q.missing[0].grams,20);
  assert.equal(q.missing[0].estimate,null);
  assert.equal(q.missing[0].unavailable,true);
  assert.equal(q.totalKop,null);
  assert.equal(retail.stockIssue(p,60,inventory,40),'');
  assert.ok(retail.stockIssue(p,60,inventory,41));
  assert.ok(retail.stockIssue({...pack,stockPacks:0},1));
  assert.equal(retail.stockIssue({...pack,available:null},1),'');
});
test('branch catalog keeps source stock when a prior manual price overrides the same SKU and removes stale extras',async t=>{
  const scope={store:'five',branch:'test-stock'};
  const source={...pack,available:false};
  const state={stores:['Пятёрочка'],retailBranch:scope.branch,
    retailExtras:{'five/test-stock':{r1:2}},retailPrices:{'five/test-stock':{saved:{...pack,available:null,manual:true,readyConfirmed:true}}}};
  t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({...scope,products:[source]})}));
  global.location={protocol:'http:',hostname:'localhost',port:'4175'};
  global.dispatchEvent=()=>{};
  const data=await retail.catalog(state);
  assert.equal(data.products.find(p=>p.id==='r1').available,false);
  assert.deepEqual(retail.extras(state),{});
  retail.setExtra(state,'r1',1);
  assert.deepEqual(retail.extras(state),{});
  assert.equal(retail.setManual(state,'rice',pack.name,'pack',600,12000,pack),false);
});
test('stock limits apply to combined extras and meal requirements', () => {
  const regular = {...pack,stockPacks:2};
  const substitute = {...pack,id:'second',priceKop:13000,stockPacks:1};
  const q = retail.quote([{id:'rice',grams:1000}],[regular,substitute],{r1:1});
  assert.equal(q.totalKop,2 * 12345 + 13000);
  assert.equal(retail.quote([{id:'rice',grams:2000}],[regular,substitute]).totalKop,null);
  assert.equal(retail.quote([], [regular], {r1:3}).totalKop,null);
});
test('branch selections have separate prices and extras', () => {
  global.dispatchEvent = () => {};
  const s = {stores:['Магнит']};
  retail.setExtra(s,'r1',2);
  retail.setManual(s,'rice','Рис','pack',600,12345);
  s.retailBranch = '992301';
  assert.deepEqual(retail.extras(s),{});
  assert.deepEqual(retail.manualRows(s),[]);
  s.retailBranch = '992369';
  assert.equal(retail.extras(s).r1,2);
  assert.equal(retail.manualRows(s)[0].priceKop,12345);
});
test('retail planning can fit a whole-package cap and retains daily macro limits', () => {
  const foodIds = [...new Set(recipes.flatMap(r=>r.ingredients.map(p=>p.id)))];
  const products = foodIds.map(id=>({...pack,id,ingredientId:id,gramsPerPack:500,priceKop:1000}));
  const input = {meals:['breakfast','lunch','dinner'],adults:1,equipment:['Плита','Электрогриль'],
    kcalLimit:1500, macroLimits:{protein:{min:160}},budget:450, retailProducts:products};
  const week = buildMenu(input);
  assert.ok(week.ok);
  assert.ok(week.days.every(d=>d.kcal <=1500 && d.macros.protein >=160));
  const quote = retail.quote(week.shopping,products);
  assert.ok(quote.totalKop > 0 && quote.totalKop <= 45000);
  const unpriced = buildMenu({...input,budget:1,retailProducts:[]});
  assert.ok(unpriced.ok);
  assert.equal(retail.quote(unpriced.shopping,[]).totalKop,null);
});
test('retail changes to a week preserve favorite days, snack preference and excluded foods', () => {
  const ids = [...new Set(recipes.flatMap(r=>r.ingredients.map(p=>p.id)))];
  const products = ids.map(id=>({...pack,id,ingredientId:id,gramsPerPack:450,priceKop:800}));
  const input = {adults:1, budget:500, meals:['breakfast','lunch','dinner'], equipment:['Плита','Электрогриль'],
    kcalLimit:1600, exclusions:['Лактоза'], treatDaysPerWeek:2,treatExtraKcal:100,
    favoriteMealIds:['quick-chicken-sunflower-cutlet'],includeSnacks:true,snackKinds:['fruit'],retailProducts:products};
  const result = buildMenu(input);
  assert.ok(result.ok);
  assert.equal(result.days.flatMap(d=>d.meals).filter(m=>m.id === input.favoriteMealIds[0]).length,2);
  for (const day of result.days) {
    assert.equal(day.meals.find(m=>m.type === 'snack').snackKind,'fruit');
    assert.ok(day.kcal <= (day.isTreatDay ? 1700 : 1600));
    assert.equal(day.kcal,day.meals.reduce((a,m)=>a + m.kcal,0));
    for (const nutrient of ['protein','fat','carbs']) {
      assert.equal(Math.round(day.macros[nutrient]*10),day.meals.reduce((a,m)=>a+Math.round(m.macros[nutrient]*10),0));
    }
  }
});
