(function (root) {
  'use strict';
  const stores = {
    'Магнит': { store: 'magnit', branch: '992369', label: 'Магнит Семейный', address: 'Краснодар, ул. Московская, 142', url: 'https://magnit.ru/catalog/?shopCode=992369&shopType=2' },
    'Пятёрочка': { store: 'five', branch: 'E427', label: 'Пятёрочка', address: 'Краснодар, ул. Московская, 122', url: 'https://5ka.ru/' }
  };
  const cache = new Map();
  const lastCatalog = new Map();
  const staticCatalog = root.document?.documentElement?.dataset.hosting === 'static';
  function current(state) {
    const pref = stores[state.stores?.[0]];
    return pref ? { store:pref.store, branch:String(state.retailBranch || pref.branch) } : null;
  }
  function branchKey(state) {
    const active = current(state);
    return active && active.store + '/' + active.branch;
  }
  function pricing(state) { return {hasCard:state.retailCards?.[current(state)?.store] === true}; }
  function sourceProduct(state,id) {
    return lastCatalog.get(branchKey(state))?.products.find(p => String(p.id) === String(id));
  }
  function extras(state) { return state.retailExtras?.[branchKey(state)] || {}; }
  function change() {
    if (typeof save === 'function') save();
    root.dispatchEvent(new Event('retail-shopping-change'));
  }
  function setExtra(state, id, quantity) {
    if (!current(state) || !Number.isSafeInteger(quantity) || quantity < 0 || quantity > 1000000) return;
    const key = branchKey(state);
    const source = sourceProduct(state,id);
    if (quantity && source && (soldOut(source) || quantity > stock(source))) return;
    state.retailExtras ??= {};
    const updated = { ...extras(state) };
    if (quantity) updated[id] = quantity;
    else delete updated[id];
    state.retailExtras[key] = updated;
    change();
  }
  async function request(route, params) {
    if (staticCatalog) {
      if (!['magnit','five'].includes(params.store) || (route === 'catalog' && !/^[a-z0-9]+$/i.test(params.branch))) {
        throw new Error('Неизвестный филиал');
      }
      const name = route === 'branches' ? 'branches-' + params.store : params.store + '-' + params.branch;
      const response = await fetch('catalogs/' + name + '.json', {cache:'no-cache'});
      if (!response.ok) throw new Error('Не удалось загрузить сохранённый каталог');
      return response.json();
    }
    const file = location.protocol === 'file:';
    const path = '/api/retail/' + route + '?' + new URLSearchParams(params);
    const base = file ? 'http://127.0.0.1:4173' : '';
    let response = await fetch(base + path, {cache:'no-store'}).catch(() => null);
    // The alternate local preview preserves questionnaire storage on the existing origin.
    const oldPreview = location.port === '4173' && ['localhost','127.0.0.1'].includes(location.hostname);
    if ((!response || response.status === 404) && (oldPreview || file)) {
      response = await fetch('http://127.0.0.1:4175' + path, {cache:'no-store'});
    }
    if (!response?.ok) throw new Error('Не удалось получить данные магазина');
    return response.json();
  }
  const branches = store => request('branches', {store});
  function manualRows(state) {
    const key = branchKey(state);
    try {
      const saved = localStorage.getItem('kuban-retail-prices-v1/' + key);
      if (saved) {
        state.retailPrices ??= {};
        state.retailPrices[key] = JSON.parse(saved);
      }
    } catch { /* Session storage remains available when local storage is disabled. */ }
    return Object.values(state.retailPrices?.[key] || {});
  }
  function savePrices(state,key) {
    try { localStorage.setItem('kuban-retail-prices-v1/' + key, JSON.stringify(state.retailPrices[key])); } catch {}
    change();
  }
  function setManual(state, ingredient, name, unit, grams, priceKop, hint, promotion, storageKey = ingredient) {
    if (!current(state) || !ingredient || !name.trim() || !['pack','kg'].includes(unit) ||
        !Number.isFinite(grams) || grams <= 0 || grams > 100000 || (unit === 'kg' && !Number.isInteger(grams)) ||
        !Number.isInteger(priceKop) || priceKop <= 0 || priceKop > 100000000) return false;
    if (promotion != null) {
      promotion = {regularPriceKop:priceKop,...promotion};
      if (!validPromotion(promotion,unit) || promotion.regularPriceKop !== priceKop) return false;
    }
    const key = branchKey(state);
    if (soldOut(hint) || soldOut(sourceProduct(state,hint?.id))) return false;
    manualRows(state);
    state.retailPrices ??= {};
    state.retailPrices[key] ??= {};
    const row = { ...hint, id:hint?.id || 'manual-' + ingredient, ingredientId:ingredient, name:name.trim(),
      unit, [unit === 'kg' ? 'stepGrams' : 'gramsPerPack']:grams, priceKop, available:null, manual:true,
      checkedAt:new Date().toISOString() };
    delete row.promotion;
    if (promotion) {
      row.promotion = promotion;
      row.priceKop = priceFor(row,1,{}).unitPriceKop;
    }
    const records = state.retailPrices[key];
    for (const [savedKey,entry] of Object.entries(records)) {
      if (savedKey !== storageKey && entry.id === row.id) delete records[savedKey];
    }
    records[storageKey] = row;
    savePrices(state,key);
    return true;
  }
  function removeManual(state, id) {
    const key = branchKey(state);
    manualRows(state);
    const records = state.retailPrices[key] || {};
    const matched = Object.keys(records).find(k => records[k].id === id) ??
      (Object.hasOwn(records,id) ? id : Object.keys(records).find(k => records[k].ingredientId === id));
    if (matched !== undefined) delete records[matched];
    savePrices(state,key);
  }
  async function catalog(state, refresh = false) {
    const active = current(state);
    if (!active) throw new Error('Выберите магазин');
    const key = branchKey(state), pref = stores[state.stores[0]];
    if (refresh || !cache.has(key) || cache.get(key).expires < Date.now()) {
      const promise = request('catalog', active).then(data => {
        if (data.store !== active.store || String(data.branch) !== active.branch || !Array.isArray(data.products)) {
          throw new Error('Не удалось подтвердить магазин');
        }
        if (cache.get(key)?.promise === promise) lastCatalog.set(key,data);
        return data;
      }).catch(() => {
        if (cache.get(key)?.promise === promise) cache.get(key).expires = 0;
        if (lastCatalog.has(key)) return {...lastCatalog.get(key),live:false,offline:true};
        return { ...active, products:[], live:false, offline:true,
          address:active.branch === pref.branch ? pref.address : active.branch,
          sourceUrl:active.branch === pref.branch ? pref.url : '' };
      });
      cache.set(key, { promise, expires:Date.now() + 5 * 60000 });
    }
    let pending, data;
    do {
      pending = cache.get(key).promise;
      data = await pending;
    } while (cache.get(key)?.promise !== pending);
    if (key !== branchKey(state)) return data;
    const source = new Map(data.products.map(p => [String(p.id),p]));
    const manual = manualRows(state).map(row => {
      const official = source.get(String(row.id));
      if (!official) return row;
      return {...official,...row,available:soldOut(official) ? false : official.available ?? null,
        stockPacks:official.stockPacks,readyConfirmed:!soldOut(official) && row.readyConfirmed === true};
    });
    const stale = Object.keys(extras(state)).filter(id => soldOut(source.get(id)));
    if (stale.length) {
      for (const id of stale) delete state.retailExtras[key][id];
      if (typeof save === 'function') save();
    }
    const replaced = new Set(manual.map(p => String(p.id)));
    const products = [...data.products.filter(p => !replaced.has(String(p.id))), ...manual]
      .map(p => p.promotion ? {...p,priceKop:priceFor(p,1,{}).unitPriceKop} : p);
    return {...data,products};
  }
  function priced(p) {
    return Number.isSafeInteger(p.priceKop) && p.priceKop > 0 &&
      ((p.unit === 'pack' && p.gramsPerPack > 0) || (p.unit === 'kg' && Number.isInteger(p.stepGrams) && p.stepGrams > 0));
  }
  function soldOut(p) {
    return !!p && (p.available === false || stock(p) === 0);
  }
  function stockIssue(p, grams, pantry = {}, existingGrams = 0) {
    if (!p || !(grams > 0)) return '';
    const home = Math.max(0,Number(pantry?.['ready:' + p.id]) || 0);
    const demand = Math.round((grams + existingGrams) * 100) / 100;
    if (demand <= home) return '';
    if (soldOut(p)) return home ? 'Нет в наличии. Дома ' + home.toLocaleString('ru-RU') + ' г, для меню нужно ' +
      demand.toLocaleString('ru-RU') + ' г.' : 'Нет в наличии в выбранном магазине.';
    if (Number.isFinite(stock(p)) && p.gramsPerPack > 0 && demand > home + stock(p) * p.gramsPerPack)
      return 'В магазине и дома недостаточно продукта для выбранных порций.';
    return '';
  }
  function usable(p) { return !soldOut(p) && priced(p); }
  const offerKinds = new Set(['public','card','quantity','card-quantity']);
  function expiry(value) {
    if (typeof value !== 'string') return NaN;
    // The manual form uses a local Krasnodar calendar date, inclusive.
    const day = /^(\d{4}-\d{2}-\d{2})$/.exec(value);
    if (day) {
      const utc = Date.parse(value + 'T00:00:00Z');
      return Number.isFinite(utc) && new Date(utc).toISOString().slice(0,10) === value ?
        Date.parse(value + 'T23:59:59.999+03:00') : NaN;
    }
    return /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? Date.parse(value) : NaN;
  }
  function validPromotion(p,unit) {
    if (!p || !offerKinds.has(p.kind) || !Number.isSafeInteger(p.salePriceKop) || p.salePriceKop <= 0 ||
        !Number.isSafeInteger(p.regularPriceKop) || p.regularPriceKop <= p.salePriceKop ||
        (p.validUntil != null && !Number.isFinite(expiry(p.validUntil)))) return false;
    return p.kind.includes('quantity') ? unit === 'pack' && Number.isSafeInteger(p.minPacks) && p.minPacks >= 2 :
      p.minPacks == null;
  }
  function priceFor(p,quantity,terms) {
    const offer = p.promotion;
    if (!validPromotion(offer,p.unit)) return {unitPriceKop:p.priceKop,regularPriceKop:p.priceKop,appliedPromotion:null};
    const regularPriceKop = offer.regularPriceKop;
    const active = (!offer.validUntil || (terms.at == null ? Date.now() : new Date(terms.at).getTime()) <= expiry(offer.validUntil)) &&
      (!offer.kind.includes('card') || terms.hasCard === true) && (!offer.minPacks || quantity >= offer.minPacks);
    return {unitPriceKop:active ? offer.salePriceKop : regularPriceKop, regularPriceKop,appliedPromotion:active ? offer : null};
  }
  function purchase(p, grams, extra = 0, terms = {}) {
    const quantity = p.unit === 'kg' ? Math.ceil((grams + extra) / p.stepGrams) * p.stepGrams :
      Math.ceil(grams / p.gramsPerPack) + extra;
    const {unitPriceKop,regularPriceKop,appliedPromotion} = priceFor(p,quantity,terms);
    const divisor = p.unit === 'kg' ? 1000 : 1;
    const sumKop = Math.round(unitPriceKop*quantity/divisor), regularSumKop = Math.round(regularPriceKop*quantity/divisor);
    return {quantity,sumKop,unitPriceKop,regularSumKop,savingsKop:regularSumKop-sumKop,appliedPromotion};
  }
  function stock(p) {
    return p.unit === 'pack' && Number.isInteger(p.stockPacks) ? p.stockPacks : Infinity;
  }
  function choosePacks(options, grams, extras, terms) {
    const capacity = options.map(p => Math.max(0,stock(p) - (extras[p.id] || 0)));
    const incremental = p => purchase(p,grams,extras[p.id] || 0,terms).sumKop - purchase(p,0,extras[p.id] || 0,terms).sumKop;
    const singles = options.filter((p,i) => purchase(p,grams).quantity <= capacity[i]);
    const single = singles.sort((a,b) => incremental(a) - incremental(b))[0];
    if (options.length === 1) return single ? [{product:single, grams}] : [];
    // Compare combinations of sale increments against the total needed for the week.
    const weights = options.map(p => p.unit === 'kg' ? p.stepGrams : p.gramsPerPack);
    const milligrams = weights.map(w => Math.round(w*1000));
    const gcd = (a,b) => b ? gcd(b,a % b) : a;
    const divisor = milligrams.reduce(gcd);
    const increments = milligrams.map(w => w / divisor);
    const target = Math.ceil(grams*1000 / divisor);
    const limits = increments.map((w,i) => Math.min(capacity[i],Math.ceil(target/w)));
    const hasTiers = options.some(p => p.promotion?.minPacks && validPromotion(p.promotion,p.unit));
    const stop = hasTiers ? 1 + limits.reduce((total,n,i) => total+n*increments[i],0) :
      target + Math.max(...increments);
    if (!Number.isSafeInteger(stop) || stop > 100000) return single ? [{product:single, grams}] : [];
    const costs = new Float64Array(stop).fill(Infinity);
    const paths = new Array(stop);
    const prices = options.map((p,i) => priceFor(p,1,terms).unitPriceKop * (p.unit === 'kg' ? weights[i] : 1000));
    costs[0] = 0;
    for (let i = 0; i < options.length; i++) {
      let left = limits[i];
      const p = options[i], offer = p.promotion, reserved = extras[p.id] || 0;
      // Crossing the threshold also reprices reserved packs. Within each price
      // tier the cost is linear, so bounded counts can use the binary pack DP.
      if (offer?.minPacks && priceFor(p,Math.max(offer.minPacks,reserved+left),terms).appliedPromotion) {
        const before = costs.slice(), previous = paths.slice();
        const threshold = Math.max(0,offer.minPacks-reserved);
        const tiers = [[1, Math.min(left,threshold-1),offer.regularPriceKop],
          [Math.max(1,threshold),left,offer.salePriceKop]];
        for (const [low,high,price] of tiers) {
          if (low > high) continue;
          const tier = new Float64Array(stop).fill(Infinity), routes = new Array(stop);
          const fixed = low * increments[i];
          const firstCost = 1000 * (purchase(p,0,reserved+low,terms).sumKop - purchase(p,0,reserved,terms).sumKop);
          for (let next=fixed; next<stop; next++) {
            tier[next] = before[next-fixed] + firstCost;
            if (Number.isFinite(tier[next])) routes[next] = {i,n:low,previous:previous[next-fixed]};
          }
          let remaining = high-low;
          for (let block=1; remaining>0; block*=2) {
            const n = Math.min(remaining,block), size = n*increments[i];
            remaining -= n;
            for (let next=stop-1; next>=size; next--) {
              const value = tier[next-size] + 1000*price*n;
              if (value < tier[next]) {
                tier[next] = value;
                routes[next] = {i,n,previous:routes[next-size]};
              }
            }
          }
          for (let next=fixed; next<stop; next++) {
            if (tier[next] < costs[next]) { costs[next] = tier[next]; paths[next] = routes[next]; }
          }
        }
        continue;
      }
      for (let block = 1; left > 0; block *= 2) {
        const n = Math.min(block,left), size = increments[i] * n;
        left -= n;
        for (let next = stop - 1; next >= size; next--) {
          const cost = costs[next-size] + prices[i] * n;
          if (cost < costs[next]) {
            costs[next] = cost;
            paths[next] = {i,n,previous:paths[next-size]};
          }
        }
      }
    }
    let best = target;
    for (let i = target + 1; i < stop; i++) if (costs[i] < costs[best]) best = i;
    const counts = new Map();
    for (let block = paths[best]; block; block = block.previous) {
      counts.set(block.i,(counts.get(block.i) || 0) + block.n);
    }
    let left = grams;
    return [...counts].map(([i, count]) => {
      const used = Math.min(left, count * weights[i]);
      left -= used;
      return {product:options[i],grams:used,quantity:options[i].unit === 'kg' ? count*weights[i] : count};
    });
  }
  function quote(shopping, products, extras = {}, bought = [], pantry = {}, terms = {}) {
    const byId = new Map(products.map(p => [String(p.id), p]));
    const byFood = new Map(), knownOut = new Set(), possible = new Set(), needed = new Map(), picked = new Map(), missing = [];
    const excluded = new Set(bought);
    for (const row of shopping) {
      if (!excluded.has(row.id)) needed.set(row.id, { ...row, grams: (needed.get(row.id)?.grams || 0) + row.grams });
    }
    for (const p of products) {
      if (!p.ingredientId) continue;
      (soldOut(p) ? knownOut : possible).add(p.ingredientId);
      if (!usable(p)) continue;
      if (!byFood.has(p.ingredientId)) byFood.set(p.ingredientId, []);
      byFood.get(p.ingredientId).push(p);
    }
    const used = [];
    function allocate(product,row,grams,quantity = 0) {
      const id = String(product.id);
      const item = picked.get(id) || {product,grams:0,extra:0,allocations:[]};
      item.grams += grams;
      item.plannedQuantity = (item.plannedQuantity || 0) + quantity;
      if (grams > 0) item.allocations.push({id:row.id,grams,name:row.name,sku:row.sku});
      picked.set(id,item);
    }
    // A named ready meal and a recipe ingredient can draw from the same package.
    const demands = [...needed.values()];
    if (demands.some(row => row.sku)) demands.sort((a,b) => Number(!!b.sku) - Number(!!a.sku));
    for (const row of demands) {
      const covered = Math.min(row.grams,Math.max(0,Number(pantry[row.id]) || 0));
      if (covered) used.push({...row,grams:covered});
      let grams = row.grams - covered;
      if (grams <= 0) continue;
      const product = row.sku && byId.get(String(row.sku));
      const options = row.sku ? (product && usable(product) ? [product] : []) : byFood.get(row.id);
      if (!options?.length) {
        const last = product || row.readyProduct;
        const unavailable = soldOut(last) || (!row.sku && knownOut.has(row.id) && !possible.has(row.id));
        const estimate = !unavailable && last && priced(last) ? {product:last,...purchase(last,grams,0,terms)} : null;
        missing.push({...row,grams,estimate,unavailable,reason:unavailable ? 'Нет в наличии' : row.reason});
        continue;
      }
      let reserved = extras;
      for (const p of options) {
        const item = picked.get(String(p.id));
        if (!item) continue;
        const paid = Math.max(item.plannedQuantity || 0,purchase(p,item.grams).quantity);
        const capacity = p.unit === 'kg' ? paid : paid * p.gramsPerPack;
        const free = Math.min(grams,Math.max(0,capacity-item.grams));
        if (free) { allocate(p,row,free); grams -= free; }
        if (reserved === extras) reserved = {...extras};
        reserved[p.id] = (extras[p.id] || 0) + paid;
      }
      if (grams <= 0) continue;
      const parts = choosePacks(options,grams,reserved,terms);
      if (!parts.length) { missing.push({...row,grams,unavailable:true,reason:'Недостаточно в наличии'}); continue; }
      for (const part of parts) allocate(part.product,row,part.grams,part.quantity ?? purchase(part.product,part.grams).quantity);
    }
    for (const [id, count] of Object.entries(extras)) {
      if (!Number.isSafeInteger(count) || count < 1) continue;
      const p = byId.get(id);
      if (!p || !usable(p) || count > stock(p)) {
        const unavailable = soldOut(p) || (!!p && count > stock(p));
        missing.push({id,name:p?.name || 'Товар ' + id,extra:count,unavailable,reason:unavailable ? 'Недостаточно в наличии' : undefined}); continue;
      }
      const item = picked.get(id) || { product:p, grams:0, extra:0,allocations:[] };
      item.extra += count; picked.set(id, item);
    }
    const lines = [...picked.values()].map(item => {
      const count = Math.max(item.plannedQuantity || 0,purchase(item.product,item.grams).quantity);
      return {...item,...purchase(item.product,0,count+item.extra,terms)};
    });
    const subtotalKop = lines.reduce((sum,item) => sum + item.sumKop, 0);
    const regularSubtotalKop = lines.reduce((sum,item) => sum + item.regularSumKop,0);
    return {lines,missing,used,subtotalKop,regularSubtotalKop,savingsKop:regularSubtotalKop-subtotalKop,
      totalKop:missing.length ? null : subtotalKop};
  }
  const rank = q => q.missing.length * 1e12 + q.subtotalKop;
  function withPantry(pantry,terms = {}) {
    return Object.keys(pantry || {}).length || terms.hasCard || terms.at != null ?
      {...api,quote:(rows,products,extras,bought) => quote(rows,products,extras,bought,pantry || {},terms)} : api;
  }
  const api = {stores,staticCatalog,current,branches,catalog,sourceProduct,extras,setExtra,manualRows,setManual,removeManual,soldOut,stockIssue,usable,purchase,pricing,quote,rank,withPantry};
  root.RetailShop = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
