'use strict';
const model = require('../dist/receipt-week-model');
const food = require('../dist/receipt-week-food');
const {skus} = require('../dist/five-checkout-products');

function replacement(week, missing, savingsKop, tried) {
  const prior = model.evaluate(week);
  const choices = [];
  const priorities = new Set(['five-biscuit-apple','five-stick-apple','five-olivier-lunch','r11','r1']);
  const ids = Object.keys(food.recipes).filter(id =>
    Object.keys(food.recipes[id].grams).every(key => skus[key] && !missing.has(key)));
  const sweets = ['snickers','fiveStick','fiveBiscuit'];
  const salads = ['salad','fiveOlivier'];
  const contains = (grams,group) => group.some(id=>grams[id]>0);
  const initial=new Set(prior.basket.lines.map(l=>l.id));
  for (const [day,meals] of week.slots.entries()) {
    for (const slot of [1,3]) {
      const old = prior.days[day].meals[slot];
      const directlyMissing = Object.keys(old.grams).some(id=>missing.has(id));
      if(missing.size && !directlyMissing && !(slot===3 && missing.has('snickers'))) continue;
      for (const id of ids) {
        const next=food.recipes[id];
        if(id===meals[slot] || next.slot!==old.slot || week.base==='cold' && !next.coldReady) continue;
        if(contains(old.grams,sweets) && !contains(next.grams,sweets)) continue;
        if(contains(old.grams,salads) && !contains(next.grams,salads)) continue;
        const grams=Object.values(next.grams).reduce((a,b)=>a+b,0);
        const oldGrams=Object.values(old.grams).reduce((a,b)=>a+b,0);
        if(grams<oldGrams*.65 || grams>oldGrams*1.5) continue;
        const trial=model.preview(week,day,slot,id,{matchPortion:true});
        if(!trial.ok || !trial.changes.every(c=>{const m=model.portionMatch(c.before,c.after);return m.similar && m.closeNutrition;})) continue;
        const lines=trial.week.basket.lines;
        if(lines.some(l=>missing.has(l.id) || !skus[l.id])) continue;
        if(initial.has('salad') && !missing.has('salad') && !lines.some(l=>l.id==='salad')) continue;
        if(sweets.slice(0,2).some(k=>initial.has(k)) && !lines.some(l=>sweets.slice(0,2).includes(l.id)) && !missing.has('snickers') && !missing.has('fiveStick')) continue;
        const saved=prior.basket.totalKop-trial.week.basket.totalKop;
        const signature=JSON.stringify(lines.map(l=>[l.id,l.units]));
        if(saved<savingsKop || tried.has(signature)) continue;
        const size=model.portionMatch(old,trial.week.days[day].meals[slot]);
        choices.push({state:trial.state,signature,name:next.name,day,similarity:size.difference+size.nutritionGap,
          changes:trial.changes.length,priority:priorities.has(id),saved});
      }
    }
  }
  return choices.sort((a,b)=>a.changes-b.changes || b.priority-a.priority || a.similarity-b.similarity || b.saved-a.saved)[0];
}
module.exports={replacement};
