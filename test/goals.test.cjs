const test = require('node:test');
const assert = require('node:assert/strict');
const model = () => require('../dist/goals-model');
const profile = {sex:'male',age:30,height:180,weight:80,activity:1.2,target:1500};

test('calorie estimate uses sex, age, height, weight and a selected activity factor', () => {
  assert.deepEqual(model().calculate(profile),{resting:1780,maintenance:2136,deficit:636});
  assert.equal(model().calculate({...profile,sex:'female'}).resting,1614);
  assert.equal(model().calculate({...profile,activity:1.55}).maintenance,2759);
  for (const changed of [{age:0},{weight:''},{height:NaN},{activity:9},{sex:''},{target:0}]) {
    assert.equal(model().calculate({...profile,...changed}),null);
  }
});

test('journal counts only explicit entries, replaces the same date and preserves historical maintenance', () => {
  assert.deepEqual(model().total([]),{days:0,deficit:0});
  const row = model().entry('2026-11-28',1500,2136);
  assert.deepEqual(row,{date:'2026-11-28',intake:1500,maintenance:2136});
  assert.equal(model().entry('2026-02-30',1500,2136),null);
  assert.equal(model().entry('2026-11-28',-1,2136),null);
  const rows=model().upsert([row],{...row,intake:1600});
  assert.deepEqual(model().total(rows),{days:1,deficit:536});
  rows.push(model().entry('2026-11-29',2300,2200));
  assert.deepEqual(model().total(rows),{days:2,deficit:436});
  assert.equal(rows[0].maintenance,2136);
});
