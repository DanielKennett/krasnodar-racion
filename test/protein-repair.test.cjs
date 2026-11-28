const test = require('node:test');
const assert = require('node:assert/strict');
const repair = require('../dist/protein-repair.js');
const planner = require('../dist/menu.js');
const shop = require('../dist/retail-shop.js');
const swaps = require('../dist/meal-swap.js');
const catalog = require('./fixtures/magnit-992369-2026-11-28.json');

const state = {adults:1,stores:['Магнит'],retailBranch:'992369',weekStart:'2026-11-23',
  meals:['breakfast','lunch','dinner'], exclusions:['Лактоза'], maxCookMinutes:15,
  equipment:['Плита','Духовка','Микроволновка','Электрогриль'],budget:2800,kcalLimit:1500,
  macroLimits:{protein:{min:160},fat:{min:1},carbs:{min:1}}};
const crab = swaps.snapshot(catalog.products.find(p => p.id === '1000310526'),catalog);
const stock = {['ready:'+crab.id]:200};
function replaced() {
  const s = structuredClone(state);
  const raw = planner.buildMenu({...s,retailProducts:catalog.products});
  assert.ok(swaps.commit(s,raw,0,1,crab,200,true,catalog,stock));
  return swaps.apply(raw,s);
}
test('200 g of the chosen salad stay fixed during a preview and only the target day changes', () => {
  const week = replaced(), before = structuredClone(week);
  const suggestion = repair.find(week,state,0,catalog,stock,{}), option = suggestion.ok ? suggestion : suggestion.alternative;
  assert.ok(option, suggestion.reason);
  assert.equal(option.conditional,false);
  assert.equal(option.conditionalKop,0);
  assert.equal(option.totalKop,option.subtotalKop);
  assert.equal(suggestion.ok,option.totalKop <= 280000);
  const result = repair.apply(week,0,option.changes);
  assert.equal(result.days[0].meals[1],week.days[0].meals[1]);
  assert.equal(result.days[1],week.days[1]);
  assert.deepEqual(week,before);
  assert.ok(result.days[0].macros.protein >= 160 && result.days[0].kcal <= 1500);
  assert.equal(result.shopping.find(p => p.sku === crab.id).grams,200);
  assert.deepEqual(option.day,result.days[0]);
  const shopping = new Map();
  for (const meal of result.days.flatMap(day => day.meals))
    for (const ing of meal.ingredients) shopping.set(ing.id,(shopping.get(ing.id)||0)+Math.round(ing.grams*100));
  for (const row of result.shopping) assert.equal(Math.round(row.grams*100),shopping.get(row.id));
});
test('an exact ready SKU in the pantry gives a confirmed weekly total including extras', () => {
  const week = replaced(), pantry = {['ready:'+crab.id]:200};
  const extras = {['1445100176']:1};
  const s = {...state,budget:5000};
  const proposal = repair.find(week,s,0,catalog,pantry,extras);
  assert.ok(proposal.ok,proposal.reason);
  assert.equal(proposal.conditional,false);
  const projected = repair.apply(week,0,proposal.changes);
  assert.equal(proposal.totalKop,shop.quote(projected.shopping,catalog.products,extras,[],pantry).totalKop);
  assert.equal(repair.find(week,{...s,budget:5},0,catalog,pantry,extras).ok,false);
});

test('a bigger snack can trigger a cheaper quantity promotion while a treat and the chosen sweet stay pinned', () => {
  const p = {id:'fillet',ingredientId:'chicken',unit:'pack',gramsPerPack:50,available:true,priceKop:10000,
    promotion:{kind:'card-quantity',salePriceKop:3500,regularPriceKop:10000,minPacks:3}};
  const store = {store:'magnit',branch:'992369',products:[p]};
  const fixed = {id:'fixed',type:'dinner',isTreatMeal:true,servings:2.65,cost:0,kcal:300,macros:{protein:10,fat:10,carbs:20},ingredients:[]};
  const sweet = {...fixed,id:'favorite-sweet',isTreatMeal:false,type:'snack'};
  const day = {day:'Понедельник',kcal:600,macros:{protein:20,fat:20,carbs:40},meals:[fixed,sweet],cost:0,kcalLimit:900};
  const week = {ok:true,days:[day],shopping:[],totalCost:0,macroLimits:{protein:{min:33.5}}};
  const profile = {...state,budget:150,retailPricing:{hasCard:true}};
  const offer = repair.find(week,profile,0,store,{},{});
  assert.ok(offer.ok,offer.reason);
  assert.equal(offer.totalKop,10500);
  assert.deepEqual(offer.changes.map(e=>e.slot),[null]);
  const result = repair.apply(week,0,offer.changes);
  assert.equal(result.days[0].meals[0],fixed);
  assert.equal(result.days[0].meals[1],sweet);
  assert.equal(result.days[0].meals[2].servings,1);
  assert.equal(repair.find(week,{...profile,retailPricing:{hasCard:false}},0,store,{},{}).ok,false);
});

test('explicit full-week alternative restores the original lunch and can replay the pinned SKU exactly', () => {
  const week = replaced(), original = structuredClone(week);
  const result = repair.replan(week,state,0,catalog,stock,{});
  assert.ok(result.ok,result.reason);
  assert.equal(result.conditional,false);
  assert.ok(result.totalKop <= 280000);
  assert.equal(result.conditionalKop,0);
  assert.deepEqual(week,original);
  const old = week.days[0].meals[1], pinned = result.week.days[0].meals[1];
  assert.deepEqual([pinned.id,pinned.portionGrams,pinned.originalRecipeId,pinned.isTreatMeal],[old.id,200,old.originalRecipeId,false]);
  assert.equal(result.baseWeek.days[0].meals[1].id,old.originalRecipeId);
  const restore = structuredClone(state);
  assert.ok(swaps.rebase(restore,result.baseWeek,result.pins));
  let replay = swaps.apply(result.baseWeek,restore);
  for (const edit of result.dayRepairs) replay=repair.apply(replay,edit.day,edit.changes);
  const shopping = w => w.shopping.map(p=>[p.id,p.grams]).sort(([a],[b])=>a.localeCompare(b));
  assert.deepEqual(shopping(replay),shopping(result.week));
  for (const [i,day] of replay.days.entries()) {
    assert.equal(day.kcal,result.week.days[i].kcal);
    assert.deepEqual(day.macros,result.week.days[i].macros);
    assert.ok(day.kcal <= 1500 && day.macros.protein >= 160 && day.macros.fat >= 1 && day.macros.carbs >= 1);
  }
  assert.ok(swaps.restore(restore,result.baseWeek,0,1));
  assert.equal(swaps.apply(result.baseWeek,restore).days[0].meals[1].id,old.originalRecipeId);
});

test('an absent SKU, insufficient pantry or a different branch prevents a purchase proposal', () => {
  const week = replaced();
  for (const balance of [{},{['ready:'+crab.id]:199}]) {
    const result=repair.find(week,state,0,catalog,balance);
    assert.equal(result.ok,false); assert.equal(result.alternative,undefined);
    assert.equal(repair.replan(week,state,0,catalog,balance).ok,false);
  }
  const unavailable = {...catalog,products:catalog.products.map(p => p.ingredientId === 'chicken' ? {...p,available:false} : p)};
  assert.equal(repair.find(week,state,0,unavailable,{},{}).ok,false);
  assert.equal(repair.find(week,state,0,{...catalog,branch:'other'},{},{}).ok,false);
});

test('locally confirmed ready SKU in Пятёрочка is available, an entered price alone cannot verify a purchase', () => {
  const s = {...state,stores:['Пятёрочка'],retailBranch:'E427',budget:600};
  const source = {store:'five',branch:'E427'};
  const product = {...source,id:'fixture-salad',name:'Тестовая порция',unit:'pack',gramsPerPack:200,
    priceKop:10000,manual:true,available:null,readyConfirmed:true};
  const row = {id:'ready:'+product.id,sku:product.id,name:product.name,grams:200,cost:100,readyProduct:product};
  const lunch = {id:row.id,type:'lunch',isReadySwap:true,readyProduct:product,servings:1,
    kcal:250,macros:{protein:10,fat:8,carbs:15},cost:100,ingredients:[row]};
  const week = {ok:true,days:[{meals:[lunch],kcal:250,macros:lunch.macros,kcalLimit:500,cost:100}],
    shopping:[row],totalCost:100,macroLimits:{protein:{min:25}}};
  const fillet = {id:'fixture-fillet',ingredientId:'chicken',unit:'pack',gramsPerPack:200,priceKop:9000,available:true};
  const found = confirmed => repair.find(week,s,0,{...source,products:[fillet,{...product,readyConfirmed:confirmed}]},{},{});
  assert.equal(found(true).conditional,false);
  assert.equal(found(false).ok,false);
  assert.equal(found(false).alternative,undefined);
});
