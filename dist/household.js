"use strict";
function shops() {
  const pref = window.RetailShop?.stores[state.stores[0]];
  if (pref) nextButton();
  return (
    heading(
      "Где покупаешь продукты?",
      "Выбери магазин в Краснодаре для списка покупок.",
    ) +
    `<div class="grid shops">${KRD_STORES.map((s, i) => `<button class="tile shop${state.stores.includes(s.name) ? " selected" : ""}" data-shop="${i}"><span class="shop-icon"><img src="${escapeText(s.icon)}" alt=""></span>${escapeText(s.name)}</button>`).join("")}</div>` +
    (pref ? `<label class="branch-field">Магазин для расчёта цен<select id="retail-branch" class="delivery-select"><option value="${escapeText(state.retailBranch || pref.branch)}">${escapeText(!state.retailBranch || state.retailBranch === pref.branch ? pref.label + ' · ' + pref.address : state.retailBranch)}</option></select></label><label class="retail-card-option"><input type="checkbox" id="shop-loyalty" ${RetailShop.pricing(state).hasCard ? "checked" : ""}>У меня есть карта ${pref.store === "magnit" ? "«Магнита»" : "«Пятёрочки»"}</label>` : "")
  );
}
function counter(key, label, min, max) {
  const value = state[key];
  return `<div class="panel counter-panel"><span class="eyebrow">${label}</span><div class="counter">
    <button aria-label="Уменьшить количество: ${label}" data-count="${key}" data-delta="-1" ${value <= min ? "disabled" : ""}>−</button>
    <strong>${value}</strong><button aria-label="Увеличить количество: ${label}" data-count="${key}" data-delta="1" ${value >= max ? "disabled" : ""}>+</button></div>
    <p class="fine">${key === "adults" ? "По этому числу посчитаем общие порции." : "Для детей учтём меньшие порции."}</p></div>`;
}
function household() {
  nextButton();
  const count = state.adults + state.children;
  const unit =
    count % 10 >= 2 &&
    count % 10 <= 4 &&
    !(count % 100 >= 12 && count % 100 <= 14)
      ? "человека"
      : "человек";
  return (
    heading("На кого готовим?") +
    counter("adults", "Взрослые", 1, 12) +
    `<label class="panel toggle-line"><span><strong>Есть дети?</strong><small class="fine">Учесть их в семейных блюдах</small></span><input id="children-toggle" class="switch" type="checkbox" ${state.children ? "checked" : ""}></label>` +
    (state.children ? counter("children", "Дети", 1, 10) : "") +
    hint(
      "🍽️",
      `За столом ${count} ${unit}`,
      "На следующем шаге можно выбрать общие приёмы пищи.",
    )
  );
}
function mealGroup(key, label) {
  return `<div class="section-label">${label}</div><div class="panel rows">${Object.entries(
    mealNames,
  )
    .map(
      ([id, [icon, one, many]]) =>
        `<button class="row-button" data-meal="${key}" data-id="${id}" aria-pressed="${state[key].includes(id)}" ${key === "shared" && !state.meals.includes(id) ? "disabled" : ""}><span aria-hidden="true">${icon}</span>${key === "shared" ? many : one}<span class="check"></span></button>`,
    )
    .join("")}</div>`;
}
function mealsView() {
  nextButton("Далее", state.meals.length > 0);
  const family = state.adults + state.children > 1;
  return (
    heading(
      "Какие приёмы пищи планируем?",
      family
        ? "Отметь, что готовишь себе, а что — на всю семью."
        : "Выбери приёмы пищи для своего меню.",
    ) +
    mealGroup("meals", "Для тебя") +
    (family ? mealGroup("shared", "Для всей семьи") : "") +
    hint(
      "🍽️",
      "",
      family
        ? "Для общих блюд посчитаем продукты на всех. Для остальных — на одну порцию."
        : "Для каждого выбранного блюда посчитаем одну порцию.",
    )
  );
}
function budgetView() {
  nextButton(
    "Далее",
    Number.isInteger(state.budget) &&
      state.budget > 0 &&
      state.budget <= 1000000,
  );
  return (
    heading(
      "Бюджет на неделю",
      "Сколько планируешь потратить на продукты для этого меню?",
    ) +
    `<div class="hero-number"><label class="amount"><input id="budget" type="number" inputmode="numeric" min="1" max="1000000" aria-label="Бюджет на неделю, рублей" value="${Number(state.budget) || ""}"> ₽</label>
    <p class="fine" id="budget-per"></p></div><div class="estimate"><strong>На всю неделю</strong><span class="fine">Введи сумму или передвинь ползунок.</span></div>
    <input id="range" class="slider" type="range" aria-label="Изменить бюджет на неделю" min="500" max="${Math.max(30000, state.budget || 0)}" step="100" value="${Number(state.budget) || 500}">
    <div class="range-labels"><span>500 ₽</span><span>${num(Math.max(30000, state.budget || 0))} ₽</span></div>` +
    hint(
      "🧺",
      "Как считаем стоимость",
      window.RetailShop?.current(state) ? "Сложим нужное на семь дней и посчитаем целые упаковки по ценам выбранной точки. Весовые товары округлим до шага продажи. Доставка считается при оформлении." : "Сложим стоимость продуктов по весу в рецептах. Цена на кассе зависит от магазина, фасовки и акций.",
    )
  );
}
function validLimit() {
  return (
    Number.isInteger(state.kcalLimit) &&
    state.kcalLimit >= 1 &&
    state.kcalLimit <= 20000
  );
}
const macroNames = { protein: "Белки", fat: "Жиры", carbs: "Углеводы" };
function nutritionSettings() {
  const limits = {};
  let filled = false;
  if (state.hasMacros) {
    for (const [key, name] of Object.entries(macroNames)) {
      const saved = state.macroLimits?.[key] || {};
      const range = {};
      for (const bound of ["min","max"]) {
        const text = String(saved[bound] ?? "").trim().replace(",", ".");
        if (!text) continue;
        if (!/^\d+(?:\.\d)?$/.test(text) || !Number.isSafeInteger(Math.round(Number(text) * 10))) {
          return {error:`${name}: укажи граммы целым числом или с одним знаком после запятой.`};
        }
        range[bound] = Number(text);
        filled = true;
      }
      if (range.min != null && range.max != null && range.min > range.max)
        return {error:`${name}: минимум должен быть меньше или равен максимуму.`};
      limits[key] = range;
    }
    if (!filled) return {error:"Заполни хотя бы одну границу БЖУ."};
  }
  return {limits, error:""};
}
function validNutrition() {
  return (!state.hasLimit || validLimit()) && !nutritionSettings().error;
}
function macroRangeFields() {
  return `<div class="macro-inputs">
    <span aria-hidden="true"></span><span class="column-name">От, г</span><span class="column-name">До, г</span>
    ${Object.entries(macroNames).map(([key,name])=> {
      const bounds = state.macroLimits?.[key] || {};
      const input = (bound, label) => `<input class="text-field" id="macro-${key}-${bound}" aria-label="${name}, ${label}, граммы в день" aria-describedby="macro-error" data-macro="${key}" data-bound="${bound}" type="text" inputmode="decimal" maxlength="8" placeholder="—" value="${escapeText(bounds[bound] ?? "")}">`;
      return `<strong>${name}</strong>${input("min","минимум")}${input("max","максимум")}`;
    }).join("")}</div><p class="error" id="macro-error" aria-live="polite">${nutritionSettings().error}</p>`;
}
function limitView() {
  nextButton("Далее",validNutrition());
  return heading("Калории и БЖУ на день","Укажи свои ориентиры. Калорийность, белки, жиры и углеводы будут видны в готовом меню.") +
    `<section class="panel nutrition-setting">
      <label class="toggle-line"><span><strong>Лимит калорий</strong><small class="fine">Верхняя граница на день</small></span>
      <input id="limit-toggle" class="switch" type="checkbox" ${state.hasLimit?"checked":""}></label>
      ${state.hasLimit ? `<label class="field-label" for="kcal">Килокалорий в день</label><input class="text-field" id="kcal" type="number" min="1" max="20000" step="1" inputmode="numeric" placeholder="Например, 2000" value="${Number(state.kcalLimit) || ""}"><p class="error" id="kcal-error" aria-live="polite"></p>` : ""}
    </section>
    <section class="panel nutrition-setting">
      <label class="toggle-line"><span><strong>Диапазоны БЖУ</strong><small class="fine">В граммах на день</small></span>
      <input id="macros-toggle" class="switch" type="checkbox" ${state.hasMacros?"checked":""}></label>
      ${state.hasMacros ? macroRangeFields() : ""}
    </section>` + hint("🍽️","","Считаем выбранные приёмы пищи за каждый день. В общем блюде учитываем твою взрослую порцию.");
}
