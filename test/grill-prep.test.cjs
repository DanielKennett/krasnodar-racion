'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../dist/menu.js');
const prep = require('../dist/grill-prep.js');

const family = {adults:2, children:1, shared:['dinner'], equipment:['Электрогриль']};
const labels = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
test('oven and frying batches use the actual quantities, selected appliance and recipe of each meal', () => {
  const settings={...family,equipment:['Сковорода на плите','Духовка'],grillPrepDays:2};
  const choices=planner.mealChoices(settings,'dinner');
  const oven=choices.find(r=>r.id==='salmon-rice');
  const pan=choices.find(r=>r.id==='chicken-egg-fold');
  assert.ok(pan && oven,'both selections must produce cooked dishes');
  const days=[{day:labels[0],meals:[oven,pan]},{day:labels[1],meals:[structuredClone(oven)]}];
  const [block]=prep.sessions(days,2,settings);
  assert.equal(block.batches.length,2);
  const fish=block.batches.find(b=>b.tool==='Духовка');
  assert.equal(fish.uses.length,2);
  assert.equal(fish.ingredients[0].grams,oven.ingredients[0].grams*2);
  assert.ok(block.batches.some(b=>b.tool==='Сковорода на плите' && b.method===pan.method));
  assert.ok(prep.exportLines(days,settings).some(line=>line.includes('Духовка')));
  const solo=prep.sessions(days,2,{...settings,equipment:['Духовка']});
  assert.equal(solo[0].batches.length,1);
  assert.equal(solo[0].days[0].meals[1].status,'daily');
});
test('a heated grill pan has suitable recipes, and strict minimal cooking offers quick oven and skillet meals', () => {
  const query=equipment=>planner.eligibleRecipes({equipment,meals:['dinner'],minimalCooking:true,maxCookMinutes:15});
  for(const tool of ['Сковорода на плите','Духовка']) {
    assert.ok(query([tool]).some(r=>r.equipment.includes(tool)),tool);
  }
  const grillPan=query(['Плита','Сковорода-гриль']).find(r=>r.equipment.includes('Сковорода-гриль'));
  assert.ok(grillPan);
  assert.equal(planner.selectedTool(grillPan,['Плита','Сковорода-гриль']),'Сковорода-гриль');
  assert.ok(query(['Сковорода-гриль']).every(r=>!r.equipment.length));
});
test('daily sessions and a two-day batch schedule both respect the tight oven-and-frying week with a snack', () => {
  const data=require('./fixtures/magnit-992369-2026-11-28.json');
  const settings={equipment:['Сковорода на плите','Духовка'],adults:1,meals:['breakfast','lunch','dinner'],
    budget:2800,kcalLimit:1500,macroLimits:{protein:{min:160}},maxCookMinutes:15,minimalCooking:true,
    retailProducts:data.products,stores:['Магнит'],retailBranch:'992369',retailPricing:{hasCard:true},
    weekStart:'2026-11-23',includeSnacks:true,snackKinds:['fruit','cookies']};
  const w=planner.buildMenu(settings);
  assert.ok(w.ok,w.message);
  assert.ok(w.retailQuote.totalKop<=280000);
  assert.ok(w.days.every(d=>d.kcal<=1500 && d.macros.protein>=160));
  assert.ok(new Set(w.days.flatMap(d=>d.meals.map(m=>m.id))).size>4);
  assert.equal(prep.sessions(w.days,1,settings).length,7);
  assert.equal(prep.sessions(w.days,2,settings).length,4);
});
const choices = new Map();
test('oven-only batch cooking and frying without snacks offer more than four mains on a modest budget', () => {
  const catalog=require('./fixtures/magnit-992369-2026-11-28.json');
  for(const [equipment,maxCookMinutes] of [[['Духовка'],30],[['Сковорода на плите','Духовка'],15]]) {
    const settings={equipment,maxCookMinutes,minimalCooking:maxCookMinutes===15,adults:1,meals:['breakfast','lunch','dinner'],
      kcalLimit:1500,macroLimits:{protein:{min:160}},budget:2800,retailProducts:catalog.products,
      stores:['Магнит'],retailBranch:'992369',retailPricing:{hasCard:true},weekStart:'2026-11-23'};
    const w=planner.buildMenu(settings);
    assert.ok(w.ok,w.message);
    assert.ok(w.retailQuote.totalKop<=280000 && w.days.every(d=>d.kcal<=1500 && d.macros.protein>=160));
    assert.ok(new Set(w.days.flatMap(d=>d.meals.map(m=>m.id))).size>4,equipment.join(', '));
  }
});
function meal(id, type = 'lunch') {
  if (!choices.has(type)) choices.set(type, planner.mealChoices(family, type, type === 'dinner' ? 2.65 : 1));
  return structuredClone(choices.get(type).find(item => item.id === id));
}
function week() {
  const days = labels.map(day => ({day, meals:[meal('grill-open-chicken-bean-toast')]}));
  days[1].meals = [meal('grill-chicken-carrot-slaw','dinner')];
  days[2].meals = [meal('grill-chicken-oat-flatcakes','dinner'), meal('grill-apple-oat-cookie','snack')];
  return {days,shopping:[{id:'chicken',grams:123}],totalCost:1200};
}
test('two- and three-day sessions use the current meal weights and cover each slot once', () => {
  const result = week();
  result.days[1].meals[0].ingredients[0].grams += 40;
  const before = structuredClone(result);
  for (const [span,lengths] of [[2,[2,2,2,1]],[3,[3,3,1]]]) {
    const sessions = prep.sessions(result.days,span,family);
    assert.deepEqual(sessions.map(s => s.days.length),lengths);
    assert.deepEqual(sessions.flatMap(s => s.days.map(day => day.name)),labels);
    const first = sessions[0], fillet = first.batches.find(b => b.key === 'chicken');
    assert.deepEqual(fillet.ingredients.map(i=>[i.id,i.grams]),[
      ['chicken',result.days[0].meals[0].ingredients[0].grams + result.days[1].meals[0].ingredients[0].grams]
    ]);
    assert.equal(fillet.uses.length,2);
    const dinner = first.days[1].meals[0];
    assert.deepEqual(dinner.portions,{adults:2,children:1,servings:2.65});
    assert.equal(dinner.fresh.find(i=>i.id==='apple').grams,result.days[1].meals[0].ingredients.find(i=>i.id==='apple').grams);
    assert.deepEqual(first.days[0].meals[0].portions,{adults:1,children:0,servings:1});
    assert.equal(sessions.flatMap(s=>s.days.flatMap(d=>d.meals)).length,8);
  }
  assert.deepEqual(result,before);
});
test('raw components and fresh additions reconcile for every grill recipe, including split ingredients', () => {
  const gramsOf = rows => {
    const grams = {};
    for (const row of rows) grams[row.id] = (grams[row.id] || 0) + Math.round(row.grams*100);
    return grams;
  };
  for (const recipe of planner.recipes.filter(r=>r.equipment.includes('Электрогриль'))) {
    const entry = meal(recipe.id,recipe.meals.includes('dinner') ? 'dinner' : recipe.meals[0]);
    const [session] = prep.sessions([{day:'Понедельник',meals:[entry]}],3,family);
    const slot = session.days[0].meals[0];
    assert.deepEqual(gramsOf([...slot.fresh,...slot.prepared]),gramsOf(entry.ingredients),recipe.id);
    assert.deepEqual(gramsOf(session.batches.flatMap(b=>b.ingredients)),gramsOf(slot.prepared),recipe.id);
  }
});
test('a ready replacement, a dessert from the store and a cold meal require no grill ingredients', () => {
  const result = week(), replaced = result.days[0].meals[0];
  const ready = {...replaced,id:'ready:1',name:'Салат',readyProduct:{id:'1'},isReadySwap:true};
  const sweet = {...ready,id:'ready:2',name:'Эклер',isReadySwap:false,isStoreTreat:true,storeTreatKind:'dessert'};
  result.days[0].meals = [ready,sweet,{...replaced,id:'cold',equipment:[]}];
  const [session] = prep.sessions(result.days,2,family);
  assert.deepEqual(session.days[0].meals.map(m=>m.status),['ready','ready','daily']);
  assert.equal(session.days[0].meals[1].label,'Десерт');
  assert.equal(session.batches.length,1);
  assert.equal(session.batches[0].ingredients[0].grams,result.days[1].meals[0].ingredients[0].grams);
});
test('a saved ready swap on a generated week removes just its grill allocation and restoring returns it', () => {
  const swaps = require('../dist/meal-swap.js');
  const catalog = require('./fixtures/magnit-992369-2026-11-28.json');
  const product = swaps.snapshot(catalog.products.find(p => p.id === '1000310526'),catalog);
  const state = {...family,stores:['Магнит'],retailBranch:'992369',weekStart:'2026-11-23',
    exclusions:[],diet:'all',budget:60000,retailPantry:{['ready:'+product.id]:300},minimalCooking:true,
    includeSnacks:true,snackKinds:['cookies'],maxCookMinutes:15,grillPrepDays:3};
  const raw = planner.buildMenu(state);
  assert.ok(raw.ok,raw.message);
  const schedule = prep.sessions(raw.days,3,state);
  const index = schedule[0].days.findIndex(d=>d.meals.some(m=>m.status==='prepped' && m.label==='Обед'));
  assert.ok(index>=0);
  const slot = raw.days[index].meals.findIndex(m=>m.type==='lunch');
  assert.ok(swaps.commit(state,raw,index,slot,product,150));
  const replaced = swaps.apply(raw,state);
  const after = prep.sessions(replaced.days,3,state);
  assert.equal(after[0].days[index].meals[slot].status,'ready');
  assert.equal(after[0].days[index].meals[slot].toServe[0].grams,150);
  assert.deepEqual(after.slice(1),schedule.slice(1));
  assert.ok(after[0].batches.every(b=>b.uses.every(u=>u.day!==raw.days[index].day || u.label!=='Обед')));
  assert.ok(prep.exportLines(replaced.days,state).some(line=>line.includes('Из магазина — отмерь 150 г')));
  assert.ok(swaps.restore(state,raw,index,slot));
  assert.deepEqual(prep.sessions(swaps.apply(raw,state).days,3,state),schedule);
});
