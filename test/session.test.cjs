const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '../dist/quiz-state.js'), 'utf8');
const previous = {
  stores: ['Магнит'], adults: 1, children: 0, meals: ['breakfast', 'lunch', 'dinner'],
  shared: [], diet: 'all', likes: [], dislikes: [], exclusions: ['Лактоза'], equipment: ['Электрогриль'],
  hasMacros: true, macroLimits: { protein: { min: '160' } }, hasLimit: true, kcalLimit: 1500, budget: 2800,
};
function loadAndSave(saved) {
  let serialized;
  const context = {
    document: { getElementById: () => null }, structuredClone,
    sessionStorage: { getItem: () => JSON.stringify(saved), setItem: (_key, value) => { serialized = value; } },
  };
  vm.runInNewContext(code + '\nsave();', context);
  return JSON.parse(serialized);
}
test('upgrading a finished nine-step quiz preserves its actual answers and opens the result', () => {
  const upgraded = loadAndSave({ ...previous, step: 9 });
  assert.equal(upgraded.step, 10);
  for (const [key, value] of Object.entries(previous)) assert.deepEqual(upgraded[key], value);
  assert.equal(upgraded.includeSnacks, false);
  assert.equal(upgraded.treatDaysPerWeek, 0);
  assert.deepEqual(upgraded.favoriteMealIds, []);
});
test('an in-progress old quiz and a saved new preferences screen reopen at their respective steps', () => {
  const upgrading = loadAndSave({ ...previous, step: 8 });
  assert.equal(upgrading.step, 8);
  const current = { ...upgrading, step: 9, includeSnacks: true, snackKinds: ['chocolate'], treatDaysPerWeek: 2 };
  assert.deepEqual(loadAndSave(current), current);
});

const quizKey = 'kuban-quiz-v1';
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
  };
}
function openTab(localStorage, sessionStorage = storage()) {
  const context = vm.createContext({ localStorage, sessionStorage, structuredClone, document: { getElementById: () => null } });
  vm.runInContext(code, context);
  return {
    state: () => JSON.parse(vm.runInContext('JSON.stringify(state)', context)),
    save(changes = {}) {
      context.changes = structuredClone(changes);
      vm.runInContext('Object.assign(state, changes); save();', context);
    },
    sync: () => vm.runInContext('syncStoredQuiz()', context),
  };
}
test('a newly opened tab restores an old session-only plan, and later tabs prefer the updated plan', () => {
  const pantry = '{"week":"2026-11-23","revision":4}';
  const local = storage({ 'kuban-household-pantry-v1': pantry });
  const plan = { ...previous, step: 9, weekStart: '2026-11-23', resultBought: ['apple'], retailBranch: '123',
    mealSwaps: { 'scoped-week': { slots: { '0/1': { grams: 210 } } } } };
  const legacy = storage({ [quizKey]: JSON.stringify(plan) });
  const original = openTab(local, legacy);
  const independent = openTab(local);
  assert.equal(independent.state().step, 10);
  assert.deepEqual(independent.state(), original.state());
  for (const [key, value] of Object.entries(plan)) {
    if (key !== 'step') assert.deepEqual(independent.state()[key], value);
  }
  independent.save({ budget: 3200 });
  assert.equal(openTab(local, legacy).state().budget, 3200);
  assert.equal(local.getItem('kuban-household-pantry-v1'), pantry);
});
test('an old tab cannot overwrite a newer quiz before its storage event arrives', () => {
  const local = storage();
  const first = openTab(local);
  first.save({ step: 3, budget: 3500, resultEditBackup: { budget: 2500 } });
  const second = openTab(local);
  second.save({ step: 5, budget: 4200, resultEditBackup: undefined });
  first.save({ step: 4 });
  assert.equal(openTab(local).state().budget, 4200);
  assert.equal(openTab(local).state().step, 5);
  assert.equal(first.sync(), true);
  assert.equal(first.state().step, 5);
  assert.equal(first.state().budget, 4200);
  assert.equal(first.state().resultEditBackup, undefined);
  first.save();
  assert.equal(second.sync(), false);
  assert.equal(first.sync(), false);
});
test('invalid shared data recovers an available session or lets the user start over', () => {
  const local = storage({ [quizKey]: '{' });
  const legacy = storage({ [quizKey]: JSON.stringify({ ...previous, step: 7 }) });
  assert.equal(openTab(local, legacy).state().step, 7);
  assert.equal(openTab(local).state().step, 7);
  local.setItem(quizKey, '{"step":4}');
  const tab = openTab(local);
  assert.equal(tab.state().step, 0);
  tab.save({ step: 1 });
  assert.equal(openTab(local).state().step, 1);
});
test('a full shared store retains edits on reload until another tab updates the durable plan', () => {
  const local = storage();
  const session = storage();
  openTab(local, session).save({ step: 3, budget: 3500 });
  const full = { getItem: local.getItem, setItem() { throw new Error('Quota exceeded'); } };
  const limited = openTab(full, session);
  limited.save({ budget: 4100 });
  assert.equal(openTab(full, session).state().budget, 4100);
  openTab(local).save({ budget: 4800 });
  assert.equal(openTab(local, session).state().budget, 4800);
});
