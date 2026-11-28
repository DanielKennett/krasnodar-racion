"use strict";

function updateWeekSummary(answers) {
  const app = document.getElementById("app");
  const facts = document.getElementById("week-facts");
  app.dataset.stage = answers.step === steps.length ? "week" : String(answers.step);
  const rows = [["Город", "Краснодар"]];
  if (answers.stores.length) rows.push(["Магазин", answers.stores.join(", ")]);
  if ((answers.budgetEdited || answers.step >= 3) && answers.budget > 0) {
    rows.push(["Бюджет на неделю", num(answers.budget) + " ₽"]);
  }
  if (answers.hasLimit && answers.kcalLimit > 0) rows.push(["Калории в день", "до " + num(answers.kcalLimit) + " ккал"]);
  const protein = String(answers.macroLimits?.protein?.min ?? "").replace(",", ".");
  if (answers.hasMacros && Number(protein) > 0) rows.push(["Белок в день", "от " + num(Number(protein)) + " г"]);
  const children = rows.map(([label, value]) => {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = label;
    detail.textContent = value;
    row.append(term, detail);
    return row;
  });
  facts.replaceChildren(...children);
}

document.addEventListener("input", event => {
  if (event.target.closest("#screen")) queueMicrotask(() => updateWeekSummary(state));
});
