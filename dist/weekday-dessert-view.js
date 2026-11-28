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
    const dialog=node('dialog','','balance-dialog'), title=node('h2','Десерт или перекус · '+week.days[day].day,'section-title');
    dialog.id='weekday-dessert-dialog'; title.id='weekday-dessert-title'; dialog.setAttribute('aria-labelledby',title.id);
    const pantry=PantryLedger.amounts(PantryLedger.read(),state), extras=RetailShop.extras(state);
    const input={...Object.fromEntries(Object.keys(defaults).map(k=>[k,state[k]])),weekStart:state.weekStart,
      savedWeekMenu:state.savedWeekMenu,weekRepairBackup:state.weekRepairBackup,retailPricing:RetailShop.pricing(state)};
    const previous=week.days[day].meals.find(m=>m.isWeekdayDessert);
    const options=SnackShelf.options(catalog,state,pantry,extras,previous?.readyProduct);
    const search=node('input','','text-field'), shelf=node('div','','snack-shelf'), grams=node('input','','text-field');
    search.type='search'; search.placeholder='Например, Сникерс'; grams.type='number'; grams.min='0.1'; grams.max='5000'; grams.step='0.1';
    const info=node('p','','fine'), composition=node('details','','swap-composition'), compositionText=node('p','','fine');
    composition.append(node('summary','Состав и аллергены'),compositionText);
    const check=node('input'); check.type='checkbox';
    const review=node('label','','swap-review'); review.append(check,' Я сверил(а) состав и возможные следы на упаковке.');
    const detail=node('section','','snack-portion'), name=node('h3'), origin=node('a','Карточка товара','result-edit-link');
    origin.target='_blank'; origin.rel='noopener noreferrer';
    const status=node('p','','note'); status.setAttribute('role','status');
    const calculate=control('Проверить порцию','secondary'), apply=control('Добавить в меню','primary');
    const close=control('×','snack-close'), remove=control('Убрать из этого дня','result-edit-link');
    close.setAttribute('aria-label','Закрыть'); close.title='Закрыть';
    remove.hidden=!previous; apply.hidden=true;
    const body=node('div','','balance-body');
    if (previous) body.append(node('p','В меню — '+previous.name+' · '+fmt(previous.portionGrams)+' г.','fine'));
    const stamp=Date.parse(catalog?.checkedAt || catalog?.referenceCheckedAt);
    const branchText=[catalog?.address, Number.isFinite(stamp) ? 'данные от '+new Date(stamp).toLocaleDateString('ru-RU') : ''].filter(Boolean).join(' · ');
    detail.append(name,label('Вес порции, г',grams,'weekday-sweet-grams'),grams,info,composition,review,origin,calculate);
    body.append(node('p',branchText,'fine'),label('Найти по названию',search,'weekday-sweet-search'),search,shelf,detail,status,apply,remove);
    const header=node('div','','snack-heading'); header.append(title,close);
    dialog.append(header,body); document.body.append(dialog);
    let selected, result, worker, revision=0;
    const invalidate=()=>{ revision++; result=null; worker?.terminate(); worker=null; apply.hidden=true; };
    const record=()=>({product:selected,grams:grams.valueAsNumber,reviewed:check.checked ? StoreTreats.reviewKey(selected,state) : ''});
    function assess() {
      invalidate();
      if (!selected) {
        info.textContent=''; composition.hidden=true; review.hidden=true; calculate.disabled=true;
        detail.hidden=true; status.textContent=''; return;
      }
      const r=record(), p=selected, assessment=StoreTreats.assess(p,{...state,retailPantry:pantry},r.grams,r.reviewed,false);
      const portion=r.grams>0 && MealSwap.fullNutrition(p) ? StoreTreats.dose(p,r.grams) : null;
      detail.hidden=false; name.textContent=p.name;
      info.textContent=portion ? 'Порция '+fmt(portion.kcal)+' ккал · Б '+fmt(portion.macros.protein)+' · Ж '+fmt(portion.macros.fat)+' · У '+fmt(portion.macros.carbs)+' г' : '';
      const href=p.url || p.sourceUrl; origin.hidden=!/^https:\/\//.test(href || '');
      if (!origin.hidden) origin.href=href;
      composition.hidden=false; compositionText.textContent=[p.ingredientsText,p.allergensText].filter(Boolean).join(' ') || 'Состав уточни на упаковке.';
      review.hidden=!assessment.restriction?.needsReview;
      status.textContent=assessment.problem || ''; calculate.disabled=!!assessment.problem;
    }
    function productChanged(item,explicit) {
      selected=item?.product;
      grams.value=selected && previous?.readyProduct.id===selected.id ? previous.portionGrams : item?.grams || '';
      check.checked=!!selected && previous?.readyProduct.id===selected.id && previous.reviewed===StoreTreats.reviewKey(selected,state);
      assess(); if (explicit) grams.focus();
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
    const browser=SnackShelf.mount(shelf,options,{selectedId:previous?.readyProduct.id,choose:productChanged,autoSelect:true});
    if (!selected) productChanged(options.find(x=>x.product.id===previous?.readyProduct.id) || null,false);
    search.oninput=()=>browser.search(search.value); grams.oninput=assess; check.onchange=assess;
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
    dialog.showModal(); title.tabIndex=-1; title.focus();
  }
  root.WeekdayDessertView={open};
})(globalThis);
