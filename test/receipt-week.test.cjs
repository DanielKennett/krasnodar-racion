const test = require('node:test');
const assert = require('node:assert/strict');
const model = () => require('../dist/receipt-week-model');
const food = () => require('../dist/receipt-week-food');

test('portion comparison distinguishes serving weight from calories and protein', () => {
  const lunch = {grams:{fish:200,side:100},nutrients:[410,32,12,41]};
  const compare = (grams,kcal,protein,fat=12,carbs=41) => model().portionMatch(lunch,{grams:{dish:grams},nutrients:[kcal,protein,fat,carbs]});
  assert.equal(compare(360,410,32).similar,true);
  assert.equal(compare(361,410,32).similar,false);
  assert.equal(compare(300,385,30).closeNutrition,true);
  assert.equal(compare(300,750,30).closeNutrition,false);
  assert.equal(compare(300,410,4).closeNutrition,false);
  assert.equal(compare(300,410,32,24,41).closeNutrition,false);
  assert.equal(compare(300,410,32,12,4).closeNutrition,false);
});

test('a similar lunch can be found in the cold rotation without shrinking another meal', () => {
  const rotation = food().coldRotations.find(menu => menu.slots[0][1] === 'cold-week-salmon-salad');
  const state = {...rotation, base:'cold', v:1};
  const before = model().evaluate(state).days[0].meals[1];
  const viable = Object.entries(food().recipes).some(([id, recipe]) => {
    if (id === before.id || recipe.slot !== 'lunch' || !recipe.coldReady) return false;
    const result = model().preview(state,0,1,id,{matchPortion:true});
    return result.ok && model().portionMatch(before,result.week.days[0].meals[1]).closeNutrition &&
      result.changes.every(change => model().portionMatch(change.before,change.after).similar);
  });
  assert.ok(viable);
});

test('the assembled week retains its checkout fees when saved and balanced', () => {
  const state = {...model().create('original'),feesKop:12800};
  const result = model().evaluate(state);
  assert.equal(result.basket.totalKop,278220);
  assert.deepEqual(model().restore(state),state);
  const ids = Object.keys(food().recipes).filter(id=>id !== state.slots[0][1] && food().recipes[id].slot === 'lunch');
  const next = ids.map(id=>model().preview(state,0,1,id,{matchPortion:true})).find(trial=>trial.ok);
  assert.ok(next);
  assert.equal(next.state.feesKop,12800);
  assert.equal(next.week.basket.feesKop,12800);
  checkLimits(next.week);
  assert.equal(model().evaluate({...state,feesKop:16000}).ok,false);
});

test('the two-pack offer applies to the cart only after a second chocolate bar is required', () => {
  const state = model().create('varied');
  const chocolate = week => week.basket.lines.find(line => line.id === 'chocolate');
  const initial = chocolate(model().evaluate(state));
  assert.equal(initial.units, 1);
  assert.equal(initial.costKop, 12999);
  const slot = state.slots.flat().findIndex(id => food().recipes[id].grams.chocolate);
  const d = Math.floor(slot / 4), s = slot % 4;
  const standard = food().recipes[state.slots[d][s]].grams.chocolate;
  state.adjustments[d + '.' + s] = {chocolate: standard + 80};
  const changed = chocolate(model().evaluate(state));
  assert.equal(changed.units, 2);
  assert.equal(changed.costKop, 2 * 11699);
});

function checkLimits(week) {
  assert.equal(week.ok, true, week.reason);
  assert.equal(week.days.length, 7);
  assert.ok(week.basket.totalKop <= 280000);
  for (const day of week.days) {
    assert.deepEqual(day.meals.map(m => m.slot), ['breakfast', 'lunch', 'dinner', 'snack']);
    assert.ok(day.nutrients[0] <= 1500 && day.nutrients[1] >= 160, day.nutrients.join(', '));
  }
}

test('every meal and dessert in both seven-day menus has a feasible alternative', () => {
  for (const mode of ['original', 'varied']) {
    const seed = model().create(mode);
    for (const [day, slots] of seed.slots.entries()) {
      slots.forEach((id, index) => {
        const current = food().recipes[id];
        const options = Object.entries(food().recipes).filter(([key, meal]) =>
          key !== id && meal.slot === current.slot && meal.method !== current.method);
        assert.ok(options.some(([key]) => model().preview(seed, day, index, key).ok),
          'No replacement for ' + mode + ', day ' + (day + 1) + ', ' + current.name);
      });
    }
  }
});

test('the original menu reconciles to all nine receipt lines and fees', () => {
  const week = model().evaluate(model().create('original'));
  checkLimits(week);
  assert.deepEqual(week.days.map(day => day.nutrients), [
    [1445.15,168.664,48.487,74.935], [1451.1,164.775,24.43,126.294],
    [1449.64,163.9325,29.458,115.424], [1445.95,164.7365,24.407,124.851],
    [1454,165.1645,24.491,125.606], [1451.02,165.459,29.52,113.706],
    [1443.56,164.702,24.478,123.934]
  ]);
  assert.deepEqual([week.basket.subtotalKop, week.basket.feesKop, week.basket.totalKop], [265420, 11800, 277220]);
  const expected = {
    chicken:[4460,4500,207000], curd:[180,180,6700], oats:[490,500,5700],
    bread:[345,380,4700], salad:[180,180,13000], snickers:[50.5,50.5,6300],
    onion:[680,800,4160], carrot:[1560,1800,5760], apple:[965,1100,12100]
  };
  assert.deepEqual(Object.fromEntries(week.basket.lines.map(line =>
    [line.id,[line.grams,line.boughtGrams,line.costKop]])), expected);
  assert.deepEqual(week.prep.map(batch => [batch.firstDay, batch.lastDay, batch.grams.chicken,
    batch.grams.onion, batch.grams.carrot]), [[0,2,1850,255,535],[3,4,1300,215,520],[5,6,1310,210,505]]);
  for (const batch of week.prep) {
    assert.equal(batch.portions.length, 4 * (batch.lastDay - batch.firstDay + 1));
    for (const portion of batch.portions) {
      const meal = week.days[portion.day].meals[portion.slot];
      assert.equal(meal.id, portion.id);
      assert.deepEqual(meal.grams, portion.grams);
    }
  }
});

test('both templates start independent and round-trip as validated JSON', () => {
  for (const base of ['original', 'varied']) {
    const state = model().create(base);
    checkLimits(model().evaluate(state));
    assert.deepEqual(model().restore(JSON.parse(JSON.stringify(state))), state);
    state.slots[0].pop();
    assert.equal(model().restore(state), null);
    assert.equal(model().create(base).slots[0].length, 4);
  }
});

test('shared edits reject unknown recipes, incompatible slots, bogus weights and excess spending', () => {
  const original = model().create('original');
  for (const badId of ['no-such-recipe', '__proto__', 'constructor', original.slots[0][3]]) {
    const state = structuredClone(original);
    state.slots[0][0] = badId;
    assert.equal(model().restore(state), null);
  }
  const product = Object.keys(food().recipes[original.slots[0][0]].grams)[0];
  for (const adjustments of [{'0.0':{[product]:NaN}}, {'0.0':{[product]:-1}},
    {'0.0':{[product]:20000}}, {'0.0':{unknown:1}}, {'8.0':{[product]:2}},
    {'2.3':{snickers:0.5}}]) {
    assert.equal(model().restore({...original, adjustments}), null);
  }
});

test('alternative dessert previews preserve the selected dish and expose all portion changes', () => {
  const state = model().create('original');
  const before = JSON.stringify(state);
  let selected;
  for (const [id, recipe] of Object.entries(food().recipes)) {
    if (recipe.slot !== 'snack' || state.slots[1][3] === id) continue;
    const candidate = model().preview(state,1,3,id);
    assert.equal(JSON.stringify(state), before, 'preview must not mutate the current plan');
    if (candidate.ok && candidate.changes.length > 1) { selected = candidate; break; }
  }
  assert.ok(selected, 'at least one dessert can be fitted by adjusting its accompaniments');
  checkLimits(selected.week);
  assert.equal(selected.week.days[1].meals[3].id, selected.state.slots[1][3]);
  for (const change of selected.changes) {
    assert.deepEqual(change.after, selected.week.days[change.day].meals[change.slot]);
    assert.notDeepEqual(change.before, change.after);
  }
  assert.deepEqual(model().restore(JSON.parse(JSON.stringify(selected.state))), selected.state);
  assert.deepEqual(model().evaluate(selected.state), selected.week);
  const denied = model().preview(state,1,3,state.slots[1][0]);
  assert.equal(denied.ok, false);
  assert.equal(denied.state, null);
  assert.ok(denied.reason);
});

test('unrounded day limits reject 159.9825 g protein and 1500.006 kcal', () => {
  for (const [grams, index, total] of [[{chicken:83.7},1,159.9825],[{bread:79.8},0,1500.006]]) {
    const state = model().create('original');
    state.adjustments['1.0'] = grams;
    const week = model().evaluate(state);
    assert.equal(week.days[1].nutrients[index], total);
    assert.ok(week.basket.totalKop <= 280000);
    assert.equal(week.ok, false);
    assert.equal(model().restore(state), null);
  }
});

test('one extra gram of curd prices a whole pack before accepting a shared week', () => {
  const state = model().create('original');
  state.adjustments['0.0'] = {curd:91};
  const week = model().evaluate(state);
  assert.equal(week.basket.totalKop, 283920);
  assert.ok(week.days[0].nutrients[0] <= 1500 && week.days[0].nutrients[1] >= 160);
  assert.equal(model().restore(state), null);
});

test('returning a lone replacement to its original dish restores its companion portions', () => {
  const initial = model().create('original');
  const alternate = initial.slots[0][3];
  const changed = model().preview(initial,1,3,alternate);
  assert.ok(changed.ok && changed.changes.length > 1);
  const restored = model().preview(changed.state,1,3,initial.slots[1][3]);
  assert.deepEqual(restored.state, initial);
  assert.deepEqual(restored.week, model().evaluate(initial));
});
