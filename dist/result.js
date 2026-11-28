(function () {
  'use strict';

  const dayLabels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const mealNames = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
  const mealLabel = meal => meal.storeTreatKind === 'dessert' && meal.readyProduct?.snackKind !== 'salty' ? 'Десерт' : mealNames[meal.type];
  const nutrients = { protein: 'Белки', fat: 'Жиры', carbs: 'Углеводы' };
  const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const plural = new Intl.PluralRules('ru-RU');
  const priceNote = 'Стоимость рассчитана по весу продуктов в рецептах. Размер упаковки и цены в магазине могут изменить сумму чека.';

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, className, onClick) {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function rubles(value) {
    return number.format(value) + ' ₽';
  }

  function weight(grams) {
    return grams >= 1000 && grams % 10 === 0 ? number.format(grams / 1000) + ' кг' : number.format(grams) + ' г';
  }

  function budgetText(budget) {
    return budget == null || budget === '' ? 'Без ограничения' : rubles(budget);
  }

  function netEstimate(row,inventory) {
    const need = Math.max(0,row.grams - (inventory[row.id] || 0));
    return row.grams ? Math.round(row.cost * 100 * need / row.grams) / 100 : 0;
  }

  function quantity(meal) {
    const form = { one: 'порцию', few: 'порции', many: 'порций', other: 'порции' };
    return 'Ингредиенты на ' + number.format(meal.servings) + ' ' + form[plural.select(meal.servings)];
  }

  function kcalText(day, limit) {
    const cap = day.kcalLimit ?? limit;
    let text = number.format(day.kcal) + ' ккал на взрослого' +
      (cap ? ' при лимите ' + number.format(cap) + ' ккал' : '');
    if (day.isTreatDay && limit && day.kcal > limit) {
      text += ' (на ' + number.format(day.kcal - limit) + ' ккал выше обычного лимита)';
    }
    return text;
  }

  function rangeText(range) {
    const min = range?.min;
    const max = range?.max;
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return min === max ? number.format(min) + ' г' : number.format(min) + '–' + number.format(max) + ' г';
    }
    if (Number.isFinite(min)) return 'от ' + number.format(min) + ' г';
    if (Number.isFinite(max)) return 'до ' + number.format(max) + ' г';
    return '';
  }

  function macroRows(macros, limits) {
    return Object.entries(nutrients)
      .filter(([key]) => Number.isFinite(macros?.[key]))
      .map(([key, name]) => ({
        name, amount: number.format(macros[key]) + ' г', range: rangeText(limits?.[key])
      }));
  }

  function mealNutrition(meal) {
    return macroRows(meal.macros).map(row => row.name + ' ' + row.amount).join(' · ');
  }

  function dayNutrition(rows) {
    const table = element('table', 'macro-table');
    const withRanges = rows.some(row => row.range);
    const head = table.createTHead().insertRow();
    table.createCaption().textContent = 'БЖУ за день на взрослого';
    for (const title of withRanges ? ['Нутриент', 'В меню', 'Твой диапазон'] : ['Нутриент', 'В меню']) {
      const label = element('th', '', title);
      label.scope = 'col';
      head.append(label);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const line = body.insertRow();
      const label = element('th', '', row.name);
      label.scope = 'row';
      line.append(label, element('td', '', row.amount));
      if (withRanges) line.append(element('td', '', row.range || 'Не задан'));
    }
    return table;
  }

  function metric(label, amount) {
    const box = element('div', 'metric');
    box.append(element('span', 'fine', label), element('strong', '', amount));
    return box;
  }

  function addHeading(container, title) {
    const header = element('header', 'result-head');
    const heading = element('h1', '', title);
    heading.tabIndex = -1;
    header.append(heading);
    container.append(header);
    return header;
  }

  function recipeCard(meal, availableEquipment, branchPrices) {
    const card = element('details', 'meal-card');
    const summary = element('summary');
    const meta = element('span', 'meal-meta');
    meta.append(element('span', meal.isTreatMeal ? 'is-treat' : '',
      mealLabel(meal) + (meal.isTreatMeal ? ' · Читмил' : '')));
    if (meal.minutes) meta.append(element('span', 'meal-time', '≈ ' + cookTimeText(meal.minutes)));
    meta.append(element('span', 'meal-energy', number.format(meal.kcal) + ' ккал'));
    summary.append(window.FoodIcons.element(meal),meta, element('strong', '', meal.name));
    const nutrition = mealNutrition(meal);
    if (nutrition) summary.append(element('span', 'meal-macros fine', nutrition));
    const body = element('div', 'recipe-body');
    const tool = MenuPlanner.selectedTool(meal,availableEquipment);
    if (tool) body.append(element('p', 'recipe-tools fine', 'Техника — ' + tool.toLocaleLowerCase('ru')));
    const foods = element('ul');
    for (const item of meal.ingredients) {
      foods.append(element('li', '', item.name + ' — ' + weight(item.grams)));
    }
    if (meal.portionNote) body.append(element('p', 'note', meal.portionNote));
    body.append(element('strong', '', meal.readyProduct ? 'Порция из магазина' : quantity(meal)), foods,
      element('strong', '', meal.readyProduct ? 'О продукте' : 'Как приготовить'));
    const steps = element('ol', 'method-steps');
    for (const instruction of GrillPrep.instructions(meal,tool).split(/(?<=[.!?])\s+(?=[А-ЯЁ])/u)) {
      steps.append(element('li', '', instruction));
    }
    body.append(steps);
    if (!branchPrices) body.append(element('p', 'fine', 'Стоимость блюда ≈ ' + rubles(meal.cost)));
    card.append(summary, body);
    return card;
  }

  function renderDays(panel, result, state, actions) {
    const navigation = element('div', 'days');
    navigation.setAttribute('role', 'group');
    navigation.setAttribute('aria-label', 'Дни недели');
    const details = element('section');
    const dayButtons = [];
    function showDay(index) {
      const day = result.days[index];
      for (const [i, control] of dayButtons.entries()) {
        control.classList.toggle('active', i === index);
        control.setAttribute('aria-pressed', String(i === index));
      }
      const head = element('div', 'day-head');
      const branch = window.RetailShop?.current(state);
      head.append(element('h2', '', day.day));
      if (branch && actions.dessert) head.append(button(day.meals.some(m=>m.isWeekdayDessert) ? 'Изменить десерт или перекус' : 'Десерт или перекус на этот день',
        'result-edit-link',event=>actions.dessert(index,event.currentTarget)));
      if (!branch) head.append(element('span', 'fine', '≈ ' + rubles(day.cost)));
      details.replaceChildren(head, element('p', 'note', kcalText(day, result.kcalLimit)));
      if (day.isTreatDay && !day.meals.some(meal => meal.isTreatMeal)) {
        details.append(button('Выбрать блюдо для читмила', 'result-edit-link', () => actions.edit(9)));
      }
      const rows = macroRows(day.macros, result.macroLimits);
      if (rows.length) details.append(dayNutrition(rows));
      {
        const issues = [];
        if (day.kcalLimit && day.kcal > day.kcalLimit) issues.push('выше лимита на ' + number.format(day.kcal-day.kcalLimit) + ' ккал');
        for (const [key,limits] of Object.entries(result.macroLimits || {})) {
          const value = day.macros[key];
          if (limits.min != null && value < limits.min) issues.push(nutrients[key] + ' ниже минимума на ' + number.format(limits.min-value) + ' г');
          if (limits.max != null && value > limits.max) issues.push(nutrients[key] + ' выше максимума на ' + number.format(value-limits.max) + ' г');
        }
        if (issues.length) details.append(element('p','hint swap-daily-warning','Ограничения дня — ' + issues.join(' · ')));
      }
      const short = (result.macroLimits?.protein?.min || 0) - day.macros.protein;
      if (branch && short > 0.049 && actions.repair) {
        const area = element('div','balance-action');
        area.append(element('strong','','До цели осталось ' + number.format(Math.round(short * 10)/10) + ' г белка'),
          button('Добрать белок','primary',event => actions.repair(index,event.currentTarget)));
        details.append(area);
      }
      if (day.proteinAdjustment) {
        const info = element('div','balance-applied');
        info.tabIndex = -1;
        info.append(element('strong','','Белок добран'), element('p','fine',day.proteinAdjustment.labels.join(' · ')),
          button('Отменить добор','result-edit-link',() => actions.undoRepair(index)));
        details.append(info);
      }
      day.meals.forEach((meal,slot) => {
        const group = element('div','day-meal');
        group.append(recipeCard(meal,state.equipment,branch));
        if (branch && window.MealSwap && !meal.isTreatMeal && !meal.isProteinSnack && !meal.isWeekdayDessert) {
          const replace = button(meal.isReadySwap ? 'Изменить порцию или блюдо' : 'Заменить готовым блюдом',
            'result-edit-link',e => actions.swap(index,slot,e.currentTarget));
          replace.setAttribute('aria-label',replace.textContent + ' · ' + mealNames[meal.type]);
          group.append(replace);
          if (meal.isReadySwap) group.append(button('Вернуть рецепт','result-edit-link',() => actions.restore(index,slot)));
        }
        details.append(group);
      });
    }
    for (const [index, day] of result.days.entries()) {
      const control = button(dayLabels[index], '', () => {
        state.resultDay = index;
        actions.markChanged();
        showDay(index);
      });
      control.setAttribute('aria-label', day.day);
      if (day.isTreatDay) {
        control.classList.add('treat-day');
        control.title = day.day + ' · Читмил';
        control.setAttribute('aria-label', control.title);
      }
      dayButtons.push(control);
      navigation.append(control);
    }
    panel.append(navigation, details);
    const index = Number.isInteger(state.resultDay) && result.days[state.resultDay] ? state.resultDay : 0;
    showDay(index);
  }

  function renderShopping(panel, result, state, actions, refreshDelivery) {
    const inventory = window.PantryLedger ? PantryLedger.amounts(PantryLedger.read(),state) : {};
    const groups = new Map();
    for (const row of result.shopping) {
      if (!groups.has(row.category)) groups.set(row.category, []);
      groups.get(row.category).push(row);
    }
    panel.append(element('h2', 'section-title', 'Продукты на неделю'));
    const count = element('p', 'note');
    count.setAttribute('aria-live', 'polite');
    const bought = new Set(state.resultBought);
    function updateCount() {
      count.textContent = 'Куплено ' + bought.size + ' из ' + result.shopping.length;
    }
    updateCount();
    panel.append(count);
    for (const [category, rows] of groups) {
      panel.append(element('h3', 'section-label', category));
      for (const row of rows) {
        const label = element('label', 'basket-item');
        const check = element('input');
        check.type = 'checkbox';
        check.checked = bought.has(row.id);
        check.addEventListener('change', () => {
          if (check.checked) bought.add(row.id);
          else bought.delete(row.id);
          state.resultBought = [...bought];
          updateCount();
          actions.markChanged();
          refreshDelivery();
        });
        const have = Math.min(row.grams,inventory[row.id] || 0);
        label.append(check, element('span', '', row.name + ' · ' + weight(row.grams) +
          (have ? ' · дома ' + weight(have) + ' · докупить ' + weight(Math.max(0,row.grams-have)) : '')));
        if (!window.RetailShop?.current(state)) label.append(element('b', '', '≈ ' + rubles(netEstimate(row,inventory))));
        panel.append(label);
      }
    }
  }

  async function downloadPlan(result, state) {
    const branch = window.RetailShop?.current(state);
    const inventory = PantryLedger.amounts(PantryLedger.read(),state);
    const lines = ['РАЦИОН КУБАНИ', 'Меню и покупки на неделю', ''];
    if (state.weekStart) lines.push(PantryLedger.weekLabel(state.weekStart));
    if (state.stores?.length) lines.push('Магазин — ' + state.stores.join(', '));
    lines.push('Бюджет на неделю — ' + budgetText(state.budget),
      ...(branch ? [] : ['Стоимость продуктов по рецептам ≈ ' + rubles(result.totalCost), priceNote]),
      result.kcalLimit ? 'Дневной лимит на взрослого — ' + number.format(result.kcalLimit) + ' ккал' : 'Дневной лимит калорий выключен.',
      'Калорийность и БЖУ указаны для одного взрослого. Вес ингредиентов рассчитан на всех, кто ест блюдо.');
    for (const day of result.days) {
      lines.push('', day.day.toLocaleUpperCase('ru') + (day.isTreatDay ? ' · ЧИТМИЛ' : ''), kcalText(day, result.kcalLimit) + (branch ? '' : ' · ≈ ' + rubles(day.cost)));
      for (const row of macroRows(day.macros, result.macroLimits)) {
        lines.push(row.name + ' — ' + row.amount + (row.range ? ' (твой диапазон — ' + row.range + ')' : ''));
      }
      for (const meal of day.meals) {
        lines.push('', mealLabel(meal) + (meal.isTreatMeal ? ' · Читмил' : '') + ' — ' + meal.name,
          number.format(meal.kcal) + ' ккал на взрослого' + (branch ? '' : ' · ≈ ' + rubles(meal.cost) + ' за блюдо'));
        if (meal.minutes) lines.push('Приготовление ≈ ' + cookTimeText(meal.minutes));
        if (meal.portionNote) lines.push(meal.portionNote);
        const nutrition = mealNutrition(meal);
        if (nutrition) lines.push(nutrition);
        lines.push(quantity(meal));
        for (const row of meal.ingredients) lines.push('  • ' + row.name + ' — ' + weight(row.grams));
        const tool=MenuPlanner.selectedTool(meal,state.equipment);
        if (tool) lines.push('Техника — '+tool);
        lines.push(GrillPrep.instructions(meal,tool));
      }
    }
    lines.push(...(window.GrillPrep?.exportLines(result.days,state) || []), '', 'ПОКУПКИ НА НЕДЕЛЮ');
    const bought = new Set(state.resultBought);
    for (const item of result.shopping) {
      const have = Math.min(inventory[item.id] || 0,item.grams);
      lines.push((bought.has(item.id) ? '[✓] ' : '[ ] ') + item.name + ' — ' + weight(item.grams) +
        (have ? ' · из запасов ' + weight(have) : '') + (branch ? '' : ' · к покупке ≈ ' + rubles(netEstimate(item,inventory))));
    }
    if (branch) {
      const data = await RetailShop.catalog(state);
      lines.push('', RetailBasket.exportText(data,RetailShop.quote(result.shopping,data.products,RetailShop.extras(state),[],inventory,RetailShop.pricing(state))));
    } else lines.push('К покупке ≈ ' + rubles(result.shopping.reduce((sum,row)=>sum+netEstimate(row,inventory),0)));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = element('a');
    anchor.href = url;
    anchor.download = 'Рацион Кубани — меню и покупки.txt';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderUnmatched(container, result, actions, state) {
    const header = addHeading(container, result.status === 'macros' ? 'Какие границы БЖУ изменить?' : 'Уточним настройки меню');
    const hasMinBudget = result.status === 'budget' && Number.isFinite(result.minBudget);
    const message = result.message || (hasMinBudget ? 'Расчётная стоимость недели превышает выбранный бюджет.' : '');
    header.append(element('p', 'intro', message || 'Проверь выбранные параметры и попробуй ещё раз.'));
    if (hasMinBudget) {
      container.append(element('p', 'hint', 'Расчётный бюджет для этого варианта — ' + rubles(result.minBudget) + '.'));
      const budget = Math.ceil(result.minBudget);
      if (budget <= 1000000) {
        container.append(button('Собрать меню за ' + rubles(budget), 'primary recovery-budget', () => actions.applyBudget(budget)));
      }
    }
    if (result.suggestion?.changes.length) {
      const suggestion = result.suggestion;
      const box = element('section', 'settings-proposal panel');
      box.append(element('h2', 'section-title', 'Вариант на семь дней'));
      const changes = element('ul');
      for (const { key, bound, from, to } of suggestion.changes) {
        changes.append(element('li', '', nutrients[key] + ', ' + (bound === 'min' ? 'минимум' : 'максимум') +
          ' — ' + number.format(from) + ' → ' + number.format(to) + ' г'));
      }
      if (suggestion.budget != null) changes.append(element('li', '', 'Бюджет на неделю — ' + rubles(suggestion.budget)));
      box.append(changes, button('Применить и собрать меню', 'primary', () => actions.applySuggestion(suggestion)));
      container.append(box);
    }
    const controls = element('div', 'result-actions');
    if (actions.saladTargets?.length) actions.showSalads(container);
    else if (result.stockBlocked && actions.recalculate) controls.append(button('Подобрать из доступных продуктов','primary',actions.recalculate));
    for (const {day,label} of result.dessertDays || []) controls.append(button('Изменить десерт или перекус · '+label,'secondary',
      event=>actions.dessert(day,event.currentTarget)));
    const labels = ['Изменить магазины', 'Изменить состав семьи', 'Изменить приёмы пищи', 'Изменить бюджет',
      'Изменить калории и БЖУ', 'Изменить тип питания', 'Изменить оценки блюд', 'Проверить исключения', 'Изменить время и технику',
      'Настроить читмилы и перекусы'];
    const choices = {
      budget: [3, 2],
      calories: [4, 2],
      macros: [4, 2, 8],
      time: [8],
      treat: [9, 4, 8],
      snack: [9, 8, 7],
      filters: [7, 5, 8, 6],
      invalid: []
    };
    const steps = new Set([
      ...(Number.isInteger(result.editStep) && labels[result.editStep] ? [result.editStep] : []),
      ...(choices[result.status] || [])
    ]);
    if (state.includeSnacks || state.treatDaysPerWeek) steps.add(9);
    if (state.minimalCooking || state.maxCookMinutes) steps.add(8);
    for (const step of steps) {
      controls.append(button(labels[step], 'secondary', () => actions.edit(step)));
    }
    controls.append(button('Изменить настройки', 'secondary', () => actions.edit(0)));
    container.append(controls);
  }

  window.renderResult = function renderResult(container, result, state, actions) {
    container.replaceChildren();
    if (!result.ok) {
      renderUnmatched(container, result, actions, state);
      return;
    }

    const signature = JSON.stringify(result.shopping.map(row => [row.id, row.grams]));
    if (state.resultShoppingKey !== signature || !Array.isArray(state.resultBought)) {
      let old = new Map();
      try { old = new Map(JSON.parse(state.resultShoppingKey || '[]')); } catch {}
      const bought = new Set(state.resultBought || []);
      state.resultBought = result.shopping.filter(row => bought.has(row.id) && old.get(row.id) >= row.grams).map(row => row.id);
      state.resultShoppingKey = signature;
      actions.markChanged();
    }
    const header = addHeading(container, 'Моя неделя');
    if (state.weekStart) header.append(element('p','fine week-dates',PantryLedger.weekLabel(state.weekStart)));
    if (actions.notice) header.append(element('p','hint',actions.notice));
    const meals = result.days.flatMap(day => day.meals);
    const current = PantryLedger.dishIds(result), unique = current.length;
    if (actions.previousDishIds?.length) {
      const previous = new Set(actions.previousDishIds);
      const repeated = current.filter(id => previous.has(id)).length;
      header.append(element('p','week-custom','Блюд с прошлой недели — ' + repeated + ' из ' + current.length + '.'));
      if (unique <= 4 && meals.length > unique) {
        header.append(element('p','hint','При текущих настройках меню получилось однообразным. Всего приёмов пищи — ' +
          meals.length + ', разных блюд — ' + unique + '.'));
      }
    }
    const noun = { one: 'блюдо', few: 'блюда', many: 'блюд', other: 'блюда' }[plural.select(unique)];
    const times = meals.map(meal => meal.minutes).filter(Number.isFinite);
    if (times.length) {
      const min = Math.min(...times), max = Math.max(...times);
      const timing = min === max ? cookTimeText(max) :
        max < 60 ? min + '–' + max + ' мин' : cookTimeText(min) + ' – ' + cookTimeText(max);
      header.append(element('p', 'week-overview', unique + ' ' + noun + ' · ' + timing + ' на приготовление одного блюда'));
    }
    if (state.stores?.length) {
      header.append(element('p', 'intro', 'Магазин — ' + state.stores.join(', ')));
    }
    const treatDays = result.days.filter(day => day.isTreatDay);
    if (treatDays.length) {
      header.append(element('p', 'week-custom', 'Читмилы — ' +
        treatDays.map(day => dayLabels[result.days.indexOf(day)].toLocaleLowerCase('ru')).join(', ')));
    }
    if (actions.undoWeek) {
      const note = element('section','balance-week-note'); note.tabIndex=-1;
      note.append(element('strong','','Неделя пересобрана под бюджет'),
        button('Вернуть прежнюю неделю','result-edit-link',actions.undoWeek));
      header.append(note);
    }
    if (result.includeSnacks) header.append(element('p', 'week-custom', 'Ежедневный перекус включён в калории и БЖУ.'));
    header.append(button('Настроить читмилы и перекусы', 'result-edit-link', () => actions.edit(9)));
    const metrics = element('div', 'metrics');
    if (result.macroLimits?.protein?.min > 0) {
      const protein = metric('Цель по белку в день', 'от ' + number.format(result.macroLimits.protein.min) + ' г');
      protein.classList.add('nutrition-goal');
      metrics.append(protein);
    }
    if (result.kcalLimit > 0) {
      const energy = metric('Лимит ккал в день', number.format(result.kcalLimit));
      energy.classList.add('nutrition-goal');
      metrics.append(energy);
    }
    const branch = window.RetailShop?.current(state);
    const basket = element('section','retail-basket panel');
    if (branch) {
      const jump = button('', 'metric basket-jump',() => basket.scrollIntoView({block:'start'}));
      const label = element('span','fine','Покупки на неделю');
      const sum = element('strong','','…');
      jump.append(label,sum); metrics.append(jump);
      actions.onQuote = q => {
        const conditional = window.RetailBasket?.estimatedTotal(q);
        if (q.totalKop == null && conditional != null) {
          label.textContent = 'Если всё будет в наличии'; sum.textContent = rubles(conditional/100); return;
        }
        if (q.totalKop != null && RetailBasket.pendingStock(q)) {
          label.textContent = 'Предварительная сумма'; sum.textContent = '≈ ' + rubles(q.totalKop/100); return;
        }
        label.textContent = q.totalKop == null && q.lines.length ? 'По известным ценам' : 'Покупки на неделю';
        sum.textContent = q.totalKop == null && !q.lines.length ? 'Нет полной суммы' : rubles((q.totalKop ?? q.subtotalKop)/100);
      };
    }
    if (!branch) {
      const inventory = PantryLedger.amounts(PantryLedger.read(),state);
      metrics.append(metric('К покупке по рецептам','≈ ' + rubles(result.shopping.reduce((sum,row)=>sum+netEstimate(row,inventory),0))));
    }
    metrics.append(metric('Твой бюджет', budgetText(state.budget)));
    const delivery = element('div');
    delivery.id = 'delivery-handoff';
    actions.openDelivery = () => {
      const service = delivery.querySelector('select');
      if (service && service.value !== 'eda') {
        service.value = 'eda';
        service.dispatchEvent(new Event('change'));
      }
      delivery.scrollIntoView({block:'start'});
      (delivery.querySelector('[data-alice-task]') || service)?.focus({preventScroll:true});
    };
    function refreshDelivery() {
      window.DeliveryHandoff?.render(delivery, result.shopping, state, result.days);
      if (branch) window.RetailBasket?.render(basket,result,state,actions);
    }
    const nav = element('div', 'tabs');
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Разделы результата');
    const panel = element('div');
    const sections = [['menu', 'Меню'], ['shopping', 'Покупки']];
    if (GrillPrep.available(state)) sections.splice(1, 0, ['prep', 'Заготовки']);
    const controls = [];
    function showSection(tab) {
      for (const [control, key] of controls) {
        control.classList.toggle('active', key === tab);
        control.setAttribute('aria-pressed', String(key === tab));
      }
      panel.replaceChildren();
      if (tab === 'shopping') {
        renderShopping(panel, result, state, actions, refreshDelivery);
        panel.prepend(delivery);
      }
      else if (tab === 'prep') GrillPrep.render(panel, result.days, state, actions.markChanged);
      else renderDays(panel, result, state, actions);
      if (tab !== 'shopping' && !delivery.isConnected) footer.before(delivery);
    }
    for (const [key, title] of sections) {
      const control = button(title, '', () => {
        state.resultTab = key;
        actions.markChanged();
        showSection(key);
      });
      nav.append(control);
      controls.push([control, key]);
    }
    const footer = element('div', 'result-actions');
    footer.append(button('Скачать меню и покупки', 'secondary', () => downloadPlan(result, state)),
      button('Изменить время и технику', 'secondary', () => actions.edit(8)),
      button('Изменить калории и БЖУ', 'secondary', () => actions.edit(4)),
      button('Изменить настройки', 'secondary', () => actions.edit(0)));
    container.append(metrics, nav, panel, ...(branch ? [basket] : [PantryView.controls(state,result,null)]), delivery);
    if (window.StockWatch) container.append(StockWatch.feed());
    if (!branch) container.append(element('p', 'note', priceNote));
    container.append(footer);
    if (window.currentRetailRefresh) window.removeEventListener('retail-shopping-change',window.currentRetailRefresh);
    window.currentRetailRefresh = () => { if (basket.isConnected) refreshDelivery(); };
    if (branch) window.addEventListener('retail-shopping-change',window.currentRetailRefresh);
    refreshDelivery();
    showSection(sections.some(([key]) => key === state.resultTab) ? state.resultTab : 'menu');
  };
}());
