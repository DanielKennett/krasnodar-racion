(function () {
  'use strict';

  const dialog = document.getElementById('ready-food');
  const branchLabel = document.getElementById('ready-branch');
  const query = document.getElementById('ready-query');
  const onlyFavorites = document.getElementById('ready-favorites');
  const tools = document.getElementById('ready-tools');
  const origin = document.getElementById('ready-origin');
  const status = document.getElementById('ready-status');
  const list = document.getElementById('ready-list');
  const links = document.getElementById('ready-links');
  const stores = {
    magnit: { name: 'Магнит', home: 'https://magnit.ru/catalog/111566-pechyem_sami_copy' },
    five: { name: 'Пятёрочка', home: 'https://5ka.ru/catalog/' }
  };
  const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
  const num = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const displayDate = new Intl.DateTimeFormat('ru-RU', { day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Moscow' });
  const memory = new Map();
  let caller;
  let swapTarget;
  let sequence = 0;
  let data;
  let scope;
  let favoriteKey;
  let favorites = new Map();
  let shown = 20;

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function button(label, cls, action) {
    const el = node('button', cls, label);
    el.type = 'button';
    el.dataset.readyAction = action;
    return el;
  }

  function urlForStore(raw, store) {
    try {
      const url = new URL(raw);
      const hosts = store === 'magnit' ? ['magnit.ru', 'magnitmarket.ru'] : ['5ka.ru', 'x5.ru'];
      const official = hosts.some(h => url.hostname === h || url.hostname.endsWith('.' + h));
      return official && url.protocol === 'https:' ? url.href : null;
    } catch { return null; }
  }

  function link(label, href) {
    const anchor = node('a', '', label);
    anchor.href = href;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }

  function dateText(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? displayDate.format(date).replace(/\s*г\.$/u, '') : '';
  }

  function words(value) {
    const normalized = String(value).toLocaleLowerCase('ru').replaceAll('ё', 'е');
    const stop = new Set(['с', 'со', 'и', 'в', 'на', 'из']);
    return (normalized.match(/[а-яa-z0-9]+/gu) || []).filter(word => !stop.has(word)).map(word => {
      if (/^краб|^crab|^krab/.test(word)) return 'краб';
      if (/^огур|^cucumber|^ogur/.test(word)) return 'огур';
      if (/^салат|^salad|^salat/.test(word)) return 'салат';
      return word;
    });
  }

  function readFavorites() {
    favoriteKey = 'kuban-ready-favorites-v1:' + scope.store + ':' + scope.branch;
    let records = memory.get(favoriteKey) || [];
    try {
      const saved = localStorage.getItem(favoriteKey);
      if (saved) records = JSON.parse(saved);
    } catch { /* Storage may be unavailable on a local file. */ }
    favorites = new Map((Array.isArray(records) ? records : [])
      .filter(p => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map(p => [p.id, p]));
  }

  function toggleFavorite(product) {
    const id = String(product.id);
    if (favorites.has(id)) favorites.delete(id);
    else favorites.set(id, window.MealSwap?.snapshot(product,data) ||
      { id, name: product.name, url: urlForStore(product.url, scope.store) });
    saveFavorites();
  }

  function saveFavorites() {
    const records = [...favorites.values()];
    memory.set(favoriteKey, records);
    try { localStorage.setItem(favoriteKey, JSON.stringify(records)); } catch { /* Retain in memory during this visit. */ }
  }

  function nutrition(product) {
    const values = [];
    if (Number.isFinite(product.kcal)) values.push(num.format(product.kcal) + ' ккал');
    for (const [key, label] of [['protein','Б'], ['fat','Ж'], ['carbs','У']]) {
      if (Number.isFinite(product.macros?.[key])) values.push(label + ' ' + num.format(product.macros[key]) + ' г');
    }
    return values.length ? 'На 100 г — ' + values.join(' · ') : '';
  }

  function quantityText(product, quantity) {
    return num.format(quantity) + (product.unit === 'kg' ? ' г' : ' уп.');
  }

  function manualEditor(product) {
    const kg = product.unit === 'kg';
    const details = node('details', 'ready-manual');
    details.append(node('summary', '', product.manual ? 'Изменить введённую цену' : 'Ввести цену из этого магазина'));
    const form = node('form', 'ready-manual-form');
    const label = node('label', '', kg ? 'Обычная цена за 1 кг, ₽' : 'Обычная цена за упаковку, ₽');
    const price = node('input');
    price.name = 'price'; price.type = 'text'; price.inputMode = 'decimal'; price.required = true;
    price.placeholder = '0,00';
    const regular = product.promotion?.regularPriceKop ?? product.priceKop;
    if (regular > 0) price.value = (regular / 100).toFixed(2).replace('.', ',');
    label.append(price); form.append(label);
    if (kg && !(product.stepGrams > 0)) {
      const weight = node('label', '', 'Минимальный шаг веса по ценнику, г');
      const step = node('input');
      step.name = 'step'; step.type = 'number'; step.min = 1; step.max = 100000; step.step = 1; step.required = true;
      weight.append(step); form.append(weight);
    }
    const toggleLabel = node('label','ready-confirm'), toggle = node('input');
    toggle.type = 'checkbox'; toggle.name = 'promo'; toggle.checked = Boolean(product.promotion);
    toggleLabel.append(toggle,'На ценнике есть скидка'); form.append(toggleLabel);
    const fields = node('fieldset','offer-fields');
    const selectLabel = node('label','','Условие скидки'), kind = node('select','delivery-select');
    kind.name = 'kind';
    for (const [value,text] of [['public','Для всех'],['card','По карте'],
      ['quantity','От нескольких упаковок'],['card-quantity','По карте от нескольких упаковок']]) {
      if (!kg || !value.includes('quantity')) kind.add(new Option(text,value));
    }
    kind.value = product.promotion?.kind || 'public';
    selectLabel.append(kind); fields.append(selectLabel);
    function field(title,name,type) {
      const label = node('label','',title), input = node('input');
      input.name = name; input.type = type;
      label.append(input); fields.append(label);
      return input;
    }
    const sale = field(kg ? 'Цена со скидкой за 1 кг, ₽' : 'Цена со скидкой за упаковку, ₽','sale','text');
    sale.inputMode = 'decimal'; sale.required = true; sale.placeholder = '0,00';
    if (product.promotion) sale.value = (product.promotion.salePriceKop / 100).toFixed(2).replace('.',',');
    const count = field('Минимум упаковок','minPacks','number');
    count.min = 2; count.max = 1000000; count.step = 1; count.required = true; count.value = product.promotion?.minPacks || 2;
    const expiry = field('Последний день скидки, если указан','validUntil','date');
    expiry.value = product.promotion?.validUntil?.slice(0,10) || '';
    function updateFields() {
      fields.hidden = fields.disabled = !toggle.checked;
      count.parentElement.hidden = count.disabled = !kind.value.includes('quantity');
      sale.setCustomValidity('');
    }
    form.append(fields);
    toggle.addEventListener('change',updateFields); kind.addEventListener('change',updateFields); updateFields();
    const confirm = node('label', 'ready-confirm');
    const check = node('input');
    check.type = 'checkbox'; check.required = true;
    confirm.append(check, 'Я вижу этот товар и эту цену в выбранном филиале.');
    const savePrice = node('button', 'secondary', 'Сохранить цену');
    savePrice.type = 'submit';
    form.append(confirm, savePrice); details.append(form);
    if (product.manual) {
      const remove = button('Удалить свою цену','ready-remove','remove-manual');
      details.append(remove);
    }
    return details;
  }

  function card(product, quantity, inventory) {
    const id = String(product.id);
    const el = node('article', 'ready-card');
    el.dataset.sku = id;
    const head = node('div', 'ready-card-head');
    const favorite = favorites.has(id);
    const star = button(favorite ? '★' : '☆', 'ready-fav', 'favorite');
    star.setAttribute('aria-pressed', String(favorite));
    star.setAttribute('aria-label', (favorite ? 'Убрать из избранного — ' : 'В избранное — ') + product.name);
    head.append(node('h3', '', product.name), star);
    el.append(head);
    const source = urlForStore(product.url, scope.store);
    const soldOut = window.RetailShop.soldOut(product);
    const kg = product.unit === 'kg';
    const grams = product.gramsPerPack;
    const perUnit = kg ? 'за кг' : 'за упаковку';
    const hasPrice = Number.isSafeInteger(product.priceKop) && product.priceKop > 0;
    let weight = kg ? 'Весовой товар' : 'Фасованный товар';
    if (!kg && Number.isFinite(grams) && grams > 0) weight = num.format(grams) + ' г в упаковке';
    if (kg && product.stepGrams > 1) weight += ' · шаг ' + num.format(product.stepGrams) + ' г';
    const price = node('p','ready-price','Цена не указана'), measure = node('p','fine',weight), offer = node('p','fine');
    el.append(price,measure);
    if (product.promotion) el.append(offer);
    function updatePrice(value) {
      const line = window.RetailShop.purchase(product,0,value,window.RetailShop.pricing(state));
      const unit = currency.format(line.unitPriceKop / 100) + ' ' + perUnit;
      if (kg && product.stepGrams > 1) {
        const perStep = Math.round(line.unitPriceKop * product.stepGrams / 1000);
        price.textContent = currency.format(perStep / 100) + ' за ' + num.format(product.stepGrams) + ' г';
        measure.textContent = unit + ' · ' + weight;
      } else price.textContent = unit;
      const promo = product.promotion;
      if (promo) {
        const labels = ['Обычная цена ' + currency.format(promo.regularPriceKop/100) + ' ' + perUnit];
        if (!line.appliedPromotion) labels.push('акционная ' + currency.format(promo.salePriceKop/100) + ' ' + perUnit);
        if (promo.kind.includes('card')) labels.push('по карте');
        if (promo.minPacks) labels.push('от ' + num.format(promo.minPacks) + ' уп.');
        if (promo.validUntil) labels.push('до ' + dateText(promo.validUntil));
        if (!line.appliedPromotion) labels.push('в расчёте обычная цена');
        offer.textContent = labels.join(' · ');
      }
      return line;
    }
    if (hasPrice) updatePrice(quantity || (kg ? product.stepGrams || 1 : 1));
    const rowDate = dateText(product.checkedAt);
    if (product.manual) el.append(node('p','fine','Цена введена вручную для этого филиала' + (rowDate ? ' · ' + rowDate : '') + '.'));
    else if (rowDate && rowDate !== dateText(data.checkedAt)) el.append(node('p', 'fine', 'Данные о товаре за ' + rowDate));
    const facts = nutrition(product);
    if (facts) el.append(node('p','fine',facts));
    const available = soldOut ? 'Только из домашних запасов · дома ' + num.format(inventory['ready:' + id]) + ' г' :
      product.manual && product.readyConfirmed ? 'Наличие отмечено тобой' + (rowDate ? ' · ' + rowDate : '') :
      product.chainOnly ? 'Карточка сети. Наличие и цена в этом филиале не подтверждены.' :
      product.available === true ? (data.live ? 'В наличии по данным магазина' : 'В наличии на момент проверки') : 'Наличие требует проверки';
    el.append(node('p','fine',available));
    if (source) el.append(link('Карточка магазина', source));
    if (quantity > 0) el.append(node('p','fine','В покупках — ' + quantityText(product, quantity)));
    const controls = node('form','ready-controls');
    const step = kg && Number.isSafeInteger(product.stepGrams) && product.stepGrams > 0 ? product.stepGrams : 1;
    const label = node('label','','Количество, ' + (kg ? 'г' : 'уп.'));
    const input = node('input');
    input.type = 'number'; input.required = true; input.min = step;
    input.max = !kg && Number.isSafeInteger(product.stockPacks) ? product.stockPacks : 1000000;
    input.step = step; input.inputMode = 'numeric';
    const portion = kg && Number.isSafeInteger(grams) && grams >= step && grams % step === 0 ? grams : step;
    input.value = quantity > 0 ? quantity : portion;
    input.setAttribute('aria-label', 'Количество ' + (kg ? 'в граммах' : 'упаковок') + ' — ' + product.name);
    label.append(input);
    const apply = button(quantity ? 'Сохранить' : 'В покупки', 'ready-add', 'add');
    apply.type = 'submit';
    if (!product.chainOnly && !soldOut) {
      controls.append(label, apply);
      if (hasPrice) {
        const total = node('span', 'fine ready-total');
        function updateTotal() {
          const value = input.valueAsNumber;
          if (!input.validity.valid) { total.textContent = ''; updatePrice(portion); return; }
          const line = updatePrice(value);
          total.textContent = 'За ' + quantityText(product, value) + ' — ' + currency.format(line.sumKop / 100) +
            (line.savingsKop ? ' · экономия ' + currency.format(line.savingsKop / 100) : '');
        }
        input.addEventListener('input', updateTotal);
        updateTotal();
        controls.append(total);
      }
    }
    if (quantity > 0) controls.append(button('Убрать', 'ready-remove', 'remove'));
    if (controls.childElementCount) el.append(controls);
    if (!soldOut && scope.store === 'five' && (kg || grams > 0)) el.append(manualEditor(product));
    if (window.MealSwap?.fullNutrition(product)) {
      el.append(button(swapTarget ? 'Выбрать для замены' : 'Заменить приём пищи', 'secondary ready-swap', 'swap'));
    }
    if (window.StockWatch?.control) el.append(window.StockWatch.control(product,data));
    return el;
  }

  function currentScope() {
    return window.RetailShop?.current(state) || null;
  }

  function readyProducts() {
    const isReady = p => ['ready', 'Готовая еда', 'Готовые блюда'].includes(p.category);
    const hints = (data.productHints || []).filter(isReady);
    const hintById = new Map(hints.map(p => [String(p.id), p]));
    const rows = new Map(data.products
      .filter(p => isReady(p) || hintById.has(String(p.id))).map(p => [String(p.id), p]));
    return [
      ...[...rows.values()].map(p => ({ ...hintById.get(String(p.id)), ...p, chainOnly:false })),
      ...hints.filter(p => !rows.has(String(p.id))).map(p => ({ ...p, chainOnly:true, priceKop:null,
        available:window.RetailShop.soldOut(favorites.get(String(p.id))) ? false : null }))
    ];
  }

  function inventory() {
    return window.PantryLedger ? PantryLedger.amounts(PantryLedger.read(),state) : {};
  }

  function sameBranch(a, b) {
    return Boolean(a && b && a.store === b.store && String(a.branch) === String(b.branch));
  }

  function footerLinks() {
    links.replaceChildren();
    if (!scope) {
      links.append(button('Выбрать магазин и филиал', 'secondary', 'choose'));
      const chosen = state.stores?.[0];
      for (const store of Object.values(stores)) {
        if (!chosen || chosen === store.name) links.append(link('Каталог «' + store.name + '»', store.home));
      }
      return;
    }
    const official = urlForStore(data?.branchSourceUrl || data?.catalogUrl || data?.sourceUrl, scope.store);
    const catalogUrl = new URL(stores[scope.store].home);
    if (scope.store === 'magnit') {
      catalogUrl.searchParams.set('shopCode', scope.branch);
      catalogUrl.searchParams.set('shopType', '2');
        if (query.value.trim()) {
          const search = new URL('https://magnit.ru/search');
          search.searchParams.set('term',query.value.trim());
          search.searchParams.set('shopCode',scope.branch);
          search.searchParams.set('shopType','2');
          links.append(link('Искать во всём каталоге «Магнита»',search.href));
        }
    }
    const readiness = urlForStore(data?.readyUrl || data?.catalogUrl, scope.store) || catalogUrl.href;
    links.append(link('Открыть каталог магазина', readiness));
    if (official && official !== readiness) links.append(link('Источник данных филиала', official));
    if (!data || data.offline) links.append(button('Повторить загрузку', 'secondary', 'reload'));
  }

  function drawProducts() {
    if (!dialog.open || !data) return;
    const focused = document.activeElement;
    const focusedSku = focused?.closest('[data-sku]')?.dataset.sku;
    const focusedAction = focused?.dataset.readyAction;
    const products = readyProducts();
    const home = inventory();
    let removed = false;
    for (const p of products) {
      if (!SaladReplacement.salad(p) && !p.chainOnly && RetailShop.soldOut(p) &&
          RetailShop.stockIssue(p,0.1,home) && favorites.delete(String(p.id))) removed=true;
    }
    if (removed) saveFavorites();
    const blockedSalads = [...products,...(onlyFavorites.checked ? favorites.values() : [])].filter(p =>
      SaladReplacement.salad(p) && (RetailShop.stockIssue(p,0.1,home) ||
        (!products.some(row=>String(row.id)===String(p.id)) && !(home['ready:'+p.id]>0))));
    const selectable = products.filter(p => !window.RetailShop.stockIssue(p,0.1,home) && (!swapTarget || window.MealSwap?.fullNutrition(p)));
    const wordsToFind = words(query.value);
    const matches = p => {
      if (onlyFavorites.checked && !favorites.has(String(p.id))) return false;
      const names = [p.name, ...(Array.isArray(p.aliases) ? p.aliases : [])];
      const text = words(names.join(' ')).join(' ');
      return wordsToFind.every(w => text.includes(w));
    };
    const filtered = selectable.filter(matches);
    const missingSalad = (query.value.trim() || onlyFavorites.checked) && blockedSalads.find(matches);
    const options = missingSalad ? SaladReplacement.offers(state,data,missingSalad,200) : [];
    const alternatives = missingSalad ? options.map(o=>o.product) : !filtered.length && (query.value.trim() || onlyFavorites.checked) ? selectable.filter(p =>
      (p.available === true || p.readyConfirmed) && window.MealSwap?.fullNutrition(p) &&
      !window.MealSwap.restrictions(p,state).conflicts.length).slice(0,3) : [];
    status.textContent = filtered.length ? 'Найдено позиций — ' + filtered.length :
      onlyFavorites.checked ? 'Подходящих избранных блюд в этом филиале пока нет.' :
      query.value.trim() ? 'В полученных данных для этого филиала совпадений нет. Можно проверить каталог магазина.' :
      'Для этого филиала пока нет данных о готовых блюдах. Можно проверить каталог магазина.';
    const extras = window.RetailShop.extras(state) || {};
    if (missingSalad) status.textContent = '«'+missingSalad.name+'» — нет подтверждённой порции в филиале. '+
      (options.length ? 'Похожие готовые салаты по данным этого филиала.' : 'Подходящих салатов с проверенными ценой и КБЖУ пока нет.');
    else if (alternatives.length) status.textContent += ' Можно выбрать другое блюдо в наличии.';
    const visible = missingSalad ? [...alternatives,...filtered.filter(p=>!alternatives.some(a=>a.id===p.id)).slice(0,shown)] :
      filtered.length ? filtered.slice(0,shown) : alternatives;
    list.replaceChildren(...visible.map(p => {
      const el=card(p,Number(extras[p.id]) || 0,home);
      const option=options.find(o=>o.product.id===p.id);
      if (option) {
        el.dataset.saladFor=missingSalad.id;
        el.querySelector('h3').closest('.ready-card-head').after(node('p','fine',SaladReplacement.portionText(option)+
          ' К покупке — '+SaladReplacement.packText(option.product,option.purchase)+'.'));
      }
      return el;
    }));
    footerLinks();
    if (missingSalad && favorites.has(String(missingSalad.id))) {
      const remove=button('Убрать «'+missingSalad.name+'» из избранного','secondary','favorite');
      remove.dataset.sku=missingSalad.id; links.append(remove);
    }
    const watches = products.filter(p => window.RetailShop.soldOut(p) && matches(p));
    if (watches.length && scope.store === 'magnit' && window.StockWatch?.control) {
      const section = node('details','ready-watches');
      section.append(node('summary','','Уведомить о поступлении'));
      section.addEventListener('toggle',() => {
        if (section.open && section.childElementCount === 1) {
          for (const p of watches) section.append(node('p','fine',p.name),window.StockWatch.control(p,data));
        }
      });
      links.append(section);
    }
    if (filtered.length > shown) links.prepend(button('Показать ещё ' + Math.min(20, filtered.length - shown), 'secondary', 'more'));
    if (focusedSku && focusedAction) {
      const row = [...list.children].find(el => el.dataset.sku === focusedSku);
      const next = row?.querySelector('[data-ready-action="' + focusedAction + '"]') || row?.querySelector('button');
      (next || query).focus({ preventScroll:true });
    }
  }

  async function load(refresh = false) {
    const request = ++sequence;
    scope = currentScope();
    data = null;
    origin.replaceChildren(); list.replaceChildren(); links.replaceChildren();
    tools.hidden = true;
    shown = 20;
    if (!scope || !stores[scope.store] || !scope.branch) {
      scope = null;
      branchLabel.textContent = state.stores?.[0] || 'Магазин не выбран';
      status.textContent = 'Выбери филиал «Магнита» или «Пятёрочки», чтобы посмотреть готовые блюда и добавить их в покупки.';
      footerLinks();
      return;
    }
    readFavorites();
    const pref = window.RetailShop.stores?.[state.stores?.[0]];
    const branchName = String(pref?.branch) === String(scope.branch) ? pref.label : stores[scope.store].name;
    branchLabel.textContent = branchName + ' · ' + scope.branch;
    status.textContent = 'Загружаем каталог выбранного филиала…';
    const selected = scope;
    try {
      const response = await window.RetailShop.catalog(state, refresh);
      if (request !== sequence || !dialog.open || !sameBranch(selected, currentScope())) return;
      if (!sameBranch(response, selected) || !Array.isArray(response.products)) throw new Error('Catalog branch mismatch');
      data = response;
      branchLabel.textContent = branchName + ' · ' + (data.address || scope.branch);
      const date = dateText(data.checkedAt || data.referenceCheckedAt);
      if (data.products.length || data.productHints?.length) {
        const provenance = data.lastRefreshAt ? 'Данные витрины' : data.live ? 'Данные магазина' : 'Справочные данные';
        origin.append(node('p','fine',provenance + (date ? ' за ' + date : ' · дата не указана') + '.'));
      }
      if (data.lastRefreshAt) origin.append(node('p','fine','Последняя сверка — ' +
        new Date(data.lastRefreshAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}) + ' мск.'));
      if (data.operationNote) origin.append(node('p', 'fine', data.operationNote));
      if (data.partial) origin.append(node('p', 'fine', 'Поиск охватывает часть ассортимента этого филиала.'));
      origin.append(node('p','fine',swapTarget ? 'Выбери готовое блюдо для замены. На следующем экране можно указать вес порции и посмотреть КБЖУ дня.' :
        '«В покупки» добавляет отдельный товар. Чтобы пересчитать КБЖУ дня, выбери «Заменить приём пищи».'));
      tools.hidden = false;
      drawProducts();
    } catch {
      if (request !== sequence || !dialog.open || !sameBranch(selected, currentScope())) return;
      status.textContent = 'Не удалось получить каталог этого филиала. Попробуй ещё раз или проверь блюда на сайте магазина.';
      footerLinks();
    }
  }

  function open(trigger, target) {
    if (dialog.open) return;
    caller = trigger || document.activeElement;
    swapTarget = target || null;
    document.getElementById('ready-title').textContent = swapTarget ? 'Выбери готовое блюдо' : 'Готовая еда';
    dialog.showModal();
    load();
  }

  function changeQuantity(productId, quantity) {
    if (!data || !sameBranch(scope, currentScope())) return;
    window.RetailShop.setExtra(state, productId, quantity);
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open-ready]');
    if (trigger) open(trigger);
  });
  dialog.querySelector('[data-ready-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    sequence++;
    data = null;
    swapTarget = null;
    if (caller?.isConnected) caller.focus({ preventScroll:true });
  });
  dialog.querySelector('.ready-example').addEventListener('click', () => {
    query.value = 'Крабовый с огурцом'; onlyFavorites.checked = false; shown = 20; drawProducts(); query.focus();
  });
  query.addEventListener('input', () => { shown = 20; drawProducts(); });
  onlyFavorites.addEventListener('change', () => { shown = 20; drawProducts(); });
  dialog.addEventListener('click', event => {
    const control = event.target.closest('[data-ready-action]');
    if (!control) return;
    const action = control.dataset.readyAction;
    const id = control.closest('[data-sku]')?.dataset.sku;
    if (action === 'choose') {
      dialog.close();
      const recipes = document.getElementById('recipe-catalog');
      if (recipes?.open) recipes.close();
      go(0);
    } else if (action === 'reload') {
      load(true);
    } else if (action === 'more') {
      const index = shown;
      shown += 20; drawProducts();
      list.children[index]?.querySelector('button')?.focus();
    } else if (action === 'favorite' && sameBranch(scope, currentScope())) {
      const p = data && (readyProducts().find(item => String(item.id) === id) || favorites.get(id));
      if (p && (favorites.has(id) || !window.RetailShop.stockIssue(p,0.1,inventory()))) { toggleFavorite(p); drawProducts(); }
    } else if (action === 'swap' && data && sameBranch(scope, currentScope())) {
      const p = readyProducts().find(item => String(item.id) === id);
      const candidate = p && !window.RetailShop.stockIssue(p,0.1,inventory()) ? window.MealSwap.snapshot(p,data) : null;
      const saladId=control.closest('[data-salad-for]')?.dataset.saladFor;
      const saladFor=saladId && (readyProducts().find(p=>String(p.id)===saladId) || favorites.get(saladId));
      if (candidate) window.MealSwap.openProduct(state,candidate,control,
        swapTarget || saladFor ? {...swapTarget,direct:false,saladFor} : null,data);
    } else if (action === 'remove-manual' && data && scope.store === 'five' && sameBranch(scope,currentScope())) {
      window.RetailShop.removeManual(state,id);
      load();
    } else if (action === 'remove') {
      changeQuantity(id, 0);
    }
  });
  dialog.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.target;
    if (form.matches('.ready-manual-form') && data && sameBranch(scope, currentScope())) {
      if (!form.reportValidity()) return;
      const id = form.closest('[data-sku]').dataset.sku;
      const product = readyProducts().find(p => String(p.id) === id);
      if (!product || window.RetailShop.soldOut(product) || scope.store !== 'five') return;
      const price = form.elements.namedItem('price');
      function kopecksFrom(input) {
        const raw = input.value.trim().replace(',', '.');
        return /^\d+(?:\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : 0;
      }
      const kopecks = kopecksFrom(price);
      if (kopecks < 1 || kopecks > 100000000) {
        price.setCustomValidity('Введи цену в рублях с точностью до копеек.');
        price.reportValidity(); return;
      }
      let promotion = null;
      if (form.elements.promo.checked) {
        const sale = form.elements.namedItem('sale');
        const saleKop = kopecksFrom(sale);
        if (saleKop <= 0 || saleKop >= kopecks) {
          sale.setCustomValidity('Цена со скидкой должна быть больше нуля и ниже обычной.');
          sale.reportValidity(); return;
        }
        const kind = form.elements.kind.value;
        promotion = {kind,salePriceKop:saleKop};
        if (kind.includes('quantity')) promotion.minPacks = form.elements.minPacks.valueAsNumber;
        if (form.elements.validUntil.value) promotion.validUntil = form.elements.validUntil.value;
      }
      const grams = product.unit === 'kg' ? product.stepGrams || form.elements.namedItem('step')?.valueAsNumber : product.gramsPerPack;
      const ok = window.RetailShop.setManual(state,product.ingredientId || 'ready-' + id,product.name,product.unit,grams,kopecks,
        {...product,readyConfirmed:true},promotion,'ready-sku-' + id);
      if (ok) load().then(() => [...list.children].find(row => row.dataset.sku === id)?.querySelector('.ready-add')?.focus({preventScroll:true}));
      return;
    }
    if (!form.matches('.ready-controls') || !form.reportValidity()) return;
    const value = form.querySelector('input').valueAsNumber;
    if (Number.isSafeInteger(value) && value > 0) changeQuantity(form.closest('[data-sku]').dataset.sku, value);
  });
  dialog.addEventListener('input', event => {
    if (event.target.name === 'price' || event.target.name === 'sale') {
      event.target.setCustomValidity('');
      event.target.form.elements.sale?.setCustomValidity('');
    }
  });
  window.addEventListener('retail-shopping-change', drawProducts);
  window.addEventListener('pantry-change', drawProducts);
  window.addEventListener('retail-store-change', () => { if (dialog.open) load(); });
  window.addEventListener('published-catalog-checked',event => {
    if (dialog.open && sameBranch(scope,event.detail) && !sameCatalog(data,event.detail)) load();
  });
  window.addEventListener('storage', event => {
    if (dialog.open && data && (event.key === favoriteKey || event.key === null)) {
      readFavorites(); drawProducts();
    }
  });
  window.ReadyFood = { open };
}());
