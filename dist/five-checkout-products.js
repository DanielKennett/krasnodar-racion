(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./receipt-week-food'));
  else root.FiveCheckoutProducts = factory(root.ReceiptWeekFood);
})(globalThis, function (food) {
  'use strict';
  const checkout = 'https://eda.yandex.ru/checkout?placeSlug=pyatyorochka_wzrvb';
  // Pack sizes and full product titles shown in this branch's customer checkout.
  const rows = [
    ['fiveOlivier',food.products.fiveOlivier.name], ['fiveStick',food.products.fiveStick.name], ['fiveBiscuit',food.products.fiveBiscuit.name],
    ['chicken','Филе грудки куриное охлажденное вес',900,0.9],
    ['curd','Творог Кубанский Молочник Уманский обезжиренный 0% 180 г'],
    ['oats','Хлопья овсяные Селяночка Геркулес 500 г'],
    ['bread','Батон Хлебокомбинат Лавина Колос 380 г'],
    ['salad','Салат Пятёрочка Кафе Крабовый 180 г'],
    ['snickers','Шоколадный батончик Сникерс (Snickers) с карамелью арахисом и нугой 50.5 г'],
    ['onion','Лук репчатый вес',800,0.8,'luk-repchatyi/e20d3575-e061-401f-8c1f-82b0b8fe08df'],
    ['carrot','Морковь вес',600,0.6,'morkov/2b5e0aae-2311-484c-b784-71b2ea11ef22'],
    ['apple','Яблоки Глобал Виллэдж (Global Village) Роял Гала вес',1100,1.1]
  ];
  const skus = {};
  for (const [id,title,grams,step = 1,slug] of rows) {
    const product = food.products[id];
    const unitGrams = grams || product.unitGrams;
    skus[id] = {...product, title, step, unitGrams, priceKop:Math.round(product.priceKop * unitGrams / product.unitGrams),
      url:slug ? 'https://eda.yandex.ru/retail/paterocka/product/' + slug : product.sourceUrl};
  }
  return {skus,checkout};
});
