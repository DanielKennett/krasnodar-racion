(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./receipt-week-food'));
  else root.ReceiptWeekModel = factory(root.ReceiptWeekFood);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (food) {
  'use strict';
  const slots = ['breakfast', 'lunch', 'dinner', 'snack'];
  const dailyKcal = 1500, dailyProtein = 160, budgetKop = 280000;
  const {products, recipes} = food;
  const chickenMethods = [
    'Выровняйте толщину сырого филе, уложите в форму в один слой и подлейте немного воды. Запекайте при 190 °C. Через 20 минут начните проверять температуру внутри. Когда она достигнет 74 °C, выньте курицу. Сок сохраните для разогрева.',
    'Положите филе в кастрюлю и залейте водой вровень с мясом. Готовьте под крышкой при слабом кипении. Через 15–20 минут проверьте температуру в центре толстого куска и доведите до 74 °C. Бульон оставьте для супов и гарниров.',
    'Нарежьте филе полосками и потушите под крышкой на сковороде с небольшим количеством воды до 74 °C в центре. Готовьте в один слой, при необходимости несколькими партиями.'
  ];
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const validBase = base => ['original','varied','cold'].includes(base);
  // Retain recipe precision when summing decimal grams and printed nutrition labels.
  const exact = n => Math.round(n * 1e8) / 1e8;
  const validDay = (kcal, protein) => exact(kcal) <= dailyKcal && exact(protein) >= dailyProtein;
  const purchaseUnits = (p, grams) => Math.ceil(exact(grams / (p.unitGrams * p.yieldRate)));
  function unitPrice(p, units) {
    return p.quantityOffer && units >= p.quantityOffer.minUnits ? p.quantityOffer.unitKop : p.priceKop;
  }
  function price(id, grams) {
    const p = products[id], units = purchaseUnits(p, grams);
    return Math.round(units * unitPrice(p, units));
  }
  function affordableCount(p, kop) {
    const discounted = p.quantityOffer && Math.floor(exact(kop / p.quantityOffer.unitKop));
    return discounted && discounted >= p.quantityOffer.minUnits ? discounted : Math.floor(exact(kop / p.priceKop));
  }

  function create(base = 'original') {
    if (!validBase(base)) return null;
    return {v:1, base, slots:food[base].map(day => day.slice()), adjustments:{}};
  }

  function normalize(raw) {
    if (!record(raw) || raw.v !== 1 || !validBase(raw.base) || !record(raw.adjustments) ||
        !Array.isArray(raw.slots) || raw.slots.length !== 7) return null;
    const state = {v:1, base:raw.base, slots:[], adjustments:{}};
    for (let day = 0; day < 7; day++) {
      const ids = raw.slots[day];
      if (!Array.isArray(ids) || ids.length !== slots.length) return null;
      for (let slot = 0; slot < slots.length; slot++) {
        const id = ids[slot];
        if (typeof id !== 'string' || !own(recipes, id) || recipes[id].slot !== slots[slot] ||
            (raw.base === 'cold' && !recipes[id].coldReady)) return null;
      }
      state.slots.push(ids.slice());
    }
    for (const [key, amounts] of Object.entries(raw.adjustments)) {
      if (!/^[0-6]\.[0-3]$/.test(key) || !record(amounts)) return null;
      const [d, s] = key.split('.');
      const recipe = recipes[state.slots[d][s]];
      for (const [id, grams] of Object.entries(amounts)) {
        if (recipe.published || !own(recipe.grams, id) || !Number.isFinite(grams) || grams <= 0 || grams > 1000 ||
            !Number.isInteger(grams * 10) || products[id].fixed) return null;
        if (grams !== recipe.grams[id]) (state.adjustments[key] ||= {})[id] = grams;
      }
    }
    return state;
  }

  function makeMeal(id, adjustments) {
    const recipe = recipes[id], grams = {...recipe.grams, ...adjustments};
    const nutrients = [0, 0, 0, 0];
    for (const [product, weight] of Object.entries(grams)) {
      products[product].nutrients.forEach((value, i) => { nutrients[i] += value * weight / 100; });
    }
    const adjusted = Object.entries(adjustments || {});
    const note = adjusted.map(([product, grams]) => products[product].name + ' — ' + decimal(grams) + ' г').join(', ');
    const method = adjusted.length ? 'Для этой порции отмерьте продукты по новой граммовке (' + note + '). ' +
      recipe.method : recipe.method;
    return {...recipe, id, grams, method, nutrients:nutrients.map(exact)};
  }

  function collectGrams(totals, grams) {
    for (const [id, amount] of Object.entries(grams)) totals[id] = exact((totals[id] || 0) + amount);
  }

  function makeBasket(totals) {
    const lines = [];
    for (const [id, p] of Object.entries(products)) {
      const grams = totals[id];
      if (!grams) continue;
      const units = purchaseUnits(p, grams), boughtGrams = exact(units * p.unitGrams);
      lines.push({id, name:p.name, grams, units, boughtGrams, leftGrams:exact(boughtGrams - grams),
        edibleLeftGrams:exact(boughtGrams * p.yieldRate - grams), costKop:price(id, grams), estimated:!!p.estimated});
    }
    const subtotalKop = lines.reduce((sum, line) => sum + line.costKop, 0);
    return {lines, subtotalKop, feesKop:food.feesKop, totalKop:subtotalKop + food.feesKop};
  }

  const decimal = n => n.toLocaleString('ru-RU', {maximumFractionDigits:3});
  function evaluateNormalized(state) {
    const totals = {}, days = [], reasons = [];
    const prep = [[0,2],[3,4],[5,6]].map(([firstDay,lastDay], i) => ({
      firstDay, lastDay, chickenMethod:chickenMethods[i] +
        ' На электрогриле готовьте тонкие пласты в один слой без масла до той же температуры внутри.', grams:{}, batchGrams:{}, portions:[]
    }));
    state.slots.forEach((ids, day) => {
      const batch = prep.find(b => b.lastDay >= day);
      const meals = ids.map((id, slot) => {
        const meal = makeMeal(id, state.adjustments[day + '.' + slot]);
        collectGrams(totals, meal.grams);
        collectGrams(batch.grams, meal.grams);
        if (!meal.published && !meal.coldReady) collectGrams(batch.batchGrams, meal.grams);
        batch.portions.push({day, slot, id, name:meal.name, method:meal.method, tool:meal.tool, grams:meal.grams, cookSeparately:!!meal.published});
        return meal;
      });
      const nutrients = [0,1,2,3].map(i => exact(meals.reduce((sum, m) => sum + m.nutrients[i], 0)));
      if (!validDay(nutrients[0], nutrients[1])) {
        const details = [];
        if (nutrients[0] > dailyKcal) details.push(decimal(nutrients[0]) + ' ккал при пределе 1 500');
        if (nutrients[1] < dailyProtein) details.push(decimal(nutrients[1]) + ' г белка при цели 160');
        reasons.push('День ' + (day + 1) + ' — ' + details.join(', ') + '.');
      }
      days.push({meals, nutrients});
    });
    const basket = makeBasket(totals);
    if (basket.totalKop > budgetKop) reasons.push('Корзина со сборами стоит ' + decimal(basket.totalKop / 100) +
      ' ₽. До лимита 2 800 ₽ нужно убрать ' + decimal((basket.totalKop - budgetKop) / 100) + ' ₽.');
    return {ok:!reasons.length, reason:reasons.join(' '), days, basket, prep};
  }

  function evaluate(raw) {
    const state = normalize(raw);
    if (state) return evaluateNormalized(state);
    return {ok:false, reason:'В сохранённой неделе есть неизвестные блюда или неверные граммовки.'};
  }

  function restore(raw) {
    const state = normalize(raw);
    return state && evaluateNormalized(state).ok ? state : null;
  }

  function assignGrams(state, day, variable, weight) {
    const {slot, id} = variable;
    const key = day + '.' + slot;
    const defaults = recipes[state.slots[day][slot]].grams;
    if (weight !== defaults[id]) {
      (state.adjustments[key] ||= {})[id] = weight;
    } else if (state.adjustments[key]) {
      delete state.adjustments[key][id];
      if (!Object.keys(state.adjustments[key]).length) delete state.adjustments[key];
    }
  }

  // Vary ingredients already cooked by a companion recipe. Keep their culinary role,
  // user-edited recipe choices, whole eggs and fixed receipt items intact.
  function variablesFor(state, week, day, selected, fitNewMeal) {
    const vars = [];
    week.days[day].meals.forEach((meal, slot) => {
      const newMeal = slot === selected;
      if (meal.published || slot === 3 || (newMeal ? !fitNewMeal : state.slots[day][slot] !== food[state.base][day][slot])) return;
      for (const [id, current] of Object.entries(meal.grams)) {
        const product = products[id];
        if (product.fixed || id === 'egg' || current < 10) continue;
        const standard = recipes[meal.id].grams[id];
        vars.push({slot, id, current, standard, kcal:product.nutrients[0] / 100,
          protein:product.nutrients[1] / 100,
          min:Math.ceil(standard * (newMeal ? 0.7 : 0.4)), max:Math.floor(Math.min(550, standard * (newMeal ? 1.3 : 1.65)))});
      }
    });
    return vars;
  }

  // After changing one ingredient the second has a single feasible gram interval.
  // Calories and whole purchase units bound its upper edge, protein its lower edge.
  function fitPortions(state, week, day, selected, fitNewMeal = false) {
    const vars = variablesFor(state, week, day, selected, fitNewMeal);
    const [kcal, protein] = week.days[day].nutrients;
    const totals = Object.fromEntries(week.basket.lines.map(l => [l.id,l.grams]));
    const currentCost = week.basket.totalKop;
    let best = null;
    function fitSecond(v, first, firstWeight) {
      const delta = first ? firstWeight - first.current : 0;
      const firstId = first?.id;
      const sameProduct = firstId === v.id;
      const baseKcal = kcal + (first?.kcal || 0) * delta;
      const baseProtein = protein + (first?.protein || 0) * delta;
      const spent = currentCost + (first && !sameProduct ? price(firstId, totals[firstId] + delta) - price(firstId, totals[firstId]) : 0);
      const product = products[v.id], availableKop = budgetKop - spent + price(v.id, totals[v.id]);
      if (availableKop < 0 || (v.protein === 0 && exact(baseProtein) < dailyProtein)) return;
      const affordableUnits = affordableCount(product, availableKop);
      const otherGrams = totals[v.id] + (sameProduct ? delta : 0) - v.current;
      const min = Math.max(v.min, v.protein > 0 ? Math.ceil(exact(v.current + (dailyProtein - baseProtein) / v.protein)) : 0);
      const max = Math.min(v.max, Math.floor(exact(affordableUnits * product.unitGrams * product.yieldRate - otherGrams)),
        v.kcal > 0 ? Math.floor(exact(v.current + (dailyKcal - baseKcal) / v.kcal)) : v.max);
      if (min > max) return;
      const weight = Math.max(min, Math.min(v.current, max));
      const score = Math.abs(delta) / (first?.standard || 1) + Math.abs(weight - v.current) / v.standard +
        (delta ? 0.04 : 0) + (weight === v.current ? 0 : 0.04);
      if (!best || score < best.score) best = {score, first, firstWeight, second:v, weight};
    }
    for (let i = 0; i < vars.length; i++) {
      const first = vars[i];
      fitSecond(first);
      for (let j = i + 1; j < vars.length; j++) {
        for (let weight = first.min; weight <= first.max; weight++) {
          if (weight !== first.current) fitSecond(vars[j], first, weight);
        }
      }
    }
    if (!best) return null;
    if (best.first) assignGrams(state, day, best.first, best.firstWeight);
    assignGrams(state, day, best.second, best.weight);
    const result = evaluateNormalized(state);
    return result.ok ? result : null;
  }

  function dessertLunchDay(state) {
    return state.base === 'cold' ? state.slots.findIndex((row, day) =>
      row[1] === 'cold-week-sausages-crab' && row[1] === food.cold[day][1] && !state.adjustments[day + '.1']) : -1;
  }

  function changedMeals(before, after) {
    const changes = [];
    after.days.forEach((d, day) => d.meals.forEach((meal, slot) => {
      const previous = before.days[day].meals[slot];
      if (previous.id !== meal.id || Object.keys(meal.grams).some(id => meal.grams[id] !== previous.grams[id])) {
        changes.push({day, slot, before:previous, after:meal});
      }
    }));
    return changes;
  }

  function preview(raw, day, slot, recipeId, {changeLunch = false} = {}) {
    const source = normalize(raw);
    const fail = (reason, week = null) => ({ok:false, reason, state:null, week, changes:[]});
    if (!source || !Number.isInteger(day) || day < 0 || day > 6 ||
        !Number.isInteger(slot) || slot < 0 || slot > 3 || typeof recipeId !== 'string' ||
        !own(recipes, recipeId) || recipes[recipeId].slot !== slots[slot]) return fail('Выберите блюдо для этого приёма пищи.');
    if (source.base === 'cold' && !recipes[recipeId].coldReady) return fail('Это блюдо требует нагрева. Выбери блюдо без готовки.');
    const before = evaluateNormalized(source);
    if (!before.ok) return fail(before.reason);
    if (source.slots[day][slot] === recipeId) return {ok:true, reason:'', state:source, week:before, changes:[]};
    let candidate = normalize(source);
    candidate.slots[day][slot] = recipeId;
    delete candidate.adjustments[day + '.' + slot];
    const previousPortions = {...candidate.adjustments};
    for (let i = 0; i < slots.length; i++) delete candidate.adjustments[day + '.' + i];
    const attempted = evaluateNormalized(candidate);
    const backToPreset = candidate.slots[day].every((id, i) => food[candidate.base][day][i] === id);
    let week = attempted.ok ? attempted : !backToPreset && fitPortions(candidate, attempted, day, slot);
    if (!week && !backToPreset && Object.keys(previousPortions).some(key => key.startsWith(day + '.'))) {
      candidate = normalize({...candidate, adjustments:previousPortions});
      const prior = evaluateNormalized(candidate);
      week = prior.ok ? prior : fitPortions(candidate, prior, day, slot);
    }
    if (!week && !backToPreset && slot !== 3) {
      const prior = evaluateNormalized(candidate);
      week = fitPortions(candidate, prior, day, slot, true);
    }
    if (!week && changeLunch && source.base === 'cold' && recipes[recipeId].sweetSku) {
      const lunchDay = dessertLunchDay(source);
      if (lunchDay !== -1) {
        const lunch = preview(source, lunchDay, 1, 'cold-crab-sprat-lunch');
        if (lunch.ok) {
          const dessert = preview(lunch.state, day, slot, recipeId);
          if (dessert.ok) return {...dessert, changes:changedMeals(before,dessert.week)};
        }
      }
    }
    if (!week) return fail('С этой заменой не удалось подобрать порции остальных блюд. ' + attempted.reason, attempted);
    return {ok:true, reason:'', state:candidate, week, changes:changedMeals(before,week)};
  }

  return {create, restore, evaluate, preview, dessertLunchDay};
});
