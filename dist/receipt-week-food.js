(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./receipt-week-original'), require('./receipt-week-recipes'),
      require('./receipt-week-portions'), require('./receipt-week-alternatives'));
  } else {
    root.ReceiptWeekFood = factory(root.ReceiptWeekOriginal, root.ReceiptWeekRecipes, root.ReceiptWeekPortions, root.ReceiptWeekAlternatives);
  }
})(globalThis, function (original, instructions, portions, alternatives) {
  'use strict';
  function catalogProduct(name, shortName, grams, priceKop, nutrients, slug) {
    const url = 'https://5ka.ru/product/' + slug + '/';
    return {name,shortName,unitGrams:grams,priceKop,nutrients,yieldRate:1,estimated:true,
      source:'Публичная витрина «Пятёрочки», цена без привязки к адресу доставки',
      sourceUrl:url,sourceDate:'2026-11-28',nutritionSource:'Карточка продукта, на 100 г',nutritionUrl:url};
  }
  const products = {...original.products,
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
      'chechevitsa-global-village-zelenaya-450g--4169026')
  };
  products.egg.nutritionSource = 'На 100 г без скорлупы. Для расчёта одно яйцо С1 принято за 50 г съедобной части.';
  products.egg.yieldRate = 500 / 650;
  products.chocolate.quantityOffer = {minUnits:2,unitKop:11699};
  products.lentil.quantityOffer = {minUnits:2,unitKop:9279};
  const slots = ['breakfast','lunch','dinner','snack'];
  const recipes = {...original.recipes};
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
  recipe('lentil-fish-soup','Чечевичная похлёбка с минтаем','lunch',{fish:180,lentil:55,onion:45,carrot:70},15,'Кастрюля',
    'Мелко нарежь лук и морковь, залей водой и вари до мягкости. Добавь из заготовок варёную чечевицу и кусочки приготовленного минтая. Прогрей всё вместе и подай.');
  recipe('lentil-chicken-pan','Грудка на гриле с тёплой чечевицей','dinner',{chicken:230,lentil:55,carrot:65},10,'Ковш или сковорода',
    'Натри морковь, припусти с ложкой воды. Добавь отварную чечевицу и приготовленное на гриле филе из заготовки. Нарежь мясо поперёк волокон, прогрей вместе и подай.');
  return {products, recipes, original:original.original, varied, feesKop:original.feesKop, checkedAt:original.checkedAt};
});
