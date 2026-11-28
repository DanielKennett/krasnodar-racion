(function () {
  'use strict';
  const ledger = window.PantryLedger;
  const fmt = value => Number(value).toLocaleString('ru-RU',{maximumFractionDigits:2});
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(label, cls, handler) {
    const node = el('button',cls,label);
    node.type = 'button'; node.addEventListener('click',handler);
    return node;
  }
  function editor(advance,trigger,state,result = {shopping:[]},basket) {
    const opening = ledger.read();
    const projected = advance ? ledger.projection(opening,result.shopping,basket,state) : opening.items;
    const dialog = el('dialog','pantry-dialog');
    dialog.setAttribute('aria-label',advance ? 'Остатки на следующую неделю' : 'Мои запасы');
    const header = el('header','catalog-heading');
    const heading = el('h2','',advance ? 'Остатки на следующую неделю' : 'Мои запасы');
    header.append(heading,button('×','catalog-close',() => dialog.close()));
    header.lastChild.setAttribute('aria-label','Закрыть запасы');
    const form = el('form','pantry-form');
    const target = advance ? ledger.plusDays(opening.week,7) : opening.week;
    form.append(el('strong','',ledger.weekLabel(target)),el('p','note',advance ?
      'Расчёт предполагает, что ты купил продукты по списку и приготовил меню. Проверь, сколько осталось на самом деле, и исправь вес перед переносом.' :
      'Укажи вес продуктов, которые уже есть дома. Изменения сразу учтутся в покупках на эту неделю.'));
    const table = el('div','pantry-items');
    const fields = new Map(), catalog = new Map();
    for (const recipe of MenuPlanner.recipes) for (const p of recipe.ingredients) catalog.set(p.id,p.name);
    for (const [id,r] of Object.entries(opening.items)) catalog.set(id,r.name);
    for (const r of result.shopping) catalog.set(ledger.storeKey(r,state),r.name);
    function field(id,name,amount) {
      if (fields.has(id)) { fields.get(id).focus(); return; }
      const row = el('label','pantry-row');
      const input = el('input','');
      input.type = 'number'; input.min = '0'; input.max = '10000000'; input.step = '0.01'; input.required = true;
      input.value = String(amount);
      row.append(el('span','',name),input,el('span','fine','г'));
      table.append(row); fields.set(id,input);
      input.setAttribute('aria-label',name + ', граммы');
      return input;
    }
    for (const [id,r] of Object.entries(projected).sort((a,b)=>a[1].name.localeCompare(b[1].name,'ru'))) {
      field(id,r.name,r.grams);
    }
    const add = el('div','pantry-add');
    const select = el('select','delivery-select');
    select.setAttribute('aria-label','Выбрать продукт для запасов');
    select.add(new Option('Выбрать продукт',''));
    for (const [id,name] of [...catalog].sort((a,b)=>a[1].localeCompare(b[1],'ru'))) select.add(new Option(name,id));
    select.addEventListener('change',() => {
      if (select.value) field(select.value,catalog.get(select.value),0)?.focus();
      select.value = '';
    });
    add.append(select);
    const err = el('p','note'); err.setAttribute('role','status');
    const submit = el('button','primary',advance ? 'Перенести и начать неделю' : 'Сохранить запасы');
    submit.type = 'submit';
    form.append(table,add,err,submit); dialog.append(header,form);
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (!form.reportValidity() || submit.disabled) return;
      submit.disabled = true;
      const items = Object.fromEntries([...fields].map(([id,input]) => [id,{name:catalog.get(id) || projected[id].name,grams:input.valueAsNumber}]));
      try { await ledger.commit(state,opening,items,advance,result); dialog.close(); }
      catch (e) { err.textContent = e.message; submit.disabled = false; }
    });
    document.body.append(dialog);
    dialog.addEventListener('close',() => { dialog.remove(); if (trigger.isConnected) trigger.focus(); },{once:true});
    dialog.showModal();
    const scope = window.RetailShop?.current(state);
    if (scope) {
      window.RetailShop.catalog(state).then(data => {
        if (!dialog.open || data.store !== scope.store || String(data.branch) !== scope.branch) return;
        const group = el('optgroup');
        group.label = 'Готовая еда и сладости · ' + (data.address || scope.branch);
        const products = window.StoreTreats.products(data).sort((a,b) => a.name.localeCompare(b.name,'ru'));
        for (const p of products) {
          const id = ledger.storeKey({sku:p.id},state);
          if (catalog.has(id)) continue;
          catalog.set(id,p.name);
          group.append(new Option(p.name,id));
        }
        if (group.childElementCount) select.append(group);
      }).catch(() => { err.textContent = 'Не удалось загрузить готовую еду из каталога филиала.'; });
    }
  }
  function controls(state,result,basket) {
    const active = ledger.read();
    const block = el('section','pantry-controls');
    block.append(el('h3','section-title','Запасы дома'));
    const used = basket?.used || [];
    if (used.length) block.append(el('p','fine','В меню из запасов — ' + used.map(r=>r.name + ' ' + fmt(r.grams) + ' г').join(', ') + '.'));
    const count = Object.keys(active.items).length;
    if (count && !used.length) block.append(el('p','fine','В запасах позиций — ' + count + '.'));
    const actions = el('div','retail-controls');
    actions.append(button('Изменить запасы','result-edit-link',e=>editor(false,e.currentTarget,state,result,basket)),
      button('Следующая неделя','result-edit-link',e=>editor(true,e.currentTarget,state,result,basket)));
    block.append(actions);
    return block;
  }
  window.PantryView = {controls,edit:(trigger,state) => editor(false,trigger,state)};
})();
