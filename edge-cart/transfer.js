'use strict';

const taskUrl = 'https://alice.yandex.ru/?space=agentic&suggest_set=delegate';
const lifetime = 120000;
const session = chrome.storage.session;

async function transfer(message, sender) {
  const tabId = sender.tab?.id;
  if (!Number.isInteger(tabId) || sender.frameId !== 0 || !sender.url) return;
  const source = new URL(sender.url);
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
chrome.tabs.onRemoved.addListener(tabId => { session.remove('order-' + tabId); });
