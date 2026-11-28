const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const model=require('../dist/receipt-week-model');
const {service,target}=require('../home-cart/server.cjs');
const base={...model.create(),checkoutPacks:true,feesKop:12800};
test('порции, реальные упаковки и возврат сладкого',()=>{
  const plan=model.evaluate(base);
  assert.equal(plan.basket.totalKop,278220);
  assert.equal(plan.basket.lines.find(l=>l.id==='carrot').units,3);
  for(const [day,slot,id,total] of [[0,1,'five-olivier-lunch',278220],[2,3,'five-biscuit-apple',278720],[2,3,'five-stick-apple',278320]]) {
    const swap=model.preview(base,day,slot,id,{matchPortion:true});
    assert.equal(swap.ok,true,swap.reason);
    assert.equal(swap.week.basket.totalKop,total);
    assert.ok(swap.week.days.every(d=>d.nutrients[0]<=1500 && d.nutrients[1]>=160));
    assert.ok(swap.changes.every(c=>model.portionMatch(c.before,c.after).similar && model.portionMatch(c.before,c.after).closeNutrition));
    assert.notDeepEqual(target(swap.state),target(base));
    const back=model.preview(swap.state,day,slot,base.slots[day][slot],{matchPortion:true});
    assert.deepEqual(target(back.state),target(base));
  }
  const larger=structuredClone(base);larger.adjustments['2.3']={apple:51};
  assert.throws(()=>target(larger),/лимита/);
});
test('при отсутствии салата и повышении цены на печенье находятся равноценные замены',()=>{
  const {replacement}=require('../home-cart/replacements.cjs');
  const sweet=model.preview(base,2,3,'five-biscuit-apple',{matchPortion:true}).state;
  for(const [week,missing,required,expected] of [[base,['salad'],0,'five-olivier-lunch'],[sweet,['fiveBiscuit'],0,'five-stick-apple'],[sweet,[],400,'five-stick-apple']]) {
    const next=replacement(week,new Set(missing),required,new Set());
    assert.equal(next.state.slots.flat().includes(expected),true);
    assert.ok(next.saved>=required);
    assert.ok(model.evaluate(next.state).ok);
    assert.ok(!target(next.state).some(l=>missing.includes(l.id)));
  }
  assert.equal(replacement(base,new Set(['chicken']),0,new Set()),undefined);
});
test('задача принадлежит домашней сети и готова только после сверки количества и полной цены',async t=>{
  const server=http.createServer();
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>server.close());
  const port=server.address().port, origin='http://127.0.0.1:'+port;
  let opened=[],clock=0;
  server.on('request',service({ip:'192.168.2.2',netmask:'255.255.255.0',site:__dirname,port,pin:'12345678',pass:'test',
    expectedAddress:'Адрес',now:()=>clock,launch:url=>{opened.push(new URL(url).hash.slice(1));}}));
  const post=(path,body,from=origin)=>fetch(origin+'/api/'+path,{method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post('jobs',{week:base},'https://other.example')).status,403);
  const job=await (await post('jobs',{week:base})).json();
  assert.deepEqual(await (await post('jobs',{week:base})).json(),job);
  assert.equal(opened.length,1);
  const worker=(action,rest)=>post('worker',{action,secret:opened.at(-1),...rest});
  const claim=await (await worker('claim')).json();assert.equal(claim.lines.length,9);
  const rows=claim.lines.map(({title,quantity})=>({title,quantity}));
  assert.equal((await worker('verify',{rows:rows.slice(1),total:275000})).status,422);
  await worker('verify',{rows,total:280001});
  const status=async id=>(await fetch(origin+'/api/jobs/'+id)).json();
  assert.equal((await status(job.id)).state,'failed');
  const next=await (await post('jobs',{week:base})).json();await worker('claim');
  await worker('verify',{rows,total:278220});assert.equal((await status(next.id)).state,'done');
  const retry=await (await post('jobs',{week:base,allowSimilar:true})).json();
  await worker('claim');
  await worker('error',{missing:'salad',text:'Нет в наличии'});
  assert.equal((await status(retry.id)).state,'waiting');
  const another=await (await worker('claim')).json();
  assert.ok(another.lines.some(l=>l.id==='fiveOlivier') && !another.lines.some(l=>l.id==='salad'));
  await worker('verify',{rows:another.lines.map(({title,quantity})=>({title,quantity})),total:278220});
  const ready=await status(retry.id);
  assert.equal(ready.state,'done');assert.ok(ready.changes.length);assert.equal(ready.week.slots[0][1],'five-olivier-lunch');
  const expired=await (await post('jobs',{week:base})).json();clock=100000;
  assert.equal((await status(expired.id)).state,'failed');
});
