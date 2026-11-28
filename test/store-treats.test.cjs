'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const treats = require('../dist/store-treats.js');
const {buildMenu} = require('../dist/menu.js');
const retail = require('../dist/retail-shop.js');
const data = require('./fixtures/magnit-992369-2026-11-28.json');
const products = treats.products(data);
const salad = products.find(p => p.id === '1000310526');
const snickers = products.find(p => p.id === '1000085322');
function setup(extra={}) {
  return {stores:['Магнит'],retailBranch:'992369',weekStart:'2026-11-23',adults:1,children:0,
    meals:['breakfast','lunch','dinner'],shared:[],equipment:['Плита','Духовка'],exclusions:[],diet:'all',
    treatDaysPerWeek:4,favoriteMealIds:[],retailProducts:data.products,budget:7000,...extra};
}
function select(state,rows) {
  state.storeTreatFavorites = {[treats.scopeKey(state)]:rows.map(([p,grams])=>({product:p,grams,reviewed:treats.reviewKey(p,state),allowUnavailable:true}))};
  return state;
}
const favoriteMeals = week => week.days.flatMap(d=>d.meals.filter(m=>m.isTreatMeal));
test('a priced week can reserve treat days before a store product is chosen', () => {
  const state = setup({treatDaysPerWeek:2,includeSnacks:true,snackKinds:[],kcalLimit:1500,treatExtraKcal:100});
  const week = buildMenu(state);
  assert.equal(week.ok,true,week.message);
  assert.equal(week.retailQuote.status,'confirmed');
  assert.ok(week.retailQuote.totalKop <= state.budget * 100);
  assert.equal(week.days.filter(day=>day.isTreatDay).length,2);
  assert.equal(favoriteMeals(week).length,0);
  assert.deepEqual(week.favoriteMealIds,[]);
  assert.ok(week.days.every(day=>day.kcal <= day.kcalLimit && day.kcalLimit === (day.isTreatDay ? 1600 : 1500)));
});
test('search by Russian or Latin brand finds the same exact 50.5 g SKU; checks source, portions and declared allergens',()=>{
  for (const query of ['Сникерс','snickers','СНИКЕРС 50']) assert.ok(treats.matches(snickers,query));
  assert.ok(treats.matches(salad,'крабовый с огурцом'));
  assert.equal(snickers.gramsPerPack,50.5);
  assert.ok(snickers.sourceUrl.includes(snickers.id));
  assert.deepEqual(treats.dose(snickers,50.5),{kcal:253,macros:{protein:4,fat:13,carbs:29.4}});
  const dairy=setup({exclusions:['Лактоза']});
  assert.match(treats.assess(snickers,dairy,50.5,'',true).problem,/Лактоза/);
  assert.match(buildMenu(select(dairy,[[snickers,50.5]])).message,/Лактоза/);
  assert.ok(treats.assess(salad,dairy,200,'',true).restriction.traces.includes('Лактоза'));
  assert.match(treats.assess(salad,dairy,200,treats.reviewKey(salad,dairy),false).problem,/налич/);
});
test('rotate two shop SKUs and a real recipe, preserve exact treat count, ordinary daily snack and complete adult macro sums',()=>{
  const state=select(setup({retailPantry:{['ready:'+salad.id]:400},treatDaysPerWeek:6,favoriteMealIds:['lentil-soup'],includeSnacks:true,snackKinds:['fruit'],
   kcalLimit:2300,macroLimits:{protein:{min:40}}}),[[salad,200],[snickers,50.5]]);
  const w=buildMenu(state); assert.ok(w.ok,w.message);
  const fav=favoriteMeals(w);
  assert.equal(fav.length,6);
  for (const id of ['lentil-soup','store-treat:'+salad.id,'store-treat:'+snickers.id]) assert.equal(fav.filter(x=>x.id===id).length,2);
  const summary=w.storeTreatQuote;
  assert.equal(summary.status,'confirmed');
  const q=retail.quote(w.shopping,data.products,{},[],state.retailPantry);
  assert.equal(summary.estimatedKop,q.subtotalKop);
  for (const day of w.days) {
    assert.equal(day.meals.filter(m=>m.snackKind==='fruit').length,1);
    assert.equal(day.meals.filter(m=>['breakfast','lunch','dinner'].includes(m.type)).length,3);
    assert.equal(day.kcal,day.meals.reduce((n,m)=>n+m.kcal,0)); assert.ok(day.kcal<=2300);
    for(const key of ['protein','fat','carbs']) assert.equal(day.macros[key],Math.round(day.meals.reduce((n,m)=>n+m.macros[key],0)*10)/10);
  }
  assert.equal(w.shopping.find(r=>r.sku===snickers.id).grams,101);
  assert.equal(q.lines.find(l=>l.product.id===snickers.id).quantity,2);
  assert.equal(q.used.find(r=>r.sku===salad.id).grams,400);
  assert.ok(!q.lines.some(r=>r.product.id===salad.id));
  const short=buildMenu({...state,retailPantry:{['ready:'+salad.id]:399}});
  assert.equal(short.status,'treat');
});
test('store inventory, branch, approvals, disabled treats and legacy recipe preference remain isolated',()=>{
  const state=select(setup({treatDaysPerWeek:2}),[[snickers,25.2]]);
  const persisted=JSON.parse(JSON.stringify(state));
  let w=buildMenu(persisted);
  assert.equal(w.storeTreatQuote.status,'confirmed');
  const need=w.shopping.find(r=>r.sku===snickers.id);
  assert.equal(need.grams,50.4);
  const q=retail.quote([need],data.products);assert.equal(q.lines[0].quantity,1);
  w=buildMenu({...state,retailPantry:{['ready:'+snickers.id]:50.4}});
  const withPantry=retail.quote(w.shopping,data.products,{},[],{['ready:'+snickers.id]:50.4});
  assert.ok(withPantry.used.find(x=>x.sku===snickers.id));assert.equal(w.storeTreatQuote.subtotalKop,withPantry.totalKop);
  assert.equal(treats.selected({...state,retailBranch:'992301'}).length,0);
  assert.equal(buildMenu({...state,treatDaysPerWeek:0}).shopping.some(x=>x.sku),false);
  assert.equal(buildMenu({...state,storeTreatFavorites:undefined,favoriteMealIds:['lentil-soup']}).ok,true);
  const changed={...state,retailProducts:data.products.filter(p=>p.id!==snickers.id)};
  const record=treats.selected(changed)[0];
  treats.saveRows(changed,[{...record,allowUnavailable:false}]);
  assert.equal(buildMenu(changed).status,'treat');
});
test('calorie and macro limits include an extra branded dessert; known full basket exceeding budget is flagged',()=>{
  const state=select(setup({meals:['lunch'],treatDaysPerWeek:7}),[[snickers,50.5]]);
  const energy=buildMenu({...state,kcalLimit:100});
  assert.equal(energy.ok,false);
  assert.equal(energy.status,'calories');
  const carbs=buildMenu({...state,macroLimits:{carbs:{max:20}}});
  assert.equal(carbs.ok,false); assert.equal(carbs.status,'macros');
  const cheap=buildMenu({...state,budget:1});
  assert.equal(cheap.ok,false);assert.equal(cheap.status,'budget');
  assert.ok(cheap.minBudget>300);
});
test('an old favorite cannot bypass current stock, even when an old approval is saved',()=>{
  const state=select(setup({meals:['lunch'],treatDaysPerWeek:7}),[[{...salad,available:true,readyConfirmed:true,stockPacks:10},200]]);
  const result=buildMenu(state);
  assert.equal(result.ok,false);
  assert.equal(result.status,'treat');
  assert.match(result.message,/наличии|запас/);
});
test('incomplete nutrition and missing current prices prevent a confirmed retail week',()=>{
  const changed={...salad,kcal:null};
  const noLabel=select(setup({retailProducts:[]}),[[changed,100]]);
  assert.equal(buildMenu(noLabel).status,'treat');
  const noPrice={...salad,priceKop:null,available:null,stockPacks:null};
  const input=select(setup({treatDaysPerWeek:2,retailProducts:data.products.map(p=>p.id===salad.id?noPrice:p)}),[[noPrice,180]]);
  const w=buildMenu(input);assert.equal(w.status,'stock');assert.ok(w.message.includes(salad.name));
  const items=treats.prepare(input).items;
  const q=retail.quote(items[0].ingredients,input.retailProducts);
  assert.equal(treats.quoteSummary(q,items,input.budget).status,'partial');
  assert.equal(q.missing[0].unavailable,false);
});
test('saving a sold-out new favorite requires the requested portion in the home inventory',()=>{
  const state=setup({retailPantry:{['ready:'+salad.id]:150}});
  const rec={product:salad,grams:200,reviewed:treats.reviewKey(salad,state),allowUnavailable:true};
  assert.equal(treats.saveRows(state,[rec]),false);
  assert.deepEqual(treats.selected(state),[]);
  assert.equal(treats.saveRows(state,[{...rec,grams:150}]),true);
  assert.equal(treats.selected(state)[0].grams,150);
});
test('price-only manual groceries keep the whole basket conditional even when the treat is in stock',()=>{
  const item=treats.portionItem(snickers,50.5);
  const rice={id:'manual-rice',ingredientId:'rice',unit:'pack',gramsPerPack:300,priceKop:5000,manual:true,available:null};
  const rows=[...item.ingredients,{id:'rice',grams:100}];
  const quote=retail.quote(rows,[snickers,rice]);
  assert.equal(treats.quoteSummary(quote,[item],500).status,'conditional');
  const seen=retail.quote(rows,[snickers,{...rice,readyConfirmed:true}]);
  assert.equal(treats.quoteSummary(seen,[item],500).status,'confirmed');
});
