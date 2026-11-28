const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const branch = '992369';
const state = () => ({stores:['Магнит'],retailBranch:branch,retailExtras:{['magnit/' + branch]:{rice:1}}});
const snapshot = (available,priceKop) => ({
  store:'magnit',branch,products:[{id:'rice',name:'Рис',available,priceKop,unit:'pack',gramsPerPack:500}]
});
function setup() {
  const requests = [];
  const context = {
    document:{documentElement:{dataset:{hosting:'static'}}},
    fetch:() => new Promise(resolve => requests.push(data => resolve({ok:!!data,json:() => data})))
  };
  vm.runInNewContext(readFileSync(path.join(__dirname,'../dist/retail-shop.js'),'utf8'),context);
  return {shop:context.RetailShop,requests};
}
test('a slower earlier catalog cannot remove extras or replace the newer checkout price', async () => {
  const s = state(), {shop,requests} = setup();
  const first = shop.catalog(s), second = shop.catalog(s,true);
  requests[1](snapshot(true,6000));
  await second;
  requests[0](snapshot(false,4000));
  assert.equal((await first).products[0].priceKop,6000);
  assert.equal(shop.sourceProduct(s,'rice').available,true);
  assert.equal(shop.extras(s).rice,1);
});
test('a late response cannot overwrite the last verified price after the latest refresh failed', async () => {
  const s=state(), {shop,requests}=setup();
  const initial=shop.catalog(s);
  requests[0](snapshot(true,6000));
  await initial;
  const earlier=shop.catalog(s,true), latest=shop.catalog(s,true);
  requests[2](null);
  assert.ok((await latest).offline);
  requests[1](snapshot(false,3000));
  const data=await earlier;
  assert.ok(data.offline);
  assert.equal(data.products[0].priceKop,6000);
  assert.equal(shop.extras(s).rice,1);
});
