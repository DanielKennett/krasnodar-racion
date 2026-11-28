const {test} = require('node:test');
const assert = require('node:assert/strict');
const retail = require('../dist/retail-shop.js');
const pantry = require('../dist/pantry-ledger.js');
const point = {stores:['Магнит']};
const rice = {id:'rice-1',ingredientId:'rice',name:'Рис 500 г',unit:'pack',gramsPerPack:500,priceKop:8000,available:true};
const salad = {id:'100',name:'Салат',unit:'kg',stepGrams:300,priceKop:59990,available:true};
const ready = {id:'ready:100',sku:'100',name:'Салат',grams:200};
const start = {version:1,week:'2026-11-23',revision:0,items:{rice:{name:'Рис',grams:350}}};
test('reserve household stock once before combining the week and rounding the purchase', () => {
  const list = [{id:'rice',name:'Рис',grams:600},{id:'rice',name:'Рис',grams:200}];
  const q = retail.withPantry(pantry.amounts(start,point)).quote(list,[rice],{'rice-1':1});
  assert.equal(q.used[0].grams,350);
  assert.equal(q.lines[0].quantity,2);
  assert.equal(q.lines[0].grams,450);
  assert.equal(q.totalKop,16000);
  assert.deepEqual(pantry.projection(start,list,q,point),{rice:{name:'Рис',grams:50}});
});
test('carry confirmed amounts into next week even when some of the previous basket had no price', () => {
  const list = [{id:'rice',grams:600,name:'Рис'}, {id:'eggs',grams:100,name:'Яйца'}];
  const q = retail.quote(list,[rice],{},[],{rice:350});
  assert.equal(q.totalKop,null);
  assert.deepEqual(pantry.projection(start,list,q,point),{rice:{name:'Рис',grams:250}});
  const next = pantry.transition(start,start,{rice:{name:'Рис',grams:225}},true);
  assert.equal(next.week,'2026-11-30');
  assert.equal(retail.withPantry(pantry.amounts(next,point)).quote([{id:'rice',grams:210}],[rice]).totalKop,0);
  assert.throws(()=>pantry.transition(next,start,{},true));
  assert.equal(pantry.monday(new Date('2026-11-29T21:01:00Z')),'2026-11-30');
});
test('two separate portions of one exact SKU share the sale increment and leave real edible grams', () => {
  const listed = [ready,{...ready,grams:50}];
  const q = retail.quote(listed,[salad]);
  assert.equal(q.lines.length,1);
  assert.equal(q.lines[0].quantity,300);
  assert.equal(q.totalKop,17997);
  assert.deepEqual(pantry.projection({...start,items:{}},listed,q,point),{'sku/magnit/100':{name:'Салат',grams:50}});
  const inventory={...start,items:{'sku/magnit/100':{name:'Салат',grams:200}}};
  assert.deepEqual(pantry.amounts(inventory,{stores:['Пятёрочка']}),{});
  assert.equal(retail.quote([ready],[{...salad,available:false}],{},[],pantry.amounts(inventory,point)).totalKop,0);
  assert.equal(retail.quote([ready],[{...salad,available:false}]).totalKop,null);
});
test('explicit SKU and ordinary recipe can use the same package without overselling a limited product', () => {
  const one = {...rice,id:'100',stockPacks:1};
  const q = retail.quote([{id:'rice',name:'Рис',grams:300},ready],[one]);
  assert.equal(q.totalKop,8000);
  assert.equal(q.lines[0].grams,500);
  assert.equal(retail.quote([{id:'rice',grams:305},ready],[one]).totalKop,null);
});

test('advancing remembers the displayed dishes for one week, including the product that replaced a recipe', () => {
  const saladProduct = {store:'magnit',id:'100'};
  const displayed = {ok:true,days:[{meals:[{id:'ready:100',originalRecipeId:'soup',readyProduct:saladProduct},
    {id:'weekday-dessert:100',readyProduct:saladProduct},{id:'omelette'},{id:'omelette'}]}]};
  const next = pantry.transition(start,start,start.items,true,displayed);
  assert.deepEqual(next.previousMenu, {week:start.week,dishIds:['sku/magnit/100','omelette']});
  const reload = JSON.parse(JSON.stringify(next));
  const edited = pantry.transition(reload,reload,{},false);
  assert.deepEqual(pantry.previousDishIds(edited),next.previousMenu.dishIds);
  assert.deepEqual(pantry.previousDishIds(start),[]);
  assert.deepEqual(pantry.previousDishIds({...edited,week:'2026-12-07'}),[]);
  const later = pantry.transition(edited,edited,{},true,{ok:true,days:[{meals:[{id:'soup'}]}]});
  assert.deepEqual(pantry.previousDishIds(later),['soup']);
});
