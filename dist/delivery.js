(function () {
  'use strict';

  const services = {
    vkusvill: { name: 'ВкусВилл', url: 'https://vkusvill.ru/' },
    lavka: {
      name: 'Яндекс Лавка через Алису',
      url: 'https://alice.yandex.ru/?alice_apps=70f345ca-f81d-4aeb-8cb2-1c68693c5dc7',
    },
    eda: { name: 'Яндекс Еда', url: 'https://eda.yandex.ru/krasnodar' },
    pyaterochka: { name: 'Пятёрочка', url: 'https://5ka.ru/' },
    magnit: { name: 'Магнит', url: 'https://magnit.ru/' },
  };
  const selectedServices = new WeakMap();
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const nutritionNumber = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:6});
  const magnitInEda = 'https://eda.yandex.ru/retail/magnit_celevaya';
  const aliceTasks = 'https://alice.yandex.ru/?space=agentic&suggest_set=delegate';
  const promoStorage = 'kuban-yandex-promo-code';
  let preferredPromo = 'MGH200';

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function shoppingText(shopping) {
    return shopping.map(row => row.name + ' — ' + formatter.format(row.grams) + ' г').join('\n');
  }
  function openLink(url, label) {
    const link = node('a', 'delivery-open secondary', label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  function copyLink(url, label, openLabel, text, group) {
    const link = openLink(url, label);
    const field = node('textarea', 'delivery-text');
    field.readOnly = true;
    field.rows = 4;
    field.setAttribute('aria-label', 'Список для доставки');
    field.value = text;
    field.hidden = true;
    const status = node('p', 'delivery-status fine');
    status.setAttribute('role', 'status');
    status.hidden = true;
    group.append(link, status, field);
    link.addEventListener('click', async event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const next = openLink(url, openLabel);
      link.replaceWith(next);
      status.hidden = false;
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Список скопирован.';
        next.focus({ preventScroll: true });
        next.click();
      } catch {
        status.textContent = 'Скопируй выделенный список и открой сервис.';
        field.hidden = false;
        field.focus({ preventScroll: true });
        field.select();
      }
    });
  }
  function magnitSearch(basket) {
    const details = node('details', 'delivery-order');
    details.append(node('summary', '', 'Найти товары в Яндекс Еде'),
      node('p', 'fine', 'Выбери товар, чтобы проверить цену и наличие по адресу доставки. Здесь указаны цены выбранного «Магнита».'));
    const items = node('ul', 'delivery-products');
    function add(name, quantity) {
      const url = new URL(magnitInEda);
      url.searchParams.set('query', name);
      const link = openLink(url.href, name);
      link.className = 'retail-link';
      const row = node('li');
      row.append(link, node('span', 'fine', quantity));
      items.append(row);
    }
    for (const line of basket.lines) {
      const total = (line.sumKop / 100).toLocaleString('ru-RU', {style:'currency',currency:'RUB'});
      add(line.product.name, window.RetailBasket.units(line) + ' = ' + total);
    }
    for (const row of basket.missing.filter(row => !row.unavailable)) {
      add(row.name, [row.grams ? formatter.format(row.grams) + ' г' : '', 'Цена требует проверки'].filter(Boolean).join(' · '));
    }
    details.append(items);
    return details;
  }
  function catalogOrder(basket) {
    return [...basket.lines.map(line => line.product.name + ' — ' + window.RetailBasket.units(line)),
      ...basket.missing.map(row => row.name + ' — ' + (row.grams ? formatter.format(row.grams) + ' г' : row.extra + ' ед.') +
        (row.unavailable ? ' (подбери замену)' : ''))].join('\n');
  }

  function yandexHandoff(panel, state, data, basket, list, key, compact = false) {
    const lavka = key === 'lavka';
    const shop = state.stores?.[0] || '';
    const reference = window.RetailShop?.stores?.[shop];
    const branchName = reference && reference.branch === String(data?.branch) ? reference.label : shop;
    const family = !lavka && branchName === 'Магнит Семейный';
    const branch = state.branchLabel || [branchName,data?.address].filter(Boolean).join(', ');
    const protein = Number(String(state.macroLimits?.protein?.min || '').replace(',', '.'));
    const caps = [state.hasMacros && protein > 0 && 'белок ≥ ' + formatter.format(protein) + ' г',
      state.hasLimit && state.kcalLimit > 0 && (state.dailyCaps ? 'предел ккал по дням 1–7: ' + state.dailyCaps :
        '≤ ' + formatter.format(state.kcalLimit) + ' ккал')].filter(Boolean);
    function requestFor(code) {
      return [
        (lavka ? 'Собери корзину на неделю в Яндекс Лавке.' : 'Собери предварительную корзину на 7 дней через «Магазины в Яндекс Еде».') +
          (branch ? ' Магазин — ' + branch + '.' : '') + ' Адрес — ' + (state.deliveryAddress || 'сохранённый в сервисе') + '.',
        [state.budget > 0 && 'К оплате до ' + formatter.format(state.budget) + ' ₽ со всеми сборами.',
          caps.length && 'На взрослого каждый день ' + caps.join(', ') + '.',
          state.cold && 'Только готовые продукты без готовки и нагрева.'].filter(Boolean).join(' '),
        'Добавь товары через плагин. Для отсутствующих проверь карточки по бренду, синонимам и фасовке. Замена той же категории, съедобная порция ±20%, с близкими калориями и белком. Проверь дневные лимиты и цену целых упаковок.',
        state.recentFoods?.length && 'При подборе замен учти основные продукты прошлой недели — ' + state.recentFoods.join(', ') + '. По возможности выбери другие.',
        family && 'Если неделя здесь не собирается в бюджет, проверь полный заказ в «Пятёрочке».',
        !lavka && (code ? 'Проверь промокод ' + code + (code.toUpperCase() === 'MGH200' ? ' (200 ₽ от 1 300 ₽)' : '') +
          ' и купоны в кассе.' : 'Проверь доступные купоны в кассе.') +
          ' Выбери наименьшую сумму к оплате. Укажи фактическую скидку или причину отказа.',
        'Покажи карточку корзины плагина или выданную сервисом ссылку с товарами. Проверь состав, количество и итог с доставкой. Если передать товары нельзя, скажи об этом. Только черновик, без оплаты.',
        list
      ].filter(Boolean).join('\n');
    }
    const promo = node('input','delivery-select');
    const promoHint = node('p','fine');
    if (!lavka) {
      try { preferredPromo = localStorage.getItem(promoStorage) ?? preferredPromo; } catch { /* Keep this tab's choice. */ }
      promo.type = 'text';
      promo.maxLength = 64;
      promo.autocomplete = 'off';
      promo.value = preferredPromo;
      const label = node('label','delivery-service');
      label.append(node('span','fine','Промокод для проверки'),promo);
      if (compact) {
        const settings=node('details','delivery-order');
        settings.append(node('summary','','Промокод'),label,promoHint);
        panel.append(settings);
      } else panel.append(label,promoHint);
    }
    const request = requestFor(lavka ? '' : promo.value.trim());
    if (basket?.lines.length) {
      const partial = basket.totalKop == null || window.RetailBasket.pendingStock(basket);
      const sum = ((basket.totalKop ?? basket.subtotalKop)/100).toLocaleString('ru-RU',
        {style:'currency',currency:'RUB'});
      panel.append(node('p','delivery-estimate',(shop || 'Магазин') + (partial ? ' · по известным ценам ' : ' · ') + sum));
    }
    const chat = lavka ? services.lavka.url : aliceTasks;
    const direct = new URL(chat);
    if (lavka) direct.searchParams.set('alice_deeplink',JSON.stringify({text:request}));
    const fitsLink = direct.href.length < 32000;
    const note = lavka ? 'Кнопка передаст список агенту Яндекс Лавки. Он подберёт товары по адресу доставки и предложит корзину для проверки.' :
      'Список скопируется. Вставь его в задачу Алисы и отправь. Когда Алиса добавит товары, открой корзину из её ответа.';
    const hint = node('p','note',fitsLink ? note : 'Список слишком длинный для передачи по ссылке. Скопируй его целиком и отправь в чат выбранного сервиса.');
    if (!lavka) {
      hint.classList.add('alice-manual');
      panel.append(node('p','note alice-auto','Алиса получит список и соберёт товары через Яндекс Еду. Открой корзину из её ответа.'));
    }
    panel.append(hint);
    const actions = node('div','delivery-actions');
    const launch = openLink(fitsLink ? direct.href : chat,
      fitsLink ? (lavka ? 'Передать заказ в Лавку' : 'Скопировать и открыть «Действуй!»') : 'Открыть Алису');
    launch.className='delivery-open primary';
    launch.target='_self';
    const details=node('details','delivery-order');
    const field=node('textarea','delivery-text');
    field.readOnly=true; field.rows=7; field.value=request; field.setAttribute('aria-label',lavka ? 'Запрос для Яндекс Лавки' : 'Запрос для Яндекс Еды');
    details.append(node('summary','','Посмотреть задание для Алисы'),field);
    const status=node('p','delivery-status fine'); status.setAttribute('role','status');
    const copy=node('button','secondary','Скопировать заказ');
    copy.type='button';
    async function copyRequest() {
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent='Заказ скопирован.';
        return true;
      } catch {
        details.open=true; field.focus(); field.select();
        status.textContent='Браузер выделил заказ для копирования.';
        return false;
      }
    }
    copy.addEventListener('click',copyRequest);
    if (!lavka) {
      function updatePromo() {
        const code = promo.value.trim();
        field.value = requestFor(code);
        promoHint.textContent = code.toUpperCase() === 'MGH200' ? 'По условиям — 200 ₽ от 1 300 ₽. Фактическую скидку покажет касса.' :
          code ? 'Условия и фактическую скидку покажет касса.' : 'Алиса проверит доступные купоны в кассе.';
      }
      updatePromo();
      promo.addEventListener('input',() => {
        preferredPromo = promo.value.trim();
        try { localStorage.setItem(promoStorage,preferredPromo); } catch { /* Keep this tab's choice. */ }
        updatePromo();
      });
      launch.dataset.aliceTask = '';
      launch.replaceChildren(node('span','alice-manual','Скопировать и открыть «Действуй!»'),
        node('span','alice-auto','Собрать корзину в Алисе'));
      field.dataset.aliceOrder = '';
      const openTask = openLink(aliceTasks,'Открыть «Действуй!» после копирования');
      openTask.target = '_self';
      openTask.hidden = true;
      launch.addEventListener('click',async event => {
        event.preventDefault();
        if (await copyRequest()) window.location.assign(aliceTasks);
        else openTask.hidden = false;
      });
      details.append(openTask);
    }
    if (fitsLink) details.append(copy);
    else {details.open=true; actions.append(copy);}
    actions.append(launch);
    const magnit = !lavka && data?.store === 'magnit';
    panel.append(actions,status,details);
    if (magnit && basket) panel.append(magnitSearch(basket));
    if (compact) panel.prepend(node('h3','',branchName + ' в Яндекс Еде'),actions);
  }
  function handoff(panel, shopping, key, state, data, basket, days) {
    const list = shoppingText(shopping);
    if (key === 'magnit' || key === 'pyaterochka') {
      if (data?.store !== (key === 'magnit' ? 'magnit' : 'five')) {
        state = {...state,stores:[services[key].name]};
        data = basket = null;
      }
      key = 'eda';
    }
    let order = basket ? catalogOrder(basket) : list;
    if (days?.length === 7) {
      const portions = new Map();
      days.forEach((day,index) => {
        for (const meal of day.meals) for (const row of meal.ingredients) {
          if (!portions.has(row.id)) portions.set(row.id,{name:row.name,grams:Array(7).fill(0)});
          portions.get(row.id).grams[index] += row.grams / (meal.servings || 1);
        }
      });
      order += '\nВ меню на взрослого, граммы по дням 1–7 (выше — только к покупке):\n' +
        [...portions.values()].map(row => row.name + ' — ' + row.grams.map(g => formatter.format(g)).join('/')).join('\n');
      if (state.hasLimit && days.some(day => day.kcalLimit && day.kcalLimit !== Number(state.kcalLimit))) {
        state = {...state,dailyCaps:days.map(day => formatter.format(day.kcalLimit || state.kcalLimit)).join('/')};
      }
    }
    yandexHandoff(panel,state,data,basket,order,key);
  }

  function render(container, shopping, state, days) {
    const bought = new Set(state.resultBought || []);
    const inventory = window.PantryLedger ? PantryLedger.amounts(PantryLedger.read(),state) : {};
    const needed = window.PantryLedger ? PantryLedger.net(shopping,inventory) : shopping;
    const remaining = needed.filter(row => !bought.has(row.id));
    const heading = node('h2', 'section-title delivery-heading', 'Заказать продукты');
    container.replaceChildren(heading);
    if (!remaining.length && !Object.keys(window.RetailShop?.extras(state) || {}).length) {
      container.append(node('p', 'note', 'Все продукты уже есть дома или отмечены как купленные.'));
      return;
    }
    const label = node('label', 'delivery-service');
    const select = node('select', 'delivery-select');
    for (const [id, service] of Object.entries(services)) {
      const option = node('option', '', service.name);
      option.value = id;
      select.append(option);
    }
    const preferred = window.RetailShop?.current(state) ? 'eda' : 'vkusvill';
    const previous = selectedServices.get(state);
    select.value = previous?.store === state.stores?.[0] ? previous?.service || preferred : preferred;
    const panel = node('div', 'delivery-panel');
    const active = window.RetailShop?.current(state);
    const catalog = active ? window.RetailShop.catalog(state) : null;
    let revision = 0;
    async function showService() {
      const key = select.value, version = ++revision;
      const yandex = key !== 'vkusvill';
      panel.replaceChildren();
      let data, basket, order = remaining;
      const otherStore = key === 'magnit' && active?.store !== 'magnit' || key === 'pyaterochka' && active?.store !== 'five';
      if (catalog && !otherStore) {
        panel.append(node('p','fine',window.RetailShop.staticCatalog ? 'Загружаем сохранённый каталог…' : 'Проверяем наличие…'));
        data = await catalog;
        if (version !== revision || !panel.isConnected) return;
        panel.replaceChildren();
        basket = window.RetailShop.quote(remaining,data.products,window.RetailShop.extras(state),[],{},window.RetailShop.pricing(state));
        const unavailable = new Set(basket.missing.filter(row => row.unavailable).map(row => row.id));
        order = remaining.filter(row => !unavailable.has(row.id));
        if (!yandex && unavailable.size) panel.append(node('p','note','Для позиций, которых не хватает в филиале, выбери замену в меню. Позиций — ' + unavailable.size + '.'));
        if (!yandex && !order.length && !basket.lines.length && !basket.missing.some(row => !row.unavailable)) return;
      } else if (!yandex) order = remaining.filter(row => !window.RetailShop?.soldOut(row.readyProduct));
      if (key === 'vkusvill' && window.VkusvillCart) {
        if (window.RetailShop?.staticCatalog) {
          const actions = node('div','delivery-actions');
          panel.append(node('p','note','Скопируй список и добавь товары в корзину ВкусВилла по карточкам.'), actions);
          copyLink(services.vkusvill.url, 'Скопировать список и открыть ВкусВилл', 'Открыть ВкусВилл', shoppingText(order), actions);
        }
        window.VkusvillCart.render(panel, order);
      } else {
        handoff(panel,order,key,state,data,basket,days);
      }
    }
    select.addEventListener('change', () => {
      selectedServices.set(state, {store:state.stores?.[0],service:select.value});
      showService();
    });
    label.append(node('span', 'fine', 'Сервис доставки'), select);
    container.append(label, panel);
    showService();
  }

  // An exported week's shopping list stays in the URL fragment and never overwrites the saved quiz.
  const sharedCart = document.getElementById('shared-cart');
  let displayedBasketHash = '';
  const cartStores = ['Магнит','Магнит Семейный','Пятёрочка'];
  function nextWeekFromCart(cart) {
    const section = node('details','delivery-order');
    section.append(node('summary','','Использовать для следующей недели'));
    const label = node('label','rw-field','Дата начала недели этой корзины');
    const date = node('input','delivery-select');
    date.type = 'date';
    date.min = '2000-01-01';
    date.max = '2099-12-24';
    date.required = true;
    date.value = cart.weekStart || new URL(location.href).searchParams.get('week') || '';
    label.append(date);
    const form = node('form');
    const go = node('button','secondary','Открыть следующую неделю');
    go.type = 'submit';
    const note = node('p','fine',cart.dishIds?.length ? 'Для подбора сохранятся блюда этой недели.' :
      'В этой ссылке есть продукты и порции. Их можно учесть при выборе нового меню.');
    form.append(label,note,go);
    form.addEventListener('submit',event => {
      event.preventDefault();
      const previous = {date:date.value,source:'basket',cold:cart.cold === true,
        ids:cart.dishIds || [],products:cart.items.map(row => row[0]),
        grams:cart.portions.map(row => row.slice(2).reduce((sum,amount) => sum + amount,0))};
      if (window.ReceiptWeekCatalog.afterBasket(previous)) sharedCart.close();
      else note.textContent = 'Проверь дату и список продуктов.';
    });
    section.append(form);
    return section;
  }
  function weekPortions(cart) {
    const details = node('details','delivery-order');
    details.append(node('summary','','Порции и питание на 7 дней'));
    for (let day = 0; day < 7; day++) {
      const foods = [];
      let kcal = 0, protein = 0;
      cart.portions.forEach((row,index) => {
        const grams = row[day + 2];
        if (!grams) return;
        foods.push(cart.items[index][0] + ' — ' + nutritionNumber.format(grams) + ' г');
        kcal += grams * row[0] / 100;
        protein += grams * row[1] / 100;
      });
      const section = node('section','delivery-day');
      section.append(node('h3','','День ' + (day + 1) + ' · ' + formatter.format(Math.round(kcal)) + ' ккал · ' +
        formatter.format(Math.round(protein * 10) / 10) + ' г белка'),node('p','fine',foods.join(' · ')));
      details.append(section);
    }
    return details;
  }
  function openSharedCart() {
    if (!location.hash.startsWith('#basket=')) return;
    displayedBasketHash = location.hash;
    const content = document.getElementById('shared-cart-content');
    if (!sharedCart.open) sharedCart.showModal();
    renderCartList(content,location.hash);
  }
  function renderCartList(content,hash,compact = false) {
    content.replaceChildren();
    try {
      if (!hash.startsWith('#basket=') || hash.length > 30000) throw new Error();
      const cart = JSON.parse(decodeURIComponent(hash.slice('#basket='.length)));
      const validNumber = (value, max) => Number.isFinite(value) && value > 0 && value <= max;
      if (cart.v !== 1 || !cartStores.includes(cart.store) ||
          (cart.priceStore !== undefined && !cartStores.includes(cart.priceStore)) ||
          !validNumber(cart.budget, 1000000) || !validNumber(cart.kcal, 20000) || !validNumber(cart.protein, 1000) ||
          !Array.isArray(cart.items) || !cart.items.length || cart.items.length > 100) throw new Error();
      if (cart.packs !== undefined && (!Array.isArray(cart.packs) || cart.packs.length !== cart.items.length)) throw new Error();
      if (cart.branchLabel !== undefined && (typeof cart.branchLabel !== 'string' || cart.branchLabel.length > 2048 ||
        /[\p{C}\p{Zl}\p{Zp}]/u.test(cart.branchLabel))) throw new Error();
      if (cart.replace !== undefined && (!Array.isArray(cart.replace) || cart.replace.some(i =>
        !Number.isInteger(i) || i < 0 || i >= cart.items.length))) throw new Error();
      if (cart.discountKop !== undefined && (!Number.isSafeInteger(cart.discountKop) || cart.discountKop < 0)) throw new Error();
      if (cart.cold !== undefined && typeof cart.cold !== 'boolean') throw new Error();
      if (cart.portions !== undefined && (!Array.isArray(cart.portions) || cart.portions.length !== cart.items.length)) throw new Error();
      if (cart.feesKop !== undefined && (!Number.isSafeInteger(cart.feesKop) || cart.feesKop < 0 || cart.feesKop > 1000000)) throw new Error();
      if (cart.deliveryAddress !== undefined && (typeof cart.deliveryAddress !== 'string' ||
          !/^[\p{L}\p{N}][\p{L}\p{N} .,/–—-]{1,149}$/u.test(cart.deliveryAddress))) throw new Error();
      if (cart.placeSlug !== undefined && (typeof cart.placeSlug !== 'string' ||
          !/^[a-z0-9_]{1,90}$/.test(cart.placeSlug))) throw new Error();
      const lines = [], list = node('ul','delivery-products');
      let total = 0;
      for (const [index, row] of cart.items.entries()) {
        if (!Array.isArray(row) || row.length !== 3) throw new Error();
        const [name, grams, priceKop] = row;
        if (typeof name !== 'string' || !name.trim() || name.length > 2048 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name) ||
            !validNumber(grams, 1000000) || !Number.isSafeInteger(priceKop) || priceKop < 0 || priceKop > 100000000) throw new Error();
        total += priceKop;
        const pack = cart.packs?.[index];
        if (pack != null && (!Array.isArray(pack) || pack.length !== 2 || !Number.isSafeInteger(pack[0]) ||
            !validNumber(pack[0],100000) || !validNumber(pack[1],1000000) || Math.abs(pack[0]*pack[1] - grams) > 0.01)) throw new Error();
        const quantity = pack ? formatter.format(pack[0]) + ' уп. × ' + formatter.format(pack[1]) + ' г' : formatter.format(grams) + ' г';
        const amount = quantity + ' · ' + formatter.format(priceKop / 100) + ' ₽';
        const li = node('li');
        const label = cart.replace?.includes(index) ? name + ' (нет нужного количества, подбери замену)' : name;
        li.append(node('span','',label), node('span','fine',amount));
        list.append(li);
        if (cart.portions) {
          const portions = cart.portions[index];
          if (!Array.isArray(portions) || portions.length !== 9 ||
              !portions.every(n => Number.isFinite(n) && n >= 0) || portions[0] > 1000 || portions[1] > 100) throw new Error();
          const days = portions.slice(2), consumed = days.reduce((sum,n) => sum + n,0);
          if (!consumed || consumed > grams + 0.01) throw new Error();
          lines.push(label + ' — ' + quantity + ' | ' + portions.slice(0,2).map(n => nutritionNumber.format(n)).join('/') +
            ' | ' + days.map(n => nutritionNumber.format(n)).join('/'));
        } else lines.push(label + ' — ' + quantity);
      }
      const panel = node('div','delivery-panel');
      content.append(panel);
      if (!compact) {
        const priceSource = cart.mixedPrices ? 'По меню и данным сверки' :
          cart.priceStore && cart.priceStore !== cart.store ? 'Ориентир · ' + cart.priceStore : cart.store;
        content.append(node('p','delivery-estimate',priceSource + ' · товары на ' + formatter.format(total / 100) + ' ₽'),
          node('p','fine',(cart.estimated === true ? 'В списке есть ориентировочные цены. ' : 'Цены из меню. ') +
            'Лимит с доставкой и сборами — ' + formatter.format(cart.budget) + ' ₽.'));
        if (cart.feesKop !== undefined) content.append(node('p','fine','По расчёту со сборами' +
          (cart.discountKop ? ' и скидкой' : '') + ' — ' + formatter.format((total + cart.feesKop - (cart.discountKop || 0)) / 100) + ' ₽.'));
        if (cart.deliveryAddress) content.append(node('p','fine','Доставка — ' + cart.deliveryAddress));
        if (cart.priceStore && cart.priceStore !== cart.store) content.append(node('p','fine','Сначала ищем в магазине «' + cart.store + '».'));
        const products = node('details','delivery-order');
        products.append(node('summary','','Список покупок · ' + cart.items.length),list);
        content.append(products);
        if (cart.portions) {
          content.append(weekPortions(cart));
          if (cart.kcal === 1500 && cart.protein === 160 && cart.budget === 2800) content.append(nextWeekFromCart(cart));
        }
      }
      const settings = {stores:[cart.store], budget:cart.budget, hasLimit:true, kcalLimit:cart.kcal, cold:cart.cold,
        hasMacros:true, macroLimits:{protein:{min:cart.protein}}, deliveryAddress:cart.deliveryAddress, branchLabel:cart.branchLabel,
        recentFoods:Array.isArray(cart.recentFoods) ? cart.recentFoods.slice(0,3).filter(s =>
          typeof s === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} .,()%+«»/–—-]{0,109}$/u.test(s)) : []};
      const heading = cart.portions ? 'Товар — купить | ккал/белок на 100 г по меню | съедобные граммы по дням 1–7:' :
        'Купить на неделю. Распредели съедобные граммы по 7 дням:';
      yandexHandoff(panel, settings, null, null, heading + '\n' + lines.join('\n'), 'eda',compact);
    } catch {
      content.replaceChildren(node('p','note','Не удалось прочитать список продуктов из ссылки. Открой исходное меню и перейди к корзине ещё раз.'));
    }
  }
  sharedCart.querySelector('button').addEventListener('click', () => sharedCart.close());
  sharedCart.addEventListener('close', () => {
    if (!sharedCart.open && location.hash === displayedBasketHash) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  });
  window.addEventListener('DOMContentLoaded', openSharedCart, {once:true});
  window.addEventListener('hashchange', openSharedCart);
  function replaceInStore(panel, store, order, limits) {
    yandexHandoff(panel, {stores:[store], budget:limits.budget, hasLimit:true, kcalLimit:limits.kcal,
      hasMacros:true, macroLimits:{protein:{min:limits.protein}}, cold:true}, null, null, order, 'eda');
  }
  window.DeliveryHandoff = { render, replaceInStore, renderCartList };
})();
