'use strict';
importScripts('recipe-library.js','pantry-recipes.js','retail-shop.js','meal-swap.js','store-treats.js','menu.js','protein-repair.js');
onmessage = ({data:{action,args}}) => postMessage(action === 'replan' ? ProteinRepair.replan(...args) : ProteinRepair.find(...args));
