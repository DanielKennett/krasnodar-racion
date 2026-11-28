'use strict';

const taskUrl = 'https://alice.yandex.ru/?space=agentic&suggest_set=delegate';
const lifetime = 120000;
const session = chrome.storage.session;

async function transfer(message, sender) {
  const tabId = sender.tab?.id;
  if (!Number.isInteger(tabId) || sender.frameId !== 0 || !sender.url) return;
  const source = new URL(sender.url);
  if (message.action?.startsWith('home:')) return homeTransfer(message,source,tabId);
  const key = 'order-' + tabId;
  if (message.action === 'start' && source.origin === 'https://danielkennett.github.io' &&
      /^\/krasnodar-racion\/(?:racion\/?)?$/.test(source.pathname)) {
    if (typeof message.order !== 'string' || !message.order.startsWith('Собери предварительную корзину') ||
        message.order.length > 100000) return {ok:false};
    await session.set({[key]:{text:message.order, expires:Date.now() + lifetime}});
    try {
      await chrome.tabs.update(tabId,{url:taskUrl});
      return {ok:true};
    } catch {
      await session.remove(key);
      return {ok:false};
    }
  }
  if (message.action === 'claim' && source.origin === 'https://alice.yandex.ru' && source.pathname === '/') {
    const order = (await session.get(key))[key];
    if (!order) return;
    await session.remove(key);
    if (order.expires > Date.now()) return order;
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  transfer(message, sender).then(value => respond(value ?? null), () => respond(null));
  return true;
});
chrome.tabs.onRemoved.addListener(tabId => { session.remove(['order-' + tabId,'home-' + tabId]); });
async function homeTransfer(message,source,tabId) {
  const key = 'home-' + tabId;
  const local = 'http://127.0.0.1:34179';
  async function server(body) {
    const response = await fetch(local + '/api/worker',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (!response.ok) return null;
    return response.json();
  }
  if (source.origin === local && source.pathname === '/desk' && message.action === 'home:launch' && /^[a-f0-9]{48}$/.test(message.secret)) {
    const job = await server({action:'claim',secret:message.secret});
    if (!job) return;
    await session.set({[key]:{...job,secret:message.secret}});
    await chrome.tabs.update(tabId,{url:job.checkout});
    return true;
  }
  if (source.origin !== 'https://eda.yandex.ru') return;
  const job = (await session.get(key))[key];
  if (!job || job.expires <= Date.now()) return;
  if(source.href !== job.checkout && !job.lines.some(line=>line.url === source.origin+source.pathname)) return;
  if (message.action === 'home:read') {
    const {secret,...visible} = job;
    return visible;
  }
  if(message.action === 'home:checkpoint') {
    await session.set({[key]:{...job,checkedOnce:!!message.checkedOnce,turns:(job.turns || 0)+1}});
    return true;
  }
  const action = message.action.slice(5);
  if(!['progress','error','verify'].includes(action)) return;
  const result = await server({action,secret:job.secret,text:message.text,total:message.total,rows:message.rows,missing:message.missing});
  if(result && action !== 'progress') await session.remove(key);
  return result;
}
