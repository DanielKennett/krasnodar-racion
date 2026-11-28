'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../dist/menu.js');
const prep = require('../dist/grill-prep.js');

const family = {adults:2, children:1, shared:['dinner'], equipment:['Электрогриль']};
const labels = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const choices = new Map();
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
