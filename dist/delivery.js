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
    const address = data?.address || 'Краснодар';
    const lines = basket ? window.RetailBasket.exportText(data,basket) : list;
    const request = [
      lavka ? 'Собери корзину в Яндекс Лавке в Краснодаре.' : 'Собери предварительную корзину через «Магазины в Яндекс Еде».',
      'Магазин для сравнения — ' + [shop,address].filter(Boolean).join(', ') + '.',
      state.budget > 0 ? 'Мой бюджет на продукты на неделю — ' + formatter.format(state.budget) + ' ₽.' : '',
      'Проверь по моему адресу наличие и цены в '+service+'. Сохрани фасовки и количества. Предложи согласовать замены и превышение бюджета.',
      'Покажи ссылку на собранную корзину для оформления, сумму товаров после скидок, доставку и сборы отдельно. Заказ я оформлю сам.',
      '',lines
    ].join('\n');
    if (basket?.lines.length) {
      const partial = basket.totalKop == null || window.RetailBasket.pendingStock(basket);
      const sum = ((basket.totalKop ?? basket.subtotalKop)/100).toLocaleString('ru-RU',
        {style:'currency',currency:'RUB'});
      panel.append(node('p','delivery-estimate',(shop || 'Магазин') + (partial ? ' · по известным ценам ' : ' · ') + sum));
    }
    const chat = lavka ? services.lavka.url : 'https://alice.yandex.ru/';
    const direct = new URL(chat);
    direct.searchParams.set('alice_deeplink',JSON.stringify({text:request}));
    const fitsLink = direct.href.length < 32000;
    const note = lavka ? 'Кнопка передаст список агенту Яндекс Лавки. Он подберёт товары по адресу доставки и предложит корзину для проверки.' :
      'Кнопка отправит список и цены в чат с Алисой. Для сборки корзины нужен доступ к «Магазинам в Яндекс Еде» и режиму «Действуй!» с опцией «Алиса Плюс». Итог и доставку проверь при оформлении.';
    panel.append(node('p','note',fitsLink ? note : 'Список слишком длинный для передачи по ссылке. Скопируй его целиком и отправь в чат выбранного сервиса.'));
    const actions = node('div','delivery-actions');
    const launch = openLink(fitsLink ? direct.href : chat,
      fitsLink ? (lavka ? 'Передать заказ в Лавку' : 'Передать заказ Алисе') : 'Открыть Алису');
    launch.className='delivery-open primary';
    launch.target='_self';
    const details=node('details','delivery-order');
    const field=node('textarea','delivery-text');
    field.readOnly=true; field.rows=7; field.value=request; field.setAttribute('aria-label',lavka ? 'Запрос для Яндекс Лавки' : 'Запрос для Яндекс Еды');
    details.append(node('summary','','Товары, упаковки и цены для передачи'),field);
    const status=node('p','delivery-status fine'); status.setAttribute('role','status');
    const copy=node('button','secondary','Скопировать заказ');
    copy.type='button';
    copy.addEventListener('click',async ()=>{
      try {
        await navigator.clipboard.writeText(request);
        status.textContent='Заказ скопирован.';
      } catch {
        details.open=true; field.focus(); field.select();
        status.textContent='Браузер выделил заказ для копирования.';
      }
    });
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

  window.DeliveryHandoff = { render };
})();
