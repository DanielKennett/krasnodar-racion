(function (root) {
  'use strict';
  const path = '/api/retail/watch';
  const label = store => store === 'magnit' ? 'Магнит' : 'Пятёрочка';
  const key = s => JSON.stringify([s.store, String(s.branch), String(s.sku)]);
  const busy = new Set();
  const errors = new Map();
  let data, endpoint, pending, checked = 0, revision = 0, offline = false;
  let actions = Promise.resolve();
  const stamp = value => value ? new Date(value * 1000).toLocaleString('ru-RU',
    {day:'numeric', month:'long', hour:'2-digit', minute:'2-digit'}) : '';

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  if (root.RetailShop?.staticCatalog) {
    root.StockWatch = {feed() {
      const section = make('section','stock-watch-feed');
      section.append(make('h3','','Уведомления о поступлениях'),
        make('p','fine','Подписка на поступления доступна в локальной версии. Актуальное наличие можно проверить в каталоге магазина.'));
      return section;
    }};
    return;
  }

  function candidates() {
    const {protocol, hostname, origin, port} = location;
    if (protocol === 'file:') return ['http://127.0.0.1:4175', 'http://127.0.0.1:4173'];
    if (!['localhost','127.0.0.1'].includes(hostname)) return [];
    return port === '4173' ? [origin, 'http://127.0.0.1:4175'] : [origin];
  }

  async function stateAt(base) {
    const response = await fetch(base + path, {cache:'no-store', signal:AbortSignal.timeout(5000)});
    if (!response.ok) throw new Error();
    const value = await response.json();
    if (!Array.isArray(value.subscriptions) || !Array.isArray(value.events)) throw new Error();
    return value;
  }

  function refresh(force = false) {
    if (pending) return pending;
    if (!force && Date.now() - checked < 30000) return Promise.resolve();
    const version = revision;
    pending = (async () => {
      const bases = [...new Set([endpoint, ...candidates()].filter(Boolean))];
      for (const base of bases) {
        try {
          const value = await stateAt(base);
          if (version === revision) { data = value; offline = false; }
          endpoint = base;
          return;
        } catch { /* A separate local API can serve the original preview. */ }
      }
      if (version === revision) { offline = true; endpoint = undefined; }
    })().finally(() => { checked = Date.now(); pending = undefined; paint(); });
    return pending;
  }

  function change(scope, action) {
    const id = key(scope);
    if (busy.has(id)) return;
    busy.add(id);
    errors.delete(id);
    paint();
    actions = actions.then(async () => {
      if (!endpoint) await refresh(true);
      if (!endpoint) throw new Error('Локальный сервер уведомлений недоступен.');
      revision++;
      const response = await fetch(endpoint + path, {
        method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store', signal:AbortSignal.timeout(15000),
        body:JSON.stringify({action, store:scope.store, branch:String(scope.branch), sku:String(scope.sku)})
      });
      const value = await response.json();
      if (!response.ok) throw new Error(value.error || 'Не удалось изменить подписку.');
      if (!Array.isArray(value.subscriptions) || !Array.isArray(value.events)) throw new Error();
      revision++;
      data = value;
      offline = false;
    }).catch(error => {
      errors.set(id, error instanceof TypeError || !error.message ? 'Локальный сервер уведомлений недоступен.' : error.message);
    }).finally(() => { busy.delete(id); paint(); });
  }

  function cardStatus(sub) {
    switch (sub.status) {
      case 'waiting': return 'Ожидаем первую проверку филиала.';
      case 'available': return 'В наличии · ' + stamp(sub.confirmed);
      case 'unavailable': return 'Нет в наличии · ' + stamp(sub.confirmed);
      default: return 'Свежих данных о наличии пока нет.';
    }
  }

  function updateControl(el) {
    const scope = el._watchScope, id = key(scope);
    const sub = data?.subscriptions.find(s => key(s) === id);
    const button = el.firstElementChild, note = el.lastElementChild;
    button.textContent = sub ? 'Отключить уведомления' : 'Сообщить о поступлении';
    button.setAttribute('aria-pressed', String(Boolean(sub)));
    button.disabled = busy.has(id);
    el.dataset.subscribed = String(Boolean(sub));
    const text = errors.get(id) || (offline ? 'Локальный сервер уведомлений недоступен.' : sub ? cardStatus(sub) : '');
    if (note.textContent !== text) note.textContent = text;
  }

  function control(product, scope) {
    const el = make('div', 'stock-watch-control');
    if (!scope || scope.store !== 'magnit') {
      el.append(make('small', 'fine', 'У Пятёрочки пока нет свежих данных для уведомлений по филиалам.'));
      return el;
    }
    const item = {store:scope.store, branch:String(scope.branch), sku:String(product.id)};
    el._watchScope = item;
    const button = make('button', 'stock-watch-button');
    button.type = 'button';
    button.addEventListener('click', () => change(item, el.dataset.subscribed === 'true' ? 'unsubscribe' : 'subscribe'));
    const note = make('small', 'fine');
    note.setAttribute('role','status');
    el.append(button, note);
    el.dataset.watchControl = '';
    updateControl(el);
    refresh();
    return el;
  }

  function updateFeed(el) {
    const {summary, subscriptions, events} = el._parts;
    const fingerprint = JSON.stringify([data, offline, [...busy], [...errors]]);
    if (el._fingerprint === fingerprint) return;
    el._fingerprint = fingerprint;
    const items = data?.subscriptions || [];
    const last = data?.events || [];
    summary.textContent = offline ? 'Локальный сервер недоступен. Проверка работает, пока запущен сервер рациона.' :
      !data ? 'Загружаем подписки…' : items.length ? 'Проверяем каждые 15 минут, даже при закрытой вкладке. Для системных уведомлений оставьте локальный сервер включённым.' :
      'Выберите «Сообщить о поступлении» у товара готовой еды.';
    const activeKey = document.activeElement?.dataset.watchCancel;
    subscriptions.replaceChildren(...items.map(item => {
      const row = make('li'), id = key(item);
      row.append(make('span', '', item.name + ' · ' + item.address), make('small', 'fine', cardStatus(item)));
      const button = make('button', 'stock-watch-button', 'Отписаться');
      button.type = 'button';
      button.disabled = busy.has(id);
      button.dataset.watchCancel = id;
      button.setAttribute('aria-label', 'Отписаться от поступлений: ' + item.name + ', ' + item.address);
      button.addEventListener('click', () => change(item,'unsubscribe'));
      row.append(button);
      if (errors.has(id)) row.append(make('small','fine',errors.get(id)));
      return row;
    }));
    if (activeKey) [...subscriptions.querySelectorAll('button')].find(b => b.dataset.watchCancel === activeKey)?.focus({preventScroll:true});
    const eventKey = JSON.stringify(last.map(e => e.id));
    if (el._eventKey !== eventKey) {
      el._eventKey = eventKey;
      events.replaceChildren(...last.map(item => {
        const row = make('li');
        row.append(make('strong', '', item.name), make('span', '', label(item.store) + ' · ' + item.address),
          make('small','fine',stamp(item.createdAt)));
        return row;
      }));
      el._parts.empty.hidden = last.length !== 0;
    }
  }

  function feed() {
    const el = make('section', 'stock-watch-feed');
    el.setAttribute('aria-label','Уведомления о поступлениях');
    el.dataset.watchFeed = '';
    const summary = make('p','fine'), subscriptions = make('ul','stock-watch-subscriptions');
    const events = make('ol','stock-watch-events'), empty = make('p','fine','Поступлений пока нет.');
    events.setAttribute('aria-live','polite');
    events.setAttribute('aria-label','История поступлений');
    subscriptions.setAttribute('aria-label','Подписки на товары');
    el._parts = {summary, subscriptions, events, empty};
    el.append(make('h3','','Уведомления о поступлениях'), summary, subscriptions, events, empty);
    updateFeed(el);
    refresh();
    return el;
  }

  function paint() {
    document.querySelectorAll('[data-watch-control]').forEach(updateControl);
    document.querySelectorAll('[data-watch-feed]').forEach(updateFeed);
  }

  function refreshVisible() {
    if (!document.hidden && document.querySelector('[data-watch-control], [data-watch-feed]')) refresh(true);
  }
  root.setInterval(refreshVisible, 60000);
  document.addEventListener('visibilitychange', refreshVisible);
  root.StockWatch = {control, feed};
})(window);
