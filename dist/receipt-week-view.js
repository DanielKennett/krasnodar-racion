(function (root) {
  'use strict';
  const labels = ['Завтрак', 'Обед', 'Ужин', 'Перекус'];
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
    return cart.lines.some(line => line.estimated)
      ? 'Расчёт по корзине и публичным витринам. Цена и наличие в Яндекс Еде зависят от адреса доставки.'
      : 'Цены из исходной корзины.';
  }
  function presetDialog(host, c, current, base, useHistory = false) {
    const candidate = useHistory || (base === 'cold' && c.previous)
      ? model().nextWeek(base,c.previous.ids,c.previous.products) : model().create(base);
    if (candidate && c.week.checkoutPacks && model().evaluate(candidate).basket?.lines.every(l=>root.FiveCheckoutProducts.skus[l.id]))
      Object.assign(candidate,{checkoutPacks:true,feesKop:c.week.feesKop ?? 12800});
    const preview = model().evaluate(candidate);
    const varied = base === 'varied';
    const cold = base === 'cold';
    const {body, dialog} = makeDialog(host, useHistory ? 'Подбор с учётом прошлой недели' : cold ? 'Неделя без готовки' : varied ? 'Разнообразить неделю' : 'Вернуть исходное меню', useHistory ? 'history-replan' : cold ? 'cold-mode' : 'preset');
    if (!preview.basket) {
      body.append(el('p','rw-message','Для этих условий подобрать новое меню не удалось.'));
      dialog.showModal();
      return;
    }
    body.append(el('p', '', 'Выбранный вариант заменит меню на все семь дней.'), priceComparison(current.basket.totalKop, preview.basket.totalKop),
      el('p', 'rw-footnote', priceOrigin(preview.basket)));
    if (c.week.checkoutPacks && !candidate.checkoutPacks) body.append(el('p','rw-footnote','Часть продуктов этого меню пока доступна только в списке покупок.'));
    const list = el('div', 'rw-preview-days');
    preview.days.forEach((day, i) => {
      const title = el('summary', '', el('strong', '', 'День ' + (i + 1)), ' · ', dateText(dateAt(c.date, i), {day: 'numeric', month: 'short'}));
      const row = el('details', 'rw-preview-day', title, el('ul', '', ...day.meals.map((meal, slot) => el('li', '', labels[slot] + ' · ' + meal.name))));
      if (i === c.day) row.open = true;
      list.append(row);
    });
    body.append(el('h3', '', cold ? 'Что открыть и подать' : 'Что приготовить'), list, el('h3', '', 'КБЖУ по дням'), weekTable(preview.days, c.date));
    if (useHistory && c.previous.ids.length) body.append(el('p','rw-footnote',overlapText(candidate,c.previous)));
    const confirm = button(base === 'original' && !useHistory ? 'Вернуть меню из корзины' : 'Применить на семь дней', 'rw-primary', () => {
      dialog.close();
      c.setWeek(candidate);
    });
    confirm.disabled = !preview.ok;
    if (!preview.ok) body.append(el('p', 'rw-message', preview.reason));
    body.append(confirm);
    if (cold) {
      body.append(button('Подобрать один приём пищи в текущий бюджет','rw-link',() => {
        dialog.close();
        history.replaceState(history.state,'',location.pathname + location.search + '#cold');
        window.dispatchEvent(new Event('hashchange'));
        const fit = document.getElementById('pub-fit');
        if (fit && !fit.checked) fit.click();
      }),button('Оставить текущую неделю','rw-link',() => dialog.close()));
    }
    dialog.showModal();
  }
  function overlapText(week, previous) {
    const meals = week.slots.flat();
    const repeats = meals.filter(id => previous.ids.includes(id)).length;
    if (previous.source === 'basket') return 'Совпадений с отмеченными блюдами прошлой корзины — ' + repeats + ' из ' + meals.length + '.';
    return repeats ? 'Приёмов пищи с блюдом прошлой недели — ' + repeats + ' из ' + meals.length + '.' :
      'Все ' + meals.length + ' приёмов пищи — без повторов блюд прошлой недели.';
  }
  function editBasketDishes(c) {
    const editor = el('details','rw-details',el('summary','','Уточнить блюда из прошлой корзины'));
    const search = el('input');
    search.type = 'search';
    const choices = el('div','rw-past-choices');
    const selected = new Set(c.previous.ids);
    const normalize = s => s.toLocaleLowerCase('ru').replaceAll('ё','е');
    const recipes = Object.entries(food().recipes).sort((a,b) => a[1].name.localeCompare(b[1].name,'ru'));
    function show() {
      const query = normalize(search.value.trim());
      const matches = recipes.filter(([,r]) => normalize(r.name).includes(query));
      if (!query) matches.sort(([a],[b]) => selected.has(b) - selected.has(a));
      choices.replaceChildren(...matches.slice(0,12).map(([id,r]) => {
        const check = el('input');
        check.type = 'checkbox'; check.checked = selected.has(id);
        check.addEventListener('change',() => {
          if (!check.checked) selected.delete(id);
          else if (selected.size < 28) selected.add(id);
          else { check.checked = false; note.textContent = 'В неделе уже отмечено 28 разных блюд.'; }
        });
        return el('label','catalog-check',check,el('span','',r.name));
      }));
      note.textContent = matches.length > 12 ? 'Показано 12 из ' + matches.length + '. Чтобы найти другое блюдо, введи его название.' :
        matches.length ? '' : 'Таких блюд в каталоге нет.';
    }
    const note = el('p','rw-footnote');
    search.addEventListener('input',show);
    editor.append(el('label','rw-field','Найти блюдо прошлой недели',search),choices,note,
      button('Сохранить блюда в истории','rw-link',() => c.setPreviousDishes([...selected])));
    show();
    return editor;
  }
  function previousWeek(host,c,current) {
    const previous = c.previous;
    const record = details('Прошлая неделя · ' + range(previous.date),'previous-context');
    const slots = c.week.slots.flat();
    record.append(el('p','','В новом меню ' + slots.length + ' приёмов пищи · разных блюд — ' + new Set(slots).size + '.'));
    if (previous.ids.length) {
      const repeats = [...new Set(c.week.slots.flat().filter(id => previous.ids.includes(id)))];
      record.append(el('p','',overlapText(c.week,previous)),
        el('p','rw-muted','Блюда прошлой недели · ' + previous.ids.map(id => food().recipes[id].name).join(', ')));
      if (repeats.length) record.append(el('p','rw-muted','Повторяются · ' + repeats.map(id => food().recipes[id].name).join(', ')));
    } else {
      record.append(el('p','rw-muted','В этой корзине известны только продукты. Отметь блюда, которые ты ел, чтобы учесть их при новом подборе.'));
    }
    if (previous.products.length) {
      const products = previous.products.map((name,i) => previous.grams ? name + ' — ' + weight(previous.grams[i]) : name);
      if (previous.grams) {
        const groups = new Map();
        const names = {curd:'Творог',naturalTunaCan:'Тунец',herringCan:'Сельдь',chicken:'Курица',iwashiCan:'Иваси',
          pinkSalmonCan:'Горбуша',spratCan:'Килька',turkeyHam:'Ветчина из индейки'};
        previous.products.forEach((name,i) => {
          const ids = model().matchingProducts(name);
          if (!ids.length) return;
          const key = ids.join('/');
          if (!groups.has(key)) groups.set(key,{ids,before:0,label:names[ids[0]] || food().products[ids[0]].shortName || name});
          groups.get(key).before += previous.grams[i];
        });
        const compared = [...groups.values()].sort((a,b) => b.before - a.before).slice(0,4);
        if (compared.length) {
          const list = el('ul','rw-ingredients');
          for (const group of compared) {
            const after = current.basket.lines.filter(line => group.ids.includes(line.id)).reduce((sum,line) => sum + line.grams,0);
            list.append(el('li','',group.label + ' · ' + weight(group.before) + ' → ' + weight(after)));
          }
          record.append(el('p','','Вес продуктов по меню — прошлая и новая неделя'),list);
        }
      }
      record.append(el('p','rw-muted',(previous.grams ? 'По порциям на всю прошлую неделю · ' : 'Продукты прошлой недели · ') + products.join(', ')));
    }
    if (previous.source === 'basket') record.append(editBasketDishes(c));
    record.append(button('Подобрать меню с учётом истории','rw-link',
      () => presetDialog(host,c,current,c.week.base,true),'history-replan'));
    return record;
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
  function sourceLine(recipe) {
    const credit = recipe.author === recipe.publisher ? recipe.author : recipe.author + ' · ' + recipe.publisher;
    const a = link(credit, recipe.url, 'rw-link');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return el('p', 'rw-footnote', 'Оригинал — ', a);
  }
  function swapDialog(host, c, current, slot, requestedId) {
    const day = current.days[c.day], meal = day.meals[slot];
    const {body, dialog} = makeDialog(host, slot === 3 ? 'Заменить перекус' : 'Заменить блюдо', 'swap-' + slot);
    const select = el('select'), original = new Set(food().original.flat());
    const candidateIds = [food().varied[c.day][slot], ...Object.keys(food().recipes).sort((a, b) => original.has(a) - original.has(b))];
    const earlier = new Set(c.previous?.ids || []);
    for (const id of [...new Set(candidateIds)].sort((a,b) => earlier.has(a) - earlier.has(b))) {
      const recipe = food().recipes[id];
      if (id === meal.id || recipe.slot !== food().recipes[meal.id].slot || (c.week.base === 'cold' && !recipe.coldReady)) continue;
      if (c.week.checkoutPacks && Object.keys(recipe.grams).some(id => !root.FiveCheckoutProducts.skus[id])) continue;
      const option = el('option', '', recipe.name + (recipe.published ? ' · ' + recipe.author : '') +
        (earlier.has(id) ? ' · было на прошлой неделе' : ''));
      option.value = id;
      select.append(option);
    }
    const changes = el('div', 'rw-swap-preview'), status = el('p', 'rw-footnote', 'Проверяем варианты по КБЖУ и стоимости корзины…');
    status.setAttribute('role', 'status');
    const cache = new Map();
    const options = Array.from(select.options);
    select.replaceChildren();
    select.disabled = true;
    const showAll = el('input');
    showAll.type = 'checkbox';
    showAll.checked = Boolean(requestedId);
    const changeLunch = el('input');
    changeLunch.type = 'checkbox';
    function preview(id) {
      if (!cache.has(id)) cache.set(id, model().preview(c.week, c.day, slot, id,
        {changeLunch:changeLunch.checked,matchPortion:!requestedId}));
      return cache.get(id);
    }
    let result;
    const apply = button('Подтвердить замену', 'rw-primary', () => {
      if (!result?.ok) return;
      dialog.close();
      c.setWeek(result.state);
    });
    const from = model().portionMatch(meal,meal).from;
    body.append(el('p', 'rw-muted', labels[slot] + ' · ' + meal.name + ' · ' + weight(from) +
      (meal.coldReady ? '' : ' ингредиентов')), el('label', 'rw-field', 'Чем заменить', select),
      el('label','catalog-check',showAll,el('span','','Показать все варианты')));
    if (c.week.base === 'cold' && slot === 3) {
      const lunchDay = model().dessertLunchDay(c.week);
      if (lunchDay !== -1) body.append(el('label','catalog-check',changeLunch, el('span','',
        'Если сладкое не помещается в лимиты, предложить другой обед на день ' + (lunchDay + 1) + ' — крабовый салат с килькой и творогом.')));
    }
    body.append(status, changes, apply);
    function update() {
      result = select.value ? preview(select.value) : null;
      apply.disabled = !result?.ok;
      changes.replaceChildren();
      if (!result) return;
      if (!result.ok) changes.append(el('p', 'rw-message', result.reason));
      if (!result.week) return;
      const next = result.week.days[c.day], replacement = next.meals[slot];
      const size = model().portionMatch(meal,replacement);
      changes.append(el('p','','Вес ' + (meal.coldReady && replacement.coldReady ? 'порции' : 'ингредиентов') +
        ' · ' + weight(size.from) + ' → ' + weight(size.to)));
      if (replacement.sweetSku) {
        const product = food().products[replacement.id];
        changes.append(el('p','rw-footnote','Перекус · ' + nutritionLine(replacement.nutrients) +
          ' · упаковка ' + weight(product.unitGrams) + ' ≈ ' + money(product.priceKop)));
      }
      if (replacement.published) {
        changes.append(sourceLine(replacement));
        if (replacement.note) changes.append(el('p','rw-footnote',replacement.note));
      }
      changes.append(el('p', '', 'За день · ' + nutritionLine(next.nutrients)),
        priceComparison(current.basket.totalKop, result.week.basket.totalKop),
        details('Состав новой порции','replacement-ingredients',ingredients(replacement.grams)));
      const others = alteredPortions(result.changes.filter(change => change.day !== c.day || change.slot !== slot));
      if (others.childElementCount) changes.append(el('h3', '', 'Изменятся и другие порции'), others);
    }
    // Evaluate in short batches so a phone can paint the dialog and respond to input.
    let scanned = 0, timer, manuallySelected = !!requestedId;
    function showChoices() {
      const previous = select.value || requestedId;
      const similar = [], other = [], unavailable = [];
      for (const option of options) {
        const trial = preview(option.value);
        if (!trial.ok) { unavailable.push(option); continue; }
        const size = model().portionMatch(meal,trial.week.days[c.day].meals[slot]);
        const suitable = size.similar && size.closeNutrition &&
          trial.changes.every(change => model().portionMatch(change.before,change.after).similar);
        (suitable ? similar : other).push({option,size});
      }
      const compare = (a,b) => earlier.has(a.option.value) - earlier.has(b.option.value) ||
        a.size.difference - b.size.difference || a.size.nutritionGap - b.size.nutritionGap;
      function group(label, entries) {
        const node = el('optgroup');
        node.label = label;
        node.append(...entries);
        return node;
      }
      const groups = [];
      if (similar.length) groups.push(group('Похожая порция',similar.sort(compare).map(row=>row.option)));
      if (showAll.checked && other.length) groups.push(group('Отличаются по весу или питательности',other.sort(compare).map(row=>row.option)));
      if (showAll.checked && unavailable.length) groups.push(group('Вне лимитов',unavailable));
      select.replaceChildren(...groups);
      if (manuallySelected && previous && Array.from(select.options).some(o=>o.value===previous)) select.value = previous;
      select.disabled = !select.options.length;
      status.textContent = similar.length ? 'Вес в пределах ±20%, калории и БЖУ близки к исходной порции.' :
        'Похожей порции в пределах лимитов нет.' + (showAll.checked ? '' : ' Можно посмотреть все варианты.');
      update();
    }
    function classify() {
      if (!dialog.open) return;
      const start = performance.now();
      while (scanned < options.length && performance.now() - start < 15) preview(options[scanned++].value);
      if (scanned < options.length) { timer = setTimeout(classify, 0); return; }
      showChoices();
    }
    select.addEventListener('change', () => { manuallySelected = true; update(); });
    showAll.addEventListener('change', () => { if (scanned === options.length) showChoices(); });
    changeLunch.addEventListener('change', () => {
      clearTimeout(timer);
      cache.clear();
      scanned = 0;
      update();
      classify();
    });
    apply.disabled = true;
    dialog.showModal();
    timer = setTimeout(classify, 0);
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
      const swap = button('Заменить', 'rw-link', () => swapDialog(host, c, current, i), 'swap-' + i);
      swap.setAttribute('aria-label',i === 3 ? 'Заменить перекус' : 'Заменить блюдо');
      const how = details(meal.coldReady ? 'Подача' : 'Рецепт', 'method-' + c.day + '-' + i, el('p', '', meal.method),
        el('p','rw-muted','Инвентарь · '+meal.tool),
        el('p', 'rw-muted', 'На порцию · ' + nutritionLine(meal.nutrients)));
      if (Object.hasOwn(root.ReceiptWeekOriginal.recipes, meal.id)) {
        let serve;
        if (meal.grams.chicken) serve = meal.grams.bread
          ? 'Нарежь готовую грудку. Подай с хлебом и остальными продуктами порции.'
          : 'Соедини порции готовой грудки, овощей и, если есть в составе, каши. Для супа долей воды или бульона и прогрей.';
        else if (meal.grams.oats) serve = 'Возьми порцию готовой каши. Добавь оставшиеся продукты по граммам из карточки.';
        else if (meal.grams.apple) serve = 'Нарежь яблоко и подай свежим с остальными продуктами порции.';
        if (serve) how.prepend(el('p','','Подача из заготовок · ' + serve));
      }
      if (meal.published) {
        if (meal.note) how.append(el('p','rw-footnote',meal.note));
        if (meal.timeNote) how.append(el('p','rw-footnote',meal.timeNote));
        how.append(sourceLine(meal));
      }
      cards.append(el('article', 'rw-meal',
        window.FoodIcons.element(meal),
        el('div', 'rw-meal-meta', el('span', 'rw-slot', labels[i]), el('span', '', meal.minutes + ' мин')),
        el('h3', '', meal.name), ingredients(meal.grams), el('div', 'rw-meal-footer', how, swap)));
    });
    function jumpToDay(i) {
      c.setDay(i);
      host.querySelector('[data-focus="day-' + i + '"]').focus({preventScroll:true});
      host.querySelector('.rw-days').scrollIntoView({block:'start'});
    }
    section.append(cards, details('КБЖУ на всю неделю', 'week-kbju', weekTable(current.days, c.date, jumpToDay)),
      el('p', 'rw-footnote', c.week.base === 'cold' ? 'Вес указан для съедобной части. Подсказки по заливке консервов есть в карточках продуктов.' :
        'Порции указаны по сырому съедобному весу. Крупы взвешивай сухими. Время блюд с готовым мясом указано после заготовки.'));
    return section;
  }
  function cookedPortions(group) {
    const chicken = group.batchGrams.chicken;
    const portions = group.portions.filter(portion => !portion.cookSeparately && portion.grams.chicken > 0), input = el('input');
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
    if (c.week.base === 'cold') {
      const list = el('section','rw-content',el('h2','','Что открыть и подать'),
        el('p','rw-footnote','Открывай упаковки по мере необходимости. После вскрытия ориентируйся на срок и условия хранения на этикетке.'));
      for (const [i,day] of current.days.entries()) {
        const card = details(dateText(dateAt(c.date,i),{weekday:'long',day:'numeric',month:'long'}),'cold-day-'+i);
        day.meals.forEach(meal => card.append(el('h3','',meal.name),ingredients(meal.grams),el('p','',meal.method)));
        list.append(card);
      }
      return list;
    }
    const section = el('section', 'rw-content', el('h2', '', 'Заготовки на неделю'));
    const storage = details('Как хранить заготовки', 'prep-storage');
    if (current.prep.slice(1).some(group => group.grams.chicken > 0)) {
      storage.append(el('p', '', 'В день покупки раздели сырое филе на партии. То, что понадобится на дни 4–7, заморозь. Накануне готовки переложи следующую партию в холодильник.'));
    }
    storage.append(el('p', '', 'Готовые блюда разложи по неглубоким контейнерам и поставь в холодильник при температуре до 4 °C в течение двух часов. Разогревай только нужную порцию.'));
    section.append(el('p','rw-footnote','Три заготовки на неделю. В начале каждой партии приготовь горячие блюда по рецептам на эти дни и сразу раздели по контейнерам. Свежие овощи, салат и сладкое добавляй перед едой.'),storage);
    for (const group of current.prep) {
      const title = 'Дни ' + (group.firstDay + 1) + '–' + (group.lastDay + 1);
      const article = el('article', 'rw-batch', el('div', 'rw-section-head',
        el('h3', '', title), el('span', 'rw-muted', range(c.date, group.firstDay, group.lastDay))));
      if (group.batchGrams.chicken) {
        article.append(el('p', 'rw-batch-quantity', weight(group.batchGrams.chicken) + ' сырого филе'));
        if (group.chickenMethod) article.append(el('p', '', group.chickenMethod));
      }
      if (group.grams.oats && group.portions.every(p => Object.hasOwn(root.ReceiptWeekOriginal.recipes,p.id))) {
        article.append(el('p','rw-batch-quantity','Овсяные хлопья · ' + weight(group.grams.oats)),
          el('p','','Для быстрой подачи свари все хлопья на воде по инструкции на пачке. Для каждой порции возьми такую же долю готовой каши, как доля сухих хлопьев в партии. Сладкие добавки положи при подаче.'),
          el('p','','Лук и морковь для горячих блюд можно потушить одной партией без масла. Морковь для бутербродов оставь свежей.'));
      }
      for (const [id, amount] of Object.entries(group.batchGrams)) {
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
          el('h4', '', portion.name), ingredients(portion.grams),
          ...(portion.cookSeparately ? [el('p','rw-footnote','Приготовь отдельно по авторскому рецепту.')] : []),
          el('p', 'rw-muted', portion.method)));
      }
      article.append(details('Порции по приёмам пищи', 'batch-portions-' + group.firstDay, portions));
      if (group.batchGrams.chicken) article.append(cookedPortions(group));
      section.append(article);
    }
    return section;
  }
  function cartView(c, current) {
    const cart = current.basket, section = el('section', 'rw-content', el('h2', '', 'Корзина на семь дней'));
    const totals = el('dl', 'rw-totals');
    for (const [name, value] of [['Продукты', cart.subtotalKop], ['Доставка и сервисный сбор', cart.feesKop], ['Расчётный итог', cart.totalKop]]) {
      totals.append(el('div', '', el('dt', '', name), el('dd', '', money(value))));
    }
    const delivery = el('section','rw-delivery');
    const handoff = link('Список для доставки', '', 'rw-link');
    function refreshOrder() {
      handoff.href = c.cartUrl();
      if (c.week.checkoutPacks) delivery.replaceChildren();
      else root.DeliveryHandoff.renderCartList(delivery,new URL(handoff.href).hash,true);
    }
    refreshOrder();
    section.append(totals, delivery, handoff,
      el('p', 'rw-footnote', 'В исходном заказе от ' + dateText(dateAt(food().checkedAt), {day:'numeric', month:'long', year:'numeric'}) +
        ' доставка стоила 19 ₽, сервисный сбор — 99 ₽. Итог зависит от цен и веса при сборке.'));
    if (c.week.base === 'cold') {
      const storePanel = root.ReceiptStoreView.view(c, current, {el,button,makeDialog});
      storePanel.addEventListener('store-draft-change',refreshOrder);
      section.append(storePanel);
    }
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
      el('h1', '', c.week.base === 'cold' ? 'Неделя без готовки' : 'Меню на неделю'), dateNavigator(c),
      el('p', 'rw-muted', 'Пятёрочка · цель 1 500 ккал / 160 г белка'));
    const total = button('', 'rw-budget', () => c.setTab('cart'), 'budget');
    total.append(el('span', '', 'Примерно за неделю'), el('strong', '', money(cart.totalKop)), el('span', '', 'из 2 800 ₽'),
      el('small', '', (estimated ? 'Оценка по каталогу' : 'По ценам прошлого заказа') + ' · с доставкой и сбором'));
    const verified = c.week.base !== 'cold' && root.DeliveryHandoff.matchesCheckout(c.date,'Пятёрочка',
      cart.lines.map(line => [line.name,line.boughtGrams]));
    const published = link('Рецепты с авторами', new URL('#published', location.href).href, 'rw-link');
    const cold = c.week.base === 'cold'
      ? link('Готовые продукты',new URL('#cold',location.href).href,'rw-link')
      : button('Без готовки','rw-link',() => presetDialog(host,c,current,'cold'),'cold-mode');
    const options = el('details','rw-options',el('summary','','Настроить неделю'),el('div','rw-options-content',preset,published,share));
    const box = el('div', 'rw-summary', el('div', 'rw-hero', info, total), el('div', 'rw-actions', cold,options), shareNote);
    if (c.week.checkoutPacks || root.HomeBasket?.local) {
      box.querySelector('.rw-actions').prepend(root.HomeBasket.control(c));
    } else if (verified && c.tab !== 'cart') box.querySelector('.rw-actions').prepend(root.DeliveryHandoff.checkoutLink());
    if (c.previous) box.append(previousWeek(host,c,current));
    return box;
  }
  function mount(host, c, requestedId) {
    const open = new Set(Array.from(host.querySelectorAll('details[open][data-detail]'), node => node.dataset.detail));
    const focus = host.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    const current = model().evaluate(c.week), nav = el('nav', 'rw-tabs');
    nav.setAttribute('aria-label', 'Разделы недели');
    for (const [key, name] of Object.entries(tabs)) {
      const b = button(key === 'prep' && c.week.base === 'cold' ? 'Подача' : name, '', () => {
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
    if (requestedId) {
      const slot = ['breakfast','lunch','dinner','snack'].indexOf(food().recipes[requestedId].slot);
      if (c.week.slots[c.day][slot] !== requestedId) swapDialog(host,c,current,slot,requestedId);
      else {
        const method = host.querySelector('[data-detail="method-' + c.day + '-' + slot + '"]');
        method.open = true;
        method.scrollIntoView({block:'center'});
        method.querySelector('summary').focus({preventScroll:true});
      }
    }
  }
  root.ReceiptWeekView = {mount};
})(globalThis);
