/* Quantities refer to edible ingredients before cooking, or drained legumes as specified. */
(function (root) {
  'use strict';
  const weekdays = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
  const slots = { breakfast: 'завтрак', lunch: 'обед', dinner: 'ужин' };
  const diets = { all: 3, fish: 2, vegetarian: 1, vegan: 0 };
  const cold = [];
  const hob = ['Плита', 'Мультиварка'];
  const porridge = ['Плита', 'Мультиварка', 'Микроволновка'];
  const oven = ['Духовка', 'Аэрогриль'];
  const anyBake = ['Плита', 'Мультиварка', 'Духовка', 'Аэрогриль'];
  const both = ['lunch', 'dinner'];
  const breakfast = ['breakfast'];
  const anyMeal = ['breakfast', 'lunch', 'dinner'];
  // Vegetable prices (rubles per kg) rounded from Krasnodar retail observations, 1 June 2026:
  // https://www.kaicc.ru/sites/default/files/ovoshchi_kk_09.06.2026.pdf
  // Other prices are planning assumptions. Energy values are typical kcal per 100 g.
  const vegetables = 'Овощи и зелень';
  const fruit = 'Фрукты и ягоды';
  const grains = 'Крупы, бобовые и хлеб';
  const dairy = 'Молочные продукты и яйца';
  const meat = 'Мясо и рыба';
  const pantry = 'Масла, семена и бакалея';
  const catalog = {};
  // Grams of protein, fat and available carbohydrate per 100 g edible portion.
  // USDA SR Legacy April 2018: https://fdc.nal.usda.gov/download-datasets/
  // Each FDC ID below identifies its source; carbohydrate by difference (1005)
  // minus dietary fiber (1079) estimates carbohydrate excluding fiber.
  // Russian dairy labels and cheese composition:
  // https://prostokvashino.ru/product/moloko-ultrapasterizovannoe-2-5-950-ml/
  // https://prostokvashino.ru/product/tvorog-rassypchatyi-5-320-g/
  // https://www.spsl.nsc.ru/FullText/konfe/МечниковЧт2021%20I.pdf
  const nutrientNames = { protein: 'белка', fat: 'жиров', carbs: 'углеводов' };
  const nutrientKeys = Object.keys(nutrientNames);
  function food(id, name, category, price, energy, [protein, fat, carbs], tags = [], diet = 'vegan', aliases = []) {
    const macrosPer100g = { protein, fat, carbs };
    catalog[id] = { id, name, category, price, energy, macrosPer100g, tags, diet, aliases };
  }
  food('tomato', 'Помидоры', vegetables, 211, 18, [0.88, 0.2, 2.69], [], 'vegan', ['томат', 'томаты', 'помидор']); // FDC 170457
  food('pepper', 'Перец сладкий', vegetables, 250, 27, [0.99, 0.3, 3.93], [], 'vegan', ['перец болгарский', 'болгарский перец', 'перец']); // FDC 170108
  food('cucumber', 'Огурцы', vegetables, 137, 15, [0.65, 0.11, 3.13], [], 'vegan', ['огурец']); // FDC 168409
  food('potato', 'Картофель', vegetables, 66, 77, [2.05, 0.09, 15.39], [], 'vegan', ['картошка']); // FDC 170026
  food('cabbage', 'Капуста белокочанная', vegetables, 53, 25, [1.28, 0.1, 3.3], [], 'vegan', ['капуста']); // FDC 169975
  food('onion', 'Лук репчатый', vegetables, 60, 40, [1.1, 0.1, 7.64], ['Лук']); // FDC 170000
  food('carrot', 'Морковь', vegetables, 63, 41, [0.93, 0.24, 6.78]); // FDC 170393
  food('beet', 'Свёкла', vegetables, 47, 43, [1.61, 0.17, 6.76]); // FDC 169145
  food('zucchini', 'Кабачок', vegetables, 135, 24, [1.21, 0.32, 2.11], [], 'vegan', ['кабачки']); // FDC 169291
  food('eggplant', 'Баклажаны', vegetables, 195, 25, [0.98, 0.18, 2.88], ['Баклажаны'], 'vegan', ['баклажан']); // FDC 169228
  food('pumpkin', 'Тыква', vegetables, 85, 26, [1, 0.1, 6]); // FDC 168448
  food('dill', 'Укроп', vegetables, 850, 43, [3.46, 1.12, 4.92]); // FDC 172233
  food('parsley', 'Петрушка', vegetables, 850, 36, [2.97, 0.79, 3.03]); // FDC 170416
  food('garlic', 'Чеснок', vegetables, 400, 149, [6.36, 0.5, 30.96], ['Чеснок']); // FDC 169230
  food('greenBean', 'Фасоль стручковая', vegetables, 270, 31, [1.83, 0.22, 4.27], [], 'vegan', ['стручковая фасоль', 'фасоль']); // FDC 169961
  food('apple', 'Яблоки', fruit, 159, 52, [0.26, 0.17, 11.41], [], 'vegan', ['яблоко']); // FDC 171688
  food('pear', 'Груши', fruit, 220, 57, [0.36, 0.14, 12.13], [], 'vegan', ['груша']); // FDC 169118
  food('banana', 'Бананы', fruit, 170, 89, [1.09, 0.33, 20.24], [], 'vegan', ['банан']); // FDC 173944
  food('lemon', 'Лимон', fruit, 235, 29, [1.1, 0.3, 6.52], ['Цитрусовые']); // FDC 167746
  food('raisin', 'Изюм', fruit, 420, 299, [3.3, 0.25, 74.82]); // FDC 168165
  food('oat', 'Овсяные хлопья', grains, 135, 370, [13.15, 6.52, 57.6], ['Глютен'], 'vegan', ['овсянка', 'овес']); // FDC 173904
  food('buckwheat', 'Гречневая крупа', grains, 108, 343, [13.25, 3.4, 61.5], [], 'vegan', ['гречка', 'греча']); // FDC 170286
  food('rice', 'Рис кубанский', grains, 145, 350, [6.61, 0.58, 77.94], [], 'vegan', ['рис']); // FDC 168879
  food('millet', 'Пшено', grains, 88, 348, [11.02, 4.22, 64.35]); // FDC 169702
  food('bulgur', 'Булгур', grains, 165, 342, [12.29, 1.33, 63.37], ['Глютен']); // FDC 170688
  food('bread', 'Хлеб пшеничный простой', grains, 164, 250, [10.75, 2.42, 49.68], ['Глютен'], 'vegan', ['хлеб', 'батон']); // FDC 172675
  food('pasta', 'Макароны из твёрдой пшеницы', grains, 155, 350, [13.04, 1.51, 71.47], ['Глютен'], 'vegan', ['макароны', 'паста']); // FDC 168927
  food('lentil', 'Чечевица красная', grains, 215, 350, [23.91, 2.17, 52.3], [], 'vegan', ['чечевица']); // FDC 174284
  food('splitpea', 'Горох колотый', grains, 92, 314, [23.12, 3.89, 39.43], [], 'vegan', ['горох']); // FDC 172428
  food('bean', 'Фасоль консервированная без жидкости', grains, 340, 105, [7.98, 1.05, 15.99], [], 'vegan', ['фасоль']); // FDC 174285
  food('chickpea', 'Нут консервированный без жидкости', grains, 365, 140, [7.05, 2.77, 16.13], [], 'vegan', ['нут']); // FDC 173800
  food('milk', 'Молоко 2,5%', dairy, 112, 52, [2.9, 2.5, 4.8], ['Лактоза'], 'vegetarian', ['молоко']);
  food('curd', 'Творог 5%', dairy, 460, 121, [16, 5, 3], ['Лактоза'], 'vegetarian', ['творог']);
  food('feta', 'Фета с микробиальным ферментом', dairy, 850, 264, [14.21, 21.49, 3.88], ['Лактоза'], 'vegetarian', ['фета', 'сыр фета', 'сыр']); // FDC 173420
  food('cheese', 'Сыр адыгейский', dairy, 730, 240, [19, 16, 1.5], ['Лактоза'], 'vegetarian', ['адыгейский сыр', 'сыр']);
  food('egg', 'Яйца без скорлупы', dairy, 240, 143, [12.56, 9.51, 0.72], ['Яйца'], 'vegetarian', ['яйцо']); // FDC 171287
  food('chicken', 'Куриное филе', meat, 465, 120, [22.5, 2.62, 0], [], 'all', ['курица', 'куриное мясо']); // FDC 171077
  food('turkey', 'Филе индейки', meat, 620, 114, [23.34, 2.33, 0], [], 'all', ['индейка']); // FDC 174515
  food('beef', 'Говядина без кости', meat, 900, 177, [19.2, 10.5, 0.09], ['Красное мясо'], 'all', ['говядина']); // FDC 170817
  food('pollock', 'Филе минтая', meat, 520, 80, [17.17, 0.82, 0], ['Рыба'], 'fish', ['минтай']); // FDC 173725
  food('salmon', 'Филе горбуши', meat, 870, 140, [20.5, 4.4, 0], ['Рыба'], 'fish', ['горбуша', 'лосось']); // FDC 175138
  food('oil', 'Масло подсолнечное', pantry, 190, 884, [0, 100, 0], [], 'vegan', ['подсолнечное масло']); // FDC 171025
  food('seeds', 'Семечки подсолнечника', pantry, 280, 584, [20.78, 51.46, 11.4], [], 'vegan', ['семечки']); // FDC 170562
  food('walnut', 'Грецкий орех', pantry, 950, 654, [15.23, 65.21, 7.01], ['Орехи'], 'vegan', ['грецкие орехи', 'орех грецкий']); // FDC 170187
  food('tahini', 'Тахини', pantry, 900, 595, [17, 53.76, 11.89], ['Кунжут'], 'vegan', ['кунжутная паста']); // FDC 170189
  food('olives', 'Оливки без косточки', pantry, 730, 145, [1.03, 15.32, 0.54], ['Оливки'], 'vegan', ['маслины']); // FDC 169096
  food('honey', 'Мёд', pantry, 620, 304, [0.3, 0, 82.2], ['Мёд'], 'vegetarian'); // FDC 169640

  const commonJS = typeof module === 'object' && module.exports;
  const pantryLibrary = commonJS ? require('./pantry-recipes.js') : root.KubanPantry;
  for (const row of pantryLibrary.ingredients) food(...row);
  const recipes = [];
  function recipe(id, name, meals, equipment, quantities, method, minutes) {
    const ingredients = Object.entries(quantities).map(([key, grams]) => ({
      id: key, name: catalog[key].name, grams, macrosPer100g: catalog[key].macrosPer100g, aliases: catalog[key].aliases
    }));
    const tags = [...new Set(ingredients.flatMap(item => catalog[item.id].tags))];
    const diet = ingredients.reduce((current, item) => {
      const next = catalog[item.id].diet;
      return diets[current] < diets[next] ? next : current;
    }, 'vegan');
    recipes.push({ id, name, meals, equipment, ingredients, method, minutes, tags, diet, ...nutritionFor(ingredients) });
  }

  function nutritionFor(ingredients) {
    const energy = ingredients.reduce((sum, item) => sum + item.grams * catalog[item.id].energy, 0);
    const pricePerPortion = ingredients.reduce((sum, item) => sum + item.grams * catalog[item.id].price, 0);
    const macros = {};
    for (const key of nutrientKeys) {
      // The nutrient data have at most two decimal places per 100 g; round once per portion.
      const units = ingredients.reduce((sum, part) => sum + part.grams * Math.round(part.macrosPer100g[key] * 100), 0);
      macros[key] = Math.round(units / 1000) / 10;
    }
    return { kcal: Math.ceil(energy / 100), macros, pricePerPortion };
  }

  recipe('shakshuka', 'Шакшука со сладким перцем', anyMeal, hob,
    { egg: 100, tomato: 160, pepper: 80, onion: 35, oil: 6, bread: 65 },
    'Нарежьте овощи и потушите их в масле. Сделайте углубления, добавьте яйца и готовьте до схватывания белка и желтка. Подайте с хлебом.');
  recipe('apple-oats', 'Яблочная овсянка с семечками', breakfast, porridge,
    { oat: 70, apple: 140, seeds: 18 }, 'Сварите хлопья на воде. Вмешайте нарезанное яблоко и посыпьте семечками.');
  recipe('rice-pumpkin', 'Рисовая каша с тыквой', breakfast, porridge,
    { rice: 76, pumpkin: 150, raisin: 25, seeds: 12 }, 'Нарежьте тыкву кубиками и сварите её вместе с рисом на воде. В конце добавьте изюм и семечки.');
  recipe('curd-pear', 'Творог с грушей и грецким орехом', breakfast, cold,
    { curd: 190, pear: 130, walnut: 20, honey: 8 }, 'Нарежьте грушу и разложите поверх творога. Добавьте дроблёные орехи и мёд.');
  recipe('millet-apple', 'Пшённая каша с яблоком и изюмом', breakfast, porridge,
    { millet: 70, apple: 120, raisin: 28, seeds: 16 }, 'Промойте пшено и сварите на воде. Добавьте нарезанное яблоко и изюм, подайте с семечками.');
  recipe('cheese-toast', 'Бутерброды с адыгейским сыром', breakfast, cold,
    { bread: 90, cheese: 90, cucumber: 110, dill: 5 }, 'Выложите огурец и сыр ломтиками на хлеб. Добавьте укроп.');
  recipe('banana-oats', 'Ночная овсянка с бананом', breakfast, cold,
    { oat: 68, banana: 120, seeds: 20 }, 'Залейте хлопья питьевой водой и оставьте на ночь в холодильнике. Перед подачей добавьте банан и семечки.');
  recipe('pumpkin-curd', 'Творог с печёной тыквой и яблоком', breakfast, oven,
    { curd: 160, pumpkin: 130, apple: 130, walnut: 18 }, 'Запеките кусочки тыквы и яблока до мягкости. Выложите на творог и посыпьте орехами.');
  recipe('buckwheat-pear', 'Гречневая каша с грушей', breakfast, porridge,
    { buckwheat: 80, pear: 150, seeds: 18 }, 'Сварите гречку на воде, добавьте спелую грушу кубиками и семечки.');
  recipe('herb-omelette', 'Омлет с кабачком и сыром', breakfast, hob,
    { egg: 100, milk: 45, zucchini: 120, cheese: 55, oil: 5, bread: 50 },
    'Потушите кабачок в масле. Влейте яйца с молоком, добавьте сыр и готовьте под крышкой, пока яйца полностью не схватятся. Подайте с хлебом.');

  recipe('chicken-buckwheat', 'Гречка с курицей и огурцом', both, hob,
    { buckwheat: 95, chicken: 150, carrot: 65, onion: 35, cucumber: 75, oil: 10 },
    'Обжарьте нарезанное куриное филе с луком и морковью. Всыпьте гречку, залейте водой и тушите до готовности крупы и курицы. Подайте с ломтиками огурца.');
  recipe('lentil-soup', 'Чечевичный суп с томатами', both, hob,
    { lentil: 90, tomato: 130, onion: 40, carrot: 65, oil: 9, potato: 110 },
    'Нарежьте овощи, прогрейте лук и морковь в масле. Добавьте томаты, картофель, чечевицу и воду. Варите до мягкости.');
  recipe('salmon-rice', 'Горбуша с кубанским рисом', both, oven,
    { salmon: 170, rice: 85, greenBean: 100, oil: 9, lemon: 12, dill: 4 },
    'В глубокой форме залейте рис водой, накройте и запекайте до полуготовности. Сверху положите фасоль, рыбу и масло. Готовьте до мягкости риса и полной готовности рыбы. Добавьте лимон и укроп.');
  recipe('greek-salad', 'Греческий салат с хлебом', both, cold,
    { cucumber: 110, tomato: 150, pepper: 70, feta: 95, olives: 25, oil: 8, bread: 65 },
    'Крупно нарежьте овощи, добавьте фету и оливки. Заправьте маслом и подайте с хлебом.');
  recipe('hummus', 'Хумус с овощами и хлебом', anyMeal, cold,
    { chickpea: 130, tahini: 18, lemon: 12, garlic: 3, oil: 5, carrot: 65, cucumber: 70, bread: 55 },
    'Разомните готовый нут с тахини, рубленым чесноком, соком лимона, маслом и ложкой воды. Нарежьте овощи соломкой и подайте с хлебом.');
  recipe('tabbouleh', 'Табуле с булгуром и зеленью', both, porridge,
    { bulgur: 85, tomato: 120, cucumber: 90, parsley: 20, lemon: 15, oil: 12, chickpea: 70 },
    'Сварите булгур и остудите. Добавьте мелко нарезанные овощи, петрушку и готовый нут. Заправьте маслом и соком лимона.');
  recipe('ratatouille', 'Рататуй с картофелем', both, anyBake,
    { eggplant: 100, zucchini: 100, tomato: 120, potato: 240, oil: 15, bean: 105, garlic: 3 },
    'Выложите ломтики овощей слоями, добавьте готовую фасоль, чеснок, масло и немного воды. Запекайте или тушите под крышкой до мягкости картофеля.');
  recipe('kuban-borscht', 'Кубанский борщ с говядиной', both, hob,
    { beef: 125, cabbage: 90, beet: 75, potato: 140, tomato: 70, carrot: 40, onion: 30, oil: 7, bread: 55 },
    'Сварите говядину. Нарежьте капусту и картофель, добавьте в бульон. Потушите остальные овощи с маслом, соедините с бульоном и доведите до готовности. Подайте с хлебом.');
  recipe('rice-peppers', 'Сладкие перцы с индейкой и рисом', both, anyBake,
    { pepper: 190, rice: 70, turkey: 155, tomato: 100, onion: 45, oil: 10 },
    'Мелко нарежьте индейку и лук, смешайте с промытым рисом. Наполните половинки перцев. Добавьте томаты, воду и масло, накройте и тушите или запекайте до полной готовности риса и мяса.');
  recipe('fish-potatoes', 'Минтай с картофелем и укропом', both, ['Плита', 'Духовка', 'Пароварка', 'Мультиварка', 'Аэрогриль'],
    { pollock: 190, potato: 320, carrot: 90, oil: 13, dill: 6 },
    'Нарежьте картофель и морковь небольшими кусочками. Готовьте на пару, запекайте или тушите с небольшим количеством воды. Добавьте филе и доведите рыбу до полной готовности. Подайте с маслом и укропом.');
  recipe('buckwheat-cabbage', 'Гречка с капустой и фасолью', both, hob,
    { buckwheat: 85, cabbage: 150, bean: 125, carrot: 65, oil: 11 },
    'Нашинкуйте капусту и морковь, прогрейте в масле. Добавьте гречку и воду, тушите под крышкой. В конце добавьте готовую фасоль и прогрейте.');
  recipe('rice-pulse', 'Рис с чечевицей и тыквой', both, hob,
    { rice: 72, lentil: 60, pumpkin: 135, carrot: 55, oil: 10 },
    'Соедините промытые крупу и чечевицу, нарезанные овощи, масло и воду. Готовьте под крышкой до мягкости.');
  recipe('pea-potato', 'Гороховая похлёбка с картофелем', both, hob,
    { splitpea: 90, potato: 150, carrot: 80, onion: 45, oil: 9, dill: 5 },
    'Промойте горох, залейте водой и сварите почти до мягкости. Добавьте нарезанные овощи, доварите и заправьте маслом и укропом.');
  recipe('bean-salad', 'Фасолевый салат с перцем и семечками', both, cold,
    { bean: 220, pepper: 110, cucumber: 120, seeds: 30, oil: 9, dill: 5 },
    'Нарежьте перец и огурец. Смешайте с готовой фасолью, семечками и укропом. Заправьте маслом.');
  recipe('pasta-chicken', 'Макароны с курицей и томатами', both, hob,
    { pasta: 90, chicken: 145, tomato: 130, garlic: 4, oil: 10, parsley: 4 },
    'Сварите макароны. Отдельно обжарьте кусочки курицы в масле, добавьте нарезанные томаты и чеснок. Протушите до полной готовности курицы, смешайте с макаронами и петрушкой.');
  recipe('beet-buckwheat', 'Гречка со свёклой и адыгейским сыром', both, hob,
    { buckwheat: 85, beet: 150, cheese: 90, oil: 8, dill: 4 },
    'Натрите свёклу, потушите с маслом и добавьте промытую гречку. Влейте воду, сварите крупу. Подайте с сыром и укропом.');
  recipe('potato-skillet', 'Картофель с кабачком, яйцом и сыром', both, hob,
    { egg: 100, zucchini: 130, potato: 215, cheese: 60, oil: 9, dill: 5 },
    'Обжарьте тонкие ломтики картофеля и кабачка до мягкости. Добавьте яйца и сыр, накройте до полной готовности яиц. Посыпьте укропом.');
  recipe('bean-borscht', 'Борщ с фасолью и свежей капустой', both, hob,
    { bean: 180, cabbage: 100, beet: 80, potato: 180, carrot: 45, tomato: 60, oil: 10, dill: 5 },
    'Нашинкуйте капусту и нарежьте картофель. Варите в воде, пока готовится заправка из свёклы, томата, моркови и масла. Соедините с фасолью, доведите до мягкости и добавьте укроп.');
  recipe('millet-vegetables', 'Пшено с овощами и нутом', both, porridge,
    { millet: 80, chickpea: 110, pumpkin: 125, carrot: 60, oil: 9 }, 'Промойте пшено, добавьте нарезанные овощи и воду. Готовьте до мягкости. В конце вмешайте готовый нут и масло.');
  recipe('turkey-cabbage', 'Тушёная капуста с индейкой', both, hob,
    { turkey: 170, cabbage: 200, potato: 160, carrot: 65, tomato: 80, oil: 11 },
    'Прогрейте кусочки индейки в масле. Добавьте нашинкованную капусту, картофель, морковь, томат и немного воды. Тушите до полной готовности мяса и овощей.');
  recipe('banana-smoothie', 'Банановый смузи с овсянкой', breakfast, ['Блендер'],
    { banana: 150, oat: 65, seeds: 15 }, 'Измельчите семечки и хлопья в блендере. Добавьте банан и питьевую воду, взбейте до желаемой густоты.');

  const library = commonJS ? require('./recipe-library.js') : root.KubanRecipeLibrary;
  const kitchen = commonJS ? require('./kitchen-recipes.js') : root.KubanKitchenRecipes;
  for (const item of recipes) Object.assign(item, library.baseDetails[item.id]);
  function addCard(item) {
    recipe(item.id, item.name, item.meals, item.equipment, item.quantities, item.method, item.minutes);
    const card = recipes[recipes.length - 1];
    Object.assign(card, { category: item.category, minimalPrep: item.minimalPrep, snackKind: item.snackKind });
    if (item.grillBatch) card.grillBatch = item.grillBatch;
  }
  for (const item of [...library.extraRecipes, ...pantryLibrary.extraRecipes]) addCard(item);
  for (const item of kitchen.combinations(recipes)) addCard(item);
  const skilletMeals = new Set(['shakshuka','herb-omelette','pepper-egg-curd','oat-curd-pancake',
    'bean-egg-bread','chicken-egg-fold','turkey-egg-tomato','fish-egg-scramble','quick-chicken-eggy-bread',
    'chicken-apple-compote','skillet-chicken-flatbread','chicken-flatbread-turnover']);
  for (const item of recipes) {
    if (skilletMeals.has(item.id)) item.equipment = [...item.equipment,'Сковорода на плите'];
    item.minimalPrep = item.minimalPrep ?? (!item.equipment.length && item.minutes <= 15);
    if (!item.category) {
      if (/суп|борщ|похл[её]бка|уха\b/i.test(item.name)) item.category = 'Супы';
      else if (/салат|табуле|винегрет/i.test(item.name)) item.category = 'Салаты';
      else if (item.equipment.includes('Электрогриль')) item.category = 'На гриле';
      else if (item.meals.length === 1 && item.meals[0] === 'breakfast') item.category = 'Завтраки';
      else item.category = 'Основные блюда';
    }
  }

  // Alternatives keep each recipe's ingredients and cooking technique. The larger
  // protein serving displaces a little garnish; vegetables are retained.
  // Each row gives the minimum starting weight, maximum serving and increment (g).
  const proteinPortions = {
    chicken: [80, 300, 55], turkey: [80, 300, 55], pollock: [90, 280, 55], salmon: [90, 260, 45],
    beef: [80, 230, 40], curd: [100, 270, 45], chickpea: [90, 240, 40], bean: [90, 255, 45],
    lentil: [40, 115, 20], splitpea: [45, 110, 20]
  };
  const portions = new Map();
  function choicesFor(item) {
    if (portions.has(item.id)) return portions.get(item.id);
    const variants = [item];
    const source = item.ingredients.find(part => {
      const settings = proteinPortions[part.id];
      return settings && part.grams >= settings[0] && part.grams < settings[1] - 10;
    });
    if (source) {
      const [, ceiling, step] = proteinPortions[source.id];
      let previous = source.grams;
      const increments = ['chicken','turkey'].includes(source.id) ? [25,step,step*2] : [step,step*2];
      for (const increment of increments) {
        const target = Math.min(source.grams + increment, ceiling);
        if (target === previous) break;
        previous = target;
        const increase = target - source.grams;
        const ingredients = item.ingredients.map(part => {
          let grams = part.grams;
          if (part === source) grams = target;
          else if (['rice', 'pasta', 'millet', 'bulgur', 'buckwheat'].includes(part.id)) {
            grams -= Math.min(Math.max(0, grams - 45), Math.round(increase * 0.36));
          } else if (part.id === 'potato') {
            grams -= Math.min(Math.max(0, grams - 110), increase);
          } else if (part.id === 'oil' || part.id === 'walnut') {
            grams -= Math.min(Math.max(0, grams - (part.id === 'oil' ? 5 : 10)), Math.round(increase * 0.1));
          }
          return { ...part, grams };
        });
        variants.push({ ...item, ingredients, ...nutritionFor(ingredients),
          portionNote: source.name + ' — ' + target + ' г на взрослую порцию.' });
      }
    }
    portions.set(item.id, variants);
    return variants;
  }

  // Normalization deliberately matches known whole terms, never an arbitrary substring.
  const normalize = value => String(value).toLocaleLowerCase('ru').trim().replace(/ё/g, 'е').replace(/\s+/g, ' ');
  const exclusionTerms = new Map();
  function defineTerm(term, ids) {
    const key = normalize(term);
    const matched = exclusionTerms.get(key) || new Set();
    for (const id of ids) matched.add(id);
    exclusionTerms.set(key, matched);
  }
  const foods = Object.values(catalog);
  const exclusionLabels = ['Орехи', 'Глютен', 'Лактоза', 'Арахис', 'Морепродукты', 'Яйца', 'Мёд', 'Соя', 'Рыба', 'Цитрусовые', 'Кунжут', 'Грибы', 'Лук', 'Чеснок', 'Оливки', 'Баклажаны', 'Кинза', 'Острое', 'Сахар', 'Свинина', 'Красное мясо', 'Кофеин', 'Тофу'];
  for (const label of exclusionLabels) defineTerm(label, foods.filter(f => f.tags.includes(label)).map(f => f.id));
  for (const item of foods) {
    for (const tag of item.tags) defineTerm(tag, [item.id]);
    for (const alias of [item.name, ...item.aliases]) defineTerm(alias, [item.id]);
  }
  for (const term of ['молоко', 'молочное', 'молочные продукты', 'белок коровьего молока']) {
    defineTerm(term, foods.filter(f => f.tags.includes('Лактоза')).map(f => f.id));
  }
  defineTerm('мясо', foods.filter(f => f.diet === 'all').map(f => f.id));
  defineTerm('птица', ['chicken', 'turkey']);
  defineTerm('сахар', ['honey']);
  defineTerm('бобовые', ['bean', 'greenBean', 'splitpea', 'lentil', 'chickpea']);
  defineTerm('пшеница', ['bulgur', 'bread', 'pasta']);
  function exclusionsFor(terms) {
    const excluded = new Set();
    const unknown = [];
    for (const term of terms) {
      const key = normalize(term);
      if (!key) continue;
      const ids = exclusionTerms.get(key);
      if (!ids) unknown.push(String(term));
      else for (const id of ids) excluded.add(id);
    }
    return { excluded, unknown };
  }

  const tasteIDs = ['hummus', 'tabbouleh', 'ratatouille', 'lentil-soup', 'greek-salad', 'shakshuka', 'salmon-rice', 'chicken-buckwheat'];
  const byID = new Map(recipes.map(r => [r.id, r]));
  function tasteOptions(diet = 'all') {
    return tasteIDs.map(id => byID.get(id)).filter(r => diets[r.diet] <= diets[diet]);
  }

  // Prices use 1/100000 ruble and weights use 1/100 gram until display.
  // That retains fractional child portions without rounding each ingredient or meal.
  const rubleUnits = 100000;
  const toKopecks = value => Math.round(value / 1000);
  const reject = (status, message, details = {}) => ({ ok: false, status, message, ...details });
  function readMacroLimits(value) {
    const isRecord = candidate => candidate !== null && typeof candidate === 'object' && !Array.isArray(candidate);
    const invalid = message => reject('invalid', message, { editStep: 4 });
    if (value != null && !isRecord(value)) return invalid('Проверьте введённые границы БЖУ.');
    const limits = {};
    for (const key of nutrientKeys) {
      const bounds = value?.[key];
      if (bounds != null && !isRecord(bounds)) return invalid('Проверьте границы для ' + nutrientNames[key] + '.');
      limits[key] = { min: null, max: null };
      for (const endpoint of ['min', 'max']) {
        const raw = bounds?.[endpoint];
        if (raw == null || (typeof raw === 'string' && !raw.trim())) continue;
        const text = typeof raw === 'string' ? raw.trim().replace(',', '.') : '';
        const grams = typeof raw === 'number' ? raw : (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN);
        if (!Number.isSafeInteger(grams * 10) || grams < 0) {
          return invalid('Границы для ' + nutrientNames[key] + ' задаются неотрицательными числами с точностью до 0,1 г.');
        }
        limits[key][endpoint] = grams;
      }
      const { min, max } = limits[key];
      if (min !== null && max !== null && min > max) return invalid('Минимум для ' + nutrientNames[key] + ' больше максимума.');
    }
    return { ok: true, limits };
  }

  // For a high protein minimum most light dishes cannot fill the remaining
  // slot. Each 10 g band retains the original cost or preference ordering.
  function proteinThresholds(list) {
    const bands = [list];
    for (const entry of list) {
      for (let band = 1; band <= Math.floor(entry.p / 100); band++) {
        (bands[band] ||= []).push(entry);
      }
    }
    return bands;
  }
  function compilePattern(groups, favoriteSlot = -1) {
    const ordered = groups.map((list, slot) => ({ slot, list: [...list].sort((a, b) => a.cost - b.cost) }))
      .sort((a, b) => a.list.length - b.list.length);
    const tail = new Array(ordered.length + 1);
    tail[ordered.length] = { cost: 0, kcal: 0, minP: 0, maxP: 0, minF: 0, maxF: 0, minC: 0, maxC: 0 };
    for (let i = ordered.length - 1; i >= 0; i--) {
      const next = tail[i + 1], list = ordered[i].list;
      const field = key => list.map(item => item[key]);
      const p = field('p'), f = field('f'), c = field('c');
      tail[i] = {
        cost: next.cost + list[0].cost, kcal: next.kcal + Math.min(...field('kcal')),
        minP: next.minP + Math.min(...p), maxP: next.maxP + Math.max(...p),
        minF: next.minF + Math.min(...f), maxF: next.maxF + Math.max(...f),
        minC: next.minC + Math.min(...c), maxC: next.maxC + Math.max(...c)
      };
    }
    return { ordered, tail, favoriteSlot, proteinBands: ordered.map(g => proteinThresholds(g.list)) };
  }

  function numericBounds(limits) {
    return nutrientKeys.flatMap(key => [Math.round((limits[key].min ?? 0) * 10), Math.round((limits[key].max ?? Infinity) * 10)]);
  }

  // Exact branch-and-bound over up to four slots. The suffix bounds are optimistic,
  // so pruning cannot discard a feasible day or a cheaper budget witness.
  function findDay(profile, bounds, scoring = null, distinct = false) {
    const [minP, maxP, minF, maxF, minC, maxC] = bounds;
    const cap = profile.cap ?? Infinity;
    let winner = null, bestCost = Infinity, bestScore = -Infinity;
    for (const pattern of profile.patterns) {
      const { ordered, tail, favoriteSlot } = pattern;
      const groups = scoring ? ordered.map(({ slot, list }) => list.map(v => ({
        ...v, score: scoring.scoreByID.get(v.item.id)[slot] - (v.item.portionNote ? 5 : 0)
      })).sort((a, b) => b.score - a.score || a.cost - b.cost)) : ordered.map(g => g.list);
      const bands = scoring && minP ? groups.map(proteinThresholds) : pattern.proteinBands;
      const n = groups.length, picked = new Array(n), used = new Array(n);
      const top = new Array(n + 1).fill(0);
      if (scoring) for (let i = n - 1; i >= 0; i--) top[i] = top[i + 1] + groups[i][0].score;
      function visit(depth, cost, kcal, p, f, c, score) {
        const t = tail[depth], cheapest = cost + t.cost;
        if (kcal + t.kcal > cap || p + t.maxP < minP || p + t.minP > maxP ||
            f + t.maxF < minF || f + t.minF > maxF || c + t.maxC < minC || c + t.minC > maxC) return;
        let possible = score;
        if (scoring) {
          if (cheapest > scoring.budget) return;
          possible += top[depth] - Math.max(0, cheapest - scoring.ideal) / rubleUnits;
          if (possible < bestScore || (possible === bestScore && cheapest >= bestCost)) return;
        } else if (cheapest >= bestCost) return;
        if (depth === n) {
          bestScore = possible; bestCost = cost;
          winner = { picks: picked.slice(), kcal, macros: { protein: p / 10, fat: f / 10, carbs: c / 10 },
            cost, favoriteSlot, isTreatDay: profile.treat, cap: profile.cap };
          return;
        }
        const next = tail[depth + 1];
        const level = Math.floor((minP - p - next.maxP) / 100);
        const options = level > 0 ? (bands[depth][level] || []) : groups[depth];
        for (const v of options) {
          // Lists are ordered by the objective at this depth. Once even the
          // optimistic suffix cannot improve the winner, later entries cannot.
          if (!scoring && cost + v.cost + tail[depth + 1].cost >= bestCost) break;
          if (scoring && score + v.score + top[depth + 1] < bestScore) break;
          let repeated = false;
          if (distinct || scoring) for (let i = 0; i < depth; i++) if (used[i] === v.item.id) { repeated = true; break; }
          if (distinct && repeated) continue;
          used[depth] = v.item.id; picked[ordered[depth].slot] = v.item;
          visit(depth + 1, cost + v.cost, kcal + v.kcal, p + v.p, f + v.f, c + v.c,
            scoring ? score + v.score - (repeated ? 200 : 0) : 0);
        }
      }
      visit(0, 0, 0, 0, 0, 0, 0);
    }
    return winner;
  }

  function witnessWeek(profiles, limits, distinct = false) {
    const bounds = numericBounds(limits), witnesses = [];
    let cost = 0;
    for (const profile of profiles) {
      const day = findDay(profile, bounds, null, distinct);
      if (!day) return null;
      cost += day.cost * profile.count;
      witnesses.push(day);
    }
    return { cost, witnesses };
  }

  function weekSeed(weekStart) {
    let seed = 0;
    for (const character of String(weekStart || '')) seed = (31 * seed + character.charCodeAt(0)) >>> 0;
    return seed;
  }

  function dayProfile(profiles,treatDays,index) {
    return profiles.findIndex(p => p.treat === treatDays.has(index) && (!p.dayIndices || p.dayIndices.has(index)));
  }

  const previousDishPenalty = 10000;
  function planWeek(profiles, treatDays, bounds, minimum, funds, likes, slotsCount, seed, storeItems, retail, previousDishes) {
    const uses = new Map(), lastSeen = new Map(), schedule = [];
    let remainingMinimum = minimum.cost;
    for (let index = 0; index < weekdays.length; index++) {
      const profileIndex = dayProfile(profiles,treatDays,index);
      const profile = profiles[profileIndex], cheapest = minimum.witnesses[profileIndex];
      remainingMinimum -= cheapest.cost;
      const scoreByID = new Map();
      // With hundreds of dishes, a different ID can still be the same kind of
      // lunch every day. Rotate the food group and hot/cold preparation by slot.
      // Retail weeks rotate after whole-pack pricing in varyRetailWeek.
      const recent = retail ? [] : schedule.slice(-3);
      [...recipes,...storeItems].forEach((item, sequence) => {
        const count = uses.get(item.id) || 0, gap = index - (lastSeen.get(item.id) ?? -10);
        const base = (likes.has(item.id) ? 45 : 0) - count * 65 - Math.max(0, 4 - gap) * 13
          - (previousDishes?.has(item.id) ? previousDishPenalty : 0);
        const scores = Array.from({ length: slotsCount }, (_, slot) => {
          let variety = 0;
          for (const day of recent) {
            const previous = day.picks[slot];
            if (!previous) continue;
            if (previous.diet === item.diet) variety -= 5;
            if (Boolean(previous.equipment?.length) === Boolean(item.equipment?.length)) variety -= 3;
          }
          return base + variety + (sequence * (17 + slot * 6 + seed % 13) + (index + seed % 7) * (sequence + 7)) % 31;
        });
        scoreByID.set(item.id, scores);
      });
      const ideal = cheapest.cost + (funds - remainingMinimum - cheapest.cost) / (weekdays.length - index);
      const day = findDay(profile, bounds, { scoreByID, budget: funds - remainingMinimum, ideal });
      schedule.push(day);
      funds -= day.cost;
      for (const item of day.picks) {
        uses.set(item.id, (uses.get(item.id) || 0) + 1);
        lastSeen.set(item.id, index);
      }
    }
    return schedule;
  }

  function cloneLimits(limits) {
    return Object.fromEntries(nutrientKeys.map(key => [key, { ...limits[key] }]));
  }

  function macroFailure(profiles, limits, funds) {
    const blank = Object.fromEntries(nutrientKeys.map(key => [key, { min: null, max: null }]));
    const ordinary = witnessWeek(profiles, blank);
    const diverse = witnessWeek(profiles, blank, true);
    const distinct = Boolean(diverse && diverse.cost <= Math.max(funds, ordinary.cost));
    const base = distinct ? diverse : ordinary;
    const budgetCeiling = Math.max(funds, base.cost);
    const feasible = candidate => {
      const week = witnessWeek(profiles, candidate, distinct);
      return week && week.cost <= budgetCeiling ? week : null;
    };
    const requested = nutrientKeys.flatMap(key => ['min', 'max'].filter(bound => limits[key][bound] !== null)
      .map(bound => ({ key, bound, from: limits[key][bound] })));
    const endpointValue = (week, key, bound) => {
      const values = week.witnesses.map(day => day.macros[key]);
      return bound === 'min' ? Math.min(...values) : Math.max(...values);
    };
    let best = null, bestDistance = Infinity;
    for (const { key, bound, from } of requested) {
      const trial = cloneLimits(limits);
      trial[key][bound] = null;
      const initial = feasible(trial);
      if (!initial) continue;
      const extents = { protein: ['minP','maxP'], fat: ['minF','maxF'], carbs: ['minC','maxC'] }[key];
      const target = from * 10;
      // A finite physical bound keeps even very large input values cheap to search.
      let bad = bound === 'min'
        ? Math.min(target, 1 + Math.min(...profiles.map(p => Math.max(...p.patterns.map(t => t.tail[0][extents[1]])))))
        : Math.max(target, Math.max(...profiles.map(p => Math.min(...p.patterns.map(t => t.tail[0][extents[0]])))) - 1);
      let good = Math.round(endpointValue(initial, key, bound) * 10);
      for (let i = 0; i < 8 && Math.abs(bad - good) > 1; i++) {
        const mid = Math.floor((good + bad) / 2);
        trial[key][bound] = mid / 10;
        if (feasible(trial)) good = mid;
        else bad = mid;
      }
      trial[key][bound] = good / 10;
      const distance = Math.abs(from - trial[key][bound]) / Math.max(1, from);
      if (distance < bestDistance) { best = trial; bestDistance = distance; }
    }
    if (!best) {
      best = cloneLimits(limits);
      for (const { key, bound, from } of requested) {
        const achieved = endpointValue(base, key, bound);
        best[key][bound] = bound === 'min' ? Math.min(from, achieved) : Math.max(from, achieved);
      }
    }
    const changes = [], labels = [];
    for (const { key, bound, from } of requested) {
      const value = best[key][bound];
      if (value === from) continue;
      const step = value >= 25 ? 5 : 1;
      // A distant impossible target, e.g. 500 g/day, should leave room for several
      // days of different dishes as well as different dishes within one day.
      const room = value >= 25 && Math.abs(from - value) > value * 0.1 ? value * 0.02 : 0;
      const to = value < 5 ? value : (bound === 'min' ? Math.floor((value - room) / step) : Math.ceil((value + room) / step)) * step;
      best[key][bound] = to;
      changes.push({ key, bound, from, to });
      labels.push((bound === 'min' ? 'минимум ' : 'максимум ') + nutrientNames[key] + ' — ' + to.toLocaleString('ru') + ' г');
    }
    const verified = witnessWeek(profiles, best, distinct);
    const suggestion = { macroLimits: best, changes };
    if (verified.cost > funds) {
      suggestion.budget = Math.ceil(verified.cost / rubleUnits);
      labels.push('бюджет на неделю — ' + suggestion.budget.toLocaleString('ru') + ' ₽');
    }
    suggestion.message = 'Для всей недели подойдут ' + labels.join(', ') + '.';
    return reject('macros', 'При выбранных блюдах и калорийности не удалось соблюсти все дневные границы БЖУ.', { editStep: 4, suggestion });
  }

  function assemble(schedule, types, sizes, kcalLimit, macroLimits, maxCookMinutes, stores) {
    const totals = new Map();
    const storeFoods = new Map();
    const info = id => storeFoods.get(id) || catalog[id];
    let fullCost = 0;
    const days = schedule.map((choice, index) => {
      const beforeDay = toKopecks(fullCost);
      const meals = choice.picks.map((item, slot) => {
        const size = sizes[slot] ?? 100;
        const beforeMeal = toKopecks(fullCost);
        fullCost += size * item.pricePerPortion;
        const ingredients = item.ingredients.map(part => {
          const weight = Math.round(size * part.grams);
          totals.set(part.id, (totals.get(part.id) || 0) + weight);
          if (item.readyProduct) storeFoods.set(part.id,{name:item.name,category:item.readyProduct.category || 'Готовая еда',
            price:item.rubPerKg,sku:String(item.readyProduct.id),readyProduct:item.readyProduct});
          return { id: part.id, name: part.name, grams: weight / 100, ...(part.sku ? {sku:part.sku} : {}) };
        });
        return { id: item.id, type: types[slot] || 'snack', name: item.name, method: item.method, minutes: item.minutes,
          ...(item.readyProduct ? {isStoreTreat:true,storeTreatKind:item.storeTreatKind,readyProduct:item.readyProduct,portionGrams:item.portionGrams} : {}),
          ...(item.isWeekdayDessert ? {isWeekdayDessert:true,reviewed:item.reviewed} : {}),
          ...(item.isProteinSnack ? {isProteinSnack:true,isProteinRepair:true,portionGrams:item.portionGrams} : {}),
          isTreatMeal: slot === choice.favoriteSlot, snackKind: item.snackKind || null,
          equipment: [...item.equipment], portionNote: item.portionNote || '',
          kcal: item.kcal, macros: { ...item.macros }, servings: size / 100,
          cost: item.readyProduct && item.rubPerKg == null ? null : (toKopecks(fullCost) - beforeMeal) / 100, ingredients };
      });
      return { day: weekdays[index], isTreatDay: Boolean(choice.isTreatDay), kcalLimit: choice.cap,
        kcal: choice.kcal, macros: { ...choice.macros }, cost: meals.some(m => m.cost === null) ? null : (toKopecks(fullCost) - beforeDay) / 100, meals };
    });
    const sorted = [...totals].sort(([a], [b]) => info(a).category.localeCompare(info(b).category, 'ru')
      || info(a).name.localeCompare(info(b).name, 'ru'));
    // Carry fractions of a kopeck across displayed rows. Every displayed sum reconciles.
    let basketCost = 0;
    const shopping = sorted.map(([id, weight]) => {
      const { name, category, price, sku, readyProduct } = info(id);
      const before = toKopecks(basketCost);
      basketCost += weight * price;
      return { id, name, category, grams: weight / 100, rubPerKg: price, cost: price == null ? null : (toKopecks(basketCost) - before) / 100,
        ...(sku ? {sku,readyProduct} : {}) };
    });
    return { ok: true, status: 'ok', days, shopping, totalCost: shopping.some(r => r.cost === null) ? null : toKopecks(fullCost) / 100,
      kcalLimit, macroLimits, maxCookMinutes, stores: [...stores] };
  }

  // Rotate whole days together: a cheaper lunch can fund another recipe at dinner,
  // and two meals can finish a package that neither would justify in isolation.
  function varyRetailWeek(input, week, products, pricing, cap) {
    const ordinarySlots = week.days[0].meals.filter(m=>!m.isProteinSnack && !(m.isStoreTreat && m.storeTreatKind==='dessert'));
    const types = ordinarySlots.map(m=>m.type);
    const sizes = ordinarySlots.map(m=>Math.round(m.servings*100));
    const allMeals = week.days.flatMap(d => d.meals).filter(m => m.type !== 'snack');
    const startingCost = pricing.quote(week.shopping,products,input.retailExtras).totalKop;
    if (startingCost === null) return week;
    if (!week.includeSnacks && startingCost <= cap && new Set(allMeals.map(m => m.id)).size === allMeals.length) return week;
    const [minProtein, maxProtein, minFat, maxFat, minCarbs, maxCarbs] = numericBounds(week.macroLimits);
    const favorites = new Set(week.favoriteMealIds), likes = new Set(input.likes || []);
    const stocked = new Set(products.map(p => p.ingredientId));
    for (const [id, grams] of Object.entries(input.retailPantry || {})) if (grams > 0) stocked.add(id);
    const pool = filteredFoods(input).filter(r => kitchenFits(r,Number(input.maxCookMinutes),input.minimalCooking)
      && r.ingredients.every(p => stocked.has(p.id)));
    const byId = new Map(recipes.map(r => [r.id,r]));
    const fixedItems = [...(input._storeItems || []),...(input._weekdayItems?.values() || []),...(input._pins || []).map(p=>p.item),...(input._proteinSnacks || [])];
    const fixedDays = new Set([...(input._pins || []),...(input._lockedFavorites || [])].map(p=>p.day));
    const skuByFood = new Map(week.shopping.filter(r=>r.sku).map(r=>[r.id,r.sku]));
    const useVariants = week.macroLimits.protein.min !== null;
    const options = types.map(type => pool.filter(r => r.meals.includes(type) &&
      (!input._avoidPrevious?.has(r.id) || (type !== 'snack' && week.treatDaysPerWeek && favorites.has(r.id))) &&
      (type !== 'snack' || !week.snackKinds.length || week.snackKinds.includes(r.snackKind)))
      .flatMap(r => useVariants && type !== 'snack' ? choicesFor(r) : [r]));
    const schedule = week.days.map(d => ({
      cap:d.kcalLimit, isTreatDay:d.isTreatDay, favoriteSlot:d.meals.findIndex(m => m.isTreatMeal), kcal:d.kcal, macros:d.macros,
      picks:d.meals.map(m => fixedItems.find(v=>v.id===m.id && v.portionGrams===m.portionGrams) ||
        choicesFor(byId.get(m.id)).find(v => (v.portionNote || '') === m.portionNote))
    }));
    const originalSchedule = schedule.slice();
    const totals = new Map(), counts = new Map(), priceTables = new Map();
    function account(picks, sign) {
      picks.forEach((item,slot) => {
        counts.set(item.id,(counts.get(item.id) || 0) + sign);
        for (const p of item.ingredients) totals.set(p.id,(totals.get(p.id) || 0) + sign * Math.round((sizes[slot] ?? 100) * p.grams));
      });
    }
    // Packs for a recipe ingredient are independent of other recipe ingredients.
    // Cache exact quotes in integer hundredths of a gram. Extras are paid only once.
    function ingredientPrice(id, weight) {
      if (!priceTables.has(id)) {
        const offers = products.filter(p => p.ingredientId === id);
        const extras = Object.fromEntries(offers.map(p => [p.id,input.retailExtras?.[p.id] || 0]));
        priceTables.set(id,{offers,extras,memo:new Map()});
      }
      const {offers,extras,memo} = priceTables.get(id);
      if (!memo.has(weight)) {
        const q = pricing.quote(weight ? [{id,grams:weight/100}] : [],offers,extras);
        memo.set(weight,q.totalKop ?? Infinity);
      }
      return memo.get(weight);
    }
    let basket = startingCost;
    for (const day of schedule) account(day.picks,1);
    const seed = weekSeed(input.weekStart);
    const repeatPenalty = 2000;
    const candidateLimit = 35000;
    const nutrient = (item,key) => Math.round(item.macros[key] * 10);
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (let pos = 0; pos < schedule.length; pos++) {
        const i = (seed % 7 + pos * 3 + pass) % 7;
        const day = schedule[i];
        if (fixedDays.has(i) || day.picks.some(p=>p.readyProduct || p.isProteinSnack) ||
            (input._storeItems?.length && day.favoriteSlot>=0)) continue;
        account(day.picks, -1);
        const rows = [...totals].filter(([,weight]) => weight > 0).map(([id,weight]) => ({id, sku:skuByFood.get(id),grams:weight / 100}));
        const remaining = pricing.quote(rows, products, input.retailExtras).totalKop;
        if (remaining === null) {
          account(day.picks, 1);
          continue;
        }
        const nearby = new Set([schedule[i - 1], schedule[i + 1]].filter(Boolean).flatMap(d => d.picks.map(r => r.id)));
        const scoreById = id => {
          const n = counts.get(id) || 0;
          return (n === 0 ? 700 : 0) - n * 60 - (nearby.has(id) ? 20 : 0) + (likes.has(id) ? 25 : 0)
            - (input._preferNew?.has(id) ? previousDishPenalty : 0);
        };
        const scoreOf = picks => picks.reduce((s,r) => s + scoreById(r.id),0)
          - (picks.length - new Set(picks.map(r => r.id)).size) * repeatPenalty;
        let bestScore = scoreOf(day.picks), bestCost = basket, best = day;
        const reducingCost = basket > cap;
        const ceiling = Math.max(basket,cap);
        const groups = options.map((items,slot) => {
          const choices = items.filter(r => types[slot] === 'snack' ||
            !week.treatDaysPerWeek || favorites.has(r.id) === (day.favoriteSlot === slot));
          const list = choices.map((item,index) => {
            const parts = item.ingredients.map(p => ({id:p.id, weight:p.grams * sizes[slot]}));
            const delta = parts.reduce((cost, part) => {
              const before = totals.get(part.id) || 0;
              return cost + ingredientPrice(part.id, before + part.weight) - ingredientPrice(part.id, before);
            }, 0);
            return {item, parts, delta, score:scoreById(item.id), protein:nutrient(item,'protein'),
              fat:nutrient(item,'fat'), carbs:nutrient(item,'carbs'), tie:(index * 23 + seed % 97 + pos * index) % 97};
          }).filter(v => Number.isFinite(v.delta) && remaining + v.delta <= ceiling);
          list.sort((a,b) => (reducingCost ? a.delta-b.delta : 0) || b.score-a.score || a.delta-b.delta || a.tie-b.tie);
          return {slot,list};
        }).sort((a,b) => a.list.length-b.list.length);
        const n = groups.length, top = new Array(n + 1).fill(0), proteinLeft = new Array(n + 1).fill(0);
        for (let depth = n - 1; depth >= 0; depth--) {
          const list = groups[depth].list;
          top[depth] = top[depth + 1] + (list[0]?.score || 0);
          proteinLeft[depth] = proteinLeft[depth + 1] + list.reduce((max,v) => Math.max(max,v.protein),0);
        }
        const picks = new Array(n), used = new Set();
        let visits = 0;
        function visit(depth, cost, kcal, protein, fat, carbs, score) {
          if (++visits > candidateLimit || !Number.isFinite(cost) || cost > (reducingCost ? bestCost : ceiling) || kcal > (day.cap ?? Infinity) ||
              protein + proteinLeft[depth] < minProtein || protein > maxProtein || fat > maxFat || carbs > maxCarbs ||
              (!reducingCost && score + top[depth] < bestScore)) return;
          if (depth === n) {
            if (fat < minFat || carbs < minCarbs || (reducingCost ? cost === bestCost && score <= bestScore : score === bestScore && cost >= bestCost)) return;
            bestScore = score;
            bestCost = cost;
            best = {...day, picks:picks.slice(), kcal, macros:{protein:protein / 10, fat:fat / 10, carbs:carbs / 10}};
            return;
          }
          const {slot,list} = groups[depth];
          for (const v of list) {
            if (visits >= candidateLimit || (!reducingCost && score + v.score + top[depth + 1] < bestScore)) break;
            let next = cost;
            for (const part of v.parts) {
              const prev = totals.get(part.id) || 0;
              next += ingredientPrice(part.id, prev + part.weight) - ingredientPrice(part.id, prev);
              totals.set(part.id, prev + part.weight);
            }
            picks[slot] = v.item;
            const repeat = used.has(v.item.id);
            used.add(v.item.id);
            visit(depth + 1, next, kcal + v.item.kcal, protein + v.protein, fat + v.fat, carbs + v.carbs,
              score + v.score - (repeat ? repeatPenalty : 0));
            if (!repeat) used.delete(v.item.id);
            for (const part of v.parts) totals.set(part.id, totals.get(part.id) - part.weight);
          }
        }
        visit(0,remaining,0,0,0,0,0);
        account(best.picks, 1);
        schedule[i] = best;
        if (best !== day) {
          basket = bestCost;
          changed = true;
        }
      }
      if (!changed) break;
    }
    const render = choices => assemble(choices,types,sizes,week.kcalLimit,week.macroLimits,week.maxCookMinutes,week.stores);
    // Exchanges across ordinary days keep the purchased grams and all fixed portions intact.
    function spread(choices,ordinaryWeek) {
      const rotated = choices.slice();
      const movable = rotated.map((d,i)=>!fixedDays.has(i) && d.favoriteSlot<0 && !d.picks.some(p=>p.isProteinSnack || p.readyProduct));
      function repeats(picks) {
        const ids=picks.filter((_,s)=>types[s]!=='snack').map(p=>p.id);
        return ids.reduce((n,id,i)=>n+ids.slice(0,i).filter(other=>other===id).length,0);
      }
      function dayWith(day,picks) {
        const kcal=picks.reduce((n,p)=>n+p.kcal,0);
        if (kcal>(day.cap ?? Infinity)) return null;
        const macros={};
        for (const key of nutrientKeys) {
          const value=picks.reduce((n,p)=>n+nutrient(p,key),0)/10;
          const {min,max}=week.macroLimits[key];
          if (value<(min ?? 0) || value>(max ?? Infinity)) return null;
          macros[key]=value;
        }
        return {...day,picks,kcal,macros};
      }
      for (;;) {
        let gain=0, exchange;
        for (let i=0;i<rotated.length;i++) for (let j=i+1;j<rotated.length;j++) {
          if (!movable[i] || !movable[j]) continue;
          const a=rotated[i], b=rotated[j], before=repeats(a.picks)+repeats(b.picks);
          if (before<=gain) continue;
          function consider(left,right) {
            const better=before-repeats(left)-repeats(right);
            if (better<=gain) return;
            const first=dayWith(a,left), second=dayWith(b,right);
            if (first && second) {gain=better;exchange={i,j,first,second};}
          }
          // Swapping the snack along with a main can keep both days within their limits.
          for (let mask=1;mask<(1<<types.length)-1;mask++) {
            consider(a.picks.map((p,s)=>mask & (1<<s) ? b.picks[s] : p),
              b.picks.map((p,s)=>mask & (1<<s) ? a.picks[s] : p));
          }
          for (let s=0;s<types.length;s++) for (let t=0;t<types.length;t++) {
            if (s===t || sizes[s]!==sizes[t] || !a.picks[s].meals.includes(types[t]) || !b.picks[t].meals.includes(types[s])) continue;
            const left=a.picks.slice(),right=b.picks.slice();
            [left[s],right[t]]=[right[t],left[s]];
            consider(left,right);
          }
        }
        if (!exchange) break;
        rotated[exchange.i]=exchange.first; rotated[exchange.j]=exchange.second;
      }
      // A different cut or side can use the remainder of an already paid pack.
      // On tight weeks, also adjust one other serving to keep the day's protein.
      const repeatingWeek = new Set(rotated.flatMap(day=>day.picks.map(item=>item.id))).size < types.length*4;
      if ((input.minimalCooking || repeatingWeek) && Number.isFinite(cap)) {
        const uses=new Map();
        for (const day of rotated) for (const m of day.picks) uses.set(m.id,(uses.get(m.id)||0)+1);
        const keepsBudget = () => {
          const next=render(rotated);
          if (!fits(next.shopping)) return false;
          if (!ordinaryWeek) return true;
          return fits(next.days.flatMap((d,i)=>(readyDays.includes(i)?ordinaryWeek.days[i]:d).meals.flatMap(m=>m.ingredients)));
        };
        for (let i=0;i<rotated.length;i++) {
          if (!movable[i]) continue;
          for (let slot=0;slot<types.length;slot++) {
            const day=rotated[i], before=day.picks[slot], repeat=repeats(day.picks);
            if (uses.get(before.id)<=1) continue;
            const alternatives=options[slot].filter(m=>(!week.treatDaysPerWeek || !favorites.has(m.id)) &&
              (!input._preferNew?.has(m.id) || input._preferNew.has(before.id)) &&
              !day.picks.some(other=>other.id===m.id) &&
              ((uses.get(m.id)||0) < uses.get(before.id)-1 || repeat));
            alternatives.sort((a,b)=>(uses.get(a.id)||0)-(uses.get(b.id)||0) ||
              Math.abs(a.kcal-before.kcal)-Math.abs(b.kcal-before.kcal));
            for (const alt of alternatives) {
              const picks=day.picks.slice(); picks[slot]=alt;
              if (uses.get(alt.id)>=uses.get(before.id)-1 && repeats(picks)>=repeat) continue;
              const tryPortion = () => {
                const next=dayWith(day,picks);
                if (!next) return false;
                rotated[i]=next;
                if (keepsBudget()) return true;
                rotated[i]=day;
                return false;
              };
              if (!tryPortion()) {
                for (let t=0;t<types.length && rotated[i]===day;t++) {
                  const other=day.picks[t];
                  if (t===slot || types[t]==='snack') continue;
                  for (const size of choicesFor(byId.get(other.id))) {
                    if (size===other) continue;
                    picks[t]=size;
                    if (tryPortion()) break;
                  }
                  if (rotated[i]===day) picks[t]=other;
                }
              }
              if (rotated[i]!==day) {
                uses.set(before.id,uses.get(before.id)-1); uses.set(alt.id,(uses.get(alt.id)||0)+1);
                break;
              }
            }
          }
        }
      }
      return {...week,...render(rotated)};
    }
    const fits = rows => {
      const price=pricing.quote(rows,products,input.retailExtras).totalKop;
      return price!==null && price<=cap;
    };
    const varied=render(schedule);
    if (!fits(varied.shopping)) return week;
    const readyDays=week.days.map((d,i)=>d.meals.some(m=>m.readyProduct && m.storeTreatKind==='dish')?i:-1).filter(i=>i>=0);
    if (!readyDays.length || !Number.isFinite(cap)) return spread(schedule);
    // A meal selected in the questionnaire and the same manually pinned meal
    // reserve the same room in the other six days' basket for restoring lunch.
    const ordinary=buildPricedMenu({...input,_pins:[],_storeItems:[],_proteinSnacks:[],_lockedFavorites:[],
      treatDaysPerWeek:0,treatExtraKcal:0,favoriteMealIds:[]});
    if (!ordinary.ok) return spread(schedule);
    const replaceable=schedule.map((d,i)=>d!==originalSchedule[i]?i:-1).filter(i=>i>=0);
    const masks=Array.from({length:1<<replaceable.length},(_,i)=>i).sort((a,b)=>
      a.toString(2).replaceAll('0','').length-b.toString(2).replaceAll('0','').length);
    for (const mask of masks) {
      const choices=schedule.slice();
      for (const [bit,i] of replaceable.entries()) if (mask & (1<<bit)) choices[i]=originalSchedule[i];
      const test=mask?render(choices):varied;
      if (mask && !fits(test.shopping)) continue;
      const restored=test.days.flatMap((d,i)=>(readyDays.includes(i)?ordinary.days[i]:d).meals.flatMap(m=>m.ingredients));
      if (fits(restored)) return spread(choices,ordinary);
    }
    return spread(schedule);
  }

  function menuVariety(week) {
    const mains = week.days.flatMap(day => day.meals.filter(m => m.type !== 'snack'));
    const dishes = new Set(mains.map(m => m.id)).size;
    const sweets = new Set(week.days.flatMap(day => day.meals.filter(m => m.snackKind).map(m => m.id))).size;
    const withinDay = week.days.reduce((n,day) => n + new Set(day.meals.filter(m => m.type !== 'snack').map(m => m.id)).size,0);
    return {dishes,score:dishes * 100 + withinDay * 3 + sweets};
  }

  function buildMenu(input = {}) {
    if (!Array.isArray(input?.previousDishIds) || !input.previousDishIds.length) return buildForConstraints(input);
    const previous = new Set(input.previousDishIds);
    const fresh = buildForConstraints({...input,_avoidPrevious:previous});
    if (fresh.ok && fresh.retailQuote?.status !== 'partial') return fresh;
    const fallback = buildForConstraints({...input,_preferNew:previous});
    if (fallback.ok) return fresh.ok && fallback.retailQuote?.status !== 'confirmed' ? fresh : fallback;
    // Budget heuristics can find a different whole-pack basket with the original scoring.
    if (!fresh.ok && Array.isArray(input.retailProducts)) return buildForConstraints(input);
    return fresh.ok ? fresh : fallback;
  }

  function buildForConstraints(input) {
    const treats = root.StoreTreats || (typeof require === 'function' && require('./store-treats.js'));
    const {items,problem} = input?.treatDaysPerWeek && input.storeTreatFavorites ? treats.prepare(input) : {items:[]};
    if (problem) return reject('treat',problem,{editStep:9});
    const weekdays = input?.weekdayDesserts?.length ? treats.prepareWeekdays(input) : {};
    if (weekdays.problem) return reject('treat',weekdays.problem,{editStep:9});
    const storePortions = [...items,...(weekdays.dates?.values() || [])];
    if (!Array.isArray(input?.retailProducts) && !storePortions.length) return plan(input);
    const retail = root.RetailShop || (typeof require === 'function' && require('./retail-shop.js'));
    const pins = input._pins || [];
    const products = (input.retailProducts || []).map(p => p.available == null ?
      {...p,available:p.manual === true && p.readyConfirmed === true} : p);
    const hasAssortment = (input.retailProducts || []).some(p => p.ingredientId && p.available != null);
    const options = {...input,retailProducts:products,_storeItems:items,_weekdayItems:weekdays.dates};
    const quoteWeek = week => retail.quote(week.shopping,products,input.retailExtras,[],input.retailPantry,input.retailPricing);
    const cap = input.budget == null || input.budget === '' ? Infinity : Math.round(Number(input.budget)*100);
    const verified = q => q && q.totalKop !== null && q.totalKop <= cap;
    let week = buildPricedMenu(options), quote = week.ok && quoteWeek(week);
    if (storePortions.length && week.ok) {
      const issue = treats.weekStockIssue(week,input,storePortions);
      if (issue) return reject('treat',issue,{editStep:9});
    }
    const fewDishes = week.ok && menuVariety(week).dishes < 10;
    if ((pins.length || weekdays.dates?.size || items.some(p=>p.storeTreatKind==='dish')) && (!verified(quote) || fewDishes) && Number(input.macroLimits?.protein?.min)>0) {
      const repair = root.ProteinRepair || (typeof require === 'function' && require('./protein-repair.js'));
      const snacks = repair.snackGroups(options).flat().map(m=>({...m,pricePerPortion:Math.round(m.cost*1000)}));
      const alternative = buildPricedMenu({...options,_proteinSnacks:snacks});
      const alternativeQuote = alternative.ok && quoteWeek(alternative);
      if (alternativeQuote && (verified(quote) ? verified(alternativeQuote) && menuVariety(alternative).score > menuVariety(week).score :
          !quote || retail.rank(alternativeQuote)<retail.rank(quote))) {
        week=alternative; quote=alternativeQuote;
      }
    }
    const meals=Array.isArray(input.meals)?input.meals:Object.keys(slots);
    if (!verified(quote) && !input._dishSlot && items.some(item=>item.storeTreatKind==='dish') &&
        meals.includes('lunch') && meals.includes('dinner')) {
      const dinner=buildForConstraints({...input,_dishSlot:'dinner'});
      if (dinner.ok) return dinner;
    }
    if (!week.ok) {
      if (week.suggestion) {
        const {suggestion,...problem}=week;
        if (input._checkingSuggestion || input._avoidPrevious) return problem;
        const alternative=buildForConstraints({...input,macroLimits:suggestion.macroLimits,budget:suggestion.budget ?? input.budget,
          _checkingSuggestion:true});
        if (alternative.retailQuote?.status!=='confirmed') return problem;
      }
      return week;
    }
    if (storePortions.length) {
      const issue = treats.weekStockIssue(week,input,storePortions);
      if (issue) return reject('treat',issue,{editStep:9});
    }
    if (!verified(quote) && (pins.length || storePortions.length || hasAssortment || quote.totalKop!==null)) {
      if (quote.missing.length) return reject('stock','Для полной корзины не хватает подтверждённого наличия или цены: ' +
        quote.missing.map(row=>row.name || row.id).join(', ') + '.', {editStep:0});
      return reject('budget','Подобранные упаковки стоят ' + (quote.totalKop/100).toLocaleString('ru-RU') +
        ' ₽ за неделю. Можно изменить бюджет или набор блюд.',{editStep:3,minBudget:Math.ceil(quote.totalKop/100)});
    }
    return {...week,retailQuote:{status:quote.totalKop===null?'partial':'confirmed',totalKop:quote.totalKop,subtotalKop:quote.subtotalKop},
      ...(storePortions.length ? {storeTreatQuote:treats.quoteSummary(quote,storePortions,input.budget)} : {})};
  }

  function buildPricedMenu(input = {}) {
    if (!Array.isArray(input?.retailProducts)) return plan(input);
    if (input.budget != null && (!Number.isFinite(Number(input.budget)) || Number(input.budget) < 0)) return plan(input);
    const pricing = (root.RetailShop || (typeof require === 'function' && require('./retail-shop.js'))).withPantry(input.retailPantry || {},input.retailPricing || {});
    const products = input.retailProducts.filter(pricing.usable);
    const unitPrices = new Map();
    for (const p of products) {
      if (!p.ingredientId) continue;
      const perKg = p.unit === 'kg' ? p.priceKop / 100 : 10 * p.priceKop / p.gramsPerPack;
      unitPrices.set(p.ingredientId, Math.min(perKg, unitPrices.get(p.ingredientId) ?? Infinity));
    }
    for (const [id, grams] of Object.entries(input.retailPantry || {})) {
      if (!catalog[id] || !Number.isFinite(grams) || grams <= 0) continue;
      const price = unitPrices.get(id) ?? catalog[id].price;
      // A small balance offsets only a fraction of a typical week's use. The
      // final quote deducts exactly the available grams before pricing packages.
      unitPrices.set(id,price * (1 - Math.min(1,grams/1400)));
    }
    if (unitPrices.size) {
      let priced = plan(input, {unitPrices, pricing, products});
      if (priced.ok) {
        const priceWeek = week => pricing.quote(week.shopping, products, input.retailExtras);
        const cap = input.budget == null ? Infinity : Math.round(input.budget * 100);
        let basket = priceWeek(priced), best = pricing.rank(basket);
        const adjusted = new Map(unitPrices);
        // If large packs push the week over budget, reprice ingredients by what this
        // household actually consumes, then try different dishes with the same limits.
        for (let pass = 0; pass < 3 && best > cap; pass++) {
          const spent = new Map();
          for (const line of basket.lines) {
            if (!line.grams) continue;
            const id = line.product.ingredientId;
            const entry = spent.get(id) || {grams:0, sum:0};
            entry.grams += line.grams;
            entry.sum += line.sumKop - (line.product.unit === 'kg' ?
              Math.round(line.product.priceKop * line.extra / 1000) : line.product.priceKop * line.extra);
            spent.set(id,entry);
          }
          let changed = false;
          for (const [id, entry] of spent) {
            const effective = Math.round(10 * entry.sum / entry.grams);
            if (effective > adjusted.get(id) + 1) { adjusted.set(id,effective); changed = true; }
          }
          if (!changed) break;
          const alternative = plan(input,{unitPrices:adjusted,pricing,products});
          if (!alternative.ok) break;
          basket = priceWeek(alternative);
          if (pricing.rank(basket) < best) {
            priced = alternative;
            best = pricing.rank(basket);
          }
        }
        if (best > cap) {
          const costlyRemainders = priceWeek(priced).lines.filter(line => line.grams > 0).sort((a,b) => {
            const waste = line => line.sumKop - line.grams * unitPrices.get(line.product.ingredientId) / 10;
            return waste(b) - waste(a);
          });
          const ids = new Set(costlyRemainders.map(line => line.product.ingredientId));
          for (const id of [...ids].slice(0,6)) {
            const allowed = new Map(unitPrices);
            allowed.delete(id);
            const alternative = plan(input,{unitPrices:allowed,pricing,products});
            if (!alternative.ok) continue;
            const cost = pricing.rank(priceWeek(alternative));
            if (cost < best) { priced = alternative; best = cost; }
            if (best <= cap) break;
          }
        }
        if (best > cap) {
          // Build a small shared basket around one day's meals. Recipes using the
          // same staples can fit the ceiling even when a wider assortment cannot.
          const seeds = priced.days[0].meals;
          const eligible = eligibleRecipes(input).filter(r => r.ingredients.every(p => unitPrices.has(p.id)));
          const tried = new Set();
          for (const seed of seeds) {
            const pantry = new Set(seed.ingredients.map(p => p.id));
            const companions = eligible.map(recipe => {
              const extra = recipe.ingredients.filter(p => !pantry.has(p.id));
              const cost = pricing.quote(extra,products).subtotalKop;
              return {extra, cost};
            }).filter(r => r.extra.length).sort((a,b) => a.extra.length - b.extra.length || a.cost - b.cost);
            let attempts = 0;
            for (const {extra} of companions) {
              const ids = [...new Set([...pantry,...extra.map(p => p.id)])].sort();
              const key = ids.join(',');
              if (tried.has(key)) continue;
              tried.add(key);
              const allowed = new Map(ids.map(id => [id,unitPrices.get(id)]));
              const alternative = plan(input,{unitPrices:allowed,pricing,products});
              if (alternative.ok) {
                const cost = pricing.rank(priceWeek(alternative));
                if (cost < best) { priced = alternative; best = cost; }
              }
              if (best <= cap || ++attempts >= 8) break;
            }
            if (best <= cap) break;
          }
        }
        return varyRetailWeek(input,priced,products,pricing,cap);
      }
    }
    // Unknown shelf prices cannot rule out a nutritionally feasible week.
    return plan({ ...input, budget:null });
  }

  function plan(input = {}, retail = null) {
    if (!input || typeof input !== 'object') return reject('invalid', 'Проверьте параметры меню.');
    const arrays = ['meals', 'shared', 'exclusions', 'equipment', 'likes', 'dislikes', 'stores'];
    if (arrays.some(key => input[key] != null && !Array.isArray(input[key]))) return reject('invalid', 'Проверьте выбранные варианты.');
    if (['favoriteMealIds', 'snackKinds'].some(key => input[key] != null && !Array.isArray(input[key])) ||
        (input.includeSnacks != null && typeof input.includeSnacks !== 'boolean')) {
      return reject('invalid', 'Проверьте настройки любимых блюд и перекусов.', { editStep: 9 });
    }
    const adults = Number(input.adults ?? 1);
    const children = Number(input.children ?? 0);
    const familySize = adults * 100 + children * 65;
    if (!Number.isSafeInteger(adults) || adults < 1 || !Number.isSafeInteger(children) || children < 0
      || !Number.isSafeInteger(familySize * 10000000)) return reject('invalid', 'Укажите число взрослых и детей.', { editStep: 1 });
    const diet = input.diet ?? 'all';
    if (!Object.prototype.hasOwnProperty.call(diets, diet)) return reject('invalid', 'Выберите тип питания.', { editStep: 5 });
    const selected = input.meals ?? Object.keys(slots);
    const types = Object.keys(slots).filter(type => selected.includes(type));
    if (!types.length || selected.some(type => !types.includes(type))) return reject('invalid', 'Выберите хотя бы один приём пищи.', { editStep: 2 });
    const shared = new Set(input.shared ?? []);
    const sizes = types.map(type => shared.has(type) ? familySize : 100);
    const isBlank = value => value == null || (typeof value === 'string' && value.trim() === '');
    const kcalLimit = isBlank(input.kcalLimit) ? null : Number(input.kcalLimit);
    if (kcalLimit !== null && (!Number.isFinite(kcalLimit) || kcalLimit <= 0)) return reject('invalid', 'Введите положительный лимит калорий или оставьте поле пустым.', { editStep: 4 });
    const parsed = readMacroLimits(input.macroLimits);
    if (!parsed.ok) return parsed;
    const macroLimits = parsed.limits;
    const cookLimit = isBlank(input.maxCookMinutes) ? 0 : Number(input.maxCookMinutes);
    if (!Number.isSafeInteger(cookLimit) || cookLimit < 0 ||
        (!isBlank(input.maxCookMinutes) && !['number', 'string'].includes(typeof input.maxCookMinutes)) ||
        (input.minimalCooking != null && typeof input.minimalCooking !== 'boolean')) {
      return reject('invalid', 'Укажите время на блюдо в целых минутах.', { editStep: 8 });
    }
    const maxCookMinutes = cookLimit || null;
    const budget = isBlank(input.budget) ? null : Number(input.budget);
    if (budget !== null && (!Number.isFinite(budget) || budget < 0)) return reject('invalid', 'Введите сумму бюджета на неделю.', { editStep: 3 });
    const funds = budget === null ? Infinity : Math.round(budget * rubleUnits);
    const { unknown } = exclusionsFor(input.exclusions ?? []);
    if (unknown.length) return reject('filters', 'В каталоге не удалось проверить исключение «' + unknown.join('», «') + '». Уточните название.', { editStep: 7 });
    const includeSnacks = input.includeSnacks === true, minimalCooking = input.minimalCooking === true;
    const treatDaysPerWeek = Number(input.treatDaysPerWeek ?? 0), treatExtraKcal = Number(input.treatExtraKcal ?? 0);
    if (['treatDaysPerWeek', 'treatExtraKcal'].some(k => input[k] != null && !['number', 'string'].includes(typeof input[k])) ||
        !Number.isInteger(treatDaysPerWeek) || treatDaysPerWeek < 0 || treatDaysPerWeek > 7 || ![0,100,200].includes(treatExtraKcal)) {
      return reject('invalid', 'Выберите от 0 до 7 дней и надбавку 0, 100 или 200 ккал.', { editStep: 9 });
    }
    const storeItems = input._storeItems || [];
    const pins = input._pins || [];
    const proteinSnacks = (input._proteinSnacks || []).filter(m => !input._avoidPrevious?.has(m.id) &&
      (!retail || m.ingredients.every(p => retail.unitPrices.has(p.id))));
    const favoriteMealIds = [...new Set(input.favoriteMealIds ?? (storeItems.length ? [] : input.likes ?? []))];
    favoriteMealIds.push(...storeItems.map(p => p.id));
    const favorites = new Set(favoriteMealIds);
    const snackKinds = [...new Set(input.snackKinds ?? [])];
    if (includeSnacks && snackKinds.some(k => !allSnackKinds.includes(k))) return reject('snack', 'Проверьте выбранные виды перекусов.', { editStep: 9 });
    const eligible = filteredFoods(input).filter(item => !retail || item.ingredients.every(p => retail.unitPrices.has(p.id)));
    const byType = types.map(type => eligible.filter(item => item.meals.includes(type)));
    const missing = types.filter((_, index) => !byType[index].length);
    if (missing.length) return reject('filters', 'С выбранными продуктами, техникой и оценками блюд не удалось подобрать ' + missing.map(type => slots[type]).join(', ') + '. Проверьте параметры подбора.');
    const timed = byType.map(list => list.filter(item => kitchenFits(item, maxCookMinutes, minimalCooking)));
    if (timed.some(list => !list.length)) {
      if (minimalCooking) return reject('time', 'Для выбранных приёмов пищи не нашлось блюда с простой подготовкой за указанное время.', { editStep: 8 });
      const minMinutes = Math.max(...byType.map(list => Math.min(...list.map(item => item.minutes))));
      return reject('time', 'Для выбранных приёмов пищи и техники нужно хотя бы ' + minMinutes + ' мин на блюдо.', { editStep: 8, minMinutes });
    }
    if (includeSnacks) {
      const snacks = eligible.filter(item => item.meals.includes('snack') && kitchenFits(item, maxCookMinutes, minimalCooking)
        && (!snackKinds.length || snackKinds.includes(item.snackKind)));
      if (!snacks.length) return reject('snack', 'С текущими ограничениями перекус выбранного вида недоступен. Выберите другой вид перекуса.', { editStep: 9 });
      types.push('snack'); sizes.push(100); timed.push(snacks);
    }
    function candidate(item,size) {
      const amount = retail && !item.readyProduct ? Math.round(item.ingredients.reduce((sum,p) =>
        sum + p.grams * retail.unitPrices.get(p.id),0)) : item.pricePerPortion;
      return {item,kcal:item.kcal,cost:amount * size,p:Math.round(item.macros.protein * 10),
        f:Math.round(item.macros.fat * 10),c:Math.round(item.macros.carbs * 10)};
    }
    const groups = timed.map((list,slot) =>
      (macroLimits.protein.min !== null && types[slot] !== 'snack' ? list.flatMap(choicesFor) : list)
        .map(item => candidate(item,sizes[slot])));
    const treatDays = new Set();
    for (let i = 0; i < treatDaysPerWeek; i++) treatDays.add(Math.floor((i + 0.5) * 7 / treatDaysPerWeek));
    const profiles = [];
    const regularGroups = treatDaysPerWeek || input._avoidPrevious ? groups.map((list,slot) =>
      list.filter(v => !input._avoidPrevious?.has(v.item.id) &&
        (!treatDaysPerWeek || types[slot] === 'snack' || !favorites.has(v.item.id)))) : groups;
    if (treatDaysPerWeek < 7 || !favorites.size) {
      if (regularGroups.some(list => !list.length)) return reject('treat',
        'Для обычных дней нужны блюда вне списка любимых. Уберите часть блюд из любимых или разрешите больше вариантов меню.', { editStep: 9 });
      const patterns = [compilePattern(regularGroups)];
      if (treatDaysPerWeek < 7) profiles.push({ treat: false, cap: kcalLimit, count: 7 - treatDaysPerWeek, patterns });
      if (treatDaysPerWeek && !favorites.size) profiles.push({ treat: true,
        cap: kcalLimit === null ? null : kcalLimit + treatExtraKcal, count: treatDaysPerWeek, patterns });
    }
    if (treatDaysPerWeek && storeItems.length) {
      const treats = root.StoreTreats || (typeof require === 'function' && require('./store-treats.js'));
      const scheduled = treats.rotation(treatDays,favoriteMealIds,input.weekStart);
      for (const [id,dayIndices] of scheduled) {
        const storeItem = storeItems.find(p => p.id === id);
        const patterns = [];
        if (storeItem?.storeTreatKind === 'dessert') {
          if (regularGroups.every(list => list.length))
            patterns.push(compilePattern([...regularGroups,[candidate(storeItem,100)]],groups.length));
        } else for (let slot = 0; slot < groups.length; slot++) {
          if (types[slot] === 'snack') continue;
          const preferred = input._dishSlot || (types.includes('lunch') ? 'lunch' : types.includes('dinner') ? 'dinner' : 'breakfast');
          const fixedSlots = input._lockedFavorites?.filter(p=>dayIndices.has(p.day) && p.id===id).map(p=>p.slot);
          if (storeItem && (fixedSlots?.length ? !fixedSlots.includes(slot) : types[slot]!==preferred)) continue;
          const choices = storeItem ? [candidate(storeItem,sizes[slot])] : groups[slot].filter(v => v.item.id === id);
          const mixed = regularGroups.map((list,i) => i === slot ? choices : list);
          if (mixed.every(list => list.length)) patterns.push(compilePattern(mixed,slot));
        }
        if (!patterns.length) return reject('treat','Не удалось включить одно из выбранных любимых блюд. Проверьте приёмы пищи и набор любимых.',{editStep:9});
        profiles.push({treat:true,cap:kcalLimit === null ? null : kcalLimit + treatExtraKcal,
          count:dayIndices.size,patterns,dayIndices});
      }
    } else if (treatDaysPerWeek && favorites.size) {
      const patterns = [];
      for (let slot = 0; slot < groups.length; slot++) {
        if (types[slot] === 'snack') continue;
        const choices = groups[slot].filter(v => favorites.has(v.item.id));
        const mixed = regularGroups.map((list, i) => i === slot ? choices : list);
        if (mixed.every(list => list.length)) patterns.push(compilePattern(mixed, slot));
      }
      if (!patterns.length) return reject('treat', 'Для такого дня нужно одно доступное любимое блюдо и другие разрешённые блюда на остальные приёмы пищи. Проверьте выбор любимых, кухню и исключения.', { editStep: 9 });
      profiles.push({ treat: true, cap: kcalLimit === null ? null : kcalLimit + treatExtraKcal, count: treatDaysPerWeek, patterns });
    }
    // Reduce each day to the same slot constraints, irrespective of where the
    // user chose the product. Named desserts and ordinary snacks keep their slots.
    if (pins.length || proteinSnacks.length || input._lockedFavorites?.length || input._weekdayItems?.size) {
      const byDay = Array.from({length:7},(_,day) => {
        const profile = profiles[dayProfile(profiles,treatDays,day)];
        const fixed = pins.filter(p => p.day === day);
        const favorite = input._lockedFavorites?.find(p=>p.day===day);
        const patterns = [];
        for (const pattern of profile.patterns) {
          const groups = pattern.ordered.slice().sort((a,b)=>a.slot-b.slot).map(g=>g.list);
          if (favorite) {
            if (pattern.favoriteSlot !== favorite.slot) continue;
            groups[favorite.slot] = groups[favorite.slot].filter(v=>v.item.id===favorite.id &&
              (v.item.portionNote || '')===(favorite.portionNote || ''));
            if (!groups[favorite.slot].length) continue;
          }
          if (fixed.some(p => p.slot === pattern.favoriteSlot || !groups[p.slot])) continue;
          for (const p of fixed) groups[p.slot] = [candidate(p.item,sizes[p.slot])];
          const dessert = input._weekdayItems?.get(day);
          if (dessert) groups.push([candidate(dessert,100)]);
          patterns.push(compilePattern(groups,pattern.favoriteSlot));
          if (proteinSnacks.length && (dessert || fixed.length || groups.some(list=>list[0].item.storeTreatKind==='dish'))) {
            patterns.push(compilePattern([...groups,proteinSnacks.map(m=>candidate(m,100))],pattern.favoriteSlot));
          }
        }
        return {...profile,count:1,dayIndices:new Set([day]),patterns};
      });
      if (byDay.some(p=>!p.patterns.length)) return reject('treat','Закреплённые блюда требуют один и тот же приём пищи.',{editStep:9});
      profiles.splice(0,profiles.length,...byDay);
    }
    for (const profile of profiles) {
      const minKcal = Math.min(...profile.patterns.map(pattern => pattern.tail[0].kcal));
      if (profile.cap !== null && profile.cap < minKcal) {
        const label = profile.treat ? 'В день с любимым блюдом' : 'В обычный день';
        return reject('calories', label + ' самый лёгкий набор выбранных приёмов пищи в каталоге даёт ' + minKcal + ' ккал. Проверьте лимит или набор блюд.', { minKcal, editStep: 4 });
      }
    }
    const minimum = witnessWeek(profiles, macroLimits);
    if (!minimum) return retail || input._avoidPrevious ? {ok:false} : macroFailure(profiles, macroLimits, funds);
    if (!retail && minimum.cost > funds) {
      const minBudget = Math.ceil(minimum.cost / 1000) / 100;
      return reject('budget', 'Для этих порций самый недорогой вариант в каталоге стоит около ' + Math.ceil(minBudget).toLocaleString('ru-RU') + ' ₽ на неделю. Проверьте бюджет или общие приёмы пищи.', { minBudget, editStep: 3 });
    }
    const schedule = planWeek(profiles, treatDays, numericBounds(macroLimits), minimum,
      Math.max(funds, minimum.cost), new Set(input.likes ?? []), types.length + 2 + (input._weekdayItems?.size ? 1 : 0), weekSeed(input.weekStart),
      [...new Map([...storeItems,...(input._weekdayItems?.values() || []),...pins.map(p=>p.item),...proteinSnacks].map(item=>[item.id,item])).values()], retail,input._preferNew);
    const makeWeek = days => assemble(days, types, sizes, kcalLimit, macroLimits, maxCookMinutes, input.stores ?? []);
    let week = makeWeek(schedule);
    if (retail && budget !== null) {
      const price = result => retail.pricing.rank(retail.pricing.quote(result.shopping, retail.products, input.retailExtras));
      let best = price(week);
      const target = Math.round(budget * 100);
      if (best > target) {
        const cheapDays = schedule.map((_,i) => minimum.witnesses[dayProfile(profiles,treatDays,i)]);
        // Explore inexpensive combinations of the seven days, preserving each day's nutrition and treat slot.
        // First try changing a single day, then two days, and so on to retain variety.
        const masks = Array.from({length:127}, (_, i) => i + 1);
        const bits = mask => mask.toString(2).replace(/0/g, '').length;
        masks.sort((a,b) => bits(a) - bits(b));
        for (const mask of masks) {
          const candidate = makeWeek(schedule.map((day,i) => mask & (1 << i) ? cheapDays[i] : day));
          const cost = price(candidate);
          if (cost < best) { week = candidate; best = cost; }
          if (best <= target) break;
        }
      }
    }
    return { ...week,
      treatDaysPerWeek, treatExtraKcal, favoriteMealIds, includeSnacks, snackKinds, minimalCooking };
  }

  const allSnackKinds = ['fruit', 'dairy', 'chocolate', 'cookies', 'nuts', 'icecream', 'salty'];
  function getExcludedProducts(terms = []) {
    const { excluded, unknown } = exclusionsFor(terms);
    return { ids: [...excluded], unknown };
  }
  function resolveTool(item, available) {
    const choices = item.equipment || [];
    const heat = available.has('плита') || available.has('сковорода на плите');
    if (heat && available.has('сковорода-гриль') && choices.includes('Сковорода-гриль')) return 'Сковорода-гриль';
    if (available.has('сковорода на плите') && choices.includes('Сковорода на плите')) return 'Сковорода на плите';
    return choices.find(tool=>tool!=='Сковорода-гриль' && available.has(normalize(tool))) || '';
  }
  function selectedTool(item,equipment) {
    return resolveTool(item,new Set((equipment || []).map(normalize)));
  }
  function filteredFoods(input) {
    const { excluded, unknown } = exclusionsFor(input.exclusions ?? []);
    if (unknown.length) return [];
    const equipment = new Set((input.equipment ?? ['Плита']).map(normalize)), dislikes = new Set(input.dislikes ?? []);
    return recipes.filter(item => diets[item.diet] <= diets[input.diet ?? 'all'] && !dislikes.has(item.id)
      && !item.ingredients.some(part => excluded.has(part.id))
      && (!item.equipment.length || resolveTool(item,equipment)));
  }
  function kitchenFits(item, maxMinutes, minimalCooking) {
    return (!maxMinutes || item.minutes <= maxMinutes) && (!minimalCooking || (item.minimalPrep && item.minutes <= 15));
  }
  function eligibleRecipes(input = {}) {
    const types = input.meals ?? Object.keys(slots);
    return filteredFoods(input).filter(r => r.meals.some(type => types.includes(type) && type !== 'snack')
      && kitchenFits(r, Number(input.maxCookMinutes), input.minimalCooking));
  }
  function eligibleSnackKinds(input = {}) {
    return [...new Set(filteredFoods(input).filter(r => r.meals.includes('snack') && kitchenFits(r, Number(input.maxCookMinutes), input.minimalCooking)).map(r => r.snackKind))];
  }

  function mealChoices(input, type, servings = 1) {
    const size = Math.round(servings * 100);
    if (!Number.isSafeInteger(size) || size <= 0 || (type !== 'snack' && !Object.hasOwn(slots,type))) return [];
    const items = type === 'snack' ? filteredFoods(input).filter(r => r.meals.includes(type) &&
      kitchenFits(r,Number(input.maxCookMinutes),input.minimalCooking)) : eligibleRecipes({...input, meals:[type]}).flatMap(choicesFor);
    return items.map(item => {
      const day = {picks:[item], kcal:item.kcal, macros:item.macros, favoriteSlot:-1};
      return assemble([day],[type],[size],null,{},null,[]).days[0].meals[0];
    });
  }
  const api = { recipes, tasteOptions, buildMenu, getExcludedProducts, eligibleRecipes, eligibleSnackKinds, mealChoices, selectedTool,
    ingredientInfo:id => Object.hasOwn(catalog,id) ? catalog[id] : null };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MenuPlanner = api;
})(typeof globalThis === 'object' ? globalThis : this);
