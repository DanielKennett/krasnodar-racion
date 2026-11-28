(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./receipt-week-original'), require('./receipt-week-recipes'),
      require('./receipt-week-portions'), require('./receipt-week-alternatives'),
      [...require('./published-breakfast'), ...require('./published-mains'), ...require('./published-sweets')],
      require('./no-cook-products'), require('./no-cook-week'), require('./five-sweets'));
  } else {
    root.ReceiptWeekFood = factory(root.ReceiptWeekOriginal, root.ReceiptWeekRecipes, root.ReceiptWeekPortions, root.ReceiptWeekAlternatives,
      [...root.PublishedBreakfast, ...root.PublishedMains, ...root.PublishedSweets], root.NoCookProducts, root.NoCookWeek, root.FiveSweets);
  }
})(globalThis, function (original, instructions, portions, alternatives, published, readyProducts, coldMenu, sweets) {
  'use strict';
  function catalogProduct(name, shortName, grams, priceKop, nutrients, slug) {
    const url = 'https://5ka.ru/product/' + slug + '/';
    return {name,shortName,unitGrams:grams,priceKop,nutrients,yieldRate:1,estimated:true,
      source:'Публичная витрина «Пятёрочки», цена без привязки к адресу доставки',
      sourceUrl:url,sourceDate:'2026-11-28',nutritionSource:'Карточка продукта, на 100 г',nutritionUrl:url};
  }
  const products = {...original.products,...readyProducts,
    fish:catalogProduct('Минтай Fish House, филе без кожи', 'Филе минтая',600,36799,[74.8,16.1,2,0],
      'mintay-fish-house-file-bez-kozhi-zamorozhennoe-600--3628683'),
    pea:catalogProduct('Горох Скайфуд колотый шлифованный', 'Горох сухой',900,3499,[299,23,1.6,48.1],
      'gorokh-skayfud-kolotyy-shlifovannyy-900g--3232765'),
    buckwheat:catalogProduct('Гречка ядрица', 'Гречка сухая',900,3999,[330,13,2.5,68],'grechka-yadritsa-900g--3231481'),
    egg:catalogProduct('Яйца куриные Окское С1, 10 шт.', 'Яйцо без скорлупы',650,11999,[157,12.7,11.5,0.7],
      'yaytso-kurinoe-okskoe-stolovoe-s1-10sht--3062836'),
    chocolate:catalogProduct('Шоколад Milka молочный', 'Молочный шоколад',80,12999,[534,5.7,30,59],
      'shokolad-milka-molochnyy-80g--4353891'),
    marshmallow:catalogProduct('Зефир Красная цена ванильный', 'Ванильный зефир',180,6299,[326,0.8,0.4,79.9],
      'zefir-krasnaya-tsena-vanilnyy-180g--3466802'),
    lentil:catalogProduct('Чечевица Global Village зелёная', 'Чечевица сухая',450,11599,[360,28,2,58],
      'chechevitsa-global-village-zelenaya-450g--4169026'),
    oil:catalogProduct('Масло Красная цена подсолнечное рафинированное 900 мл','Подсолнечное масло',828,9999,[899,0,99.9,0],'maslo-krasnaya-tsena-podsolnechnoe-rafinirovannoe--3387522'),
    salt:catalogProduct('Соль поваренная пищевая мелкая','Соль',1000,2899,[0,0,0,0],'sol-povarennaya-pishchevaya-melkaya-1kg--3231335'),
    milk:catalogProduct('Молоко Искренне Ваш 2,5%','Молоко',930,8499,[53,3,2.5,4.7],'moloko-iskrenne-vash-pasterizovannoe-2-5-bzmzh-930--4015777'),
    flour:catalogProduct('Мука Селяночка пшеничная высшего сорта','Мука',1000,6999,[330,10,1,71],'muka-selyanochka-pshenichnaya-khlebopekarnaya-vyss--4045920'),
    butter:catalogProduct('Масло Красная цена Крестьянское 72,5%','Сливочное масло',180,11299,[662,1,72.5,1.4],'maslo-sladkoslivochnoe-krasnaya-tsena-krestyanskoe--3403476'),
    sugar:catalogProduct('Сахар Выручай белый кристаллический','Сахар',1000,12999,[400,0,0,100],'sakhar-vyruchay-belyy-kristallicheskiy-ekstra-1kg--4405990'),
    garlic:catalogProduct('Чеснок свежий','Чеснок без шелухи',100,7999,[149,6.5,0.5,29.9],'chesnok-svezhiy-100g--3044397'),
    potato:catalogProduct('Картофель отечественный','Картофель очищенный',100,599.9,[77,2,1,17],'kartofel-otechestvennyy--3953590'),
    banana:catalogProduct('Бананы Global Village','Мякоть банана',100,1599.9,[89,1.1,0.3,23],'banany-global-village--809'),
    vanillaSugar:catalogProduct('Сахар Рестория ванильный','Ванильный сахар',8,1499,[390,0.2,0.2,98],'sakhar-restoriya-vanilnyy-8g--4423705'),
    sourCream:catalogProduct('Сметана Красная цена 15%','Сметана',300,6299,[160,2.6,15,3.6],'smetana-krasnaya-tsena-15-bzmzh-300g--4441772'),
    dill:catalogProduct('Укроп Global Village свежий','Укроп',50,8999,[32,2.05,0.5,4.05],'ukrop-global-village-svezhiy-50g--4399428'),
    blackPepper:catalogProduct('Перец Kotanyi чёрный молотый','Чёрный перец',20,9399,[251,10.39,3.26,63.95],'perets-kotanyi-chernyy-molotyy-20g--88780'),
    strawberry:catalogProduct('Клубника Puro Delicio Berry Party','Клубника',300,83999,[41,0.7,0.3,7.7],'klubnika-puro-delicio-berry-party-300g--4334037')
  };
  for (const [id, category, servingNote] of [
    ['salad','Готовые блюда','Готовый крабовый салат «Пятёрочка Кафе». Одна упаковка — 180 г. Условия хранения указаны на этикетке.'],
    ['curd','Молочные продукты','Можно есть прямо из упаковки или размять вилкой.'],
    ['snickers','Сладости','Порцию удобно отломить и взвесить, остаток завернуть на другой день.']
  ]) products[id] = {...products[id],readyToEat:true,category,servingNote};
  Object.assign(products.potato, {weighed:true, yieldRate:0.8});
  Object.assign(products.banana, {weighed:true, yieldRate:0.65});
  products.garlic.yieldRate = 0.85;
  products.strawberry.yieldRate = 0.96;
  for (const id of ['potato','banana','garlic','strawberry']) {
    const p = products[id];
    p.source += '. Расчётная съедобная доля — ' + Math.round(p.yieldRate * 100) + '%.';
  }
  products.strawberry.sourceUrl = 'https://5ka.ru/catalog/yagody--251C51908/';
  products.strawberry.nutritionSource = 'Справочные КБЖУ свежей клубники в каталоге «Пятёрочки»';
  products.strawberry.nutritionUrl = 'https://5ka.ru/product/klubnika-250g--26113/';
  products.blackPepper.nutritionSource = 'USDA FoodData Central, чёрный перец';
  products.blackPepper.nutritionUrl = 'https://fdc.nal.usda.gov/food-details/170931/nutrients';
  products.butter.sourceUrl = 'https://5ka.ru/tags/maslo-krestyanskoe/';
  products.egg.nutritionSource = 'На 100 г без скорлупы. Для расчёта одно яйцо С1 принято за 50 г съедобной части.';
  products.egg.yieldRate = 500 / 650;
  products.chocolate.quantityOffer = {minUnits:2,unitKop:11699};
  products.lentil.quantityOffer = {minUnits:2,unitKop:9279};
  const slots = ['breakfast','lunch','dinner','snack'];
  const recipes = {...original.recipes,...coldMenu.recipes};
  const varied = portions.map((day, dayIndex) => day.map((grams, slotIndex) => {
    const id = 'v' + (dayIndex+1) + (slotIndex+1);
    recipes[id] = {...instructions[id],slot:slots[slotIndex],grams};
    if (alternatives[id]) recipes[id + '-other'] = {...alternatives[id],slot:slots[slotIndex],grams:{...grams}};
    return id;
  }));
  function recipe(id, name, slot, grams, minutes, tool, method) {
    recipes[id] = {name,slot,grams,minutes,tool,method};
  }
  recipe('candy-vanilla','Ванильный зефир','snack',{marshmallow:30},1,'Без готовки',
    'Отдели нужную порцию зефира. Остальное закрой в упаковке.');
  recipe('cream-vanilla','Творожный крем с кусочками зефира','snack',{curd:100,marshmallow:20},3,'Миска и вилка',
    'Разомни творог с ложкой воды до кремовой текстуры. Нарежь зефир мелкими кубиками и вмешай в творог.');
  recipe('half-snickers','Snickers к чаю','snack',{snickers:25},1,'Без готовки',
    'Отрежь порцию батончика и взвесь. Оставшуюся часть заверни на другой день.');
  recipe('snickers-curd','Творожный десерт со Snickers','snack',{curd:90,snickers:15},4,'Миска и нож',
    'Мелко нарежь батончик. Разомни творог до гладкости с ложкой воды и посыпь кусочками сникерса.');
  recipe('chocolate-segments','Дольки молочного шоколада','snack',{chocolate:20},1,'Без готовки',
    'Отломи несколько долек, взвесь порцию и убери плитку в обёртку.');
  for (const sweet of sweets) {
    const id = 'sweet-' + sweet.id, portion = sweet.suggestedGrams;
    const {protein, fat, carbs} = sweet.macros;
    const method = portion === sweet.gramsPerPack ? 'Одна порция — вся упаковка.' :
      'Отмерьте ' + portion + ' г из упаковки ' + sweet.gramsPerPack + ' г. Остаток храните по указаниям на этикетке.';
    products[id] = {name:sweet.name, shortName:sweet.name, category:'Сладости', readyToEat:true, estimated:true,
      unitGrams:sweet.gramsPerPack, suggestedGrams:portion, yieldRate:1, priceKop:sweet.referencePackKop,
      nutrients:[sweet.kcal, protein, fat, carbs], sourceDate:sweet.nutritionCheckedAt, servingNote:method,
      source:'Справочная цена упаковки на публичной витрине «Пятёрочки». Цена и наличие зависят от адреса.',
      nutritionSource:'КБЖУ на 100 г по карточке продукта «Пятёрочки»', sourceUrl:sweet.url, nutritionUrl:sweet.url};
    recipes[id] = {name:sweet.name, slot:'snack', grams:{[id]:portion}, minutes:1, tool:'Без готовки',
      method, coldReady:true, sweetSku:sweet.id};
  }
  for (const id of ['candy-vanilla','cream-vanilla','half-snickers','snickers-curd','chocolate-segments']) {
    recipes[id].coldReady = true;
  }
  recipe('cold-crab-salad-pack','Крабовый салат «Пятёрочка Кафе» из упаковки','lunch',{salad:180},1,'Без нагрева',
    'Открой охлаждённый салат перед обедом. Одна порция — вся упаковка.');
  recipes['cold-crab-salad-pack'].coldReady = true;
  recipe('cold-village-salad-pack','Деревенский салат с курицей и фасолью из упаковки','lunch',{villageSalad:200},1,'Без нагрева',
    'Открой охлаждённую упаковку перед подачей. Граммовка и КБЖУ рассчитаны на весь салат.');
  recipes['cold-village-salad-pack'].coldReady = true;
  recipe('lentil-fish-soup','Чечевичная похлёбка с минтаем','lunch',{fish:180,lentil:55,onion:45,carrot:70},15,'Кастрюля',
    'Мелко нарежь лук и морковь, залей водой и вари до мягкости. Добавь из заготовок варёную чечевицу и кусочки приготовленного минтая. Прогрей всё вместе и подай.');
  recipe('lentil-chicken-pan','Грудка на гриле с тёплой чечевицей','dinner',{chicken:230,lentil:55,carrot:65},10,'Ковш или сковорода',
    'Натри морковь, припусти с ложкой воды. Добавь отварную чечевицу и приготовленное на гриле филе из заготовки. Нарежь мясо поперёк волокон, прогрей вместе и подай.');
  for (const [id,name,grams,price,nutrients,slug] of [
    ['fiveOlivier','Салат Пятёрочка Кафе Оливье 180 г',180,13000,[158,5.6,12.7,5.5],'salat-olive-piaterochka-kafe-180g/ffe3b034-72b8-47e7-b776-bd68b2d02856'],
    ['fiveBiscuit','Печенье Орион (Orion) Шоколадный мальчик (Choco Boy) грибочки 45 г упаковка в ассортименте',45,3600,[530,8,29,59],'pechene-orion-choco-boy-s-obogashchaiushchei-dobavkoi-45g/9ef92cf2-d159-47e3-9380-ae831d8c079e'],
    ['fiveStick','Шоколадный батончик Snickers Стик (Stick) с карамелью арахисом и нугой 20 г',20,3200,[526,8.3,25.5,57.7],'shokoladnyi-batonchik-snickers-20g/abf3e467-152c-42fb-b320-4dcab87ba4ed']
  ]) {
    const url = 'https://eda.yandex.ru/retail/paterocka/product/' + slug;
    products[id] = {name,shortName:name,unitGrams:grams,priceKop:price,nutrients,yieldRate:1,fixed:true,
      estimated:false,source:'Витрина Пятёрочки в Яндекс Еде',sourceDate:'2026-11-28',sourceUrl:url,
      nutritionSource:'Этикетка в карточке товара',nutritionUrl:url,readyToEat:true};
  }
  recipe('five-olivier-lunch','Оливье с ломтиками готового филе и батоном','lunch',{chicken:270,fiveOlivier:180,bread:25},3,'Нож и доска',
    'Нарежь заранее приготовленную грудку. Выложи рядом с оливье и подай с ломтиком батона.');
  products.fiveBiscuit.nutritionSource = 'Orion · Choco Boy классический';
  products.fiveBiscuit.nutritionUrl = 'https://www.orionworld.ru/choco-boy';
  recipe('five-biscuit-apple','Шоколадные грибочки Choco Boy и яблоко','snack',{apple:50,fiveBiscuit:25},1,'Без готовки',
    'Отмерь 25 г печенья из пачки и подай с яблоком. Остаток закрой в упаковке.');
  recipes['five-biscuit-apple'].coldReady = true;
  recipe('five-stick-oats','Яблочная овсянка с половиной Snickers Stick','breakfast',{apple:55,oats:45,fiveStick:10},15,'Кастрюля',
    'Свари хлопья с яблоком. Раздели маленький батончик пополам, покроши одну половину на кашу. Вторую оставь к перекусу.');
  recipe('five-half-stick','Яблоко с половиной Snickers Stick','snack',{apple:60,fiveStick:10},2,'Без готовки',
    'Нарежь яблоко и подай с половиной маленького батончика.');
  recipes['five-half-stick'].coldReady = true;
  recipe('five-stick-apple','Яблочные дольки и маленький Snickers','snack',{apple:50,fiveStick:20},2,'Нож и доска',
    'Нарежь яблоко дольками и подай с батончиком из отдельной упаковки.');
  recipes['five-stick-apple'].coldReady = true;
  for (const source of published) {
    if (!source.portion) continue;
    recipes[source.id] = {...source, grams:source.portion, tool:source.tools.join(', ') || 'Без техники', published:true, coldReady:source.noCook === true};
  }
  return {products, recipes, published, original:original.original, varied, cold:coldMenu.cold, coldRotations:coldMenu.coldRotations,
    feesKop:original.feesKop, checkedAt:original.checkedAt};
});
