'use strict';

function announceHelper() {
  document.documentElement.dataset.aliceCartHelper = 'ready';
  document.documentElement.dataset.homeCartHelper = 'ready';
}
if (document.documentElement) announceHelper();
else document.addEventListener('DOMContentLoaded', announceHelper, {once:true});

document.addEventListener('click', async event => {
  if (!event.isTrusted || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const launch = event.target.closest?.('[data-alice-task]');
  const panel = launch?.closest('.delivery-panel');
  const order = panel?.querySelector('textarea[data-alice-order]')?.value;
  if (!order || !launch) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (launch.getAttribute('aria-busy') === 'true') return;
  launch.setAttribute('aria-busy','true');
  try {
    const reply = await chrome.runtime.sendMessage({action:'start',order});
    if (reply?.ok) return;
  } catch { /* The site can still copy the order if the extension was reloaded. */ }
  launch.removeAttribute('aria-busy');
  delete document.documentElement.dataset.aliceCartHelper;
  const status = panel.querySelector('[role="status"]');
  if (status) status.textContent = 'Расширение недоступно. Скопируй список и открой «Действуй!».';
}, true);
