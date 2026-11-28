'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../dist/menu');
const treat = require('../dist/store-treats');
const dessert = require('../dist/weekday-dessert');
const shop = require('../dist/retail-shop');
const repair = require('../dist/protein-repair');
const swaps = require('../dist/meal-swap');
const catalog = require('./fixtures/magnit-992369-2026-11-28.json');
const foods = treat.products(catalog);
const snickers = foods.find(p=>p.id==='1000085322'), salad=foods.find(p=>p.id==='1000310526');
const pantry = {['ready:'+salad.id]:200};
const state = {adults:1,children:0,stores:['Магнит'],retailBranch:'992369',weekStart:'2026-11-23',
  meals:['breakfast','lunch','dinner'],equipment:['Электрогриль'],maxCookMinutes:15,minimalCooking:true,
  budget:2800,kcalLimit:1500,macroLimits:{protein:{min:160},fat:{min:1},carbs:{min:1}},includeSnacks:true,
  snackKinds:['cookies','fruit'],retailProducts:catalog.products,retailPantry:pantry,retailPricing:{hasCard:true},
  exclusions:[],treatDaysPerWeek:1};
state.storeTreatFavorites={'magnit/992369':[{product:salad,grams:200,reviewed:treat.reviewKey(salad,state)}]};
test('Friday Snickers, Thursday crab lunch and daily ordinary snack fit actual branch packs on the grill-only week',()=>{
  const initial=planner.buildMenu(state);
  assert.ok(initial.ok,initial.message);
  const next=dessert.plan(initial,state,4,catalog,pantry,{}, {product:snickers,grams:50.5});
  assert.ok(next.ok,next.reason);
  const days=next.week.days;
  const selected=days.flatMap(d=>d.meals.filter(m=>m.isWeekdayDessert));
  assert.deepEqual(selected.map(m=>[m.readyProduct.id,m.portionGrams,m.kcal]),[[snickers.id,50.5,253]]);
  assert.ok(days[4].meals.includes(selected[0]));
  assert.ok(days[3].meals.some(m=>m.type==='lunch' && m.readyProduct?.id===salad.id && m.portionGrams===200));
  assert.ok(days.every(d=>d.kcal<=1500 && d.macros.protein>=160 &&
    d.meals.filter(m=>state.snackKinds.includes(m.snackKind)).length===1));
  const q=shop.quote(next.week.shopping,catalog.products,{},[],pantry,state.retailPricing);
  assert.deepEqual(q.missing,[]);
  assert.equal(q.totalKop,next.totalKop); assert.ok(q.totalKop>0 && q.totalKop<=280000);
  const bar=q.lines.find(l=>l.product.id===snickers.id);
  assert.deepEqual([bar.grams,bar.quantity,bar.sumKop],[50.5,1,4999]);
  assert.ok(q.lines.some(l=>l.appliedPromotion));
  const restored=JSON.parse(JSON.stringify(next.week));
  const recalculated=repair.replan(restored,state,null,catalog,pantry,{});
  assert.ok(recalculated.ok,recalculated.reason);
  assert.ok(recalculated.week.days[4].meals.some(m=>m.isWeekdayDessert && m.portionGrams===50.5));
});
test('weekday portions preserve direct lactose conflict, unconfirmed stock and the capacity left after extras',()=>{
  const choose=(options,selected=snickers)=>planner.buildMenu({...state,...options,
    weekdayDesserts:[{day:5,product:selected,grams:50.5,reviewed:treat.reviewKey(selected,state)}]});
  assert.match(choose({exclusions:['Лактоза'],treatDaysPerWeek:0}).message,/Лактоза/);
  const stock=(available,stockPacks)=>catalog.products.map(p=>p.id===snickers.id ? {...p,available,stockPacks} : p);
  assert.match(choose({retailProducts:stock(false,0)}).message,/налич|запас|хватает/);
  assert.equal(choose({retailProducts:stock(null,null)}).ok,false);
  assert.equal(choose({retailProducts:stock(true,1),retailExtras:{[snickers.id]:1}}).ok,false);
  const noPrice=catalog.products.map(p=>p.id===snickers.id ? {...p,priceKop:null} : p);
  assert.equal(choose({retailProducts:noPrice}).ok,false);
});
test('a local addition or removal keeps an existing recipe repair, lunch pin and all regular snacks',()=>{
  const wide={...state,kcalLimit:2500,macroLimits:{},budget:7000,treatDaysPerWeek:0};
  const week=planner.buildMenu(wide);
  week.days[0].meals[1].isReadySwap=true;
  week.days[0].meals[2].isProteinAdjustment=true;
  const add=dessert.plan(week,wide,0,catalog,{}, {}, {product:snickers,grams:25});
  assert.ok(add.ok,add.reason); assert.equal(add.local,true);
  assert.deepEqual(add.changes,[]); assert.deepEqual(add.week.days[0].meals.slice(0,-1),week.days[0].meals);
  assert.deepEqual(add.week.days.slice(1),week.days.slice(1));
  const remove=dessert.plan(add.week,wide,0,catalog,{}, {},null);
  assert.ok(remove.ok,remove.reason);
  assert.deepEqual(remove.week.days[0].meals,week.days[0].meals);
});
test('a manually swapped Thursday lunch and Friday dessert survive saving and replaying a tight week',()=>{
  const profile={...state,treatDaysPerWeek:0};
  const raw=planner.buildMenu(profile);
  profile.savedWeekMenu={result:raw};
  assert.ok(swaps.commit(profile,raw,3,1,salad,200,true,catalog,pantry));
  const next=dessert.plan(swaps.apply(raw,profile),profile,4,catalog,pantry,{}, {product:snickers,grams:50.5});
  assert.ok(next.ok,next.reason);
  assert.ok(next.totalKop<=280000);
  const restored=next.baseWeek;
  assert.equal(restored.days[3].meals[1].id,raw.days[3].meals[1].id);
  assert.ok(restored.days[4].meals.some(m=>m.isWeekdayDessert && m.portionGrams===50.5));
  assert.ok(swaps.rebase(profile,restored,next.pins));
  let replay=swaps.apply(restored,profile);
  for (const {day,changes} of next.dayRepairs) replay=repair.apply(replay,day,changes);
  assert.equal(replay.days[3].meals[1].readyProduct.id,salad.id);
  assert.ok(replay.days.every(d=>d.kcal<=1500 && d.macros.protein>=160));
  assert.equal(shop.quote(replay.shopping,catalog.products,{},[],pantry,profile.retailPricing).totalKop,next.totalKop);
});
