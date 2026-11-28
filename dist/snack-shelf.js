(function(root) {
  'use strict';
  const shop = root.RetailShop || (typeof require === 'function' && require('./retail-shop'));
  const swap = root.MealSwap || (typeof require === 'function' && require('./meal-swap'));
  const treats = root.StoreTreats || (typeof require === 'function' && require('./store-treats'));
  const categories = {chocolate:'Шоколад и батончики',cookies:'Печенье',icecream:'Мороженое',salty:'Солёные снеки',other:'Другие'};
  const number = n => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
  const portionSizes = {chocolate:55,cookies:30,icecream:100,salty:25,other:40};
  function category(product) {
    if (Object.hasOwn(categories,product.snackKind)) return product.snackKind;
    return product.category === 'Снеки' || product.category === 'snacks' ? 'salty' : 'other';
  }
  function portion(product) {
    const target=portionSizes[category(product)];
    return Math.min(product.gramsPerPack || target,target);
  }
  function options(catalog,state,pantry={},extras={},previous) {
    const active=shop.current(state);
    if (!active || catalog?.store!==active.store || String(catalog.branch)!==active.branch) return [];
    const products=treats.products(catalog);
    if (previous && previous.store===active.store && String(previous.branch)===active.branch &&
        !products.some(p=>p.id===previous.id)) products.push(treats.reconcile({product:previous},state,products));
    const result=[];
    for (const p of products) {
      if (treats.kind(p)!=='dessert' || !swap.fullNutrition(p) || swap.restrictions(p,state).conflicts.length) continue;
      const home=Math.max(0,Number(pantry['ready:'+p.id]) || 0);
      const reserve=(extras[p.id] || 0)*(p.unit==='pack' ? p.gramsPerPack || 0 : 1);
      // An unknown branch offer can only supply a portion from recorded home stock.
      const canBuy=!p.chainOnly && (p.available===true || p.manual && p.readyConfirmed) && shop.usable(p) &&
        !shop.stockIssue(p,0.1,{},reserve);
      if (!canBuy && home<0.1) continue;
      const kind=category(p), grams=Math.min(portion(p),canBuy ? Infinity : home);
      const unitGrams=p.unit==='kg' ? p.stepGrams : p.gramsPerPack;
      const price=canBuy ? shop.purchase(p,unitGrams,0,shop.pricing(state)).unitPriceKop : null;
      result.push({product:p,kind,grams,priceKop:price,homeOnly:!canBuy,kcal:treats.dose(p,grams).kcal});
    }
    const preferred=state.includeSnacks ? state.snackKinds || [] : [];
    const favorites=new Set(treats.selected(state).map(row=>row?.product?.id));
    return result.sort((a,b)=> Number(preferred.includes(b.kind))-Number(preferred.includes(a.kind)) ||
      Number(a.homeOnly)-Number(b.homeOnly) || Object.keys(categories).indexOf(a.kind)-Object.keys(categories).indexOf(b.kind) ||
      Number(favorites.has(b.product.id))-Number(favorites.has(a.product.id)) ||
      (a.priceKop ?? 0)-(b.priceKop ?? 0) ||
      a.product.name.localeCompare(b.product.name,'ru'));
  }
  function browse(items,kind,query) {
    const matches=items.filter(item=>(kind==='all' || item.kind===kind) && treats.matches(item.product,query));
    if(kind!=='all') return matches;
    // Interleave the categories so one popular category cannot fill the first page.
    const groups=new Map();
    for (const item of matches) {
      if (!groups.has(item.kind)) groups.set(item.kind,[]);
      groups.get(item.kind).push(item);
    }
    const sorted=[];
    for(let i=0; sorted.length<matches.length; i++) for (const group of groups.values()) if (group[i]) sorted.push(group[i]);
    return sorted;
  }
  function element(tag,cls,text) {
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(text) node.textContent=text;
    return node;
  }
  function photo(item) {
    const box=element('span','snack-photo'), img=element('img'), caption=element('small','snack-photo-caption');
    const p=item.product;
    img.width=84; img.height=84; img.loading='lazy'; img.decoding='async'; img.referrerPolicy='no-referrer';
    function illustration() {
      img.onerror=null;
      if (item.kind==='other') { box.replaceChildren(element('small','','Без фото')); return; }
      img.src='assets/snacks/'+item.kind+'.webp';
      img.alt=''; caption.textContent='Пример категории';
    }
    box.append(img,caption);
    if (p.store==='magnit' && /^https:\/\/images-foodtech\.magnit\.ru\//.test(p.imageUrl)) {
      img.alt='Упаковка товара «'+p.name+'»'; img.onerror=illustration; img.src=p.imageUrl;
    } else illustration();
    return box;
  }
  function card(item) {
    const p=item.product, btn=element('button','snack-product'), words=element('span','snack-product-text');
    btn.type='button'; btn.dataset.snackSku=p.id;
    const unit=p.unit==='kg'?'кг':number(p.gramsPerPack || item.grams)+' г';
    const price=item.homeOnly ? 'Из домашних запасов' : (p.manual?'Своя цена · ':'')+number(item.priceKop/100)+' ₽ / '+unit;
    words.append(element('strong','',p.name),element('span','snack-product-price',price),
      element('small','','Порция '+number(item.grams)+' г · '+number(item.kcal)+' ккал'));
    btn.append(photo(item),words);
    return btn;
  }
  function mount(host,items,{selectedId='',choose,autoSelect=false,query=''}={}) {
    const filters=element('div','snack-categories'), grid=element('div','snack-products'), status=element('p','fine');
    const more=element('button','result-edit-link','Ещё варианты');
    more.type='button'; status.setAttribute('role','status');
    filters.setAttribute('role','group'); filters.setAttribute('aria-label','Категории перекусов');
    let kind='all', limit=4, selected=selectedId;
    function draw(focusFirstNew=false) {
      const rows=browse(items,kind,query), count=grid.children.length;
      if(autoSelect && !rows.some(item=>item.product.id===selected)) {
        selected=rows[0]?.product.id || ''; choose(rows[0] || null,false);
      }
      const shown=rows.slice(0,limit);
      const selectedRow=rows.find(r=>r.product.id===selected);
      if (selectedRow && !shown.includes(selectedRow)) {
        const slot=shown.findLastIndex(r=>r.kind===selectedRow.kind);
        shown[slot>=0 ? slot : shown.length-1]=selectedRow;
      }
      grid.replaceChildren(...shown.map(item=>{
        const btn=card(item); btn.setAttribute('aria-pressed',String(item.product.id===selected));
        btn.onclick=()=>{
          selected=item.product.id;
          for(const sibling of grid.children) sibling.setAttribute('aria-pressed',String(sibling===btn));
          choose(item,true);
        };
        return btn;
      }));
      more.hidden=rows.length<=limit;
      status.hidden=!!rows.length;
      status.textContent=items.length ? 'По запросу ничего не найдено.' :
        'В этом филиале нет подходящих перекусов с подтверждённым наличием, ценой и КБЖУ.';
      if(focusFirstNew) grid.children[count]?.focus();
    }
    for(const key of ['all',...new Set(items.map(r=>r.kind))]) {
      const tab=element('button','',categories[key] || 'Все'); tab.type='button';
      tab.dataset.snackCategory=key; tab.setAttribute('aria-pressed',String(key===kind));
      tab.onclick=()=>{
        kind=key; limit=4;
        for(const b of filters.children) b.setAttribute('aria-pressed',String(b===tab));
        draw();
      };
      filters.append(tab);
    }
    more.onclick=()=>{limit+=4; draw(true);};
    filters.hidden=!items.length; host.replaceChildren(filters,grid,status,more);
    draw();
    return {search(value){query=value;limit=4;draw();}};
  }
  const api={options,browse,mount,portion};
  root.SnackShelf=api;
  if (typeof module!=='undefined' && module.exports) module.exports=api;
})(globalThis);
