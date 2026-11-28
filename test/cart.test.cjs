const test = require("node:test");
const assert = require("node:assert/strict");
const { recipes } = require("../dist/menu.js");
const catalog = require("../dist/vkusvill-products.js");
const { pack } = require("../dist/vkusvill-cart.js");

test("every recipe ingredient maps to a unique retailer SKU with a valid sale unit", () => {
  const ids = [...new Set(recipes.flatMap(recipe => recipe.ingredients.map(item => item.id)))];
  assert.equal(new Set(Object.values(catalog).map(product => product.id)).size, Object.keys(catalog).length);
  const basket = pack(ids.map(id => ({ id, name: id, grams: 13 })));
  assert.deepEqual(basket.missing, []);
  for (const { product, quantity } of basket.items) {
    assert.ok(product.url.startsWith("https://vkusvill.ru/goods/"));
    assert.ok(product.url.endsWith("-" + product.id + "/"));
    assert.ok(product.unit === "кг" || (product.unit === "шт" && product.grams > 0));
    assert.equal(quantity, product.unit === "кг" ? 0.02 : 1);
  }
});

test("packaged, drained and weighed goods are rounded up independently", () => {
  const basket = pack([{id:"rice", grams:901}, {id:"carrot", grams:311}, {id:"olives", grams:51}]);
  assert.deepEqual(basket.items.map(row => row.quantity), [2, 0.32, 2]);
  assert.deepEqual(basket.missing, []);
});

test("the retailer limit and an unmatched product stay visible", () => {
  const basket = pack([{id:"carrot", grams:40500}, {id:"absent", name:"Неизвестный продукт", grams:80}]);
  assert.equal(basket.items[0].quantity, 40);
  assert.deepEqual(basket.missing, ["Морковь — ещё 0,5 кг", "Неизвестный продукт"]);
});
