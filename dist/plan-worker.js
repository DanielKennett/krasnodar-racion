"use strict";
importScripts("recipe-library.js", "kitchen-recipes.js", "pantry-recipes.js", "retail-shop.js", "meal-swap.js", "store-treats.js", "menu.js", "protein-repair.js");
self.onmessage = event => self.postMessage(self.MenuPlanner.buildMenu(event.data));
