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
  const magnitInEda = 'https://eda.yandex.ru/retail/magnit_celevaya';
  const aliceTasks = 'https://alice.yandex.ru/?space=agentic&suggest_set=delegate';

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
  function yandexHandoff(panel, state, data, basket, list, key) {
    const lavka = key === 'lavka';
    const service = lavka ? 'Яндекс Лавке' : 'Яндекс Еде';
    const shop = state.stores?.[0] || '';
    const reference = window.RetailShop?.stores?.[shop];
    const branchName = reference && reference.branch === String(data?.branch) ? reference.label : shop;
    const family = !lavka && branchName === 'Магнит Семейный';
    const address = data?.address || 'Краснодар';
    const lines = basket ? window.RetailBasket.exportText(data,basket) : list;
    const protein = Number(String(state.macroLimits?.protein?.min || '').replace(',', '.'));
    const request = [
      lavka ? 'Собери корзину в Яндекс Лавке в Краснодаре.' : 'Собери предварительную корзину через «Магазины в Яндекс Еде».',
      'Выбранный магазин — ' + [branchName,address].filter(Boolean).join(', ') + '. Используй сохранённый адрес доставки.',
      state.deliveryAddress ? 'Выбери сохранённый адрес доставки, соответствующий этому адресу: ' + state.deliveryAddress + '.' : '',
      state.existingCheckout ? 'Сначала сверь существующую корзину этого магазина: ' + state.existingCheckout + '. Если все позиции совпадают, верни ссылку и итог без изменений.' : '',
      family ? 'Сначала проверь полную неделю в «Магните Семейном», включая выбранный готовый салат. Учитывай, что у обычного «Магнита» отдельная витрина. Если весь список недоступен или превышает бюджет, собери полный вариант в «Пятёрочке».' : '',
      state.budget > 0 ? 'Мой бюджет на продукты на неделю — ' + formatter.format(state.budget) + ' ₽.' : '',
      state.hasLimit && state.kcalLimit > 0 ? 'Лимит на день — ' + formatter.format(state.kcalLimit) + ' ккал.' : '',
      state.hasMacros && protein > 0 ? 'Белок в день — от ' + formatter.format(protein) + ' г.' : '',
      'Проверь по моему адресу наличие и цены в '+service+'. Учти товары, которые уже в корзине. Добавь только недостающее количество. Оставь прочие товары на месте.',
      'Сохрани фасовки и количества. Если потребуется замена, покажи её цену, вес и КБЖУ. Согласуй со мной замены и превышение бюджета.',
      'Проверь фактическое содержимое корзины. Покажи ссылку для оформления, стоимость всех товаров после скидок и итог с доставкой и сборами. Соблюдай бюджет с учётом доставки и сборов. Заказ я оформлю сам.',
      '',lines
    ].join('\n');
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
      'Вставь скопированное задание в «Действуй!» и отправь. Плагин «Магазины» проверит текущую корзину и добавит недостающие товары. Для этого нужен доступ к режиму с «Алисой Плюс».';
    const hint = node('p','note',fitsLink ? note : 'Список слишком длинный для передачи по ссылке. Скопируй его целиком и отправь в чат выбранного сервиса.');
    if (!lavka) {
      hint.classList.add('alice-manual');
      panel.append(node('p','note alice-auto','Алиса сверит корзину и цены по адресу доставки. Ссылку на готовую корзину и запросы разрешений покажет Яндекс.'));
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
    details.append(node('summary','','Товары, упаковки и цены для передачи'),field);
    const status=node('p','delivery-status fine'); status.setAttribute('role','status');
    const copy=node('button','secondary','Скопировать заказ');
    copy.type='button';
    async function copyRequest() {
      try {
        await navigator.clipboard.writeText(request);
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
    if (!lavka) actions.append(magnit ? openLink(magnitInEda,'Открыть Магнит в Яндекс Еде') :
      openLink(services.eda.url,'Открыть каталог Яндекс Еды'));
    panel.append(actions,status,details);
    if (magnit && basket) panel.append(magnitSearch(basket));
  }
  function handoff(panel, shopping, key, state, data, basket) {
    const service = services[key];
    const list = shoppingText(shopping);
    const actions = node('div','delivery-actions');
    if (key === 'magnit' || key === 'pyaterochka') {
      panel.append(node('p','note','Добавь нужное количество по карточкам товаров. Автоматическая передача корзины в приложение этой сети сейчас недоступна.'), actions);
      const active = window.RetailShop?.current(state);
      if (active?.store === (key === 'magnit' ? 'magnit' : 'five')) {
        panel.append(node('p','fine','При переходе проверь выбранный магазин — ' + data.address + '.'));
        copyLink(data.cart?.catalogUrl || data.sourceUrl || service.url,'Скопировать покупки и открыть магазин','Открыть магазин',
          window.RetailBasket.exportText(data,basket),actions);
      } else copyLink(service.url,'Скопировать список и открыть магазин','Открыть магазин',list,actions);
    } else {
      yandexHandoff(panel,state,data,basket,list,key);
    }
  }

  function render(container, shopping, state) {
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
      panel.replaceChildren();
      let data, basket, order = remaining;
      if (catalog) {
        panel.append(node('p','fine',window.RetailShop.staticCatalog ? 'Загружаем сохранённый каталог…' : 'Проверяем наличие…'));
        data = await catalog;
        if (version !== revision || !panel.isConnected) return;
        panel.replaceChildren();
        basket = window.RetailShop.quote(remaining,data.products,window.RetailShop.extras(state),[],{},window.RetailShop.pricing(state));
        const unavailable = new Set(basket.missing.filter(row => row.unavailable).map(row => row.id));
        order = remaining.filter(row => !unavailable.has(row.id));
        if (unavailable.size) panel.append(node('p','note','Для позиций, которых не хватает в филиале, выбери замену в меню. Позиций — ' + unavailable.size + '.'));
        if (!order.length && !basket.lines.length && !basket.missing.some(row => !row.unavailable)) return;
      } else order = remaining.filter(row => !window.RetailShop?.soldOut(row.readyProduct));
      if (key === 'vkusvill' && window.VkusvillCart) {
        if (window.RetailShop?.staticCatalog) {
          const actions = node('div','delivery-actions');
          panel.append(node('p','note','Скопируй список и добавь товары в корзину ВкусВилла по карточкам.'), actions);
          copyLink(services.vkusvill.url, 'Скопировать список и открыть ВкусВилл', 'Открыть ВкусВилл', shoppingText(order), actions);
        }
        window.VkusvillCart.render(panel, order);
      } else {
        handoff(panel,order,key,state,data,basket);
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
  function openSharedCart() {
    if (!location.hash.startsWith('#basket=')) return;
    const content = document.getElementById('shared-cart-content');
    content.replaceChildren();
    if (!sharedCart.open) sharedCart.showModal();
    try {
      if (location.hash.length > 30000) throw new Error();
      const cart = JSON.parse(decodeURIComponent(location.hash.slice('#basket='.length)));
      const validNumber = (value, max) => Number.isFinite(value) && value > 0 && value <= max;
      if (cart.v !== 1 || !['Магнит','Пятёрочка'].includes(cart.store) ||
          !validNumber(cart.budget, 1000000) || !validNumber(cart.kcal, 20000) || !validNumber(cart.protein, 1000) ||
          !Array.isArray(cart.items) || !cart.items.length || cart.items.length > 100) throw new Error();
      if (cart.packs !== undefined && (!Array.isArray(cart.packs) || cart.packs.length !== cart.items.length)) throw new Error();
      if (cart.feesKop !== undefined && (!Number.isSafeInteger(cart.feesKop) || cart.feesKop < 0 || cart.feesKop > 1000000)) throw new Error();
      if (cart.deliveryAddress !== undefined && (typeof cart.deliveryAddress !== 'string' ||
          !/^[\p{L}\p{N}][\p{L}\p{N} .,/–—-]{1,149}$/u.test(cart.deliveryAddress))) throw new Error();
      if (cart.placeSlug !== undefined && (typeof cart.placeSlug !== 'string' ||
          !/^[a-z0-9_]{1,90}$/.test(cart.placeSlug))) throw new Error();
      const lines = [], names = new Set(), list = node('ul','delivery-products');
      let total = 0;
      for (const [index, row] of cart.items.entries()) {
        if (!Array.isArray(row) || row.length !== 3) throw new Error();
        const [name, grams, priceKop] = row;
        if (typeof name !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} .,()%+«»/–—-]{0,109}$/u.test(name) ||
            names.has(name) || !validNumber(grams, 1000000) || !Number.isSafeInteger(priceKop) ||
            !validNumber(priceKop, 100000000)) throw new Error();
        names.add(name);
        total += priceKop;
        const pack = cart.packs?.[index];
        if (pack != null && (!Array.isArray(pack) || pack.length !== 2 || !Number.isSafeInteger(pack[0]) ||
            !validNumber(pack[0],100000) || !validNumber(pack[1],1000000) || Math.abs(pack[0]*pack[1] - grams) > 0.01)) throw new Error();
        const quantity = pack ? formatter.format(pack[0]) + ' уп. × ' + formatter.format(pack[1]) + ' г' : formatter.format(grams) + ' г';
        const amount = quantity + ' · ' + formatter.format(priceKop / 100) + ' ₽';
        const li = node('li');
        li.append(node('span','',name), node('span','fine',amount));
        list.append(li);
        lines.push(name + ' — ' + amount);
      }
      const panel = node('div','delivery-panel');
      content.append(node('p','delivery-estimate',cart.store + ' · товары на ' + formatter.format(total / 100) + ' ₽'),
        node('p','fine',(cart.estimated === true ? 'В списке есть ориентировочные цены. ' : 'Цены из меню. ') +
          'Лимит с доставкой и сборами — ' + formatter.format(cart.budget) + ' ₽.'));
      if (cart.feesKop !== undefined) content.append(node('p','fine','Со сборами из расчёта недели — ' +
        formatter.format((total + cart.feesKop) / 100) + ' ₽.'));
      if (cart.deliveryAddress) content.append(node('p','fine','Доставка — ' + cart.deliveryAddress));
      content.append(list, panel);
      const settings = {stores:[cart.store], budget:cart.budget, hasLimit:true, kcalLimit:cart.kcal,
        hasMacros:true, macroLimits:{protein:{min:cart.protein}}, deliveryAddress:cart.deliveryAddress,
        existingCheckout: cart.placeSlug && 'https://eda.yandex.ru/checkout?placeSlug=' + cart.placeSlug};
      yandexHandoff(panel, settings, null, null, 'Список продуктов и ориентиры цен из меню:\n' + lines.join('\n'), 'eda');
    } catch {
      content.replaceChildren(node('p','note','Не удалось прочитать список продуктов из ссылки. Открой исходное меню и перейди к корзине ещё раз.'));
    }
  }
  sharedCart.querySelector('button').addEventListener('click', () => sharedCart.close());
  sharedCart.addEventListener('close', () => {
    if (location.hash.startsWith('#basket=')) history.replaceState(history.state, '', location.pathname + location.search);
  });
  window.addEventListener('DOMContentLoaded', openSharedCart, {once:true});
  window.addEventListener('hashchange', openSharedCart);
  window.DeliveryHandoff = { render };
})();
