(function () {
  'use strict';

  const services = {
    vkusvill: { name: 'ВкусВилл', url: 'https://vkusvill.ru/' },
    lavka: {
      name: 'Яндекс Лавка',
      url: 'https://lavka.yandex.ru/',
    },
    eda: { name: 'Яндекс Еда', url: 'https://eda.yandex.ru/krasnodar' },
    pyaterochka: { name: 'Пятёрочка', url: 'https://5ka.ru/' },
    magnit: { name: 'Магнит', url: 'https://magnit.ru/' },
  };
  const selectedServices = new WeakMap();
  const formatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const nutritionNumber = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:6});
  const verifiedWeek = '2026-12-05';
  const verifiedCheckout = 'https://eda.yandex.ru/checkout?placeSlug=pyatyorochka_wzrvb';
  // Weights and quantities observed in this branch's checkout on 28 November.
  const purchased = {chicken:4500,curd:180,oats:500,bread:380,salad:180,snickers:50.5,onion:800,carrot:1800,apple:1100};

  function matchesCheckout(date, store, items) {
    if (date !== verifiedWeek || store !== 'Пятёрочка' || items.length !== Object.keys(purchased).length) return false;
    const weights = new Map(items.map(([name,grams]) => [name,grams]));
    return Object.entries(purchased).every(([id,grams]) => weights.get(window.ReceiptWeekOriginal.products[id].name) === grams);
  }

  function checkoutLink() {
    const a = openLink(verifiedCheckout,'Открыть корзину в Яндекс Еде');
    a.className = 'delivery-open primary';
    return a;
  }
  function verifiedPlanUrl() {
    const url = new URL(location.pathname,location.origin);
    url.searchParams.set('week',verifiedWeek);
    url.searchParams.set('basket','5ka');
    return url.href;
  }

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
  function shopUrl(store) {
    if (/магнит/i.test(store)) return 'https://eda.yandex.ru/retail/magnit_celevaya';
    if (/пят[её]рочк/i.test(store)) return 'https://eda.yandex.ru/retail/paterocka';
    return services.eda.url;
  }
  function itemUrl(store, name) {
    const url = new URL(shopUrl(store));
    if (url.pathname === '/retail/paterocka') {
      const product = Object.values(window.ReceiptWeekFood?.products || {}).find(p => p.name === name);
      if (product?.sourceUrl?.startsWith(url.href + '/product/')) return product.sourceUrl;
    }
    url.searchParams.set('query',name);
    return url.href;
  }
  function itemLink(store, name, label = name) {
    const a = openLink(itemUrl(store,name),label);
    a.className = 'retail-link';
    return a;
  }
  function showProducts(panel, store, rows) {
    const details = node('details','delivery-order');
    details.append(node('summary','','Товары в Яндекс Еде · ' + rows.length));
    const list = node('ul','delivery-products');
    for (const row of rows) {
      const li = node('li');
      li.append(itemLink(store,row.name),node('span','fine',row.amount + (row.missing ? ' · нужна замена' : '')));
      list.append(li);
    }
    details.append(list);
    panel.append(details);
  }
  function handoff(panel, shopping, key, state, basket) {
    if (key === 'lavka') {
      panel.append(openLink(services.lavka.url,'Открыть Яндекс Лавку'));
      return;
    }
    const store = key === 'magnit' || key === 'pyaterochka' ? services[key].name : state.stores?.[0] || '';
    const rows = basket ? [
      ...basket.lines.map(line => ({name:line.product.name,amount:window.RetailBasket.units(line)})),
      ...basket.missing.map(row => ({name:row.name,amount:row.grams ? formatter.format(row.grams) + ' г' : (row.extra || 1) + ' шт.',missing:row.unavailable}))
    ] : shopping.map(row => ({name:row.name,amount:formatter.format(row.grams) + ' г'}));
    if (basket) panel.append(node('p','delivery-estimate','По каталогу · ' + formatter.format((basket.totalKop ?? basket.subtotalKop)/100) + ' ₽'));
    showProducts(panel,store,rows);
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
        handoff(panel,order,key,state,basket);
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
      const lookupRows = [], list = node('ul','delivery-products');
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
        li.append(itemLink(cart.store,name,label), node('span','fine',amount));
        list.append(li);
        lookupRows.push({name,amount,missing:cart.replace?.includes(index)});
        if (cart.portions) {
          const portions = cart.portions[index];
          if (!Array.isArray(portions) || portions.length !== 9 ||
              !portions.every(n => Number.isFinite(n) && n >= 0) || portions[0] > 1000 || portions[1] > 100) throw new Error();
          const days = portions.slice(2), consumed = days.reduce((sum,n) => sum + n,0);
          if (!consumed || consumed > grams + 0.01) throw new Error();
        }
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
      const verified = !cart.cold && !cart.mixedPrices && !cart.replace?.length &&
        matchesCheckout(cart.weekStart,cart.store,cart.items);
      if (verified) {
        panel.append(checkoutLink(),node('p','note','Пятёрочка · при проверке 28 ноября получилось 2 772,20–2 782,20 ₽ с доставкой и сбором. Открывай под тем же Яндекс ID.'));
      } else {
        panel.append(node('p','note','Эти товары можно добавить в Яндекс Еде по карточкам.'));
        if (cart.weekStart === verifiedWeek)
          panel.append(openLink(verifiedPlanUrl(),'Меню собранной корзины Пятёрочки'));
      }
      if (compact) showProducts(panel,cart.store,lookupRows);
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
  window.DeliveryHandoff = {render,renderCartList,itemLink,matchesCheckout,checkoutLink,verifiedPlanUrl,verifiedWeek};
})();
