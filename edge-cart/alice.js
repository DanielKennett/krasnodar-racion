'use strict';

(async () => {
  const order = await chrome.runtime.sendMessage({action:'claim'});
  if (!order?.text) return;
  const wait = () => new Promise(resolve => setTimeout(resolve, 200));
  let filled = false;
  while (location.pathname === '/' && Date.now() < order.expires) {
    const taskMode = document.querySelector('input[type="radio"][value="agentic"]:checked');
    const input = document.querySelector('textarea[data-testid="inputbase-textarea"]');
    if (taskMode && input && !input.disabled && !document.querySelector('[role="dialog"]')) {
      if (!filled) {
        if (input.value) return;
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(input, order.text);
        input.dispatchEvent(new Event('input', {bubbles:true}));
        filled = true;
      } else {
        if (input.value !== order.text) return;
        const send = [...document.querySelectorAll('button')].find(button =>
          (button.getAttribute('aria-label') || button.title || button.textContent).trim() === 'Отправить' &&
          !button.disabled && button.getAttribute('aria-disabled') !== 'true' && button.getClientRects().length);
        if (send) {
          send.click();
          return;
        }
      }
    }
    await wait();
  }
})().catch(() => {});
