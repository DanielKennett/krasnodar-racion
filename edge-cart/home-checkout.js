(async function syncCart() {
  'use strict';
  const call = (action,payload={}) => chrome.runtime.sendMessage({action:'home:'+action,...payload});
  const job = await call('read');
  if (!job) return;
  const text = value => String(value || '').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  const addr = value => text(value).replace(/,\s*д\.\s*/g,',').replace(/[\s,]/g,'');
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const visible = node => node && node.getClientRects().length > 0;
  const active = node => visible(node) && !node.disabled && node.getAttribute('aria-disabled')!=='true';
  async function until(read,description,ms=14000) {
    const stop=Math.min(Date.now()+ms,job.expires);
    do {
      if(Date.now()>=job.expires) throw Error('Время проверки истекло.');
      const value=read(); if(value) return value;
      await wait(250);
    } while(Date.now()<stop);
    throw Error(description);
  }
  function priceNotice() {
    for (const dialog of document.querySelectorAll('[role=dialog],dialog[open],[class*="UiKitConfirmModal_container"]')) {
      if (!visible(dialog)) continue;
      const notice=text(dialog.innerText);
      if(notice.includes('товары в корзине изменились') && notice.includes('поменялась цена') &&
          !/недоступ|законч|нет в наличии/.test(notice)) {
        const button=[...dialog.querySelectorAll('button')].find(b=>text(b.innerText)==='понятно');
        if(active(button)) button.click();
      } else if(/нет в наличии|законч|недоступ/.test(notice)) {
        const absent=job.lines.find(line=>notice.includes(text(line.title)));
        if(absent) throw Object.assign(Error('Нет в наличии: '+absent.title),{missing:absent.id});
        const ok=[...dialog.querySelectorAll('button')].find(b=>text(b.innerText)==='понятно');
        if(job.known.some(title=>notice.includes(text(title))) && active(ok)) ok.click();
        else throw Error('Яндекс сообщил об отсутствии товара. '+dialog.innerText.slice(0,160));
      }
    }
  }
  function checkoutRows() {
    const area=document.querySelector('[aria-label="Блок состава заказа"]');
    if (!visible(area)) return;
    const rows=[];
    for(const heading of area.querySelectorAll('h3')) {
      let row=heading.parentElement;
      while(row && row!==area && !row.querySelector('input[type=number]')) row=row.parentElement;
      if(!row || row===area || row.querySelectorAll('h3').length!==1 || row.querySelectorAll('input[type=number]').length!==1) return;
      const input=row.querySelector('input[type=number]');
      const title=job.known.find(value=>text(value)===text(heading.textContent));
      if(!title) throw Error('В корзине есть товар вне списка недели: '+heading.textContent+'. Личные покупки сохранены.');
      const quantity=Number(input.value);
      if(!input.value || !Number.isFinite(quantity) || quantity<=0 || rows.some(r=>r.title===title)) return;
      rows.push({title,quantity,row,step:Number(input.step)});
    }
    if(rows.length && rows.length===area.querySelectorAll('input[type=number]').length) return rows;
  }
  const getTotal=()=>{
    const pay=[...document.querySelectorAll('button[aria-label^="Оплатить"]')].find(active);
    const match=pay?.getAttribute('aria-label')?.replace(/[\s\u00a0\u2009\u202f]/g,'').match(/^Оплатить(\d+(?:[.,]\d{1,2})?)₽$/);
    return match && Math.round(Number(match[1].replace(',','.'))*100);
  };
  const exact=rows=>rows.length===job.lines.length && job.lines.every(l=>rows.some(r=>r.title===l.title && r.quantity===l.quantity));
  const addressMatches=()=>[...document.querySelectorAll('button')].some(b=>visible(b) &&
    [b.textContent,b.getAttribute('aria-label')].some(value=>addr(value)===addr(job.address)));
  async function navigate(url,checkedOnce=false) {
    if(!await call('checkpoint',{checkedOnce})) throw Error('Домашний компьютер потерял связь с корзиной.');
    location.replace(url);
  }
  try {
    if((job.turns || 0)>job.lines.length*2+5) throw Error('Магазин не сохраняет новое количество. Проверь наличие товаров.');
    if(location.pathname!=='/checkout') {
      const line=job.lines.find(l=>l.url===location.origin+location.pathname);
      if(!line) return;
      const card=await until(()=>{
        priceNotice();
        const title=document.querySelector('h1[data-testid="product-full-card-name"]');
        if(!visible(title) || text(title.textContent)!==text(line.title)) {
          const main=document.querySelector('main');
          if(main && /этот товар (?:закончился|недоступен)|товар больше не прода[её]тся/i.test(main.innerText))
            throw Object.assign(Error('Нет в наличии: '+line.title),{missing:line.id});
          return;
        }
        return title.closest('[class*="UiKitProductFullCard_root"]') || title.closest('[role=dialog]');
      },'Карточка «'+line.title+'» недоступна в этом магазине.');
      await until(()=>{priceNotice();return addressMatches();},'Адрес доставки в Яндекс Еде отличается от домашнего.');
      if(!card.querySelector('input[type=number]')) {
        const add=card.querySelector('button[data-testid="product-full-card-add-to-cart"]');
        if(!active(add) || text(add.innerText)!=='добавить') throw Object.assign(Error('Не удаётся купить: '+line.title),{missing:line.id});
        add.click();
        await until(()=>Number(card.querySelector('input[type=number]')?.value)>0,'Магазин не подтвердил добавление «'+line.title+'».');
      }
      await navigate(job.checkout);
      return;
    }
    await until(()=>{priceNotice();return addressMatches() && getTotal() && checkoutRows();},'Открой Яндекс Еду под своим Яндекс ID и проверь адрес и корзину Пятёрочки.');
    await wait(800);
    for(let clicks=0;clicks<100;clicks++) {
      const rows=await until(()=>{priceNotice();return checkoutRows();},'Не удалось прочитать все товары в кассе.');
      const missing=job.lines.find(l=>!rows.some(r=>r.title===l.title));
      if(missing) {
        await call('progress',{text:'Добавляем «'+missing.title+'»…'});
        await navigate(missing.url);
        return;
      }
      let change;
      // Add necessary quantities before removing a replaced product.
      for(const row of rows) {
        const wanted=job.lines.find(l=>l.title===row.title);
        const difference=(wanted?.quantity || 0)-row.quantity;
        if(Math.abs(difference)<0.00001) continue;
        if(wanted && Math.abs(wanted.step-row.step)>0.00001) throw Error('Изменился размер упаковки: '+row.title);
        if(!change || difference>0) change={row,difference};
        if(difference>0) break;
      }
      if(!change) {
        if(!job.checkedOnce) {
          await call('progress',{text:'Проверяем сохранённый состав и итог с доставкой…'});
          await navigate(job.checkout,true);
          return;
        }
        const first=await until(getTotal,'Касса ещё не показывает итог с доставкой.');
        await wait(900);
        const final=checkoutRows(), total=getTotal();
        if(!final || !exact(final) || !addressMatches() || first!==total) continue;
        const result=await call('verify',{rows:final.map(({title,quantity})=>({title,quantity})),total});
        if(!result) throw Error('Не удалось передать подтверждение с кассы на домашний компьютер.');
        return;
      }
      const {row,difference}=change;
      await call('progress',{text:'Меняем количество: '+row.title});
      const fresh=checkoutRows()?.find(r=>r.title===row.title);
      if(!fresh || fresh.quantity!==row.quantity) continue;
      const button=fresh.row.querySelector(difference>0?'button[aria-label^="Увеличить"]':'button[aria-label^="Уменьшить"]');
      if(!active(button)) throw Object.assign(Error('Недостаточный остаток или количество недоступно: '+row.title),
        {missing:difference>0?job.lines.find(l=>l.title===row.title)?.id:undefined});
      button.click();
      await until(()=>{
        priceNotice();
        const fresh=checkoutRows(); return fresh && (fresh.find(r=>r.title===row.title)?.quantity || 0)!==row.quantity;
      },'Магазин не подтвердил новое количество: '+row.title);
    }
    throw Error('Не удалось подтвердить все количества в кассе.');
  } catch(error) {
    await call('error',{text:error.message+' Итог не подтверждён.',missing:error.missing}).catch(()=>{});
  }
})().catch(()=>{});
