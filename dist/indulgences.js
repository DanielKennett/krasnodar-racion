(function () {
  'use strict';

  const snackLabels = { fruit: 'Фрукты', dairy: 'Молочный перекус', chocolate: 'Шоколад', cookies: 'Печенье',
    nuts: 'Орехи', icecream: 'Мороженое', salty: 'Чипсы и солёные закуски' };
  const pageSize = 8;
  let query = '';
  let visible = pageSize;
  let storeData = null, storeScope = '', loading = null, expandedSku = '', storeLimit = 5;
  const fmt = n => Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2});
  const storeRows = () => window.StoreTreats?.selected(state) || [];
  function currentProducts() {
    return storeData && StoreTreats.scopeKey(state) === storeScope ? StoreTreats.products(storeData) : null;
  }

  function favoriteOptions() {
    const likes = new Set(state.likes);
    return MenuPlanner.eligibleRecipes(state).slice().sort((a, b) =>
      Number(likes.has(b.id)) - Number(likes.has(a.id)) || a.name.localeCompare(b.name, 'ru'));
  }

  function validation(options, allowedSnacks) {
    const days = state.treatDaysPerWeek || 0;
    if (!Number.isInteger(days) || days < 0 || days > 7) return 'Выбери число дней от 0 до 7.';
    if (days > 0) {
      const selected = state.favoriteMealIds || [];
      const products = storeRows();
      const eligible = new Set(options.map(recipe => recipe.id));
      if (selected.some(id => !eligible.has(id))) return 'Удали любимые блюда, которые больше не подходят под условия анкеты.';
      for (const record of products) {
        if (!record?.product?.id) return 'Проверь выбранные магазинные продукты.';
        const product = StoreTreats.reconcile(record,state,currentProducts());
        const info = StoreTreats.assess(product,state,record.grams,record.reviewed,record.allowUnavailable);
        if (info.problem) return product.name + '. ' + info.problem;
      }
      if (state.hasLimit && ![0, 100, 200].includes(state.treatExtraKcal || 0)) return 'Выбери лимит для дней с читмилом.';
    }
    if (state.includeSnacks) {
      const kinds = state.snackKinds || [];
      if (!allowedSnacks.length) return 'Для выбранных условий в каталоге нет перекусов. Можно выключить ежедневный перекус.';
      if (kinds.some(kind => !allowedSnacks.includes(kind))) return 'Сними неподходящие виды перекусов.';
    }
    return '';
  }

  function normalized(text) {
    return text.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
  }

  function favoriteResults(options) {
    const tokens = normalized(query).split(/\s+/u).filter(Boolean);
    const matches = options.filter(recipe => tokens.every(term => normalized(recipe.name).includes(term)));
    const picked = new Set(state.favoriteMealIds || []);
    const likes = new Set(state.likes);
    const rows = matches.slice(0, visible).map(recipe => {
      const label = escapeText(recipe.name);
      return `<button type="button" class="favorite-option" data-favorite-option="${escapeText(recipe.id)}" aria-pressed="${picked.has(recipe.id)}"><span><strong>${label}</strong><small>${cookTimeText(recipe.minutes)} · ${num(recipe.kcal)} ккал${likes.has(recipe.id) ? ' · Тебе понравилось' : ''}</small></span><span class="check" aria-hidden="true"></span></button>`;
    }).join('');
    const more = matches.length > visible
      ? `<button type="button" class="secondary favorite-more" data-more-favorites>Показать ещё ${Math.min(pageSize, matches.length - visible)}</button>` : '';
    const message = matches.length ? 'Домашних рецептов — ' + matches.length
      : query.trim() ? 'Домашних рецептов по этому запросу нет.' : 'По условиям анкеты домашних рецептов нет.';
    return `<p class="fine favorite-count" role="status">${message}</p>${rows}${more}`;
  }

  function selectable() {
    const list = currentProducts() || [];
    const inventory = window.PantryLedger ? PantryLedger.amounts(PantryLedger.read(),state) : {};
    const byId = new Map(list.map(p => [p.id,p]));
    for (const record of storeRows()) {
      if (!record?.product?.id) continue;
      const id = record.product.id;
      if (byId.get(id)?.chainOnly || (!byId.has(id) && inventory['ready:' + id] >= 0.1))
        byId.set(id,StoreTreats.reconcile(record,state,list));
    }
    return [...byId.values()].filter(p => !RetailShop.stockIssue(p,0.1,inventory));
  }
  function findProduct(id) { return selectable().find(p => p.id === id); }
  function availability(p) {
    if (RetailShop.soldOut(p)) {
      const grams = window.PantryLedger ? PantryLedger.amounts(PantryLedger.read(),state)['ready:' + p.id] || 0 : 0;
      return grams ? 'Только из домашних запасов · дома ' + fmt(grams) + ' г' : 'Нет в наличии';
    }
    return p.available === true ? 'В наличии на момент проверки' : p.readyConfirmed ? 'Наличие отмечено тобой' : 'Наличие в филиале не подтверждено';
  }
  const ru = (p,g) => {
    const d = StoreTreats.dose(p,g);
    return fmt(d.kcal) + ' ккал · Б ' + fmt(d.macros.protein) + ' г · Ж ' + fmt(d.macros.fat) + ' г · У ' + fmt(d.macros.carbs) + ' г';
  };
  function priceInfo(p) {
    const unit = p.unit === 'kg' ? (p.stepGrams > 0 ? 'шаг ' + fmt(p.stepGrams) + ' г' : 'на вес') :
      (p.gramsPerPack ? fmt(p.gramsPerPack) + ' г в упаковке' : 'упаковка');
    const preview = p.priceKop > 0 && (p.gramsPerPack || p.stepGrams) ?
      RetailShop.purchase(p,p.unit === 'pack' ? p.gramsPerPack : p.stepGrams,0,RetailShop.pricing(state)) : null;
    let price = preview ? (p.manual ? 'Своя цена ' : '') + fmt(preview.unitPriceKop / 100) + ' ₽ ' +
      (p.unit === 'kg' ? 'за кг' : 'за упаковку') : 'Цена не подтверждена';
    if (preview?.appliedPromotion) price += preview.appliedPromotion.kind.includes('card') ? ' по карте' : ' по акции';
    if (p.promotion?.minPacks > 1) price += ' · условие скидки — от ' + p.promotion.minPacks + ' уп.';
    return unit + ' · ' + price;
  }
  function editor(p,missing = null) {
    const saved = storeRows().find(r => r.product.id === p.id);
    const portion = p.storeTreatKind === 'dessert' ? SnackShelf.portion(p) : p.gramsPerPack > 0 ? p.gramsPerPack : p.stepGrams > 1 ? p.stepGrams : 100;
    const grams = missing?.grams ?? saved?.grams ?? (RetailShop.soldOut(p) ? Math.min(portion,PantryLedger.amounts(PantryLedger.read(),state)['ready:' + p.id]) : portion);
    const checked = saved?.reviewed === StoreTreats.reviewKey(p,state);
    const info = StoreTreats.assess(p,state,grams,saved?.reviewed,saved?.allowUnavailable);
    const restricted = info.restriction;
    const stamp = Date.parse(p.checkedAt);
    const href = p.sourceUrl || p.url;
    const source = href && /^https:\/\//.test(href) ? '<a href="' + escapeText(href) + '" target="_blank" rel="noopener noreferrer">Карточка товара</a>' : '';
    return '<section class="ready-card" data-treat-editor="' + escapeText(p.id) + '">' +
      '<p class="fine">' + (p.storeTreatKind === 'dessert' ? 'Перекус дополнит основные блюда в день читмила.' : 'Готовое блюдо займёт один из основных приёмов пищи.') + '</p>' +
      '<p class="fine">' + escapeText(priceInfo(p)) + ' · ' + escapeText(availability(p)) + '.</p>' +
      '<p class="fine">' + source + (Number.isFinite(stamp) ? ' · данные от ' + new Date(stamp).toLocaleDateString('ru',{timeZone:'Europe/Moscow'}) : '') + '</p>' +
      (window.MealSwap.fullNutrition(p) ? '<p class="fine">На 100 г — ' + ru(p,100) + '.</p>' : '') +
      '<label class="field-label" for="treat-portion">Граммы на взрослую порцию</label>' +
      '<input class="text-field" id="treat-portion" type="number" min="0.1" max="5000" step="0.1" inputmode="decimal" value="' + fmt(grams).replace(',','.').replace(/\s/g,'') + '">' +
      '<p id="treat-dose" class="fine" role="status"></p>' +
      '<details class="swap-composition"><summary>Состав и аллергены</summary><p class="fine">' +
      escapeText([p.ingredientsText,p.allergensText].filter(Boolean).join(' ') || 'В карточке нет полного состава. Его можно проверить на упаковке.') + '</p></details>' +
      (restricted?.traces.length ? '<p class="swap-warning">Магазин указывает возможные следы. Затронуты исключения — ' + escapeText(restricted.traces.join(', ')) + '.</p>' : '') +
      (restricted?.needsReview ? '<label class="swap-review"><input type="checkbox" id="treat-reviewed"' + (checked ? ' checked' : '') +
        '>Я сверил(а) маркировку и возможные следы со своими ограничениями.</label>' : '') +
      (info.unavailable ? '<label class="swap-review"><input type="checkbox" id="treat-unavailable"' + (saved?.allowUnavailable ? ' checked' : '') +
        '>Сохранить в любимые с непроверенным наличием. Для расчёта покупки понадобятся цена и наличие в филиале.</label>' : '') +
      '<p class="fine" role="status" id="store-treat-problem"></p><button class="secondary" type="button" id="save-store-treat"' +
      (missing?.favorite ? ' data-replace-favorite="'+escapeText(missing.product.id)+'"' : '')+'>' +
      (missing?.favorite ? 'Заменить «'+escapeText(missing.product.name)+'» в любимых' : saved ? 'Сохранить порцию' : 'Добавить в любимые') + '</button></section>';
  }
  function readEditor() {
    const p = findProduct(expandedSku);
    if (!p || !document.getElementById('treat-portion')) return null;
    const grams = document.getElementById('treat-portion').valueAsNumber;
    const reviewed = document.getElementById('treat-reviewed')?.checked ? StoreTreats.reviewKey(p,state) : '';
    const allowUnavailable = Boolean(document.getElementById('treat-unavailable')?.checked);
    return {product:p,grams,reviewed,allowUnavailable};
  }
  function updateEditor() {
    const record = readEditor();
    if (!record) return;
    const {product,grams,reviewed,allowUnavailable} = record;
    const info = StoreTreats.assess(product,state,grams,reviewed,allowUnavailable);
    document.getElementById('treat-dose').textContent = grams > 0 && MealSwap.fullNutrition(product) ? 'Твоя порция — ' + ru(product,grams) + '.' : '';
    document.getElementById('store-treat-problem').textContent = info.problem;
    document.getElementById('save-store-treat').disabled = Boolean(info.problem);
  }
  function drawStore() {
    const panel = document.getElementById('store-treat-options');
    if (!panel || !window.StoreTreats) return;
    const scope = StoreTreats.scopeKey(state);
    if (!scope) {
      panel.innerHTML = '<p class="fine">Для поиска готовой еды и сладостей выбери филиал «Магнита» или «Пятёрочки».</p>';
      return;
    }
    const fmtStore = state.stores[0] === 'Магнит' && scope.endsWith('/992369') ? 'Магнит Семейный' : state.stores[0];
    const showShelf=storeData && !query.trim();
    const stamp=Date.parse(storeData?.checkedAt);
    const checked=Number.isFinite(stamp) ? ' · данные от '+new Date(stamp).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}) : '';
    const head = '<p class="field-label">' + escapeText(fmtStore) + ' · ' + escapeText(storeData?.address || scope.split('/')[1]) + '</p>' +
      '<button type="button" class="result-edit-link" data-edit-treat-pantry>Запасы дома</button>' +
      (showShelf ? '<section class="snack-preferences"><h3>Перекусы из филиала</h3>' +
        (checked ? '<p class="fine">'+(storeData.offline ? 'Сохранённый каталог' : 'Наличие и цена')+checked+'</p>' : '')+
        '<div class="snack-shelf"></div></section>' : '');
    const choices = selectable();
    const rows = choices.filter(p => StoreTreats.matches(p,query));
    const featured = ['1000310526','1000085322'];
    const order = p => featured.includes(p.id) ? featured.indexOf(p.id) : 2;
    rows.sort((a,b) => order(a) - order(b) || a.name.localeCompare(b.name,'ru'));
    const unavailableMatch = !rows.length && currentProducts()?.find(p => StoreTreats.matches(p,query));
    const pantry = window.PantryLedger ? PantryLedger.amounts(PantryLedger.read(),state) : {};
    const prior = SaladReplacement.blocked(state,storeData,null,pantry).find(t=>!query.trim() || StoreTreats.matches(t.product,query));
    const missing = prior ? {...prior,favorite:true} : unavailableMatch && query.trim() && SaladReplacement.salad(unavailableMatch) ?
      {product:unavailableMatch,grams:200} : null;
    const similar = missing ? SaladReplacement.offers(state,storeData,missing.product,missing.grams)
      .filter(o=>!missing.favorite || !storeRows().some(r=>r.product.id===o.product.id)) : [];
    const alternatives = !missing && !rows.length && query.trim() ? choices.filter(p =>
      (!unavailableMatch || StoreTreats.kind(p) === StoreTreats.kind(unavailableMatch)) &&
      (p.available === true || p.readyConfirmed) && MealSwap.fullNutrition(p) && !MealSwap.restrictions(p,state).conflicts.length).slice(0,3) : [];
    const visibleItems = rows.length ? rows.slice(0,storeLimit) : alternatives;
    const expanded = (rows.length ? rows : alternatives).find(p => p.id === expandedSku);
    if (expanded && !visibleItems.includes(expanded)) visibleItems.unshift(expanded);
    panel.innerHTML = head + '<p class="fine favorite-count" role="status">' + (!storeData && !rows.length ? 'Загружаем товары…' :
      rows.length ? 'Товаров по запросу — ' + rows.length : 'По запросу подходящих товаров нет.' +
        (alternatives.length ? ' Можно выбрать другой товар в наличии.' : '')) + '</p>' +
      (missing ? '<p class="field-label">Вместо «'+escapeText(missing.product.name)+'»</p>'+
        (similar.length ? similar.map(o=>'<button class="favorite-option" type="button" data-store-treat="'+escapeText(o.product.id)+
          '" aria-expanded="'+(expandedSku===o.product.id)+'"><span><strong>'+escapeText(o.product.name)+'</strong><small>'+
          escapeText(SaladReplacement.portionText(o))+' К покупке — '+escapeText(SaladReplacement.packText(o.product,o.purchase))+
          '.</small></span></button>'+(expandedSku===o.product.id ? editor(o.product,missing) : '')).join('') :
          '<p class="fine">В этом филиале пока нет похожего салата с подтверждёнными наличием, ценой и КБЖУ.</p>') : '') +
      visibleItems.filter(p=>!similar.some(o=>o.product.id===p.id)).map(p => '<button class="favorite-option" type="button" data-store-treat="' + escapeText(p.id) +
        '" aria-expanded="' + (p.id === expandedSku) + '"><span><strong>' + escapeText(p.name) + '</strong><small>' +
        escapeText(priceInfo(p)) + ' · ' + escapeText(availability(p)) + '</small></span></button>' + (p.id === expandedSku ? editor(p) : '')).join('') +
      (rows.length > storeLimit ? '<button type="button" class="secondary favorite-more" data-more-treats>Ещё товары</button>' : '') +
      (storeData?.offline ? '<button class="secondary" type="button" data-treat-reload>Повторить загрузку товаров</button>' : '');
    if(showShelf) {
      const inventory=PantryLedger.amounts(PantryLedger.read(),state);
      const suggested=SnackShelf.options(storeData,state,inventory,RetailShop.extras(state));
      SnackShelf.mount(panel.querySelector('.snack-shelf'),suggested,{choose:item=>{
        query=item.product.name; expandedSku=item.product.id;
        document.getElementById('favorite-query').value=query; updateFavorites();
        const input=document.getElementById('treat-portion');
        if(input) { if(!storeRows().some(r=>r.product.id===expandedSku)) input.value=item.grams; updateEditor(); input.focus(); }
      }});
    }
    updateEditor();
  }
  async function loadStore(refresh = false) {
    if (!document.getElementById('store-treat-options') || !window.StoreTreats) return;
    const key = StoreTreats.scopeKey(state);
    if (key !== storeScope) { storeScope = key; storeData = null; expandedSku = ''; loading = null; }
    drawStore();
    if (!key || loading || (storeData && !refresh)) return;
    const request = RetailShop.catalog(state,refresh);
    loading = request;
    try {
      const response = await request;
      if (loading !== request || key !== StoreTreats.scopeKey(state)) return;
      storeData = response;
    } catch {
      if (loading !== request || key !== StoreTreats.scopeKey(state)) return;
      storeData = {products:[],offline:true};
    } finally {
      if (loading === request) loading = null;
    }
    if (document.getElementById('store-treat-options')) updateFavorites();
  }

  function chosenFavorites(options) {
    const byId = new Map(MenuPlanner.recipes.map(recipe => [recipe.id, recipe]));
    const eligible = new Set(options.map(recipe => recipe.id));
    const choices = new Set(selectable().map(p => p.id));
    return (state.favoriteMealIds || []).map(id => {
      const name = escapeText(byId.get(id)?.name || id);
      const incompatible = eligible.has(id) ? '' : ' · не подходит';
      return `<button type="button" data-remove-favorite="${escapeText(id)}" aria-label="Убрать ${name}">${name}${incompatible} ×</button>`;
    }).join('') + storeRows().filter(r => r?.product?.id).map(r => {
      const actual = StoreTreats.reconcile(r,state,currentProducts());
      const canEdit = choices.has(actual.id);
      const name = escapeText(actual.name);
      const label = canEdit ? '<button type="button" data-edit-store-treat="' + escapeText(actual.id) + '">' + name + ' · ' + fmt(r.grams) + ' г</button>' :
        '<span>' + name + (RetailShop.soldOut(actual) ? ' · закончился' : ' · нет в каталоге филиала') + '</span>';
      return label + '<button type="button" data-remove-store-treat="' + escapeText(actual.id) + '" aria-label="Убрать ' + name + '">×</button>';
    }).join('');
  }

  function favoritePicker(options) {
    return `<section class="panel indulgence-panel favorite-picker"><h2>Любимые блюда и продукты</h2>
      <p class="fine">Можно выбрать позже. Пока список пуст, на дни читмила подберём обычные блюда в заданных пределах.</p>
      <div class="favorite-picked" id="favorite-picked">${chosenFavorites(options)}</div>
      <label for="favorite-query" class="field-label">Найти рецепт или товар</label>
      <input id="favorite-query" class="text-field" type="search" placeholder="Крабовый салат, сникерс, шакшука" autocomplete="off" value="${escapeText(query)}">
      <div id="store-treat-options"></div>
      <div id="favorite-options">${favoriteResults(options)}</div></section>`;
  }

  function treatDays() {
    const days = state.treatDaysPerWeek || 0;
    let options = '<option value="0"' + (days === 0 ? ' selected' : '') + '>Без читмила</option>';
    for (let count = 1; count <= 7; count++) {
      const suffix = count === 1 ? 'день' : count <= 4 ? 'дня' : 'дней';
      options += `<option value="${count}" ${days === count ? 'selected' : ''}>${count} ${suffix} в неделю</option>`;
    }
    return `<label class="field-label" for="treat-days">Дни с читмилом</label><select class="text-field" id="treat-days">${options}</select>`;
  }

  function treatLimit() {
    if (!state.hasLimit || !state.treatDaysPerWeek) return '';
    const amounts = [0, 100, 200].map(value =>
      `<option value="${value}" ${(state.treatExtraKcal || 0) === value ? 'selected' : ''}>${value ? '+' + value + ' ккал' : 'Обычный лимит'}</option>`);
    return `<label class="field-label" for="treat-extra">Калории в дни с читмилом</label><select id="treat-extra" class="text-field">${amounts.join('')}</select>`;
  }

  function snackSection(allowed) {
    const kinds = state.snackKinds || [];
    const buttons = Object.entries(snackLabels).map(([id, label]) => {
      const selected = kinds.includes(id);
      const compatible = allowed.includes(id);
      const note = compatible ? '' : ' · не подходит';
      return `<button type="button" class="snack-kind" data-snack-kind="${id}" aria-pressed="${selected}" ${!selected && !compatible ? 'disabled' : ''}>${label}${note}</button>`;
    }).join('');
    return `<section class="panel indulgence-panel">
      <label class="toggle-line"><strong>Добавлять вкусняшку на перекус</strong><input type="checkbox" class="switch" id="include-snacks" ${state.includeSnacks ? 'checked' : ''}></label>
      <p class="fine">Один перекус в день войдёт в общий бюджет, калории и БЖУ.</p>
      ${state.includeSnacks ? '<p class="fine">Можно выбрать категории или оставить любые подходящие перекусы.</p><div class="snack-kinds" role="group" aria-label="Виды перекусов">' + buttons + '</div>' : ''}</section>`;
  }

  window.validIndulgences = function validIndulgences() {
    return !validation(state.treatDaysPerWeek ? favoriteOptions() : [], state.includeSnacks ? MenuPlanner.eligibleSnackKinds(state) : []);
  };

  window.indulgencesView = function indulgencesView() {
    if (state.treatDaysPerWeek) queueMicrotask(loadStore);
    const options = state.treatDaysPerWeek ? favoriteOptions() : [];
    const allowed = state.includeSnacks ? MenuPlanner.eligibleSnackKinds(state) : [];
    const problem = validation(options, allowed);
    nextButton('Подобрать рацион', !problem);
    return heading('Любимые блюда и перекусы') + `<section class="panel indulgence-panel" id="treat-settings">
      <h2>Читмил</h2><p class="fine">Любимые блюда чередуются в выбранные дни. Готовое блюдо займёт один приём пищи, а батончик или конфета добавится как десерт.</p>
      ${treatDays()}${treatLimit()}</section>` +
      snackSection(allowed) + `<p class="error" id="indulgence-message" role="status">${escapeText(problem)}</p>` +
      (state.treatDaysPerWeek ? favoritePicker(options) : '');
  };

  function updateFavorites(focus) {
    const options = favoriteOptions();
    document.getElementById('favorite-picked').innerHTML = chosenFavorites(options);
    document.getElementById('favorite-options').innerHTML = favoriteResults(options);
    drawStore();
    const problem = validation(options, state.includeSnacks ? MenuPlanner.eligibleSnackKinds(state) : []);
    document.getElementById('indulgence-message').textContent = problem;
    nextButton('Подобрать рацион', !problem);
    if (focus) screen.querySelector(focus)?.focus({ preventScroll: true });
  }

  screen.addEventListener('change', event => {
    const control = event.target;
    if (control.id === 'treat-days') {
      state.treatDaysPerWeek = Number(control.value);
      rerender('#treat-days');
    } else if (control.id === 'treat-extra') {
      state.treatExtraKcal = Number(control.value);
      rerender('#treat-extra');
    } else if (control.id === 'include-snacks') {
      state.includeSnacks = control.checked;
      rerender('#include-snacks');
    } else if (control.id === 'treat-reviewed' || control.id === 'treat-unavailable') {
      updateEditor();
    }
  });

  screen.addEventListener('input', event => {
    if (event.target.id === 'treat-portion') { updateEditor(); return; }
    if (event.target.id !== 'favorite-query') return;
    query = event.target.value;
    visible = pageSize;
    expandedSku = ''; storeLimit = 5;
    updateFavorites();
  });

  screen.addEventListener('click', event => {
    const control = event.target.closest('button');
    if (!control) return;
    const data = control.dataset;
    if (data.storeTreat || data.editStoreTreat) {
      const id = data.storeTreat || data.editStoreTreat;
      if (data.editStoreTreat) {
        const item = findProduct(id);
        query = item?.name || ''; document.getElementById('favorite-query').value = query;
        expandedSku = id;
        updateFavorites();
        document.getElementById('treat-portion')?.focus();
      } else {
        expandedSku = expandedSku === id ? '' : id;
        drawStore();
        (document.getElementById('treat-portion') || screen.querySelector('[data-store-treat="' + CSS.escape(id) + '"]'))?.focus({preventScroll:true});
      }
    } else if (data.removeStoreTreat) {
      StoreTreats.saveRows(state,storeRows().filter(r => r.product.id !== data.removeStoreTreat));
      expandedSku = ''; save(); updateFavorites('#favorite-query');
    } else if (control.id === 'save-store-treat') {
      const record = readEditor();
      if (!record || StoreTreats.assess(record.product,state,record.grams,record.reviewed,record.allowUnavailable).problem) return;
      const records = storeRows().slice(), index = records.findIndex(r => r.product.id === (data.replaceFavorite || record.product.id));
      if (data.replaceFavorite && (index<0 || records.some(r=>r.product.id===record.product.id))) return;
      if (index < 0) records.push(record); else records[index] = record;
      if (!StoreTreats.saveRows(state,records)) { updateEditor(); return; }
      save(); expandedSku = '';
      updateFavorites('[data-edit-store-treat="' + CSS.escape(record.product.id) + '"]');
    } else if ('editTreatPantry' in data) {
      window.PantryView.edit(control,state);
    } else if ('moreTreats' in data) {
      const first = screen.querySelectorAll('[data-store-treat]').length;
      storeLimit += 5; drawStore(); screen.querySelectorAll('[data-store-treat]')[first]?.focus();
    } else if ('treatReload' in data) {
      loadStore(true);
    } else if (data.snackKind) {
      state.snackKinds = toggle(state.snackKinds || [], data.snackKind);
      rerender('[data-snack-kind="' + CSS.escape(data.snackKind) + '"]:not(:disabled)');
    } else if (data.favoriteOption || data.removeFavorite) {
      const id = data.favoriteOption || data.removeFavorite;
      state.favoriteMealIds = toggle(state.favoriteMealIds || [], id);
      save();
      const option = '[data-favorite-option="' + CSS.escape(id) + '"]';
      updateFavorites(data.removeFavorite ? '#favorite-query' : option);
    } else if ('moreFavorites' in data) {
      const firstNew = screen.querySelectorAll('[data-favorite-option]').length;
      visible += pageSize;
      updateFavorites();
      screen.querySelectorAll('[data-favorite-option]')[firstNew]?.focus();
    }
  });
  window.addEventListener('retail-store-change',() => {
    storeData = null; loading = null; expandedSku = ''; storeScope = '';
    if (document.getElementById('store-treat-options')) loadStore();
  });
  window.addEventListener('pantry-change',() => {
    if (document.getElementById('store-treat-options')) updateFavorites();
  });
  window.addEventListener('published-catalog-checked',event => {
    if (storeScope !== event.detail.store + '/' + event.detail.branch || sameCatalog(storeData,event.detail)) return;
    storeData = event.detail;
    if (document.getElementById('store-treat-options')) updateFavorites();
  });
}());
