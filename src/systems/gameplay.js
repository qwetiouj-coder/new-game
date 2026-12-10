import {DAY_MS,ACTIVE_SLOTS,ITEMS,CROPS,SEED_CROPS,RECIPES,STATIONS,COOK_QUEUE_MAX,cookDuration,maxCook,startCook,collectKitchen,SELL_PRICES,countItem,maxBuy,maxSell,buySeeds,sellCrop,canClaimSeeds,claimSeeds,menuSummary,setDailyMenu,calendarAt,clockLabel,daylight,tickClock,sleepSevenHours,createState,deserialize,moveSlot,splitSlot,farmAction} from './progression.js';
import { pickTarget,nearestPoint,reachable } from './controls.js';
const KEY='root-and-tankard:save:v1', seasons={spring:'Весна',summer:'Лето',autumn:'Осень',winter:'Зима'};
export function createGameplay({player,free,furniture,lighting,release,map}){
 const $=id=>document.getElementById(id);
 let pinned=null,activeTarget=null,actionHold=null,dragPointer=null,ghost=null;
 let state=createState(),restored=false,storageOK=true,saving=true,loadWarning='',paused=false,speed=1,focused=true,saveAge=0,selection=null,split=false,chestOpen=false,sleeping=false,lastHUD='',dragged=null;
 try{const raw=localStorage.getItem(KEY);if(raw)state=deserialize(raw);}catch(e){saving=false;loadWarning='Сохранение не загружено; исходные данные не перезаписываются.';}
 function save(){if(!saving||!restored)return false;try{state.player={x:player.x,y:player.y};localStorage.setItem(KEY,JSON.stringify(state));storageOK=true;return true;}catch(e){storageOK=false;return false;}}
 function restorePosition(){if(state.player&&free(state.player.x,state.player.y))Object.assign(player,state.player);restored=true;render();if(loadWarning)$('save-note').textContent=loadWarning;}
 function blocked(){return sleeping||$('inventory-dialog').open||$('sleep-dialog').open||$('menu-dialog').open||$('shop-dialog').open||$('kitchen-dialog').open||!focused||document.hidden;}
 function setTime(){lighting.setDaylight(daylight(state));}
 function render(){const c=calendarAt(state.day),label=seasons[c.season]+' '+c.seasonDay+' · год '+c.year+' · '+clockLabel(state);if(label!==lastHUD){$('season-name').textContent=seasons[c.season];$('season-day').textContent='День '+c.seasonDay+'/28';$('clock').textContent=clockLabel(state);$('calendar').title='Год '+c.year;lastHUD=label;}$('health').value=state.hp;$('health').max=state.maxHp;$('hp-label').textContent=state.hp+'/'+state.maxHp;$('coins').textContent=String(state.coins);setTime();}
 const plotIndices=Array.from({length:map.width*map.height},(_,i)=>i).filter(i=>(map.layers.plots[i]||map.layers.ground[i]||'').startsWith('dry_plot_32:')&&!map.layers.collision[i]);
 const furnitureLabels={bed:'Спать',chest:'Сундук',well:'Набрать воду',bar_counter:'Книга таверны',cauldron:'Готовить',work_table:'Готовить',juice_press:'Готовить'};
 function farmLabel(i){const c=state.crops[i],item=state.slots[state.selected];if(c?.stage===4)return 'Собрать';if(!c&&item&&Object.hasOwn(SEED_CROPS,item.id))return 'Посадить';if(c&&!c.watered&&item?.id==='wateringCan'&&state.water>0)return 'Полить';return null;}
 function farmHint(i){const c=state.crops[i],item=state.slots[state.selected];if(!c)return 'Выбери семена';if(c.watered)return 'Уже полито';if(item?.id==='wateringCan'&&!state.water)return 'Нет воды';return 'Выбери лейку';}
 function candidates(){const t=map.tileSize;const out=[];for(const i of plotIndices){const x=i%map.width*t,y=Math.floor(i/map.width)*t;out.push({id:'plot:'+i,kind:'plot',index:i,x:x+t/2,y:y+t/2,range:t*1.52,highlight:[x+2,y+2,t-4,t-4],hit:[x,y,t,t],action:farmLabel(i),hint:farmHint(i)});}
 for(const o of furniture){if(!furnitureLabels[o.assetId]||!o.rect)continue;const q=nearestPoint(o.rect,player.x,player.y);out.push({id:'f:'+o.uid,kind:'furniture',object:o,x:q.x,y:q.y,range:t*.96,highlight:o.rect,hit:[o.xPx,o.yPx,o.a.w,o.a.h],action:state.kitchen?.[o.assetId]?.some(j=>j.left===0)?'Забрать':furnitureLabels[o.assetId]});}return out;}
 function refreshTarget(){const all=candidates();if(pinned&&!all.some(c=>c.id===pinned&&reachable(player,c,free,map.tileSize)))pinned=null;activeTarget=pickTarget(player,all,free,map.tileSize,pinned);return activeTarget;}
 function selectAt(x,y){if(blocked())return;const all=candidates().filter(c=>{const [l,t,w,h]=c.hit;return x>=l&&x<l+w&&y>=t&&y<t+h;}).filter(c=>reachable(player,c,free,map.tileSize));all.sort((a,b)=>Number(b.kind==='furniture')-Number(a.kind==='furniture'));pinned=all[0]?.id||null;if(all[0]){const dx=all[0].x-player.x,dy=all[0].y-player.y;if(Math.hypot(dx,dy)>3)player.dir=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');}refreshTarget();}
 function update(dt){if((!blocked()||($('kitchen-dialog').open&&focused&&!document.hidden))&&!paused){if(tickClock(state,dt*1000*speed)){save();renderSlots();if($('kitchen-dialog').open)renderKitchen();}}if($('kitchen-dialog').open)renderKitchenProgress();render();const t=refreshTarget(),button=$('interact');button.disabled=blocked();button.setAttribute('aria-disabled',String(!t?.action||blocked()));$('action-label').textContent=t?.action||t?.hint||'Действие';if(actionHold&&!blocked()){actionHold.age+=dt;if(actionHold.age>=.28){actionHold.held=true;if(t?.kind==='plot'&&t.action&&!actionHold.seen.has(t.id)){actionHold.seen.add(t.id);perform(t,true);}}}if(!blocked()){saveAge+=dt;if(saveAge>=10){saveAge=0;save();}}else clearAction();if(!storageOK)$('save-note').textContent='Не удалось сохранить игру';}
 function slotButton(area,index,hotbar=false){const b=document.createElement('button');b.type='button';b.className='item-slot';b.dataset.area=area;b.dataset.index=index;const it=state[area][index];b.title=it?ITEMS[it.id].name:'Пустая ячейка';b.setAttribute('aria-label',b.title+(it?' ×'+it.qty:''));if(it){const name=ITEMS[it.id].icon;if(name){const img=document.createElement('img');img.className='pixel-icon slot-icon';img.src='public/assets/ui/'+(name.endsWith('.png')?name:name+'.webp');img.alt='';img.draggable=false;b.append(img);}else{const label=document.createElement('span');label.className='slot-fallback';label.textContent='Сем. морк.';b.append(label);}}if(it?.id==='wateringCan'){const bar=document.createElement('span');bar.style.cssText='position:absolute;bottom:2px;left:8%;height:3px;background:#48b9db;width:'+(state.water/12*84)+'%';b.append(bar);}if(it&&it.qty>1){const n=document.createElement('small');n.textContent=it.qty;b.append(n);}if((hotbar&&state.selected===index)||(!hotbar&&selection?.area===area&&selection?.index===index))b.classList.add('selected');
 if(hotbar)b.onclick=()=>{if(blocked())return;state.selected=index;pinned=null;renderSlots();save();};else b.onclick=e=>{if(e.detail===0)choose({area,index});};return b;}
 function renderSlots(){$('hotbar').replaceChildren(...Array.from({length:ACTIVE_SLOTS},(_,i)=>slotButton('slots',i,true)));if($('inventory-dialog').open){$('bag-grid').replaceChildren(...state.slots.map((_,i)=>slotButton('slots',i)));$('chest-grid').replaceChildren(...(chestOpen?state.chest.map((_,i)=>slotButton('chest',i)):[]));$('chest-section').hidden=!chestOpen;$('split-stack').classList.toggle('active',split);}}
 function choose(to){if(!selection){if(state[to.area][to.index])selection=to;}else if(selection.area===to.area&&selection.index===to.index){selection=null;split=false;}else{(split?splitSlot:moveSlot)(state,selection,to);selection=null;split=false;save();}renderSlots();}
 function clearDrag(){const d=dragPointer;dragPointer=null;if(d&&$('inventory-dialog').hasPointerCapture(d.id))$('inventory-dialog').releasePointerCapture(d.id);ghost?.remove();ghost=null;}
 function openInventory(chest=false){if(blocked())return;release();selection=null;split=false;chestOpen=chest;$('inventory-dialog').showModal();renderSlots();}
 function sleep(){if(blocked())return;release();sleeping=true;const before=clockLabel(state),copy={...state,crops:{},kitchen:{}};sleepSevenHours(copy);$('sleep-before').textContent=before;$('sleep-after').textContent=before;$('wake').disabled=true;$('sleep-dialog').showModal();const start=performance.now(),duration=1100;function frame(now){const t=Math.min(1,(now-start)/duration),preview={...state,crops:{},kitchen:{}};tickClock(preview,(DAY_MS*7/24)*t);$('sleep-after').textContent=clockLabel(preview);if(t<1)requestAnimationFrame(frame);else{sleepSevenHours(state);render();renderSlots();save();$('wake').disabled=false;$('sleep-after').textContent=clockLabel(copy);}}requestAnimationFrame(frame);}
 const inventory=$('inventory-dialog');
 const slotAt=(x,y)=>document.elementFromPoint(x,y)?.closest('.item-slot[data-area]');
 function address(b){return {area:b.dataset.area,index:Number(b.dataset.index)};}
 inventory.addEventListener('pointerdown',e=>{const b=e.target.closest('.item-slot[data-area]');if(!b||e.button!==0||dragPointer)return;e.preventDefault();dragPointer={id:e.pointerId,startX:e.clientX,startY:e.clientY,from:address(b),source:b,moving:false};inventory.setPointerCapture(e.pointerId);});
 inventory.addEventListener('pointermove',e=>{const d=dragPointer;if(!d||d.id!==e.pointerId)return;const item=state[d.from.area][d.from.index];if(!d.moving&&item&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)>8){d.moving=true;ghost=d.source.cloneNode(true);ghost.classList.add('drag-ghost');ghost.setAttribute('aria-hidden','true');inventory.append(ghost);}if(ghost){ghost.style.left=e.clientX+'px';ghost.style.top=e.clientY+'px';}});
 inventory.addEventListener('pointerup',e=>{const d=dragPointer;if(!d||d.id!==e.pointerId)return;e.preventDefault();const b=slotAt(e.clientX,e.clientY);const dest=b?address(b):null;clearDrag();if(!dest)return;if(d.moving){(split?splitSlot:moveSlot)(state,d.from,dest);selection=null;split=false;save();renderSlots();}else if(dest.area===d.from.area&&dest.index===d.from.index)choose(dest);});
 for(const type of ['pointercancel','lostpointercapture'])inventory.addEventListener(type,e=>{if(dragPointer?.id===e.pointerId)clearDrag();});
 let draft={};
 function openMenu(){if(blocked())return;release();draft=state.menu.day===state.day?{...state.menu.portions}:{};$('menu-dialog').showModal();renderMenu();}
 function renderMenu(){
  const s=menuSummary(state,draft);if(!s)return;
  $('menu-day').textContent='День '+calendarAt(state.day).seasonDay+' · '+seasons[calendarAt(state.day).season];
  $('menu-stock').replaceChildren(...Object.entries(CROPS).map(([id,c])=>{const el=document.createElement('span'),im=document.createElement('img');im.src='public/assets/ui/'+c.asset+'.png';im.alt=c.name;im.className='pixel-icon';el.title=c.name;el.append(im,document.createTextNode(s.remaining[id]+'/'+s.stock[id]));return el;}));
  $('menu-recipes').replaceChildren(...Object.entries(RECIPES).map(([id,r])=>{
   const row=document.createElement('div');row.className='menu-recipe';
   const label=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');name.textContent=r.name+' · '+r.price+' монет';meta.textContent=Object.entries(r.needs).map(([k,n])=>CROPS[k].name+' ×'+n).join(' + ')+' · готово/в очереди: '+s.prepared[id];const icon=document.createElement('img');icon.src='public/assets/ui/'+r.icon;icon.className='pixel-icon recipe-icon';icon.alt='';label.className='recipe-info';label.append(icon,name,meta);
   const count=document.createElement('span');count.textContent=draft[id]||0;
   const control=(delta,text)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-label',(delta>0?'Добавить ':'Убрать ')+r.name);b.disabled=delta<0?!draft[id]:((draft[id]||0)>=999||!menuSummary(state,{...draft,[id]:(draft[id]||0)+1})?.valid);b.onclick=()=>{draft[id]=(draft[id]||0)+delta;renderMenu();};return b;};
   row.append(label,control(-1,'−'),count,control(1,'+'));return row;
  }));
  $('menu-summary').textContent=s.total+' порций · возможная выручка '+s.revenue+' монет · оставшиеся семена ≈ '+s.cost.toFixed(1)+' монет';$('menu-confirm').disabled=!s.valid;
 }
 $('menu-close').onclick=()=>$('menu-dialog').close();
 $('menu-confirm').onclick=()=>{if(setDailyMenu(state,draft)){save();$('menu-dialog').close();}};
 
 let shopMode='buy',shopQty=1;
 function openShop(){if(!$('menu-dialog').open||$('shop-dialog').open)return;release();$('menu-dialog').close();shopMode='buy';shopQty=1;$('shop-dialog').showModal();renderShop();}
 function renderShop(){
  $('shop-coins').textContent=state.coins+' монет';$('shop-buy').classList.toggle('active',shopMode==='buy');$('shop-sell').classList.toggle('active',shopMode==='sell');
  $('shop-buy').setAttribute('aria-pressed',String(shopMode==='buy'));$('shop-sell').setAttribute('aria-pressed',String(shopMode==='sell'));
  $('shop-hint').textContent=shopMode==='buy'?'Семена поступают в рюкзак.':'Продажа из рюкзака и сундука. Продукты для утверждённого меню не продаются.';
  for(const b of $('shop-quantities').querySelectorAll('button')){b.classList.toggle('active',Number(b.dataset.qty)===shopQty);b.setAttribute('aria-pressed',String(Number(b.dataset.qty)===shopQty));}
  $('shop-items').replaceChildren(...Object.entries(CROPS).map(([id,c])=>{
   const buying=shopMode==='buy',item=buying?c.seed:id,price=buying?c.seedPrice:SELL_PRICES[id],limit=buying?maxBuy(state,item):maxSell(state,item),n=Math.min(shopQty,limit);
   const row=document.createElement('div');row.className='shop-row';const im=document.createElement('img');im.className='pixel-icon';im.src='public/assets/ui/'+ITEMS[item].icon;im.alt='';
   const info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');name.textContent=ITEMS[item].name;meta.textContent=price+' монет/шт. · в запасе '+countItem(state,item)+(buying?' · рост '+c.days+' дн.':' · свободно '+limit);info.append(name,meta);
   const btn=document.createElement('button');btn.type='button';btn.disabled=n===0;btn.textContent=n?(buying?'Купить ':'Продать ')+n+' · '+n*price:(buying?'Недоступно':'Нет излишков');btn.onclick=()=>{const ok=buying?buySeeds(state,item,n):sellCrop(state,item,n);$('shop-status').textContent=ok?(buying?'Куплено: ':'Продано: ')+ITEMS[item].name+' ×'+n:'Операция недоступна';if(ok){save();render();renderSlots();}renderShop();};row.append(im,info,btn);return row;
  }));
  $('shop-aid').hidden=!canClaimSeeds(state);
  $('shop-history').replaceChildren(...state.tradeLog.slice(-8).reverse().map(v=>{const el=document.createElement('div');el.textContent='День '+v.day+' · '+(v.kind==='buy'?'Покупка':v.kind==='sell'?'Продажа':'Помощь')+' · '+ITEMS[v.id].name+' ×'+v.qty+' · '+(v.coins>0?'+':'')+v.coins+' монет';return el;}));
  $('shop-history-wrap').hidden=!state.tradeLog.length;
 }
 $('shop-open').onclick=openShop;
 $('shop-close').onclick=()=>$('shop-dialog').close();
 $('shop-back').onclick=()=>{$('shop-dialog').close();openMenu();};
 $('shop-buy').onclick=()=>{shopMode='buy';$('shop-status').textContent='';renderShop();};
 $('shop-sell').onclick=()=>{shopMode='sell';$('shop-status').textContent='';renderShop();};
 $('shop-quantities').addEventListener('click',e=>{const b=e.target.closest('button[data-qty]');if(!b)return;shopQty=Number(b.dataset.qty);renderShop();});
 $('shop-aid').onclick=()=>{if(claimSeeds(state)){save();renderSlots();$('shop-status').textContent='Получены 3 семени золотоморкови';renderShop();}};

 let kitchenStation=null;
 function openKitchen(station){if(blocked()||!Object.hasOwn(STATIONS,station))return;release();kitchenStation=station;const collected=collectKitchen(state,station);if(collected){renderSlots();save();}$('kitchen-dialog').showModal();$('kitchen-note').textContent=collected?'Получено порций: '+collected:'';renderKitchen();}
 function renderKitchen(){
  if(!kitchenStation)return;
  $('kitchen-title').textContent=STATIONS[kitchenStation];
  $('kitchen-recipes').replaceChildren(...Object.entries(RECIPES).filter(([,r])=>r.station===kitchenStation).map(([id,r])=>{
   const row=document.createElement('div');row.className='kitchen-row';
   const im=document.createElement('img');im.className='pixel-icon';im.src='public/assets/ui/'+r.icon;im.alt='';
   const info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');name.textContent=r.name;meta.textContent=Object.entries(r.needs).map(([k,n])=>CROPS[k].name+' '+countItem(state,k)+'/'+n).join(' · ')+' · '+r.minutes+' игр. мин.';info.append(name,meta);
   const max=maxCook(state,id),b=document.createElement('button');b.type='button';b.disabled=!max;b.textContent=max?'Готовить ×1':'Недоступно';b.onclick=()=>{if(startCook(state,kitchenStation,id)){save();renderSlots();$('kitchen-note').textContent='Добавлено в очередь: '+r.name;renderKitchen();}};row.append(im,info,b);return row;
  }));
  const jobs=state.kitchen[kitchenStation]||[];
  $('kitchen-queue').replaceChildren(...jobs.map((j,i)=>{const row=document.createElement('div');row.className='cook-job';const im=document.createElement('img');im.className='pixel-icon';im.src='public/assets/ui/'+RECIPES[j.recipe].icon;im.alt=RECIPES[j.recipe].name;const p=document.createElement('progress');p.max=cookDuration(j.recipe);p.value=p.max-j.left;const t=document.createElement('small');t.dataset.job=String(i);row.append(im,p,t);return row;}));
  $('kitchen-capacity').textContent='Очередь '+jobs.length+'/'+COOK_QUEUE_MAX;
  $('kitchen-collect').disabled=!jobs.some(j=>j.left===0);
  renderKitchenProgress();
 }
 function renderKitchenProgress(){if(!kitchenStation)return;const jobs=state.kitchen[kitchenStation]||[];for(const el of $('kitchen-queue').querySelectorAll('[data-job]')){const j=jobs[Number(el.dataset.job)];if(!j)continue;el.textContent=j.left===0?'Готово':Math.ceil(j.left/DAY_MS*1440)+' мин.';el.previousElementSibling.value=cookDuration(j.recipe)-j.left;}}
 $('kitchen-close').onclick=()=>$('kitchen-dialog').close();
 $('kitchen-collect').onclick=()=>{const n=collectKitchen(state,kitchenStation);$('kitchen-note').textContent=n?'Получено порций: '+n:'Нет места в рюкзаке';if(n){save();renderSlots();}renderKitchen();};
 $('kitchen-dialog').addEventListener('close',()=>{kitchenStation=null;save();});
 function perform(t,onlyFarm=false){if(blocked()||!t?.action)return false;if(t.kind==='plot'){if(!farmAction(state,t.index)){if(state.crops[t.index]?.stage===4)$('control-note').textContent='Рюкзак заполнен';return false;}renderSlots();save();$('control-note').textContent='';refreshTarget();return true;}if(onlyFarm)return false;clearAction();const o=t.object;if(o.assetId==='bed')sleep();else if(o.assetId==='chest')openInventory(true);else if(o.assetId==='bar_counter')openMenu();else if(Object.hasOwn(STATIONS,o.assetId))openKitchen(o.assetId);else if(o.assetId==='well'){state.water=12;renderSlots();save();}return true;}
 function interact(){if(!blocked())perform(refreshTarget());}
 function clearAction(){const h=actionHold;actionHold=null;const b=$('interact');if(h?.id!=null&&b.hasPointerCapture(h.id))b.releasePointerCapture(h.id);b.classList.remove('holding');}
 const actionButton=$('interact');
 actionButton.addEventListener('pointerdown',e=>{if(blocked()||actionHold||e.button!==0)return;e.preventDefault();actionHold={id:e.pointerId,age:0,held:false,seen:new Set()};actionButton.setPointerCapture(e.pointerId);actionButton.classList.add('holding');});
 actionButton.addEventListener('pointerup',e=>{if(actionHold?.id!==e.pointerId)return;e.preventDefault();const short=!actionHold.held;clearAction();if(short)interact();});
 for(const type of ['pointercancel','lostpointercapture'])actionButton.addEventListener(type,e=>{if(actionHold?.id===e.pointerId)clearAction();});
 actionButton.onclick=e=>{if(e.detail===0)interact();};
 $('open-inventory').onclick=()=>openInventory();$('close-inventory').onclick=()=>$('inventory-dialog').close();$('inventory-dialog').addEventListener('close',()=>{clearDrag();selection=null;split=false;chestOpen=false;dragged=null;renderSlots();});$('split-stack').onclick=()=>{split=!split;renderSlots();};$('sleep-dialog').addEventListener('cancel',e=>e.preventDefault());$('wake').onclick=()=>{if(!$('wake').disabled){sleeping=false;$('sleep-dialog').close();}};
 $('dev-toggle').onclick=()=>{$('dev-panel').hidden=!$('dev-panel').hidden;};$('pause-time').onclick=()=>{paused=!paused;$('pause-time').textContent=paused?'Продолжить':'Пауза времени';};$('speed-time').onclick=()=>{speed=speed===1?10:1;$('speed-time').textContent='Время ×'+speed;};$('skip-time').onclick=()=>{if(!blocked()){tickClock(state,DAY_MS/24);render();renderSlots();save();}};
 window.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;if(e.code==='KeyI'){e.preventDefault();if($('inventory-dialog').open)$('inventory-dialog').close();else openInventory();}if((e.code==='KeyE'||e.code==='Space')&&!blocked()&&!(e.code==='Space'&&e.target instanceof HTMLButtonElement)){e.preventDefault();interact();}if(!blocked()&&/^Digit[1-6]$/.test(e.code)){state.selected=Number(e.code.slice(-1))-1;pinned=null;renderSlots();save();}});
 window.addEventListener('blur',()=>{focused=false;clearAction();clearDrag();save();});window.addEventListener('focus',()=>{focused=true;});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearAction();clearDrag();save();}});window.addEventListener('pagehide',save);
 renderSlots();render();return {update,blocked,restorePosition,save,crops:()=>state.crops,kitchen:()=>state.kitchen,currentTarget:()=>activeTarget,selectAt};
}
