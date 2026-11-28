(function(root) {
  'use strict';
  const retail = root.RetailShop || require('./retail-shop');
  const swaps = root.MealSwap || require('./meal-swap');
  const treats = root.StoreTreats || require('./store-treats');
  const repair = root.ProteinRepair || require('./protein-repair');
  const planner = root.MenuPlanner || require('./menu');
  const fail = reason => ({ok:false,reason});
  const salad = p => p?.readyKind==='salad' || /(?:^|[^а-яё])(?:салат|винегрет|морская капуста|морковь по-корейски)(?:$|[^а-яё])/iu.test(p?.name || '');
  const confirmed = p => p?.available === true || p?.manual === true && p?.readyConfirmed === true;
  const number = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
  const rub = kop => number(kop/100) + ' ₽';
  const moneyForGrams = (p,grams,unitPrice) => Math.round(unitPrice * grams / (p.unit==='kg' ? 1000 : p.gramsPerPack));
  function sameBranch(state,catalog) {
    const active=retail.current(state);
    return active && active.store===catalog?.store && active.branch===String(catalog.branch);
  }
  function offers(state,catalog,source,grams) {
    if (!sameBranch(state,catalog) || !salad(source) || !(grams>0)) return [];
    const keywords = ['огур','краб','сурими','кукуруз','яйц','яич','рыб','майонез'];
    const terms = p => {
      const main=(p.ingredientsText || '').split(/возможн|может содерж|могут содерж/iu)[0];
      return keywords.filter(word => (p.name+' '+main).toLowerCase().includes(word));
    };
    const want = terms(source);
    const results=[];
    for (const item of catalog.products || []) {
      if (String(item.id)===String(source.id) || !salad(item) || treats.kind(item)!=='dish' || item.chainOnly ||
          !confirmed(item) || !retail.usable(item) || !swaps.fullNutrition(item)) continue;
      const product=treats.snapshot(item,catalog), restriction=swaps.restrictions(product,state);
      if (restriction.conflicts.length) continue;
      const purchase=retail.purchase(product,grams,0,state.retailPricing || retail.pricing(state));
      if (product.unit==='pack' && Number.isInteger(product.stockPacks) && product.stockPacks<purchase.quantity) continue;
      results.push({product,restriction,purchase,grams,dose:treats.dose(product,grams),
        portionKop:moneyForGrams(product,grams,purchase.unitPriceKop),score:terms(item).filter(t=>want.includes(t)).length});
    }
    return results.sort((a,b)=>b.score-a.score || b.dose.macros.protein-a.dose.macros.protein ||
      a.purchase.sumKop-b.purchase.sumKop || a.product.name.localeCompare(b.product.name,'ru'));
  }
  function blocked(state,catalog,week,pantry={}) {
    if (!sameBranch(state,catalog)) return [];
    const targets = new Map();
    function add(p,grams,day=null) {
      if (!salad(p) || targets.has(p.id)) return;
      const item=catalog.products.find(candidate=>String(candidate.id)===String(p.id));
      const required=week?.shopping?.find(row=>String(row.sku)===String(p.id))?.grams ?? grams;
      if ((pantry['ready:'+p.id] || 0)>=required) return;
      if (item && confirmed(item) && retail.usable(item) && !retail.stockIssue(item,required,pantry)) return;
      targets.set(p.id,{product:p,grams,day});
    }
    for (const [day,d] of (week?.days || []).entries()) for (const meal of d.meals) {
      if ((meal.isReadySwap || meal.isTreatMeal) && meal.readyProduct) add(meal.readyProduct,meal.portionGrams,day);
    }
    if (!week?.ok && state.treatDaysPerWeek) for (const row of treats.selected(state)) add(row.product,row.grams);
    return [...targets.values()];
  }
  function replaceTreats(week,sourceId,product) {
    if (!week?.ok) return week;
    let next=week;
    for (const [day,d] of week.days.entries()) {
      if (!d.meals.some(m=>m.isTreatMeal && m.readyProduct?.id===sourceId)) continue;
      const meals=d.meals.map(m=>{
        if (!m.isTreatMeal || m.readyProduct?.id!==sourceId) return m;
        const item=treats.portionItem(product,m.portionGrams);
        const grams=Math.round(m.portionGrams*m.servings*100)/100;
        return {...m,...item,cost:moneyForGrams(product,grams,product.priceKop)/100,
          ingredients:[{...item.ingredients[0],grams,category:product.category,readyProduct:product}]};
      });
      next=repair.replaceDayMeals(next,day,meals);
    }
    return next;
  }
  function plan(base,week,state,catalog,pantry,extras,target,productId,reviewed) {
    const option=offers(state,catalog,target.product,target.grams).find(o=>o.product.id===productId);
    if (!option) return fail('Для этой порции нет салата с подтверждёнными наличием, ценой и КБЖУ в выбранном филиале.');
    const {product}=option, sourceId=target.product.id;
    const input={...state,retailProducts:catalog.products,retailPricing:state.retailPricing || retail.pricing(state),
      retailPantry:pantry,retailExtras:extras};
    const issue=treats.assess(product,input,target.grams,reviewed,false).problem;
    if (issue) return fail(issue);
    const previous=treats.selected(state);
    const hasTreat=week?.ok ? week.days.some(d=>d.meals.some(m=>m.isTreatMeal && m.readyProduct?.id===sourceId)) : state.treatDaysPerWeek>0;
    const changeFavorite=!target.add && hasTreat && previous.some(r=>r.product.id===sourceId);
    if (changeFavorite) {
      if (previous.some(r=>r.product.id===product.id)) return fail('Этот салат уже выбран для другого читмила.');
      input.storeTreatFavorites={...state.storeTreatFavorites,[treats.scopeKey(state)]:previous.map(r=>
        r.product.id===sourceId ? {...r,product,reviewed,allowUnavailable:false} : r)};
    }
    let solved;
    if (base?.ok && week?.ok) {
      const nextBase=target.add ? base : replaceTreats(base,sourceId,product);
      input.savedWeekMenu={result:nextBase};
      const pins=swaps.pins(base,state).map(pin=>!target.add && pin.product.id===sourceId ? {...pin,product} : pin);
      if (target.add) {
        const {day,slot}=target.add, original=base.days[day]?.meals[slot];
        if (!original || original.isTreatMeal || original.isProteinSnack || original.isWeekdayDessert)
          return fail('Этот приём пищи уже закреплён. Выбери другой приём.');
        const index=pins.findIndex(p=>p.day===day && p.slot===slot);
        const pin={day,slot,grams:target.grams,product};
        if (index<0) pins.push(pin); else pins[index]=pin;
      }
      if (!swaps.rebase(input,nextBase,pins)) return fail('Не удалось восстановить закреплённые приёмы пищи.');
      solved=repair.replan(swaps.apply(nextBase,input),input,target.day,catalog,pantry,extras);
    } else {
      if (!changeFavorite) return fail('Чтобы проверить замену обеда, сначала собери неделю.');
      const built=planner.buildMenu(input);
      if (!built.ok) return fail(built.message);
      solved={ok:true,week:built,baseWeek:built,pins:[],dayRepairs:[]};
    }
    if (!solved.ok) return solved;
    const q=retail.quote(solved.week.shopping,catalog.products,extras,[],pantry,input.retailPricing);
    const line=q.lines.find(row=>String(row.product.id)===product.id);
    if (q.totalKop==null || q.lines.some(row=>!confirmed(row.product))) return fail('Не удалось подтвердить наличие и цену всей корзины.');
    if (input.budget!=null && q.totalKop>input.budget*100 || solved.week.days.some(d=>!repair.withinLimits(d,solved.week.macroLimits,solved.week.kcalLimit)))
      return fail('С этой порцией пока не удалось подобрать семь дней в заданных пределах калорий, БЖУ и бюджета.');
    const firstDay=solved.week.days.findIndex(d=>d.meals.some(m=>m.readyProduct?.id===product.id));
    if (firstDay<0) return fail('Не удалось закрепить выбранный салат в меню.');
    return {...solved,firstDay,totalKop:q.totalKop,saladLine:line || null,portionKop:moneyForGrams(product,target.grams,line?.unitPriceKop ?? option.purchase.unitPriceKop),
      ...(changeFavorite ? {favoriteRows:treats.selected(input)} : {})};
  }
  function portionText(option) {
    const {dose,grams}=option;
    return number(grams)+' г · '+number(dose.kcal)+' ккал · Б '+number(dose.macros.protein)+' г · Ж '+
      number(dose.macros.fat)+' г · У '+number(dose.macros.carbs)+' г. Стоимость порции по весу — '+rub(option.portionKop)+'.';
  }
  function packText(product,line) {
    return line ? (product.unit==='kg' ? number(line.quantity)+' г' : number(line.quantity)+' уп. по '+number(product.gramsPerPack)+' г')+
      ' · '+rub(line.sumKop)+(line.savingsKop ? ' · скидка '+rub(line.savingsKop) : '') : 'порция из домашних запасов · 0 ₽';
  }
  const api={salad,offers,blocked,plan,portionText,packText};
  root.SaladReplacement=api;
  if (typeof module!=='undefined') module.exports=api;
})(globalThis);
