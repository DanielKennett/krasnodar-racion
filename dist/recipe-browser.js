(function () {
  'use strict';

  const dialog = document.getElementById('recipe-catalog');
  const opener = document.getElementById('open-catalog');
  const query = document.getElementById('catalog-query');
  const meal = document.getElementById('catalog-meal');
  const time = document.getElementById('catalog-time');
  const diet = document.getElementById('catalog-diet');
  const tool = document.getElementById('catalog-tool');
  const minimal = document.getElementById('catalog-minimal');
  const category = document.getElementById('catalog-category');
  const exclusions = document.getElementById('catalog-exclusions');
  const exclusionGroup = dialog.querySelector('.catalog-exclusions');
  const exclusionNames = document.getElementById('catalog-exclusion-names');
  const list = document.getElementById('catalog-list');
  const count = document.getElementById('catalog-count');
  const more = document.getElementById('catalog-more');
  const reset = document.getElementById('catalog-reset');
  const close = dialog.querySelector('.catalog-close');
  const meals = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
  const dietLevels = { all: 3, fish: 2, vegetarian: 1, vegan: 0 };
  const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const plurals = new Intl.PluralRules('ru-RU');
  const sentences = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ru', { granularity: 'sentence' }) : null;
  const batchSize = 24;
  let catalog;
  let matches = [];
  let shown = 0;
  let exclusionKey;
  let appliedKitchen;
  let excludedProducts = new Set();
  let unknownTerms = [];

  function syncExclusions() {
    const terms = state.exclusions;
    const key = JSON.stringify([...terms].sort());
    if (key === exclusionKey) return false;
    exclusionKey = key;
    exclusionGroup.hidden = !terms.length;
    exclusions.checked = terms.length > 0;
    exclusionNames.textContent = terms.join(', ');
    const resolved = terms.length ? window.MenuPlanner.getExcludedProducts(terms) : { ids: [], unknown: [] };
    excludedProducts = new Set(resolved.ids);
    unknownTerms = resolved.unknown;
    return true;
  }

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function searchable(text) {
    return text.toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/[^а-яa-z0-9]+/gi, ' ').trim();
  }

  function prepareCatalog() {
    const photos = typeof FOOD_PHOTOS === 'undefined' ? {} : FOOD_PHOTOS;
    return window.MenuPlanner.recipes.map(recipe => {
      const products = recipe.ingredients.flatMap(item => [item.name, ...(item.aliases || [])]);
      const categories = new Set([recipe.category]);
      const uses = (...ids) => recipe.ingredients.some(part => ids.includes(part.id));
      if (uses('pollock', 'salmon', 'tunaTin')) categories.add('Рыба');
      if (uses('chicken', 'turkey', 'readyChicken', 'readyPilaf')) categories.add('Блюда из птицы');
      if (uses('beef')) categories.add('Блюда из говядины');
      if (uses('lentil', 'splitpea', 'bean', 'chickpea', 'hummusReady', 'readyLentilSoup')) categories.add('Бобовые');
      if (uses('pasta')) categories.add('Паста');
      if (recipe.equipment.includes('Электрогриль')) categories.add('На гриле');
      if (recipe.meals.includes('snack')) categories.add('Десерты и перекусы');
      return { recipe, categories, image: photos[recipe.id], text: searchable([recipe.name, ...products].join(' ')) };
    }).sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)) || a.recipe.name.localeCompare(b.recipe.name, 'ru'));
  }

  function cookingDetails(recipe) {
    const content = node('div', 'catalog-recipe-body');
    const foods = node('ul', 'catalog-ingredients');
    for (const item of recipe.ingredients) {
      const row = node('li');
      row.append(node('span', '', item.name), node('span', '', numbers.format(item.grams) + ' г'));
      foods.append(row);
    }
    const steps = node('ol', 'catalog-steps');
    const instructions = sentences
      ? Array.from(sentences.segment(recipe.method), entry => entry.segment.trim())
      : recipe.method.split(/(?<=[.!?])\s+/u);
    for (const step of instructions) {
      if (step) steps.append(node('li', '', step));
    }
    content.append(node('h3', '', 'Ингредиенты на одну порцию'), foods,
      node('h3', '', 'Приготовление'), steps);
    if (recipe.equipment.length) {
      const equipment = recipe.equipment.map(name => name.toLocaleLowerCase('ru')).join(' · ');
      content.append(node('p', 'catalog-equipment', 'Подходящая техника — ' + equipment));
    }
    return content;
  }

  function card({ recipe, image }) {
    const entry = node('details', 'catalog-card');
    const summary = node('summary');
    const content = node('span', 'catalog-card-heading');
    const meta = node('span', 'catalog-meta', recipe.meals.map(type => meals[type]).join(' · '));
    const timeAndEnergy = [cookTimeText(recipe.minutes), numbers.format(recipe.kcal) + ' ккал'];
    const tags = node('span', 'catalog-facts', timeAndEnergy.join(' · '));
    const macro = recipe.macros;
    const nutrition = node('span', 'catalog-nutrition');
    const nutrients = [['Б', 'Белки', macro.protein], ['Ж', 'Жиры', macro.fat], ['У', 'Углеводы', macro.carbs]];
    for (const [short, name, grams] of nutrients) {
      const item = node('span');
      const term = node('abbr', '', short);
      term.title = name;
      item.append(term, ' ' + numbers.format(grams) + ' г');
      nutrition.append(item);
    }
    content.append(meta, node('strong', 'catalog-name', recipe.name), tags, nutrition);
    if (image) {
      const photo = node('img', 'catalog-thumb');
      photo.src = image;
      photo.alt = '';
      photo.loading = 'lazy';
      photo.width = 80;
      photo.height = 80;
      summary.append(photo);
    }
    const arrow = node('span', 'catalog-arrow');
    arrow.setAttribute('aria-hidden', 'true');
    summary.append(content, arrow);
    entry.append(summary);
    entry.addEventListener('toggle', () => {
      if (entry.open && !entry.querySelector('.catalog-recipe-body')) entry.append(cookingDetails(recipe));
    });
    return entry;
  }

  function addBatch() {
    const batch = matches.slice(shown, shown + batchSize).map(card);
    list.append(...batch);
    shown += batch.length;
    more.hidden = shown >= matches.length;
    more.textContent = 'Показать ещё ' + Math.min(batchSize, matches.length - shown);
    return batch[0];
  }

  function filterCatalog() {
    const tokens = searchable(query.value).split(' ').filter(Boolean);
    const maxMinutes = Number(time.value);
    const unrecognized = exclusions.checked && unknownTerms.length > 0;
    matches = unrecognized ? [] : catalog.filter(({ recipe, text, categories }) => {
      if (category.value && !categories.has(category.value)) return false;
      if (minimal.checked && (!recipe.minimalPrep || recipe.minutes > 15)) return false;
      if (exclusions.checked && recipe.ingredients.some(item => excludedProducts.has(item.id))) return false;
      if (!tokens.every(token => text.includes(token))) return false;
      if (meal.value && !recipe.meals.includes(meal.value)) return false;
      if (time.value === 'long' && recipe.minutes <= 60) return false;
      if (maxMinutes && recipe.minutes > maxMinutes) return false;
      if (diet.value && dietLevels[recipe.diet] > dietLevels[diet.value]) return false;
      if (tool.value==='mine') return !recipe.equipment.length || Boolean(MenuPlanner.selectedTool(recipe,state.equipment));
      if (tool.value==='cold') return !recipe.equipment.length;
      return !tool.value || recipe.equipment.includes(tool.value);
    });
    const otherFilters = Boolean(query.value || meal.value || time.value || diet.value || tool.value || minimal.checked || category.value);
    const hasFilters = otherFilters || exclusions.checked;
    reset.hidden = !otherFilters && (exclusionGroup.hidden || exclusions.checked);
    const noun = { one: 'рецепт', few: 'рецепта', many: 'рецептов' }[plurals.select(catalog.length)] || 'рецептов';
    count.textContent = hasFilters ? 'Найдено ' + matches.length + ' из ' + catalog.length : catalog.length + ' ' + noun;
    shown = 0;
    list.replaceChildren();
    addBatch();
    if (unrecognized) {
      list.append(node('p', 'catalog-empty', 'Каталогу незнакомы эти исключения — «' + unknownTerms.join('», «') +
        '». Уточни названия в анкете или сними галочку, чтобы искать без учёта исключений.'));
    } else if (!matches.length) {
      list.append(node('p', 'catalog-empty', 'Попробуй другой запрос или измени фильтры.'));
    }
  }

  function showCollection(section) {
    const planner = section === 'planner';
    document.getElementById('published-pane').hidden = planner;
    document.getElementById('planner-recipes-pane').hidden = !planner;
    document.getElementById('show-published').setAttribute('aria-pressed', String(section === 'published'));
    document.getElementById('show-cold').setAttribute('aria-pressed', String(section === 'cold'));
    document.getElementById('show-planner-recipes').setAttribute('aria-pressed', String(planner));
    if (!planner) window.PublishedBrowser.open(section === 'cold');
  }
  function openCatalog(section = 'planner') {
    showCollection(section);
    if (section !== 'planner') {
      if (!dialog.open) dialog.showModal();
      return;
    }
    if (!catalog) {
      catalog = prepareCatalog();
      const categories = [...new Set(catalog.flatMap(entry => [...entry.categories]).filter(Boolean))];
      categories.sort((a, b) => a.localeCompare(b, 'ru'));
      for (const value of categories) category.add(new Option(value, value));
      for (const [,name] of equipmentTiles) tool.add(new Option(name,name));
    }
    const kitchenKey=JSON.stringify([state.step>=8,state.equipment]);
    if (kitchenKey!==appliedKitchen) {
      tool.value=state.step>=8 ? 'mine' : '';
      appliedKitchen=kitchenKey;
    }
    syncExclusions();
    filterCatalog();
    if (!dialog.open) dialog.showModal();
  }
  opener.addEventListener('click', () => openCatalog(state.step === 8 ? 'planner' : 'published'));
  document.getElementById('show-published').addEventListener('click', () => showCollection('published'));
  document.getElementById('show-cold').addEventListener('click', () => showCollection('cold'));
  document.getElementById('show-planner-recipes').addEventListener('click', () => openCatalog('planner'));
  function openLinkedCatalog() {
    if (['#published','#cold','#recipes'].includes(location.hash)) openCatalog(location.hash === '#recipes' ? 'planner' : location.hash.slice(1));
    else if (dialog.open && location.hash === '') dialog.close();
  }
  window.addEventListener('DOMContentLoaded', openLinkedCatalog, {once:true});
  window.addEventListener('hashchange', openLinkedCatalog);
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (['#recipes','#published','#cold'].includes(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
    if (!document.querySelector('dialog[open]')) opener.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  query.addEventListener('input', filterCatalog);
  for (const control of [meal, time, diet, tool, minimal, category, exclusions]) control.addEventListener('change', filterCatalog);
  reset.addEventListener('click', () => {
    query.value = meal.value = time.value = diet.value = category.value = tool.value = '';
    minimal.checked = false;
    exclusions.checked = !exclusionGroup.hidden;
    filterCatalog();
    query.focus();
  });
  more.addEventListener('click', () => addBatch()?.querySelector('summary').focus());
}());
