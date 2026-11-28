(function (root) {
  'use strict';
  const storageKey = 'kuban-household-pantry-v1';
  const dayMs = 86400000;
  const grams = n => Math.round(n * 100) / 100;
  let memory;
  function monday(today = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(today);
    const value = type => Number(parts.find(p => p.type === type).value);
    const midnight = Date.UTC(value('year'),value('month')-1,value('day'));
    return new Date(midnight - ((new Date(midnight).getUTCDay()+6)%7)*dayMs).toISOString().slice(0,10);
  }
  function plusDays(iso,n) { return new Date(Date.parse(iso + 'T00:00:00Z') + n*dayMs).toISOString().slice(0,10); }
  const weekLabel = iso => {
    const format = (day,opts) => new Date(day + 'T12:00:00Z').toLocaleDateString('ru-RU',{...opts,timeZone:'UTC'});
    return format(iso,{day:'numeric',month:'short'}) + ' – ' + format(plusDays(iso,6),{day:'numeric',month:'short',year:'numeric'});
  };
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.version === 1 && /^\d{4}-\d{2}-\d{2}$/.test(saved.week) && saved.items && typeof saved.items === 'object') memory = saved;
    } catch {}
    if (!memory) {
      memory = {version:1,week:monday(),items:{},revision:0};
      try { localStorage.setItem(storageKey,JSON.stringify(memory)); } catch {}
    }
    return memory;
  }
  function sync(state) {
    const ledger = read();
    if (state.weekStart && state.weekStart !== ledger.week) {
      state.resultBought = [];
      state.resultShoppingKey = '';
      state.resultDay = 0;
      state.retailExtras = {};
      delete state.savedWeekMenu;
    }
    state.weekStart = ledger.week;
    return ledger;
  }
  function storeKey(row,state) {
    return row.sku ? 'sku/' + root.RetailShop.current(state)?.store + '/' + row.sku : row.id;
  }
  function amounts(ledger,state) {
    const prefix = 'sku/' + root.RetailShop?.current(state)?.store + '/';
    const out = {};
    for (const [key,row] of Object.entries(ledger.items)) {
      if (key.startsWith(prefix)) out['ready:' + key.slice(prefix.length)] = row.grams;
      else if (!key.startsWith('sku/')) out[key] = row.grams;
    }
    return out;
  }
  function net(shopping,inventory) {
    return shopping.map(row => ({...row,grams:grams(Math.max(0,row.grams - (inventory[row.id] || 0)))})).filter(row => row.grams > 0);
  }
  function projection(ledger,shopping,basket,state) {
    const next = Object.fromEntries(Object.entries(ledger.items).map(([k,r])=>[k,{...r}]));
    for (const row of shopping) {
      const key = storeKey(row,state);
      if (next[key]) next[key].grams = grams(Math.max(0,next[key].grams-row.grams));
    }
    for (const line of basket?.lines || []) {
      if (!line.allocations?.length) continue;
      const p = line.product;
      const purchased = p.unit === 'kg' ? line.quantity - line.extra : (line.quantity - line.extra)*p.gramsPerPack;
      const surplus = grams(Math.max(0,purchased-line.grams));
      if (!surplus) continue;
      const row = line.allocations.find(r => r.sku) || line.allocations[0];
      const key = storeKey(row,state);
      next[key] = {name:row.name,grams:grams((next[key]?.grams || 0) + surplus)};
    }
    return Object.fromEntries(Object.entries(next).filter(([,r]) => r.grams > 0));
  }
  function checkedItems(items) {
    const next = {};
    for (const [id,r] of Object.entries(items)) {
      if (!r?.name || !Number.isFinite(r.grams) || r.grams < 0 || r.grams > 10000000) throw new Error('Проверь вес продуктов.');
      if (r.grams > 0) next[id] = {name:String(r.name), grams:grams(r.grams)};
    }
    return next;
  }
  function transition(current,expected,items,advance) {
    if (current.week !== expected.week || current.revision !== expected.revision) throw new Error('Запасы изменились. Открой список ещё раз.');
    return {version:1,week:advance ? plusDays(current.week,7) : current.week,items:checkedItems(items),revision:current.revision+1};
  }
  async function commit(state,expected,items,advance = false) {
    function write() {
      const next = transition(read(),expected,items,advance);
      try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch {}
      memory = next; sync(state);
      if (typeof save === 'function') save();
      root.dispatchEvent(new CustomEvent('pantry-change',{detail:{advance}}));
    }
    if (root.navigator?.locks) await root.navigator.locks.request(storageKey,write);
    else write();
  }
  const api = {storageKey,monday,weekLabel,plusDays,read,sync,storeKey,amounts,net,projection,transition,commit};
  root.PantryLedger = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
