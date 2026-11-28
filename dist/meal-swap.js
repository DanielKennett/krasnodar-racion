(function (root) {
  'use strict';
  const nutrients = ['protein', 'fat', 'carbs'];
  const names = {kcal:'Энергия', protein:'Белки', fat:'Жиры', carbs:'Углеводы'};
  const meals = {breakfast:'Завтрак', lunch:'Обед', dinner:'Ужин', snack:'Перекус'};
  const dietaryNames = {fish:'Пескетарианство',vegetarian:'Вегетарианство',vegan:'Веганство'};
  const weeks = new WeakMap();
  const restoreActions = new WeakMap();
  const number = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:2});
  const round = (n, factor = 100) => Math.round((n + Number.EPSILON) * factor) / factor;
  const validNumber = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const normalize = s => String(s ?? '').toLowerCase().replaceAll('ё','е').trim();
  const clean = v => typeof v === 'string' ? v.trim() : '';
  const safeUrl = v => {
    try { const u = new URL(v); return u.protocol === 'https:' ? u.href : ''; } catch { return ''; }
  };
  function fullNutrition(p) {
    return validNumber(p?.kcal) && nutrients.every(k => validNumber(p.macros?.[k]));
  }
  function current(state) {
    const shop = root.RetailShop || (typeof require === 'function' && require('./retail-shop.js'));
    return shop?.current(state);
  }
  function sameScope(product, scope) {
    return product && scope && product.store === scope.store && String(product.branch) === String(scope.branch);
  }
  function setRestoreAction(state,action) { restoreActions.set(state,action); }
  function bind(state, rawResult) {
    if (rawResult?.ok) weeks.set(state, rawResult);
    else weeks.delete(state);
  }
  function snapshot(product, catalog) {
    const id = String(product?.id ?? '').trim();
    if (!id || !clean(product.name)) return null;
    const scope = catalog || product;
    const sc = clean(product.ingredientsText);
    return {
      id, name:product.name, store:scope.store, branch:String(scope.branch), address:scope.address || '',
      unit:product.unit, gramsPerPack:product.gramsPerPack ?? null, stepGrams:product.stepGrams ?? null,
      priceKop:Number.isSafeInteger(product.priceKop) && product.priceKop > 0 ? product.priceKop : null,
      promotion:product.promotion ? {...product.promotion} : null,
      stockPacks:Number.isSafeInteger(product.stockPacks) ? product.stockPacks : null,
      available:product.available === true || product.available === false ? product.available : null,
      chainOnly:Boolean(product.chainOnly), manual:Boolean(product.manual), readyConfirmed:Boolean(product.readyConfirmed),
      url:safeUrl(product.url), sourceUrl:safeUrl(product.nutritionSourceUrl || product.sourceUrl || product.url || scope.sourceUrl),
      checkedAt:product.nutritionCheckedAt || (product.manual ? (scope.referenceCheckedAt || scope.checkedAt) : product.checkedAt)
        || scope.checkedAt || scope.referenceCheckedAt || '',
      kcal:validNumber(product.kcal) ? product.kcal : null,
      macros:Object.fromEntries(nutrients.map(k => [k,validNumber(product.macros?.[k]) ? product.macros[k] : null])),
      ingredientsText:sc, allergensText:clean(product.allergensText) ||
        (Array.isArray(product.allergens) ? product.allergens.map(String).join(', ') : clean(product.allergens))
    };
  }
  function slotSignature(meal) {
    return JSON.stringify([meal.id, meal.type, meal.servings, meal.kcal, ...nutrients.map(k => meal.macros[k]),
      meal.ingredients.map(p => [p.id, p.grams])]);
  }
  function activeScope(state) {
    const shop = current(state);
    if (!shop || !state.weekStart) return null;
    return JSON.stringify([state.weekStart, shop.store, String(shop.branch)]);
  }
  function dietarySignature(state) {
    return JSON.stringify([state.diet || 'all', (state.exclusions || []).map(normalize).sort()]);
  }
  function entries(raw, state) {
    const key = activeScope(state);
    const stored = key && state.mealSwaps?.[key];
    if (!raw?.ok || !stored || stored.diet !== dietarySignature(state)) return {};
    return Object.fromEntries(Object.entries(stored.slots || {}).filter(([slot, s]) => {
      const [day, index] = slot.split('/').map(Number);
      const m = raw.days[day]?.meals[index];
      return m && s.original === slotSignature(m) && sameScope(s.product, current(state))
        && fullNutrition(s.product) && validGrams(s.grams);
    }));
  }
  const validGrams = n => Number.isFinite(n) && n >= 0.1 && n <= 5000 && Math.abs(n*10-Math.round(n*10)) < 1e-7;
  function homeAmounts(state) {
    return root.PantryLedger ? root.PantryLedger.amounts(root.PantryLedger.read(),state) : state.retailPantry || {};
  }
  function stockProduct(p,catalog,state) {
    if (!p) return null;
    const actual = catalog?.products?.find(item=>String(item.id) === p.id);
    const latest = state && root.RetailShop?.sourceProduct?.(state,p.id);
    if (latest && (root.RetailShop.soldOut(latest) || Number.isFinite(latest.stockPacks))) {
      return snapshot({...actual,...p,available:latest.available,stockPacks:latest.stockPacks},catalog);
    }
    if (actual) return snapshot(actual,catalog);
    if (catalog && !catalog.offline && p.available === true) return {...p,available:false};
    return p;
  }
  function reconcileStock(state,raw,catalog,pantry) {
    if (!raw?.ok || !catalog || !sameScope(catalog,current(state))) return [];
    const rows = entries(raw,state), used = new Map(raw.shopping.filter(r=>r.sku).map(r=>[r.sku,r.grams]));
    const removed = [];
    for (const [slot,s] of Object.entries(rows)) {
      const [di,mi] = slot.split('/').map(Number);
      const product = stockProduct(s.product,catalog,state);
      const grams = round(raw.days[di].meals[mi].servings * s.grams);
      const total = round((used.get(product.id) || 0) + grams);
      if (root.RetailShop.stockIssue(product,total,pantry)) {
        delete state.mealSwaps[activeScope(state)].slots[slot];
        root.ProteinBalance?.clear(state,di);
        removed.push(product.name);
      } else used.set(product.id,total);
    }
    return removed;
  }
  function portion(product, grams) {
    return {kcal:Math.round(product.kcal * grams / 100),
      macros:Object.fromEntries(nutrients.map(k => [k, round(product.macros[k] * grams / 100, 10)]))};
  }
  function servingGrams(meal, saved) {
    if (validGrams(saved?.grams)) return saved.grams;
    if (validGrams(meal.portionGrams)) return meal.portionGrams;
    const perPerson = round(meal.ingredients.reduce((sum, row) => sum + row.grams, 0) / meal.servings, 10);
    return validGrams(perPerson) ? perPerson : null;
  }
  function cost(product, grams) {
    const weight = product.unit === 'kg' ? 1000 : product.gramsPerPack;
    return product.priceKop > 0 && weight > 0 ? round(product.priceKop * grams / weight / 100) : null;
  }
  function totalCost(rows) {
    return rows.every(x => validNumber(x.cost)) ? round(rows.reduce((a,b) => a + b.cost,0)) : null;
  }
  function project(raw, records) {
    if (!Object.keys(records).length) return raw;
    const used = new Map();
    const ready = new Map();
    const days = raw.days.map((day, di) => {
      let changed = false;
      const items = day.meals.map((base, mi) => {
        const s = records[di + '/' + mi];
        if (!s) return base;
        changed = true;
        const p = s.product;
        const grams = round(s.grams * base.servings);
        for (const ing of base.ingredients) used.set(ing.id, (used.get(ing.id) || 0) + Math.round(ing.grams * 100));
        const id = 'ready:' + p.id;
        const readyRow = {id,sku:p.id,name:p.name,category:'Готовая еда',grams,readyProduct:p};
        const pooled = ready.get(id);
        if (pooled) pooled.grams = round(pooled.grams + grams);
        else ready.set(id, {...readyRow});
        return {...base, ...portion(p,s.grams), id, name:p.name, originalRecipeId:base.id, originalRecipeName:base.name,
          isReadySwap:true, readyProduct:p, portionGrams:s.grams, isTreatMeal:false, snackKind:null,
          minutes:0, equipment:[], method:'Отмерьте порцию по весу. Следуйте указаниям на упаковке.',
          portionNote:'На одну взрослую порцию — ' + number.format(s.grams) + ' г.',
          cost:cost(p,grams), ingredients:[readyRow]};
      });
      if (!changed) return day;
      return {...day, meals:items, cost:totalCost(items), kcal:items.reduce((sum,m) => sum + m.kcal,0),
        macros:Object.fromEntries(nutrients.map(k => [k,round(items.reduce((sum,m) => sum + m.macros[k],0),10)]))};
    });
    const shopping = raw.shopping.flatMap(row => {
      if (!used.has(row.id)) return [row];
      const grams = (Math.round(row.grams * 100) - used.get(row.id)) / 100;
      if (grams <= 0) return [];
      const kgPrice = validNumber(row.rubPerKg) ? row.rubPerKg :
        validNumber(row.cost) && row.grams > 0 ? row.cost * 1000 / row.grams : null;
      return [{...row, grams, cost:kgPrice === null ? null : round(grams * kgPrice / 1000)}];
    });
    for (const row of ready.values()) {
      const existing = shopping.findIndex(item => item.id === row.id);
      if (existing >= 0) row.grams = round(row.grams + shopping[existing].grams);
      const merged = {...row,cost:cost(row.readyProduct,row.grams)};
      if (existing < 0) shopping.push(merged);
      else shopping[existing] = merged;
    }
    return {...raw, days, shopping, totalCost:totalCost(shopping)};
  }
  function apply(raw, state) {
    if (!raw?.ok) return raw;
    bind(state, raw);
    const week = project(raw, entries(raw,state));
    return root.ProteinBalance?.overlay(week,state) || week;
  }

  const meat = /куриц|курин|цыпл|индей|индюш|свинин|свин[а-я]* мяс|бекон|ветчин|говя[дж]|телят|баран|колбас|мясо|фарш мяс|желатин/;
  const fish = /рыб|лосос|семг|тунец|тунц|сельд|минта[йя]|треск|горбуш|сурими|крабов.{0,5} палоч/;
  const seafood = /кревет|мидии|мидий|моллюск|ракообраз|кальмар|осьминог|краб(?:а|ы|ов|[^а-я]|$)/;
  const dairy = /молок|молочн.{0,4} (?:бел|жир|сыворот|порош|продукт)|лактоз|сливк|сметан|творо|йогурт|кефир|сыр(?:ом|а|у|ы|ный|[^а-я]|$)|масло сливочн/;
  const eggs = /яйц|яиц|яич|меланж/;
  const patterns = {
    'орехи':/орех|миндал|фундук|кешью|фисташ|пекан/,
    'глютен':/глютен|пшен|ржан|ячмен|полб|булгур|кускус/,
    'лактоза':dairy, 'арахис':/арахис/, 'морепродукты':seafood, 'яйца':eggs, 'мед':/мед(?:а|овый|[^а-я]|$)/,
    'соя':/со[яию]|соев/, 'рыба':fish, 'цитрусовые':/цитрус|лимон(?!ная кислота)|апельсин|мандарин|грейпфрут|лайм/,
    'кунжут':/кунжут|тахини/, 'грибы':/гриб|шампиньон|вешенк/, 'лук':/(?:^|[^а-я])лук(?:а|ом|овый|[^а-я]|$)/,
    'чеснок':/чеснок|чесноч/, 'оливки':/оливк|маслин/, 'баклажаны':/баклажан/, 'кинза':/кинз|кориандр/,
    'острое':/чил[иь]|перец остр|жгуч/, 'сахар':/сахар/, 'свинина':/свинин|свин[а-я]* мяс|бекон/,
    'красное мясо':/говя[дж]|телят|баран|свинин/, 'кофеин':/кофеин|кофе(?:й|[^а-я]|$)/, 'тофу':/тофу/
  };
  function restrictions(p, state) {
    const [main = '', ...traceParts] = normalize([p.ingredientsText,p.allergensText].filter(Boolean).join('. '))
      .split(/возможн[а-я]* содерж|может содерж|могут содерж|возможн[а-я]* след|следовые количества|(?:производится|произведен[а-я]*|изготовлен[а-я]*|упакован[а-я]*) на (?:предприятии|производстве|оборудовании|линии).{0,90}?(?:где|также|использу|перерабат)|на предприятии также|на том же оборудовании/);
    const trace = traceParts.join(' ');
    const direct = normalize(p.name) + ' ' + main;
    const conflicts = [], traces = [];
    for (const term of state.exclusions || []) {
      const key = normalize(term);
      if (!key) continue;
      const match = str => patterns[key] ? patterns[key].test(str) : str.includes(key);
      if (match(direct)) conflicts.push(term);
      else if (match(trace)) traces.push(term);
    }
    const diet = state.diet || 'all';
    if (diet !== 'all') {
      const forbidden = [meat];
      if (diet === 'vegetarian' || diet === 'vegan') forbidden.push(fish,seafood);
      if (diet === 'vegan') forbidden.push(dairy,eggs,patterns['мед']);
      if (forbidden.some(re => re.test(direct))) conflicts.push(dietaryNames[diet] || 'Тип питания');
    }
    return {conflicts,traces,needsReview:Boolean((state.exclusions?.length || diet !== 'all') && !conflicts.length)};
  }
  function exceed(day, raw) {
    const info = [];
    const cap = day.kcalLimit ?? raw.kcalLimit;
    if (Number.isFinite(cap) && day.kcal > cap) info.push('Энергия выше лимита на ' + number.format(day.kcal - cap) + ' ккал.');
    for (const k of nutrients) {
      const limits = raw.macroLimits?.[k] || {};
      if (Number.isFinite(limits.min) && day.macros[k] < limits.min)
        info.push(names[k] + ' ниже минимума на ' + number.format(round(limits.min - day.macros[k],10)) + ' г.');
      if (Number.isFinite(limits.max) && day.macros[k] > limits.max)
        info.push(names[k] + ' выше максимума на ' + number.format(round(day.macros[k] - limits.max,10)) + ' г.');
    }
    return info;
  }
  function preview(state, raw, di, mi, product, grams, catalog, pantry = homeAmounts(state)) {
    const base = raw?.ok && raw.days[di]?.meals[mi];
    if (base?.isWeekdayDessert) return {error:'Чтобы заменить эту порцию, открой «Изменить десерт или перекус» в меню этого дня.'};
    if (base?.isTreatMeal || base?.isProteinSnack) return {error:'Этот приём уже закреплён. Измени настройки читмила или отмени добор.'};
    if (!base || !activeScope(state) || !sameScope(product,current(state))) return {error:'Выбери действующую неделю и филиал.'};
    product = stockProduct(product,catalog,state);
    if (!fullNutrition(product)) return {error:'Для пересчёта нужны калорийность, белки, жиры и углеводы на 100 г. В карточке магазина часть значений отсутствует.'};
    if (!validGrams(grams)) return {error:'Укажи от 0,1 до 5 000 г на взрослую порцию с точностью до 0,1 г.'};
    const records = entries(raw,state);
    const currentWeek = apply(raw,state);
    const before = currentWeek.days[di];
    const key = di + '/' + mi;
    const baseWeek = project(raw,{...records,[key]:{product,grams}});
    const same = records[key]?.product.id === product.id && records[key].grams === grams;
    const projected = root.ProteinBalance?.overlay(baseWeek,state,same ? -1 : di) || baseWeek;
    const after = projected.days[di];
    const weeklyGrams = projected.shopping.find(r=>r.sku === product.id).grams;
    const stockProblem = root.RetailShop.stockIssue(product,weeklyGrams,pantry);
    return {before,after,stockProblem,shopping:projected.shopping,originalShopping:currentWeek.shopping,meal:after.meals[mi],
      previous:before.meals[mi],restrictions:restrictions(product,state),warnings:exceed(after,raw)};
  }
  function pins(raw,state) {
    return Object.entries(entries(raw,state)).map(([key,s])=>{
      const [day,slot]=key.split('/').map(Number);
      return {day,slot,product:s.product,grams:s.grams};
    });
  }
  function rebase(state,raw,pins) {
    const scope = activeScope(state);
    if (!scope || !raw?.ok || !Array.isArray(pins)) return false;
    const slots = {};
    for (const {day,slot,product,grams} of pins) {
      const base = raw.days[day]?.meals[slot];
      if (!base || !sameScope(product,current(state)) || !fullNutrition(product) || !validGrams(grams)) return false;
      slots[day + '/' + slot] = {original:slotSignature(base),product,grams};
    }
    state.mealSwaps = {...state.mealSwaps,[scope]:{diet:dietarySignature(state),slots}};
    return true;
  }
  function notify() {
    if (typeof save === 'function') save();
    if (typeof root.dispatchEvent === 'function') root.dispatchEvent(new Event('meal-swaps-change'));
  }
  function commit(state,raw,di,mi,product,grams,reviewed = false,catalog,pantry = homeAmounts(state)) {
    const p = stockProduct(snapshot(product),catalog,state);
    const check = preview(state,raw,di,mi,p,grams,catalog,pantry);
    if (check.error || check.stockProblem || check.restrictions.conflicts.length || (check.restrictions.needsReview && !reviewed)) return false;
    const key = activeScope(state);
    const slots = entries(raw,state);
    const prior = slots[di + '/' + mi];
    if (prior?.product.id !== p.id || prior.grams !== grams) root.ProteinBalance?.clear(state,di);
    slots[di + '/' + mi] = {original:slotSignature(raw.days[di].meals[mi]),product:p,grams};
    state.mealSwaps = {...state.mealSwaps,[key]:{diet:dietarySignature(state),slots}};
    state.resultDay = di;
    state.resultTab = 'menu';
    notify();
    return true;
  }
  function restore(state,raw,di,mi,silent = false) {
    const key = activeScope(state);
    const slot = di + '/' + mi;
    if (!entries(raw,state)[slot]) return false;
    const slots = {...state.mealSwaps[key].slots};
    delete slots[slot];
    root.ProteinBalance?.clear(state,di);
    const all = {...state.mealSwaps};
    if (Object.keys(slots).length) all[key] = {...all[key],slots};
    else delete all[key];
    state.mealSwaps = all;
    state.resultDay = di;
    state.resultTab = 'menu';
    if (!silent) notify();
    return true;
  }

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function btn(text, cls, handler) {
    const el = node('button',cls,text);
    el.type = 'button';
    el.addEventListener('click',handler);
    return el;
  }
  function open(state, raw, dayIndex, mealIndex, trigger) {
    if (!raw?.ok || !raw.days[dayIndex]?.meals[mealIndex]) return false;
    bind(state, raw);
    const saved = entries(raw,state)[dayIndex + '/' + mealIndex];
    if (saved) openProduct(state,saved.product,trigger,{dayIndex,mealIndex,direct:true});
    else root.ReadyFood.open(trigger,{dayIndex,mealIndex});
    return true;
  }
  function field(text,control) {
    const label = node('label','swap-field',text);
    control.setAttribute('aria-label',text);
    label.append(control);
    return label;
  }
  function option(value,label) {
    const el = node('option','',label);
    el.value = String(value);
    return el;
  }
  function nutritionTable(estimate) {
    const table = node('table','swap-table');
    table.createCaption().textContent = 'КБЖУ на взрослого';
    const row = table.createTHead().insertRow();
    for (const text of ['Показатель','Порция','День до','День после','Разница']) {
      const th = node('th','',text);
      th.scope = 'col'; row.append(th);
    }
    const body = table.createTBody();
    for (const k of ['kcal', ...nutrients]) {
      const tr = body.insertRow();
      const head = node('th','',names[k] + (k === 'kcal' ? ', ккал' : ', г'));
      head.scope = 'row';
      const value = item => k === 'kcal' ? item.kcal : item.macros[k];
      const delta = round(value(estimate.after) - value(estimate.before),10);
      tr.append(head,node('td','',number.format(value(estimate.meal))),node('td','',number.format(value(estimate.before))),node('td','',number.format(value(estimate.after))),
        node('td','',(delta > 0 ? '+' : '') + number.format(delta)));
    }
    return table;
  }
  function sourceText(p) {
    const section = node('div','swap-label');
    const facts = node('p','fine','Источник КБЖУ — ' + (p.store === 'magnit' ? 'Магнит' : 'Пятёрочка') + ', на 100 г.');
    const href = safeUrl(p.sourceUrl || p.url);
    if (href) {
      const link = node('a','','Карточка магазина');
      link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
      facts.append(' ',link);
    }
    if (p.checkedAt && !Number.isNaN(Date.parse(p.checkedAt))) facts.append(' Данные от ' + new Date(p.checkedAt).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}) + '.');
    section.append(facts);
    if (fullNutrition(p)) section.append(node('p','fine',number.format(p.kcal) + ' ккал · Б ' + number.format(p.macros.protein) + ' г · Ж ' +
      number.format(p.macros.fat) + ' г · У ' + number.format(p.macros.carbs) + ' г'));
    const details = node('details','swap-composition');
    details.append(node('summary','','Состав и аллергены по данным магазина'),node('p','fine',p.ingredientsText || 'Полный состав в карточке отсутствует.'));
    if (p.allergensText) details.append(node('p','fine',p.allergensText));
    section.append(details);
    return section;
  }
  function basketPreview(result, catalog, state, pantry = {}) {
    const shop = root.RetailShop;
    const extras = shop.extras(state);
    const pricing = shop.pricing(state);
    const quote = rows => shop.quote(rows,catalog.products,extras,[],pantry,pricing);
    const before = quote(result.originalShopping);
    const after = quote(result.shopping);
    const snapshot = result.meal.readyProduct;
    const product = catalog.products.find(p => String(p.id) === snapshot.id) || snapshot;
    const row = result.shopping.find(r => r.sku === snapshot.id);
    const neededGrams = row.grams;
    const fromPantry = (after.used || []).filter(r => r.id === row.id).reduce((sum,r) => sum + r.grams,0);
    const toBuy = Math.max(0,round(neededGrams - fromPantry));
    const extra = Number(extras[snapshot.id]) || 0;
    const line = after.lines.find(l => String(l.product.id) === snapshot.id);
    const unavailable = !line && toBuy > 0 && !!shop.stockIssue(product,neededGrams,pantry);
    const quantity = unavailable ? null : line ? line.quantity : product.unit === 'kg' && product.stepGrams > 0 ?
      Math.ceil((toBuy + extra) / product.stepGrams) * product.stepGrams : product.unit === 'pack' && product.gramsPerPack > 0 ?
        Math.ceil(toBuy / product.gramsPerPack) + extra : null;
    const estimate = after.missing.find(r => r.sku === row.sku)?.estimate;
    const priceKop = line?.sumKop ?? estimate?.sumKop ?? (quantity === 0 ? 0 : null);
    return {before,after,product,quantity,priceKop,fromPantry,neededGrams,unavailable,estimated:!unavailable && !line && quantity > 0};
  }
  function basketText(result,catalog,state) {
    const ledger = root.PantryLedger;
    const balance = ledger ? ledger.amounts(ledger.read(),state) : {};
    const b = basketPreview(result,catalog,state,balance);
    const box = node('section','swap-basket');
    box.append(node('h4','','Недельная корзина'));
    const rub = kop => number.format(kop / 100) + ' ₽';
    function amount(q) {
      return q.totalKop == null ? rub(q.subtotalKop) + ' по известным позициям, без цены или наличия — ' + q.missing.length :
        (root.RetailBasket.pendingStock(q) ? '≈ ' : '') + rub(q.totalKop);
    }
    box.append(node('p','fine','Сейчас — ' + amount(b.before) + '.'),node('p','','После замены — ' + amount(b.after) + '.'));
    if (b.after.totalKop != null && b.before.totalKop != null) {
      const delta = b.after.totalKop - b.before.totalKop;
      box.append(node('p','fine',delta ? 'Разница — ' + (delta > 0 ? '+' : '−') + rub(Math.abs(delta)) + '.' : 'Стоимость корзины останется прежней.'));
    } else box.append(node('p','fine',b.after.totalKop == null ? 'Полная стоимость после замены и точная разница пока неизвестны.' :
      'Полная стоимость исходной корзины неизвестна. Точную разницу пока не посчитать.'));
    if (state.budget > 0) box.append(node('p','swap-budget',root.RetailBasket.budgetText(b.after,state.budget)));
    const p = b.product;
    let pack = 'На все порции этого блюда за неделю — ' + number.format(b.neededGrams) + ' г.';
    if (b.fromPantry) pack += ' Уже дома — ' + number.format(b.fromPantry) + ' г.';
    if (b.quantity === 0) pack += ' Покупать дополнительно не требуется.';
    else if (b.quantity != null) {
      const quantity = p.unit === 'kg' ? number.format(b.quantity) + ' г (шаг ' + number.format(p.stepGrams) + ' г)' :
        number.format(b.quantity) + ' уп. по ' + number.format(p.gramsPerPack) + ' г';
      pack += (b.estimated ? ' При наличии потребуется купить ' : ' В корзине по этому товару — ') + quantity + '.';
      if (b.priceKop != null) pack += (b.estimated ? ' По последней цене это ' : ' Стоимость — ') + rub(b.priceKop) + '.';
    } else pack += b.unavailable ? ' Нужна замена, остатка дома недостаточно.' : ' Размер упаковки или шаг веса магазин не указал.';
    box.append(node('p','fine',pack));
    return box;
  }
  function openProduct(state, product, trigger, target, catalog) {
    if (document.getElementById('meal-swap-dialog')?.open) return;
    const raw = weeks.get(state);
    const openingScope = activeScope(state);
    const dialog = node('dialog','meal-swap-dialog');
    dialog.id = 'meal-swap-dialog';
    dialog.setAttribute('aria-labelledby','meal-swap-title');
    const top = node('header','swap-head');
    const heading = node('h2','','Замена приёма пищи');
    heading.id = 'meal-swap-title'; heading.tabIndex = -1;
    const close = () => dialog.close();
    top.append(heading,btn('Закрыть','secondary',close));
    const body = node('div','swap-scroll');
    dialog.append(top,body);
    document.body.append(dialog);
    const changedStore = () => { if (dialog.open) close(); };
    const checkedCatalog = event => {
      if (sameScope(event.detail,current(state)) && catalog && !sameCatalog(catalog,event.detail)) changedStore();
    };
    root.addEventListener('retail-store-change',changedStore);
    root.addEventListener('published-catalog-checked',checkedCatalog);
    dialog.addEventListener('close',() => {
      root.removeEventListener('retail-store-change',changedStore);
      root.removeEventListener('published-catalog-checked',checkedCatalog);
      dialog.remove();
      if (trigger?.isConnected && !trigger.closest('dialog:not([open])')) trigger.focus({preventScroll:true});
    },{once:true});
    body.append(node('h3','swap-name',product.name));
    if (!raw || !sameScope(product,current(state))) {
      body.append(node('p','',raw ? 'Филиал изменился. Открой карточку из нового каталога.' :
        'Сначала составь недельное меню. Затем здесь можно выбрать день, приём пищи и вес порции.'));
      dialog.showModal(); heading.focus(); return;
    }
    const knownTarget = Number.isInteger(target?.dayIndex) && Number.isInteger(target?.mealIndex) &&
      raw.days[target.dayIndex]?.meals[target.mealIndex];
    const initialDay = knownTarget ? target.dayIndex : (raw.days[state.resultDay] ? Number(state.resultDay) : 0);
    const day = node('select'), meal = node('select'), grams = node('input');
    for (const [i,item] of raw.days.entries()) day.append(option(i,item.day));
    day.value = initialDay;
    day.disabled = meal.disabled = Boolean(knownTarget);
    grams.type = 'number'; grams.min = 0.1; grams.max = 5000; grams.step = 0.1; grams.required = true; grams.inputMode = 'decimal';
    const fields = node('div','swap-fields');
    fields.append(field('День недели',day),field('Приём пищи',meal),field('Граммы на взрослую порцию',grams));
    const storeName = product.store === 'magnit' ? 'Магнит' : 'Пятёрочка';
    body.append(node('p','fine',storeName + ' · ' + (product.address || 'филиал ' + product.branch)),fields);
    const previewBox = node('div','swap-preview');
    const permitted = node('label','swap-review');
    const confirmed = node('input'); confirmed.type = 'checkbox';
    permitted.append(confirmed,'Я сверил(а) состав и сведения о возможных следах на упаковке со своими ограничениями.');
    const note = node('div','swap-notes');
    if (product.available === false) note.append(node('p','swap-warning','Блюда нет в продаже. Можно использовать порцию из домашних запасов.'));
    else if (product.available !== true && !product.readyConfirmed) note.append(node('p','swap-warning','Наличие в этом филиале не подтверждено. Проверь его перед покупкой.'));
    body.append(previewBox,sourceText(product),note,permitted);
    const actions = node('div','swap-actions');
    const status = node('p','fine'); status.setAttribute('role','status');
    const successful = () => {
      close();
      for (const id of ['ready-food','recipe-catalog']) {
        const picker = document.getElementById(id);
        if (picker?.open) picker.close();
      }
      requestAnimationFrame(() => document.querySelectorAll('.day-meal')[Number(meal.value)]?.querySelector('.result-edit-link')?.focus({preventScroll:true}));
    };
    const submit = btn(target?.saladFor ? 'Проверить замену на всю неделю' : 'Сохранить замену','primary',() => {
      if (target?.saladFor) {
        const dayIndex=Number(day.value), slot=Number(meal.value);
        root.SaladReplacementView.open(state,{product:target.saladFor,day:dayIndex,grams:grams.valueAsNumber,
          add:{day:dayIndex,slot}},product.id,submit,successful);
        return;
      }
      if (weeks.get(state) !== raw || activeScope(state) !== openingScope || !commit(state,raw,Number(day.value),Number(meal.value),product,grams.valueAsNumber,confirmed.checked,catalog)) {
        status.textContent = 'Проверь текущую неделю, порцию и ограничения.'; refresh(); return;
      }
      successful();
    });
    const undo = btn('Вернуть исходное блюдо','secondary',async () => {
      if (weeks.get(state) !== raw || activeScope(state) !== openingScope) return;
      const action = restoreActions.get(state);
      const restored = action ? await action(Number(day.value),Number(meal.value)) : restore(state,raw,Number(day.value),Number(meal.value));
      if (restored) successful();
    });
    const cancel = btn('Отмена','secondary',close);
    actions.append(submit);
    if (target?.direct) actions.append(btn('Выбрать другое блюдо','secondary',() => {
      dialog.addEventListener('close',() => root.ReadyFood.open(trigger,target),{once:true});
      close();
    }));
    actions.append(undo,cancel);
    body.append(status,actions);
    function refresh() {
      const di = Number(day.value), mi = Number(meal.value);
      const base = raw.days[di].meals[mi];
      const saved = entries(raw,state)[di + '/' + mi];
      undo.hidden = !saved;
      const result = preview(state,raw,di,mi,product,grams.valueAsNumber,catalog);
      previewBox.replaceChildren();
      const original = saved ? saved.product.name + ' (исходное блюдо — ' + base.name + ')' : base.name;
      const from = servingGrams(base,saved);
      previewBox.append(node('p','swap-original',original + (from ? ' · ' + number.format(from) + ' г на человека' : '') +
        (from && !saved && !base.portionGrams ? ' по весу ингредиентов.' : '.')));
      const assessment = result.restrictions || restrictions(product,state);
      if (result.error) previewBox.append(node('p','swap-warning',result.error));
      else {
        previewBox.append(node('p','fine','Всего для семьи — ' + number.format(result.meal.ingredients[0].grams) + ' г (' +
          number.format(grams.valueAsNumber) + ' г × ' + number.format(base.servings) + ').'),nutritionTable(result));
        for (const text of result.warnings) previewBox.append(node('p','swap-warning',text));
        const cap = result.after.kcalLimit ?? raw.kcalLimit;
        if (Number.isFinite(cap)) previewBox.append(node('p','fine','Лимит на этот день — ' + number.format(cap) + ' ккал.'));
        const limits = nutrients.filter(k => Number.isFinite(raw.macroLimits?.[k]?.min) || Number.isFinite(raw.macroLimits?.[k]?.max)).map(k => {
          const range = raw.macroLimits[k];
          return names[k] + ' ' + [Number.isFinite(range.min) && 'от ' + number.format(range.min),Number.isFinite(range.max) && 'до ' + number.format(range.max)].filter(Boolean).join(' ') + ' г';
        });
        if (limits.length) previewBox.append(node('p','fine','Заданные диапазоны — ' + limits.join(' · ') + '.'));
        if (Array.isArray(catalog?.products) && sameScope(catalog,current(state))) previewBox.append(basketText(result,catalog,state));
      }
      if (assessment.conflicts.length)
        previewBox.append(node('p','swap-warning','В составе есть совпадение с ограничениями — ' + assessment.conflicts.join(', ') + '. Выбери другое блюдо.'));
      if (assessment.traces.length)
        previewBox.append(node('p','swap-warning','Магазин указывает возможные следы. Затронуты исключения — ' + assessment.traces.join(', ') + '.'));
      if (assessment.needsReview) {
        const selected = [dietaryNames[state.diet], ...(state.exclusions || [])].filter(Boolean).join(', ');
        previewBox.append(node('p','fine','Твои ограничения — ' + selected + '. Проверь полную маркировку, включая состав сложных ингредиентов.'));
      }
      if (result.stockProblem) previewBox.append(node('p','swap-warning',result.stockProblem));
      permitted.hidden = !assessment.needsReview || Boolean(target?.saladFor);
      submit.disabled = Boolean(!catalog || result.error || result.stockProblem || assessment.conflicts.length || (assessment.needsReview && !confirmed.checked && !target?.saladFor));
    }
    function setGrams() {
      const saved = entries(raw,state)[day.value + '/' + meal.value];
      grams.value = servingGrams(raw.days[Number(day.value)].meals[Number(meal.value)],saved) ?? '';
      confirmed.checked = false;
      refresh();
    }
    function setMeals() {
      const list = raw.days[Number(day.value)].meals;
      meal.replaceChildren(...list.map((m,i) => option(i,(meals[m.type] || 'Приём пищи') + ' · ' + m.name)));
      if (knownTarget) meal.value = target.mealIndex;
      setGrams();
    }
    day.addEventListener('change',setMeals);
    meal.addEventListener('change',setGrams);
    grams.addEventListener('input',refresh);
    confirmed.addEventListener('change',refresh);
    setMeals(); dialog.showModal(); heading.focus();
    if (!catalog) root.RetailShop.catalog(state).then(loaded => {
      if (dialog.open && sameScope(loaded,current(state))) { catalog = loaded; refresh(); }
    }).catch(() => {});
  }
  root.MealSwap = {bind,setRestoreAction,apply,open,openProduct,restore,commit,preview,rebase,pins,activeScope,reconcileStock,dayWarnings:exceed,basketPreview,snapshot,fullNutrition,restrictions,servingGrams};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MealSwap;
}(typeof window !== 'undefined' ? window : globalThis));
