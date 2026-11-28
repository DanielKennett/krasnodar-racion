(function(root) {
  'use strict';
  const contexts=new WeakMap();
  const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
  const rub=n=>fmt(n/100)+' ₽';
  function node(tag,cls,text) {
    const el=document.createElement(tag);
    el.className=cls;
    if (text!=null) el.textContent=text;
    return el;
  }
  function button(title,cls,handler) {
    const el=node('button',cls,title); el.type='button'; el.addEventListener('click',handler); return el;
  }
  function panels(container,targets,state,catalog,open) {
    for (const target of targets) {
      const box=node('section','panel settings-proposal');
      box.append(node('h2','section-title','Замена для «'+target.product.name+'»'));
      const date=Date.parse(catalog.checkedAt);
      box.append(node('p','fine',[catalog.address,Number.isFinite(date) && 'проверка '+new Date(date).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})].filter(Boolean).join(' · ')));
      const options=SaladReplacement.offers(state,catalog,target.product,target.grams);
      if (!options.length) box.append(node('p','note','В каталоге филиала пока нет подходящего готового салата с подтверждёнными наличием, ценой и КБЖУ.'));
      for (const option of options) {
        const row=node('article','ready-card');
        row.append(node('h3','',option.product.name),node('p','fine',SaladReplacement.portionText(option)),
          node('p','fine','К покупке для одной порции — '+SaladReplacement.packText(option.product,option.purchase)+'.'),
          button('Проверить неделю с этим салатом','secondary',e=>open(target,option.product.id,e.currentTarget)));
        box.append(row);
      }
      container.append(box);
    }
  }
  function bind(state,context) { contexts.set(state,context); }
  async function open(state,target,id,trigger,onApplied) {
    const context=contexts.get(state);
    if (!context || document.getElementById('salad-week-dialog')) return;
    const {catalog,profile,pantry,extras,base,week}=context;
    const option=SaladReplacement.offers(profile,catalog,target.product,target.grams).find(o=>o.product.id===id);
    if (!option) return;
    const dialog=node('dialog','balance-dialog'); dialog.id='salad-week-dialog';
    dialog.setAttribute('aria-labelledby','salad-week-title');
    const title=node('h2','section-title',option.product.name); title.id='salad-week-title';
    const status=node('p','note','Проверяем калории и БЖУ каждого дня, наличие и стоимость всей корзины…');
    status.setAttribute('role','status');
    const body=node('div','balance-body');
    const close=button('Закрыть','secondary',()=>dialog.close());
    dialog.append(title,body,close); body.append(node('p','fine',SaladReplacement.portionText(option)),status);
    document.body.append(dialog); dialog.showModal();
    let worker, cancel;
    const changed=()=>{if(dialog.open) dialog.close();};
    const events=['pantry-change','retail-shopping-change','retail-store-change','meal-swaps-change','storage'];
    for (const event of events) root.addEventListener(event,changed);
    dialog.addEventListener('close',()=>{
      worker?.terminate(); cancel?.();
      for (const event of events) root.removeEventListener(event,changed);
      dialog.remove(); if (trigger?.isConnected) trigger.focus({preventScroll:true});
    },{once:true});
    const review=StoreTreats.reviewKey(option.product,state);
    const args=[base,week,profile,catalog,pantry,extras,target,id,review];
    async function calculate() {
      if (location.protocol!=='file:' && typeof Worker==='function') {
        try {
          worker=new Worker('protein-worker.js');
          return await new Promise((resolve,reject)=>{
            cancel=()=>resolve(null); worker.onmessage=e=>resolve(e.data); worker.onerror=reject;
            worker.postMessage({action:'salad',args});
          });
        } catch { worker?.terminate(); }
      }
      return SaladReplacement.plan(...args);
    }
    try {
      const next=await calculate(); worker?.terminate();
      if (!dialog.open || !next) return;
      if (!next.ok) {status.textContent=next.reason || 'Подобрать неделю в заданных пределах не удалось.'; return;}
      status.textContent='Корзина на семь дней — '+rub(next.totalKop)+(profile.budget ? ' при бюджете '+rub(profile.budget*100) : '')+'.';
      const days=next.week.days.filter(d=>d.meals.some(m=>m.readyProduct?.id===id));
      body.append(node('p','fine','Салат на неделю — '+SaladReplacement.packText(option.product,next.saladLine)+
        '. Стоимость взрослой порции по итоговой цене — '+rub(next.portionKop)+'.'));
      for (const d of days) body.append(node('p','note',d.day+' · '+fmt(d.kcal)+' ккал · Б '+fmt(d.macros.protein)+
        ' г · Ж '+fmt(d.macros.fat)+' г · У '+fmt(d.macros.carbs)+' г.'));
      const details=node('details','swap-composition'); details.append(node('summary','','Меню и КБЖУ всех семи дней'));
      for (const d of next.week.days) details.append(node('p','fine',d.day+' · '+fmt(d.kcal)+' ккал · Б '+fmt(d.macros.protein)+
        ' г · Ж '+fmt(d.macros.fat)+' г · У '+fmt(d.macros.carbs)+' г. '+d.meals.map(m=>m.name).join(', ')+'.'));
      body.append(details);
      const composition=node('details','swap-composition'); composition.open=option.restriction.needsReview;
      composition.append(node('summary','','Состав и аллергены'),node('p','fine',[option.product.ingredientsText,option.product.allergensText].filter(Boolean).join(' ') || 'Проверь состав и возможные следы на упаковке.'));
      if (option.product.sourceUrl) {
        const link=node('a','','Карточка товара'); link.href=option.product.sourceUrl; link.target='_blank'; link.rel='noopener noreferrer'; composition.append(link);
      }
      body.append(composition);
      const confirm=node('input',''); confirm.type='checkbox';
      if (option.restriction.needsReview) {
        if (option.restriction.traces.length) body.append(node('p','swap-warning','Возможные следы — '+option.restriction.traces.join(', ')+'.'));
        const label=node('label','swap-review'); label.append(confirm,'Я сверил(а) состав и возможные следы с ограничениями на упаковке.'); body.append(label);
      }
      if (next.favoriteRows) body.append(node('p','fine','Выбранный салат заменит «'+target.product.name+'» в любимых продуктах для читмила.'));
      const accept=button('Применить замену и меню','primary',async ()=>{
        if (option.restriction.needsReview && !confirm.checked) return;
        accept.disabled=true;
        try {
          const fresh=await RetailShop.catalog(state);
          if (!dialog.open) return;
          const freshQuote=RetailShop.quote(next.week.shopping,fresh.products,extras,[],pantry,RetailShop.pricing(state));
          if (contexts.get(state)!==context || freshQuote.totalKop!==next.totalKop ||
              JSON.stringify(fresh.products)!==JSON.stringify(catalog.products) || !context.accept(next,target)) {
            status.textContent='Меню, цены или запасы изменились. Закрой окно и проверь замену ещё раз.';
            context.refresh?.(fresh); return;
          }
          dialog.close(); onApplied?.();
        } catch {status.textContent='Не удалось сверить каталог. Попробуй ещё раз.'; accept.disabled=false;}
      });
      accept.disabled=option.restriction.needsReview; confirm.addEventListener('change',()=>{accept.disabled=!confirm.checked;}); body.append(accept);
    } catch {if (dialog.open) status.textContent='Не удалось проверить состав недели и цены. Закрой окно и попробуй ещё раз.';}
  }
  root.SaladReplacementView={bind,panels,open};
})(globalThis);
