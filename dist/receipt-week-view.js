(function (root) {
  'use strict';
  const labels = ['Завтрак', 'Обед', 'Ужин', 'Десерт'];
  const tabs = {menu: 'Меню', prep: 'Заготовки', cart: 'Корзина'};
  const batchMethods = {
    fish: 'Разморозь минтай в холодильнике. Удали кости, разложи филе в один слой и припусти под крышкой с небольшим количеством воды до 63 °C в центре. Сохрани кусочки целыми для раскладки по блюдам.',
    pea: 'Промой колотый горох, залей водой и свари до мягкости по инструкции на упаковке. Слей лишнюю воду, оставь горох целым и разминай его перед подачей для супов и пюре.',
    buckwheat: 'Промой сухую гречку. Залей водой по инструкции на упаковке, свари под крышкой, дай впитать воду и разрыхли вилкой.',
    lentil: 'Промой зелёную чечевицу и свари в воде до мягкости по инструкции на упаковке. Слей лишнюю воду. Раздели чечевицу по блюдам.'
  };
  const number = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 1});
  const rubles = new Intl.NumberFormat('ru-RU', {style: 'currency', currency: 'RUB'});
  const money = kop => rubles.format(kop / 100);
  const weight = grams => number.format(grams) + ' г';
  const food = () => root.ReceiptWeekFood;
  const model = () => root.ReceiptWeekModel;

  function el(tag, cls, ...children) {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    element.append(...children);
    return element;
  }
  function button(label, cls, action, key) {
    const control = el('button', cls, label);
    control.type = 'button';
    control.addEventListener('click', action);
    if (key) control.dataset.focus = key;
    return control;
  }
  function link(label, href, cls) {
    const anchor = el('a', cls, label);
    anchor.href = href;
    return anchor;
  }
  function details(label, key, ...children) {
    const entry = el('details', 'rw-details', el('summary', '', label), ...children);
    entry.dataset.detail = key;
    entry.firstElementChild.dataset.focus = key;
    return entry;
  }
  function dateAt(start, offset = 0) {
    const date = new Date(start + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + offset);
    return date;
  }
  function dateText(date, options) {
    return date.toLocaleDateString('ru-RU', {...options, timeZone: 'UTC'});
  }
  function range(start, first = 0, last = 6, showYear = false) {
    const a = dateAt(start, first), b = dateAt(start, last);
    const crossYear = a.getUTCFullYear() !== b.getUTCFullYear();
    const crossMonth = crossYear || a.getUTCMonth() !== b.getUTCMonth();
    return dateText(a, {day: 'numeric', ...(crossMonth && {month: 'long'}), ...(crossYear && {year: 'numeric'})}) +
      ' – ' + dateText(b, {day: 'numeric', month: 'long', ...((crossYear || showYear) && {year: 'numeric'})});
  }
  function dateNavigator(c) {
    const shifted = offset => dateAt(c.date, offset).toISOString().slice(0, 10);
    const prev = button('‹', 'rw-arrow', () => c.setDate(shifted(-7)), 'previous-week');
    const next = button('›', 'rw-arrow', () => c.setDate(shifted(7)), 'next-week');
    prev.setAttribute('aria-label', 'Предыдущая неделя');
    next.setAttribute('aria-label', 'Следующая неделя');
    const input = el('input');
    input.type = 'date';
    input.min = '2000-01-01';
    input.max = '2099-12-31';
    prev.disabled = shifted(-7) < input.min;
    next.disabled = shifted(7) > input.max;
    input.value = c.date;
    input.dataset.focus = 'week-date';
    input.setAttribute('aria-label', 'Дата начала недели');
    input.addEventListener('change', () => { if (input.value && input.validity.valid) c.setDate(input.value); });
    const picker = el('label', 'rw-date-range', range(c.date, 0, 6, true), input);
    picker.title = 'Выбрать дату начала недели';
    return el('div', 'rw-date-nav', prev, picker, next);
  }
  function ingredients(grams) {
    const list = el('ul', 'rw-ingredients');
    for (const [id, amount] of Object.entries(grams)) {
      if (amount <= 0) continue;
      const product = food().products[id];
      list.append(el('li', '', (product.shortName || product.name) + ' ', el('strong', '', weight(amount))));
    }
    return list;
  }
  function nutritionLine(values) {
    return [number.format(Math.round(values[0])) + ' ккал', 'Б ' + weight(values[1]), 'Ж ' + weight(values[2]), 'У ' + weight(values[3])].join(' · ');
  }
  function nutritionTiles(values) {
    const tiles = el('dl', 'rw-nutrients');
    for (const [i, text] of ['Энергия', 'Белки', 'Жиры', 'Углеводы'].entries()) {
      tiles.append(el('div', '', el('dt', '', text),
        el('dd', '', number.format(i === 0 ? Math.round(values[i]) : values[i]), el('small', '', i === 0 ? ' ккал' : ' г'))));
    }
    return tiles;
  }
  function weekTable(days, start, onDay) {
    const table = el('table', 'rw-table'), header = el('tr'), body = el('tbody');
    for (const text of ['День', 'ккал', 'Б, г', 'Ж, г', 'У, г']) {
      const th = el('th', '', text);
      th.scope = 'col';
      header.append(th);
    }
    days.forEach((day, i) => {
      const title = dateText(dateAt(start, i), {weekday: 'short', day: 'numeric', month: '2-digit'});
      const cell = el('th', '', onDay ? button(title, 'rw-link', () => onDay(i), 'overview-' + i) : title);
      cell.scope = 'row';
      body.append(el('tr', '', cell, ...day.nutrients.map((v, index) => el('td', '', number.format(index === 0 ? Math.round(v) : v)))));
    });
    table.append(el('thead', '', header), body);
    return table;
  }
  function makeDialog(host, title, triggerKey) {
    const dialog = el('dialog', 'rw-dialog'), heading = el('h2', '', title);
    heading.id = 'rw-dialog-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    const close = button('×', 'rw-close', () => dialog.close());
    close.setAttribute('aria-label', 'Закрыть');
    const body = el('div', 'rw-dialog-body');
    dialog.append(el('div', 'rw-dialog-head', heading, close), body);
    dialog.addEventListener('close', () => {
      dialog.remove();
      host.querySelector('[data-focus="' + triggerKey + '"]')?.focus({preventScroll: true});
    }, {once: true});
    host.append(dialog);
    return {dialog, body};
  }
  function priceComparison(before, after) {
    return el('div', 'rw-compare-price', el('span', '', 'Корзина с доставкой и сбором'),
      el('p', '', money(before), ' → ', el('strong', '', money(after))));
  }
  function priceOrigin(cart) {
    return cart.lines.some(line => line.estimated) ? 'Часть цен ориентировочная.' : 'Цены из исходной корзины.';
  }
  function presetDialog(host, c, current, base) {
    const candidate = model().create(base), preview = model().evaluate(candidate);
    const varied = base === 'varied';
    const {body, dialog} = makeDialog(host, varied ? 'Разнообразить неделю' : 'Вернуть исходное меню', 'preset');
    body.append(el('p', '', 'Выбранный вариант заменит меню на все семь дней.'), priceComparison(current.basket.totalKop, preview.basket.totalKop),
      el('p', 'rw-footnote', priceOrigin(preview.basket)));
    const list = el('div', 'rw-preview-days');
    preview.days.forEach((day, i) => {
      const title = el('summary', '', el('strong', '', 'День ' + (i + 1)), ' · ', dateText(dateAt(c.date, i), {day: 'numeric', month: 'short'}));
      const row = el('details', 'rw-preview-day', title, el('ul', '', ...day.meals.map((meal, slot) => el('li', '', labels[slot] + ' · ' + meal.name))));
      if (i === c.day) row.open = true;
      list.append(row);
    });
    body.append(el('h3', '', 'Что приготовить'), list, el('h3', '', 'КБЖУ по дням'), weekTable(preview.days, c.date));
    const confirm = button(varied ? 'Применить на семь дней' : 'Вернуть меню из корзины', 'rw-primary', () => {
      dialog.close();
      c.setWeek(candidate);
    });
    confirm.disabled = !preview.ok;
    if (!preview.ok) body.append(el('p', 'rw-message', preview.reason));
    body.append(confirm);
    dialog.showModal();
  }
  function alteredPortions(changes) {
    const list = el('ul', 'rw-changes');
    for (const change of changes) {
      const before = change.before.grams, after = change.after.grams, parts = [];
      for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (before[id] === after[id]) continue;
        const product = food().products[id];
        parts.push((product.shortName || product.name) + ' ' + weight(before[id] || 0) + ' → ' + weight(after[id] || 0));
      }
      if (parts.length) list.append(el('li', '', el('strong', '', 'День ' + (change.day + 1) + ' · ' + labels[change.slot] + ' · ' + change.after.name), el('p', '', parts.join(', '))));
    }
    return list;
  }
  function swapDialog(host, c, current, slot) {
    const day = current.days[c.day], meal = day.meals[slot];
    const {body, dialog} = makeDialog(host, slot === 3 ? 'Заменить десерт' : 'Заменить блюдо', 'swap-' + slot);
    const select = el('select'), original = new Set(food().original.flat());
    const candidateIds = [food().varied[c.day][slot], ...Object.keys(food().recipes).sort((a, b) => original.has(a) - original.has(b))];
    for (const id of new Set(candidateIds)) {
      const recipe = food().recipes[id];
      if (id === meal.id || recipe.slot !== food().recipes[meal.id].slot) continue;
      const option = el('option', '', recipe.name);
      option.value = id;
      select.append(option);
    }
    const changes = el('div', 'rw-swap-preview'), status = el('p', 'rw-footnote', 'Проверяем варианты по КБЖУ и стоимости корзины…');
    status.setAttribute('role', 'status');
    const cache = new Map();
    const options = Array.from(select.options);
    function preview(id) {
      if (!cache.has(id)) cache.set(id, model().preview(c.week, c.day, slot, id));
      return cache.get(id);
    }
    let result;
    const apply = button('Подтвердить замену', 'rw-primary', () => {
      if (!result?.ok) return;
      dialog.close();
      c.setWeek(result.state);
    });
    body.append(el('p', 'rw-muted', labels[slot] + ' · ' + meal.name), el('label', 'rw-field', 'Новое блюдо', select), status, changes, apply);
    function update() {
      result = select.value ? preview(select.value) : null;
      apply.disabled = !result?.ok;
      changes.replaceChildren();
      if (!result) {
        changes.append(el('p', 'rw-message', 'Для этого приёма пищи пока нет других блюд.'));
        return;
      }
      if (!result.ok) changes.append(el('p', 'rw-message', result.reason));
      if (!result.week) return;
      const next = result.week.days[c.day], replacement = next.meals[slot];
      changes.append(ingredients(replacement.grams),
        el('div', 'rw-comparison', el('h3', '', 'Итог дня'),
          el('p', 'rw-muted', 'Сейчас · ' + nutritionLine(day.nutrients)), el('p', '', 'После замены · ' + nutritionLine(next.nutrients))),
        priceComparison(current.basket.totalKop, result.week.basket.totalKop), el('p', 'rw-footnote', priceOrigin(result.week.basket)));
      const others = alteredPortions(result.changes.filter(change => change.day !== c.day || change.slot !== slot));
      if (others.childElementCount) changes.append(el('h3', '', 'Изменятся и другие порции'), others);
    }
    // Evaluate in short batches so a phone can paint the dialog and respond to input.
    let scanned = 0, manuallySelected = false;
    function classify() {
      if (!dialog.open) return;
      const start = performance.now();
      while (scanned < options.length && performance.now() - start < 15) preview(options[scanned++].value);
      if (scanned < options.length) { setTimeout(classify, 0); return; }
      const fits = el('optgroup'), exceeds = el('optgroup');
      fits.label = 'В пределах КБЖУ и бюджета';
      exceeds.label = 'Выходят за пределы';
      const previous = select.value;
      for (const option of options) (preview(option.value).ok ? fits : exceeds).append(option);
      select.replaceChildren(...[fits, exceeds].filter(group => group.childElementCount));
      select.value = manuallySelected ? previous : select.options[0]?.value || '';
      status.textContent = fits.childElementCount ? 'В пределах КБЖУ и бюджета · ' + fits.childElementCount : 'Все варианты выходят за пределы КБЖУ или бюджета.';
      update();
    }
    select.addEventListener('change', () => { manuallySelected = true; update(); });
    apply.disabled = true;
    dialog.showModal();
    setTimeout(classify, 0);
  }
  function menuView(host, c, current) {
    const day = current.days[c.day], section = el('section', 'rw-menu'), strip = el('nav', 'rw-days');
    strip.setAttribute('aria-label', 'Дни недели');
    current.days.forEach((_, i) => {
      const date = dateAt(c.date, i), b = button('', 'rw-day', () => { if (i !== c.day) c.setDay(i); }, 'day-' + i);
      b.append(el('span', '', dateText(date, {weekday: 'short'})), el('strong', '', String(date.getUTCDate())));
      b.setAttribute('aria-label', 'День ' + (i + 1) + ', ' + dateText(date, {weekday: 'long', day: 'numeric', month: 'long'}));
      b.setAttribute('aria-pressed', String(i === c.day));
      strip.append(b);
    });
    const dayTitle = dateText(dateAt(c.date, c.day), {weekday: 'long', day: 'numeric', month: 'long'});
    section.append(strip, el('h2', 'rw-day-title', dayTitle), nutritionTiles(day.nutrients));
    const cards = el('div', 'rw-meals');
    day.meals.forEach((meal, i) => {
      const swap = button(i === 3 ? 'Заменить десерт' : 'Заменить блюдо', 'rw-link', () => swapDialog(host, c, current, i), 'swap-' + i);
      const how = details('Как приготовить', 'method-' + c.day + '-' + i, el('p', '', meal.method),
        el('p', 'rw-muted', 'На порцию · ' + nutritionLine(meal.nutrients)));
      cards.append(el('article', 'rw-meal',
        el('div', 'rw-meal-meta', el('span', 'rw-slot', labels[i]), el('span', '', meal.minutes + ' мин · ' + meal.tool)),
        el('h3', '', meal.name), ingredients(meal.grams), el('div', 'rw-meal-footer', how, swap)));
    });
    function jumpToDay(i) {
      c.setDay(i);
      host.querySelector('[data-focus="day-' + i + '"]').focus({preventScroll:true});
      host.querySelector('.rw-days').scrollIntoView({block:'start'});
    }
    section.append(cards, details('КБЖУ на всю неделю', 'week-kbju', weekTable(current.days, c.date, jumpToDay)),
      el('p', 'rw-footnote', 'Порции указаны по сырому съедобному весу. Крупы взвешивай сухими. Время блюд с готовым мясом указано после заготовки.'));
    return section;
  }
  function cookedPortions(group) {
    const chicken = group.grams.chicken;
    const portions = group.portions.filter(portion => portion.grams.chicken > 0), input = el('input');
    input.type = 'number';
    input.inputMode = 'decimal';
    input.min = '0.1';
    input.step = 'any';
    input.placeholder = 'Например, ' + Math.round(chicken * 0.75);
    const values = [], rows = el('ul', 'rw-cooked-list');
    portions.forEach(portion => {
      const output = el('output', '', '—');
      values.push(output);
      rows.append(el('li', '', el('span', '', 'День ' + (portion.day + 1) + ' · ' + labels[portion.slot],
        el('small', '', portion.name + ' · ' + weight(portion.grams.chicken) + ' сырого филе')), output));
    });
    input.addEventListener('input', () => {
      const cooked = input.valueAsNumber;
      values.forEach((output, i) => {
        output.value = input.validity.valid && cooked > 0 ? '≈ ' + weight(Math.round(cooked * portions[i].grams.chicken / chicken)) : '—';
      });
    });
    return details('Разделить готовое филе по весу', 'cooked-' + group.firstDay,
      el('p', 'rw-muted', 'Взвесь готовое мясо без бульона. Доля каждой порции соответствует её доле в сырой партии.'),
      el('label', 'rw-field', 'Готовое филе из этой партии, г', input), rows);
  }
  function prepView(c, current) {
    const section = el('section', 'rw-content', el('h2', '', 'Заготовки на неделю'));
    const storage = details('Как хранить заготовки', 'prep-storage');
    if (current.prep.slice(1).some(group => group.grams.chicken > 0)) {
      storage.append(el('p', '', 'В день покупки раздели сырое филе на партии. То, что понадобится на дни 4–7, заморозь. Накануне готовки переложи следующую партию в холодильник.'));
    }
    storage.append(el('p', '', 'Готовые блюда разложи по неглубоким контейнерам и поставь в холодильник при температуре до 4 °C в течение двух часов. Разогревай только нужную порцию.'));
    section.append(storage);
    for (const group of current.prep) {
      const title = 'Дни ' + (group.firstDay + 1) + '–' + (group.lastDay + 1);
      const article = el('article', 'rw-batch', el('div', 'rw-section-head',
        el('h3', '', title), el('span', 'rw-muted', range(c.date, group.firstDay, group.lastDay))));
      if (group.grams.chicken) {
        article.append(el('p', 'rw-batch-quantity', weight(group.grams.chicken) + ' сырого филе'));
        if (group.chickenMethod) article.append(el('p', '', group.chickenMethod));
      }
      for (const [id, amount] of Object.entries(group.grams)) {
        const product = food().products[id];
        const method = product.batchMethod || batchMethods[id];
        if (!method) continue;
        article.append(el('p', 'rw-batch-quantity', (product.shortName || product.name) + ' · ' + weight(amount)),
          el('p', '', method));
      }
      article.append(details('Продукты на эти дни', 'batch-ingredients-' + group.firstDay, ingredients(group.grams)));
      const portions = el('div', 'rw-portions');
      for (const portion of group.portions) {
        portions.append(el('div', '', el('span', 'rw-muted', 'День ' + (portion.day + 1) + ' · ' + labels[portion.slot]),
          el('h4', '', portion.name), ingredients(portion.grams), el('p', 'rw-muted', portion.method)));
      }
      article.append(details('Порции по приёмам пищи', 'batch-portions-' + group.firstDay, portions));
      if (group.grams.chicken) article.append(cookedPortions(group));
      section.append(article);
    }
    return section;
  }
  function cartView(c, current) {
    const cart = current.basket, section = el('section', 'rw-content', el('h2', '', 'Корзина на семь дней'));
    const totals = el('dl', 'rw-totals');
    for (const [name, value] of [['Продукты', cart.subtotalKop], ['Доставка и сервисный сбор', cart.feesKop], ['Итого', cart.totalKop]]) {
      totals.append(el('div', '', el('dt', '', name), el('dd', '', money(value))));
    }
    section.append(totals, link('Передать корзину в доставку', c.cartUrl(), 'rw-primary'),
      el('p', 'rw-footnote', 'В исходном заказе от ' + dateText(dateAt(food().checkedAt), {day:'numeric', month:'long', year:'numeric'}) +
        ' доставка стоила 19 ₽, сервисный сбор — 99 ₽. Итог зависит от цен и веса при сборке.'));
    const list = el('div', 'rw-products');
    for (const line of cart.lines) {
      const product = food().products[line.id], status = line.estimated ? 'Оценка цены' : 'Цена из корзины';
      const pack = line.id === 'egg' ? '10 шт.' : weight(product.unitGrams);
      const meta = product.weighed ? 'Весовой товар' : line.units + ' уп. × ' + pack;
      const gross = line.id === 'egg' ? line.units * 10 + ' шт.' : weight(line.boughtGrams);
      const remainder = line.id === 'egg' ? ' · Остаток без скорлупы ≈ ' + weight(line.edibleLeftGrams) : ' · Разница ' + weight(line.leftGrams);
      const item = el('article', 'rw-product', el('div', 'rw-product-head', el('h3', '', line.name), el('strong', '', money(line.costKop))),
        el('p', 'rw-muted', status + ' · ' + meta),
        el('p', '', 'Купить ' + gross + ' · В меню ' + weight(line.grams) + remainder));
      const offer = product.quantityOffer;
      if (offer && line.units >= offer.minUnits) {
        item.append(el('p', 'rw-offer', 'Скидка от ' + offer.minUnits + ' уп. · ' + money(offer.unitKop) + ' за упаковку'));
      }
      const checked = product.sourceDate ? ' · ' + dateText(dateAt(product.sourceDate), {day:'numeric', month:'long', year:'numeric'}) : '';
      const sources = el('div', 'rw-sources', el('p', '', product.source + checked));
      if (product.nutritionSource) sources.append(el('p', '', 'КБЖУ · ' + product.nutritionSource));
      for (const [caption, url] of [['Источник цены', product.sourceUrl], ['Источник КБЖУ', product.nutritionUrl]]) {
        if (!/^https:\/\//i.test(url || '')) continue;
        const a = link(caption, url, 'rw-link');
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        sources.append(a);
      }
      item.append(details('Данные продукта', 'source-' + line.id, sources));
      list.append(item);
    }
    section.append(list, el('p', 'rw-footnote', 'Для овощей и фруктов разница между покупкой и порциями включает очистки и сердцевины.'));
    return section;
  }
  function summary(host, c, current) {
    const cart = current.basket, estimated = cart.lines.some(line => line.estimated);
    const shareNote = el('div', 'rw-share-note');
    shareNote.setAttribute('role', 'status');
    const share = button('Поделиться неделей', 'rw-link', async () => {
      const shared = await c.share();
      shareNote.replaceChildren();
      if (shared.copied) {
        shareNote.append('Ссылка на неделю скопирована.');
      } else {
        const input = el('input');
        input.type = 'url';
        input.readOnly = true;
        input.value = shared.url || shared;
        shareNote.append(el('label', 'rw-field', 'Скопируй ссылку на неделю', input));
        input.focus();
        input.select();
      }
    }, 'share');
    const varied = c.week.base !== 'varied';
    const preset = button(varied ? 'Разнообразить неделю' : 'Вернуть исходное меню', 'rw-primary',
      () => presetDialog(host, c, current, varied ? 'varied' : 'original'), 'preset');
    const info = el('div', 'rw-hero-copy',
      el('div', 'rw-breadcrumb', link('Анкета', c.quizUrl, 'rw-link'), el('span', '', '/'), el('span', '', 'Моя неделя')),
      el('h1', '', 'Меню на неделю'), dateNavigator(c),
      el('p', 'rw-muted', 'Пятёрочка · 1 человек · до 1 500 ккал и от 160 г белка в день'));
    const total = button('', 'rw-budget', () => c.setTab('cart'), 'budget');
    total.append(el('span', '', 'Корзина на неделю'), el('strong', '', money(cart.totalKop)), el('span', '', 'из 2 800 ₽'),
      el('small', '', (estimated ? 'Есть расчётные цены' : 'Цены исходной корзины') + ' · с доставкой и сбором'));
    return el('div', 'rw-summary', el('div', 'rw-hero', info, total), el('div', 'rw-actions', preset, share), shareNote);
  }
  function mount(host, c) {
    const open = new Set(Array.from(host.querySelectorAll('details[open][data-detail]'), node => node.dataset.detail));
    const focus = host.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    const current = model().evaluate(c.week), nav = el('nav', 'rw-tabs');
    nav.setAttribute('aria-label', 'Разделы недели');
    for (const [key, name] of Object.entries(tabs)) {
      const b = button(name, '', () => {
        if (key === c.tab) return;
        const scrolled = nav.getBoundingClientRect().top <= 1;
        c.setTab(key);
        if (scrolled) host.querySelector('.rw-tabs').nextElementSibling.scrollIntoView({block:'start'});
      }, 'tab-' + key);
      b.setAttribute('aria-pressed', String(key === c.tab));
      nav.append(b);
    }
    const content = c.tab === 'prep' ? prepView(c, current) : c.tab === 'cart' ? cartView(c, current) : menuView(host, c, current);
    host.replaceChildren(summary(host, c, current), nav, content);
    host.querySelectorAll('details[data-detail]').forEach(entry => { if (open.has(entry.dataset.detail)) entry.open = true; });
    if (focus) host.querySelector('[data-focus="' + CSS.escape(focus) + '"]')?.focus({preventScroll: true});
  }
  root.ReceiptWeekView = {mount};
})(globalThis);
