const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../dist/receipt-week-model');

for (const base of ['original', 'varied', 'cold']) {
  test('consecutive ' + base + ' weeks have 28 new recipes and fit the daily and cart limits', () => {
    let previous = model.create(base);
    for (let i = 0; i < 3; i++) {
      const previousIds = previous.slots.flat();
      const next = model.nextWeek(previous.base, previousIds);
      const ids = next.slots.flat();
      assert.equal(new Set(ids).size, 28);
      assert.deepEqual(ids.filter(id => previousIds.includes(id)), []);
      assert.deepEqual(model.restore(next), next);
      const week = model.evaluate(next);
      assert.ok(week.basket.totalKop <= 280000);
      for (const day of week.days) {
        assert.ok(day.nutrients[0] <= 1500 && day.nutrients[1] >= 160);
        if (base === 'cold') assert.ok(day.meals.every(meal => meal.coldReady));
      }
      if (base === 'cold') {
        assert.ok(week.basket.lines.some(line => line.id === 'salad'));
        assert.ok(week.basket.lines.some(line => line.id === 'snickers'));
      }
      previous = next;
    }
  });
}

test('new weeks use the selected menu if history has no known recipes or groceries', () => {
  for (const base of ['original', 'varied', 'cold']) {
    assert.deepEqual(model.nextWeek(base, ['unlisted'], ['Неизвестная покупка']), model.create(base));
  }
});

test('a dish manually introduced last week is avoided in every slot of the new week', () => {
  const edited = model.preview(model.create('cold'), 1, 3, 'cold-alt-carrot-dip');
  assert.ok(edited.ok);
  const previous = edited.state.slots.flat();
  const next = model.nextWeek('cold', previous);
  assert.deepEqual(next.slots.flat().filter(id => previous.includes(id)), []);
  assert.equal(new Set(next.slots.flat()).size, 28);
  assert.deepEqual(model.restore(next), next);
});

test('a basket with another brand of curd and tuna selects a lighter rotation with both favourites', () => {
  const next = model.nextWeek('cold', [], ['Творог Магнит', 'Тунец Барс', 'Сельдь Том Кэт в масле', 'Snickers']);
  const lines = model.evaluate(next).basket.lines;
  assert.ok(lines.filter(l => /творог/i.test(l.name)).reduce((sum, l) => sum + l.boughtGrams, 0) <= 1800);
  assert.ok(lines.filter(l => /тунец/i.test(l.name)).reduce((sum,l) => sum + l.grams, 0) < 1250);
  assert.ok(lines.filter(l => /сельдь/i.test(l.name)).reduce((sum,l) => sum + l.grams, 0) < 1200);
  assert.ok(lines.some(l => l.id === 'salad') && lines.some(l => l.id === 'snickers'));
  const following = model.nextWeek('cold', next.slots.flat());
  assert.deepEqual(following.slots.flat().filter(id => next.slots.flat().includes(id)), []);
});
