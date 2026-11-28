(() => {
  'use strict';
  const host=document.getElementById('goals-page'), model=window.GoalsModel;
  const key='kuban-goals-v1';
  const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0});
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  let profile=null, entries=[], storageFailed=false;
  try {
    const raw=JSON.parse(localStorage.getItem(key));
    if (model.calculate(raw?.profile)) profile=raw.profile;
    if (Array.isArray(raw?.entries)) {
      for (const row of raw.entries) {
        const checked=model.entry(row?.date,row?.intake,row?.maintenance);
        if (checked && checked.date<=today()) entries=model.upsert(entries,checked);
      }
    }
  } catch { /* The calculator works without a stored profile. */ }
  function save() {
    try { localStorage.setItem(key,JSON.stringify({v:1,profile,entries}));storageFailed=false; }
    catch { storageFailed=true; }
  }
  const kcal=n=>number.format(Math.abs(n))+' ккал';
  const balance=n=>(n>=0 ? 'Дефицит ' : 'Профицит ')+kcal(n);
  host.innerHTML=`<div class="goals-heading"><h1 tabindex="-1">Мои цели</h1><p class="intro">Расчёт калорий и история питания</p></div>
    <section class="goals-calculator" aria-labelledby="goals-calc-title"><h2 id="goals-calc-title">Норма на день</h2>
    <form id="goals-form"><div class="goals-fields">
      <label>Пол для формулы<select name="sex" required><option value="">Выбрать</option><option value="male">Мужской</option><option value="female">Женский</option></select></label>
      <label>Возраст, лет<input name="age" type="number" min="18" max="100" inputmode="numeric" required placeholder="30"></label>
      <label>Рост, см<input name="height" type="number" min="120" max="230" step="0.1" inputmode="decimal" required placeholder="180"></label>
      <label>Вес, кг<input name="weight" type="number" min="35" max="300" step="0.1" inputmode="decimal" required placeholder="80"></label>
      <label class="goals-wide">Активность<select name="activity" required><option value="1.2">В основном сижу · 1,2</option><option value="1.375">Немного движения · 1,375</option><option value="1.55">Регулярная активность · 1,55</option><option value="1.725">Очень высокая активность · 1,725</option></select></label>
      <label class="goals-wide">Мой ориентир, ккал в день<input name="target" type="number" min="1000" max="6000" inputmode="numeric" value="1500" required></label>
    </div><div id="goals-estimate" aria-live="polite"></div><button class="primary" type="submit">Сохранить цель</button><p id="goals-save-status" class="fine" role="status"></p></form>
    <details class="goals-method"><summary>Как устроен расчёт</summary><p>Формула Миффлина — Сан Жеора оценивает расход в покое. Умножаем его на выбранный коэффициент активности. Разница с ориентиром питания — плановый дефицит. Расход приблизительный и может отличаться от реального.</p><p>Калькулятор рассчитан на взрослых от 18 лет. При беременности и грудном вскармливании нужен индивидуальный расчёт.</p><a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener noreferrer">Исследование формулы</a></details></section>
    <section class="goals-journal" aria-labelledby="goals-journal-title"><h2 id="goals-journal-title">Уже отмечено</h2><div id="goals-total" aria-live="polite"></div>
    <p class="fine">Дефицит по введённому питанию и расчётному расходу каждого дня.</p><form id="goals-log"><div class="goals-fields"><label>Дата<input name="date" type="date" min="2000-01-01" required></label><label>Съедено за день, ккал<input name="intake" type="number" min="0" max="20000" inputmode="numeric" required placeholder="Например, 1500"></label></div><p id="goals-menu" class="fine"></p><button class="secondary" type="submit">Учесть день</button><p id="goals-log-status" class="fine" role="status"></p></form>
    <ul id="goals-history"></ul><p class="fine">Данные сохраняются в этом браузере на устройстве.</p></section>`;
  const form=host.querySelector('#goals-form'),log=host.querySelector('#goals-log');
  if (profile) for (const [name,value] of Object.entries(profile)) if (form.elements[name]) form.elements[name].value=value;
  log.elements.date.value=today();log.elements.date.max=today();
  function draft() {
    return {sex:form.elements.sex.value,...Object.fromEntries(['age','height','weight','activity','target'].map(name=>[name,form.elements[name].value==='' ? null : Number(form.elements[name].value)]))};
  }
  function estimate() {
    const value=model.calculate(draft()),box=host.querySelector('#goals-estimate');box.replaceChildren();
    if (!value) { box.textContent='Заполни параметры, чтобы увидеть расчёт.';return; }
    for (const [title,amount] of [['В покое',kcal(value.resting)],['Поддержание веса',kcal(value.maintenance)],[value.deficit>=0?'Плановый дефицит':'Плановый профицит',kcal(value.deficit)]]) {
      const row=document.createElement('div'),label=document.createElement('span'),strong=document.createElement('strong');
      label.textContent=title;strong.textContent=amount;row.append(label,strong);box.append(row);
    }
  }
  function history() {
    const totals=model.total(entries);
    host.querySelector('#goals-total').textContent=entries.length ? balance(totals.deficit)+' за '+totals.days+' дн.' : 'Пока нет отмеченных дней';
    const list=host.querySelector('#goals-history');list.replaceChildren();
    for (const row of entries) {
      const li=document.createElement('li'),text=document.createElement('span'),remove=document.createElement('button');
      const date=new Date(row.date+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
      text.textContent=date+' · '+kcal(row.intake)+' · '+balance(row.maintenance-row.intake);
      remove.type='button';remove.textContent='Убрать';remove.setAttribute('aria-label','Убрать запись за '+date);
      remove.addEventListener('click',()=>{entries=entries.filter(item=>item.date!==row.date);save();history();host.querySelector('#goals-log-status').textContent=storageFailed?'Не удалось сохранить удаление в браузере.':'Запись убрана.';});
      li.append(text,remove);list.append(li);
    }
  }
  function menuInfo() {
    if (location.hash!=='#goals') return;
    const context=window.ReceiptWeekCatalog.current(),day=window.ReceiptWeekModel.evaluate(context.week).days[context.day];
    const date=new Date(context.date+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+context.day);
    host.querySelector('#goals-menu').textContent='В выбранном меню на '+date.toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'})+' — '+kcal(day.nutrients[0])+'. В дневник записывай фактически съеденное.';
  }
  form.addEventListener('input',estimate);form.addEventListener('change',estimate);
  form.addEventListener('submit',event=>{
    event.preventDefault();const next=draft();if (!model.calculate(next)) return;
    profile=next;save();host.querySelector('#goals-save-status').textContent=storageFailed?'Браузер не сохранил цель. Она доступна до закрытия вкладки.':'Цель сохранена. Расчёт меню показан отдельно.';
  });
  log.addEventListener('submit',event=>{
    event.preventDefault();const status=host.querySelector('#goals-log-status'),calculated=model.calculate(profile);
    if (!calculated) { status.textContent='Сначала заполни параметры и сохрани цель.';return; }
    const row=model.entry(log.elements.date.value,Number(log.elements.intake.value),calculated.maintenance);
    if (!row || row.date>today()) { status.textContent='Проверь дату и съеденные калории.';return; }
    entries=model.upsert(entries,row);save();history();status.textContent=storageFailed?'Запись учтена до закрытия вкладки. Браузер не сохранил её.':'День учтён. Повторная запись этой даты обновит её.';
  });
  window.addEventListener('hashchange',menuInfo);
  window.addEventListener('receipt-week-rendered',menuInfo);
  estimate();history();menuInfo();
})();
