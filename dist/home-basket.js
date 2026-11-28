(function(root) {
  'use strict';
  const port='34179';
  const privateHost=host=>/^(127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);
  const local=location.protocol==='http:' && location.port===port && privateHost(location.hostname);
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  let busy=false;
  async function api(path,data) {
    const options=data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{};
    const response=await fetch('/api/'+path,{...options,cache:'no-store'});
    const result=await response.json();
    if(!response.ok) throw Error(result.error || 'Домашний компьютер недоступен.');
    return result;
  }
  function control(c) {
    const wrap=document.createElement('div');
    const button=document.createElement('button');
    const status=document.createElement('div');
    const form=document.createElement('form');
    const field=document.createElement('input');
    const label=document.createElement('label');
    const submit=document.createElement('button');
    wrap.className='rw-home-basket';button.type='button';button.className='rw-primary';
    button.textContent=local?'Обновить и открыть корзину':'Открыть домашнюю корзину';
    status.setAttribute('role','status');status.className='rw-footnote';
    form.hidden=true;field.required=true;label.append(field);submit.type='submit';submit.textContent='Подключить';
    form.append(label,submit);wrap.append(button,form,status);
    function ask(caption,hint,number) {
      label.firstChild===field?label.prepend(caption):label.firstChild.textContent=caption;
      field.placeholder=hint;field.inputMode=number?'numeric':'url';field.autocomplete='off';
      form.hidden=false;field.focus();
    }
    function handoff(value) {
      const url=new URL(value.includes('://')?value:'http://'+value);
      if(!privateHost(url.hostname) || url.protocol!=='http:' || url.username || url.password) throw Error('Введи локальный адрес компьютера.');
      url.port=port;
      try{localStorage.setItem('racion-home-origin',url.origin);}catch{}
      const chosen=c.homeUrl(url.origin);
      const bridge=new URL('/handoff',url.origin);
      bridge.search=new URL(chosen).search;
      bridge.hash=new URL(chosen).hash;
      const tab=window.open(bridge.href,'_blank');
      if(!tab) {location.assign(chosen);return;}
      function receive(event) {
        if(event.origin!==url.origin || event.source!==tab || event.data!=='racion-home-ready') return;
        tab.postMessage({type:'racion-open-week',url:chosen},url.origin);
        window.removeEventListener('message',receive);
      }
      window.addEventListener('message',receive);
      setTimeout(()=>window.removeEventListener('message',receive),60000);
    }
    async function run() {
      if(busy) return;
      if(!local) {
        let saved;try{saved=localStorage.getItem('racion-home-origin');}catch{}
        if(saved) return handoff(saved);
        if(document.documentElement.dataset.homeCartHelper==='ready') return handoff('http://127.0.0.1:'+port);
        ask('Домашний адрес компьютера','Например, 192.168.1.10',false);
        status.textContent='Адрес указан на компьютере на странице «Подключить телефон». Сохрани домашнюю страницу в закладки.';
        return;
      }
      busy=true;button.disabled=true;form.hidden=true;
      try {
        if(!(await api('paired')).paired) {
          ask('Код с компьютера','8 цифр',true);
          status.textContent='Открой на компьютере 127.0.0.1:34179/connect. Этот телефон запомнит подключение.';
          return;
        }
        const week=c.week;
        status.textContent='Передаём выбранные порции на компьютер…';
        const job=await api('jobs',{week,date:c.date,allowSimilar:true});
        for(let i=0;i<240;i++) {
          if(!wrap.isConnected) return;
          const next=await api('jobs/'+job.id);
          status.textContent=next.text;
          if(next.state==='failed') return;
          if(next.state==='done') {
            if(next.changes?.length) {
              c.setWeek(next.week);
              try {sessionStorage.setItem('home-cart-changes',JSON.stringify({date:c.date,changes:next.changes}));} catch {}
              location.assign(root.FiveCheckoutProducts.checkout);
              return;
            }
            const link=document.createElement('a');link.href=root.FiveCheckoutProducts.checkout;
            link.textContent='Открыть · '+(next.total/100).toLocaleString('ru-RU')+' ₽';status.append(' ',link);
            if(wrap.isConnected) location.assign(link.href);
            return;
          }
          await wait(1100);
        }
        throw Error('Проверка заняла слишком много времени. Повтори, когда Edge будет доступен.');
      } catch(e) {status.textContent=e.message==='Failed to fetch'?'Нет связи с компьютером. Проверь домашний Wi-Fi.':e.message;}
      finally {busy=false;button.disabled=false;}
    }
    if (local && !c.week.checkoutPacks && root.ReceiptWeekModel.evaluate(c.week).basket?.lines.some(l=>!root.FiveCheckoutProducts.skus[l.id])) {
      button.disabled=true;status.textContent='Для части продуктов этой недели ещё нет проверенных карточек в Яндекс Еде.';
    }
    button.addEventListener('click',()=>run().catch(e=>{status.textContent=e.message;}));
    form.addEventListener('submit',async event=>{
      event.preventDefault();submit.disabled=true;
      try {
        if(!local) return handoff(field.value.trim());
        await api('pair',{pin:field.value.trim()});field.value='';await run();
      } catch(e) {status.textContent=e.message;}
      finally {submit.disabled=false;}
    });
    return wrap;
  }
  root.HomeBasket={local,control};
})(globalThis);
