(function(root) {
  'use strict';
  const retail = () => root.RetailShop || (typeof require === 'function' && require('./retail-shop.js'));
  const labels = () => root.MealSwap || (typeof require === 'function' && require('./meal-swap.js'));
  const readyCategories = ['ready','Готовая еда','Готовые блюда'];
  const brands = {snickers:'сникерс',twix:'твикс',mars:'марс',bounty:'баунти','milky way':'милки вэй',kinder:'киндер',
    oreo:'орео','alpen gold':'альпен голд','ritter sport':'риттер спорт','choco pie':'чоко пай',
    'fruit-tella':'фруттелла',babyfox:'бейбифокс',mamba:'мамба'};
  const normalize = value => String(value || '').toLowerCase().replaceAll('ё','е').trim();
  function kind(p) {
    if (readyCategories.includes(p?.category) || p?.storeTreatKind === 'dish') return 'dish';
    if (['Сладости','sweets','Снеки','snacks'].includes(p?.category) || p?.storeTreatKind === 'dessert') return 'dessert';
    return null;
  }
  function scopeKey(state) {
    const active = retail().current(state);
    return active ? active.store + '/' + active.branch : '';
  }
  function selected(state) {
    const rows = state.storeTreatFavorites?.[scopeKey(state)];
    return Array.isArray(rows) ? rows : [];
  }
  function saveRows(state, rows) {
    const key = scopeKey(state);
    if (!key) return false;
    const previous = selected(state);
    const inventory = pantry(state);
    for (const row of rows) {
      if (previous.includes(row)) continue;
      const p = row.product;
      const source = retail().sourceProduct(state,p?.id) || state.retailProducts?.find(r => String(r.id) === String(p?.id)) || p;
      if (!p || retail().stockIssue(source,row.grams,inventory)) return false;
    }
    state.storeTreatFavorites = {...state.storeTreatFavorites,[key]:rows};
    return true;
  }
  function snapshot(p, source) {
    const record = labels().snapshot(p,source);
    return record && {...record,stockPacks:p.stockPacks,category:p.category,storeTreatKind:kind(p),brand:p.brand || '',
      snackKind:typeof p.snackKind === 'string' ? p.snackKind : '',suggestedGrams:p.suggestedGrams,
      imageUrl:typeof p.imageUrl === 'string' ? p.imageUrl : '',aliases:
      Array.isArray(p.aliases) ? p.aliases.filter(x => typeof x === 'string') : [],promotion:p.promotion || null};
  }
  function products(catalog) {
    const rows = new Map();
    const sweets = catalog?.store === 'five' ? root.FiveSweets || (typeof require === 'function' && require('./five-sweets')) || [] : [];
    for (const p of [...sweets, ...(catalog?.productHints || [])]) if (kind(p)) rows.set(String(p.id),{...p,available:null,priceKop:null,chainOnly:true});
    for (const p of catalog?.products || []) {
      const item = {...rows.get(String(p.id)),...p,chainOnly:false};
      if (kind(item)) rows.set(String(p.id),item);
    }
    return [...rows.values()].map(p => snapshot(p,catalog));
  }
  function matches(p,query) {
    const text = normalize([p.name,p.brand,...(p.aliases || [])].join(' '));
    let expanded = text;
    for (const [latin,ru] of Object.entries(brands)) if (text.includes(latin) || text.includes(ru)) expanded += ' ' + latin + ' ' + ru;
    if (text.includes('super') || text.includes('супер')) expanded += ' super супер';
    return normalize(query).split(/\s+/).every(token => expanded.includes(token));
  }
  function reviewKey(p,state) {
    return JSON.stringify([state.diet || 'all',[...(state.exclusions || [])].map(normalize).sort(),p.ingredientsText,p.allergensText]);
  }
  function pantry(state) {
    return state.retailPantry || (root.PantryLedger ? root.PantryLedger.amounts(root.PantryLedger.read(),state) : {});
  }
  function assess(p,state,grams,reviewed,allowUnavailable) {
    if (!p || !kind(p) || !labels().fullNutrition(p)) return {problem:'В источнике нет полного КБЖУ на 100 г.'};
    const restriction = labels().restrictions(p,state);
    const inventory = pantry(state);
    const stockProblem = retail().stockIssue(p,grams,inventory);
    const fromHome = Number(inventory['ready:' + p.id]) >= grams;
    const unavailable = !retail().soldOut(p) && !fromHome && p.available !== true && !p.readyConfirmed;
    let problem = '';
    if (!Number.isFinite(grams) || grams < 0.1 || grams > 5000 || Math.abs(grams * 10 - Math.round(grams * 10)) > 1e-7)
      problem = 'Укажи вес от 0,1 до 5 000 г с точностью до 0,1 г.';
    else if (restriction.conflicts.length) problem = 'Совпадение с ограничениями — ' + restriction.conflicts.join(', ') + '.';
    else if (restriction.needsReview && reviewed !== reviewKey(p,state)) problem = 'Сверь состав и возможные следы на упаковке.';
    else if (stockProblem) problem = stockProblem;
    else if (unavailable && !allowUnavailable) problem = 'Подтверди планирование без подтверждённого наличия.';
    return {problem,restriction,unavailable};
  }
  function dose(p,grams) {
    return {kcal:Math.round(p.kcal * grams / 100),macros:Object.fromEntries(['protein','fat','carbs'].map(k=>[k,
      Math.round((p.macros[k] * grams / 100 + Number.EPSILON) * 10) / 10]))};
  }
  function reconcile(record, state, catalogRows) {
    const saved = record.product;
    const actual = catalogRows?.find(p => String(p.id) === String(saved.id));
    if (!catalogRows) return saved;
    if (!actual) return {...saved,available:retail().soldOut(saved) ? false : null,stockPacks:null,readyConfirmed:false,chainOnly:true};
    return {...saved,...actual,available:actual.chainOnly && retail().soldOut(saved) ? false : actual.available,
      readyConfirmed:!!actual.readyConfirmed,stockPacks:actual.stockPacks,macros:actual.macros || saved.macros,store:saved.store,branch:saved.branch,
      storeTreatKind:kind(actual) || kind(saved),sourceUrl:actual.sourceUrl || actual.url || saved.sourceUrl};
  }
  function prepare(input) {
    if (!input?.treatDaysPerWeek) return {items:[]};
    const active = retail().current(input), entries = selected(input), items = [];
    if (!entries.length) return {items};
    const seen = new Set();
    for (const record of entries) {
      const saved = record?.product;
      if (!saved || saved.store !== active.store || String(saved.branch) !== active.branch || seen.has(saved.id))
        return {problem:'Проверь выбранные товары и филиал на шаге читмилов.'};
      seen.add(saved.id);
      const p = reconcile(record,input,input.retailProducts);
      const {problem} = assess(p,input,record.grams,record.reviewed,record.allowUnavailable);
      if (problem) return {problem:p.name + '. ' + problem};
      items.push(portionItem(p,record.grams));
    }
    return {items};
  }
  function portionItem(p,grams) {
    const price = p.priceKop > 0 && (p.unit === 'kg' || p.gramsPerPack > 0) ?
      p.priceKop * 10 / (p.unit === 'kg' ? 1000 : p.gramsPerPack) : null;
    return {id:'store-treat:' + p.id, name:p.name, readyProduct:p, storeTreatKind:kind(p) || 'dish',
      portionGrams:grams, equipment:[], minutes:0, method:'Отмерьте указанную порцию. Следуйте указаниям на упаковке.',
      portionNote:number(grams) + ' г на одну взрослую порцию.',...dose(p,grams),
      ingredients:[{id:'ready:' + p.id,name:p.name,sku:String(p.id),grams}], rubPerKg:price,
      pricePerPortion:Math.round(grams * (price || 0))};
  }
  function prepareWeekdays(input) {
    const dates = new Map(), active = retail().current(input);
    for (const record of input.weekdayDesserts || []) {
      const {day,product,grams,reviewed} = record || {};
      if (!Number.isInteger(day) || day < 0 || day > 6 || dates.has(day) || !active ||
          product?.store !== active.store || String(product.branch) !== active.branch)
        return {problem:'Проверь день недели и магазин выбранного десерта.'};
      const p = reconcile(record,input,input.retailProducts);
      if (kind(p) !== 'dessert') return {problem:'Выбери сладость из каталога филиала.'};
      const {problem} = assess(p,input,grams,reviewed,false);
      if (problem) return {problem:p.name + '. ' + problem};
      if (!(pantry(input)['ready:'+p.id]>=grams) && !retail().usable(p))
        return {problem:p.name + '. В филиале нет подтверждённой цены порции.'};
      dates.set(day,{...portionItem(p,grams),id:'weekday-dessert:'+p.id,isWeekdayDessert:true,reviewed});
    }
    return {dates};
  }
  function weekStockIssue(week,input,items) {
    const selected = new Map(items.map(item => [String(item.readyProduct.id),item.readyProduct]));
    for (const row of week.shopping) {
      const product = selected.get(String(row.sku));
      if (!product) continue;
      const extra = !retail().soldOut(product) && input.retailExtras?.[product.id] || 0;
      const reserved = product.unit === 'pack' ? extra * (product.gramsPerPack || 0) : extra;
      const problem = retail().stockIssue(product,row.grams,input.retailPantry,reserved);
      if (problem) return product.name + '. ' + problem;
    }
    return '';
  }
  const number = n => n.toLocaleString('ru-RU');
  function rotation(dayIndices, ids, week) {
    const date = Date.parse(String(week || '') + 'T00:00:00Z');
    const offset = Number.isFinite(date) && ids.length ? Math.abs(Math.floor(date / 604800000)) % ids.length : 0;
    const byID = new Map();
    [...dayIndices].forEach((day,i) => {
      const id = ids[(i + offset) % ids.length];
      if (!byID.has(id)) byID.set(id,new Set());
      byID.get(id).add(day);
    });
    return byID;
  }
  function quoteSummary(q, items, budget) {
    const ids = new Set(items.map(v => v.ingredients[0].id));
    const unsure = q.lines.some(({product}) => product.available !== true && !(product.manual && product.readyConfirmed));
    let estimated = q.subtotalKop, partial = false;
    for (const row of q.missing) {
      if (ids.has(row.id) && Number.isFinite(row.estimate?.sumKop)) estimated += row.estimate.sumKop;
      else partial = true;
    }
    const estimatedKop = partial ? null : estimated;
    const budgetKop = budget == null ? null : Math.round(Number(budget) * 100);
    return {status:q.totalKop !== null && !unsure ? 'confirmed' : partial ? 'partial' : 'conditional',
      subtotalKop:q.subtotalKop,estimatedKop,budgetKop,overBudget:budgetKop !== null && (estimatedKop ?? q.subtotalKop) > budgetKop};
  }
  function ranking(q,items) {
    const ids = new Set(items.map(v => v.ingredients[0].id));
    return q.missing.reduce((cost,row) => cost + (!row.unavailable && ids.has(row.id) ? row.estimate?.sumKop || 0 : 1e12),q.subtotalKop);
  }
  const api = {kind,scopeKey,selected,saveRows,snapshot,products,matches,reviewKey,assess,reconcile,dose,prepare,prepareWeekdays,portionItem,weekStockIssue,rotation,quoteSummary,ranking};
  root.StoreTreats = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}(typeof globalThis === 'object' ? globalThis : this));
