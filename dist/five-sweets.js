(function (root) {
  'use strict';
  // Pack prices are public, address-independent references. Branch offers are loaded separately.
  const checkedAt = '2026-11-28';
  const rows = [
    ["Белый пористый шоколад Воздушный", "shokolad-vozdushnyy-belyy-poristyy-80g--4357764", "chocolate", 80, 20, 11999, [528,4.4,27,66], "Молоко, сыворотка, соя. Возможны следы орехов и пшеницы."],
    ["Молочный шоколад Алёнка", "shokolad-alenka-molochnyy-75g--4371953", "chocolate", 75, 20, 8499, [540,7,32,56], "Молоко, соя. Возможны следы миндаля, фундука, арахиса и пшеницы."],
    ["Горький шоколад Бабаевский «Элитный» 75%", "shokolad-babaevskiy-elitnyy-gorkiy-75-75g--4384661", "chocolate", 75, 15, 12499, [520,11,36,32], "Какао, соевый лецитин. Возможны следы арахиса, миндаля, фундука и кешью."],
    ["Медвежонок Барни с шоколадной начинкой", "pirozhnoe-medvezhonok-barni-shokolad-biskvitnoe-30--3214122", "cookies", 30, 30, 4199, [379,5,15,55], "Пшеничная мука, яйца, молоко, какао, соевый лецитин."],
    ["Вафли Яшкино «Лимон-лайм»", "vafli-yashkino-limon-laym-300g--3429181", "cookies", 300, 20, 11499, [540,4.5,31,61], "Пшеничная мука, молочная сыворотка, яйца и соя."],
    ["Печенье Юбилейное «Молочное традиционное»", "pechene-yubileynoe-molochnoe-traditsionnoe-vitamin--3472178", "cookies", 112, 25, 4199, [460,8.1,17,67], "Пшеничная мука, молоко, яйца, соевый лецитин."],
    ["Печенье Юбилейное с овсяными хлопьями", "pechene-yubileynoe-s-ovsyanymi-khlopyami-224g--4339373", "cookies", 224, 25, 7699, [460,7.8,19,65], "Пшеничная мука, овсяные хлопья, соевый лецитин, яйца."],
    ["Вафельная трубочка Lafinele с варёной сгущёнкой", "krem-desert-lafinele-s-molokom-sgushchennym-s-sakh--4341974", "cookies", 60, 30, 3699, [397,6.3,16.4,56.1], "Сгущённое молоко, лактоза, пшеничная мука, яичный меланж."],
    ["Шоколадный пудинг Чудо", "puding-chudo-shokoladnyy-3-125g--17032", "dairy", 125, 100, 5999, [106,3,3.1,16.6], "Молоко, сахар и какао."],
    ["Ванильный глазированный сырок Ростагроэкспорт", "syrok-rostagroeksport-s-aromatom-vanili-glazirovan--20615", "dairy", 45, 45, 3999, [285.5,10,11.1,36.4], "Творог, сливочное масло, какао."],
    ["Ванильный пудинг Grand Dessert", "puding-molochnyy-grand-dessert-vanil-4-7-200g--3483427", "dairy", 200, 75, 12599, [120,2.6,4.7,16.3], "Сливки, молоко, лактоза, желатин, ваниль."],
    ["Пудинг Ehrmann Grand Dessert с шоколадом и сливочным муссом", "puding-ehrmann-grand-dessert-molochnyy-shokoladnyy--3483437", "dairy", 200, 75, 11599, [130,2.7,5.2,17.6], "Молоко, сливки, сыворотка, желатин, какао."],
    ["Сырок А. Ростагрокомплекс «Суфле с ванилью» в тёмном шоколаде", "syrok-a-rostagrokompleks-sufle-s-vanilyu-v-temnom--4230654", "dairy", 40, 40, 8999, [376.9,4.5,20.9,42.7], "Творог, сгущённое молоко, сливочное масло, яйцо, соя."],
    ["Мармелад Fruit-tella «Медвежата»", "marmelad-fruittella-medvezhata-zhevatelnyy-70g--2108128", "gummies", 70, 20, 9399, [320,6,0.1,73], "Желатин, сироп из пшеницы, фруктовые соки, пчелиный воск."],
    ["Мармелад Шарлиз «Ассорти дольки»", "marmelad-sharliz-assorti-dolki-zheleynyy-300g--3210545", "gummies", 300, 25, 13499, [340,0.5,0,85], "Агар, яичный белок. Может содержать диоксид серы."],
    ["Мармелад Mix Bar со вкусом колы", "marmelad-mix-bar-zhevatelnyy-so-vkusom-koly-70g--3980249", "gummies", 70, 20, 3999, [310,5.5,0,72], "Яблочный сок, желатин, пчелиный воск, сульфиты."],
    ["Мармелад Mixbar «Весёлые мишки»", "marmelad-mixbar-veselye-mishki-zhevatelnyy-140g--4082523", "gummies", 140, 20, 6999, [310,8,0,70], "Желатин, яблочный сок, пчелиный воск."],
    ["Пломбир Коровка из Кореновки в вафельном стаканчике", "plombir-korovka-iz-korenovki-stakanchik-15-bzmzh-1--3371923", "icecream", 100, 50, 9999, [216,3,14,19], "Сливки, молоко, пшеничная мука."],
    ["Пломбир крем-брюле Коровка из Кореновки", "plombir-korovka-iz-korenovki-krem-bryule-stakanchi--3409339", "icecream", 100, 50, 10499, [216,3,14,19], "Сливки, сгущённое молоко, пшеничная мука."],
    ["Шоколадный пломбир Коровка из Кореновки", "plombir-korovka-iz-korenovki-shokoladnyy-stakanchi--3409340", "icecream", 100, 50, 10499, [222,2.5,14,21], "Сливки, какао, сгущённое молоко, пшеничная мука."],
    ["Эскимо Свитлогорье с черникой в йогуртовой глазури", "morozhenoe-svitlogore-eskimo-plombir-s-aromatom-va--4376288", "icecream", 80, 40, 11499, [327,3.2,23.2,26.3], "Молоко, соевый лецитин, черника."],
    ["Ванильная пастила Шармэль", "pastila-sharmel-vanil-221g--7662", "pastila", 221, 25, 15999, [325,0.3,0,79.5], "Яблочное пюре и порошок, яичный белок, агар."],
    ["Пастила Шарлиз с кусочками мармелада", "pastila-sharliz-s-kusochkami-marmelada-220g--3202177", "pastila", 220, 25, 15999, [340,0.5,0,84], "Яблочное пюре, агар, яичный белок, кармин."],
    ["Клюквенная пастила Шарлиз", "pastila-sharliz-so-vkusom-klyukvy-220g--3418182", "pastila", 220, 25, 13499, [340,0.5,0,84], "Яблочное пюре, агар, яичный белок. Возможны следы диоксида серы."],
    ["Пастила Красная Цена со вкусом ванили", "pastila-krasnaya-tsena-so-vkusom-vanili-180g--3955802", "pastila", 180, 25, 7499, [340,0.5,0,84], "Яблочное пюре, агар, яичный белок. Возможны следы диоксида серы."]
  ];
  const products = rows.map(([name, slug, snackKind, gramsPerPack, suggestedGrams, referencePackKop, nutrients, composition]) => ({
    id:slug.split('--').pop(), name, snackKind, gramsPerPack, suggestedGrams, referencePackKop,
    category:'Сладости', unit:'pack', kcal:nutrients[0],
    macros:{protein:nutrients[1], fat:nutrients[2], carbs:nutrients[3]},
    ingredientsText:'Из состава по карточке: ' + composition + ' Полный состав указан на упаковке.',
    nutritionCheckedAt:checkedAt, url:'https://5ka.ru/product/' + slug + '/'
  }));
  root.FiveSweets = products;
  if (typeof module === 'object' && module.exports) module.exports = products;
})(globalThis);
