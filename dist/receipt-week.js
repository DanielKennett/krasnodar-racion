(() => {
  'use strict';
  const model = window.ReceiptWeekModel;
  const view = window.ReceiptWeekView;
  const seedDate = '2026-11-28';
  const prefix = 'kuban-receipt-week-v1:';
  const shell = document.querySelector('#app');
  const host = document.querySelector('#receipt-week');
  const notice = document.querySelector('#week-notice');
  const entry = document.querySelector('#open-receipt-week');
  const memory = new Map();
  let active = null;
  let imports = null;
  let saveFailed = false;

  function read(key) {
    if (saveFailed && memory.has(key)) return memory.get(key);
    try {
      const value = localStorage.getItem(prefix + key);
      if (value !== null) return value;
    } catch { /* A tab with blocked storage still supports share links. */ }
    return memory.get(key) || null;
  }
  function write(key, value) {
    memory.set(key, value);
    try { localStorage.setItem(prefix + key, value); }
    catch { saveFailed = true; }
  }
  function validDate(s) {
    return typeof s === 'string' && /^(20\d{2})-\d{2}-\d{2}$/.test(s) &&
      !Number.isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0,10) === s;
  }
  function shiftDate(date, days) {
    const value = new Date(date + 'T12:00:00Z');
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0,10);
  }
  function checkedHistory(raw, date) {
    if (!raw || !validDate(raw.date) || raw.date !== shiftDate(date,-7) ||
        !['menu','basket'].includes(raw.source) || typeof raw.cold !== 'boolean' ||
        !Array.isArray(raw.ids) || raw.ids.length > 28 ||
        raw.ids.some(id => typeof id !== 'string' || !Object.hasOwn(window.ReceiptWeekFood.recipes,id)) ||
        !Array.isArray(raw.products) || raw.products.length > 100 ||
        raw.products.some(name => typeof name !== 'string' || !name.trim() || name.length > 110) ||
        !(raw.ids.length || raw.products.length)) return null;
    if (new Set(raw.products).size !== raw.products.length || (raw.grams !== undefined && (!Array.isArray(raw.grams) ||
        raw.grams.length !== raw.products.length || raw.grams.some(n => !Number.isFinite(n) || n < 0 || n > 1000000)))) return null;
    const positions = raw.products.map((_,i) => i);
    if (raw.grams) positions.sort((a,b) => raw.grams[b] - raw.grams[a]);
    return {date:raw.date,source:raw.source,cold:raw.cold,ids:[...new Set(raw.ids)],products:positions.map(i => raw.products[i]),
      ...(raw.grams && {grams:positions.map(i => raw.grams[i])})};
  }
  function previousMenu(date) {
    const start = shiftDate(date,-7);
    try {
      // A change in package prices does not change which dishes were planned last week.
      const week = JSON.parse(read(start))?.week;
      if (week?.v !== 1 || !['original','varied','cold'].includes(week.base) || !Array.isArray(week.slots) ||
          week.slots.length !== 7 || week.slots.some(row => !Array.isArray(row) || row.length !== 4)) return null;
      const products = new Map();
      for (const item of model.evaluate(week).basket?.lines || []) {
        products.set(item.name,(products.get(item.name) || 0) + item.grams);
      }
      return checkedHistory({date:start,source:'menu',cold:week.base === 'cold',ids:week.slots.flat(),
        products:[...products.keys()],grams:[...products.values()]},date);
    } catch { return null; }
  }
  function dayOrFirst(n) { return Number.isInteger(n) && n >= 0 && n < 7 ? n : 0; }
  function tabOrMenu(t) { return ['menu','prep','cart'].includes(t) ? t : 'menu'; }
  function urlFor(date) {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('week', date);
    return url;
  }
  function checked(raw) {
    return model.restore(raw);
  }
  function saved(date) {
    try {
      const raw = JSON.parse(read(date));
      let week = raw && checked(raw.week);
      if (week && !week.checkoutPacks && date===window.DeliveryHandoff.verifiedWeek && week.feesKop!==undefined) {
        const migrated={...week,checkoutPacks:true};
        const result=model.evaluate(migrated);
        if(result.ok && result.basket.lines.every(l=>window.FiveCheckoutProducts.skus[l.id])) week=migrated;
      }
      return week ? {date,week,day:dayOrFirst(raw.day),tab:tabOrMenu(raw.tab),imported:raw.imported || '',
        previous:checkedHistory(raw.previous,date)} : null;
    } catch { return null; }
  }
  function persist() {
    write(active.date, JSON.stringify(active));
    write('date', active.date);
    write('mode', 'week');
    entry.href = urlFor(active.date);
  }
  function packed(week) {
    const base = model.create(week.base);
    const swaps = [];
    week.slots.forEach((day, d) => day.forEach((id, s) => {
      if (id !== base.slots[d][s]) swaps.push([d * 4 + s,id]);
    }));
    return [1, week.base, swaps, week.adjustments];
  }
  function unpack(hash,date) {
    if (hash.length > 100000) throw Error();
    const data = JSON.parse(decodeURIComponent(hash.slice(6)));
    if (!Array.isArray(data) || !(data.length === 6 && data[0] === 1 || data.length === 7 && data[0] === 2 || data.length === 8 && [3,4].includes(data[0])) ||
        !['original','varied','cold'].includes(data[1]) || !Array.isArray(data[2]) || data[2].length > 28) throw Error();
    const week = model.create(data[1]);
    for (const pair of data[2]) {
      if (!Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) ||
          pair[0] < 0 || pair[0] >= 28 || typeof pair[1] !== 'string') throw Error();
      week.slots[Math.floor(pair[0]/4)][pair[0]%4] = pair[1];
    }
    week.adjustments = data[3];
    if (data[0] >= 3) week.feesKop = data[7];
    if (data[0] === 4) week.checkoutPacks = true;
    const validated = checked(week);
    if (!validated) throw Error();
    const previous = data[0] >= 2 ? checkedHistory(data[6],date) : null;
    if ((data[0] === 2 || data[0] >= 3 && data[6] !== null) && !previous) throw Error();
    return {week:validated,day:dayOrFirst(data[4]),tab:tabOrMenu(data[5]),...(previous && {previous})};
  }
  function render(requestedId) {
    if (!active) return;
    function changePosition(field, value) {
      const latest = saved(active.date);
      if (latest) active = latest;
      active[field] = value;
      persist();
      render();
    }
    view.mount(host, {
      date:active.date, week:active.week, day:active.day, tab:active.tab, previous:active.previous,
      setDate(date) {
        if (!validDate(date) || date === active.date) return;
        history.pushState(null, '', urlFor(date));
        route();
      },
      setWeek(newWeek) {
        const week = checked(newWeek);
        if (!week) return;
        const latest = saved(active.date);
        if (latest && JSON.stringify(latest.week) !== JSON.stringify(active.week)) {
          active = latest;
          message('В другой вкладке меню изменилось. Открыта свежая версия — выбери замену ещё раз.');
          render();
          return;
        }
        if (active.week.base !== week.base) write('no-cook', week.base === 'cold' ? 'yes' : 'no');
        if (latest) active.previous = latest.previous;
        active.week = week;
        persist();
        render();
      },
      setDay(day) { changePosition('day', dayOrFirst(day)); },
      setTab(tab) { changePosition('tab', tabOrMenu(tab)); },
      setPreviousDishes(ids) {
        const latest = saved(active.date) || active;
        if (latest.previous?.source !== 'basket') return;
        const previous = checkedHistory({...latest.previous,ids},latest.date);
        if (!previous) return;
        active = {...latest,previous};
        persist();
        render();
      },
      homeUrl(origin) {
        const url = new URL('/', origin);
        url.searchParams.set('week',active.date);
        url.hash = 'plan=' + encodeURIComponent(JSON.stringify([4,active.week.base,packed(active.week)[2],active.week.adjustments,
          active.day,active.tab,active.previous || null,active.week.feesKop ?? 12800]));
        return url.href;
      },
      async share() {
        const url = urlFor(active.date);
        const parts = [...packed(active.week),active.day,active.tab];
        if (active.week.feesKop !== undefined) { parts[0] = active.week.checkoutPacks ? 4 : 3; parts.push(active.previous || null,active.week.feesKop); }
        else if (active.previous) { parts[0] = 2; parts.push(active.previous); }
        url.hash = 'plan=' + encodeURIComponent(JSON.stringify(parts));
        let copied = false;
        try { await navigator.clipboard.writeText(url.href); copied = true; } catch { /* View also offers selectable URL. */ }
        return {url:url.href,copied};
      },
      cartUrl() {
        const plan = model.evaluate(active.week), basket = plan.basket;
        const url = urlFor(active.date);
        const cold = active.week.base === 'cold';
        const draft = cold ? window.ReceiptStoreView.activeDraft(active.date) : null;
        const checked = draft && window.ReceiptStoreModel.evaluate(active.week,draft);
        const lines = window.ReceiptStoreModel.shoppingRows(plan,checked,draft?.offers);
        const branchLabel = draft?.store?.trim() || '';
        const store = /пят[её]рочк/i.test(branchLabel) ? 'Пятёрочка' :
          /магнит/i.test(branchLabel) && !/семейн/i.test(branchLabel) ? 'Магнит' : cold ? 'Магнит Семейный' : 'Пятёрочка';
        url.hash = 'basket=' + encodeURIComponent(JSON.stringify({v:1,store,
          priceStore:'Пятёрочка',budget:2800,kcal:1500,protein:160,estimated:basket.lines.some(line => line.estimated),cold,
          feesKop:checked?.feesKop ?? basket.feesKop, weekStart:active.date, dishIds:[...new Set(active.week.slots.flat())],
          ...(checked?.discountKop > 0 ? {discountKop:checked.discountKop} : {}),
          ...(active.previous?.products.length && {recentFoods:active.previous.products.slice(0,3)}),
          ...(checked?.lines?.length ? {mixedPrices:true} : {}),
          ...(branchLabel ? {branchLabel} : {}),
          replace:lines.flatMap((line,i) => line.missing ? [i] : []),
          portions:lines.map(line => line.portions), packs:lines.map(line => line.pack),
          items:lines.map(line => [line.name,line.weight,line.cost])}));
        return url.href;
      },
      quizUrl:location.pathname + '?quiz=1'
    }, requestedId);
    window.dispatchEvent(new CustomEvent('receipt-week-rendered',{detail:{tab:active.tab}}));
  }
  function weekForCatalog() {
    if (active) return active;
    const last = read('date');
    const date = validDate(last) ? last : seedDate;
    return saved(date) || {date,day:0,week:model.create(date === seedDate ? 'original' : 'varied')};
  }
  function ensureWeek() {
    if (active) return;
    history.pushState(null,'',urlFor(weekForCatalog().date));
    route();
  }
  window.ReceiptWeekCatalog = {
    current:weekForCatalog,
    afterBasket(previous) {
      if (!validDate(previous.date)) return false;
      const date = shiftDate(previous.date,7);
      const checked = validDate(date) && checkedHistory(previous,date);
      if (!checked) return false;
      const url = urlFor(date);
      url.hash = 'previous=' + encodeURIComponent(JSON.stringify(checked));
      history.pushState(null,'',url);
      route();
      return true;
    },
    open(tab = 'menu') {
      ensureWeek();
      active.tab = tabOrMenu(tab);
      persist();
      render();
    },
    selectCold() {
      ensureWeek();
      if (active.week.base !== 'cold') host.querySelector('[data-focus="cold-mode"]').click();
      else { active.tab='menu'; persist(); render(); }
    },
    preview(id, day) {
      const recipe = window.ReceiptWeekFood.recipes[id];
      if (!recipe || !(recipe.published || recipe.coldReady) || (weekForCatalog().week.base==='cold' && !recipe.coldReady)) return;
      ensureWeek();
      active.day = dayOrFirst(day);
      active.tab = 'menu';
      persist();
      render(id);
    }
  };
  function message(text, choices = []) {
    notice.replaceChildren();
    const p = document.createElement('p');
    p.textContent = text;
    notice.append(p);
    for (const [label, fn] of choices) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label;
      button.addEventListener('click', fn, {once:true});
      notice.append(button);
    }
    notice.hidden = false;
  }
  function finishImport(useLink) {
    if (!imports) return;
    if (useLink) Object.assign(active, imports.snapshot);
    active.imported = imports.key;
    imports = null;
    notice.hidden = true;
    persist();
    render();
  }
  function route() {
    const url = new URL(location.href);
    const requested = url.searchParams.get('week');
    const last = read('date');
    const lastDate = validDate(last) ? last : seedDate;
    entry.href = urlFor(lastDate);
    const open = validDate(requested) || (!requested && !url.search && !url.hash && read('mode') === 'week');
    shell.classList.toggle('receipt-week-open', open);
    host.hidden = !open;
    notice.hidden = true;
    imports = null;
    if (!open) {
      if (url.searchParams.get('quiz') === '1') write('mode','quiz');
      if (active) window.dispatchEvent(new Event('receipt-week-closed'));
      active = null;
      return;
    }
    const date = requested || lastDate;
    if (!requested) history.replaceState(null, '', urlFor(date));
    const local = saved(date);
    let previous = local?.previous?.source === 'basket' ? local.previous : previousMenu(date) || local?.previous || null;
    if (url.hash.startsWith('#previous=')) {
      try {
        if (url.hash.length > 100000) throw Error();
        const incoming = checkedHistory(JSON.parse(decodeURIComponent(url.hash.slice(10))),date);
        if (!incoming) throw Error();
        if (!incoming.ids.length && incoming.source === 'basket' && local?.previous?.source === 'basket' &&
            JSON.stringify([incoming.products,incoming.grams]) === JSON.stringify([local.previous.products,local.previous.grams])) {
          incoming.ids = local.previous.ids;
        }
        previous = incoming;
        if (local && JSON.stringify(previous) !== JSON.stringify(local.previous)) {
          message('История добавлена к сохранённому меню. Новый подбор доступен в разделе «Прошлая неделя».');
        }
      } catch { message('Не удалось прочитать историю на эти даты.'); }
      history.replaceState(null,'',urlFor(date));
    }
    const varied = url.searchParams.get('variant') === 'varied' || date !== seedDate;
    let week = local?.week;
    if (!week) {
      const cold = (previous ? previous.cold : read('no-cook') === 'yes') && !url.searchParams.has('variant');
      const base = cold ? 'cold' : varied ? 'varied' : 'original';
      week = previous ? model.nextWeek(base,previous.ids,previous.products) : model.create(base);
    }
    active = {...(local || {date,week,day:0,tab:'menu',imported:''}),previous};
    let homeTransfer=false;
    if(window.HomeBasket?.local && url.hash.startsWith('#plan=')) {
      try {homeTransfer=sessionStorage.getItem('racion-home-incoming')===url.href;sessionStorage.removeItem('racion-home-incoming');} catch {}
    }
    let importedTransfer=false;
    const fromCheckout = date === window.DeliveryHandoff.verifiedWeek && !url.hash &&
      (url.searchParams.get('basket') === '5ka' || window.HomeBasket?.local && !local);
    if (fromCheckout || url.hash.startsWith('#plan=')) {
      try {
        const snapshot = fromCheckout ? {week:{...model.create('original'),feesKop:12800,checkoutPacks:true},day:0,tab:'menu'} : unpack(url.hash,date);
        const sharedWeek = packed(snapshot.week);
        const key = JSON.stringify(snapshot.week.feesKop !== undefined ? [sharedWeek,snapshot.previous || null,snapshot.week.feesKop,!!snapshot.week.checkoutPacks] :
          snapshot.previous ? [sharedWeek,snapshot.previous] : sharedWeek);
        const sameHistory = !local?.previous || !snapshot.previous || JSON.stringify(local.previous) === JSON.stringify(snapshot.previous);
        if (homeTransfer || !local || sameHistory && local.week.feesKop === snapshot.week.feesKop && JSON.stringify(packed(local.week)) === JSON.stringify(sharedWeek)) {
          Object.assign(active, snapshot, {imported:key});
          importedTransfer=homeTransfer;
        } else if (fromCheckout || local.imported !== key) {
          imports = {key,snapshot};
          message('На этом устройстве уже сохранена другая версия недели. Какую открыть?', [
            ['Открыть меню из ссылки', () => finishImport(true)],
            ['Оставить своё меню', () => finishImport(false)]
          ]);
        }
      } catch { message('Ссылка на меню повреждена. Открыта неделя, доступная на этом устройстве.'); }
      history.replaceState(null, '', urlFor(date));
    }
    if (!active.week) {
      active = null;
      host.replaceChildren();
      message('При текущих ценах подобрать неделю в заданных пределах не удалось.', [
        ['Открыть анкету', () => location.assign(location.pathname + '?quiz=1')]
      ]);
      return;
    }
    persist();
    if (saveFailed && notice.hidden) message('Браузер не сохраняет данные на этом устройстве. Сохрани ссылку на меню после изменений.');
    render();
    if(window.HomeBasket?.local && !imports) {
      try {
        const changed=JSON.parse(sessionStorage.getItem('home-cart-changes'));
        if(changed?.date===date) {
          message('В кассе пришлось подобрать замену: '+changed.changes.join(' · '));
          sessionStorage.removeItem('home-cart-changes');
        }
      } catch {}
    }
    if(importedTransfer) host.querySelector('.rw-home-basket > button')?.click();
  }
  function openColdWeek() {
    if (location.hash !== '#cold-week') return;
    history.replaceState(history.state, '', location.pathname + location.search);
    window.ReceiptWeekCatalog.selectCold();
  }
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#plan=') || location.hash.startsWith('#previous=')) route();
    else openColdWeek();
  });
  window.addEventListener('storage', event => {
    if (active && event.key === prefix + active.date && !imports) {
      const updated = saved(active.date);
      if (updated) { active = updated; render(); }
    }
  });
  route();
  openColdWeek();
})();
