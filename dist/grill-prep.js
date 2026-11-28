(function (root) {
  'use strict';

  const recipes = new Map();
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
    'Нарежь филе поперёк волокон пластами по 5–6 мм. Разложи в один слой, смажь маслом только отмеренные для него кусочки. Готовь до 74 °C в центре. Для салатов и лаваша нарежь готовое мясо полосками.', {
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
    'grill-salmon-toast':'salmon oil','grill-salmon-zucchini':'salmon'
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

  function sessions(days, span, state) {
    const step = span === 3 ? 3 : 2;
    const schedule = [];
    for (let start = 0; start < days.length; start += step) {
      const groups = new Map();
      const sessionDays = days.slice(start, start + step).map((day, offset) => {
        const meals = day.meals.map(meal => {
          const label = meal.storeTreatKind === 'dessert' ? 'Десерт' : mealLabels[meal.type];
          const slot = {name:meal.name,label,portions:portions(meal,state),prepared:[],fresh:[]};
          const ready = meal.readyProduct || meal.isReadySwap || meal.isStoreTreat;
          const grill = meal.equipment?.includes('Электрогриль');
          slot.status = ready ? 'ready' : grill ? 'fresh' : 'daily';
          if (ready || !grill) return slot;
          const prepared = new Map();
          for (const operation of recipes.get(meal.id) || []) {
            const ingredients = meal.ingredients.filter(i => operation.ingredients.includes(i.id));
            if (!ingredients.length) continue;
            if (!groups.has(operation.key)) groups.set(operation.key, {...operation,totals:new Map(),uses:[]});
            const batch = groups.get(operation.key);
            for (const ingredient of ingredients) {
              let grams = Math.round(ingredient.grams * 100);
              if (meal.id === 'beef-kebab-tomato-salad' && ingredient.id === 'onion') grams = Math.floor(grams / 2);
              addIngredient(batch.totals, ingredient, grams);
              addIngredient(prepared, ingredient, grams);
            }
            batch.uses.push({day:day.day, label:slot.label, name:slot.name});
          }
          slot.prepared = weights(prepared);
          for (const part of meal.ingredients) {
            const remainder = Math.round(part.grams * 100) - (prepared.get(part.id)?.hundredths || 0);
            if (remainder > 0) slot.fresh.push({...part, grams:remainder / 100});
          }
          if (slot.prepared.length) slot.status = 'prepped';
          return slot;
        });
        return {index:start + offset,name:day.day,meals};
      });
      const batches = Array.from(groups.values(), ({key,name,method,totals,uses}) =>
        ({key,name,method,uses,ingredients:weights(totals)}));
      schedule.push({days:sessionDays,batches});
    }
    return schedule;
  }

  const api = {sessions};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GrillPrep = api;
})(typeof globalThis === 'object' ? globalThis : this);
