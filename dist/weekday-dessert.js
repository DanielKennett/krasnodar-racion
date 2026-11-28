(function(root) {
  'use strict';
  const shop = root.RetailShop || (typeof require === 'function' && require('./retail-shop.js'));
  const planner = root.MenuPlanner || (typeof require === 'function' && require('./menu.js'));
  const treats = root.StoreTreats || (typeof require === 'function' && require('./store-treats.js'));
  const repair = root.ProteinRepair || (typeof require === 'function' && require('./protein-repair.js'));
  const failure = reason => ({ok:false,reason});
  function apply(week,day,changes,dessert) {
    const meals = week.days[day].meals.slice();
    for (const {slot,meal} of changes) meals[slot] = meal;
    const kept = meals.filter(m=>!m.isWeekdayDessert);
    if (dessert) kept.push(dessert);
    return repair.replaceDayMeals(week,day,kept);
  }
  function plan(week,state,day,catalog,pantry,extras,selection) {
    const scope = shop.current(state);
    if (!week?.ok || !week.days[day] || !scope || scope.store !== catalog?.store ||
        scope.branch !== String(catalog.branch)) return failure('Проверь меню и выбранный филиал.');
    const input = {...state,retailProducts:catalog.products,retailPantry:pantry};
    const records = week.days.flatMap((d,i)=>d.meals.filter(m=>m.isWeekdayDessert && i!==day)
      .map(m=>({day:i,product:m.readyProduct,grams:m.portionGrams,reviewed:m.reviewed})));
    if (selection) records.push({...selection,day});
    const prepared = treats.prepareWeekdays({...input,weekdayDesserts:records});
    if (prepared.problem) return failure(prepared.problem);
    const item = prepared.dates.get(day);
    const dessert = item ? {...item,type:'snack',servings:1,isStoreTreat:true,isTreatMeal:false,
      cost:item.rubPerKg == null ? null : Math.round(item.rubPerKg * item.portionGrams / 10) / 100,
      ingredients:item.ingredients.map(p=>({...p,readyProduct:item.readyProduct,category:item.readyProduct.category}))} : null;
    const products = catalog.products.map(p=>p.available == null ? {...p,available:!!(p.manual && p.readyConfirmed)} : p);
    const budget = state.budget == null ? Infinity : Math.round(state.budget*100);
    const fits = d=>repair.withinLimits(d,week.macroLimits || {},week.kcalLimit);
    const base = apply(week,day,[],dessert);
    function verify(candidate,changes) {
      if (!candidate.days.every(fits)) return null;
      const q = shop.quote(candidate.shopping,products,extras,[],pantry,state.retailPricing);
      if (q.totalKop == null || q.totalKop > budget) return null;
      candidate.retailQuote = {status:'confirmed',subtotalKop:q.subtotalKop,totalKop:q.totalKop};
      if (candidate.storeTreatQuote || dessert) candidate.storeTreatQuote = treats.quoteSummary(q,[],state.budget);
      return {ok:true,local:true,day,changes,dessert,week:candidate,totalKop:q.totalKop};
    }
    let result = verify(base,[]);
    if (result) return result;
    const stocked = new Set(products.filter(shop.usable).map(p=>p.ingredientId));
    for (const [id,grams] of Object.entries(pantry)) if (grams > 0) stocked.add(id);
    const favorites = new Set(week.treatDaysPerWeek ? week.favoriteMealIds : []);
    const slots = [];
    for (const [slot,m] of week.days[day].meals.entries()) {
      if (m.type==='snack' || m.readyProduct || m.isReadySwap || m.isTreatMeal || m.isProteinRepair || m.isProteinAdjustment) continue;
      const options = planner.mealChoices(state,m.type,m.servings).filter(other=>!favorites.has(other.id) &&
        (other.id!==m.id || other.portionNote!==m.portionNote) && other.ingredients.every(i=>stocked.has(i.id)));
      options.sort((a,b)=>Number(b.id===m.id)-Number(a.id===m.id) || (b.macros.protein/b.kcal)-(a.macros.protein/a.kcal));
      slots.push({slot,m,options});
    }
    const current = base.days[day], keys = ['protein','fat','carbs'];
    function tryChanges(changes) {
      const totals = {kcal:current.kcal,kcalLimit:current.kcalLimit,macros:{...current.macros}};
      for (const {slot,meal} of changes) {
        const before = week.days[day].meals[slot];
        totals.kcal += meal.kcal-before.kcal;
        for (const k of keys) totals.macros[k] = Math.round((totals.macros[k]+meal.macros[k]-before.macros[k])*10)/10;
      }
      return fits(totals) && verify(apply(week,day,changes,dessert),changes);
    }
    for (const {slot,options} of slots) for (const meal of options) {
      result = tryChanges([{slot,meal}]);
      if (result) return result;
    }
    for (const [i,left] of slots.entries()) for (const right of slots.slice(i+1)) {
      for (const a of left.options) for (const b of right.options) {
        result = tryChanges([{slot:left.slot,meal:a},{slot:right.slot,meal:b}]);
        if (result) return result;
      }
    }
    if (week.days.some(d=>d.meals.some(m=>m.isProteinAdjustment)))
      return failure('С выбранной порцией и сохранённым добором белка подходящий вариант не найден. Попробуй другой вес или день.');
    return repair.replan(week,state,day,catalog,pantry,extras,records);
  }
  const api = {apply,plan};
  root.WeekdayDessert = api;
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
})(globalThis);
