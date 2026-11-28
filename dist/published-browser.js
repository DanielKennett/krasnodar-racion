(function () {
  'use strict';

  const mealNames = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
  const slots = Object.keys(mealNames);
  const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const dateFormat = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const plurals = new Intl.PluralRules('ru-RU');
  const grams = value => number.format(value) + ' г';
  const rubles = kop => number.format(kop / 100) + ' ₽';
  const normalized = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/[^а-яa-z0-9]+/giu, ' ').trim();

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function select(id, options) {
    const input = node('select');
    input.id = id;
    for (const [value, text] of options) input.add(new Option(text, value));
    return input;
  }

  function labelled(text, input, className) {
    const label = node('label', className);
    label.append(node('span', '', text), input);
    return label;
  }

  function link(url, title) {
    const anchor = node('a', 'pub-source', title);
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }

  function listIngredients(values) {
    const list = node('ul', 'catalog-ingredients');
    for (const [name, amount] of values) {
      const item = node('li');
      item.append(node('span', '', name), node('span', '', amount));
      list.append(item);
    }
    return list;
  }

  function nutrition(values) {
    return number.format(values[0]) + ' ккал · Б ' + grams(values[1]) + ' · Ж ' + grams(values[2]) + ' · У ' + grams(values[3]);
  }

  function ratingText(rating) {
    const word = { one: 'оценка', few: 'оценки', many: 'оценок' }[plurals.select(rating.count)] || 'оценок';
    return number.format(rating.value) + ' из ' + rating.scale + ' · ' + rating.count + ' ' + word;
  }

  function portionInfo(weights, products) {
    let costKop = 0;
    const nutrients = [0, 0, 0, 0];
    const ingredients = [];
    for (const [key, weight] of Object.entries(weights)) {
      const p = products[key];
      ingredients.push([p.shortName || p.name, grams(weight)]);
      costKop += weight * p.priceKop / (p.unitGrams * p.yieldRate);
      p.nutrients.forEach((value, i) => { nutrients[i] += value * weight / 100; });
    }
    return { ingredients, nutrients, costKop };
  }

  function recipeCard(r, planned, products, preview, coldWeek) {
    const card = node('details', 'catalog-card pub-card');
    card.dataset.recipe = r.id;
    const summary = node('summary');
    const heading = node('span', 'catalog-card-heading');
    const time = r.minutes + (r.waitUnspecified ? ' мин работы + выдержка' : ' мин');
    const attribution = r.publisher ? r.author + ' · ' + r.publisher : 'Подача готовых продуктов';
    const facts = [time];
    if (r.noCook || r.coldReady) facts.push('без нагрева');
    if (r.rating) facts.push(ratingText(r.rating));
    heading.append(node('span', 'catalog-meta', [mealNames[r.slot], attribution].join(' · ')),
      node('strong', 'catalog-name', r.name), node('span', 'catalog-facts', facts.join(' · ')));
    const arrow = node('span', 'catalog-arrow');
    arrow.setAttribute('aria-hidden', 'true');
    summary.append(window.FoodIcons.element(r,'catalog-thumb food-category-icon'),heading, arrow);
    card.append(summary);
    card.addEventListener('toggle', () => {
      if (!card.open || card.children.length > 1) return;
      const body = node('div', 'catalog-recipe-body pub-body');
      if (r.publisher) {
        body.append(link(r.url, r.author + ' · ' + r.publisher));
        body.append(node('h4', '', 'Ингредиенты на ' + r.yieldText), listIngredients(r.ingredients));
      }
      if (planned) {
        const portion = portionInfo(planned.grams, products);
        body.append(node('h4', '', 'Порция в меню'), listIngredients(portion.ingredients));
        if (r.note) body.append(node('p', 'pub-detail', r.note));
        body.append(node('p', 'pub-macros', nutrition(portion.nutrients)),
          node('p', 'pub-detail', '≈ ' + rubles(portion.costKop) + ' за продукты в порции. Проверка недели учитывает целые упаковки и сборы.'));
      }
      body.append(node('h4', '', r.publisher ? 'Приготовление' : 'Как подать'), node('p', 'pub-method', r.method));
      if (r.timeNote) body.append(node('p', 'pub-detail', r.timeNote));
      const equipment = r.tools ? r.tools.join(', ') : r.tool;
      if (equipment) body.append(node('p', 'pub-detail', 'Инвентарь · ' + equipment));
      if (!planned) {
        if (r.note) body.append(node('p', 'pub-detail', r.note));
        body.append(node('p', 'pub-detail', 'Для этого рецепта ещё нет расчёта порции по товарам корзины. Поэтому цена и проверка замены недоступны.'));
      }
      if (coldWeek && !r.noCook && !r.coldReady) {
        body.append(node('p', 'pub-detail', 'Для этого блюда нужен нагрев. В выбранную неделю можно добавить блюда без готовки.'));
      } else if (planned) {
        const action = node('button', 'pub-action', 'Проверить замену');
        action.type = 'button';
        action.dataset.preview = r.id;
        action.addEventListener('click', () => preview(r.id));
        body.append(action);
      }
      card.append(body);
    });
    return card;
  }

  function productCard(id, p, showDishes) {
    const card = node('details', 'catalog-card pub-product');
    card.dataset.product = id;
    const summary = node('summary');
    const heading = node('span', 'catalog-card-heading');
    heading.append(node('span', 'catalog-meta', p.category), node('strong', 'catalog-name', p.name),
      node('span', 'catalog-facts', (p.estimated ? '≈ ' : '') + rubles(p.priceKop) + ' за ' + grams(p.unitGrams)));
    const arrow = node('span', 'catalog-arrow');
    arrow.setAttribute('aria-hidden', 'true');
    summary.append(window.FoodIcons.element(p,'catalog-thumb food-category-icon'),heading, arrow);
    const body = node('div', 'catalog-recipe-body pub-body');
    if (p.servingNote) body.append(node('p', 'pub-method', p.servingNote));
    if (p.suggestedGrams) body.append(node('p','pub-macros','Порция ' + grams(p.suggestedGrams) + ' · ' +
      nutrition(p.nutrients.map(value => value * p.suggestedGrams / 100))));
    body.append(node('p', 'pub-detail', 'На 100 г · ' + nutrition(p.nutrients)));
    if (!p.weighed && p.unitGrams !== 100) {
      const pack = p.nutrients.map(value => value * p.unitGrams * p.yieldRate / 100);
      body.append(node('p','pub-macros','Упаковка ' + grams(p.unitGrams) + ' · ' + nutrition(pack)));
    }
    const priceSource = [p.source, p.sourceDate].filter(Boolean).join(' · ');
    if (priceSource) body.append(node('p', 'pub-detail', priceSource));
    if (p.sourceUrl) body.append(link(p.sourceUrl, p.nutritionUrl === p.sourceUrl ? 'Карточка с ценой и КБЖУ' : 'Источник цены'));
    if (p.nutritionUrl && p.nutritionUrl !== p.sourceUrl) body.append(link(p.nutritionUrl, 'Источник КБЖУ'));
    if (p.drainedSourceUrl) body.append(link(p.drainedSourceUrl, 'Масса без заливки'));
    if (p.nutritionSource) body.append(node('p', 'pub-detail', p.nutritionSource));
    if (showDishes) {
      const action = node('button','pub-action','Найти блюда с этим продуктом');
      action.type = 'button';
      action.addEventListener('click', () => showDishes(id));
      body.append(action);
    }
    card.append(summary, body);
    return card;
  }

  function openStore(catalog, trigger) {
    const store = document.getElementById('ready-food');
    const scroller = catalog.querySelector('.catalog-scroll');
    const position = scroller.scrollTop;
    const origin = location.pathname + location.search;
    const returnHash = ['', '#recipes', '#published', '#cold'].includes(location.hash) ? '#cold' : location.hash;
    let choosingBranch = false;
    function trackBranchChoice(event) {
      if (event.target.closest('[data-ready-action="choose"]')) choosingBranch = true;
    }
    store.addEventListener('click', trackBranchChoice, true);
    store.addEventListener('close', () => {
      store.removeEventListener('click', trackBranchChoice, true);
      if (choosingBranch || origin !== location.pathname + location.search || !trigger.isConnected ||
          document.querySelector('dialog[open]')) return;
      history.replaceState(history.state, '', origin + returnHash);
      catalog.showModal();
      scroller.scrollTop = position;
      trigger.focus({ preventScroll: true });
    }, { once: true });
    catalog.close();
    window.ReadyFood.open(trigger);
  }

  function branchShelf(pane, queryTokens) {
    const retail = window.RetailShop;
    if (!retail || (typeof state !== 'undefined' && retail.current(state))) return;
    const branch = retail.stores['Магнит'];
    const details = node('details', 'catalog-card pub-branch');
    details.id = 'pub-branch-stock';
    details.dataset.branch = branch.branch;
    const heading = node('span', 'catalog-card-heading');
    const count = node('span', 'catalog-facts', 'Загружаем снимок витрины…');
    heading.append(node('strong', 'catalog-name', branch.label + ' · готовые холодные блюда'), node('span', 'catalog-meta', branch.address), count);
    const summary = node('summary');
    const arrow = node('span', 'catalog-arrow');
    arrow.setAttribute('aria-hidden', 'true');
    summary.append(heading, arrow);
    const body = node('div', 'catalog-recipe-body pub-body');
    const provenance = node('p', 'pub-detail');
    const list = node('ul', 'pub-branch-list');
    const more = node('button', 'pub-more');
    more.type = 'button';
    more.hidden = true;
    const source = link(branch.url, 'Витрина этого «Магнита»');
    body.append(provenance, list, more, source);
    details.append(summary, body);
    pane.append(details);
    let rows, showAll = false;
    function render(tokens, searchChanged = false) {
      if (!rows) return;
      const matches = rows.filter(p => tokens.every(t => normalized(p.name).includes(t)));
      if (searchChanged) {
        showAll = false;
        details.open = Boolean(tokens.length && matches.length);
      }
      count.textContent = tokens.length ? 'По запросу · ' + matches.length : 'В наличии по снимку · ' + rows.length;
      const visible = showAll ? matches : matches.slice(0, 4);
      list.replaceChildren(...visible.map(p => {
        const li = node('li', 'pub-branch-row');
        li.dataset.sku = p.id;
        const namedWeight = p.name.match(/(\d+)\s*г(?:\s|$)/iu);
        const weight = p.unit === 'kg' ? 'за 1 кг · шаг ' + grams(p.stepGrams)
          : namedWeight && Number(namedWeight[1]) !== p.gramsPerPack ? 'за упаковку · уточните вес на этикетке'
          : 'за упаковку · ' + grams(p.gramsPerPack);
        const officialUrl = /^https:\/\/(?:www\.)?magnit\.ru\//i.test(p.url) ? p.url : source.href;
        li.append(link(officialUrl, p.name), node('span', 'catalog-facts', rubles(p.priceKop) + ' ' + weight));
        return li;
      }));
      if (!matches.length) list.append(node('li', 'pub-detail', tokens.length ? 'Таких блюд в снимке филиала нет.' : 'Блюд с подтверждённой ценой и остатком в снимке нет.'));
      more.hidden = matches.length <= 4;
      more.setAttribute('aria-expanded', String(showAll));
      more.textContent = showAll ? 'Свернуть список' : 'Все блюда филиала (' + matches.length + ')';
    }
    more.addEventListener('click', () => { showAll = !showAll; render(queryTokens()); });
    retail.catalog({ stores: ['Магнит'], retailBranch: branch.branch }).then(data => {
      if (data.offline && !data.products.length && !data.checkedAt && !data.referenceCheckedAt) {
        count.textContent = 'Снимок сейчас недоступен';
        provenance.textContent = 'Проверить ассортимент можно на витрине филиала.';
        return;
      }
      const ready = new Set(['ready', 'Готовая еда', 'Готовые блюда']);
      const hints = new Set((data.productHints || []).filter(p => ready.has(p.category)).map(p => String(p.id)));
      const coldDishes = /^(салат|сэндвич|сандвич|онигири|кимчи|морская капуста|баклажаны по-корейски|морковь по-корейски)/iu;
      rows = data.products.filter(p => (ready.has(p.category) || hints.has(String(p.id))) &&
        coldDishes.test(p.name) && !/заморож|разогре|т[её]плый|горячий/iu.test(p.name) &&
        p.available === true && !p.manual && retail.usable(p));
      const stamp = data.checkedAt || data.lastRefreshAt || data.referenceCheckedAt;
      const checked = stamp ? new Date(stamp) : null;
      const date = checked && Number.isFinite(checked.getTime()) ? checked.toLocaleString('ru-RU', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow'
      }) + ' мск' : '';
      provenance.textContent = (data.offline ? 'Последний доступный снимок' : 'Снимок филиала') + (date ? ' · ' + date : '') +
        '. Наличие и цена могли измениться. Способ подачи указан на упаковке.';
      if (data.readyUrl && /^https:\/\/(?:www\.)?magnit\.ru\//i.test(data.readyUrl)) source.href = data.readyUrl;
      render(queryTokens(), queryTokens().length > 0);
    }).catch(() => {
      count.textContent = 'Снимок сейчас недоступен';
      provenance.textContent = 'Проверить ассортимент можно на витрине филиала.';
    });
    return tokens => render(tokens, true);
  }

  function open(cold = false) {
    const pane = document.getElementById('published-pane');
    const dialog = document.getElementById('recipe-catalog');
    const food = window.ReceiptWeekFood;
    const ctx = window.ReceiptWeekCatalog.current();
    const sources = food.published.filter(r => !cold || r.noCook === true);
    const sourceIds = new Set(sources.map(r => r.id));
    const ready = cold ? Object.entries(food.recipes)
      .filter(([id, r]) => r.coldReady === true && !sourceIds.has(id))
      .map(([id, r]) => ({ ...r, id })) : [];
    const dishes = [...sources, ...ready].map(r => {
      const planned = food.recipes[r.id];
      const ingredientNames = r.ingredients?.map(([name]) => name) || [];
      for (const key of Object.keys(planned?.grams || {})) {
        const product = food.products[key];
        ingredientNames.push(product.name, product.shortName);
      }
      return { r, planned, text: normalized([r.name, r.author, r.publisher, ...ingredientNames].filter(Boolean).join(' ')) };
    });
    const products = Object.entries(food.products).filter(([, p]) => p.readyToEat === true);
    const search = node('input');
    search.type = 'search';
    search.id = 'pub-query';
    search.autocomplete = 'off';
    search.placeholder = cold ? 'Например, горошек или сосиски' : 'Например, какао или имя автора';
    const searchLabel = labelled(cold ? 'Найти продукт или блюдо' : 'Название, ингредиент или автор', search, 'catalog-controls catalog-search pub-search');
    pane.setAttribute('aria-label', cold ? 'Еда без нагрева' : 'Рецепты с авторами');
    pane.replaceChildren();
    if (cold) {
      const actions = node('div', 'pub-week-actions');
      const coldWeek = node('button', 'pub-action', 'Меню без готовки на 7 дней');
      coldWeek.type = 'button';
      coldWeek.id = 'pub-cold-week';
      coldWeek.addEventListener('click', () => { dialog.close(); window.ReceiptWeekCatalog.selectCold(); });
      const store = node('button', 'pub-more', 'Готовые блюда моего магазина');
      store.type = 'button';
      store.id = 'pub-ready-store';
      store.setAttribute('aria-haspopup', 'dialog');
      store.setAttribute('aria-controls', 'ready-food');
      store.addEventListener('click', () => openStore(dialog, store));
      actions.append(coldWeek, store);
      pane.append(actions);
    }
    pane.append(searchLabel);

    let renderShelf, renderBranch, selectedProduct;
    if (cold) {
      renderBranch = branchShelf(pane, queryTokens);
      const section = node('section', 'pub-shelf');
      const title = node('h3', 'pub-section-title', 'Готовые продукты «Пятёрочки»');
      const categories = Array.from(new Set(products.map(([, p]) => p.category).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ru'));
      const category = select('pub-category', [['', 'Все категории'], ...categories.map(name => [name, name])]);
      if (new URLSearchParams(location.search).get('shelf') === 'sweets') category.value = 'Сладости';
      category.setAttribute('aria-label', 'Категория готовых продуктов');
      const head = node('div', 'pub-section-head');
      head.append(title, category);
      const shelf = node('div', 'pub-products');
      shelf.id = 'pub-products';
      const more = node('button', 'pub-more');
      more.type = 'button';
      more.setAttribute('aria-controls', shelf.id);
      let expanded = false;
      const searchReady = products.map(([id, p]) => ({ id, p, text: normalized([p.name, p.shortName, p.category].join(' ')) }));
      const featured = ['горошек', 'сосиски', 'салат'].map(word => searchReady.find(item => item.text.includes(word))).filter(Boolean);
      const ordered = [...new Set([...featured, ...searchReady])];
      renderShelf = tokens => {
        const matches = ordered.filter(item => (!category.value || item.p.category === category.value) && tokens.every(t => item.text.includes(t)));
        const visible = expanded ? matches : matches.slice(0, 3);
        shelf.replaceChildren(...visible.map(({id,p}) => productCard(id, p,
          dishes.some(({planned}) => planned && Object.hasOwn(planned.grams,id)) ? showDishes : null)));
        if (!matches.length) shelf.append(node('p', 'pub-detail', 'По этим условиям готовых товаров нет.'));
        more.hidden = matches.length <= 3;
        more.setAttribute('aria-expanded', String(expanded));
        more.textContent = expanded ? 'Свернуть полку' : 'Все товары (' + matches.length + ')';
      };
      category.addEventListener('change', () => { expanded = false; renderShelf(queryTokens()); });
      more.addEventListener('click', () => { expanded = !expanded; renderShelf(queryTokens()); });
      section.append(head, shelf, more);
      pane.append(section);
    }

    const controls = node('div', 'catalog-controls pub-controls');
    const fields = node('div', 'catalog-selects pub-selects');
    const meal = select('pub-meal', [['', 'Любой'], ...Object.entries(mealNames)]);
    const minutes = select('pub-time', [['', 'Любое'], ...[5, 10, 15, 30, 60].map(n => [n, 'До ' + n + ' мин']), ['long', 'Больше часа']]);
    const dayOptions = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(ctx.date + 'T12:00:00Z');
      date.setUTCDate(date.getUTCDate() + index);
      return [index, dateFormat.format(date)];
    });
    const day = select('pub-day', dayOptions);
    day.value = String(ctx.day);
    fields.append(labelled('Приём пищи', meal), labelled('Время до подачи', minutes), labelled('День для замены', day));
    const limit = node('input');
    limit.id = 'pub-fit';
    limit.type = 'checkbox';
    const fitLabel = node('label', 'catalog-check pub-fit');
    fitLabel.append(limit, node('span', '', 'Укладываются в лимиты выбранного дня и недели'));
    controls.append(fields, fitLabel);
    const readerFavorites = node('input');
    readerFavorites.type = 'checkbox';
    if (!cold) {
      readerFavorites.id = 'pub-reader-favorites';
      const label = node('label','catalog-check pub-fit');
      label.append(readerFavorites,node('span','','Оценка от 4,5 из 5 · минимум 10 голосов'));
      controls.append(label);
    }
    const head = node('div', 'pub-section-head');
    const count = node('span', 'pub-count');
    count.id = 'pub-count';
    count.setAttribute('role', 'status');
    head.append(node('h3', 'pub-section-title', cold ? 'Блюда без нагрева' : 'Авторские рецепты'), count);
    const list = node('div', 'pub-recipes');
    list.id = 'pub-list';
    pane.append(head, controls, list);
    const cache = new Map();
    function showDishes(id) {
      selectedProduct = id;
      search.value = food.products[id].shortName;
      meal.value = minutes.value = '';
      renderSearch();
      head.tabIndex = -1;
      head.focus({preventScroll:true});
      head.scrollIntoView({block:'start'});
    }
    function fits(id, slot) {
      const key = day.value + '/' + id;
      if (!cache.has(key)) cache.set(key, window.ReceiptWeekModel.preview(ctx.week, Number(day.value), slots.indexOf(slot), id).ok);
      return cache.get(key);
    }
    function queryTokens() { return normalized(search.value).split(' ').filter(Boolean); }
    function preview(id) {
      dialog.close();
      window.ReceiptWeekCatalog.preview(id, Number(day.value));
    }
    function renderRecipes() {
      const tokens = queryTokens();
      const filtered = dishes.filter(({ r, planned, text }) => {
        if (meal.value && r.slot !== meal.value) return false;
        if (readerFavorites.checked && !(r.rating?.count >= 10 && r.rating.value * 5 / r.rating.scale >= 4.5)) return false;
        if (minutes.value === 'long' && !r.waitUnspecified && r.minutes <= 60) return false;
        if (Number(minutes.value) && (r.waitUnspecified || r.minutes > Number(minutes.value))) return false;
        if (selectedProduct ? !planned?.grams[selectedProduct] : !tokens.every(t => text.includes(t))) return false;
        return !limit.checked || (planned && fits(r.id, r.slot));
      });
      count.textContent = filtered.length + ' из ' + dishes.length;
      list.replaceChildren(...filtered.map(({ r, planned }) => recipeCard(r, planned, food.products, preview, ctx.week.base === 'cold')));
      if (!filtered.length) list.append(node('p', 'catalog-empty', 'Подходящих блюд нет. Измените поиск или фильтры.'));
    }
    function renderSearch() {
      if (renderBranch) renderBranch(queryTokens());
      if (renderShelf) renderShelf(queryTokens());
      renderRecipes();
    }
    search.addEventListener('input', () => { selectedProduct = null; renderSearch(); });
    controls.addEventListener('change', renderRecipes);
    renderSearch();
  }

  window.PublishedBrowser = { open };
})();
