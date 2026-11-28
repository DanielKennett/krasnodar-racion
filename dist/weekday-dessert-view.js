(function(root) {
  'use strict';
  const fmt = value => value.toLocaleString('ru-RU',{maximumFractionDigits:2});
  function node(tag,text,cls) {
    const el=document.createElement(tag);
    if (text) el.textContent=text;
    if (cls) el.className=cls;
    return el;
  }
  function control(text,cls) {
    const b=node('button',text,cls); b.type='button'; return b;
  }
  function label(text,input,id) {
    input.id=id;
    const l=node('label',text,'field-label'); l.htmlFor=id;
    return l;
  }
  function open(week,state,day,catalog,trigger,accept) {
    if (document.getElementById('weekday-dessert-dialog')) return;
    const dialog=node('dialog','','balance-dialog'), title=node('h2','Десерт · '+week.days[day].day,'section-title');
    dialog.id='weekday-dessert-dialog'; title.id='weekday-dessert-title'; dialog.setAttribute('aria-labelledby',title.id);
    const pantry=PantryLedger.amounts(PantryLedger.read(),state), extras=RetailShop.extras(state);
    const input={...Object.fromEntries(Object.keys(defaults).map(k=>[k,state[k]])),weekStart:state.weekStart,
      savedWeekMenu:state.savedWeekMenu,weekRepairBackup:state.weekRepairBackup,retailPricing:RetailShop.pricing(state)};
    const previous=week.days[day].meals.find(m=>m.isWeekdayDessert);
    const source=StoreTreats.products(catalog);
    if (previous && !source.some(p=>p.id===previous.readyProduct.id))
      source.push(StoreTreats.reconcile({product:previous.readyProduct},state,source));
    const products=source.filter(p=>StoreTreats.kind(p)==='dessert' && MealSwap.fullNutrition(p) &&
      (pantry['ready:'+p.id]>=0.1 || (p.available===true || p.manual && p.readyConfirmed) && RetailShop.usable(p)) &&
      !RetailShop.stockIssue(p,0.1,pantry,p.unit==='pack' ? (extras[p.id] || 0)*(p.gramsPerPack || 0) : extras[p.id] || 0));
    const search=node('input','','text-field'), select=node('select','','text-field'), grams=node('input','','text-field');
    search.type='search'; search.placeholder='Например, Сникерс'; grams.type='number'; grams.min='0.1'; grams.max='5000'; grams.step='0.1';
    const info=node('p','','fine'), composition=node('details','','swap-composition'), compositionText=node('p','','fine');
    composition.append(node('summary','Состав и аллергены'),compositionText);
    const check=node('input'); check.type='checkbox';
    const review=node('label','','swap-review'); review.append(check,' Я сверил(а) состав и возможные следы на упаковке.');
    const status=node('p','','note'); status.setAttribute('role','status');
    const calculate=control('Проверить порцию','secondary'), apply=control('Добавить в меню','primary');
    const close=control('Закрыть','secondary'), remove=control('Убрать десерт','result-edit-link');
    remove.hidden=!previous; apply.hidden=true;
    const body=node('div','','balance-body');
    if (previous) body.append(node('p','В меню — '+previous.name+' · '+fmt(previous.portionGrams)+' г.','fine'));
    body.append(label('Найти сладость в магазине',search,'weekday-sweet-search'),search,
      label('Товар филиала',select,'weekday-sweet-sku'),select,
      label('Вес порции, г',grams,'weekday-sweet-grams'),grams,info,composition,review,status,calculate,apply,remove);
    dialog.append(title,body,close); document.body.append(dialog);
    let selected, result, worker, revision=0;
    const invalidate=()=>{ revision++; result=null; worker?.terminate(); worker=null; apply.hidden=true; };
    const record=()=>({product:selected,grams:grams.valueAsNumber,reviewed:check.checked ? StoreTreats.reviewKey(selected,state) : ''});
    function assess() {
      invalidate();
      if (!selected) {
        info.textContent=''; composition.hidden=true; review.hidden=true; calculate.disabled=true;
        status.textContent='Подходящих сладостей в каталоге филиала нет.'; return;
      }
      const r=record(), p=selected, assessment=StoreTreats.assess(p,{...state,retailPantry:pantry},r.grams,r.reviewed,false);
      const portion=r.grams>0 && MealSwap.fullNutrition(p) ? StoreTreats.dose(p,r.grams) : null;
      info.textContent=[p.gramsPerPack>0 ? 'Упаковка '+fmt(p.gramsPerPack)+' г' : '',
        portion ? 'порция '+fmt(portion.kcal)+' ккал · Б '+fmt(portion.macros.protein)+' · Ж '+fmt(portion.macros.fat)+' · У '+fmt(portion.macros.carbs)+' г' : ''].filter(Boolean).join(' · ');
      composition.hidden=false; compositionText.textContent=[p.ingredientsText,p.allergensText].filter(Boolean).join(' ') || 'Состав уточни на упаковке.';
      review.hidden=!assessment.restriction?.needsReview;
      status.textContent=assessment.problem || ''; calculate.disabled=!!assessment.problem;
    }
    function productChanged() {
      selected=products.find(p=>p.id===select.value);
      grams.value=selected && previous?.readyProduct.id===selected.id ? previous.portionGrams : selected?.gramsPerPack || 50;
      if (selected && RetailShop.soldOut(selected)) grams.value=Math.min(Number(grams.value),pantry['ready:'+selected.id] || 0);
      check.checked=!!selected && previous?.readyProduct.id===selected.id && previous.reviewed===StoreTreats.reviewKey(selected,state);
      assess();
    }
    function filter(preferred) {
      const rows=products.filter(p=>StoreTreats.matches(p,search.value));
      select.replaceChildren(...rows.map(p=>new Option(p.name,p.id)));
      if (rows.some(p=>p.id===preferred)) select.value=preferred;
      productChanged();
    }
    function preview(selection) {
      invalidate(); const version=revision;
      status.textContent='Проверяем калории, БЖУ и стоимость упаковок на неделю…';
      const args=[week,input,day,catalog,pantry,extras,selection];
      function show(next) {
        if (!dialog.open || revision!==version) return;
        worker?.terminate(); worker=null; result=next;
        if (!result?.ok) { status.textContent=result?.reason || 'Не удалось рассчитать неделю.'; return; }
        const d=result.week.days[day];
        const changed=result.week.days.filter((dd,i)=>JSON.stringify(dd.meals.map(m=>[m.id,m.portionNote]))!==
          JSON.stringify(week.days[i].meals.map(m=>[m.id,m.portionNote]))).length;
        status.textContent='За день '+fmt(d.kcal)+' ккал · Б '+fmt(d.macros.protein)+' · Ж '+fmt(d.macros.fat)+' · У '+fmt(d.macros.carbs)+
          ' г. Корзина на неделю '+fmt(result.totalKop/100)+' ₽. Дней с изменениями — '+changed+'.';
        apply.hidden=false; apply.textContent=selection ? 'Сохранить в меню' : 'Убрать из меню'; apply.focus();
      }
      const fallback=()=>{try { show(WeekdayDessert.plan(...args)); } catch { show(null); }};
      if (typeof Worker!=='undefined' && location.protocol!=='file:') {
        try {
          worker=new Worker('protein-worker.js'); worker.onmessage=e=>show(e.data);
          worker.onerror=()=>{worker?.terminate(); worker=null; fallback();}; worker.postMessage({action:'dessert',args}); return;
        } catch { worker?.terminate(); worker=null; }
      }
      fallback();
    }
    search.oninput=()=>filter(select.value); select.onchange=productChanged; grams.oninput=assess; check.onchange=assess;
    calculate.onclick=()=>preview(record()); remove.onclick=()=>preview(null);
    apply.onclick=()=>{if (result?.ok && accept(result)) dialog.close(); else {invalidate(); status.textContent='Меню изменилось. Открой день ещё раз.';}};
    close.onclick=()=>dialog.close();
    const changed=()=>dialog.close();
    const events=['storage','retail-store-change','retail-shopping-change','pantry-change','meal-swaps-change','protein-balance-change'];
    for (const event of events) root.addEventListener(event,changed);
    dialog.addEventListener('close',()=>{
      invalidate(); for (const event of events) root.removeEventListener(event,changed);
      dialog.remove(); if (trigger.isConnected) trigger.focus();
    },{once:true});
    filter(previous?.readyProduct.id); dialog.showModal(); search.focus();
  }
  root.WeekdayDessertView={open};
})(globalThis);
