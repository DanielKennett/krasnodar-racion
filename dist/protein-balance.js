(function (root) {
  'use strict';
  const fmt = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
  const rub = kop => fmt.format(kop/100) + ' ₽';
  function key(state,di) {
    const shop = root.RetailShop.current(state);
    return JSON.stringify([state.weekStart,shop?.store,shop?.branch,di]);
  }
  function signature(week,state,di) {
    return JSON.stringify([week.days[di].meals.map(m => [m.id,m.type,m.servings,m.portionGrams,m.kcal,m.macros,
      m.ingredients.map(i=>[i.id,i.grams])]),week.macroLimits,week.days[di].kcalLimit,state.budget,state.exclusions,state.diet,
      state.equipment,state.maxCookMinutes,state.minimalCooking]);
  }
  function clear(state,di) { if (state.proteinRepairs) delete state.proteinRepairs[key(state,di)]; }
  function repairRecords(state,records) {
    const scope = Array.from({length:7},(_,di)=>key(state,di));
    if (records === undefined) return Object.fromEntries(scope.filter(k=>state.proteinRepairs?.[k]).map(k=>[k,state.proteinRepairs[k]]));
    state.proteinRepairs = {...state.proteinRepairs};
    for (const k of scope) delete state.proteinRepairs[k];
    Object.assign(state.proteinRepairs,records);
  }
  function saveChanges(week,state,di,changes) {
    state.proteinRepairs = {...state.proteinRepairs,[key(state,di)]:{signature:signature(week,state,di),changes}};
  }
  function rebindChanges(previous,next,state,di) {
    const record = state.proteinRepairs?.[key(state,di)];
    if (record && record.signature === signature(previous,state,di)) saveChanges(next,state,di,record.changes);
  }
  function notify() {
    if (typeof save === 'function') save();
    root.dispatchEvent(new Event('protein-balance-change'));
  }
  function undo(state,di) { clear(state,di); notify(); }
  function overlay(week,state,skip = -1) {
    if (!week?.ok || !state.proteinRepairs) return week;
    let result = week;
    for (let di=0; di<week.days.length; di++) {
      const record = state.proteinRepairs[key(state,di)];
      if (di === skip || !record?.changes?.length || record.signature !== signature(week,state,di)) continue;
      const changes = record.changes.map(c=>({...c,meal:{...c.meal,isProteinAdjustment:true}}));
      const projected = root.ProteinRepair.apply(result,di,changes);
      if (projected === result) continue;
      result = projected;
      result.days[di] = {...result.days[di],proteinAdjustment:{labels:changes.map(c=>c.meal.name)}};
    }
    return result;
  }
  function node(tag,cls,text) {
    const el = document.createElement(tag); el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function button(title,cls,fn) {
    const el = node('button',cls,title); el.type='button'; el.addEventListener('click',fn); return el;
  }
  function restoreMessage(message,acceptTitle) {
    const dialog = node('dialog','balance-dialog');
    dialog.setAttribute('aria-label','Возврат рецепта');
    dialog.append(node('h2','section-title','Возврат рецепта'),node('p','note',message));
    return new Promise(resolve=>{
      if (acceptTitle) dialog.append(button(acceptTitle,'primary',()=>dialog.close('accept')));
      dialog.append(button(acceptTitle ? 'Отмена' : 'Закрыть','secondary',()=>dialog.close()));
      dialog.addEventListener('close',()=>{ dialog.remove(); resolve(dialog.returnValue === 'accept'); },{once:true});
      document.body.append(dialog); dialog.showModal();
    });
  }
  async function open(week,state,di,trigger,replaceWeek,wholeWeek = false) {
    if (document.getElementById('protein-balance-dialog')) return;
    const dialog = node('dialog','balance-dialog');
    dialog.id = 'protein-balance-dialog';
    const title = node('h2','section-title',wholeWeek ? 'Подобрать меню под бюджет' : 'Добрать белок');
    title.id = 'protein-balance-title'; dialog.setAttribute('aria-labelledby',title.id);
    const body = node('div','balance-body'); body.setAttribute('aria-live','polite');
    body.append(node('p','note',wholeWeek ? 'Сверяем меню с бюджетом на неделю…' : 'Подбираем ужин и перекус. Проверяем БЖУ за день и стоимость упаковок на всю неделю…'));
    const close = button('Закрыть','secondary',()=>dialog.close());
    dialog.append(title,body,close); document.body.append(dialog); dialog.showModal();
    let worker, cancel;
    const changed = () => { if (dialog.open) dialog.close(); };
    const watched = ['pantry-change','retail-shopping-change','meal-swaps-change','retail-store-change','storage'];
    for (const event of watched) root.addEventListener(event,changed);
    dialog.addEventListener('close',()=>{
      worker?.terminate(); cancel?.();
      for (const event of watched) root.removeEventListener(event,changed);
      dialog.remove(); if (trigger?.isConnected) trigger.focus({preventScroll:true});
    },{once:true});
    try {
      const data = await root.RetailShop.catalog(state);
      if (!dialog.open) return;
      const input = {...Object.fromEntries(Object.keys(defaults).map(k=>[k,state[k]])),
        kcalLimit:week.kcalLimit,macroLimits:week.macroLimits,weekStart:state.weekStart,retailPricing:root.RetailShop.pricing(state)};
      if (state.savedWeekMenu?.result?.days) input.savedWeekMenu = {result:{days:state.savedWeekMenu.result.days}};
      if (state.weekRepairBackup?.base?.days) input.weekRepairBackup = {base:{days:state.weekRepairBackup.base.days}};
      const ledger = root.PantryLedger?.read();
      const inventory = ledger ? root.PantryLedger.amounts(ledger,state) : {};
      if (ledger) input.previousDishIds = root.PantryLedger.previousDishIds(ledger);
      const args = [week,input,di,data,inventory,root.RetailShop.extras(state)];
      async function run(action) {
        if (location.protocol !== 'file:' && typeof Worker === 'function') {
          try {
            worker = new Worker('protein-worker.js');
            return await new Promise((resolve,reject) => {
              cancel=()=>resolve(null); worker.onmessage=e=>resolve(e.data); worker.onerror=reject; worker.postMessage({action,args});
            });
          } catch { worker?.terminate(); }
        }
        return root.ProteinRepair[action](...args);
      }
      async function planWeek() {
        body.replaceChildren(node('p','note','Проверяем доступные продукты, стоимость упаковок и ограничения каждого дня…'));
        const next = await run('replan');
        worker?.terminate();
        if (!dialog.open || !next) return;
        if (!next.ok || !Number.isSafeInteger(next.totalKop)) {
          body.replaceChildren(node('p','note',next.reason || 'Не удалось подтвердить полную стоимость недели.')); close.focus(); return;
        }
        const protein = next.week.days.map(d=>d.macros.protein);
        const kcal = next.week.days.map(d=>d.kcal);
        const changes = next.week.days.filter((d,i)=>signature(next.week,state,i) !== signature(week,state,i)).length;
        body.replaceChildren(node('strong','',changes ? 'Вариант на семь дней' : 'Текущее меню укладывается в бюджет'),
          node('p','','Корзина на неделю — ' + rub(next.totalKop) + ' при бюджете ' + rub(state.budget*100) + '.'),
          node('p','note','Белок по дням — ' + fmt.format(Math.min(...protein)) + '–' + fmt.format(Math.max(...protein)) +
            ' г. Максимум за день — ' + fmt.format(Math.max(...kcal)) + ' ккал.'));
        if (!changes) { close.focus(); return; }
        body.append(node('p','note','Дней с изменениями — ' + changes + ' из 7.'));
        const list=node('details','swap-composition'); list.append(node('summary','','Посмотреть меню по дням'));
        for (const d of next.week.days) list.append(node('p','fine',d.day + ' · ' + d.meals.map(m=>m.name).join(', ')));
        body.append(list);
        const accept = button('Применить новую неделю','primary',()=>{
          if (dialog.open && replaceWeek(next)) dialog.close();
        });
        body.append(accept); accept.focus();
      }
      if (wholeWeek) { await planWeek(); return; }
      const result = await run('find');
      worker?.terminate();
      if (!dialog.open || !result || (trigger && !trigger.isConnected)) return;
      const chosen = result.ok ? result : result.alternative;
      function commit() {
        if (!dialog.open || !chosen?.changes?.length || !result.ok) return;
        saveChanges(week,state,di,chosen.changes);
        state.resultDay=di; state.resultTab='menu';
        dialog.close(); notify(); document.querySelector('.balance-applied')?.focus({preventScroll:true});
      }
      if (result.ok) { commit(); return; }
      body.replaceChildren();
      if (!result.ok) body.append(node('strong','',result.reason || 'Подходящий вариант в этих пределах не найден.'));
      if (chosen?.day) {
        for (const c of chosen.changes || []) body.append(node('p','balance-choice',(c.meal.type === 'dinner' ? 'Ужин' : 'Перекус') + ' — ' + c.meal.name +
          (c.meal.portionGrams ? ', ' + fmt.format(c.meal.portionGrams) + ' г' : '')));
        const d = chosen.day;
        body.append(node('p','note','За день — ' + fmt.format(d.kcal) + ' ккал · Б ' + fmt.format(d.macros.protein) +
          ' г · Ж ' + fmt.format(d.macros.fat) + ' г · У ' + fmt.format(d.macros.carbs) + ' г.'));
        if (chosen.totalKop != null && !chosen.excessKop) body.append(node('p','','Корзина на неделю — ' + rub(chosen.totalKop) + '.'));
      }
      if (!result.ok && replaceWeek) {
        body.append(button('Пересобрать неделю с этим блюдом','secondary',()=>{
          planWeek().catch(()=>body.replaceChildren(node('p','note','Не удалось пересчитать неделю. Попробуй ещё раз.')));
        }));
      }
      close.focus();
    } catch {
      body.replaceChildren(node('p','hint','Не удалось проверить меню и цены. Закрой окно и попробуй ещё раз.'));
    }
  }
  const api={overlay,clear,undo,open,repairRecords,saveChanges,rebindChanges,restoreMessage};
  root.ProteinBalance=api;
  if (typeof module === 'object' && module.exports) module.exports=api;
})(globalThis);
