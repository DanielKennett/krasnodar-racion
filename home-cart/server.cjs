'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');
const {networkInterfaces} = require('node:os');
const model = require('../dist/receipt-week-model');
const {skus,checkout} = require('../dist/five-checkout-products');
const {replacement} = require('./replacements.cjs');
const PORT = 34179;
const local = '127.0.0.1';
const token = () => crypto.randomBytes(24).toString('hex');
const alive = (job, now) => job && !['done','failed'].includes(job.state) && job.expires > now;
const note = (code,message) => Object.assign(new Error(message),{status:code});
const numbered = ip => ip.split('.').reduce((n,x) => (n << 8) + Number(x),0) >>> 0;
const money = kop => (kop/100).toLocaleString('ru-RU',{style:'currency',currency:'RUB'});

function target(week) {
  const result = model.evaluate({...week,checkoutPacks:true,feesKop:week?.feesKop ?? 12800});
  if (!result.ok) throw note(422,result.reason);
  const lines = result.basket.lines.map(line => {
    const p = skus[line.id];
    if (!p) throw note(422,'Для этой позиции ещё нет проверенной карточки в Яндекс Еде: ' + line.name);
    return {id:line.id,title:p.title,url:p.url,step:p.step,quantity:Number((line.units*p.step).toFixed(3))};
  });
  return lines;
}
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json',
  '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8'};
function service({ip,netmask,site,launch,pin,pass,expectedAddress,port=PORT,now=Date.now,lastReceipt=null,saveReceipt=()=>{}}) {
  let job, attempts = [];
  let owned = new Set(lastReceipt?.titles || target({...model.create(),feesKop:12800}).map(l=>l.title));
  const hosts = [local,ip].map(host => host+':'+port);
  return async function handle(req,res) {
    function send(status,data,type='application/json; charset=utf-8') {
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
        'X-Frame-Options':'DENY'});
      res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    }
    try {
      const peer = req.socket.remoteAddress, host = req.headers.host;
      if (!hosts.includes(host) || (peer !== local && ((numbered(peer)^numbered(ip)) & numbered(netmask)) !== 0))
        throw note(403,'Доступ только из домашней сети.');
      const origin = 'http://' + host;
      const desk = host === hosts[0] && peer === local;
      const paired = desk || (req.headers.cookie || '').split(/;\s*/).includes('racion_pair=' + pass);
      const url = new URL(req.url,origin);
      if (req.method === 'POST' && !(req.headers.origin === origin || (desk && /^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin || ''))))
        throw note(403,'Некорректный источник запроса.');
      if (req.method === 'POST' && req.headers['content-type']?.split(';')[0] !== 'application/json')
        throw note(415,'Нужны данные в формате JSON.');
      let body = {};
      if (req.method === 'POST') {
        let bytes=0; const chunks=[];
        for await (const buf of req) { bytes+=buf.length; if (bytes>32000) throw note(413,'Слишком большой запрос.'); chunks.push(buf); }
        try {body=JSON.parse(Buffer.concat(chunks).toString());} catch {throw note(400,'Некорректные данные.');}
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw note(400,'Некорректные данные.');
      }
      if(req.method==='GET' && url.pathname==='/pair') {
        if(paired){res.writeHead(302,{Location:'/'});return res.end();}
        return send(200,'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Домашняя корзина</title><h1>Подключить телефон</h1><form><label>Код с компьютера <input name="pin" inputmode="numeric" required maxlength="8"></label> <button>Открыть меню</button></form><p role="status"></p><script src="/home-pair.js"></script></html>','text/html; charset=utf-8');
      }
      if(req.method==='GET' && url.pathname==='/handoff') {
        return send(200,'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Домашняя корзина</title><h1>Открываем выбранную неделю</h1><p><a id="home" href="/">Перейти в домашнее меню</a></p><script src="/home-handoff.js"></script></html>','text/html; charset=utf-8');
      }
      if (req.method === 'GET' && url.pathname === '/desk' && desk) {
        return send(200,'<!doctype html><html lang="ru"><meta charset="utf-8"><title>Домашняя корзина</title><h1>Домашняя корзина</h1><p>Если Яндекс Еда не открылась, проверь, включено ли расширение «Рацион Кубани» в этом профиле Edge.</p></html>','text/html; charset=utf-8');
      }
      if (req.method === 'GET' && url.pathname === '/connect' && desk) {
        return send(200,'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Подключить телефон</title><h1>Открой с телефона в домашней сети</h1><p>http://'+ip+':'+port+'/</p><p>Код подключения: <strong>'+pin+'</strong></p></html>','text/html; charset=utf-8');
      }
      if (req.method === 'GET' && url.pathname === '/api/paired') return send(200,{paired});
      if (req.method === 'POST' && url.pathname === '/api/pair') {
        attempts=attempts.filter(t=>now()-t<300000);
        if(attempts.length>=12) throw note(429,'Слишком много попыток. Повтори через пять минут.');
        if(body.pin!==pin) {attempts.push(now());throw note(403,'Код не совпал.');}
        res.setHeader('Set-Cookie','racion_pair='+pass+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000');
        return send(200,{paired:true});
      }
      if(req.method==='GET' && url.pathname==='/api/latest' && paired) return send(200,lastReceipt?{date:lastReceipt.date,week:lastReceipt.week,total:lastReceipt.total}:{});
      if (req.method === 'POST' && url.pathname === '/api/jobs' && paired) {
        const lines=target(body.week), key=JSON.stringify([body.date,body.week,!!body.allowSimilar]);
        if (alive(job,now())) {
          if(job.key!==key) throw note(409,'Сейчас Edge проверяет другую корзину. Дождись результата.');
        } else {
          const date=typeof body.date==='string' && /^20\d\d-\d\d-\d\d$/.test(body.date)?body.date:null;
          const week={...body.week,checkoutPacks:true,feesKop:body.week.feesKop??12800};
          job={id:token(),secret:token(),key,lines,date,week,allowSimilar:body.allowSimilar===true,missing:new Set(),tried:new Set(),changes:[],
            state:'waiting',text:'Открываем Пятёрочку в Edge…',expires:now()+60000};
          try {await launch('http://'+hosts[0]+'/desk#'+job.secret);}
          catch {job.state='failed';throw note(503,'Не удалось открыть Microsoft Edge на компьютере.');}
        }
        return send(202,{id:job.id});
      }
      if (req.method === 'GET' && paired && job && url.pathname==='/api/jobs/'+job.id) {
        if(!['done','failed'].includes(job.state) && job.expires<=now()) {
          job.state='failed'; job.text='Edge не ответил вовремя. Проверь расширение в профиле с Яндекс Едой и повтори.';
        }
        return send(200,{state:job.state,text:job.text,...(job.state==='done' && {checkout,total:job.total,week:job.week,changes:job.changes})});
      }
      if (req.method === 'POST' && desk && url.pathname==='/api/worker' && alive(job,now()) && body.secret===job.secret) {
        if(body.action==='claim' && job.state==='waiting') {
          job.state='running';job.expires=now()+240000;job.text='Сверяем товары и количества в кассе…';
          for(const line of job.lines) owned.add(line.title);
          return send(200,{lines:job.lines,checkout,address:expectedAddress,known:[...owned],expires:job.expires});
        }
        if(job.state!=='running') throw note(409,'Задача уже завершена.');
        const unavailable=body.action==='error' && job.lines.find(l=>l.id===body.missing);
        if(unavailable) job.missing.add(unavailable.id);
        if(body.action==='progress') {job.text=String(body.text).slice(0,220);}
        else if(body.action==='error') {job.state='failed';job.text=String(body.text).slice(0,320);}
        else if(body.action==='verify') {
          if (!Number.isSafeInteger(body.total) || body.total<=0 || !Array.isArray(body.rows) || body.rows.length!==job.lines.length ||
              !job.lines.every(l=>body.rows.some(r=>r.title===l.title && r.quantity===l.quantity))) throw note(422,'Состав корзины пока не совпадает.');
          job.total=body.total;job.state=body.total<=280000?'done':'failed';
          if(job.state==='done') {
            owned=new Set(job.lines.map(l=>l.title));
            lastReceipt={date:job.date,week:job.week,titles:[...owned],total:body.total};
            saveReceipt(lastReceipt);
          }
          job.text=job.state==='done'?'Корзина готова · '+money(body.total):'В кассе '+money(body.total)+' с доставкой. Лимит превышен на '+money(body.total-280000)+'.';
        } else throw note(400,'Неизвестное действие.');
        if(job.state==='failed' && job.allowSimilar && job.changes.length<2 && (unavailable || body.action==='verify' && body.total>280000)) {
          const prior=model.evaluate(job.week);
          job.tried.add(JSON.stringify(prior.basket.lines.map(l=>[l.id,l.units])));
          const option=replacement(job.week,job.missing,unavailable?Number.NEGATIVE_INFINITY:body.total-280000,job.tried);
          if(option) {
            job.week=option.state;job.lines=target(option.state);job.secret=token();job.expires=now()+60000;
            job.changes.push('День '+(option.day+1)+' · '+option.name);
            job.text='Проверяем замену: '+job.changes.at(-1);job.state='waiting';
            try {await launch('http://'+hosts[0]+'/desk#'+job.secret);}
            catch {job.state='failed';job.text='Не удалось открыть Edge для проверки замены.';}
          }
        }
        return send(200,{ok:true,state:job.state});
      }
      if(url.pathname.startsWith('/api/')) throw note(paired?404:403,'Подключи устройство к домашней корзине.');
      if(req.method!=='GET' && req.method!=='HEAD') throw note(405,'Недоступный метод.');
      if(url.pathname==='/' && !url.search) {
        let next='/?week=2026-12-05';
        if(paired && lastReceipt?.date) {
          const w=lastReceipt.week, base=model.create(w.base), swaps=[];
          w.slots.forEach((day,d)=>day.forEach((id,s)=>{if(id!==base.slots[d][s])swaps.push([d*4+s,id]);}));
          next='/?week='+lastReceipt.date+'#plan='+encodeURIComponent(JSON.stringify([4,w.base,swaps,w.adjustments,0,'menu',null,w.feesKop??12800]));
        }
        res.writeHead(302,{Location:next,'Cache-Control':'no-store'});return res.end();
      }
      const name = decodeURIComponent(url.pathname).replace(/^\/+/,'') || 'index.html';
      const file = path.resolve(site,name.endsWith('/')?name+'index.html':name);
      if(!file.startsWith(site+path.sep) || !types[path.extname(file)] || !fs.existsSync(file)) throw note(404,'Страница не найдена.');
      return send(200,fs.readFileSync(file),types[path.extname(file)]);
    } catch(error) {if(!res.headersSent)send(error.status || 500,{error:error.status?error.message:'Домашний сервер не смог выполнить запрос.'});}
  };
}
if(require.main===module) {
  const [ip,site,directory]=process.argv.slice(2);
  const iface=Object.values(networkInterfaces()).flat().find(x=>x.address===ip && x.family==='IPv4' && !x.internal);
  if(!iface || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || !fs.existsSync(path.join(site,'index.html'))) throw Error('Нужны адрес Wi-Fi и папка сборки.');
  const settings=JSON.parse(fs.readFileSync(path.join(directory,'home.json'),'utf8').replace(/^\uFEFF/,''));
  if(!settings.address?.trim())throw Error('Задайте адрес для сверки с кассой.');
  const keyFile=path.join(directory,'devices.json');
  if(!fs.existsSync(keyFile)) fs.writeFileSync(keyFile,JSON.stringify({pin:String(crypto.randomInt(10000000,100000000)),pass:token()}),{flag:'wx'});
  const keys=JSON.parse(fs.readFileSync(keyFile));
  const edge=path.join(process.env['ProgramFiles(x86)'] || process.env.ProgramFiles,'Microsoft','Edge','Application','msedge.exe');
  const launch=url=>new Promise((resolve,reject)=>{
    const child=spawn(edge,[...(settings.profile?['--profile-directory='+settings.profile]:[]),url],{windowsHide:true,detached:true,stdio:'ignore'});
    child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
  });
  const receiptFile=path.join(directory,'last-receipt.json');
  const lastReceipt=fs.existsSync(receiptFile)?JSON.parse(fs.readFileSync(receiptFile)):null;
  const saveReceipt=data=>{fs.writeFileSync(receiptFile+'.tmp',JSON.stringify(data));fs.renameSync(receiptFile+'.tmp',receiptFile);};
  const handle=service({ip,netmask:iface.netmask,site:path.resolve(site),expectedAddress:settings.address,launch,lastReceipt,saveReceipt,...keys});
  for(const addr of [local,ip]) http.createServer(handle).listen(PORT,addr);
}
module.exports={target,service,PORT};
