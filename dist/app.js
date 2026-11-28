"use strict";
const views = [
  shops,
  household,
  mealsView,
  budgetView,
  limitView,
  dietView,
  tastes,
  restrictions,
  kitchen,
  indulgencesView,
];
let cachedKey = "",
  cachedResult;
let activeWorker = null;
let pendingCatalog = 0;
let resultCatalog = null;
let menuNotice = '';
let stockRetryToken = '';
function matchesBranch(data,active) {
  return active && data && data.store === active.store && String(data.branch) === String(active.branch);
}
function sameCatalog(left,right) {
  return left && right && left.checkedAt === right.checkedAt && left.lastRefreshAt === right.lastRefreshAt &&
    left.offline === right.offline && left.live === right.live && JSON.stringify(left.products) === JSON.stringify(right.products);
}
let lastPublishedCheck = 0;
async function refreshPublishedCatalog() {
  const active = RetailShop.current(state);
  const interval = 5 * 60 * 1000;
  if (!RetailShop.staticCatalog || document.hidden || active?.store !== 'magnit' || active.branch !== '992369' ||
      Date.now() - lastPublishedCheck < interval) return;
  lastPublishedCheck = Date.now();
  const data = await RetailShop.catalog(state,true);
  if (!matchesBranch(data,RetailShop.current(state))) return;
  if (state.step === steps.length && (!resultCatalog || !sameCatalog(data,resultCatalog))) {
    resultCatalog = data;
    if (!cachedResult?.ok) cachedKey = '';
    if (activeWorker) cancelSearch();
    render();
    window.dispatchEvent(new Event('retail-shopping-change'));
  }
  window.dispatchEvent(new CustomEvent('published-catalog-checked',{detail:data}));
}
function cancelSearch() {
  activeWorker?.terminate();
  activeWorker = null;
}
function searchMenu(input, key) {
  cancelSearch();
  if (typeof Worker !== "undefined" && location.protocol !== "file:") {
    try {
      const worker = new Worker("plan-worker.js");
      activeWorker = worker;
      screen.innerHTML = heading("Подбираем меню на неделю") + '<p class="intro" role="status">Проверяем блюда по калориям, бюджету и твоим настройкам.</p>';
      const finish = result => {
        if (activeWorker !== worker) return;
        const focusResult = screen.contains(document.activeElement);
        cancelSearch();
        cachedResult = result;
        cachedKey = key;
        render();
        if (focusResult) screen.querySelector("h1")?.focus({ preventScroll: true });
      };
      worker.onmessage = event => finish(event.data);
      worker.onerror = () => {
        if (activeWorker === worker) finish(MenuPlanner.buildMenu(input));
      };
      worker.postMessage(input);
      return;
    } catch {
      cancelSearch();
    }
  }
  cachedResult = MenuPlanner.buildMenu(input);
  cachedKey = key;
  render();
}
function budgetHint() {
  const node = document.getElementById("budget-per");
  if (node)
    node.textContent =
      state.budget > 0
        ? `≈ ${num(Math.round(state.budget / 7))} ₽ в день на всех`
        : "Введи бюджет на неделю.";
  const amount = document.getElementById("budget"),
    range = document.getElementById("range");
  amount.style.setProperty(
    "--number-width",
    Math.max(2, amount.value.length + 0.4) + "ch",
  );
  range.max = Math.max(30000, Math.min(1000000, state.budget || 0));
  range.value = state.budget || 500;
  range.style.setProperty(
    "--position",
    (100 * (range.value - range.min)) / (range.max - range.min) + "%",
  );
  document.querySelector(".range-labels span:last-child").textContent =
    num(range.max) + " ₽";
}
function render() {
  if (document.getElementById('receipt-week')?.hidden === false) return;
  const i = state.step;
  updateWeekSummary(state);
  back.hidden = i === 0 && !state.resultEditBackup;
  footer.hidden = true;
  document.getElementById("app").classList.remove("has-footer");
  document.getElementById("progress").innerHTML =
    i < steps.length
      ? `<div class="bars" aria-hidden="true">${steps.map((_, j) => `<i class="${j <= i ? "on" : ""}"></i>`).join("")}</div><div class="step-line"><span>${steps[i]}</span><span>Шаг ${i + 1} из ${steps.length}</span></div>`
      : "";
  if (i === steps.length) {
    const ledger = window.PantryLedger?.sync(state);
    const input = {
      ...Object.fromEntries(
        Object.keys(defaults).map((key) => [key, state[key]]),
      ),
      kcalLimit: state.hasLimit ? state.kcalLimit : null,
      macroLimits: nutritionSettings().limits || {},
      treatExtraKcal: state.hasLimit && state.treatDaysPerWeek ? state.treatExtraKcal : 0,
      weekStart:state.weekStart,
    };
    const previousDishIds = ledger ? PantryLedger.previousDishIds(ledger) : [];
    if (previousDishIds.length) input.previousDishIds = previousDishIds;
    const retailer = window.RetailShop?.current(state);
    if (retailer && !matchesBranch(resultCatalog,retailer)) {
      const token = ++pendingCatalog;
      screen.innerHTML = heading("Проверяем цены магазина") + '<p class="intro" role="status">Сверяем наличие в выбранном филиале.</p>';
      RetailShop.catalog(state).then(data=>{
        if (token !== pendingCatalog || state.step !== steps.length) return;
        resultCatalog = data; render();
      });
      return;
    }
    const scopedFavorites = retailer && state.storeTreatFavorites?.[retailer.store + '/' + retailer.branch];
    if (scopedFavorites?.length) input.storeTreatFavorites = {[retailer.store + '/' + retailer.branch]:scopedFavorites};
    else delete input.storeTreatFavorites;
    const key = JSON.stringify(input);
    const implicitFavorites = input.treatDaysPerWeek > 0 && !input.favoriteMealIds.length &&
      !scopedFavorites?.length && state.savedWeekMenu?.result?.favoriteMealIds?.length;
    if (key !== cachedKey && !implicitFavorites && [1,2].includes(state.savedWeekMenu?.version) && state.savedWeekMenu.key === key && state.savedWeekMenu.result?.ok) {
      cachedKey = key;
      cachedResult = state.savedWeekMenu.result;
    }
    if (key !== cachedKey) {
      if (retailer) searchMenu({...input,retailProducts:resultCatalog.products,retailExtras:RetailShop.extras(state),
        retailPricing:RetailShop.pricing(state),retailPantry:ledger ? PantryLedger.amounts(ledger,state) : {}},key);
      else searchMenu(input,key);
      return;
    }
    if (cachedResult.ok && state.savedWeekMenu?.version === 1 && state.weekRepairBackup?.key === key &&
        state.weekRepairBackup.base?.ok && cachedResult.days.some(d=>d.meals.some(m=>m.isProteinRepair))) {
      const pins = MealSwap.pins(cachedResult,state);
      cachedResult = state.weekRepairBackup.base;
      MealSwap.rebase(state,cachedResult,pins);
      ProteinBalance.repairRecords(state,state.weekRepairBackup.repairs || {});
      delete state.weekRepairBackup;
      menuNotice = 'Обновили сохранённую неделю. Закреплённые порции сохранены, добор белка можно пересчитать.';
    }
    const pantry = ledger ? PantryLedger.amounts(ledger,state) : {};
    let week = cachedResult.ok ? MealSwap.apply(cachedResult,state) : cachedResult;
    const saladTargets = retailer ? SaladReplacement.blocked(state,resultCatalog,week,pantry) : [];
    if (cachedResult.ok && retailer && !saladTargets.length) {
      const removed = MealSwap.reconcileStock(state,cachedResult,resultCatalog,pantry);
      if (removed.length) {
        week = MealSwap.apply(cachedResult,state);
        menuNotice = 'Вернули исходные рецепты. В этом магазине закончились продукты для замены — ' + [...new Set(removed)].join(', ') + '.';
        save();
      }
    }
    if (cachedResult.ok && (state.savedWeekMenu?.result !== cachedResult || state.savedWeekMenu.version !== 2)) {
      state.savedWeekMenu = {version:2,key,result:cachedResult};
      save();
    }
    window.MealSwap?.bind(state,cachedResult.ok ? cachedResult : null);

    const scheduledDesserts = week.ok ? week.days.flatMap((d,day)=>d.meals.filter(m=>m.isWeekdayDessert)
      .map(m=>({day,product:m.readyProduct,grams:m.portionGrams,reviewed:m.reviewed}))) : [];
    const dessertIssue = scheduledDesserts.length && StoreTreats.prepareWeekdays({...input,weekdayDesserts:scheduledDesserts,
      retailProducts:resultCatalog.products,retailPantry:pantry}).problem;
    const stockProblem = dessertIssue || retailer && week.ok && week.shopping.filter(r=>r.sku).map(r=>{
      const current = resultCatalog.products.find(p=>String(p.id)===String(r.sku));
      return RetailShop.stockIssue(current || r.readyProduct,r.grams,pantry);
    }).find(Boolean);
    const shortages = retailer && week.ok ? RetailShop.quote(week.shopping,resultCatalog.products,RetailShop.extras(state),[],
      pantry,RetailShop.pricing(state)).missing.filter(r=>r.unavailable || scheduledDesserts.some(s=>s.product.id===r.sku)) : [];
    if (shortages.length && !stockProblem && !saladTargets.length && !scheduledDesserts.length && !MealSwap.pins(cachedResult,state).length) {
      const token = JSON.stringify([key,resultCatalog.checkedAt,pantry,shortages.map(r=>r.id)]);
      if (stockRetryToken !== token) {
        stockRetryToken = token;
        menuNotice = 'Обновили меню по наличию в выбранном магазине.';
        searchMenu({...input,retailProducts:resultCatalog.products,retailExtras:RetailShop.extras(state),
          retailPricing:RetailShop.pricing(state),retailPantry:pantry},key);
        return;
      }
    }
    const displayed = saladTargets.length ? {ok:false,status:'treat',stockBlocked:true,editStep:9,
      message:'Для запланированных порций не хватает салата дома и в выбранном филиале. Выбери похожий салат, чтобы проверить меню и стоимость недели.'} : stockProblem || shortages.length ? {ok:false,status:stockProblem ? 'treat' : 'filters',
      dessertDays:scheduledDesserts.map(s=>({day:s.day,label:week.days[s.day].day})),
      stockBlocked:true,editStep:stockProblem ? 9 : 0,message:shortages.length ? 'Чтобы собрать эту неделю, нужна замена. Не удалось подтвердить наличие или цену — ' +
        shortages.map(r=>r.name).join(', ') + '.' : stockProblem + ' Выбери доступный товар или уточни запас дома.'} : week;
    function applyReplan(next,day) {
      if (cachedKey !== key || (cachedResult.ok && state.savedWeekMenu?.key !== key) || state.step !== steps.length) return false;
      const scope = MealSwap.activeScope(state);
      const backup = {key,base:cachedResult,swaps:state.mealSwaps?.[scope],repairs:ProteinBalance.repairRecords(state),
        bought:state.resultBought,shoppingKey:state.resultShoppingKey};
      if (!MealSwap.rebase(state,next.baseWeek,next.pins)) return false;
      if (next.favoriteRows) {
        const branch = StoreTreats.scopeKey(state);
        backup.previousKey = key;
        backup.favoriteRows = StoreTreats.selected(state);
        state.storeTreatFavorites = {...state.storeTreatFavorites,[branch]:next.favoriteRows};
        cachedKey = JSON.stringify({...input,storeTreatFavorites:{[branch]:next.favoriteRows}});
        backup.key = cachedKey;
      }
      if (cachedResult.ok) state.weekRepairBackup = backup;
      else delete state.weekRepairBackup;
      ProteinBalance.repairRecords(state,{});
      const pinned = MealSwap.apply(next.baseWeek,state);
      for (const record of next.dayRepairs || []) ProteinBalance.saveChanges(pinned,state,record.day,record.changes);
      cachedResult = next.baseWeek; state.resultTab='menu'; state.resultDay=day ?? state.resultDay ?? 0; menuNotice='';
      render(); document.querySelector('.balance-week-note')?.focus({preventScroll:true});
      return true;
    }
    async function restoreMeal(day,slot) {
      const opening = cachedResult;
      const scope = MealSwap.activeScope(state);
      let nextState = structuredClone(state);
      if (!MealSwap.restore(nextState,opening,day,slot,true)) return false;
      let base = opening;
      const currentInventory = PantryLedger.amounts(PantryLedger.read(),state);
      function check(raw,allDays,projectedState=nextState) {
        const projected = MealSwap.apply(raw,projectedState);
        const days = allDays ? projected.days : [projected.days[day]];
        const problem = days.flatMap(d=>MealSwap.dayWarnings(d,projected)).join(' ');
        const q = RetailShop.quote(projected.shopping,resultCatalog.products,RetailShop.extras(state),[],currentInventory,RetailShop.pricing(state));
        const limit = state.budget*100;
        const partial = q.totalKop == null || RetailBasket.pendingStock(q);
        const allowed = !problem && !q.missing.some(row=>row.unavailable) && (q.totalKop ?? q.subtotalKop) <= limit;
        return {ok:allowed && !partial, unconfirmed:allowed && partial,
          message:[problem,RetailBasket.budgetText(q,state.budget)].filter(Boolean).join(' ')};
      }
      const direct = check(base,false);
      if (!direct.ok) {
        let recovered = false;
        const prior = state.weekRepairBackup?.key === key && state.weekRepairBackup.base;
        if (prior?.ok && prior.days[day]?.meals[slot]?.id === opening.days[day]?.meals[slot]?.id) {
          const keep = MealSwap.pins(opening,nextState);
          const priorState = structuredClone(nextState);
          if (MealSwap.rebase(priorState,prior,keep) && check(prior,true,priorState).ok) {
            const accepted = await ProteinBalance.restoreMessage(direct.message +
              ' Можно вернуть рецепт вместе с прежней неделей и уложиться в ограничения.','Вернуть рецепт и прежнюю неделю');
            if (!accepted) return false;
            base=prior; nextState=priorState; recovered=true;
          }
        }
        if (!recovered && direct.unconfirmed) {
          const accepted = await ProteinBalance.restoreMessage(direct.message,'Вернуть рецепт с предварительной суммой');
          if (!accepted) return false;
          recovered=true;
        }
        if (!recovered) {
          await ProteinBalance.restoreMessage('Вернуть рецепт в этих пределах сейчас не получается. ' + direct.message);
          return false;
        }
      }
      if (opening !== cachedResult || state.step !== steps.length || scope !== MealSwap.activeScope(state)) return false;
      state.mealSwaps = {...state.mealSwaps};
      if (nextState.mealSwaps?.[scope]) state.mealSwaps[scope]=nextState.mealSwaps[scope];
      else delete state.mealSwaps[scope];
      ProteinBalance.repairRecords(state,ProteinBalance.repairRecords(nextState));
      if (base !== opening) delete state.weekRepairBackup;
      cachedResult=base; state.resultDay=day; state.resultTab='menu'; menuNotice='Исходный рецепт возвращён.';
      save(); render(); return true;
    }
    MealSwap.setRestoreAction(state,restoreMeal);
    if (retailer) {
      const profile = {...input,mealSwaps:state.mealSwaps,retailPricing:RetailShop.pricing(state)};
      const extras = {...RetailShop.extras(state)};
      const original = cachedResult;
      SaladReplacementView.bind(state,{catalog:resultCatalog,profile,pantry,extras,base:cachedResult,week,
        accept(next,target) {
          const currentPantry=PantryLedger.amounts(PantryLedger.read(),state);
          if (original!==cachedResult || JSON.stringify(currentPantry)!==JSON.stringify(pantry) ||
              JSON.stringify(RetailShop.extras(state))!==JSON.stringify(extras) ||
              JSON.stringify(RetailShop.pricing(state))!==JSON.stringify(profile.retailPricing)) return false;
          return applyReplan(next,target.add?.day ?? target.day ?? next.firstDay);
        },
        refresh(data) {if (cachedKey===key && matchesBranch(data,retailer)) {resultCatalog=data; render();}}
      });
    }
    renderResult(screen, displayed, state, {
      previousDishIds,
      notice:menuNotice,
      saladTargets,
      showSalads(container) {
        SaladReplacementView.panels(container,saladTargets,state,resultCatalog,(target,id,trigger)=>SaladReplacementView.open(state,target,id,trigger));
      },
      onCatalog(data) {
        if (!matchesBranch(data,RetailShop.current(state)) || cachedKey!==key) return false;
        if (sameCatalog(resultCatalog,data)) return false;
        resultCatalog = data;
        render();
        window.dispatchEvent(new Event('retail-shopping-change'));
        return true;
      },
      edit: editResult,
      dessert(day,trigger) {
        const original=cachedResult, catalog=resultCatalog;
        const profile={...input,retailPricing:RetailShop.pricing(state),savedWeekMenu:{result:{days:original.days}}};
        WeekdayDessertView.open(week,{...state,...profile},day,catalog,trigger,next=>{
          if (cachedResult!==original || key!==cachedKey || catalog!==resultCatalog || state.step!==steps.length) return false;
          if (!next.local) return applyReplan(next,day);
          const base=WeekdayDessert.apply(original,day,next.changes,next.dessert);
          const staged={...state};
          const withoutRepairs={...state,proteinRepairs:{}};
          ProteinBalance.rebindChanges(MealSwap.apply(original,withoutRepairs),MealSwap.apply(base,withoutRepairs),staged,day);
          const projected=MealSwap.apply(base,staged);
          const q=RetailShop.quote(projected.shopping,catalog.products,RetailShop.extras(state),[],
            PantryLedger.amounts(PantryLedger.read(),state),RetailShop.pricing(state));
          if (q.totalKop!==next.totalKop || projected.days.some(d=>!ProteinRepair.withinLimits(d,week.macroLimits,week.kcalLimit))) return false;
          const baseQuote=RetailShop.quote(base.shopping,catalog.products,RetailShop.extras(state),[],
            PantryLedger.amounts(PantryLedger.read(),state),RetailShop.pricing(state));
          base.retailQuote={status:baseQuote.totalKop===null?'partial':'confirmed',totalKop:baseQuote.totalKop,subtotalKop:baseQuote.subtotalKop};
          if (base.storeTreatQuote || next.dessert) base.storeTreatQuote=StoreTreats.quoteSummary(baseQuote,[],state.budget);
          state.proteinRepairs=staged.proteinRepairs;
          cachedResult=base; state.resultTab='menu'; state.resultDay=day;
          menuNotice=next.dessert ? next.dessert.name+' · '+next.dessert.portionGrams.toLocaleString('ru-RU')+' г добавлено в меню.' : 'Порция убрана из меню.';
          render(); return true;
        });
      },
      swap(day,slot,trigger) { window.MealSwap?.open(state,cachedResult,day,slot,trigger); },
      restore:restoreMeal,
      repair(day,trigger) {
        ProteinBalance.open(week,state,day,trigger,next=>applyReplan(next,day));
      },
      undoWeek:state.weekRepairBackup?.key === key ? () => {
        const previous = state.weekRepairBackup, scope=MealSwap.activeScope(state);
        state.mealSwaps = {...state.mealSwaps};
        if (previous.swaps) state.mealSwaps[scope]=previous.swaps; else delete state.mealSwaps[scope];
        ProteinBalance.repairRecords(state,previous.repairs || {});
        state.resultBought=previous.bought; state.resultShoppingKey=previous.shoppingKey;
        if (previous.favoriteRows) {
          state.storeTreatFavorites={...state.storeTreatFavorites,[StoreTreats.scopeKey(state)]:previous.favoriteRows};
          cachedKey=previous.previousKey;
        }
        delete state.weekRepairBackup; cachedResult=previous.base;
        render();
      } : null,
      undoRepair(day) { ProteinBalance.undo(state,day); },
      recalculate(event) { ProteinBalance.open(week,state,null,event.currentTarget,next=>applyReplan(next,null),true); },
      applyBudget(budget) {
        state.budget = budget;
        state.budgetEdited = true;
        go(steps.length);
      },
      applySuggestion(suggestion) {
        state.macroLimits = structuredClone(suggestion.macroLimits);
        if (suggestion.budget != null) {
          state.budget = suggestion.budget;
          state.budgetEdited = true;
        }
        go(steps.length);
      },
      markChanged: save,
    });
    return;
  }
  cancelSearch();
  SaladReplacementView.bind(state,null);
  resultCatalog = null; menuNotice = '';
  window.MealSwap?.bind(state,null);
  pendingCatalog++;
  screen.innerHTML = views[i]();
  if (i === 0) loadRetailBranches();
  if (i === 3) budgetHint();
}
function editResult(step, singleStep = false) {
  if (step > 0 || singleStep) {
    state.resultEditBackup = structuredClone(Object.fromEntries(
      Object.keys(defaults).filter(key => key !== "step").map(key => [key, state[key]])
    ));
    if (step === 8) state.resultEditBackup.grillPrepDays = state.grillPrepDays ?? null;
  }
  go(step);
}
async function loadRetailBranches() {
  const select = document.getElementById('retail-branch');
  const active = window.RetailShop?.current(state);
  if (!select || !active) return;
  try {
    const branches = await RetailShop.branches(active.store);
    if (!select.isConnected || !branches.length) return;
    select.replaceChildren(...branches.map(row => new Option(row.label + (row.label.includes(row.address) ? '' : ' · ' + row.address) +
      (row.operationNote ? ' · ' + row.operationNote : ''), String(row.id))));
    select.value = active.branch;
    if (select.selectedIndex < 0) {
      select.selectedIndex = 0;
      state.retailBranch = select.value;
      save();
    }
  } catch { /* The verified default branch stays selectable offline. */ }
}
function finishStep(next) {
  if (state.resultEditBackup) {
    delete state.resultEditBackup;
    go(steps.length);
  } else {
    go(next);
  }
}
back.addEventListener("click", () => {
  if (state.resultEditBackup) {
    Object.assign(state, state.resultEditBackup);
    finishStep(steps.length);
  } else {
    go(state.step - 1);
  }
});
function advance() {
  if (
    state.step === 3 &&
    !(
      Number.isInteger(state.budget) &&
      state.budget >= 1 &&
      state.budget <= 1000000
    )
  )
    return;
  if (state.step === 4 && !validNutrition()) return;
  if (state.step === 8 && !validCookTime()) return;
  if (state.step === 9 && !validIndulgences()) return;
  if (state.step === 2 && !state.meals.length) return;
  finishStep(state.step + 1);
}
footer.addEventListener("click", (event) => {
  if (event.target.closest("[data-next]")) advance();
});
function updateBudgetDefault() {
  if (!state.budgetEdited)
    state.budget = 2800 * state.adults + 1900 * state.children;
}
screen.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const d = button.dataset;
  if ("shop" in d) {
    const name = KRD_STORES[Number(d.shop)].name;
    if (state.stores[0] !== name) state.retailBranch = null;
    state.stores = [name];
    window.dispatchEvent(new Event('retail-store-change'));
    if (window.RetailShop?.current(state)) {
      save();
      render();
      document.getElementById('retail-branch')?.focus();
    } else finishStep(1);
  } else if (d.count) {
    state[d.count] = Math.min(
      d.count === "adults" ? 12 : 10,
      Math.max(1, state[d.count] + Number(d.delta)),
    );
    updateBudgetDefault();
    rerender(
      `[data-count="${d.count}"][data-delta="${d.delta}"]:not(:disabled)`,
    );
  } else if (d.meal) {
    state[d.meal] = toggle(state[d.meal], d.id);
    state.shared = state.shared.filter((id) => state.meals.includes(id));
    rerender(`[data-meal="${d.meal}"][data-id="${d.id}"]`);
  } else if (d.diet) {
    if (state.diet !== d.diet) {
      state.likes = [];
      state.dislikes = [];
    }
    state.diet = d.diet;
    finishStep(6);
  } else if (d.vote) vote(d.vote === "yes");
  else if ("redo" in d) {
    state.likes = [];
    state.dislikes = [];
    rerender('[data-vote="yes"]');
  } else if (d.toggle) {
    state[d.toggle] = toggle(state[d.toggle], d.value);
    rerender(`[data-toggle="${d.toggle}"][data-value="${d.value}"]`);
  } else if (d.remove) {
    state.exclusions = state.exclusions.filter((v) => v !== d.remove);
    rerender("#extra");
  }
});
screen.addEventListener("change", (event) => {
  if (event.target.id === 'shop-loyalty') {
    const shop = RetailShop.current(state);
    if (shop) state.retailCards = {...state.retailCards,[shop.store]:event.target.checked};
    save();
  }
  if (event.target.id === "retail-branch") {
    state.retailBranch = event.target.value;
    save();
    window.dispatchEvent(new Event('retail-store-change'));
  }
  if (event.target.id === "minimal-cooking") {
    state.minimalCooking = event.target.checked;
    rerender("#minimal-cooking");
  }
  if (event.target.name === "grill-prep-kitchen") {
    state.grillPrepDays = Number(event.target.value);
    save();
  }
  if (event.target.name === "cook-time") {
    state.customCookTime = event.target.value === "custom";
    state.maxCookMinutes = state.customCookTime ? state.maxCookMinutes : Number(event.target.value) || null;
    rerender(state.customCookTime ? "#cook-minutes" : `input[name="cook-time"][value="${event.target.value}"]`);
  }
  if (event.target.id === "macros-toggle") {
    state.hasMacros = event.target.checked;
    rerender(state.hasMacros ? "#macro-protein-min" : "#macros-toggle");
  }
  if (event.target.id === "limit-toggle") {
    state.hasLimit = event.target.checked;
    rerender(state.hasLimit ? "#kcal" : "#limit-toggle");
  }
  if (event.target.id === "children-toggle") {
    state.children = event.target.checked ? 1 : 0;
    updateBudgetDefault();
    rerender("#children-toggle");
  }
});
screen.addEventListener("input", (event) => {
  const element = event.target;
  if (element.id === "budget" || element.id === "range") {
    state.budget = element.valueAsNumber || null;
    state.budgetEdited = true;
    if (element.id === "range")
      document.getElementById("budget").value = state.budget;
    else document.getElementById("range").value = state.budget || 500;
    budgetHint();
    nextButton(
      "Далее",
      Number.isInteger(state.budget) &&
        state.budget > 0 &&
        state.budget <= 1000000,
    );
    save();
  } else if (element.id === "cook-minutes") {
    state.maxCookMinutes = Number.isFinite(element.valueAsNumber) ? element.valueAsNumber : null;
    document.getElementById("cook-time-error").textContent = validCookTime() || !element.value ? "" : "Введи целое число от 1 до 1440.";
    nextButton("Далее", validCookTime());
    save();
  } else if (element.id === "kcal") {
    state.kcalLimit = element.valueAsNumber || null;
    document.getElementById("kcal-error").textContent =
      validLimit() || !element.value ? "" : "Введи целое число от 1 до 20 000.";
    nextButton("Далее", validNutrition());
    save();
  } else if (element.dataset.macro) {
    const key = element.dataset.macro;
    state.macroLimits[key] = { ...state.macroLimits[key], [element.dataset.bound]: element.value };
    document.getElementById("macro-error").textContent = nutritionSettings().error;
    nextButton("Далее", validNutrition());
    save();
  }
});
screen.addEventListener("submit", (event) => {
  if (event.target.id !== "extra-form") return;
  event.preventDefault();
  const value = document.getElementById("extra").value.trim();
  if (!value) return;
  const known = [...allExclusionNames, ...state.exclusions].find(
    (term) => term.toLocaleLowerCase("ru") === value.toLocaleLowerCase("ru"),
  );
  if (!state.exclusions.includes(known || value))
    state.exclusions.push(known || value);
  rerender("#extra");
});
let pointerStart = null;
screen.addEventListener("pointerdown", (event) => {
  const card = event.target.closest("[data-taste]");
  if (!card || event.button !== 0) return;
  pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  card.setPointerCapture(event.pointerId);
});
screen.addEventListener("pointerup", (event) => {
  if (!pointerStart || pointerStart.id !== event.pointerId) return;
  const dx = event.clientX - pointerStart.x,
    dy = event.clientY - pointerStart.y;
  pointerStart = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) vote(dx > 0);
});
screen.addEventListener("pointercancel", () => {
  pointerStart = null;
});
window.addEventListener('protein-balance-change',() => { if (state.step === steps.length) render(); });
window.addEventListener('meal-swaps-change',() => { if (state.step === steps.length) render(); });
window.addEventListener('pantry-change',() => { if (state.step === steps.length) render(); });
if (RetailShop.staticCatalog) {
  window.setInterval(refreshPublishedCatalog,5 * 60 * 1000);
  document.addEventListener('visibilitychange',refreshPublishedCatalog);
  window.addEventListener('online',() => { lastPublishedCheck = 0; refreshPublishedCatalog(); });
}
window.addEventListener('storage',e => {
  if (e.key === storageKey && syncStoredQuiz()) {
    cancelSearch(); pendingCatalog++; cachedKey = ''; resultCatalog=null; menuNotice=''; render(); return;
  }
  if (window.PantryLedger && e.key === PantryLedger.storageKey && state.step === steps.length) render();
});
window.addEventListener('receipt-week-closed', render);
render();
