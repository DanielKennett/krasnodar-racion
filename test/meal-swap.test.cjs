'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const swaps = require('../dist/meal-swap.js');
test('a ready replacement starts at the edible portion for one person, including a previous swap', () => {
  const meal = {servings:2,ingredients:[{grams:490},{grams:110}]};
  assert.equal(swaps.servingGrams(meal),300);
  assert.equal(swaps.servingGrams(meal,{grams:180}),180);
  assert.equal(swaps.servingGrams({...meal,portionGrams:220}),220);
});
const shop = require('../dist/retail-shop.js');
const data = require('./fixtures/magnit-992369-2026-11-28.json');
const crab = swaps.snapshot(data.products.find(p => String(p.id) === '1000310526'),data);
const other = {...crab,id:'test-vegetables',name:'Овощной салат',ingredientsText:'Свежий огурец, томат.',unit:'pack',
  gramsPerPack:200,priceKop:12000,available:true,kcal:75,macros:{protein:3,fat:5,carbs:4}};

function settings(saladAtHome = 0) {
  return {retailPantry:{['ready:'+crab.id]:saladAtHome},stores:['Магнит'],retailBranch:'992369',weekStart:'2026-11-23',diet:'all',exclusions:[],
    resultTab:'shopping',retailExtras:{'magnit/992369':{'side':1}},resultBought:['salt']};
}
function rawWeek() {
  const days = Array.from({length:7}, (_,i) => {
    const meal = (id,type,ingredient,servings) => ({id:id+i,type,name:id+i,minutes:20,method:'Подать.',servings,
      kcal:300,macros:{protein:20,fat:10,carbs:33},cost:30,ingredients:[{id:ingredient,name:ingredient,grams:100}]});
    return {day:'День '+i,kcal:600,kcalLimit:i===0 ? 650 : null,macros:{protein:40,fat:20,carbs:66},cost:60,
      meals:[meal('Суп','lunch','rice',1),meal('Омлет','dinner','egg',2.65)]};
  });
  return {ok:true,days,shopping:[{id:'rice',name:'Рис',grams:700,rubPerKg:300,cost:210},
    {id:'egg',name:'Яйца',grams:700,rubPerKg:300,cost:210}],totalCost:420,macroLimits:{protein:{min:42},fat:{max:30}}};
}
test('real crab salad label; projection uses adult dose, family weight, daily deltas and untouched days', () => {
  const state = settings(795), raw = rawWeek(), clone = structuredClone(raw);
  assert.equal(crab.available,false);
  const estimate = swaps.preview(state,raw,0,1,crab,300);
  assert.equal(estimate.meal.kcal,528);
  assert.deepEqual(estimate.meal.macros,{protein:12.9,fat:39.3,carbs:30.3});
  assert.deepEqual(estimate.after.macros,{protein:32.9,fat:49.3,carbs:63.3});
  assert.equal(estimate.after.kcal,828);
  assert.equal(estimate.warnings.length,3);
  assert.equal(swaps.commit(state,raw,0,1,crab,300),true);
  const out = swaps.apply(raw,state);
  assert.equal(out.days[1],raw.days[1]);
  assert.equal(out.days[0].meals[0],raw.days[0].meals[0]);
  const meal = out.days[0].meals[1];
  assert.equal(meal.type,'dinner');
  assert.equal(meal.originalRecipeId,raw.days[0].meals[1].id);
  assert.equal(meal.servings,2.65);
  assert.equal(meal.readyProduct.sourceUrl,crab.url);
  assert.equal(meal.isReadySwap,true);
  assert.deepEqual(out.shopping.map(x => [x.id,x.grams]),[['rice',700],['egg',600],['ready:'+crab.id,795]]);
  assert.equal(out.shopping.at(-1).readyProduct.available,false);
  const quote = shop.quote(out.shopping,data.products);
  assert.ok(quote.missing.some(x => x.sku === crab.id && x.grams === 795));
  assert.equal(out.shopping.at(-1).cost,476.92);
  assert.deepEqual(raw,clone);
  assert.equal(state.resultDay,0); assert.equal(state.resultTab,'menu');
});
test('multiple days share one SKU, replacement and restoration affect exactly the chosen slot', () => {
  const state=settings(477),raw=rawWeek();
  swaps.commit(state,raw,2,0,other,120);
  swaps.commit(state,raw,6,1,other,100);
  const out=swaps.apply(raw,state);
  const row=out.shopping.find(x => x.sku);
  assert.equal(row.grams,385);
  assert.equal(row.cost,231);
  const quote=shop.quote([row],[other]);
  assert.equal(quote.lines.length,1); assert.equal(quote.lines[0].quantity,2);
  assert.equal(quote.subtotalKop,24000);
  assert.equal(swaps.preview(state,raw,6,1,other,150).before.meals[1].portionGrams,100);
  assert.equal(swaps.commit(state,raw,6,1,crab,180),true);
  assert.equal(swaps.apply(raw,state).shopping.find(x=>x.sku===other.id).grams,120);
  assert.ok(swaps.restore(state,raw,6,1));
  assert.equal(swaps.apply(raw,state).days[6],raw.days[6]);
  assert.equal(swaps.apply(raw,state).days[2].meals[0].readyProduct.id,other.id);
  assert.deepEqual(state.retailExtras,{'magnit/992369':{'side':1}});
  assert.deepEqual(state.resultBought,['salt']);
  assert.ok(swaps.restore(state,raw,2,0));
  assert.equal(swaps.apply(raw,state),raw);
});
test('saved swaps are scoped to original recipe and portion, calendar week, outlet and dietary settings', () => {
  const raw=rawWeek(),s=settings();
  swaps.commit(s,raw,3,0,other,150);
  const loaded=JSON.parse(JSON.stringify(s));
  assert.equal(swaps.apply(raw,loaded).days[3].meals[0].portionGrams,150);
  for (const change of [{retailBranch:'992301'},{stores:['Пятёрочка']},{weekStart:'2026-11-30'},{exclusions:['Лактоза']}])
    assert.equal(swaps.apply(raw,{...loaded,...change}),raw);
  const changed=structuredClone(raw);
  changed.days[3].meals[0].ingredients[0].grams=125;
  assert.equal(swaps.apply(changed,s),changed);
  assert.equal(swaps.restore({...s,retailBranch:'992301'},raw,3,0),false);
});
test('a sold-out SKU cannot be purchased, and weekly portions must be fully covered at home', () => {
  const s=settings(200),raw=rawWeek();
  const estimate=swaps.preview(s,raw,0,0,crab,200);
  const b=swaps.basketPreview(estimate,data,s);
  assert.equal(b.after.totalKop,null); assert.equal(b.unavailable,true); assert.equal(b.estimated,false);
  assert.equal(b.neededGrams,200); assert.equal(b.quantity,null); assert.equal(b.priceKop,null);
  assert.equal(swaps.commit(settings(),raw,0,0,crab,200),false);
  const stocked=swaps.basketPreview(estimate,data,s,{['ready:'+crab.id]:200});
  assert.equal(stocked.quantity,0); assert.equal(stocked.fromPantry,200);
  swaps.commit(s,raw,0,0,crab,200);
  const another=swaps.preview(s,raw,1,0,crab,200);
  const combined=swaps.basketPreview(another,data,s);
  assert.equal(combined.neededGrams,400); assert.equal(combined.quantity,null); assert.equal(combined.priceKop,null);
  assert.match(another.stockProblem,/Дома 200/);
  assert.equal(swaps.commit(s,raw,1,0,crab,200),false);
});
test('a ready lunch and the same planned store treat share one weighed shopping line', () => {
  const s = settings(300), baseline = rawWeek();
  swaps.commit(s,baseline,2,0,crab,100);
  const raw = structuredClone(swaps.apply(baseline,s));
  const treat = raw.days[2].meals[0];
  Object.assign(treat,{isReadySwap:false,isStoreTreat:true,isTreatMeal:true});
  const state = settings(300);
  assert.ok(swaps.commit(state,raw,0,0,crab,200));
  const week = swaps.apply(raw,state), items = week.shopping.filter(r=>r.sku === crab.id);
  assert.equal(items.length,1);
  assert.equal(items[0].grams,300);
  assert.equal(week.days[2].meals[0],treat);
  assert.equal(shop.quote(week.shopping,data.products,{},[],state.retailPantry).used.find(r=>r.sku === crab.id).grams,300);
  assert.ok(swaps.restore(state,raw,0,0));
  assert.equal(swaps.apply(raw,state).shopping.find(r=>r.sku === crab.id).grams,100);
});
test('unknown KBJU and invalid grams are rejected; zero nutrient is a confirmed value, unknown price is retained', () => {
  const raw=rawWeek(),s=settings();
  for (const p of [{...other,kcal:null},{...other,macros:{protein:0,fat:2,carbs:null}},{...other,branch:'wrong'}])
    assert.equal(swaps.commit(s,raw,0,0,p,100),false);
  for (const grams of [0,-1,NaN,Infinity]) assert.equal(swaps.commit(s,raw,0,0,other,grams),false);
  const unknownPrice = {...other,priceKop:null,macros:{...other.macros,fat:0}};
  assert.ok(swaps.commit(s,raw,0,0,unknownPrice,50));
  const out=swaps.apply(raw,s);
  assert.equal(out.days[0].meals[0].macros.fat,0);
  assert.equal(out.days[0].cost,null); assert.equal(out.totalCost,null);
});
test('direct allergen and diet conflict block planning, possible traces require review and survive a reload', () => {
  const raw=rawWeek(),s=settings(150);
  s.exclusions=['Лактоза'];
  const label=swaps.restrictions(crab,s);
  assert.deepEqual(label.conflicts,[]);
  assert.deepEqual(label.traces,['Лактоза']);
  const aspic=data.products.find(p=>String(p.id)==='8000144367');
  assert.deepEqual(swaps.restrictions(aspic,s).traces,['Лактоза']);
  assert.equal(swaps.commit(s,raw,0,0,crab,150,false),false);
  assert.equal(swaps.commit(s,raw,0,0,crab,150,true),true);
  assert.equal(swaps.apply(raw,JSON.parse(JSON.stringify(s))).days[0].meals[0].portionGrams,150);
  for (const changes of [{exclusions:['Яйца']},{exclusions:['Лук']},{exclusions:[],diet:'vegan'}]) {
    const scoped={...s,...changes};
    assert.ok(swaps.restrictions(crab,scoped).conflicts.length);
    assert.equal(swaps.commit(scoped,raw,0,0,crab,150,true),false);
  }
});
