(function (root) {
  'use strict';
  const model = root.ReceiptStoreModel;
  const memory = new Map();
  const volatile = new Set();
  const money = kop => (kop / 100).toLocaleString('ru-RU', {style:'currency', currency:'RUB'});
  const grams = n => n.toLocaleString('ru-RU', {maximumFractionDigits:3}) + ' г';
  function read(key, fallback) {
    try {
      if (!volatile.has(key)) return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch { /* The current session can keep the draft when storage is blocked. */ }
    return memory.get(key) ?? fallback;
  }
  function write(key, value) {
    memory.set(key, value);
    try { localStorage.setItem(key, JSON.stringify(value)); volatile.delete(key); }
    catch { volatile.add(key); }
  }
  function activeDraft(date) {
    const key = 'kuban-store-quote-v1:' + date;
    const store = read(key,'');
    const saved = store && read(key + ':' + store,null);
    return saved?.store === store && saved.offers && typeof saved.offers === 'object' ? saved : null;
  }
  function view(c, current, {el, button, makeDialog}) {
    const activeKey = 'kuban-store-quote-v1:' + c.date;
    let store = read(activeKey, '');
    if (typeof store !== 'string') store = '';
    const draftKey = () => activeKey + ':' + store;
    function draft() {
      const saved = read(draftKey(), null);
      return saved?.store === store && saved.offers && typeof saved.offers === 'object'
        ? saved : {store, offers:{}};
    }
    const host = document.getElementById('receipt-week');
    const panel = el('details', 'rw-details rw-store');
    panel.dataset.detail = 'store-quote';
    const heading = el('summary'), body = el('div', 'rw-store-body');
    panel.append(heading, body);
    let updateMessage = '';

    function field(form, label, value, opts = {}) {
      const input = el('input');
      input.type = opts.numeric ? 'number' : 'text';
      input.value = value ?? '';
      input.required = opts.required !== false;
      if (opts.numeric) {
        input.step = opts.step ?? 'any';
        input.min = opts.min ?? 0;
        input.max = opts.max ?? 100000;
        input.inputMode = input.step === '1' ? 'numeric' : 'decimal';
      } else {
        input.maxLength = 2048;
      }
      form.append(el('label', 'rw-field', label, input));
      return input;
    }
    function checkbox(form, label, value = false) {
      const input = el('input');
      input.type = 'checkbox';
      input.checked = value;
      form.append(el('label', 'rw-store-check', input, label));
      return input;
    }
    function submit(form, label, action) {
      const control = el('button', 'rw-primary', label);
      control.type = 'submit';
      form.append(control);
      form.addEventListener('submit', event => { event.preventDefault(); action(); });
    }
    function saveOffer(id, offer) {
      const latest = draft();
      const offers = {...latest.offers};
      const previousSku = offers[id]?.sku;
      if (offer.stock === 0 && previousSku) {
        for (const [key, same] of Object.entries(offers)) {
          if (same.sku === previousSku) offers[key] = {...same, stock:0};
        }
        offer = {...offers[id], ...offer};
      }
      offers[id] = offer;
      const next = {...latest, offers, lastFeesKop:latest.checkout?.feesKop ?? latest.lastFeesKop, checkout:null};
      const line = model.evaluate(c.week, next).lines.find(l => l.ids.includes(id));
      updateMessage = '';
      if (offer.stock === 0 || (line && line.stock < line.units)) {
        const found = model.replacement(c.week, next, id);
        if (found) {
          offers[id] = found;
          updateMessage = 'Замена в меню — ' + found.name + '. Проверь обновлённую сумму в Яндекс Еде.';
        } else updateMessage = 'Для этой позиции нужен новый товар. Открой подбор в Яндекс Еде.';
      }
      write(draftKey(), next);
      render();
    }
    function searchStore(row, target) {
      if (target.childElementCount) { target.hidden = !target.hidden; return; }
      const saved = draft(), offers = saved.offers;
      const verified = model.evaluate(c.week, saved);
      const order = current.basket.lines.map(line => {
        const offer = offers[line.id];
        const checked = verified.rows.find(r => r.id === line.id);
        const observed = Boolean(checked?.sku);
        const product = observed ? offer : root.ReceiptWeekFood.products[line.id];
        const daily = current.days.map((day, d) => Math.round(day.meals.reduce((g,m) =>
          g + (m.grams[line.id] || 0), 0) * (observed ? (offer.dailyPercent?.[d] ?? 100) : 100)) / 100);
        const qty = observed ? Math.ceil(daily.reduce((a,b) => a + b,0) / offer.edibleGrams) + ' × ' + grams(offer.unitGrams) :
          grams(line.boughtGrams);
        const shortage = checked.status === 'Нет в наличии' || (observed && verified.lines.some(l =>
          l.sku === checked.sku && l.units > l.stock));
        return product.name + (shortage ? ' (нужна замена)' : '') + ' · ' + qty + ' | ' +
          product.nutrients.slice(0,2).join('/') + ' | ' + daily.join('/');
      });
      const item = offers[row.id]?.name || row.name;
      const text = 'Нужна замена для «' + item + '» (' + row.status + '). Остальной список и граммы нужны для пересчёта.\n' +
        'Купить | ккал/белок на 100 г | съедобные граммы по дням 1–7:\n' + order.join('\n');
      root.DeliveryHandoff.replaceInStore(target, store, text, {budget:2800,kcal:1500,protein:160});
    }
    function selectStore(edit) {
      const form = el('form','rw-store-form');
      const label = field(form, 'Магазин и филиал в Яндекс Еде', edit ? '' : store);
      label.placeholder = 'Например, Пятёрочка · адрес магазина';
      submit(form, 'Открыть сверку', () => {
        if (!label.value.trim()) { label.focus(); return; }
        store = label.value.trim();
        write(activeKey, store);
        render();
      });
      return form;
    }
    function editOffer(row) {
      const original = root.ReceiptWeekFood.products[row.id], saved = draft().offers[row.id];
      const {dialog, body:box} = makeDialog(host, 'Сверка позиции', 'store-' + row.id);
      box.append(el('p','',row.name + ' · в исходном меню ' + grams(row.grams)));
      const form = el('form','rw-store-form');
      function fields(o, useOriginal) {
        form.replaceChildren();
        const name = field(form, 'Название в магазине', o?.name ?? (useOriginal ? original.name : ''));
        const sku = field(form, 'Артикул, штрихкод или ссылка на карточку', o?.sku);
        const sizes = el('div','rw-store-grid');
        form.append(sizes);
        const pack = field(sizes, 'Масса упаковки, г', o?.unitGrams ?? (useOriginal ? original.unitGrams : ''), {numeric:true,min:0.001});
        const edible = field(sizes, 'Съедобная часть пачки, г', o?.edibleGrams ??
          (useOriginal ? original.unitGrams * original.yieldRate : ''), {numeric:true,min:0.001});
        form.append(el('p','rw-footnote','Для весового товара укажи доступную фасовку или шаг веса в корзине. Для консервов укажи съедобный вес с заливкой или без неё согласно маркировке КБЖУ.'));
        const prices = el('div','rw-store-grid');
        form.append(prices);
        const price = field(prices, 'Цена упаковки, ₽', o ? o.priceKop / 100 : '', {numeric:true,step:'0.01'});
        const stock = field(prices, 'Доступно упаковок, шт.', o?.stock, {numeric:true,step:'1',min:1});
        const label = el('fieldset','rw-store-nutrients',el('legend','','Маркировка на 100 г съедобной части'));
        form.append(label);
        const ns = ['ккал','Белки, г','Жиры, г','Углеводы, г'].map((title, i) =>
          field(label, title, o?.nutrients[i] ?? (useOriginal ? original.nutrients[i] : ''),
            {numeric:true,max:i === 0 ? 1000 : 100}));
        const portions = el('details','rw-details',el('summary','','Скорректировать порции по дням'));
        const percents = current.days.map((day, d) => {
          const base = day.meals.reduce((sum, m) => sum + (m.grams[row.id] || 0), 0);
          if (!base) return null;
          return field(portions, 'День ' + (d + 1) + ' · ' + grams(base) + ' в меню · порция, %',
            o?.dailyPercent?.[d] ?? 100, {numeric:true,min:5,max:300,step:'0.1'});
        });
        form.append(portions);
        const ready = checkbox(form, 'Проверены маркировка и наличие. Продукт можно есть без нагрева.', !!o?.ready);
        ready.required = true;
        function checkWeight() {
          edible.setCustomValidity(edible.valueAsNumber > pack.valueAsNumber ? 'Съедобный вес превышает массу упаковки.' : '');
        }
        pack.addEventListener('input', checkWeight);
        edible.addEventListener('input', checkWeight);
        checkWeight();
        submit(form, 'Сохранить товар', () => {
          if (!name.value.trim() || !sku.value.trim()) return;
          const dailyPercent = percents.map(input => input ? input.valueAsNumber : 100);
          saveOffer(row.id, {name:name.value.trim(),sku:sku.value.trim(),unitGrams:pack.valueAsNumber,
            edibleGrams:edible.valueAsNumber,priceKop:Math.round(price.valueAsNumber * 100),stock:stock.valueAsNumber,
            ready:ready.checked,nutrients:ns.map(input => input.valueAsNumber),
            ...(dailyPercent.some(v => v !== 100) && {dailyPercent}), checkedAt:new Date().toISOString()});
          dialog.close();
        });
      }
      const choices = el('div','rw-actions',
        button('Ввести другой SKU','rw-link',() => { fields(null, false); form.querySelector('input').focus(); }),
        button('Нет в наличии','rw-link',() => { saveOffer(row.id,{stock:0, checkedAt:new Date().toISOString()}); dialog.close(); }));
      fields(saved?.ready ? saved : null, !saved?.ready);
      box.append(choices,form);
      dialog.showModal();
    }
    function editCheckout(result) {
      const {dialog, body:box} = makeDialog(host, 'Сумма в Яндекс Еде', 'store-checkout');
      const previous = draft().checkout;
      const saved = previous?.basketKey === result.basketKey ? previous : null;
      const form = el('form','rw-store-form');
      box.append(el('p','', 'Товары в этих количествах · ' + money(result.subtotalKop)), form);
      const fees = field(form, 'Доставка, сборы и пакеты, ₽', saved ? saved.feesKop / 100 : '', {numeric:true,step:'0.01'});
      const accepted = checkbox(form, 'Касса применила промокод', saved?.accepted);
      const promotion = el('div','rw-store-grid');
      form.append(promotion);
      let preferred = '';
      try { preferred = localStorage.getItem('kuban-yandex-promo-code') ?? 'MGH200'; } catch { /* Optional suggestion. */ }
      const code = field(promotion, 'Применённый код', saved?.code || preferred);
      const discount = field(promotion, 'Скидка по коду, ₽', saved?.accepted ? saved.discountKop / 100 : '',
        {numeric:true,step:'0.01',min:0.01});
      function toggle() { promotion.hidden = !accepted.checked; code.disabled = discount.disabled = !accepted.checked; }
      accepted.addEventListener('change', toggle);
      toggle();
      const total = field(form, 'Итого к оплате в кассе, ₽', saved ? saved.totalKop / 100 : '', {numeric:true,step:'0.01'});
      submit(form, 'Проверить итог', () => {
        const checkout = model.checkoutFor(result, {feesKop:Math.round(fees.valueAsNumber * 100),
          totalKop:Math.round(total.valueAsNumber * 100), accepted:accepted.checked,
          discountKop:accepted.checked ? Math.round(discount.valueAsNumber * 100) : 0,
          code:accepted.checked ? code.value.trim() : '',checkedAt:new Date().toISOString()});
        write(draftKey(), {...draft(), checkout});
        render();
        dialog.close();
      });
      dialog.showModal();
    }
    function download(result) {
      const content = model.exportText(result, c.date);
      if (!content) return;
      const url = URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
      const a = el('a');
      a.href = url;
      a.download = 'korzina-' + c.date + '.txt';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    function render() {
      panel.dispatchEvent(new Event('store-draft-change'));
      const result = model.evaluate(c.week, draft());
      heading.textContent = result.ok ? 'Сверенная корзина · ' + money(result.totalKop) : 'Сверить товары и замены с Яндекс Едой';
      body.replaceChildren();
      if (!store) { body.append(selectStore(false)); return; }
      const branch = el('details','rw-details',el('summary','',store),selectStore(true));
      body.append(branch);
      if (updateMessage) body.append(el('p','rw-footnote',updateMessage));
      const list = el('div','rw-store-lines');
      result.rows.forEach(row => {
        const offer = result.lines.find(l => l.sku === row.sku);
        const change = button(offer?.name || row.name, 'rw-link', () => editOffer(row), 'store-' + row.id);
        const item = el('div','',change);
        if (offer && offer.name !== row.name) item.append(el('small','','В меню · ' + row.name));
        item.append(el('small','',row.status + (offer ? ' · ' + offer.units + ' уп. × ' + money(offer.priceKop) : '')));
        if (row.status === 'Нет в наличии' || (offer && offer.units > offer.stock)) {
          const target = el('div','delivery-panel');
          item.append(button('Подобрать замену','rw-link',() => {
            const next = model.replacement(c.week, draft(), row.id);
            if (next) {
              saveOffer(row.id, next);
            } else searchStore(row, target);
          }, 'replace-' + row.id), target);
        }
        list.append(item);
      });
      body.append(el('p','rw-footnote','Выбери позицию, сверь данные по карточке или укажи готовую замену. Для наличия подойдёт количество, которое магазин дал положить в корзину.'),list);
      const days = el('details','rw-details',el('summary','','КБЖУ и порции после замен'));
      result.days.forEach((day, d) => {
        const title = 'День ' + (d + 1);
        if (!day.nutrients) { days.append(el('p','rw-footnote',title + ' · ожидает сверки товаров')); return; }
        const [k,p,f,carbs] = day.nutrients.map(n => n.toLocaleString('ru-RU',{maximumFractionDigits:4}));
        const details = el('details','rw-details',el('summary','',title + ' · ' + k + ' ккал · Б ' + p + ' г · ' + (day.ok ? 'в цели' : 'вне цели')),
          el('p','rw-footnote','Ж ' + f + ' г · У ' + carbs + ' г'));
        day.meals.forEach((meal, i) => details.append(el('p','', ['Завтрак','Обед','Ужин','Перекус'][i] + ' · ' +
          meal.portions.map(p => p.name + ' ' + grams(p.grams)).join(', '))));
        days.append(details);
      });
      body.append(days);
      if (result.complete) {
        body.append(el('p','', 'Товары целыми упаковками · ' + money(result.subtotalKop)),
          button('Сверить сумму по кассе','rw-link',() => editCheckout(result),'store-checkout'));
      }
      if (result.totalKop !== null) {
        body.append(el('p','', 'Доставка и сборы ' + money(result.feesKop) +
          (result.code ? ' · ' + result.code + ' −' + money(result.discountKop) : '') +
          ' · К оплате ' + money(result.totalKop)));
        if (result.checkedAt) body.append(el('small','rw-muted','Сверка на ' + new Date(result.checkedAt).toLocaleString('ru-RU')));
      }
      if (result.ok) {
        body.append(button('Скачать корзину и меню','rw-primary',() => download(result),'store-export'));
      } else {
        const count = result.rows.filter(row => row.sku).length;
        const problems = result.problems.filter(message => !result.rows.some(row => !row.sku && message.startsWith(row.name + ' — ')));
        body.append(el('p','rw-message',['Сверено позиций ' + count + ' из ' + result.rows.length,...problems].join(' ')));
      }
      if (volatile.has(draftKey()) || volatile.has(activeKey)) body.append(el('p','rw-footnote','Браузер сохраняет эту сверку только до закрытия страницы.'));
    }
    render();
    return panel;
  }
  root.ReceiptStoreView = {view,activeDraft};
})(globalThis);
