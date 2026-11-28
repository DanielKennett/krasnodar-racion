(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoCookWeek = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const recipes = {};
  function serving(id, name, slot, grams, minutes, method) {
    recipes[id] = {name, slot, grams, minutes, method, tool: 'Без нагрева', coldReady: true};
  }

  serving('cold-sausage-bean-plate', 'Куриные сосиски с фасолевым кремом и огурцом', 'dinner',
    {readySausageChicken: 150, whiteBeanCan: 175, curd: 30, cucumber: 45}, 3,
    'Разомните белую фасоль с её заливкой, вмешайте творог. Выложите крем в миску. Нарежьте готовые варёные сосиски и огурец брусочками и подайте с кремом.');
  serving('cold-herring-apple', 'Сельдь с яблоком, белой фасолью и луком', 'lunch',
    {herringCan: 185, whiteBeanCan: 165, apple: 70, onion: 20}, 5,
    'Нашинкуйте лук тонкими полукольцами, яблоко нарежьте мелкими ломтиками. Смешайте с фасолью и её заливкой. Сверху разложите сельдь, добавив причитающуюся порции долю рыбного сока и масла.');
  serving('cold-herring-pea', 'Сельдь с зелёным горошком и луком', 'lunch',
    {herringCan: 135, greenPeaCan: 205, onion: 15}, 3,
    'Тонко нашинкуйте лук, добавьте горошек с его долей заливки. Сверху положите рыбу вместе с соком и маслом. Перед едой слегка перемешайте.');
  serving('cold-salmon-bean-pate', 'Рыбно-фасолевый паштет с батоном', 'dinner',
    {pinkSalmonCan: 240, whiteBeanCan: 185, bread: 25}, 4,
    'Разомните белую фасоль в её заливке. Добавьте горбушу и сок из банки, смешайте вилкой, сохранив кусочки рыбы. Подайте паштет в миске, к нему — нарезанный хлеб.');
  serving('cold-banana-cup', 'Банановый творог в стакане', 'breakfast',
    {curd: 230, banana: 60}, 3,
    'Разомните банан и часть творога. Чередуйте банановую смесь с оставшимся творогом, чтобы получились светлые и фруктовые слои.');
  serving('cold-salmon-pea-soup', 'Холодный суп с горбушей, огурцом и горошком', 'dinner',
    {pinkSalmonCan: 240, cucumber: 40, greenPeaCan: 195, curd: 25}, 5,
    'В глубокой миске размешайте творог с соком горбуши и заливкой от порции горошка. Добавьте рубленый огурец, горошек и крупно разобранную горбушу. Долейте холодной питьевой воды до желаемой густоты.');

  serving('cold-breakfast-ham-curd', 'Батон с ветчиной и творожной пастой', 'breakfast',
    {bread: 35, curd: 150, turkeyHam: 80}, 3,
    'Намажьте ломтики батона размятым творогом. Ветчину нарежьте и выложите сверху, остаток творога подайте рядом.');
  serving('cold-breakfast-herring', 'Бутерброды с сельдью и луком', 'breakfast',
    {bread: 55, herringCan: 115, onion: 10, curd: 65}, 4,
    'Разомните творог с рыбным соком из порции. Намажьте хлеб, разложите кусочки сельди с её маслом и мелко порезанный лук.');
  serving('cold-breakfast-cheap-curd', 'Обезжиренный творог с яблоком и бананом', 'breakfast',
    {budgetCurd: 250, apple: 65, banana: 40}, 3,
    'Разомните банан со спелым яблоком, натёртым вместе с соком. Смешайте с творогом.');
  serving('cold-lunch-salmon-bread', 'Горбуша с творожной намазкой и луком на хлебе', 'lunch',
    {pinkSalmonCan: 240, bread: 45, onion: 10, curd: 40}, 4,
    'Смешайте творог с рубленым луком и соком из банки. Разложите на батоне, положите сверху часть рыбы. Остальную горбушу подайте рядом и соберите намазкой её сок.');
  serving('cold-lunch-village', 'Салат «Деревенский» с ломтиками куриного рулета', 'lunch',
    {villageSalad: 200, chickenRoll: 100, cucumber: 80}, 2,
    'Переложите салат с курицей и фасолью из упаковки в тарелку. Подайте с готовым куриным рулетом и ломтиками свежего огурца.');
  serving('cold-lunch-ham-apple', 'Салат из индейки, яблока и фасоли', 'lunch',
    {turkeyHam: 190, whiteBeanCan: 160, apple: 55, onion: 10}, 4,
    'Нарежьте ветчину и яблоко небольшими брусочками. Смешайте фасоль с её заливкой и мелким луком, добавьте нарезанные продукты.');
  serving('cold-dinner-sausage-sandwich', 'Сэндвич с куриными сосисками и творожным кремом', 'dinner',
    {readySausageChicken: 150, curd: 80, bread: 50}, 3,
    'Разрежьте готовые варёные сосиски вдоль. Намажьте хлеб размятым творогом и уложите сосиски срезом вниз.');
  serving('cold-dinner-turkey-sausage', 'Сосиски из индейки с красной фасолью и огурцом', 'dinner',
    {readySausageTurkey: 150, redBeanCan: 155, cucumber: 75}, 3,
    'Нарежьте готовые сосиски из индейки и огурец. Разомните часть фасоли с заливкой и распределите по тарелке, сверху разложите оставшиеся бобы, сосиски и огурец.');
  serving('cold-dinner-tuna-pate', 'Тунец с морковью и творожным кремом', 'dinner',
    {tunaCan: 185, curd: 75, carrot: 65, bread: 30}, 4,
    'Смешайте тунца с его соком и размятым творогом. Натрите морковь и добавьте в крем. Подавайте в миске с ломтиками хлеба.');
  serving('cold-snack-ham-rolls', 'Рулетики из индейки с творогом', 'snack',
    {turkeyHam: 80, curd: 150, bread: 30}, 3,
    'Разложите творог по тонким ломтикам ветчины и сверните рулетики. Оставшийся творог намажьте на хлеб.');
  serving('cold-snack-banana-snickers', 'Банан со Snickers и творогом', 'snack',
    {leanCurd: 180, snickers: 25, banana: 35}, 3,
    'Разомните половину банана в твороге, остальное нарежьте кружочками. Украсьте кружочками и мелко порубленным батончиком.');
  serving('cold-snack-budget-carrot', 'Яблочно-морковный десерт с мягким творогом', 'snack',
    {budgetCurd: 265, apple: 65, carrot: 30}, 3,
    'Натрите яблоко и морковь на мелкой тёрке, соедините с творогом. Часть стружки оставьте для подачи.');

  serving('cold-week-apple-curd', 'Яблоко с творогом', 'breakfast',
    {partnerLeanCurd: 210, apple: 70}, 4,
    'Натрите яблоко над миской и перемешайте с творогом. Несколько долек положите сверху.');
  serving('cold-week-tuna-crab', 'Крабовый салат с тунцом и хрустящими овощами', 'lunch',
    {naturalTunaCan: 185, salad: 90, cucumber: 20, bread: 30, carrot: 30}, 5,
    'Вмешайте в половину крабового салата тунца с его соком, морковную стружку и нарезанный огурец. Подайте с хлебом. Вторую половину салата сразу закройте и уберите в холодильник на завтра.');
  serving('cold-week-iwashi-bean-cream', 'Иваси на креме из белой фасоли', 'dinner',
    {iwashiCan: 125, whiteBeanCan: 90, onion: 15, carrot: 20}, 4,
    'Разомните часть фасоли с её заливкой. Добавьте целые бобы, тёртую морковь и рубленый лук. Сверху разложите иваси вместе с положенной порции долей сока из банки.');
  serving('cold-week-ham-sandwich', 'Бутерброды с индейкой и творожной пастой', 'snack',
    {partnerLeanCurd: 160, bread: 40, turkeyHam: 115}, 3,
    'Намажьте батон творогом. Ветчину нарежьте и сложите гармошкой на хлебе. Остальную пасту подайте рядом.');
  serving('cold-week-apple-boats', 'Яблочные лодочки с творогом', 'breakfast',
    {partnerLeanCurd: 210, apple: 35}, 3,
    'Нарежьте яблоко дольками. Положите немного творога на дольки, остаток подайте в миске.');
  serving('cold-week-sausages-crab', 'Куриные сосиски с крабовым салатом и фасолевым дипом', 'lunch',
    {readySausageChicken: 150, whiteBeanCan: 120, carrot: 40, salad: 90}, 4,
    'Разомните фасоль с её заливкой. Варёные сосиски нарежьте поперёк, морковь — палочками. Подайте с дипом и второй половиной крабового салата.');
  serving('cold-week-fish-plate', 'Рыбная тарелка с иваси и килькой в томате', 'dinner',
    {iwashiCan: 120, budgetSpratCan: 150, bread: 30, partnerLeanCurd: 45, cucumber: 40}, 4,
    'Разомните творог с ложкой сока иваси, намажьте на хлеб. Рядом разложите ломтики огурца, иваси с оставшимся соком и кильку в томатном соусе.');
  serving('cold-week-curd-dip', 'Огуречный дип с морковными палочками', 'snack',
    {partnerLeanCurd: 160, cucumber: 20, carrot: 40}, 4,
    'Натрите огурец, смешайте вместе с соком с творогом. Морковь нарежьте палочками и подайте с дипом.');
  serving('cold-week-sprat-toast', 'Бутерброды с килькой в томате', 'breakfast',
    {budgetSpratCan: 90, bread: 40, partnerLeanCurd: 65, cucumber: 15, carrot: 20}, 4,
    'Намажьте хлеб творогом и разложите сверху кильку с томатным соусом. Подайте с кусочками огурца и морковными палочками.');
  serving('cold-week-salmon-salad', 'Горбуша с белой фасолью и луком', 'lunch',
    {pinkSalmonCan: 240, whiteBeanCan: 100, onion: 15, bread: 25}, 4,
    'Смешайте фасоль с её заливкой и мелко нарезанным луком. Добавьте крупные хлопья горбуши с рыбным соком. Подайте с хлебом.');
  serving('cold-week-ham-rolls', 'Рулетики из индейки с фасолевой начинкой', 'dinner',
    {turkeyHam: 180, partnerLeanCurd: 70, carrot: 25, whiteBeanCan: 50, bread: 15}, 5,
    'Разотрите бобы с заливкой и творогом. Распределите начинку по ломтикам ветчины и сверните. Оставшийся крем намажьте на хлеб. Морковь нарежьте соломкой.');
  serving('cold-week-apple-cubes', 'Творог с яблочными кубиками', 'snack',
    {partnerLeanCurd: 245, apple: 45}, 3,
    'Нарежьте яблоко кубиками и вмешайте часть в творог. Остаток яблока выложите сверху.');
  serving('cold-week-vegetable-curd', 'Несладкий творог с огурцом и морковью', 'breakfast',
    {partnerLeanCurd: 155, carrot: 25, cucumber: 25}, 3,
    'Натрите огурец и размешайте с творогом, сохранив огуречный сок. Морковь тонко нарежьте и подайте рядом.');
  serving('cold-week-iwashi-beans', 'Салат из иваси и фасоли с луком', 'lunch',
    {iwashiCan: 245, onion: 5, whiteBeanCan: 130}, 4,
    'Тонко нарежьте лук, соедините с фасолью и её заливкой. Разломите рыбу вилкой, добавьте к бобам вместе с рыбным соком и слегка перемешайте.');
  serving('cold-week-sprat-cucumber', 'Килька в томате с хлебом и огурцом', 'dinner',
    {budgetSpratCan: 185, bread: 35, cucumber: 30}, 2,
    'Выложите кильку вместе с томатным соусом в глубокую тарелку. Подавайте с огуречными брусочками и ломтиками хлеба.');
  serving('cold-week-turkey-cones', 'Ломтики индейки с творожной начинкой', 'snack',
    {partnerLeanCurd: 240, turkeyHam: 100}, 3,
    'Сверните ломтики ветчины конусами. Наполните их творогом чайной ложкой, остаток творога подайте рядом.');
  serving('cold-week-carrot-curd', 'Морковно-яблочный творог', 'breakfast',
    {partnerLeanCurd: 150, apple: 35, carrot: 35}, 4,
    'Натрите морковь и яблоко на тёрке разной крупности. Смешайте с творогом и выделившимся соком.');
  serving('cold-week-sprat-peas', 'Килька в томате с зелёным горошком', 'lunch',
    {budgetSpratCan: 230, economyPeaCan: 200, onion: 5}, 3,
    'Тонко нашинкуйте лук и соедините с горошком и его долей заливки. Сверху выложите кильку вместе с томатным соусом.');
  serving('cold-week-salmon-pate', 'Открытые сэндвичи с паштетом из горбуши', 'dinner',
    {pinkSalmonCan: 240, bread: 50, partnerLeanCurd: 30}, 4,
    'Разберите горбушу вилкой. Размешайте в твороге часть рыбы с её соком и намажьте хлеб. Положите сверху оставшиеся кусочки горбуши.');
  serving('cold-week-snickers-cream', 'Творожный крем с кусочками Snickers', 'snack',
    {partnerLeanCurd: 235, snickers: 25}, 3,
    'Взбейте творог вилкой. При желании добавьте ложку питьевой воды. Нарежьте отмеренную часть батончика и посыпьте крем.');
  serving('cold-week-sprat-curd', 'Килька с творожной намазкой на хлебе', 'breakfast',
    {partnerLeanCurd: 135, budgetSpratCan: 80, bread: 45}, 3,
    'Покройте хлеб частью творога. Добавьте кусочки кильки с томатным соусом. Оставшийся творог подайте в миске.');
  serving('cold-week-tuna-peas', 'Тунец с горошком и свежим огурцом', 'lunch',
    {naturalTunaCan: 185, economyPeaCan: 200, cucumber: 25}, 4,
    'Нарежьте огурец кубиками. Добавьте горошек с его заливкой и тунца с соком из банки. Смешайте и подавайте.');
  serving('cold-week-sprat-beans', 'Белая фасоль с килькой в томате и морковью', 'dinner',
    {budgetSpratCan: 225, whiteBeanCan: 140, carrot: 35}, 4,
    'Натрите морковь. Перемешайте с фасолью и её заливкой, добавьте кильку с томатным соусом. Разомните немного фасоли, чтобы соус был гуще.');
  serving('cold-week-apple-layers', 'Яблочно-творожные слои', 'snack',
    {partnerLeanCurd: 250, apple: 40}, 3,
    'Натрите яблоко без сердцевины. Чередуйте слои творога и яблочного пюре в стакане.');
  serving('cold-week-apple-toast', 'Бутерброд с творогом и яблоком', 'breakfast',
    {partnerLeanCurd: 175, apple: 35, bread: 30}, 3,
    'Размешайте творог вилкой. Намажьте хлеб, сверху разложите тонкие яблочные дольки. Оставшийся творог подайте отдельно.');
  serving('cold-week-iwashi-carrots', 'Иваси с морковным салатом и фасолью', 'lunch',
    {iwashiCan: 245, whiteBeanCan: 80, carrot: 65}, 4,
    'Натрите морковь, смешайте с белой фасолью и её заливкой. Рядом выложите иваси, заправьте овощи соком из рыбной банки.');
  serving('cold-week-tuna-toast', 'Сэндвич с тунцом и огуречной намазкой', 'dinner',
    {naturalTunaCan: 185, cucumber: 25, partnerLeanCurd: 20, bread: 30}, 4,
    'Натрите огурец, вмешайте в творог вместе с соком. Добавьте немного тунца с рыбным соком, намажьте на хлеб. Остальную рыбу подайте рядом.');
  serving('cold-week-snickers-cup', 'Творог с шоколадно-арахисовой крошкой', 'snack',
    {partnerLeanCurd: 145, snickers: 25.5}, 3,
    'Мелко порубите отмеренную часть Snickers. Чередуйте крошку и творог в стакане, оставляя сверху несколько кусочков батончика.');

  serving('cold-alt-onion-toast', 'Хлеб с творожной намазкой и луком', 'breakfast',
    {partnerLeanCurd: 210, bread: 10, onion: 5}, 4,
    'Мелко нарежьте лук и разотрите с творогом. Намажьте на хлеб, оставшуюся пасту подайте рядом.');
  serving('cold-alt-sprat-curd', 'Килька на творожно-луковой намазке', 'lunch',
    {budgetSpratCan: 185, partnerLeanCurd: 180, onion: 5}, 4,
    'Разотрите творог с измельчённым луком. Сверху разложите кильку, полейте порцией томатного соуса из банки.');
  serving('cold-crab-sprat-lunch', 'Крабовый салат с килькой и творожной закуской', 'lunch',
    {salad:90, budgetSpratCan:120, partnerLeanCurd:120}, 3,
    'Положите крабовый салат на тарелку. Разомните творог вилкой и подайте отдельно с килькой и её томатным соусом.');
  serving('cold-alt-carrot-dip', 'Морковные палочки с творожным дипом', 'snack',
    {partnerLeanCurd: 160, carrot: 25}, 4,
    'Натрите часть моркови и вмешайте в творог. Оставшуюся морковь нарежьте палочками и подайте с дипом.');
  serving('cold-alt-sweet-toast', 'Сэндвич с яблочно-творожной пастой', 'snack',
    {partnerLeanCurd: 250, bread: 10, apple: 25}, 4,
    'Натрите яблоко, разотрите с частью творога и намажьте на хлеб. Оставшийся творог подайте рядом.');
  serving('cold-alt-sprat-toast', 'Бутерброды с килькой и луком', 'dinner',
    {budgetSpratCan: 185, bread: 35, onion: 5}, 4,
    'Намажьте хлеб размятой килькой в томате. Сверху разложите целые рыбки и тонко нарезанный лук.');
  serving('cold-alt-fish-curd-iwashiCan', 'Паштет из иваси с творогом и луком', 'dinner',
    {iwashiCan: 145, partnerLeanCurd: 180, onion: 5}, 4,
    'Измельчите лук, смешайте с творогом и ложкой рыбного сока. Разомните рыбу в креме, понемногу добавляя оставшийся сок из порции.');
  serving('cold-alt-fish-bean-iwashiCan', 'Паштет из иваси и белой фасоли', 'dinner',
    {iwashiCan: 125, whiteBeanCan: 60, onion: 5}, 4,
    'Разомните рыбу и бобы вилкой. Понемногу добавляйте рыбный сок и фасолевую заливку. Перемешайте с мелко нарезанным луком.');
  serving('cold-alt-fish-curd-naturalTunaCan', 'Паштет из тунца с творогом и луком', 'dinner',
    {naturalTunaCan: 175, partnerLeanCurd: 20, onion: 5}, 4,
    'Измельчите лук, смешайте с творогом и ложкой рыбного сока. Разомните рыбу в креме, понемногу добавляя оставшийся сок из порции.');
  serving('cold-alt-tomato-soup', 'Холодный томатный суп с килькой и горошком', 'lunch',
    {budgetSpratCan: 230, economyPeaCan: 200, onion: 5}, 4,
    'Разомните несколько рыбок в томатном соусе. Добавьте горошек с заливкой, остальную рыбу и рубленый лук. Долейте немного питьевой воды до желаемой густоты.');
  serving('cold-alt-savory-ham', 'Творожный салат с индейкой и луком', 'snack',
    {partnerLeanCurd: 160, turkeyHam: 110, bread: 15, onion: 10, carrot: 10}, 4,
    'Мелко нарежьте ветчину и лук, натрите морковь. Вмешайте овощи и ветчину в творог. Подавайте с небольшим ломтиком хлеба.');
  serving('cold-alt-two-fish-soup', 'Холодный рыбный суп с томатным соусом', 'dinner',
    {iwashiCan: 120, budgetSpratCan: 150, bread: 30, partnerLeanCurd: 45, cucumber: 35, onion: 10}, 4,
    'Разомните творог с соком иваси, соусом кильки и холодной питьевой водой. Добавьте рыбу, огурец и мелко нарезанный лук. Подавайте с хлебом.');
  serving('cold-alt-turkey-slaw', 'Салат из индейки с морковью и фасолевой заправкой', 'dinner',
    {turkeyHam: 180, partnerLeanCurd: 70, carrot: 25, whiteBeanCan: 40, onion: 10}, 4,
    'Нарежьте индейку и морковь соломкой. Разомните фасоль с заливкой, творогом и рубленым луком. Заправьте салат.');
  serving('cold-alt-cucumber-soup', 'Холодный огуречный суп с творогом', 'breakfast',
    {partnerLeanCurd: 155, cucumber: 25, onion: 5}, 4,
    'Мелко натрите огурец, порубите лук. Добавьте творог и взбейте вилкой с холодной питьевой водой до консистенции супа.');
  serving('cold-alt-bean-sprat-plate', 'Килька с фасолево-творожным паштетом', 'lunch',
    {budgetSpratCan: 165, partnerLeanCurd: 180, whiteBeanCan: 130}, 4,
    'Разомните фасоль вместе с заливкой и творогом. Подайте солёно-кислую кильку в томатном соусе рядом с мягким паштетом.');
  serving('cold-alt-turkey-soup', 'Холодный суп с индейкой и луком', 'snack',
    {partnerLeanCurd: 234, turkeyHam: 105, onion: 5}, 4,
    'Разотрите творог с холодной питьевой водой до желаемой густоты. Добавьте ветчину, нарезанную мелкими кубиками, и тонко нашинкованный лук.');
  serving('cold-alt-curd-bites', 'Творожные шарики с арахисом и шоколадом', 'snack',
    {partnerLeanCurd: 235, snickers: 25}, 4,
    'Охлаждённый батончик мелко порубите. Разомните творог, вмешайте половину крошки и скатайте небольшие шарики. Обваляйте в оставшейся крошке и сразу подавайте.');
  serving('cold-alt-sprat-filling', 'Творожно-рыбный крем с хлебными полосками', 'breakfast',
    {partnerLeanCurd: 135, budgetSpratCan: 80, bread: 40, onion: 10}, 4,
    'Разомните кильку в её томатном соусе с творогом. Добавьте мелко рубленный лук и подайте в миске с полосками свежего хлеба.');
  serving('cold-alt-tuna-pea-spread', 'Тартинки с тунцом и пастой из горошка', 'lunch',
    {naturalTunaCan: 185, economyPeaCan: 200, bread: 10, onion: 10}, 4,
    'Разомните горошек с его заливкой и рубленым луком. Выложите часть пасты на хлеб, добавьте тунца с соком. Оставшиеся горошек и рыбу подайте рядом.');
  serving('cold-alt-tomato-dip', 'Томатно-фасолевый дип с килькой и хлебом', 'dinner',
    {budgetSpratCan: 225, whiteBeanCan: 140, bread: 10, onion: 10}, 4,
    'Разотрите белую фасоль с заливкой и томатным соусом из банки кильки. Добавьте рубленый лук. Уложите рыбки сверху, к дипу подайте хлеб.');

  const cold = [
    ['cold-week-apple-curd', 'cold-week-tuna-crab', 'cold-week-iwashi-bean-cream', 'cold-week-ham-sandwich'],
    ['cold-week-apple-boats', 'cold-week-sausages-crab', 'cold-week-fish-plate', 'cold-week-curd-dip'],
    ['cold-week-sprat-toast', 'cold-week-salmon-salad', 'cold-week-ham-rolls', 'cold-week-apple-cubes'],
    ['cold-week-vegetable-curd', 'cold-week-iwashi-beans', 'cold-week-sprat-cucumber', 'cold-week-turkey-cones'],
    ['cold-week-carrot-curd', 'cold-week-sprat-peas', 'cold-week-salmon-pate', 'cold-week-snickers-cream'],
    ['cold-week-sprat-curd', 'cold-week-tuna-peas', 'cold-week-sprat-beans', 'cold-week-apple-layers'],
    ['cold-week-apple-toast', 'cold-week-iwashi-carrots', 'cold-week-tuna-toast', 'cold-week-snickers-cup']
  ];
  const coldRotation = {
    slots:[
      ['cold-breakfast-cheap-curd', 'cold-crab-sprat-lunch', 'cold-alt-fish-curd-iwashiCan', 'cold-alt-curd-bites'],
      ['cold-banana-cup', 'cold-alt-sprat-curd', 'cold-alt-tomato-dip', 'cold-alt-turkey-soup'],
      ['cold-alt-cucumber-soup', 'cold-herring-apple', 'cold-alt-two-fish-soup', 'cold-snack-budget-carrot'],
      ['cold-alt-onion-toast', 'cold-alt-tomato-soup', 'cold-alt-fish-curd-naturalTunaCan', 'cold-snack-ham-rolls'],
      ['cold-breakfast-ham-curd', 'cold-alt-bean-sprat-plate', 'cold-alt-fish-bean-iwashiCan', 'cold-alt-carrot-dip'],
      ['cold-alt-sprat-filling', 'cold-lunch-ham-apple', 'cold-alt-sprat-toast', 'cold-alt-sweet-toast'],
      ['cold-breakfast-herring', 'cold-alt-tuna-pea-spread', 'cold-alt-turkey-slaw', 'cold-alt-savory-ham']
    ],
    adjustments:{
      '0.0':{budgetCurd:100},
      '0.2':{iwashiCan:165},
      '1.0':{curd:185},
      '1.2':{budgetSpratCan:160},
      '1.3':{partnerLeanCurd:235},
      '2.0':{partnerLeanCurd:285},
      '2.1':{herringCan:120},
      '2.2':{budgetSpratCan:115},
      '2.3':{budgetCurd:260},
      '3.0':{partnerLeanCurd:110},
      '3.2':{naturalTunaCan:320},
      '3.3':{curd:140},
      '4.2':{iwashiCan:180},
      '5.0':{partnerLeanCurd:210},
      '5.1':{turkeyHam:230},
      '5.2':{budgetSpratCan:135},
      '5.3':{partnerLeanCurd:330}
    }
  };

  const coldLighterBasket = {
    slots:[
      ['cold-alt-onion-toast', 'cold-week-salmon-salad', 'cold-week-iwashi-bean-cream', 'cold-alt-carrot-dip'],
      ['cold-week-carrot-curd', 'cold-week-iwashi-beans', 'cold-alt-fish-bean-iwashiCan', 'cold-alt-savory-ham'],
      ['cold-week-apple-curd', 'cold-week-sprat-peas', 'cold-alt-fish-curd-naturalTunaCan', 'cold-week-ham-sandwich'],
      ['cold-week-apple-toast', 'cold-week-iwashi-carrots', 'cold-week-salmon-pate', 'cold-week-snickers-cup'],
      ['cold-week-sprat-toast', 'cold-week-tuna-crab', 'cold-alt-two-fish-soup', 'cold-alt-curd-bites'],
      ['cold-alt-cucumber-soup', 'cold-crab-sprat-lunch', 'cold-week-fish-plate', 'cold-week-turkey-cones'],
      ['cold-breakfast-herring', 'cold-alt-sprat-curd', 'cold-alt-fish-curd-iwashiCan', 'cold-week-apple-cubes']
    ],
    adjustments:{
      '0.0':{partnerLeanCurd:85},
      '0.1':{onion:25, bread:65},
      '0.2':{iwashiCan:325},
      '0.3':{partnerLeanCurd:65},
      '1.0':{partnerLeanCurd:80, apple:15, carrot:15},
      '1.1':{iwashiCan:330, whiteBeanCan:55},
      '1.2':{iwashiCan:275, whiteBeanCan:30},
      '1.3':{partnerLeanCurd:65, turkeyHam:60, bread:10},
      '2.0':{partnerLeanCurd:85, apple:35},
      '2.1':{budgetSpratCan:330, economyPeaCan:395},
      '2.2':{naturalTunaCan:235},
      '2.3':{partnerLeanCurd:65, bread:35, turkeyHam:255},
      '3.0':{partnerLeanCurd:70, apple:15},
      '3.1':{iwashiCan:330, whiteBeanCan:85, carrot:55},
      '3.2':{bread:20},
      '3.3':{partnerLeanCurd:80},
      '4.0':{bread:20},
      '4.1':{naturalTunaCan:320, bread:15, carrot:25},
      '4.2':{iwashiCan:105, budgetSpratCan:85, bread:15},
      '4.3':{partnerLeanCurd:95},
      '5.0':{cucumber:10},
      '5.2':{iwashiCan:235, budgetSpratCan:60, bread:15, cucumber:20},
      '5.3':{partnerLeanCurd:125, turkeyHam:85},
      '6.0':{bread:25, herringCan:245, curd:165},
      '6.1':{budgetSpratCan:85, partnerLeanCurd:150},
      '6.2':{iwashiCan:115, partnerLeanCurd:75},
      '6.3':{partnerLeanCurd:100, apple:20}
    }
  };

  const coldLighterRotation = {
    slots:[
      ['cold-banana-cup', 'cold-week-tuna-peas', 'cold-week-sprat-beans', 'cold-alt-turkey-soup'],
      ['cold-alt-sprat-filling', 'cold-alt-bean-sprat-plate', 'cold-salmon-bean-pate', 'cold-week-apple-layers'],
      ['cold-breakfast-cheap-curd', 'cold-crab-salad-pack', 'cold-week-tuna-toast', 'cold-snack-budget-carrot'],
      ['cold-week-sprat-curd', 'cold-alt-tuna-pea-spread', 'cold-alt-turkey-slaw', 'cold-week-snickers-cream'],
      ['cold-week-apple-boats', 'cold-lunch-salmon-bread', 'cold-alt-tomato-dip', 'cold-week-curd-dip'],
      ['cold-breakfast-ham-curd', 'cold-alt-tomato-soup', 'cold-week-sprat-cucumber', 'cold-alt-sweet-toast'],
      ['cold-week-vegetable-curd', 'cold-lunch-ham-apple', 'cold-alt-sprat-toast', 'cold-snack-ham-rolls']
    ],
    adjustments:{
      '0.0':{curd:100, banana:65},
      '0.1':{naturalTunaCan:125, economyPeaCan:80},
      '0.2':{budgetSpratCan:330},
      '0.3':{partnerLeanCurd:325},
      '1.1':{partnerLeanCurd:135},
      '1.2':{whiteBeanCan:110, bread:15},
      '1.3':{partnerLeanCurd:100},
      '2.2':{naturalTunaCan:330, partnerLeanCurd:30, bread:55},
      '2.3':{budgetCurd:290},
      '3.1':{naturalTunaCan:100, economyPeaCan:120},
      '3.2':{turkeyHam:75, partnerLeanCurd:140},
      '3.3':{partnerLeanCurd:330},
      '4.2':{budgetSpratCan:235},
      '5.0':{curd:300, turkeyHam:105},
      '5.1':{budgetSpratCan:125},
      '5.2':{bread:15},
      '5.3':{partnerLeanCurd:330},
      '6.0':{partnerLeanCurd:310},
      '6.1':{turkeyHam:380, apple:30},
      '6.2':{budgetSpratCan:180},
      '6.3':{turkeyHam:125, curd:100}
    }
  };
  return {recipes, cold, coldRotations:[coldRotation, coldLighterBasket, coldLighterRotation]};
});
