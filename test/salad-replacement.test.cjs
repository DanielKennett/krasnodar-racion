const test = require('node:test');
const assert = require('node:assert/strict');
const retail = require('../dist/retail-shop');
const treats = require('../dist/store-treats');
const swaps = require('../dist/meal-swap');
const planner = require('../dist/menu');
const snapshot = require('./fixtures/magnit-992369-2026-11-28.json');
const replacement = require('../dist/salad-replacement');
const crab = snapshot.products.find(p=>p.id==='1000310526');
const salad = {...crab,id:'sample-salad',name:'Салат с огурцом и кукурузой',available:true,
  kcal:86,macros:{protein:3.2,fat:4.8,carbs:7.5},ingredientsText:'Огурец, кукуруза, яйцо. Возможны следы молока.',
  unit:'pack',gramsPerPack:150,priceKop:7900,stockPacks:12,promotion:{kind:'card-quantity',regularPriceKop:7900,salePriceKop:5900,minPacks:2}};
const catalog = {...snapshot,products:[...snapshot.products,salad]};
const settings = {adults:1,stores:['Магнит'],retailBranch:'992369',weekStart:'2026-11-23',
  meals:['breakfast','lunch','dinner'],diet:'all',exclusions:['Лактоза'],equipment:['Электрогриль'],
  minimalCooking:true,maxCookMinutes:15,budget:2800,kcalLimit:1500,macroLimits:{protein:{min:160}},
  retailPricing:{hasCard:true}};
function favorite(s,p,grams=200) {
  const product=treats.snapshot(p,catalog);
  return {product,grams,reviewed:treats.reviewKey(product,s)};
}
function checkWeek(result) {
  assert.ok(result.ok,result.reason);
  assert.ok(result.week.days.every(d=>d.kcal<=1500 && d.macros.protein>=160));
  assert.equal(result.week.days.length,7);
  assert.ok(result.totalKop<=280000);
  const basket=retail.quote(result.week.shopping,catalog.products,{},[],{},settings.retailPricing);
  assert.equal(result.totalKop,basket.totalKop);
  assert.equal(result.saladLine.sumKop,11800);
}
test('only confirmed prepared salads from this branch qualify; portion costs differ from whole pack payments',()=>{

  const data={...catalog,products:[salad,{...salad,id:'other',name:'Пицца с огурцом'},{...salad,id:'unknown',available:null},
    {...salad,id:'out',stockPacks:0},{...salad,id:'missing',macros:{}},{...salad,id:'milk',ingredientsText:'Творог и огурцы'},
    {...salad,id:'raw',category:'Овощи'}]};
  const offers=replacement.offers(settings,data,crab,200);
  assert.deepEqual(offers.map(o=>o.product.id),[salad.id]);
  assert.deepEqual(offers[0].dose,{kcal:172,macros:{protein:6.4,fat:9.6,carbs:15}});
  assert.equal(offers[0].purchase.sumKop,11800);
  assert.equal(offers[0].portionKop,7867);
  assert.ok(offers[0].restriction.needsReview);
  assert.deepEqual(replacement.offers({...settings,retailBranch:'other'},data,crab,200),[]);
  const seaweed={...salad,id:'seaweed',name:'Морская капуста с крабовым мясом',ingredientsText:'Сурими, кукуруза, яйцо, майонез.'};
  assert.equal(replacement.offers(settings,{...data,products:[...data.products,seaweed]},crab,200)[0].product.id,'seaweed');
});
test('a blocked saved favorite or first-time selection can be replaced after a fresh allergen review',()=>{

  const state={...settings,treatDaysPerWeek:1,includeSnacks:true,snackKinds:['cookies','fruit'],
    storeTreatFavorites:{'magnit/992369':[favorite(settings,crab)]}};
  const home={['ready:'+crab.id]:200};
  const base=planner.buildMenu({...state,retailProducts:catalog.products,retailPantry:home});
  assert.ok(base.ok,base.message);
  const target=replacement.blocked(state,catalog,base,{})[0];
  assert.equal(target.product.id,crab.id);
  assert.deepEqual(replacement.blocked(state,catalog,base,home),[]);
  for (const raw of [base,null]) {
    const wanted=raw ? target : replacement.blocked(state,catalog,null,{})[0];
    assert.equal(replacement.plan(raw,raw,state,catalog,{}, {},wanted,salad.id,'').ok,false);
    const next=replacement.plan(raw,raw,state,catalog,{}, {},wanted,salad.id,favorite(state,salad).reviewed);
    checkWeek(next);
    assert.equal(next.week.days[3].meals[1].readyProduct.id,salad.id);
    assert.equal(next.week.days[3].meals[1].portionGrams,200);
    assert.ok(next.week.days.every(d=>d.meals.some(m=>['fruit','cookies'].includes(m.snackKind))));
    assert.equal(state.storeTreatFavorites['magnit/992369'][0].product.id,crab.id);
  }
});
test('replacing an unavailable lunch pin keeps a separate dessert, exposes weekly total and leaves the saved pin intact until accepted',()=>{

  const state={...settings,exclusions:[]};
  const sweet=favorite(state,catalog.products.find(p=>p.id==='1000085322'),20);
  const base=planner.buildMenu({...state,retailProducts:catalog.products,weekdayDesserts:[{day:2,...sweet}]});
  assert.ok(base.ok,base.message);
  const pins=[{day:3,slot:1,product:swaps.snapshot(crab,catalog),grams:200}];
  assert.ok(swaps.rebase(state,base,pins));
  const week=swaps.apply(base,state), target=replacement.blocked(state,catalog,week,{})[0];
  const next=replacement.plan(base,week,state,catalog,{}, {},target,salad.id,'');
  checkWeek(next);
  assert.deepEqual(next.pins.map(p=>[p.day,p.slot,p.product.id,p.grams]),[[3,1,salad.id,200]]);
  assert.equal(next.week.days[2].meals.find(m=>m.isWeekdayDessert).readyProduct.id,sweet.product.id);
  assert.equal(swaps.pins(base,state)[0].product.id,crab.id);
  const missing={...catalog,products:catalog.products.filter(p=>!p.ingredientId)};
  const failed=replacement.plan(base,week,state,missing,{}, {},target,salad.id,'');
  assert.equal(failed.ok,false);
  assert.ok(failed.reason);
});
