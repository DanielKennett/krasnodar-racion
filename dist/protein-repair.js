(function (root) {
  'use strict';
  const planner = root.MenuPlanner || (typeof require === 'function' && require('./menu.js'));
  const retail = root.RetailShop || (typeof require === 'function' && require('./retail-shop.js'));
  const keys = ['protein','fat','carbs'];
  const round = (n, scale = 100) => Math.round((n + Number.EPSILON) * scale) / scale;
  const known = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const money = kop => (kop / 100).toLocaleString('ru-RU',{maximumFractionDigits:2}) + ' ₽';
  const pinned = meal => meal.isTreatMeal || meal.isReadySwap || meal.readyProduct || meal.ingredients.some(p => p.sku);
  const totalCost = rows => rows.every(r => known(r.cost)) ? round(rows.reduce((sum,r) => sum + r.cost,0)) : null;
  const failure = reason => ({ok:false, changes:[], reason});
  const stockForPlanning = p => p.available == null ? {...p,available:p.manual === true && p.readyConfirmed === true} : p;

  function nutrition(meals) {
    return {kcal:meals.reduce((sum,m) => sum + m.kcal,0), macros:Object.fromEntries(keys.map(k =>
      [k,meals.reduce((sum,m) => sum + Math.round(10 * m.macros[k]),0) / 10]))};
  }

  function withinLimits(day,limits,kcalLimit) {
    return day.kcal <= (day.kcalLimit ?? kcalLimit ?? Infinity) && keys.every(k=>
      day.macros[k] >= (limits[k]?.min ?? 0) && day.macros[k] <= (limits[k]?.max ?? Infinity));
  }

  function shoppingAfter(shopping, before, after) {
    const delta = new Map(), added = new Map();
    for (const [meals,sign] of [[before,-1],[after,1]]) {
      for (const meal of meals) for (const part of meal.ingredients) {
        delta.set(part.id,(delta.get(part.id) || 0) + sign * Math.round(100 * part.grams));
        if (sign > 0) added.set(part.id,part);
      }
    }
    const originals = new Map(shopping.map(row => [row.id,row]));
    const result = [];
    for (const id of new Set([...originals.keys(),...added.keys()])) {
      const row = originals.get(id), change = delta.get(id) || 0;
      if (!change && row) { result.push(row); continue; }
      const grams = (Math.round(100 * (row?.grams || 0)) + change) / 100;
      if (grams <= 0) continue;
      const part = added.get(id), food = planner.ingredientInfo(id);
      const ready = part?.readyProduct;
      const readyPrice = known(ready?.priceKop) ? (ready.unit === 'kg' ? ready.priceKop / 100 :
        (ready.gramsPerPack > 0 ? 10 * ready.priceKop / ready.gramsPerPack : null)) : null;
      const price = row?.rubPerKg ?? food?.price ?? readyPrice ?? (known(row?.cost) ? row.cost * 1000 / row.grams : null);
      result.push({...row,...(row ? {} : part), id, name:row?.name || part?.name || food?.name,
        category:row?.category || food?.category || part?.category, grams,
        ...(known(price) ? {rubPerKg:price,cost:round(grams * price / 1000)} : {cost:null})});
    }
    return result;
  }

  function updateDay(week, di, changes, pinning = false) {
    const day = week?.days?.[di];
    if (!day || !Array.isArray(changes) || !changes.length) return week;
    const meals = [...day.meals], changedSlots = [], oldMeals = [], newMeals = [];
    for (const {slot,meal} of changes) {
      if (!meal || !Array.isArray(meal.ingredients) || !known(meal.kcal) || !keys.every(k => known(meal.macros?.[k]))) return week;
      if (slot === null) {
        if (meal.type !== 'snack' || !meal.isProteinSnack || meals.some(m => m.isProteinSnack)) return week;
        changedSlots.push(meals.length);
        meals.push(meal);
      } else {
        if (!Number.isInteger(slot) || !meals[slot] || changedSlots.includes(slot) || meals[slot].type !== meal.type ||
            (!pinning && pinned(meals[slot]))) return week;
        oldMeals.push(meals[slot]);
        changedSlots.push(slot);
        meals[slot] = meal;
      }
      newMeals.push(meal);
    }
    const shopping = shoppingAfter(week.shopping,oldMeals,newMeals);
    const cost = totalCost(shopping);
    const days = [...week.days], otherCosts = totalCost(days.filter((_,i) => i !== di));
    const localCost = totalCost(meals);
    if (cost !== null && otherCosts !== null && localCost !== null) {
      // Attribute the planner's fractional kopecks to the edited portion only.
      const index = changedSlots.at(-1);
      meals[index] = {...meals[index],cost:round(meals[index].cost + cost - otherCosts - localCost)};
    }
    days[di] = {...day, meals, ...nutrition(meals), cost:totalCost(meals)};
    return {...week,days,shopping,totalCost:cost};
  }
  const apply = (week,di,changes) => updateDay(week,di,changes);

  // Single adult servings. Whole eggs advance in units, other portions by a gram.
  const snackFoods = [
    ['chicken','Куриные полоски',60,200,12,['Плита','Электрогриль'],'Пока греется контактный гриль или сковорода, нарежьте охлаждённое филе полосками до 5 мм. Выложите в один слой и обжарьте до 74 °C внутри. Можно приготовить рядом с основной порцией курицы.',true],
    ['turkey','Ломтики индейки',60,180,12,['Плита','Электрогриль'],'Пока греется контактный гриль или сковорода, нарежьте филе поперёк волокон ломтиками до 5 мм. Выложите в один слой и обжарьте до 74 °C внутри.',true],
    ['pollock','Припущенный минтай',70,200,14,['Плита'],'Доведите немного воды до кипения в сковороде. Положите тонкое отдельное филе, прикройте и готовьте до 63 °C в центре.',false],
    ['readyChicken','Готовая куриная грудка ломтиками',50,180,2,[],'Взвесьте порцию готовой к употреблению куриной грудки и нарежьте ломтиками.',true],
    ['tunaTin','Тунец в собственном соку',45,160,3,[],'Слейте жидкость и взвесьте мякоть тунца. Разделите её вилкой на кусочки.',true],
    ['curd','Творог без добавок',70,200,2,[],'Взвесьте творог и разомните вилкой.',true],
    ['egg','Яйцо вкрутую',50,100,13,['Плита'],'Опустите яйцо в кипящую воду, варите 10 минут. Охладите, очистите и взвесьте съедобную часть.',false],
    ['bean','Пюре из готовой фасоли',70,180,3,[],'Слейте жидкость с готовой фасоли. Разомните вилкой, добавляя по ложке питьевой воды.',true],
    ['chickpea','Нутовая паста',70,180,3,[],'Слейте жидкость с консервированного нута. Разомните зёрна с небольшим количеством питьевой воды.',true]
  ];

  function snackGroups(state) {
    const excluded = planner.getExcludedProducts(state.exclusions || []);
    if (excluded.unknown.length) return [];
    const diets = {vegan:0,vegetarian:1,fish:2,all:3};
    const tools = new Set(state.equipment || ['Плита']);
    const groups = [];
    for (const [id,name,min,max,minutes,equipment,method,simple] of snackFoods) {
      const food = planner.ingredientInfo(id), recipeId = 'protein-snack-' + id;
      if (!food || excluded.ids.includes(id) || diets[food.diet] > diets[state.diet || 'all'] ||
          state.dislikes?.includes(recipeId) || (state.minimalCooking && !simple) ||
          (state.maxCookMinutes > 0 && minutes > state.maxCookMinutes) ||
          (equipment.length && !equipment.some(tool => tools.has(tool)))) continue;
      const options = [];
      for (let grams = min; grams <= max; grams += id === 'egg' ? 50 : 1) {
        options.push({id:recipeId,type:'snack',name,servings:1,minutes,method,equipment:equipment.filter(tool=>tools.has(tool)),portionGrams:grams,
          isTreatMeal:false,isProteinSnack:true,isProteinRepair:true,snackKind:null,portionNote:grams + ' г на взрослую порцию.',
          kcal:Math.ceil(food.energy * grams / 100),macros:Object.fromEntries(keys.map(k =>
            [k,Math.round(grams * Math.round(100 * food.macrosPer100g[k]) / 1000) / 10])),
          cost:round(grams * food.price / 1000),ingredients:[{id,name:food.name,grams}]});
      }
      groups.push(options);
    }
    return groups;
  }

  function assess(shopping, products, pantry, extras, pricing) {
    const quote = retail.quote(shopping,products,extras,[],pantry,pricing);
    if (quote.totalKop !== null) return {conditional:false,totalKop:quote.totalKop,estimatedTotalKop:null,
      subtotalKop:quote.totalKop,conditionalKop:0,missing:[]};
    return null;
  }

  function find(week, state, di, catalog, pantry = {}, extras = {}) {
    const day = week?.days?.[di];
    if (!day || !Array.isArray(catalog?.products)) return failure('Для расчёта выберите день и загрузите каталог магазина.');
    const scope = retail.current(state);
    if (!scope || catalog.store !== scope.store || String(catalog.branch) !== String(scope.branch))
      return failure('Цены относятся к другому магазину. Загрузите каталог выбранного филиала.');
    const limits = week.macroLimits || state.macroLimits || {}, target = Number(limits.protein?.min);
    if (!(target > 0)) return failure('Для добора нужен заданный минимум белка.');
    if (week.days.some((d,i)=>i!==di && !withinLimits(d,limits,week.kcalLimit ?? state.kcalLimit)))
      return failure('Дневные ограничения нарушены и в другие дни. Пересоберите неделю с закреплёнными блюдами.');
    const kcalLimit = day.kcalLimit ?? week.kcalLimit ?? state.kcalLimit ?? Infinity;
    const fits = (base,snack) => base.kcal + (snack?.kcal || 0) <= kcalLimit && keys.every(k => {
      const value = round(base.macros[k] + (snack?.macros[k] || 0),10);
      return value >= (limits[k]?.min ?? 0) && value <= (limits[k]?.max ?? Infinity);
    });
    if (fits(day)) return failure('В этот день минимум белка уже набран и остальные дневные ограничения соблюдены.');
    const products = catalog.products.map(stockForPlanning);
    const quantityOffers = new Set(products.filter(p => p.promotion?.kind?.includes('quantity') && retail.usable(p))
      .map(p => p.ingredientId));
    const available = new Set(products.filter(retail.usable).map(p => p.ingredientId));
    for (const [id, grams] of Object.entries(pantry)) if (grams > 0) available.add(id);
    const buyable = meal => meal.ingredients.every(p => available.has(p.id));
    const fixed = [];
    for (const meal of week.days.flatMap(d => d.meals).filter(pinned)) {
      for (const part of meal.ingredients.filter(p => p.sku)) {
        const source = part.readyProduct || meal.readyProduct;
        if (source?.store && (source.store !== scope.store || String(source.branch) !== String(scope.branch)))
          return failure('Готовая порция привязана к другому филиалу. Проверьте магазин и сохранённую замену.');
        fixed.push(part);
      }
    }
    const required = retail.quote(fixed,products,extras,[],pantry,state.retailPricing);
    if (required.missing.length) return failure('Для недельной корзины не хватает товара в наличии или в запасах: ' +
      required.missing.map(row => row.name).join(', ') + '.');
    const index = day.meals.findIndex(m => m.type === 'dinner' && !pinned(m));
    const current = day.meals[index];
    const favorites = new Set(week.treatDaysPerWeek ? week.favoriteMealIds : []);
    const dinners = current ? planner.mealChoices(state,'dinner',current.servings)
      .filter(m => buyable(m) && !favorites.has(m.id) && (m.id !== current.id || m.portionNote !== current.portionNote)) : [];
    const snacks = day.meals.some(m => m.isProteinSnack) ? [] : snackGroups(state).filter(group => buyable(group[0]));
    const budget = state.budget == null || state.budget === '' ? Infinity : Math.round(100 * Number(state.budget));
    let best = null, over = null;
    function consider(dinner, snack) {
      const changes = [];
      if (dinner) changes.push({slot:index,meal:{...dinner,isProteinRepair:true}});
      if (snack) changes.push({slot:null,meal:snack});
      const shopping = shoppingAfter(week.shopping,dinner ? [current] : [],changes.map(edit => edit.meal));
      const price = assess(shopping,products,pantry,extras,state.retailPricing || {});
      if (!price) return;
      const cost = price.totalKop;
      const candidate = {...price,changes,excessKop:Math.max(0,cost - budget),cost,
        preference:changes.length * 4 + (dinner && dinner.id !== current.id ? 1 : 0)};
      if (cost <= budget) {
        if (!best || candidate.preference < best.preference ||
              (candidate.preference === best.preference && cost < best.cost)) best = candidate;
      } else if (!over || cost < over.cost || (cost === over.cost && candidate.preference < over.preference)) over = candidate;
    }
    for (const dinner of [null,...dinners]) {
      const base = dinner ? nutrition(day.meals.map((m,i) => i === index ? dinner : m)) : day;
      const dinnerFits = dinner && fits(base);
      if (dinnerFits) consider(dinner,null);
      for (const options of snacks) {
        // Crossing a pack threshold can reduce the entire bill with a quantity
        // promotion. Otherwise the smallest feasible dose never costs more.
        const quantityDiscount = quantityOffers.has(options[0].ingredients[0].id);
        if (dinnerFits && !quantityDiscount) continue;
        for (const snack of options) {
          if (!fits(base,snack)) continue;
          consider(dinner,snack);
          if (!quantityDiscount) break;
        }
      }
    }
    function output(candidate) {
      const {cost,preference,...result} = candidate;
      return {...result,day:apply(week,di,candidate.changes).days[di],
        reason:'Дневные ограничения соблюдены. Стоимость рассчитана за всю неделю с учётом упаковок.'};
    }
    if (best) return {ok:true,...output(best)};
    if (over) return {...failure('Для найденного варианта нужно ' + money(over.cost) + ' за неделю, на ' + money(over.excessKop) + ' больше бюджета.'),
      alternative:output(over)};
    return failure('С доступными ужинами и белковыми перекусами не нашлось варианта с проверяемой ценой всей недели, который сохраняет заданные калории и БЖУ.');
  }
  function withDays(week,days) {
    const shopping = shoppingAfter(week.shopping,week.days.flatMap(d=>d.meals),days.flatMap(d=>d.meals));
    return {...week,days,shopping,totalCost:totalCost(shopping)};
  }

  function replaceDayMeals(week,day,meals) {
    const days = week.days.slice();
    days[day] = withMeals(days[day],meals);
    return withDays(week,days);
  }
  function withMeals(day,meals) {
    return {...day,meals,...nutrition(meals),cost:totalCost(meals)};
  }

  const mealKey = meal => JSON.stringify([meal.id,meal.type,meal.servings,meal.kcal,...keys.map(k=>meal.macros[k]),
    meal.ingredients.map(p=>[p.id,p.grams])]);
  const dessertKey = day => JSON.stringify(day.meals.filter(m=>m.isWeekdayDessert).map(mealKey));

  function replan(week,state,di,catalog,pantry = {},extras = {},requestedDesserts) {
    const scope = retail.current(state);
    if (!week?.ok || week.days.length !== 7 || !scope || !Array.isArray(catalog?.products) ||
        catalog.store !== scope.store || String(catalog.branch) !== String(scope.branch))
      return failure('Для пересборки нужны меню на неделю и каталог выбранного филиала.');
    const swaps = root.MealSwap || (typeof require === 'function' && require('./meal-swap.js'));
    const treats = root.StoreTreats || (typeof require === 'function' && require('./store-treats.js'));
    const input = {...state,retailProducts:catalog.products,retailPantry:pantry,retailExtras:extras,
      macroLimits:week.macroLimits,kcalLimit:week.kcalLimit};
    const pins = [], fixed = [], manualDays = new Set(), favorites = [];
    const products = catalog.products.map(stockForPlanning);
    for (const [day,d] of week.days.entries()) for (const [slot,m] of d.meals.entries()) {
      if (m.isTreatMeal) favorites.push({day,slot,id:m.id,portionNote:m.portionNote});
      if (!m.isReadySwap) continue;
      const saved = m.readyProduct;
      if (saved.store !== scope.store || String(saved.branch) !== String(scope.branch))
        return failure('Одна из замен относится к другому филиалу.');
      const current = treats.reconcile({product:saved},input,catalog.products);
      if (!swaps.fullNutrition(current) || swaps.restrictions(current,state).conflicts.length ||
          ((state.diet && state.diet!=='all' || state.exclusions?.length) && treats.reviewKey(saved,state)!==treats.reviewKey(current,state)))
        return failure('Состав закреплённого продукта изменился. Проверьте замену по этикетке.');
      const product = swaps.snapshot(current,catalog);
      pins.push({day,slot,grams:m.portionGrams,product});
      fixed.push({day,slot,item:{...treats.portionItem(current,m.portionGrams),storeTreatKind:'dish'}});
      manualDays.add(day);
    }
    const required = week.days.flatMap(d=>d.meals.filter(m=>m.isReadySwap).flatMap(m=>m.ingredients));
    const reserved = retail.quote(required,products,extras,[],pantry,state.retailPricing);
    if (reserved.missing.length) return failure('Для закреплённых порций и дополнительных покупок не хватает подтверждённого наличия или цены: ' +
      reserved.missing.map(row=>row.name || row.id).join(', ') + '.');
    const weekdayDesserts = requestedDesserts ?? week.days.flatMap((d,day) => d.meals.filter(m=>m.isWeekdayDessert)
      .map(m=>({day,product:m.readyProduct,grams:m.portionGrams,reviewed:m.reviewed})));
    const solved = planner.buildMenu({...input,weekdayDesserts,_pins:fixed,_lockedFavorites:favorites});
    if (!solved.ok) return failure(solved.message);
    const cap = state.budget == null || state.budget === '' ? Infinity : Math.round(Number(state.budget)*100);
    const checkedPrice = candidate => {
      if (!candidate?.ok || candidate.days.length !== 7 ||
          candidate.days.some(d => !withinLimits(d,week.macroLimits || {},week.kcalLimit))) return null;
      const price = assess(candidate.shopping,products,pantry,extras,state.retailPricing);
      return price && price.totalKop <= cap ? price : null;
    };
    let baseWeek = solved;
    if (pins.length) {
      const originalsMatch = days => pins.every(p=>days?.[p.day]?.meals[p.slot]?.id === week.days[p.day].meals[p.slot].originalRecipeId);
      const saved = state.savedWeekMenu?.result?.days;
      // Older saved weekly repairs could bake a compensating meal into the day.
      const previous = state.weekRepairBackup?.base?.days;
      let originals = [saved,previous].find(days=>originalsMatch(days) &&
        pins.every(p=>!days[p.day].meals.some(m=>m.isProteinRepair || m.isProteinAdjustment)));
      if (!originals) {
        const raw = planner.buildMenu(input);
        if (raw.ok && originalsMatch(raw.days)) originals=raw.days;
      }
      if (!originals) return failure('Не удалось восстановить проверенное исходное меню для отмены замены.');
      const restoredDays=originals.map((d,i)=>{
        if (!manualDays.has(i) || dessertKey(d)===dessertKey(solved.days[i])) return d;
        const meals=[...d.meals.filter(m=>!m.isWeekdayDessert),...solved.days[i].meals.filter(m=>m.isWeekdayDessert)];
        return withMeals(d,meals);
      });
      baseWeek = withDays(solved,solved.days.map((d,i)=>manualDays.has(i)?restoredDays[i]:d));
      let basePrice=checkedPrice(baseWeek);
      if (!basePrice && (weekdayDesserts.length || week.days.some(d=>d.meals.some(m=>m.isWeekdayDessert)))) {
        // Keep the scheduled dessert in the underlying week, including after a lunch is restored.
        const movable=solved.days.map((d,i)=>!manualDays.has(i) &&
          dessertKey(d)===dessertKey(originals[i]) ? i : -1).filter(i=>i>=0);
        const masks=Array.from({length:(1<<movable.length)-1},(_,i)=>i+1);
        const count=mask=>mask.toString(2).replaceAll('0','').length;
        masks.sort((a,b)=>count(a)-count(b));
        for (const mask of masks) {
          const days=baseWeek.days.slice();
          movable.forEach((day,i)=>{if (mask & (1<<i)) days[day]=originals[day];});
          const candidate=withDays(solved,days);
          const price=checkedPrice(candidate);
          if (price) {baseWeek=candidate; basePrice=price; break;}
        }
      }
      if (!basePrice && restoredDays.every((d,i)=>dessertKey(d)===dessertKey(solved.days[i]))) {
        baseWeek=withDays(solved,restoredDays);
        basePrice=checkedPrice(baseWeek);
      }
      if (!basePrice) return failure('После отмены замены исходная неделя нарушает ограничения или бюджет.');
      baseWeek.retailQuote={status:'confirmed',totalKop:basePrice.totalKop,subtotalKop:basePrice.subtotalKop};
      if (baseWeek.storeTreatQuote) baseWeek.storeTreatQuote={...baseWeek.storeTreatQuote,subtotalKop:basePrice.totalKop,
        estimatedKop:basePrice.totalKop};
    }
    const replayState = {...state,proteinRepairs:{}};
    if (!swaps.rebase(replayState,baseWeek,pins)) return failure('Не удалось восстановить закреплённые порции.');
    let projected=swaps.apply(baseWeek,replayState);
    const dayRepairs=[];
    for (const [day,d] of solved.days.entries()) {
      const before=projected.days[day].meals, changes=[];
      for (const [slot,m] of d.meals.entries()) {
        if (pins.some(p=>p.day===day && p.slot===slot)) continue;
        if (before[slot] && mealKey(before[slot])===mealKey(m)) continue;
        changes.push({slot:before[slot]?slot:null,meal:m});
      }
      if (changes.length) {
        dayRepairs.push({day,changes});
        projected=apply(projected,day,changes);
      }
      if (projected.days[day].meals.length!==d.meals.length || projected.days[day].meals.some((m,i)=>
          m.kcal!==d.meals[i].kcal || keys.some(k=>m.macros[k]!==d.meals[i].macros[k]) ||
          JSON.stringify(m.ingredients.map(p=>[p.id,p.grams]))!==JSON.stringify(d.meals[i].ingredients.map(p=>[p.id,p.grams]))))
        return failure('Не удалось воспроизвести выбранные блюда при сохранении замен.');
    }
    const price=checkedPrice(projected);
    if (!price) return failure('Не удалось проверить наличие, стоимость упаковок и ограничения на все семь дней.');
    projected={...projected,retailQuote:solved.retailQuote,
      ...(solved.storeTreatQuote ? {storeTreatQuote:solved.storeTreatQuote} : {})};
    return {ok:true,...price,baseWeek,week:projected,pins,dayRepairs,
      reason:'Стоимость упаковок и дневные калории и БЖУ проверены для всех семи дней.'};
  }
  const api = {find,apply,replan,snackGroups,replaceDayMeals,withinLimits};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ProteinRepair = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
