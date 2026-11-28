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
  function handoff(panel, shopping, key, state, data, basket) {
    const service = services[key];
    const list = shoppingText(shopping);
    const actions = node('div','delivery-actions');
    if (key === 'lavka') {
      panel.append(node('p','note','Вставь список в чат Лавки. Алиса подберёт упаковки и покажет корзину для проверки.'), actions);
      copyLink(service.url, 'Скопировать список и открыть чат Лавки', 'Открыть чат Лавки',
        'Собери корзину в Яндекс Лавке в Краснодаре. Подбери упаковки на указанный вес и покажи корзину для проверки.\n\n' + list, actions);
    } else if (key === 'magnit' || key === 'pyaterochka') {
      panel.append(node('p','note','Добавь нужное количество по карточкам товаров. Автоматическая передача корзины в приложение этой сети сейчас недоступна.'), actions);
      const active = window.RetailShop?.current(state);
      if (active?.store === (key === 'magnit' ? 'magnit' : 'five')) {
        panel.append(node('p','fine','При переходе проверь выбранный магазин — ' + data.address + '.'));
        copyLink(data.cart?.catalogUrl || data.sourceUrl || service.url,'Скопировать покупки и открыть магазин','Открыть магазин',
          window.RetailBasket.exportText(data,basket),actions);
      } else copyLink(service.url,'Скопировать список и открыть магазин','Открыть магазин',list,actions);
    } else {
      const store = key === 'eda' ? state.stores?.[0] : service.name;
      const preference = store ? ` Предпочтительный магазин — «${store}», если он доставляет по моему адресу.` : '';
      const request = 'С помощью «Магазинов в Яндекс Еде» собери предварительную корзину продуктов для Краснодара.' +
        preference + ' Подбери упаковки на указанный вес. Покажи мне корзину с ценами, заменами и недостающими товарами для подтверждения.\n\n' + list;
      panel.append(node('p','note','Если в Алисе доступен режим «Действуй!», вставь запрос с продуктами. Алиса подберёт корзину через магазины Яндекс Еды. Доступные сети зависят от адреса.'), actions);
      copyLink('https://alice.yandex.ru/', 'Скопировать запрос и открыть Алису', 'Открыть Алису', request, actions);
      copyLink(service.url, 'Скопировать список и открыть каталог', 'Открыть каталог', list, actions);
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
    const preferred = state.stores?.[0] === 'Магнит' ? 'magnit' : state.stores?.[0] === 'Пятёрочка' ? 'pyaterochka' : 'vkusvill';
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
