"use strict";
function dietView() {
  return (
    heading(
      "Как ты питаешься?",
      "Подберём блюда с подходящими ингредиентами.",
    ) +
    `<div class="grid">${dietTiles.map(([value, icon, name, sub]) => `<button class="tile diet${state.diet === value ? " selected" : ""}" data-diet="${value}" aria-pressed="${state.diet === value}"><span class="emoji" aria-hidden="true">${icon}</span>${name}<small>${sub}</small></button>`).join("")}</div>`
  );
}
function tastes() {
  nextButton();
  const deck = MenuPlanner.tasteOptions(state.diet).filter((recipe) =>
    Object.hasOwn(FOOD_PHOTOS, recipe.id),
  );
  const voted = new Set([...state.likes, ...state.dislikes]);
  const item = deck.find((recipe) => !voted.has(recipe.id));
  const credits =
    '<a class="credit" href="assets/food/credits.html" target="_blank" rel="noopener">Авторы фотографий</a>';
  if (!item)
    return (
      heading("Твои вкусы учтены") +
      hint("✓", "", "Можно перейти к выбору ограничений.") +
      `<button class="secondary" data-redo style="margin-top:15px">Оценить блюда заново</button>` +
      credits
    );
  const index = deck.filter((recipe) => voted.has(recipe.id)).length + 1;
  return (
    heading(
      "Что тебе нравится?",
      "Листай вправо, если нравится, и влево, если не твоё. Можно нажимать на кнопки.",
    ) +
    `<div class="taste-wrap"><div class="taste-card" data-taste="${escapeText(item.id)}"><img src="${escapeText(FOOD_PHOTOS[item.id])}" alt="" draggable="false"><div class="taste-caption"><h2>${escapeText(item.name)}</h2><p>${num(item.kcal)} ккал · порция</p></div></div></div>
    <div class="votes"><button data-vote="no" aria-label="Не моё">×</button><button data-vote="yes" aria-label="Нравится">♥</button></div><p class="taste-count" aria-live="polite">${index} из ${deck.length} для знакомства · ${MenuPlanner.recipes.length} рецептов планировщика</p>` +
    credits
  );
}
function tiles(items, key, cls) {
  return `<div class="grid ${cls === "mini" ? "tiny-grid" : ""}">${items.map(([icon, name]) => `<button class="tile ${cls}${state[key].includes(name) ? " selected" : ""}" data-toggle="${key}" data-value="${name}" aria-pressed="${state[key].includes(name)}"><span class="emoji" aria-hidden="true">${icon}</span>${name}</button>`).join("")}</div>`;
}
function restrictions() {
  nextButton();
  return (
    heading(
      "Аллергии и ограничения",
      "Выбери продукты, которые нужно исключить из рецептов.",
    ) +
    `<h2 class="section-label">Аллергии и непереносимости</h2>` +
    tiles(allergyTiles, "exclusions", "mini") +
    `<h2 class="section-label">Не люблю</h2>` +
    tiles(avoidTiles, "exclusions", "mini") +
    `<label class="field-label" for="extra">Другой продукт</label><form class="inline-form" id="extra-form"><input class="text-field" id="extra" maxlength="45" placeholder="Например, яблоко"><button class="secondary">Добавить</button></form>
    <div class="custom-exclusions">${state.exclusions
      .filter((v) => !allExclusionNames.includes(v))
      .map(
        (v) =>
          `<button data-remove="${escapeText(v)}" aria-label="Убрать ${escapeText(v)}">${escapeText(v)} ×</button>`,
      )
      .join("")}</div>
    <p class="fine">Если у тебя аллергия, проверяй состав и следы аллергенов на упаковке.</p>`
  );
}
function validCookTime() {
  return !state.customCookTime || Number.isInteger(state.maxCookMinutes) && state.maxCookMinutes >= 1 && state.maxCookMinutes <= 1440;
}
function kitchen() {
  nextButton("Далее", validCookTime());
  const preset = state.minimalCooking ? 15 : state.maxCookMinutes;
  const choices = (state.minimalCooking ? [15] : [null, 15, 30, 45, 60]).map(minutes => {
    const label = minutes ? `До ${minutes} мин` : "Без лимита";
    const checked = !state.customCookTime && preset === minutes ? "checked" : "";
    return `<label class="time-choice"><input type="radio" name="cook-time" value="${minutes || 0}" ${checked}><span>${label}</span></label>`;
  });
  return heading("Как будем готовить?") +
    `<label class="panel toggle-line minimal-cooking"><span><strong>Готовить минимально</strong><small class="fine">До 15 минут от начала до подачи. Готовая еда, быстрые закуски и блюда для одного прибора.</small></span><input type="checkbox" id="minimal-cooking" class="switch" ${state.minimalCooking ? "checked" : ""}></label>
    <p><a class="retail-link" href="${escapeText(location.pathname + location.search + '#cold')}">Без готовки — готовые продукты и меню на семь дней</a></p>
    <fieldset class="time-filter"><legend>Сколько времени есть на одно блюдо?</legend>
    <p class="fine">От подготовки до подачи, включая разогрев и ожидание.</p>
    <div class="time-choices">${choices.join("")}<label class="time-choice"><input type="radio" name="cook-time" value="custom" ${state.customCookTime ? "checked" : ""}><span>Своё время</span></label></div>
    ${state.customCookTime ? `<label class="field-label" for="cook-minutes">Минут на одно блюдо</label><input id="cook-minutes" class="text-field" type="number" min="1" max="1440" inputmode="numeric" placeholder="Например, 20" value="${Number(state.maxCookMinutes) || ""}" aria-describedby="cook-time-error"><p id="cook-time-error" class="error" aria-live="polite"></p>` : ""}</fieldset>
    ` +
    '<h2 class="section-title kitchen-title">Техника на кухне</h2>' +
    tiles(equipmentTiles, "equipment", "equipment") +
    (state.equipment.includes('Сковорода-гриль') && !state.equipment.some(t=>['Плита','Сковорода на плите'].includes(t)) ?
      '<p class="fine">Для сковороды-гриль выбери также плиту.</p>' : '') +
    (GrillPrep.available(state) ? GrillPrep.controls(state,'grill-prep-kitchen') : '');
}
function vote(positive) {
  const item = screen.querySelector("[data-taste]")?.dataset.taste;
  if (!item) return;
  state[positive ? "likes" : "dislikes"].push(item);
  rerender(positive ? '[data-vote="yes"]' : '[data-vote="no"]');
}
