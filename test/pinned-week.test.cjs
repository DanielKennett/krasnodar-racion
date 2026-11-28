const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../dist/menu');
const repair = require('../dist/protein-repair');
const swaps = require('../dist/meal-swap');
const treats = require('../dist/store-treats');
const retail = require('../dist/retail-shop');
const catalog = require('./fixtures/magnit-992369-2026-11-28.json');
const sku = '1000310526';
const profile = {adults:1, stores:['Магнит'], retailBranch:'992369', weekStart:'2026-11-23',
  meals:['breakfast','lunch','dinner'], exclusions:['Лактоза'], maxCookMinutes:15,
  equipment:['Плита','Духовка','Микроволновка','Электрогриль'], budget:2800, kcalLimit:1500,
  macroLimits:{protein:{min:160},fat:{min:1},carbs:{min:1}}};
function favorite(products,pantry) {
  const state = {...profile,retailProducts:products,retailPantry:pantry,treatDaysPerWeek:1};
  const product = treats.snapshot(products.find(p => p.id === sku),catalog);
  state.storeTreatFavorites = {'magnit/992369':[{product,grams:200,reviewed:treats.reviewKey(product,state),allowUnavailable:true}]};
  return planner.buildMenu(state);
}
for (const buySalad of [false,true]) test('grill only: crab lunch and a daily sweet within the weekly pack budget; buy salad = '+buySalad, () => {
  const products=catalog.products.map(p=>p.id===sku ? {...p,available:buySalad,stockPacks:buySalad ? 1 : 0} : p);
  const pantry=buySalad ? {} : {['ready:'+sku]:200};
  const state={...profile,equipment:['Электрогриль'],minimalCooking:true,retailProducts:products,
    retailPantry:pantry,treatDaysPerWeek:1,includeSnacks:true,snackKinds:['cookies','fruit']};
  const product=treats.snapshot(products.find(p=>p.id===sku),catalog);
  state.storeTreatFavorites={'magnit/992369':[{product,grams:200,reviewed:treats.reviewKey(product,state)}]};
  const week=planner.buildMenu(state);
  assert.ok(week.ok,week.message);
  const basket=retail.quote(week.shopping,products,{},[],pantry);
  assert.deepEqual(basket.missing,[]);
  assert.ok(basket.totalKop>0 && basket.totalKop<=280000,String(basket.totalKop));
  assert.equal(basket.lines.some(l=>l.product.id===sku),buySalad);
  const meals=week.days.flatMap(d=>d.meals);
  assert.equal(meals.filter(m=>m.readyProduct?.id===sku && m.portionGrams===200 && m.type==='lunch').length,1);
  const mains=meals.filter(m=>m.type!=='snack'), sweets=meals.filter(m=>state.snackKinds.includes(m.snackKind));
  assert.ok(new Set(mains.map(m=>m.id)).size>=10,mains.map(m=>m.name).join(', '));
  assert.ok(new Set(sweets.map(m=>m.id)).size>=3,sweets.map(m=>m.name).join(', '));
  for (const day of week.days) {
    assert.ok(day.macros.protein>=160 && day.kcal<=1500,day.day);
    assert.ok(new Set(day.meals.filter(m=>m.type!=='snack').map(m=>m.id)).size>=2,day.day);
    assert.equal(day.meals.filter(m=>state.snackKinds.includes(m.snackKind)).length,1);
    for (const m of day.meals.filter(m=>!m.readyProduct && !m.isProteinSnack)) {
      const recipe=planner.recipes.find(r=>r.id===m.id);
      assert.ok(recipe.minimalPrep && recipe.minutes<=15 && recipe.equipment.every(e=>e==='Электрогриль'),m.name);
    }
  }
});
for (const inStock of [false,true]) test('Thursday ready lunch uses the same basket through both entry points, in stock = '+inStock, () => {
  const products = catalog.products.map(p => p.id === sku ? {...p,available:inStock,stockPacks:inStock?1:0} : p);
  const pantry = inStock ? {} : {['ready:'+sku]:200};
  const fav = favorite(products,pantry);
  assert.ok(fav.ok,fav.message);
  assert.equal(fav.days[3].meals[1].readyProduct.id,sku);
  const state = {...profile};
  const base = planner.buildMenu({...state,retailProducts:products,retailPantry:pantry});
  state.savedWeekMenu = {result:base};
  const product = swaps.snapshot(products.find(p => p.id === sku),catalog);
  assert.ok(swaps.commit(state,base,3,1,product,200,true,{...catalog,products},pantry));
  const next = repair.replan(swaps.apply(base,state),state,3,{...catalog,products},pantry);
  assert.ok(next.ok,next.reason);
  const basket = w => retail.quote(w.shopping,products,{},[],pantry);
  const lines = w => basket(w).lines.map(l => [l.product.id,l.quantity,l.sumKop]).sort();
  assert.deepEqual(lines(next.week),lines(fav));
  assert.deepEqual(next.week.days.map(d=>[d.kcal,d.macros]),fav.days.map(d=>[d.kcal,d.macros]));
  assert.equal(basket(fav).totalKop,next.totalKop);
  assert.ok(next.totalKop <= 280000);
  const restored = next.baseWeek.days[3];
  assert.equal(restored.meals[1].id,base.days[3].meals[1].id);
  assert.ok(restored.kcal<=1500 && restored.macros.protein>=160);
  assert.ok(next.baseWeek.days.every(d=>d.kcal<=1500 && d.macros.protein>=160));
  assert.ok(basket(next.baseWeek).totalKop!==null && basket(next.baseWeek).totalKop<=280000);
  assert.equal(restored.meals.some(m=>m.isProteinSnack),false);
  const replayState = {...profile};
  assert.ok(swaps.rebase(replayState,next.baseWeek,next.pins));
  let replay = swaps.apply(next.baseWeek,replayState);
  for (const edit of next.dayRepairs) replay = repair.apply(replay,edit.day,edit.changes);
  assert.deepEqual(lines(replay),lines(next.week));
  assert.deepEqual(replay.days.map(d=>[d.kcal,d.macros]),next.week.days.map(d=>[d.kcal,d.macros]));
  let undo=next.baseWeek;
  for (const edit of next.dayRepairs.filter(r=>r.day!==3)) undo=repair.apply(undo,edit.day,edit.changes);
  assert.ok(basket(undo).totalKop!==null && basket(undo).totalKop<=280000);
});
test('missing one gram of an out-of-stock favorite prevents a verified week',()=>{
  const result=favorite(catalog.products,{['ready:'+sku]:199});
  assert.equal(result.ok,false);
  assert.match(result.message,/налич|запас|хватает/);
});
test('a local repair cannot certify a week with a second deficient day',()=>{
  const snap=swaps.snapshot(catalog.products.find(p=>p.id===sku),catalog);
  const pantry={['ready:'+sku]:400},state={...profile,budget:5000};
  const week=planner.buildMenu({...state,retailProducts:catalog.products});
  for (const day of [2,3]) assert.ok(swaps.commit(state,week,day,1,snap,200,true,catalog,pantry));
  const pinned=swaps.apply(week,state);
  const fix=repair.find(pinned,state,3,catalog,pantry);
  assert.equal(fix.ok,false);
  assert.match(fix.reason,/друг|нескольк/);
});
test('a saved budget action works without manual pins and preserves the chosen favorite and ordinary snack',()=>{
  const product=treats.snapshot(catalog.products.find(p=>p.id==='1000085322'),catalog);
  const state={...profile,exclusions:[],macroLimits:{protein:{min:45}},kcalLimit:2300,maxCookMinutes:30,
    treatDaysPerWeek:2,includeSnacks:true,snackKinds:['fruit'],budget:7500};
  treats.saveRows(state,[{product,grams:50.5,reviewed:treats.reviewKey(product,state)}]);
  const week=planner.buildMenu({...state,retailProducts:catalog.products});
  assert.ok(week.ok,week.message);
  const next=repair.replan(week,state,null,catalog);
  assert.ok(next.ok,next.reason);
  assert.equal(next.pins.length,0);
  assert.deepEqual(next.week.days.flatMap(d=>d.meals.filter(m=>m.isTreatMeal).map(m=>[m.id,m.portionGrams])),
    Array(2).fill(['store-treat:'+product.id,50.5]));
  assert.ok(next.week.days.every(d=>d.meals.filter(m=>m.snackKind==='fruit').length===1));
  assert.equal(next.totalKop,retail.quote(next.week.shopping,catalog.products).totalKop);
});
test('a branch-confirmed ingredient shortage blocks generation; missing branch data has an unknown total',()=>{
  const recipe=planner.recipes.find(r=>r.id==='savory-chicken-oats');
  const input={...profile,meals:['breakfast'],dislikes:planner.recipes.filter(r=>r.id!==recipe.id).map(r=>r.id),
    macroLimits:{},kcalLimit:1000};
  const soldOut=catalog.products.map(p=>p.ingredientId==='chicken'?{...p,available:false}:p);
  const blocked=planner.buildMenu({...input,retailProducts:soldOut});
  assert.equal(blocked.ok,false); assert.equal(blocked.status,'stock');
  const partial=planner.buildMenu({...input,stores:['Пятёрочка'],retailBranch:'E427',retailProducts:[]});
  assert.ok(partial.ok);
  assert.deepEqual(partial.retailQuote,{status:'partial',subtotalKop:0,totalKop:null});
});
test('a comfortably funded household week uses the same shared servings, extras and eligible card discount',()=>{
  const products=catalog.products.map(p=>p.id===sku ? {...p,available:true,
    promotion:{kind:'card',salePriceKop:40000,regularPriceKop:59990}} : p);
  const state={...profile,adults:2,children:1,shared:['lunch'],budget:9000,
    kcalLimit:2100,macroLimits:{protein:{min:60}},retailPricing:{hasCard:true}};
  const source={...catalog,products},product=treats.snapshot(products.find(p=>p.id===sku),source);
  const favoriteState={...state,treatDaysPerWeek:1,retailProducts:products,retailExtras:{'1445100176':1}};
  assert.ok(treats.saveRows(favoriteState,[{product,grams:200,reviewed:treats.reviewKey(product,state)}]));
  const favored=planner.buildMenu(favoriteState);
  const initial=planner.buildMenu({...state,retailProducts:products,retailExtras:favoriteState.retailExtras});
  state.savedWeekMenu={result:initial};
  assert.ok(swaps.commit(state,initial,3,1,product,200,true,source,{}));
  const result=repair.replan(swaps.apply(initial,state),state,3,source,{},favoriteState.retailExtras);
  assert.ok(favored.ok,favored.message); assert.ok(result.ok,result.reason);
  const basket=w=>retail.quote(w.shopping,products,favoriteState.retailExtras,[],{},state.retailPricing);
  const expected=basket(favored);
  const ready=expected.lines.find(line=>line.product.id===sku);
  assert.equal(ready.grams,530);
  assert.equal(ready.quantity,600);
  assert.equal(ready.sumKop,24000);
  assert.equal(expected.totalKop,result.totalKop);
  assert.deepEqual(result.week.days.map(d=>[d.kcal,d.macros]),favored.days.map(d=>[d.kcal,d.macros]));
});
