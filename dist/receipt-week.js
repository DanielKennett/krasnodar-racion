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
      const week = raw && checked(raw.week);
      return week ? {date,week,day:dayOrFirst(raw.day),tab:tabOrMenu(raw.tab),imported:raw.imported || ''} : null;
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
  function unpack(hash) {
    if (hash.length > 20000) throw Error();
    const data = JSON.parse(decodeURIComponent(hash.slice(6)));
    if (!Array.isArray(data) || data.length !== 6 || data[0] !== 1 ||
        !['original','varied','cold'].includes(data[1]) || !Array.isArray(data[2]) || data[2].length > 28) throw Error();
    const week = model.create(data[1]);
    for (const pair of data[2]) {
      if (!Array.isArray(pair) || pair.length !== 2 || !Number.isInteger(pair[0]) ||
          pair[0] < 0 || pair[0] >= 28 || typeof pair[1] !== 'string') throw Error();
      week.slots[Math.floor(pair[0]/4)][pair[0]%4] = pair[1];
    }
    week.adjustments = data[3];
    const validated = checked(week);
    if (!validated) throw Error();
    return {week:validated,day:dayOrFirst(data[4]),tab:tabOrMenu(data[5])};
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
      date:active.date, week:active.week, day:active.day, tab:active.tab,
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
        active.week = week;
        persist();
        render();
      },
      setDay(day) { changePosition('day', dayOrFirst(day)); },
      setTab(tab) { changePosition('tab', tabOrMenu(tab)); },
      async share() {
        const url = urlFor(active.date);
        url.hash = 'plan=' + encodeURIComponent(JSON.stringify([...packed(active.week),active.day,active.tab]));
        let copied = false;
        try { await navigator.clipboard.writeText(url.href); copied = true; } catch { /* View also offers selectable URL. */ }
        return {url:url.href,copied};
      },
      cartUrl() {
        const {basket,days} = model.evaluate(active.week);
        const url = urlFor(active.date);
        const cold = active.week.base === 'cold';
        url.hash = 'basket=' + encodeURIComponent(JSON.stringify({v:1,store:cold ? 'Магнит Семейный' : 'Пятёрочка',
          priceStore:'Пятёрочка',budget:2800,kcal:1500,protein:160,estimated:basket.lines.some(line => line.estimated),cold,
          feesKop:basket.feesKop,
          portions:basket.lines.map(({id}) => {
            const [kcal,protein] = window.ReceiptWeekFood.products[id].nutrients;
            const grams = days.map(day => day.meals.reduce((sum,meal) => sum + (meal.grams[id] || 0), 0));
            return [kcal,protein,...grams.map(n => Number(n.toFixed(4)))];
          }),
          packs:basket.lines.map(line => {
            const product = window.ReceiptWeekFood.products[line.id];
            return product.weighed ? null : [line.units,product.unitGrams];
          }),
          items:basket.lines.map(line => [line.name,line.boughtGrams,line.costKop])}));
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
    const varied = url.searchParams.get('variant') === 'varied' || date !== seedDate;
    let week = local?.week;
    if (!week) {
      if (read('no-cook') === 'yes' && !url.searchParams.has('variant')) {
        week = checked(model.create('cold'));
        if (!week) message('Для этих цен неделя без готовки выходит за лимиты. Можно подобрать отдельные готовые блюда.');
      }
      week ||= model.create(varied ? 'varied' : 'original');
    }
    active = local || {date,week,day:0,tab:'menu',imported:''};
    if (url.hash.startsWith('#plan=')) {
      try {
        const snapshot = unpack(url.hash);
        const key = JSON.stringify(packed(snapshot.week));
        if (!local || JSON.stringify(packed(local.week)) === key) {
          Object.assign(active, snapshot, {imported:key});
        } else if (local.imported !== key) {
          imports = {key,snapshot};
          message('На этом устройстве уже сохранено другое меню на эти даты. Какую версию открыть?', [
            ['Открыть меню из ссылки', () => finishImport(true)],
            ['Оставить своё меню', () => finishImport(false)]
          ]);
        }
      } catch { message('Ссылка на меню повреждена. Открыта неделя, доступная на этом устройстве.'); }
      history.replaceState(null, '', urlFor(date));
    }
    persist();
    if (saveFailed && notice.hidden) message('Браузер не сохраняет данные на этом устройстве. Сохрани ссылку на меню после изменений.');
    render();
  }
  function openColdWeek() {
    if (location.hash !== '#cold-week') return;
    history.replaceState(history.state, '', location.pathname + location.search);
    window.ReceiptWeekCatalog.selectCold();
  }
  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#plan=')) route();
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
