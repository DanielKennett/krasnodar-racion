(function () {
  'use strict';
  const retail = window.RetailShop;
  const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits:2 });
  const currency = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'});
  const rub = kop => currency.format(kop / 100);
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function link(url, title) {
    try {
      const to = new URL(url);
      if (to.protocol !== 'https:' || !/(^|\.)(magnit\.ru|5ka\.ru|x5\.ru|x5static\.net)$/.test(to.hostname)) return null;
      const a = el('a','retail-link',title);
      a.href = to.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
      return a;
    } catch { return null; }
  }
  function control(title, action) {
    const b = el('button','result-edit-link',title);
    b.type = 'button'; b.addEventListener('click', action);
    return b;
  }
  const date = value => value && Number.isFinite(Date.parse(value)) ?
    new Date(value).toLocaleString('ru-RU', { timeZone:'Europe/Moscow', day:'numeric',month:'short', year:'numeric',hour:'2-digit',minute:'2-digit' }) : '';
  function units(line) {
    const p = line.product;
    const price = line.unitPriceKop ?? p.priceKop;
    return p.unit === 'kg' ? fmt.format(line.quantity / 1000) + ' кг × ' + rub(price) + '/кг' :
      line.quantity + ' уп. × ' + rub(price) + ' (' + fmt.format(p.gramsPerPack) + ' г/уп.)';
  }
  function offerText(line) {
    const offer = line.product.promotion;
    if (!offer) return '';
    const terms = [];
    if (offer.kind.includes('card')) terms.push('по карте');
    if (offer.minPacks) terms.push('от ' + offer.minPacks + ' уп.');
    if (offer.validUntil) terms.push('до ' + new Date(offer.validUntil).toLocaleDateString('ru-RU',{timeZone:'Europe/Moscow'}));
    const label = terms.length ? ' · ' + terms.join(' · ') : '';
    return line.savingsKop > 0 ? 'Без скидки ' + rub(line.regularSumKop) + ' · экономия ' + rub(line.savingsKop) + label :
      'Цена по акции ' + rub(offer.salePriceKop) + label + ' · в расчёте обычная цена';
  }
  function manualForm(row, data, state, offer = null) {
    const manual = retail.manualRows(state);
    const saved = offer ? manual.find(p=>String(p.id) === String(offer.id)) : manual.find(p=>p.ingredientId === row.id);
    const template = offer || (data.productHints || []).find(p => p.ingredientId === row.id);
    const initial = saved || template;
    const details = el('details','retail-manual');
    details.append(el('summary','',saved ? 'Изменить свою цену' : 'Ввести цену магазина'));
    const form = el('form','retail-form');
    function field(title,type,value,step) {
      const label = el('label','',title);
      const input = document.createElement('input');
      input.type = type; input.required = true; input.value = value ?? '';
      if (type === 'number') { input.min = step; input.step = step; }
      else input.maxLength = 160;
      label.append(input); form.append(label);
      return input;
    }
    const name = field('Название с ценника', 'text', initial?.name || row.name);
    const choose = el('label','','Как продаётся');
    const unit = document.createElement('select');
    unit.add(new Option('Упаковка','pack')); unit.add(new Option('На вес','kg')); unit.value = initial?.unit || 'pack';
    choose.append(unit); form.append(choose);
    const grams = field('Вес упаковки, г','number',initial?.gramsPerPack || initial?.stepGrams,1);
    grams.max = '100000';
    const price = field('Цена упаковки, ₽','number',saved ? ((saved.promotion?.regularPriceKop ?? saved.priceKop) / 100).toFixed(2) : '',0.01);
    price.max = '1000000';
    const checkLabel = el('label','retail-card-option');
    const promo = document.createElement('input'); promo.type='checkbox'; promo.checked=!!saved?.promotion;
    checkLabel.append(promo,document.createTextNode('На ценнике есть скидка')); form.append(checkLabel);
    const promoPanel = el('fieldset','offer-fields');
    const kind = el('select','delivery-select');
    for (const [value,title] of [['public','Для всех'],['card','По карте'],['quantity','От нескольких упаковок'],['card-quantity','По карте от нескольких упаковок']])
      kind.add(new Option(title,value));
    const kindLabel = el('label','','Условие скидки');
    kindLabel.append(kind); promoPanel.append(kindLabel); form.append(promoPanel);
    kind.value = saved?.promotion?.kind || 'public';
    const sale = field('Цена со скидкой, ₽','number',saved?.promotion?.salePriceKop / 100 || '',0.01);
    const count = field('Минимум упаковок','number',saved?.promotion?.minPacks || 2,1); count.min='2';
    const expiry = field('Последний день скидки (если указан)','date',saved?.promotion?.validUntil?.slice(0,10));
    expiry.required = false;
    for (const input of [sale,count,expiry]) promoPanel.append(input.parentElement);
    function promotionFields() {
      const weighted = unit.value === 'kg';
      for (const option of kind.options) option.disabled = weighted && option.value.includes('quantity');
      if (weighted && kind.value.includes('quantity')) kind.value = kind.value.startsWith('card') ? 'card' : 'public';
      promoPanel.disabled = !promo.checked; promoPanel.hidden = !promo.checked;
      count.disabled = !kind.value.includes('quantity'); count.parentElement.hidden = count.disabled;
      sale.setCustomValidity('');
    }
    for (const input of [kind,promo,unit]) input.addEventListener('change',promotionFields);
    for (const input of [price,sale]) input.addEventListener('input',()=>sale.setCustomValidity(''));
    promotionFields();
    function labels() {
      grams.parentNode.firstChild.nodeValue = unit.value === 'kg' ? 'Шаг взвешивания, г' : 'Вес упаковки, г';
      price.parentNode.firstChild.nodeValue = unit.value === 'kg' ? 'Цена за килограмм, ₽' : 'Цена упаковки, ₽';
    }
    unit.addEventListener('change', labels); labels();
    const submit = el('button','secondary','Сохранить цену'); submit.type = 'submit'; form.append(submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const exact = template && template.name === name.value.trim() && template.unit === unit.value &&
        (unit.value === 'kg' || template.gramsPerPack === grams.valueAsNumber) ? template : null;
      const regular = Math.round(price.valueAsNumber * 100);
      const discounted = Math.round(sale.valueAsNumber * 100);
      if (promo.checked && discounted >= regular) {
        sale.setCustomValidity('Цена со скидкой должна быть ниже обычной.'); sale.reportValidity(); return;
      }
      const promotion = promo.checked ? {kind:kind.value, salePriceKop:discounted,
        ...(count.disabled ? {} : {minPacks:count.valueAsNumber}), ...(expiry.value ? {validUntil:expiry.value} : {})} : null;
      const storageKey = exact?.id ? 'sku-' + exact.id : row.id;
      retail.setManual(state,row.id,name.value,unit.value,grams.valueAsNumber,regular,exact,promotion,storageKey);
    });
    if (saved) form.append(control('Удалить свою цену',() => retail.removeManual(state,saved.id)));
    if (template?.url) {
      const a = link(template.url,'Карточка товара в сети');
      if (a) details.append(a);
    }
    details.append(form); return details;
  }
  function estimatedTotal(basket) {
    if (!basket.missing.length || !basket.missing.every(r=>!r.unavailable && Number.isSafeInteger(r.estimate?.sumKop))) return null;
    return basket.missing.reduce((sum,r)=>sum+r.estimate.sumKop,basket.subtotalKop);
  }
  function pendingStock(basket) {
    return basket.lines.some(({product}) => product.available !== true && !(product.manual && product.readyConfirmed));
  }
  function budgetText(basket,budget) {
    if (!Number.isFinite(budget) || budget <= 0) return '';
    const total = basket.totalKop ?? estimatedTotal(basket);
    const cap = Math.round(budget * 100);
    if (total == null) return basket.subtotalKop > cap ? 'Уже по известным ценам выше бюджета на ' + rub(basket.subtotalKop-cap) + '.' :
      'Для проверки бюджета нужны цены и наличие по всем позициям.';
    if (basket.totalKop == null || pendingStock(basket)) return 'Предварительно ' + rub(total) +
      (total <= cap ? ' · до лимита ' + rub(cap-total) : ' · выше лимита на ' + rub(total-cap)) + '. Наличие нужно подтвердить.';
    return (total <= cap ? 'В пределах бюджета. Остаётся ' + rub(cap-total) + '.' : 'Выше бюджета на ' + rub(total-cap) + '.');
  }
  function exportText(data, basket) {
    return ['Магазин — ' + data.address,
      data.checkedAt ? 'Проверка каталога — ' + date(data.checkedAt) : '',
      ...(basket.used || []).map(row => 'Уже дома — ' + row.name + ', ' + fmt.format(row.grams) + ' г'),
      ...basket.lines.map(line => line.product.name + ' — ' + units(line) + ' = ' + rub(line.sumKop) +
        (offerText(line) ? ' · ' + offerText(line) : '') + (line.product.manual ? ' · своя цена ' + date(line.product.checkedAt) : '')),
      ...basket.missing.filter(row=>!row.unavailable).map(row => row.name + ' — ' + (row.grams ? fmt.format(row.grams) + ' г' : 'дополнение') + ' · ' +
        (row.reason || 'требуется цена или наличие') + (row.estimate ? ' · по последней цене ' + units(row.estimate) + ' = ' + rub(row.estimate.sumKop) : '')),
      basket.totalKop != null ? (pendingStock(basket) ? 'Предварительная сумма товаров — ' : 'Сумма товаров — ') + rub(basket.totalKop) :
        'Полной суммы пока нет.' + (basket.lines.length ? ' По известным ценам — ' + rub(basket.subtotalKop) : ''),
      basket.missing.some(row=>row.unavailable) ? 'Часть товаров исключена из заказа из-за отсутствия. Для полного меню нужна замена.' : '',
      estimatedTotal(basket) != null ? 'Если все позиции будут в наличии по последней цене — ' + rub(estimatedTotal(basket)) : '',
      basket.savingsKop > 0 ? 'Скидки по рассчитанным позициям — ' + rub(basket.savingsKop) : '',
      'Доставка и сборы считаются при оформлении.'].filter(Boolean).join('\n');
  }
  const drawn = new WeakMap();
  async function render(panel, result, state, actions, refresh = false) {
    if (!retail.current(state)) return;
    const seq = (drawn.get(panel) || 0) + 1;
    drawn.set(panel,seq);
    if (!panel.childElementCount || refresh) panel.replaceChildren(el('p','note','Проверяем цены выбранного магазина…'));
    const data = await retail.catalog(state,refresh);
    if (drawn.get(panel) !== seq || !panel.isConnected) return;
    if (actions.onCatalog?.(data)) return;
    const extras = retail.extras(state);
    const inventory = PantryLedger.amounts(PantryLedger.read(),state);
    const basket = retail.quote(result.shopping,data.products,extras,[],inventory,retail.pricing(state));
    const remaining = retail.quote(result.shopping,data.products,extras,state.resultBought,inventory,retail.pricing(state));
    const open = panel.querySelector('.retail-lines')?.open;
    const title = el('h2','section-title','Покупки на неделю');
    const box = el('div','retail-total');
    box.append(el('span','fine',state.stores[0] + ' · ' + data.address),
      el('strong','',basket.totalKop != null ? (pendingStock(basket) ? '≈ ' : '') + rub(basket.totalKop) : 'Нет полной суммы'));
    if (basket.missing.length) {
      box.append(el('p','note',(basket.lines.length ? 'По известным ценам — ' + rub(basket.subtotalKop) + '. ' : '') +
        'Без подтверждённой цены или наличия: ' + basket.missing.length + '.'));
    }
    if (state.budget > 0) box.append(el('p','note',budgetText(basket,state.budget)));
    if (basket.savingsKop > 0) box.append(el('p','basket-savings','Скидки' +
      (basket.missing.length ? ' по рассчитанным товарам' : '') + ' — ' + rub(basket.savingsKop)));
    const cardLabel = el('label','retail-card-option'), card = el('input','');
    card.dataset.retailCard = ''; card.type = 'checkbox'; card.checked = retail.pricing(state).hasCard;
    cardLabel.append(card,document.createTextNode('У меня есть карта ' + (data.store === 'magnit' ? '«Магнита»' : '«Пятёрочки»')));
    card.addEventListener('change',()=>{
      state.retailCards = {...state.retailCards,[data.store]:card.checked};
      actions.markChanged(); window.dispatchEvent(new Event('retail-shopping-change'));
    });
    box.append(cardLabel);
    if (state.resultBought?.length) box.append(el('p','fine',remaining.totalKop != null ?
      'Осталось купить на ' + (pendingStock(remaining) ? '≈ ' : '') + rub(remaining.totalKop) : 'Для оставшихся покупок известна часть цен.'));
    const source = el('p','retail-source fine');
    if (data.lastRefreshAt) {
      source.append('Сверка витрины — ' + date(data.lastRefreshAt) + ' мск. ');
      if (Number.isInteger(data.verifiedCount) && Number.isInteger(data.trackedCount))
        source.append('Проверено товаров: ' + data.verifiedCount + ' из ' + data.trackedCount + '. ');
      if (Date.now() - Date.parse(data.lastRefreshAt) > 24 * 60 * 60 * 1000)
        source.append('С последней сверки прошло больше суток. Цены и наличие могли измениться. ');
    } else if (data.checkedAt) source.append((data.live ? 'Проверка витрины ' : 'Сохранённые цены от ') + date(data.checkedAt) + ' мск. ');
    else if (data.referenceCheckedAt) source.append('Справочник от ' + new Date(data.referenceCheckedAt).toLocaleDateString('ru-RU', {timeZone:'Europe/Moscow'}) + '. Цены филиала можно внести вручную. ');
    if (data.offline) source.append('Витрина сейчас недоступна. ');
    if (!data.checkedAt && !data.products.some(p=>!p.manual)) source.append('Для этого адреса можно внести цены из приложения или с полки. ');
    if (pendingStock(basket)) source.append('Наличие части товаров нужно проверить в магазине. ');
    source.append('Доставка и сборы — при оформлении.');
    const lines = el('details','retail-lines'); lines.open = !!open;
    lines.append(el('summary','','Товары, фасовка и цены'));
    for (const line of basket.lines) {
      const p = line.product;
      const row = el('div','retail-row');
      row.append(link(p.url,p.name) || el('strong','',p.name), el('b','retail-sum',rub(line.sumKop)),
        el('span','fine',units(line) + (line.grams ? ' · в меню ' + fmt.format(line.grams) + ' г' : '') +
        (line.extra ? ' · добавлено отдельно' : '') + (p.manual ? ' · своя цена от ' + date(p.checkedAt) : '')));
      if (offerText(line)) row.append(el('span','fine basket-offer',offerText(line)));
      if (p.ingredientId) row.append(manualForm({id:p.ingredientId,name:p.name},data,state,p));
      if (p.measureNote) row.append(el('span','fine',p.measureNote));
      if (line.extra) row.append(control('Убрать дополнение',() => retail.setExtra(state,p.id,0)));
      lines.append(row);
    }
    for (const row of basket.missing) {
      const wrap = el('div','retail-row');
      wrap.append(el('strong','',row.name),el('span','fine',row.grams ? fmt.format(row.grams) + ' г · ' + (row.reason || 'требуется цена или наличие') : 'Позиция сейчас недоступна'));
      if (row.estimate) wrap.append(el('span','fine','По последней цене — ' + units(row.estimate) + ' = ' + rub(row.estimate.sumKop) + '. В сумму покупок не включено.'));
      if (row.extra) wrap.append(control('Убрать дополнение',() => retail.setExtra(state,row.id,0)));
      else if (!row.sku) wrap.append(manualForm(row,data,state));
      else {
        const item = data.products.find(p => String(p.id) === String(row.sku)) || row.readyProduct;
        const a = link(item?.url,'Проверить блюдо в магазине');
        if (a) wrap.append(a);
      }
      lines.append(wrap);
    }
    const actionsRow = el('div','retail-controls');
    actionsRow.append(control('Найти готовую еду',e => window.ReadyFood?.open(e.currentTarget)),
      control('Сменить магазин',() => actions.edit(0,true)),
      control(retail.staticCatalog ? 'Перезагрузить справочник' : 'Обновить цены',() => render(panel,result,state,actions,true)),
      control('Подобрать меню под бюджет',actions.recalculate));
    const copy = control('Скопировать покупки',async () => {
      const value = exportText(data,remaining);
      try { await navigator.clipboard.writeText(value); copy.textContent = 'Список скопирован'; }
      catch { const t = el('textarea','delivery-text'); t.readOnly = true; t.value = value; actionsRow.append(t); t.select(); }
    });
    actionsRow.append(copy);
    const external = link(data.catalogUrl || data.cart?.catalogUrl || data.sourceUrl,'Открыть магазин');
    if (external) actionsRow.append(external);
    const previous = panel.querySelector('[data-retail-card]');
    const returnFocus = previous && document.activeElement === previous;
    const announcer = panel.querySelector('.retail-announcer') || el('span','retail-announcer');
    announcer.setAttribute('role','status');
    panel.replaceChildren(title,box,source,lines,actionsRow,PantryView.controls(state,result,basket),announcer);
    if (returnFocus) {
      card.focus({preventScroll:true});
      announcer.textContent = basket.totalKop == null ? 'По известным ценам ' + rub(basket.subtotalKop) : (pendingStock(basket) ? 'Предварительная сумма ' : 'Корзина на неделю ') + rub(basket.totalKop);
    }
    actions.onQuote?.(basket);
  }
  window.RetailBasket = {render,exportText,units,estimatedTotal,budgetText,pendingStock};
})();
