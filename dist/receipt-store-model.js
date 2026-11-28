(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./receipt-week-model'), require('./receipt-week-food'));
  else root.ReceiptStoreModel = factory(root.ReceiptWeekModel, root.ReceiptWeekFood);
})(globalThis, function (model, food) {
  'use strict';
  const budget = 280000;
  const exact = n => Math.round(n * 1e8) / 1e8;
  const amount = n => n.toLocaleString('ru-RU', {maximumFractionDigits:4});
  const money = n => (n / 100).toLocaleString('ru-RU', {style:'currency',currency:'RUB'});
  const word = value => typeof value === 'string' && value.trim() && value.length <= 2048;
  const nonnegativeInt = value => Number.isSafeInteger(value) && value >= 0 && value <= 100000000;
  const positive = n => Number.isFinite(n) && n > 0 && n <= 100000;
  const quantity = grams => Math.round(grams * 1000) / 1000;
  function isOffer(o) {
    return o && word(o.sku) && word(o.name) && o.ready === true && positive(o.unitGrams) &&
      positive(o.edibleGrams) && o.edibleGrams <= o.unitGrams && nonnegativeInt(o.stock) &&
      nonnegativeInt(o.priceKop) && Array.isArray(o.nutrients) && o.nutrients.length === 4 &&
      o.nutrients.every((v, i) => Number.isFinite(v) && v >= 0 && v <= (i === 0 ? 1000 : 100)) &&
      (o.dailyPercent === undefined || (Array.isArray(o.dailyPercent) && o.dailyPercent.length === 7 &&
        o.dailyPercent.every(v => Number.isFinite(v) && v >= 5 && v <= 300)));
  }

  function offerFacts(o) {
    return [o.sku.trim(),o.name.trim(),o.unitGrams,o.edibleGrams,o.priceKop,o.stock,...o.nutrients];
  }
  function checkoutFor(result, fields) {
    return {...fields, basketKey:result.basketKey};
  }
  function evaluate(week, draft = {}) {
    const plan = model.evaluate(week);
    if (week?.base !== 'cold' || !plan.days) throw new Error('Сверка доступна для недели без готовки.');
    const offers = draft?.offers || {};
    const problems = [], valid = new Map(), groups = new Map();
    const rows = plan.basket.lines.map(({id, name, grams}) => {
      const o = offers[id];
      const row = {id, name, grams, status:'Ожидает сверки'};
      if (o?.stock === 0) row.status = 'Нет в наличии';
      else if (o && o.ready === false) row.status = 'Требуется готовка';
      else if (isOffer(o)) {
        valid.set(id, o);
        const sku = o.sku.trim();
        if (!groups.has(sku)) groups.set(sku, {...o, sku, name:o.name.trim(), ids:[], grams:0});
        const group = groups.get(sku);
        if (JSON.stringify(offerFacts(o)) !== JSON.stringify(offerFacts(group))) {
          problems.push('Для SKU ' + sku + ' введены разные данные магазина.');
        }
        group.ids.push(id);
        row.sku = sku;
        row.status = 'Сверено';
      } else if (o) row.status = 'Нужны данные карточки';
      if (!row.sku) problems.push(name + ' — ' + row.status.toLowerCase() + '.');
      return row;
    });

    const days = plan.days.map((day, d) => {
      let complete = true;
      const totals = [0,0,0,0];
      const meals = day.meals.map(meal => {
        const portions = [];
        for (const [id, baseGrams] of Object.entries(meal.grams)) {
          const o = valid.get(id);
          if (!o) { complete = false; continue; }
          const grams = quantity(baseGrams * (o.dailyPercent?.[d] ?? 100) / 100);
          const group = groups.get(o.sku.trim());
          group.grams = exact(group.grams + grams);
          o.nutrients.forEach((v, i) => { totals[i] += v * grams / 100; });
          portions.push({id, sku:group.sku, name:group.name, grams});
        }
        return {slot:meal.slot, portions};
      });
      const nutrients = complete ? totals.map(exact) : null;
      const ok = complete && nutrients[0] <= 1500 && nutrients[1] >= 160;
      if (complete && !ok) problems.push('День ' + (d + 1) + ' — ' + amount(nutrients[0]) +
        ' ккал, белок ' + amount(nutrients[1]) + ' г.');
      return {meals, nutrients, ok};
    });
    const lines = [...groups.values()].map(g => {
      const units = Math.ceil(exact(g.grams / g.edibleGrams));
      if (units > g.stock) {
        const status = 'Нужно ' + units + ' уп., доступно ' + g.stock;
        rows.filter(row => row.sku === g.sku).forEach(row => { row.status = status; });
        problems.push(g.name + ' — ' + status.toLowerCase() + '.');
      }
      return {...g, units, boughtGrams:exact(units * g.unitGrams), costKop:units * g.priceKop};
    });
    const store = typeof draft?.store === 'string' ? draft.store.trim() : '';
    if (!word(store)) problems.push('Укажите магазин и филиал.');
    const complete = valid.size === rows.length;
    const stockOK = complete && lines.every(l => l.units <= l.stock);
    const subtotalKop = complete ? lines.reduce((sum, l) => sum + l.costKop, 0) : null;
    const basketKey = complete && store ? JSON.stringify([store,...lines.map(l => [...offerFacts(l),l.units])]) : null;
    const checkout = draft?.checkout;
    let totalKop = null, feesKop = null, discountKop = null, code = '';
    if (basketKey && checkout && checkout.basketKey === basketKey) {
      const accepted = checkout.accepted === true;
      const goodDiscount = nonnegativeInt(checkout.discountKop) &&
        (accepted ? word(checkout.code) && checkout.discountKop > 0 : checkout.discountKop === 0);
      if (goodDiscount && nonnegativeInt(checkout.feesKop) && nonnegativeInt(checkout.totalKop) &&
          checkout.discountKop <= subtotalKop + checkout.feesKop) {
        discountKop = checkout.discountKop;
        feesKop = checkout.feesKop;
        code = accepted ? checkout.code.trim() : '';
        const calculated = subtotalKop + feesKop - discountKop;
        if (calculated === checkout.totalKop) {
          totalKop = calculated;
          if (calculated > budget) problems.push('Бюджет превышен на ' + money(calculated - budget) + '.');
        } else problems.push('Расчёт ' + money(calculated) + ' расходится с кассой ' + money(checkout.totalKop) + '.');
      } else problems.push('Проверьте сборы, сумму к оплате и применённую скидку в кассе.');
    } else if (complete) problems.push('Сверьте доставку, сборы, промокод и итог с текущей корзиной магазина.');
    return {ok:problems.length === 0, store, problems, rows, days, lines, stockOK, complete, basketKey,
      subtotalKop, feesKop, discountKop, totalKop, code, checkedAt:checkout?.checkedAt || ''};
  }
  function replacement(week, draft, id) {
    const group = food.products[id]?.category;
    if (!group) return null;
    let best = null;
    let bestGap = Infinity, lowest = Infinity;
    const previous = isOffer(draft.offers[id]) && draft.offers[id].dailyPercent || Array(7).fill(100);
    const original = isOffer(draft.offers[id]) ? draft.offers[id] : food.products[id];
    const baseline = model.evaluate(week);
    const fees = draft.checkout?.feesKop ?? draft.lastFeesKop ?? baseline.basket.feesKop;
    for (const [otherId, other] of Object.entries(draft.offers)) {
      if (otherId === id || food.products[otherId]?.category !== group || !isOffer(other) ||
          !other.stock || other.sku === draft.offers[id]?.sku) continue;
      const candidate = {...other, dailyPercent:previous.slice()};
      const proposed = {...draft, checkout:null, offers:{...draft.offers, [id]:candidate}};
      const first = evaluate(week, proposed);
      if (!first.complete) continue;
      for (const [d, day] of first.days.entries()) {
        if (day.ok) continue;
        const grams = day.meals.flatMap(meal => meal.portions).filter(p => p.id === id)
          .reduce((sum, p) => sum + p.grams, 0);
        if (!grams) continue;
        const [kcal, protein] = candidate.nutrients.map(n => n * grams / 100);
        const start = previous[d];
        const min = Math.max(5, Math.ceil(start * 0.8 * 10) / 10,
          protein ? Math.ceil((160 - day.nutrients[1] + protein) / protein * start * 10) / 10 : 0);
        const max = Math.min(300, Math.floor(start * 1.2 * 10) / 10,
          kcal ? Math.floor((1500 - day.nutrients[0] + kcal) / kcal * start * 10) / 10 : 300);
        if (min <= max) candidate.dailyPercent[d] = Math.max(min, Math.min(start, max));
      }
      const result = evaluate(week, proposed);
      const gap = Math.max(...candidate.dailyPercent.map((value,d) => Math.abs(value/previous[d] - 1)));
      const comparable = baseline.days.every((day,d) => day.meals.every(meal => {
        if (!meal.grams[id]) return true;
        const serving = (product, percent) => {
          const grams = meal.grams[id] * percent / 100;
          return {grams:{portion:grams},nutrients:product.nutrients.map(n => n * grams / 100)};
        };
        const match = model.portionMatch(serving(original,previous[d]),serving(candidate,candidate.dailyPercent[d]));
        return match.similar && match.closeNutrition;
      }));
      if (comparable && result.stockOK && result.days.every(day => day.ok) && result.subtotalKop + fees <= budget &&
          (gap < bestGap || gap === bestGap && result.subtotalKop < lowest) && !result.problems.some(p => p.startsWith('Для SKU'))) {
        bestGap = gap;
        lowest = result.subtotalKop;
        best = candidate;
      }
    }
    return best;
  }
  function shoppingRows(plan, checked, offers = {}) {
    const lines = plan.basket.lines.filter(line => !checked?.rows.find(r => r.id === line.id)?.sku).map(line => {
      const p = food.products[line.id];
      const daily = plan.days.map(day => exact(day.meals.reduce((s,m) => s + (m.grams[line.id] || 0),0)));
      return {name:line.name, weight:line.boughtGrams, cost:line.costKop, pack:p.weighed ? null : [line.units,p.unitGrams],
        portions:[...p.nutrients.slice(0,2),...daily], missing:offers[line.id]?.stock === 0};
    });
    for (const line of checked?.lines || []) {
      const daily = checked.days.map(day => exact(day.meals.flatMap(m => m.portions)
        .reduce((sum,p) => sum + (p.sku === line.sku ? p.grams : 0),0)));
      lines.push({name:line.name, weight:line.boughtGrams, cost:line.costKop, pack:[line.units,line.unitGrams],
        portions:[...line.nutrients.slice(0,2),...daily], missing:line.units > line.stock});
    }
    return lines;
  }
  const slots = {breakfast:'Завтрак', lunch:'Обед', dinner:'Ужин', snack:'Перекус'};
  function exportText(result, date = '') {
    if (!result.ok) return '';
    const output = ['Неделя без готовки' + (date ? ' с ' + date : ''), result.store];
    if (result.checkedAt) output.push('Сверка кассы ' + result.checkedAt);
    for (const line of result.lines) output.push(line.name + ' [' + line.sku + '] — ' + line.units + ' × ' +
      amount(line.unitGrams) + ' г × ' + money(line.priceKop) + ' = ' + money(line.costKop));
    output.push('Продукты ' + money(result.subtotalKop), 'Доставка и сборы ' + money(result.feesKop));
    if (result.code) output.push('Применённый код ' + result.code + ' · скидка ' + money(result.discountKop));
    output.push('К оплате ' + money(result.totalKop) + ' из 2 800 ₽');
    result.days.forEach((day, i) => {
      const [k,p,f,c] = day.nutrients.map(amount);
      output.push('', 'День ' + (i + 1) + ' — ' + k + ' ккал · Б ' + p + ' г · Ж ' + f + ' г · У ' + c + ' г');
      for (const meal of day.meals) output.push(slots[meal.slot] + ' — ' +
        meal.portions.map(portion => portion.name + ' ' + amount(portion.grams) + ' г').join(', '));
    });
    return output.join('\n');
  }
  return {evaluate, checkoutFor, exportText, replacement, shoppingRows};
});
