'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('./fixtures/magnit-992369-2026-11-28.json');
const shelf = require('../dist/snack-shelf');
const treats = require('../dist/store-treats');
const state = {stores:['Магнит'],retailBranch:'992369',diet:'all',exclusions:[]};
const options = (s=state,c=catalog,home={},extras={}) => shelf.options(c,s,home,extras);

test('suggests separate stocked categories from the selected branch and excludes unknown stock, price, nutrition and diet conflicts',()=>{
  const first=options(), firstFour=shelf.browse(first,'all','').slice(0,4);
  assert.deepEqual(new Set(firstFour.map(x=>x.kind)),new Set(['chocolate','cookies','icecream','salty']));
  const candy=first.find(x=>x.product.id==='1000085322');
  assert.equal(candy.priceKop,4999);
  assert.equal(candy.grams,50.5);
  assert.ok(shelf.browse(first,'chocolate','сникерс').every(x=>x.product.brand==='Snickers'));
  assert.equal(options({...state,retailBranch:'992301'}).length,0);
  assert.ok(!options({...state,exclusions:['Арахис']}).some(x=>x.product.brand==='Snickers'));
  const source=catalog.products.find(p=>p.id===candy.product.id);
  for(const props of [{available:null},{available:false},{priceKop:null},{macros:{}},{stockPacks:0}]){
    assert.equal(options(state,{...catalog,products:[{...source,...props}]}).length,0);
  }
  const single={...catalog,products:[{...source,stockPacks:1}]};
  assert.equal(options(state,single,{}, {[source.id]:1}).length,0);
  const manual={...source,available:null,manual:true,readyConfirmed:true};
  assert.equal(options(state,{...catalog,products:[manual]}).length,1);
  assert.equal(options(state,{...catalog,products:[],productHints:[source]}).length,0);
});

test('home-only portion uses grams on hand and never advertises store availability or price',()=>{
  const saved=catalog.products.find(p=>p.id==='1000085322');
  const partial={...catalog,products:[{...saved,available:false,stockPacks:0}]};
  const [option]=options(state,partial,{['ready:'+saved.id]:12});
  assert.equal(option.grams,12);
  assert.equal(option.homeOnly,true);
  assert.equal(option.priceKop,null);
});

test('snack portions keep source labels, require composition review, and enter the additive weekday slot',()=>{
  const [snack]=shelf.browse(options(),'salty','');
  const dairyFree={...state,exclusions:['Лактоза']};
  assert.equal(treats.prepareWeekdays({...dairyFree,retailProducts:catalog.products,
    weekdayDesserts:[{day:4,product:snack.product,grams:snack.grams}]}).dates,undefined);
  const reviewed=treats.reviewKey(snack.product,dairyFree);
  const fixed=treats.prepareWeekdays({...dairyFree,retailProducts:catalog.products,
    weekdayDesserts:[{day:4,product:snack.product,grams:snack.grams,reviewed}]});
  assert.equal(fixed.dates.get(4).readyProduct.id,snack.product.id);
  assert.equal(fixed.dates.get(4).isWeekdayDessert,true);
  assert.equal(snack.grams,25);
});
