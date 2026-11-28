(function (root) {
  'use strict';

  const recipes = new Map();
  const planner = root.MenuPlanner || (typeof require === 'function' && require('./menu.js'));
  for (const recipe of planner.recipes) {
    if (recipe.grillBatch) recipes.set(recipe.id, [recipe.grillBatch]);
  }
  const mealLabels = {breakfast:'Завтрак',lunch:'Обед',dinner:'Ужин',snack:'Перекус'};

  // Each entry describes a separable cooking operation. The actual grams come
  // from the resolved week, including its portion variants and replacements.
  function component(key, name, method, byRecipe) {
    for (const [id, ingredients] of Object.entries(byRecipe)) {
      if (!recipes.has(id)) recipes.set(id, []);
      recipes.get(id).push({key, name, method, ingredients:ingredients.split(' ')});
    }
  }
  function dish(id, name, method, ingredients) {
    component(id, name, method, {[id]:ingredients});
  }

  component('chicken','Куриное филе пластами',
    'Нарежь филе поперёк волокон пластами по 5–6 мм и разложи в один слой. Если для этой партии отмерено масло, смажь им соответствующую порцию. Готовь до 74 °C в центре. Для салатов и лаваша нарежь готовое мясо полосками.', {
    'grill-chicken-carrot':'chicken oil', 'grill-chicken-cucumber-toast':'chicken oil',
    'grill-chicken-pumpkin-puree':'chicken', 'grill-chicken-cabbage-pocket':'chicken',
    'grill-breakfast-chicken':'chicken oil', 'grill-chicken-eggplant':'chicken',
    'grill-chicken-zucchini':'chicken oil', 'grill-chicken-apple-pocket':'chicken',
    'grill-chicken-carrot-slaw':'chicken', 'grill-chicken-potato-coins':'chicken',
    'grill-open-chicken-bean-toast':'chicken', 'grill-bean-chicken-flatbread':'chicken',
    'grill-cabbage-chicken-steak':'chicken', 'grill-beet-chicken-salad':'chicken',
    'grill-chicken-pressed-baton':'chicken', 'grill-lavash-chicken-pinwheels':'chicken',
    'cold-chicken-toasts-apple':'chicken', 'grill-chicken-bean-slaw':'chicken',
    'quick-chicken-beet-dip':'chicken oil'
  });
  component('turkey','Филе индейки',
    'Нарежь филе пластами по 6 мм. Разложи в один слой и доведи до 74 °C в центре.', {
    'grill-turkey-breakfast':'turkey oil', 'grill-turkey-cabbage':'turkey',
    'grill-turkey-pear':'turkey', 'grill-turkey-apple-burger':'turkey', 'grill-turkey-carrot-ribbons':'turkey'
  });
  component('pollock','Филе минтая','Обсуши филе, смажь отмеренным маслом. Готовь под лёгким прижимом до 63 °C внутри.', {
    'grill-pollock-bean-breakfast':'pollock oil','grill-pollock-peppers':'pollock oil'
  });
  component('salmon','Филе горбуши','Готовь филе под лёгким прижимом до 63 °C в самой толстой части.', {
    'grill-salmon-toast':'salmon oil','grill-salmon-zucchini':'salmon oil'
  });
  component('potato','Картофельные кружки','Нарежь картофель кружками толщиной 2 мм. Разложи без нахлёста и запекай до мягкости.', {
    'grill-chicken-potato-coins':'potato oil','sprat-potato-slices':'potato'
  });
  component('pepper','Сладкий перец','Нарежь перец плоскими четвертинками. Подрумянь на гриле 5–7 минут.', {
    'grill-pollock-peppers':'pepper','grill-steak-pepper':'pepper oil','grill-chickpea-pepper':'pepper'
  });
  component('eggplant','Баклажан пластинами','Нарежь баклажан вдоль пластинами по 4–5 мм. Смажь маслом и готовь 5–8 минут до мягкости.', {
    'grill-chicken-eggplant':'eggplant oil','grill-eggplant-rolls':'eggplant oil','pantry-grill-vegetable-focaccia':'eggplant oil'
  });
  component('zucchini','Кабачок полосками','Нарежь вдоль пластинами до 5 мм и готовь 3–4 минуты до мягкости.', {
    'grill-salmon-zucchini':'zucchini oil','grill-panzanella':'zucchini oil',
    'grill-chicken-zucchini':'zucchini','pantry-vegetable-burger':'zucchini oil'
  });
  component('cabbage','Капуста на гриле','Нарежь капусту плоскими дольками до 1 см. Смажь отмеренным маслом и готовь 5–7 минут до мягкости.', {
    'grill-chicken-oat-burgers':'cabbage oil','grill-chicken-cabbage-pocket':'cabbage oil',
    'grill-turkey-cabbage':'cabbage oil','grill-cabbage-chicken-steak':'cabbage garlic oil'
  });
  component('pumpkin','Ломтики тыквы','Нарежь тыкву пластинами по 4 мм, смажь маслом и готовь под прижимом 6–9 минут. Для пюре разомни свою порцию.', {
    'grill-chicken-pumpkin-puree':'pumpkin oil','grill-cheese-pumpkin':'pumpkin oil'
  });
  component('breaded-oats','Куриные полоски в овсяной корочке','Нарежь филе полосками до 7 мм, обваляй в раскрошенных хлопьях. Жарь до 74 °C в середине.', {
    'grill-oat-chicken-fingers':'chicken oat','grill-chicken-oat-crust':'chicken oat oil'
  });
  dish('grill-chicken-oat-burgers','Куриные котлетки с овсянкой','Поруби курицу, смешай с яйцом и хлопьями. Сформуй тонкие котлетки и готовь до 74 °C внутри.','chicken egg oat');
  dish('grill-chicken-onion-steak','Рубленые бифштексы и лук','Подрумянь смазанные маслом кольца лука. Поруби филе, смешай с хлопьями и ложкой воды. Сформуй плоские котлеты и готовь до 74 °C внутри.','chicken oat onion oil');
  dish('grill-chicken-bean','Куриные шашлычки','Нарежь филе кусочками до 1,5 см, смажь маслом и жарь в один слой до 74 °C внутри.','chicken oil');
  dish('grill-turkey-pear','Груша и лук гриль','Нарежь грушу дольками, лук кольцами, смажь маслом и подрумянь 5–7 минут.','pear onion oil');
  dish('grill-steak-pepper','Говяжьи стейки','Нарежь говядину ломтиками толщиной 1 см. Жарь до 63 °C внутри и оставь на 3 минуты.','beef');
  dish('grill-oat-onion-chicken-patties','Куриные оладьи','Смешай рубленое филе с тёртым луком, хлопьями и водой. Готовь плоские оладьи на смазанных пластинах до 74 °C внутри.','chicken oat onion oil');
  dish('grill-golden-chicken-carrot','Куриный шницель и морковь','Обваляй тонкие пласты курицы в хлебной крошке, жарь до 74 °C в центре. Прогрей морковные ленты на чистых пластинах.','chicken bread carrot');
  dish('grill-chicken-oat-flatcakes','Куриные лепёшки с морковью','Смешай тёртую морковь, хлопья, воду и рубленое филе. Разложи лепёшками до 7 мм и готовь до 74 °C внутри.','chicken oat carrot');
  dish('grill-cabbage-bean-patties','Фасолевые биточки','Разомни фасоль с хлопьями. Сформуй биточки и подрумянь на смазанных пластинах 5–6 минут.','bean oat oil');
  dish('grill-chicken-apple-skewers','Шашлычки с яблоком','Нанижи тонкие ленты филе и яблоко на короткие шпажки. Жарь в один слой до 74 °C внутри мяса.','chicken apple');
  dish('grill-chicken-potato-rosti','Рёшти с курицей','Отожми тёртый картофель, смешай с хлопьями и мелко рубленой курицей. Готовь в один слой до 7 мм, до 74 °C внутри.','chicken potato oat');
  dish('grill-stuffed-chicken-apple','Куриные кармашки','Отбей филе, заверни в него тёртое яблоко с хлопьями. Готовь до 74 °C в самой толстой части.','chicken apple oat');
  dish('grill-tuna-oat-cakes','Биточки из тунца','Смешай отцеженного тунца с хлопьями, тёртой морковью и водой. Подрумянь сформованные биточки 5–6 минут.','tunaTin oat carrot');
  dish('quick-chicken-sunflower-cutlet','Куриные отбивные в семечках','Смажь тонкие пласты филе маслом, прижми семечки к одной стороне. Жарь до 74 °C внутри.','chicken oil seeds');
  dish('quick-lemon-souvlaki','Курица с лимоном','Натри тонкие полоски филе чесноком и соком лимона. Жарь до 74 °C внутри.','chicken garlic lemon');
  dish('pantry-smashed-potatoes','Раздавленный картофель','Раздави готовые картофелины, смажь маслом и подрумянь 4–6 минут.','cookedPotato oil');
  dish('pantry-beef-burger','Говяжьи котлеты','Мелко поруби говядину и сформуй плоские котлеты. Смажь маслом и жарь до 71 °C внутри.','beef oil');
  dish('potato-pepper-fish-skewer','Рыбные шпажки','Нанижи небольшие кусочки рыбы, перца и готового картофеля. Смажь маслом и жарь до 63 °C в рыбе.','salmon cookedPotato pepper oil');
  dish('onion-chicken-skewers','Куриные шашлычки с луком','Нанижи ленты филе и лепестки лука на шпажки. Готовь до 74 °C внутри курицы.','chicken onion');
  // The kebab recipe uses half its onion in the meat and half in a fresh salad.
  dish('beef-kebab-tomato-salad','Кебабы из говядины','Поруби мясо с отмеренной для кебабов частью лука, сформуй продолговатые котлетки. Смажь маслом и готовь до 71 °C внутри.','beef onion oil');
  dish('snack-carrot-thumbprints','Овсяные основы для печенья','Соедини тёртую морковь с хлопьями и водой, сформуй лепёшки с углублением. Подрумянь 5–6 минут. Наполни яблоком при подаче.','carrot oat');
  dish('grill-apple-oat-cookie','Овсяное печенье с яблоком','Смешай хлопья с тёртым яблоком. Сформуй печенье толщиной 5 мм и подрумянь 5–6 минут.','apple oat');
  dish('grill-banana-seed-cookie','Банановое печенье','Разомни банан с хлопьями и семечками. Сформуй маленькие лепёшки и готовь до румяных краёв.','banana oat seeds');
  dish('grill-carrot-raisin-cookie','Морковное печенье','Соедини тёртые морковь и яблоко с изюмом и хлопьями. Сформуй тонкое печенье и готовь около 6 минут.','carrot raisin oat apple');
  dish('grill-apple-turnover','Конвертики с яблоком','Заверни тёртое яблоко в лаваш, слегка смочи края и подрумянь швом вниз 3–4 минуты.','apple flatbread');
  dish('grill-lavash-bean-crisp','Чипсы из лаваша','Нарежь лаваш треугольниками и подрумянь на гриле 2 минуты. Храни отдельно от дипа.','flatbread');
  dish('grill-breakfast-chicken','Помидоры гриль','Нарежь помидоры толстыми кружками и подрумянь на чистых пластинах 2–3 минуты.','tomato');
  dish('grill-turkey-apple-burger','Яблочные кольца','Удали сердцевину, нарежь яблоко толстыми кольцами и слегка подрумянь на гриле.','apple');
  dish('grill-turkey-carrot-ribbons','Тёплые морковь и яблоко','Сними морковные ленты, тонко нарежь яблоко. Прогрей их на чистых пластинах минуту.','carrot apple');
  component('cheese','Адыгейский сыр гриль','Нарежь сыр толстыми ломтиками и подрумянь на чистых пластинах 2–3 минуты.', {
    'grill-cheese-pumpkin':'cheese', 'pantry-vegetable-burger':'cheese'
  });

  function portions(meal, state) {
    const {adults = 1, children = 0} = state;
    const servings = meal.servings || 1;
    if (servings > 1 && Math.round(servings * 100) === adults * 100 + children * 65) {
      return {adults, children, servings};
    }
    return {adults:servings === 1 ? 1 : null, children:0, servings};
  }

  function addIngredient(totals, ingredient, hundredths) {
    const existing = totals.get(ingredient.id);
    if (existing) existing.hundredths += hundredths;
    else totals.set(ingredient.id, {id:ingredient.id, name:ingredient.name, hundredths});
  }

  function weights(totals) {
    return Array.from(totals.values(), item => ({id:item.id,name:item.name,grams:item.hundredths / 100}));
  }

  function available(state) {
    return (state.equipment || []).some(tool=>tool !== 'Сковорода-гриль');
  }
  function instructions(meal,tool) {
    const baking = tool === 'Духовка' || tool === 'Аэрогриль';
    switch (meal.id) {
      case 'ratatouille': return meal.method.replace('Тушите на малом огне или запекайте при 190 °C',baking ? 'Запекайте при 190 °C' : 'Тушите на малом огне');
      case 'rice-peppers': return meal.method.replace('тушите под крышкой или запекайте накрытыми при 190 °C',baking ? 'запекайте под крышкой при 190 °C' : 'тушите под крышкой');
      case 'fish-potatoes': return meal.method.replace('Готовьте на пару, запекайте или тушите с небольшим количеством воды',
        baking ? 'Запекайте под крышкой при 190 °C с небольшим количеством воды' : tool==='Пароварка' ? 'Готовьте на пару' : 'Тушите с небольшим количеством воды');
      case 'rice-pumpkin': return tool === 'Микроволновка' ? meal.method : meal.method.replace(' Для микроволновки возьмите глубокую миску и перемешивайте каждые 4 минуты.','');
      case 'ready-pilaf-salad': return meal.method.replace('в микроволновке или на сковороде с ложкой воды',tool==='Микроволновка' ? 'в микроволновке' : 'на сковороде с ложкой воды');
      case 'rice-curd-bake': return meal.method.replace('в смазанную чашу или толстостенную сковороду',tool==='Мультиварка' ? 'в смазанную чашу' : 'в смазанную толстостенную сковороду');
      case 'rice-cheese-balls': return meal.method.replace('в смазанной чаше или сковороде',tool==='Мультиварка' ? 'в смазанной чаше' : 'на смазанной сковороде');
      default: return meal.method;
    }
  }
  function sessions(days, span, state) {
    const step = span === 1 || span === 3 ? span : 2;
    const schedule = [];
    for (let start = 0; start < days.length; start += step) {
      const groups = new Map();
      const sessionDays = days.slice(start, start + step).map((day, offset) => {
        const meals = day.meals.map(meal => {
          const label = meal.storeTreatKind === 'dessert' ? 'Десерт' : mealLabels[meal.type];
          const slot = {name:meal.name,label,portions:portions(meal,state),prepared:[],fresh:[]};
          const ready = meal.readyProduct || meal.isReadySwap || meal.isStoreTreat;
          const tool = planner.selectedTool(meal,state.equipment);
          const grill = tool === 'Электрогриль';
          slot.tool = tool;
          slot.status = ready ? 'ready' : grill ? 'fresh' : 'daily';
          if (ready) slot.toServe = meal.ingredients.map(({id,name,grams}) => ({id,name,grams}));
          if (ready || !tool) return slot;
          // Mix cold drinks and reheat ready-made dishes just before serving.
          if (tool === 'Блендер' || ['ready-pilaf-salad','ready-lentil-pita'].includes(meal.id)) return slot;
          const operations = grill ? recipes.get(meal.id) || [] : [{
            key:tool+'/'+meal.id,name:meal.name,method:instructions(meal,tool),ingredients:meal.ingredients.map(i=>i.id)
          }];
          const prepared = new Map();
          for (const operation of operations) {
            const ingredients = meal.ingredients.filter(i => operation.ingredients.includes(i.id));
            if (!ingredients.length) continue;
            if (!groups.has(operation.key)) groups.set(operation.key, {...operation,tool,totals:new Map(),uses:[]});
            const batch = groups.get(operation.key);
            const allocation = [];
            for (const ingredient of ingredients) {
              let grams = Math.round(ingredient.grams * 100);
              if (meal.id === 'beef-kebab-tomato-salad' && ingredient.id === 'onion') grams = Math.floor(grams / 2);
              if (meal.id === 'grill-salmon-zucchini' && ingredient.id === 'oil') {
                const forFish = Math.floor(grams / 2);
                grams = operation.key === 'salmon' ? forFish : grams - forFish;
              }
              addIngredient(batch.totals, ingredient, grams);
              addIngredient(prepared, ingredient, grams);
              allocation.push({id:ingredient.id,name:ingredient.name,grams:grams / 100});
            }
            batch.uses.push({day:day.day,label:slot.label,name:slot.name,portions:slot.portions,ingredients:allocation});
          }
          slot.prepared = weights(prepared);
          for (const part of meal.ingredients) {
            const remainder = Math.round(part.grams * 100) - (prepared.get(part.id)?.hundredths || 0);
            if (remainder > 0) slot.fresh.push({...part, grams:remainder / 100});
          }
          if (slot.prepared.length) slot.status = grill ? 'prepped' : 'recipe';
          return slot;
        });
        return {index:start + offset,name:day.day,meals};
      });
      const batches = Array.from(groups.values(), ({key,name,method,tool,totals,uses}) =>
        ({key,name,method,tool,uses,ingredients:weights(totals)}));
      schedule.push({days:sessionDays,batches});
    }
    return schedule;
  }

  const dayCodes = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
  const cookDays = ['в понедельник','во вторник','в среду','в четверг','в пятницу','в субботу','в воскресенье'];
  const fmt = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const plural = new Intl.PluralRules('ru-RU');
  const safety = 'Разложи готовое по неглубоким контейнерам и убери в холодильник при 4 °C или ниже в течение 2 часов (в жару выше 32 °C — за час). Порцию для горячей подачи разогрей до 74 °C в центре. Если планы поменялись, заморозь остатки в пределах 4 дней после готовки.';
  const source = 'https://www.foodsafety.gov/blog/leftovers-gift-keeps-giving';

  function selectedSpan(state) {
    if ([0,2,3].includes(state.grillPrepDays)) return state.grillPrepDays;
    return state.minimalCooking ? 2 : 0;
  }
  function controls(state, group) {
    const choices = [[0,'В день еды'],[2,'На 2 дня'],[3,'На 3 дня']];
    return '<fieldset class="time-filter grill-filter"><legend>Когда готовить?</legend><div class="time-choices">' +
      choices.map(([value,label]) => '<label class="time-choice"><input type="radio" name="' + group + '" value="' + value + '"' +
        (selectedSpan(state) === value ? ' checked' : '') + '><span>' + label + '</span></label>').join('') + '</div></fieldset>';
  }
  function weight(grams) { return fmt.format(grams) + ' г'; }
  function batchPortions(uses) {
    if (uses.some(use => use.portions.adults === null)) {
      const equivalents = uses.reduce((sum, use) => sum + use.portions.servings, 0);
      return fmt.format(equivalents) + ' порц. в пересчёте на взрослого';
    }
    const count = uses.reduce((sum, use) => sum + use.portions.adults + use.portions.children, 0);
    const forms = {one:'порция', few:'порции', many:'порций'};
    return count + ' ' + (forms[plural.select(count)] || 'порции');
  }
  function amountList(ingredients) {
    return ingredients.map(i => i.name + ' — ' + weight(i.grams)).join(', ');
  }
  function portionsLabel(portions) {
    const {adults,children,servings} = portions;
    if (adults === null) return fmt.format(servings) + ' порц. в пересчёте на взрослого';
    const form = (n, names) => names[plural.select(n)] || names.many;
    const size = adults + ' ' + form(adults,{one:'взрослый',few:'взрослых',many:'взрослых'});
    return children ? size + ' и ' + children + ' ' + form(children,{one:'ребёнок',few:'ребёнка',many:'детей'}) : size;
  }
  function splitWeight(item, portions, withName = true) {
    const {adults,children,servings} = portions;
    const total = (withName ? item.name + ' — ' : '') + weight(item.grams);
    if (!adults || servings === 1) return total;
    const each = item.grams / servings;
    const split = weight(each) + ' взрослому' + (children ? ', ' + weight(each * 0.65) + ' ребёнку' : '');
    return total + ' (' + split + ')';
  }
  function readyServing(meal) {
    return 'Из магазина — отмерь ' + meal.toServe.map(i => splitWeight(i,meal.portions,meal.toServe.length > 1)).join(', ') +
      '. Подай по инструкции на упаковке.';
  }
  function sessionTitle(session) {
    const first = session.days[0].index, last = session.days.at(-1).index;
    const range = first === last ? dayCodes[first] : dayCodes[first] + '–' + dayCodes[last];
    return range + ' · готовим ' + cookDays[first];
  }
  function el(tag, text, className) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  function renderSession(session) {
    const details = el('details','','grill-session');
    details.append(el('summary',sessionTitle(session)));
    if (session.batches.length) {
      details.append(el('h3','Что приготовить'),el('p',
        'Вес указан до приготовления. Готовь горячую часть на все порции сразу. Свежие добавки и заправку оставь до подачи.','fine'));
      const batches = el('ul','','grill-batches');
      for (const batch of session.batches) {
        const item = el('li');
        const title = el('div','','grill-batch-heading');
        title.append(el('strong',batch.name),el('span',batchPortions(batch.uses),'grill-portions'));
        item.append(title,el('p',batch.tool,'fine'),el('p',amountList(batch.ingredients)),el('p',batch.method,'fine'));
        if (batch.uses.length === 1) {
          const use = batch.uses[0];
          item.append(el('p',use.day + ' · ' + use.label.toLocaleLowerCase('ru') + ' · ' + use.name,'fine'));
        } else {
          const allocation = el('details','','grill-allocation');
          allocation.append(el('summary','Сколько взять для каждого блюда'));
          for (const use of batch.uses) allocation.append(el('p',use.day + ' · ' + use.label.toLocaleLowerCase('ru') + ' · ' + use.name + ' — ' + amountList(use.ingredients),'fine'));
          item.append(allocation);
        }
        batches.append(item);
      }
      details.append(batches,el('h3','Как разложить по дням'),
        el('p','Подпиши контейнеры днём и приёмом пищи. Ниже указан вес до приготовления. Семейную заготовку подели по исходным долям. Хлеб и лаваш можно подрумянить перед едой.','fine'));
    } else details.append(el('p','На эти дни всё можно собрать или разогреть перед подачей.','fine'));
    for (const day of session.days) {
      details.append(el('h4',day.name));
      for (const meal of day.meals) {
        const box = el('div','','grill-slot');
        box.append(el('strong',meal.label + ' · ' + meal.name),el('p',portionsLabel(meal.portions),'fine'));
        if (meal.prepared.length) box.append(el('p',(meal.status==='recipe' ? 'На порцию с добавками — ' : 'В контейнер — ') + meal.prepared.map(i => splitWeight(i,meal.portions)).join(', ')));
        if (meal.fresh.length) box.append(el('p','В день подачи — ' + meal.fresh.map(i => splitWeight(i,meal.portions)).join(', '),'fine'));
        if (meal.status === 'ready') box.append(el('p',readyServing(meal),'fine'));
        if (meal.status === 'daily') box.append(el('p','Приготовь в этот день по карточке блюда.','fine'));
        if (meal.status === 'fresh') box.append(el('p','Приготовь перед подачей по карточке блюда.','fine'));
        details.append(box);
      }
    }
    return details;
  }
  function render(panel, days, state, onChange) {
    const plan = el('details','','grill-plan');
    const summary = el('summary');
    const content = el('div','','grill-content');
    const schedule = el('div');
    plan.open = true;
    content.insertAdjacentHTML('afterbegin', controls(state,'grill-prep-result'));
    function update() {
      const span = selectedSpan(state);
      summary.textContent = 'План готовки' + (span ? ' · на\u00a0' + span + '\u00a0дня' : '');
      schedule.replaceChildren();
      const result = sessions(days,span || 1,state);
      for (const session of result) schedule.append(renderSession(session));
      if (result.some(s => s.batches.length)) {
        const footnote = el('p',safety + ' ','fine grill-storage');
        const link = el('a','Правила хранения');
        link.href = source;
        link.target = '_blank';
        link.rel = 'noopener';
        footnote.append(link);
        schedule.append(footnote);
      }
    }
    content.addEventListener('change', event => {
      if (event.target.name !== 'grill-prep-result') return;
      state.grillPrepDays = Number(event.target.value);
      onChange();
      update();
    });
    content.append(schedule);
    plan.append(summary,content);
    panel.append(plan);
    update();
  }

  function exportLines(days, state) {
    const span = selectedSpan(state);
    if (!available(state)) return [];
    const result = sessions(days,span || 1,state);
    const lines = ['',span ? 'ЗАГОТОВКИ НА ' + span + ' ДНЯ' : 'ГОТОВКА ПО ДНЯМ',
      'Взвесь продукты до приготовления. Свежие добавки оставь до подачи.'];
    for (const session of result) {
      lines.push('',sessionTitle(session));
      for (const batch of session.batches) {
        lines.push(batch.tool + ' · ' + batch.name + ' · ' + batchPortions(batch.uses) + ' — ' + amountList(batch.ingredients),batch.method);
        for (const use of batch.uses) lines.push('  • ' + use.day + ' · ' + use.label + ' · ' + use.name + ' — ' + amountList(use.ingredients));
      }
      for (const day of session.days) for (const meal of day.meals) {
        lines.push(day.name + ' · ' + meal.label + ' · ' + meal.name + ' · ' + portionsLabel(meal.portions));
        if (meal.prepared.length) lines.push((meal.status==='recipe' ? 'На порцию с добавками — ' : 'В контейнер — ') + meal.prepared.map(i => splitWeight(i,meal.portions)).join(', '));
        if (meal.fresh.length) lines.push('В день подачи — ' + meal.fresh.map(i => splitWeight(i,meal.portions)).join(', '));
        if (meal.status === 'ready') lines.push(readyServing(meal));
        if (meal.status === 'daily') lines.push('Приготовь в этот день по карточке блюда.');
      }
    }
    if (result.some(s => s.batches.length)) lines.push('',safety,source);
    return lines;
  }
  const api = {sessions,selectedSpan,controls,render,exportLines,available,instructions};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrillPrep = api;
})(typeof globalThis === 'object' ? globalThis : this);
