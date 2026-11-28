(() => {
  'use strict';
  const shell = document.getElementById('app');
  const items = [['menu','calendar-week','Меню'],['recipes','chef-hat','Рецепты'],['purchases','shopping-bag','Покупки'],['goals','target','Цели']];
  function bar() {
    const nav = document.createElement('nav');
    nav.className = 'app-bottom-nav';
    nav.setAttribute('aria-label','Основные разделы');
    for (const [id,icon,label] of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.appTab = id;
      const image = document.createElement('img');
      image.src = 'assets/icons/'+icon+'.svg'; image.alt = ''; image.width = image.height = 22;
      const text = document.createElement('span');text.textContent=label;
      button.append(image,text);nav.append(button);
    }
    return nav;
  }
  document.body.append(bar());
  function sync() {
    const goals = location.hash==='#goals';
    shell.classList.toggle('goals-open',goals);
    document.getElementById('goals-page').hidden=!goals;
    const current = goals ? 'goals' : document.getElementById('recipe-catalog').open || document.getElementById('ready-food').open ? 'recipes' :
      document.getElementById('shared-cart').open || window.ReceiptWeekCatalog.current().tab==='cart' && !document.getElementById('receipt-week').hidden ? 'purchases' : 'menu';
    for (const button of document.querySelectorAll('[data-app-tab]')) {
      if (button.dataset.appTab===current) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
  }
  function go(target) {
    if (target==='recipes' && document.getElementById('recipe-catalog').open) return;
    document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
    if (target==='goals' || target==='recipes') {
      location.hash=target==='goals' ? 'goals' : typeof state!=='undefined' && state.step===8 ? 'recipes' : 'published';
    } else {
      history.replaceState(null,'',location.pathname+location.search);
      window.ReceiptWeekCatalog.open(target==='purchases' ? 'cart' : 'menu');
      window.scrollTo(0,0);
    }
    sync();
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-app-tab]');
    if (button) go(button.dataset.appTab);
  });
  for (const id of ['recipe-catalog','ready-food','shared-cart']) {
    const dialog=document.getElementById(id);
    new MutationObserver(()=>{
      if (dialog.open && !dialog.querySelector('.app-bottom-nav')) dialog.append(bar());
      sync();
    }).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  window.addEventListener('hashchange',sync);
  window.addEventListener('popstate',sync);
  window.addEventListener('receipt-week-rendered',sync);
  window.AppNavigation={go};
  sync();
})();
