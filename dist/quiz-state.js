"use strict";
const steps = [
  "Магазин",
  "Кто ест",
  "Приёмы пищи",
  "Бюджет",
  "Калории и БЖУ",
  "Тип питания",
  "Вкусы",
  "Ограничения",
  "Кухня",
  "Читмилы и перекусы",
];
const mealNames = {
  breakfast: ["☕", "Завтрак", "Общие завтраки"],
  lunch: ["🍜", "Обед", "Общие обеды"],
  dinner: ["🍽️", "Ужин", "Общие ужины"],
};
const dietTiles = [
  ["all", "🥩", "Обычное", "Ем всё"],
  ["fish", "🐟", "Пескетарианство", "Рыба без мяса"],
  ["vegetarian", "🥗", "Вегетарианство", "Без мяса и рыбы"],
  ["vegan", "🌱", "Веганство", "Только растительное"],
];
const allergyTiles = [
  ["🌰", "Орехи"],
  ["🌾", "Глютен"],
  ["🥛", "Лактоза"],
  ["🥜", "Арахис"],
  ["🦐", "Морепродукты"],
  ["🥚", "Яйца"],
  ["🍯", "Мёд"],
  ["🫘", "Соя"],
  ["🐟", "Рыба"],
  ["🍊", "Цитрусовые"],
  ["🫓", "Кунжут"],
];
const avoidTiles = [
  ["🍄", "Грибы"],
  ["🧅", "Лук"],
  ["🧄", "Чеснок"],
  ["🫒", "Оливки"],
  ["🍆", "Баклажаны"],
  ["🌿", "Кинза"],
  ["🌶️", "Острое"],
  ["🍬", "Сахар"],
  ["🥓", "Свинина"],
  ["🥩", "Красное мясо"],
  ["☕", "Кофеин"],
  ["🧊", "Тофу"],
];
const equipmentTiles = [
  ["🔥", "Плита"],
  ["🍳", "Сковорода на плите"],
  ["🥧", "Духовка"],
  ["⏲️", "Микроволновка"],
  ["🍲", "Мультиварка"],
  ["🌀", "Аэрогриль"],
  ["♨️", "Электрогриль"],
  ["🥤", "Блендер"],
  ["♨️", "Пароварка"],
  ["🍳", "Сковорода-гриль"],
];
const allExclusionNames = [...allergyTiles, ...avoidTiles].map(
  (item) => item[1],
);
const defaults = {
  step: 0,
  stores: [],
  retailBranch: null,
  adults: 2,
  children: 0,
  meals: Object.keys(mealNames),
  shared: ["dinner"],
  budget: 5600,
  budgetEdited: false,
  hasLimit: false,
  kcalLimit: null,
  hasMacros: false,
  macroLimits: {},
  diet: "all",
  likes: [],
  dislikes: [],
  exclusions: [],
  equipment: ["Плита", "Духовка", "Микроволновка"],
  maxCookMinutes: null,
  customCookTime: false,
  minimalCooking: false,
  treatDaysPerWeek: 0,
  favoriteMealIds: [],
  storeTreatFavorites: {},
  treatExtraKcal: 0,
  includeSnacks: false,
  snackKinds: [],
};
const storageKey = "kuban-quiz-v1";
const screen = document.getElementById("screen"),
  footer = document.getElementById("actions"),
  back = document.getElementById("back");
const state = structuredClone(defaults);
function readQuizStorage(name) {
  try { return globalThis[name].getItem(storageKey); } catch { return null; }
}
function decodeQuiz(raw) {
  let saved;
  try { saved = JSON.parse(raw); } catch { return null; }
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return null;
  if (saved.quizVersion == null) {
    // In the nine-question quiz index 9 represented a completed plan.
    if (saved.step === 9) saved.step = steps.length;
    saved.favoriteMealIds ??= [];
    saved.snackKinds ??= [];
  }
  if (
    Number.isInteger(saved.step) &&
    saved.step >= 0 &&
    saved.step <= steps.length &&
    Object.keys(defaults)
      .filter((k) => Array.isArray(defaults[k]))
      .every((k) => Array.isArray(saved[k]))
  )
    return { ...saved, quizVersion: 2 };
  return null;
}
let lastSharedQuiz = readQuizStorage("localStorage");
{
  const sharedQuiz = decodeQuiz(lastSharedQuiz);
  const previousSession = decodeQuiz(readQuizStorage("sessionStorage"));
  if (previousSession && (!sharedQuiz || previousSession.fallbackFor === lastSharedQuiz)) {
    delete previousSession.fallbackFor;
    Object.assign(state, previousSession);
    save();
  } else if (sharedQuiz) Object.assign(state, sharedQuiz);
}
function syncStoredQuiz() {
  const current = readQuizStorage("localStorage");
  if (current === lastSharedQuiz) return false;
  const updated = decodeQuiz(current);
  if (!updated) return false;
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, structuredClone(defaults), updated);
  lastSharedQuiz = current;
  return true;
}
function save() {
  const serialized = JSON.stringify({ ...state, quizVersion: 2 });
  try {
    const current = localStorage.getItem(storageKey);
    // A queued storage event will restore the newer plan and invalidate old render work.
    if (current !== lastSharedQuiz && decodeQuiz(current)) return;
    if (current !== serialized) localStorage.setItem(storageKey, serialized);
    lastSharedQuiz = serialized;
    return;
  } catch { /* Keep the current tab usable when persistent storage is disabled or full. */ }
  try {
    // A tab-only edit can be recovered while its durable base is still current.
    const fallback = lastSharedQuiz ? JSON.stringify({ ...state, quizVersion: 2, fallbackFor: lastSharedQuiz }) : serialized;
    sessionStorage.setItem(storageKey, fallback);
  } catch {}
}
function escapeText(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
const num = (value) => Number(value).toLocaleString("ru-RU");
function cookTimeText(minutes) {
  const hours = Math.floor(minutes / 60);
  if (!hours) return minutes + " мин";
  return hours + " ч" + (minutes % 60 ? " " + minutes % 60 + " мин" : "");
}
function toggle(list, item) {
  return list.includes(item) ? list.filter((v) => v !== item) : [...list, item];
}
function nextButton(label = "Далее", enabled = true) {
  if (state.resultEditBackup) label = "Пересчитать меню";
  footer.hidden = false;
  document.getElementById("app").classList.add("has-footer");
  footer.innerHTML = `<button class="primary" type="button" data-next ${enabled ? "" : "disabled"}>${label}<i aria-hidden="true" class="chevron"></i></button>`;
}
function heading(title, sub = "") {
  return `<h1 tabindex="-1">${title}</h1>${sub ? `<p class="intro">${sub}</p>` : ""}`;
}
function hint(icon, title, text) {
  return `<div class="hint"><span aria-hidden="true">${icon}</span><div>${title ? `<strong>${title}</strong>` : ""}${text}</div></div>`;
}
function go(step) {
  state.step = Math.max(0, Math.min(steps.length, step));
  save();
  render();
  window.scrollTo(0, 0);
  screen.querySelector("h1")?.focus({ preventScroll: true });
}
function rerender(selector) {
  save();
  render();
  if (selector) screen.querySelector(selector)?.focus({ preventScroll: true });
}
