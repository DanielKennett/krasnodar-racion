(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoCookProducts = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const catalog = 'Публичная витрина «Пятёрочки», без адреса магазина';
  const canWithLiquid = 'Взвешивайте содержимое вместе с заливкой, сохраняя её долю в порции. КБЖУ в карточке указаны на 100 г продукта.';

  function product(name, shortName, priceKop, unitGrams, nutrients, slug, category, servingNote, extra = {}) {
    const url = 'https://5ka.ru/product/' + slug + '/';
    return {
      name, shortName, priceKop, unitGrams, yieldRate: 1, nutrients,
      source: catalog, sourceUrl: url, sourceDate: '2026-11-28',
      nutritionSource: '«Пятёрочка», на 100 г продукта', nutritionUrl: url,
      estimated: true, readyToEat: true, servingNote, category, ...extra
    };
  }

  return {
    iwashiCan: product('Сардина Fish House Иваси тихоокеанская натуральная, 245 г', 'Иваси натуральная',
      10000, 245, [197, 20, 13, 0], 'sardina-fish-house-ivasi-tikhookeanskaya-naturalna--4089605', 'Рыба',
      'Распределите рыбу и её сок между порциями. В целой банке 49 г белка.',
      {
        source: 'Предложение продавца «Пятёрочка — Купер» на Мегамаркете, без адреса магазина',
        sourceUrl: 'https://megamarket.ru/catalog/details/sardina-fish-house-ivasi-tihookeanskaya-naturalnaya-245-g-100045546781_43320/'
      }),
    naturalTunaCan: product('Тунец Вкусные Консервы натуральный, 185 г', 'Тунец Вкусные Консервы',
      13000, 185, [101, 23, 1, 0.1], '', 'Рыба',
      'Взвешивайте порцию с соком. Одна банка с маркировкой 101 ккал на 100 г даёт 42,55 г белка.',
      {
        source: 'Предложение продавца «Пятёрочка — Купер» на Мегамаркете, без адреса магазина',
        sourceUrl: 'https://megamarket.ru/catalog/details/tunec-vkusnye-konservy-naturalnyy-185-g-100028421400_43320/',
        nutritionSource: 'Витрина «Купер», тунец «Вкусные Консервы» в собственном соку, 185 г',
        nutritionUrl: 'https://kuper.ru/globusgiper/tunets-vkusnye-konservy-natural-nyy-185-g-845faba'
      }),
    partnerLeanCurd: product('Творог Станция Молочная обезжиренный, 180 г', 'Творог Станция Молочная',
      4000, 180, [90, 18, 0.5, 3.3], '', 'Молочные продукты',
      'Готовый рассыпчатый творог без добавок. На пачку приходится 162 ккал и 32,4 г белка. Хранить при 4 ± 2 °C.',
      {
        source: 'Предложение продавца «Пятёрочка — Купер» на Мегамаркете, без адреса магазина',
        sourceUrl: 'https://megamarket.ru/catalog/details/tvorog-stanciya-molochnaya-obezzhirennyy-180-g-100045549626_43320/',
        nutritionSource: 'То же предложение «Пятёрочка — Купер», на 100 г творога',
        nutritionUrl: 'https://megamarket.ru/catalog/details/tvorog-stanciya-molochnaya-obezzhirennyy-180-g-100045549626_43320/'
      }),
    economyPeaCan: product('Горошек Global Village зелёный из мозговых сортов, 400 г', 'Горошек Global Village',
      8999, 400, [35, 3, 0, 6], 'goroshek-global-village-zelenyy-iz-mozgovykh-sorto--3307409', 'Бобовые', canWithLiquid),
    sardineCan: product('Сардина Красная цена с добавлением масла, 240 г', 'Сардина с маслом',
      8000, 240, [248, 17, 20, 0], 'sardina-krasnaya-tsena-naturalnaya-s-dobavleniem-m--3635640', 'Рыба',
      'КБЖУ партии с маркировкой 248 ккал на 100 г. Взвешивайте рыбу с маслом и соком. В целой банке 40,8 г белка.',
      {
        source: 'Предложение продавца «Пятёрочка — Купер» на Мегамаркете, без адреса магазина',
        sourceUrl: 'https://megamarket.ru/catalog/details/sardina-krasnaya-cena-s-dobavleniem-masla-240-g-100045549476_43320/',
        nutritionSource: '«Пятёрочка — Купер» и данные маркировки банки 4606038077432',
        nutritionUrl: 'https://world.openfoodfacts.net/product/4606038077432'
      }),
    budgetSpratCan: product('Килька Красная цена в томатном соусе, 240 г', 'Килька Красная цена',
      3000, 240, [190, 10, 9.5, 16], 'kilka-krasnaya-tsena-v-tomatnom-souse-240g--3632103', 'Рыба',
      'Перемешайте с томатным соусом. КБЖУ относятся к банке продавца с указанием 190 ккал на 100 г. На всю упаковку приходится 24 г белка.',
      {
        source: 'Предложение продавца «Пятёрочка — Купер» на Мегамаркете, без адреса магазина',
        sourceUrl: 'https://megamarket.ru/catalog/details/kilka-krasnaya-cena-v-tomatnom-souse-240-g-100045549474_43320/',
        nutritionSource: 'То же предложение «Пятёрочка — Купер», на 100 г продукта с соусом',
        nutritionUrl: 'https://megamarket.ru/catalog/details/kilka-krasnaya-cena-v-tomatnom-souse-240-g-100045549474_43320/'
      }),
    greenPeaCan: product('Горошек зелёный Бондюэль Нежный, 400 г', 'Горошек консервированный',
      17499, 400, [35, 3.52, 0.19, 4.64], 'goroshek-bondyuel-nezhnyy-konservirovannyy-400g--16791', 'Бобовые',
      'Нетто 400 г, из них 245 г зерна после слива. Здесь КБЖУ российского продукта на 100 г содержимого с заливкой. Перемешайте и отмерьте порцию вместе с жидкостью.',
      {
        drainedGrams: 245,
        drainedSourceUrl: 'https://vkusvill.ru/goods/zelenyy-goroshek-bondyuel-nezhnyy-400-g-40576/',
        nutritionSource: 'Бондюэль Россия, «Нежный», на 100 г консервов',
        nutritionUrl: 'https://bonduelle.ru/products/bonduelle/canned/peas/peas-400g.html'
      }),
    whiteBeanCan: product('Фасоль Красная цена белая натуральная, 360 г', 'Белая фасоль в банке',
      7299, 360, [84, 6.1, 0, 14.9], 'fasol-krasnaya-tsena-belaya-naturalnaya-360g--4216819', 'Бобовые', canWithLiquid),
    redBeanCan: product('Фасоль Красная цена красная в собственном соку, 360 г', 'Красная фасоль в банке',
      8699, 360, [80, 5, 0.5, 13], 'fasol-krasnaya-tsena-krasnaya-v-sobstvennom-soku-3--3415786', 'Бобовые', canWithLiquid),
    tunaCan: product('Тунец Fish House кусочками в собственном соку, 185 г', 'Тунец в собственном соку',
      21799, 185, [104, 24, 1, 0], 'tunets-fish-house-kusochki-v-sobstvennom-soku-185g--3302994', 'Рыба', canWithLiquid),
    pinkSalmonCan: product('Горбуша Красная цена натуральная, 240 г', 'Горбуша в собственном соку',
      15000, 240, [140, 21, 6, 0], 'gorbusha-krasnaya-tsena-naturalnaya-240g--3632031', 'Рыба', canWithLiquid,
      {
        source: 'Предложение продавца «Пятёрочка — Купер» на Мегамаркете, без адреса магазина',
        sourceUrl: 'https://megamarket.ru/catalog/details/gorbusha-krasnaya-cena-naturalnaya-240-g-100045546780_43320/'
      }),
    herringCan: product('Сельдь Fish House натуральная с добавлением масла, 245 г', 'Сельдь с маслом',
      11499, 245, [239, 17, 19, 0], 'seld-fish-house-naturalnaya-s-dobavleniem-masla-ku--4415588', 'Рыба',
      'В расчёт входит всё съедобное содержимое банки. Разделите рыбу вместе с соком и маслом.'),
    spratCan: product('Килька Знак качества обжаренная в томатном соусе, 240 г', 'Килька в томате',
      8499, 240, [155, 10, 11, 4], 'kilka-znak-kachestva-obzharennaya-v-tomatnom-souse--4106208', 'Рыба',
      'Взвешивайте кильку вместе с томатным соусом. От двух банок корзина применяет цену 72,24 ₽ за банку.',
      {quantityOffer:{minUnits:2,unitKop:7224}}),
    readySausageChicken: product('Сосиски Protelevel из курицы высокобелковые варёные, 150 г', 'Сосиски Protelevel из курицы',
      22499, 150, [120, 21, 4, 0], 'sosiski-iz-kuritsy-protelevel-vysokobelkovye-varyo--4445646', 'Мясо и птица',
      'Варёные сосиски без оболочки, которые магазин предлагает для перекуса на ходу. На пачку приходится 31,5 г белка.'),
    readySausageTurkey: product('Сосиски Protelevel из индейки высокобелковые варёные, 150 г', 'Сосиски Protelevel из индейки',
      24999, 150, [120, 21, 4, 0], 'sosiski-iz-indeyki-protelevel-vysokobelkovye-varyo--4445647', 'Мясо и птица',
      'Варёные сосиски без оболочки, которые магазин предлагает для перекуса на ходу. На пачку приходится 31,5 г белка.'),
    turkeyHam: product('Ветчина Империя вкуса из индейки варёная, 400 г', 'Ветчина из индейки',
      17999, 400, [90, 11, 2, 6], 'vetchina-imperiya-vkusa-iz-indeyki-varyonaya-400g--2072717', 'Мясо и птица',
      'Отрежьте нужную порцию готовой ветчины. Магазин предлагает её для сэндвичей и холодных перекусов.'),
    chickenRoll: product('Рулет Мясная ферма Филейный из мяса кур копчёно-варёный, 100 г', 'Нарезка куриного рулета',
      12599, 100, [91, 14, 3, 2], 'rulet-myasnaya-ferma-fileynyy-iz-myasa-kur-kopchen--4333273', 'Мясо и птица',
      'Готовая копчёно-варёная нарезка. От двух упаковок корзина применяет цену 115,49 ₽ за упаковку.',
      {quantityOffer:{minUnits:2,unitKop:11549}}),
    budgetCurd: product('Творог Красная цена обезжиренный, 180 г', 'Творог Красная цена',
      3999, 180, [54, 12, 0.1, 1.3], 'tvorog-krasnaya-tsena-obezzhirennyy-bzmzh-180g--3404089', 'Молочные продукты',
      'Можно есть прямо из пачки. В составе творога под этой маркой показатели зависят от производителя, сверьте БЖУ своей пачки.'),
    leanCurd: product('Творог А.Ростагрокомплекс обезжиренный, 180 г', 'Творог А.Ростагрокомплекс',
      8999, 180, [89.7, 18, 0.5, 3.3], 'tvorog-a-rostagrokompleks-obezzhirennyy-bzmzh-180g--4227558', 'Молочные продукты',
      'Готовый творог из обезжиренного молока и закваски. В одной пачке 32,4 г белка.'),
    cucumber: product('Огурцы среднеплодные весовые', 'Огурец свежий',
      1850, 100, [16.5, 0.8, 0.1, 3.4], 'ogurtsy-sredneplodnye--4314547', 'Овощи',
      'Ополосните и нарежьте. На витрине 184,99 ₽ за 1 кг, шаг расчёта — 100 г за 18,50 ₽. На кассе оплата по фактическому весу.', {weighed:true}),
    villageSalad: product('Салат Деревенский с курицей и фасолью Пятёрочка Кафе, 200 г', 'Салат с курицей и фасолью',
      16999, 200, [196, 6.9, 14, 10.6], 'salat-derevenskiy-s-kuritsey-i-fasolyu-pyatyorochk--4315310', 'Готовые блюда',
      'Одна упаковка готового холодного салата. На все 200 г приходится 392 ккал и 13,8 г белка.')
  };
});
