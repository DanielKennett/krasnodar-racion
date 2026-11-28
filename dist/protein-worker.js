'use strict';
importScripts('recipe-library.js','kitchen-recipes.js','pantry-recipes.js','retail-shop.js','meal-swap.js','store-treats.js','menu.js','protein-repair.js','weekday-dessert.js','salad-replacement.js');
onmessage = ({data:{action,args}}) => postMessage(action === 'salad' ? SaladReplacement.plan(...args) : action === 'dessert' ? WeekdayDessert.plan(...args) :
  action === 'replan' ? ProteinRepair.replan(...args) : ProteinRepair.find(...args));
