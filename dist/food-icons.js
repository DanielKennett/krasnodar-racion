(function (root) {
  'use strict';
  function category(meal) {
    const text = (meal.name || '').toLocaleLowerCase('ru');
    if (/творо|сырник|суфле/.test(text)) return 'milk';
    if (/салат|винегрет|табуле/.test(text)) return 'salad';
    if (/суп|похл[её]б|борщ|щи/.test(text)) return 'soup';
    if (/рыб|тунец|тунц|иваси|горбуш|сардин|кильк|минтай|минта|лосос|скумбр/.test(text)) return 'fish';
    if (/кури|грудк|индей|мяс|ветчин|сосиск|говяд|котлет/.test(text)) return 'meat';
    if (meal.category === 'Сладости' || /сникерс|snickers|шоколад|зефир|пастила|мармелад|печень|вафл|пудинг|десерт|морожен/.test(text)) return 'candy';
    if (/ябло|банан|фрукт/.test(text)) return 'apple';
    if (/бутерброд|хлеб|сэндвич|тост|блин|олад/.test(text)) return 'bread';
    if (/овощ|морков|кабач|баклаж|рататуй/.test(text)) return 'carrot';
    return 'bowl-spoon';
  }
  function element(meal, className = 'food-category-icon') {
    const icon = document.createElement('img');
    icon.className = className;
    icon.src = 'assets/icons/' + category(meal) + '.svg';
    icon.alt = '';
    icon.width = icon.height = 44;
    icon.setAttribute('aria-hidden','true');
    return icon;
  }
  root.FoodIcons = {category,element};
})(globalThis);
