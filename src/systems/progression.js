// Adapted from rodnye-sotki DaySystem, CalendarSystem and time-water.
// No energy, fatigue, hunger or old farm dependencies.
export const DAY_MS=840000, DAY_START_MS=DAY_MS/4, SLEEP_MS=DAY_MS*7/24;
export const BEDTIME_MS=DAY_MS*2/24;
export function bedtimeReached(state){return state.dayClockMs>=BEDTIME_MS&&state.dayClockMs<DAY_START_MS;}
export function timeUntilBed(state){const t=state.dayClockMs;return t>=DAY_START_MS?DAY_MS-t+BEDTIME_MS:Math.max(0,BEDTIME_MS-t);}
export function tavernIsOpen(state){return state.dayClockMs>=DAY_MS*10/24&&state.dayClockMs<DAY_MS*22/24;}
export const ACTIVE_SLOTS=6, BACKPACK_SLOTS=24, SLOT_COUNT=30, CHEST_SLOTS=24;
// Shared definitions: one logical crop ID, stable seed IDs for old saves.
export const CROPS=Object.freeze({
 goldenCarrot:{name:'Золотоморковь',seed:'carrotSeed',asset:'golden-carrot',days:1,yield:3,seedPrice:4},
 moonBerry:{name:'Лунная ягода',seed:'moonBerrySeed',asset:'moon-berry',days:1,yield:4,seedPrice:6},
 firePepper:{name:'Огнеперец',seed:'firePepperSeed',asset:'fire-pepper',days:1,yield:3,seedPrice:7},
 crystalTurnip:{name:'Кристаллобрюква',seed:'crystalTurnipSeed',asset:'crystal-turnip',days:1,yield:3,seedPrice:8},
 starfruit:{name:'Звездоплод',seed:'starfruitSeed',asset:'starfruit',days:1,yield:4,seedPrice:12}
});
export const SEED_CROPS=Object.freeze(Object.fromEntries(Object.entries(CROPS).map(([id,c])=>[c.seed,id])));
export const RECIPES=Object.freeze({"goldenSoup":{"name":"Золотистый суп","icon":"golden-soup.png","station":"cauldron","minutes":5,"type":"food","needs":{"goldenCarrot":2},"price":14},"moonJuice":{"name":"Лунный сок","icon":"moon-juice.png","station":"juice_press","minutes":4,"type":"drink","needs":{"moonBerry":2},"price":16},"fireStew":{"name":"Огненное рагу","icon":"fire-stew.png","station":"cauldron","minutes":7,"type":"food","needs":{"goldenCarrot":1,"firePepper":1,"crystalTurnip":1},"price":24},"crystalSalad":{"name":"Кристальный салат","icon":"crystal-salad.png","station":"work_table","minutes":4,"type":"food","needs":{"goldenCarrot":1,"crystalTurnip":2},"price":20},"starNectar":{"name":"Звёздный нектар","icon":"star-nectar.png","station":"juice_press","minutes":6,"type":"drink","needs":{"moonBerry":1,"starfruit":2},"price":28},"butterBeer":{"name":"Сливочное пиво","icon":"butter-beer.png","station":"tap_barrel","minutes":0,"type":"drink","needs":{},"price":12}});
export const STATIONS=Object.freeze({cauldron:'Котёл',work_table:'Рабочий стол',juice_press:'Пресс'});
export const COOK_QUEUE_MAX=5;
export const QUALITY_NAMES=['Обычное','Хорошее','Отличное','Шедевр'];
export const QUALITY_PRICE=[1,1.15,1.3,1.5];
export const dishItem=(id,q=0)=>q?`${id}_q${q}`:id;
export const ITEMS=Object.freeze({
 emptyMug:{name:'Пустая кружка',max:1,icon:'empty-mug.png'},
 wateringCan:{name:'Лейка',max:1,icon:'watering-can'},hoe:{name:'Мотыга',max:1,icon:'hoe'},axe:{name:'Топор',max:1,icon:'axe'},
 ...Object.fromEntries(Object.entries(CROPS).flatMap(([id,c])=>[[id,{name:c.name,max:99,icon:c.asset+'.png'}],[c.seed,{name:'Семена: '+c.name,max:99,icon:c.asset+'-seed.png'}]])),
 ...Object.fromEntries(Object.entries(RECIPES).flatMap(([id,r])=>QUALITY_NAMES.map((name,q)=>[dishItem(id,q),{name:r.name+(q?' · '+name:''),max:20,icon:r.icon,type:r.type,recipe:id,quality:q}])))
});


export const sunlight={spring:[6,19],summer:[4,22],autumn:[7,18],winter:[9,16]};
export function calendarAt(day){const n=Math.max(0,day-1);return {year:Math.floor(n/112)+1,season:['spring','summer','autumn','winter'][Math.floor(n%112/28)],seasonDay:n%28+1};}
export function clockLabel(state){const m=Math.min(1439,Math.floor(state.dayClockMs/DAY_MS*1440+1e-8));return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
export function daylight(state){const [rise,set]=sunlight[calendarAt(state.day).season],hour=state.dayClockMs/DAY_MS*24;return Math.max(0,Math.min(1,hour-rise+.5,set-hour+.5));}
export function tickClock(state,elapsedMs){
 if(!Number.isFinite(elapsedMs)||elapsedMs<0)return false;
 const elapsed=Math.min(elapsedMs,timeUntilBed(state));
 if(state.crops)for(const crop of Object.values(state.crops)){
  if(crop.watered&&crop.stage<4){const duration=CROPS[crop.type].days*DAY_MS;crop.progress=Math.min(duration*.75,crop.progress+elapsed);crop.stage=Math.min(3,Math.floor(crop.progress/duration*4));}
 }
 state.dayClockMs=(state.dayClockMs+elapsed)%DAY_MS;
 if(Math.abs(state.dayClockMs-BEDTIME_MS)<.001)state.dayClockMs=BEDTIME_MS;
 return advanceKitchen(state,elapsed);
}
export function sleepToMorning(state){
 const elapsed=DAY_MS-state.dayClockMs+DAY_START_MS;
 const duration=state.dayClockMs<DAY_START_MS?DAY_START_MS-state.dayClockMs:elapsed;
 if(state.crops)for(const crop of Object.values(state.crops)){
  if(crop.watered&&crop.stage<4){crop.progress=CROPS[crop.type].days*DAY_MS;crop.stage=4;}
  crop.watered=false;
 }
 state.day++;state.dayClockMs=DAY_START_MS;state.menu={day:state.day,portions:{}};
 advanceKitchen(state,duration);return true;
}
export function sleepSevenHours(state){return sleepToMorning(state);}
export function createState(){const slots=Array(SLOT_COUNT).fill(null);slots[0]={id:'wateringCan',qty:1};slots[1]={id:'carrotSeed',qty:10};slots[2]={id:'hoe',qty:1};slots[3]={id:'axe',qty:1};Object.values(CROPS).slice(1).forEach((c,i)=>{slots[ACTIVE_SLOTS+i]={id:c.seed,qty:3};});return {version:3,day:1,dayClockMs:DAY_START_MS,hp:100,maxHp:100,coins:100,selected:0,slots,chest:Array(CHEST_SLOTS).fill(null),player:null,crops:{},water:12,menu:{day:1,portions:{}},tradeLog:[],rescueDay:0,kitchen:{},workTable:emptyTable(),cauldron:emptyCauldron(),press:emptyPress(),carriedDish:null,placedDishes:{}};}
export function moveSlot(state,from,to){const a=from?.area==='chest'?state.chest:from?.area==='slots'?state.slots:null,b=to?.area==='chest'?state.chest:to?.area==='slots'?state.slots:null;const i=from?.index,j=to?.index;if(!a||!b||!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=a.length||j>=b.length||!a[i]||(a===b&&i===j))return false;const x=a[i],y=b[j];if(y?.id===x.id){const n=Math.min(x.qty,ITEMS[x.id].max-y.qty);if(!n)return false;y.qty+=n;x.qty-=n;if(!x.qty)a[i]=null;}else{a[i]=y;b[j]=x;}return true;}
export function splitSlot(state,from,to){const a=from?.area==='chest'?state.chest:from?.area==='slots'?state.slots:null,b=to?.area==='chest'?state.chest:to?.area==='slots'?state.slots:null;const i=from?.index,j=to?.index;if(!a||!b||!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>=a.length||j>=b.length||!a[i]||a[i].qty<2||b[j])return false;const qty=Math.floor(a[i].qty/2);b[j]={id:a[i].id,qty};a[i].qty-=qty;return true;}
const validSlots=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(v=>v===null||(v&&Object.hasOwn(ITEMS,v.id)&&Number.isInteger(v.qty)&&v.qty>0&&v.qty<=ITEMS[v.id].max));
export function deserialize(raw){const s=JSON.parse(raw);if(!s||![1,2,3].includes(s.version)||!Number.isSafeInteger(s.day)||s.day<1||!Number.isFinite(s.dayClockMs)||s.dayClockMs<0||s.dayClockMs>=DAY_MS||s.maxHp!==100||!Number.isInteger(s.hp)||s.hp<0||s.hp>100||!Number.isSafeInteger(s.coins)||s.coins<0||!Number.isInteger(s.selected)||s.selected< -1||s.selected>=SLOT_COUNT||!validSlots(s.slots,SLOT_COUNT)||!validSlots(s.chest,CHEST_SLOTS)||!(s.player===null||(Number.isFinite(s.player?.x)&&Number.isFinite(s.player?.y))))throw Error('Некорректное сохранение');if(s.version===1&&!s.slots.concat(s.chest).some(v=>v?.id==='axe')){const i=s.slots.indexOf(null);if(i>=0)s.slots[i]={id:'axe',qty:1};else{const j=s.chest.indexOf(null);if(j>=0)s.chest[j]={id:'axe',qty:1};}}const state={version:3,day:s.day,dayClockMs:s.dayClockMs,hp:s.hp,maxHp:100,coins:s.coins,selected:s.selected,slots:s.slots,chest:s.chest,player:s.player,crops:validCrops(s.crops),water:Number.isInteger(s.water)&&s.water>=0&&s.water<=12?s.water:12,menu:{day:s.day,portions:{}},tradeLog:validTradeLog(s.tradeLog,s.day),rescueDay:Number.isSafeInteger(s.rescueDay)&&s.rescueDay>=0&&s.rescueDay<=s.day?s.rescueDay:0,kitchen:validKitchen(s.kitchen),workTable:validTable(s.workTable),cauldron:validCauldron(s.cauldron),press:validPress(s.press),carriedDish:validDish(s.carriedDish),placedDishes:validPlacedDishes(s.placedDishes)};if(s.version<3){for(const c of Object.values(CROPS).slice(1)){if(!state.slots.concat(state.chest).some(v=>v?.id===c.seed)){if(!addStack(state.slots,c.seed,3))addStack(state.chest,c.seed,3);}}}if(s.menu?.day===s.day&&s.menu.portions&&typeof s.menu.portions==='object'&&!Array.isArray(s.menu.portions))setDailyMenu(state,s.menu.portions);if(s.dailyMenuEnabled&&typeof s.dailyMenuEnabled==='object'){state.dailyMenuEnabled=Object.fromEntries(Object.keys(RECIPES).filter(id=>s.dailyMenuEnabled[id]===true).map(id=>[id,true]));state.menu={day:state.day,portions:{}};}return state;}


function validCrops(crops){const out={};if(crops&&typeof crops==='object')for(const [k,v] of Object.entries(crops)){
 if(!/^\d+$/.test(k)||!v||!Number.isInteger(v.stage)||v.stage<0||v.stage>4||typeof v.watered!=='boolean')continue;
 const type=v.type===undefined?'goldenCarrot':v.type;if(!Object.hasOwn(CROPS,type))continue;
 const duration=CROPS[type].days*DAY_MS;const progress=Number.isFinite(v.progress)?Math.max(0,Math.min(duration,v.progress)):duration*v.stage/4;
 out[k]={type,progress,stage:Math.min(4,Math.floor(progress/duration*4)),watered:v.watered};
 }return out;}
 // Atomic inventory insertion: do not partially harvest if the whole yield does not fit.
export function addStack(slots,id,qty){if(!Object.hasOwn(ITEMS,id)||!Number.isSafeInteger(qty)||qty<1)return false;const max=ITEMS[id].max;let room=slots.reduce((n,s)=>n+(s===null?max:s.id===id?max-s.qty:0),0);if(room<qty)return false;for(const s of slots){if(s?.id===id&&qty){const n=Math.min(qty,max-s.qty);s.qty+=n;qty-=n;}}for(let i=0;i<slots.length&&qty;i++)if(slots[i]===null){const n=Math.min(max,qty);slots[i]={id,qty:n};qty-=n;}return true;}
export function farmAction(state,index){
 if(!Number.isSafeInteger(index)||index<0)return false;
 const item=state.slots[state.selected],crop=state.crops[index];
 if(crop?.stage===4){if(!addStack(state.slots,crop.type,CROPS[crop.type].yield))return false;delete state.crops[index];return true;}
 if(!crop&&item&&Object.hasOwn(SEED_CROPS,item.id)){state.crops[index]={type:SEED_CROPS[item.id],progress:0,stage:0,watered:false};if(!--item.qty)state.slots[state.selected]=null;return true;}
 if(crop&&!crop.watered&&item?.id==='wateringCan'&&state.water>0){crop.watered=true;state.water--;return true;}return false;
}
export function stockCounts(state){const stock=Object.fromEntries(Object.keys(CROPS).map(id=>[id,0]));for(const s of [...state.slots,...state.chest])if(s&&Object.hasOwn(stock,s.id))stock[s.id]+=s.qty;for(const id of [...(state.workTable?.items||[]),...(state.cauldron?.items||[]),...(state.press?.items||[])])stock[id]++;return stock;}
export function menuSummary(state,portions){
 const stock=stockCounts(state),remaining={...stock},prepared={},covered={},rawNeeded={};let revenue=0,total=0,cost=0;
 for(const id of Object.keys(RECIPES))prepared[id]=preparedCount(state,id);
 for(const [id,n] of Object.entries(portions||{})){if(!Object.hasOwn(RECIPES,id)||!Number.isSafeInteger(n)||n<0||n>999)return null;const r=RECIPES[id];total+=n;revenue+=n*r.price;covered[id]=Math.min(n,prepared[id]);const missing=n-covered[id];rawNeeded[id]=missing;for(const [ingredient,q] of Object.entries(r.needs)){remaining[ingredient]-=q*missing;cost+=CROPS[ingredient].seedPrice/CROPS[ingredient].yield*q*missing;}}
 return {stock,remaining,total,revenue,cost,prepared,covered,rawNeeded,valid:Object.values(remaining).every(n=>n>=0)};
}
export function setDailyMenu(state,portions){const s=menuSummary(state,portions);if(!s?.valid)return false;state.menu={day:state.day,portions:Object.fromEntries(Object.entries(portions).filter(([,n])=>n>0))};return true;}

// The order book sells seeds and purchases surplus raw ingredients.
export const SELL_PRICES=Object.freeze({goldenCarrot:2,moonBerry:2,firePepper:3,crystalTurnip:3,starfruit:4});
export function countItem(state,id){return [...state.slots,...state.chest].reduce((n,s)=>n+(s&&(s.id===id||(Object.hasOwn(RECIPES,id)&&ITEMS[s.id]?.recipe===id))?s.qty:0),0);}
export function seedCapacity(state,id){const max=ITEMS[id].max;return state.slots.reduce((n,s)=>n+(s===null?max:s.id===id?max-s.qty:0),0);}
export function maxBuy(state,id){if(!Object.hasOwn(SEED_CROPS,id))return 0;return Math.min(999,Math.floor(state.coins/CROPS[SEED_CROPS[id]].seedPrice),seedCapacity(state,id));}
export function maxSell(state,id){if(!Object.hasOwn(SELL_PRICES,id))return 0;const p=state.menu?.day===state.day?state.menu.portions:{};const summary=menuSummary(state,p);return Math.max(0,Math.min(999,summary?.remaining[id]??0,countItem(state,id),Math.floor((Number.MAX_SAFE_INTEGER-state.coins)/SELL_PRICES[id])));}
function logTrade(state,kind,id,qty,coins){state.tradeLog.push({day:state.day,kind,id,qty,coins});if(state.tradeLog.length>50)state.tradeLog.splice(0,state.tradeLog.length-50);}
export function buySeeds(state,id,qty){if(!Number.isSafeInteger(qty)||qty<1||qty>maxBuy(state,id))return false;const cost=CROPS[SEED_CROPS[id]].seedPrice*qty;if(!addStack(state.slots,id,qty))return false;state.coins-=cost;logTrade(state,'buy',id,qty,-cost);return true;}
export function sellCrop(state,id,qty){if(!Number.isSafeInteger(qty)||qty<1||qty>maxSell(state,id))return false;let left=qty;for(const slots of [state.slots,state.chest])for(let i=0;i<slots.length&&left;i++){const s=slots[i];if(s?.id!==id)continue;const n=Math.min(left,s.qty);s.qty-=n;left-=n;if(s.qty===0)slots[i]=null;}const income=qty*SELL_PRICES[id];state.coins+=income;logTrade(state,'sell',id,qty,income);return true;}
export function canClaimSeeds(state){return state.rescueDay!==state.day&&state.coins<4&&Object.keys(state.crops).length===0&&Object.keys(CROPS).every(id=>countItem(state,id)===0&&!(state.workTable?.items||[]).includes(id)&&!(state.cauldron?.items||[]).includes(id)&&!(state.press?.items||[]).includes(id)&&countItem(state,CROPS[id].seed)===0)&&seedCapacity(state,'carrotSeed')>=3;}
export function claimSeeds(state){if(!canClaimSeeds(state)||!addStack(state.slots,'carrotSeed',3))return false;state.rescueDay=state.day;logTrade(state,'aid','carrotSeed',3,0);return true;}
function validTradeLog(log,day){if(!Array.isArray(log))return [];return log.filter(v=>v&&Number.isSafeInteger(v.day)&&v.day>=1&&v.day<=day&&Number.isSafeInteger(v.qty)&&v.qty>0&&v.qty<=999&&Number.isSafeInteger(v.coins)&&((v.kind==='buy'&&Object.hasOwn(SEED_CROPS,v.id)&&v.coins===-v.qty*CROPS[SEED_CROPS[v.id]].seedPrice)||(v.kind==='sell'&&Object.hasOwn(SELL_PRICES,v.id)&&v.coins===v.qty*SELL_PRICES[v.id])||(v.kind==='aid'&&v.id==='carrotSeed'&&v.qty===3&&v.coins===0))).slice(-50).map(({day,kind,id,qty,coins})=>({day,kind,id,qty,coins}));}

// Kitchen: paid ingredients are removed once when a job is queued. Ready jobs
// remain in the station if the backpack is full. All state is serializable.
export const cookDuration=id=>RECIPES[id].minutes*DAY_MS/1440;
export function preparedCount(state,id){return countItem(state,id)+(ITEMS[state.carriedDish]?.recipe===id?1:0)+Object.values(state.placedDishes||{}).filter(v=>ITEMS[v]?.recipe===id).length+(state.workTable?.slice?.recipe===id||state.workTable?.result?.recipe===id?1:0)+(state.cauldron?.heat?.recipe===id||state.cauldron?.result?.recipe===id?1:0)+(state.press?.run?.recipe===id||state.press?.result?.recipe===id?1:0)+Object.values(state.kitchen||{}).flat().filter(j=>j.recipe===id).reduce((n,j)=>n+(j.qty||1),0);}
function validKitchen(raw){const result={};for(const station of Object.keys(STATIONS)){if(!Array.isArray(raw?.[station]))continue;let room=COOK_QUEUE_MAX;const jobs=[];for(const j of raw[station]){if(!j||!Object.hasOwn(RECIPES,j.recipe)||RECIPES[j.recipe].station!==station||!Number.isFinite(j.left)||j.left<0)continue;if(j.batch===true){if(!Number.isSafeInteger(j.qty)||j.qty<1||j.qty>room)continue;const total=batchDuration(j.recipe,j.qty);if(j.total!==total||j.left>total)continue;const bounded=(n,max,defaultValue=0)=>Number.isFinite(n)?Math.max(0,Math.min(max,n)):defaultValue;const job={recipe:j.recipe,batch:true,qty:j.qty,total,left:j.left,control:bounded(j.control,100,50),ideal:bounded(j.ideal,total),actions:Math.floor(bounded(j.actions,3)),last:bounded(j.last,total,-1000),quality:Math.floor(bounded(j.quality,3))};if(j.last===-1000)job.last=-1000;jobs.push(job);room-=j.qty;}else if(j.left<=cookDuration(j.recipe)&&room){jobs.push({recipe:j.recipe,left:j.left});room--;}if(!room)break;}if(jobs.length)result[station]=jobs;}return result;}
export function maxCook(state,id){if(!Object.hasOwn(RECIPES,id)||RECIPES[id].station==='tap_barrel')return 0;const r=RECIPES[id],summary=menuSummary(state,state.menu?.day===state.day?state.menu.portions:{});if(!summary?.valid)return 0;let limit=COOK_QUEUE_MAX-(state.kitchen?.[r.station]||[]).reduce((n,j)=>n+(j.qty||1),0);const own=summary.rawNeeded[id]||0;for(const [k,n] of Object.entries(r.needs))limit=Math.min(limit,Math.floor(countItem(state,k)/n),Math.floor((summary.remaining[k]+n*own)/n));return Math.max(0,limit);}
function takeItem(state,id,qty){for(const slots of [state.slots,state.chest])for(let i=0;i<slots.length&&qty;i++){const s=slots[i];if(s?.id!==id)continue;const n=Math.min(qty,s.qty);s.qty-=n;qty-=n;if(s.qty===0)slots[i]=null;}}
export function startCook(state,station,id,qty=1){if(!Object.hasOwn(RECIPES,id)||RECIPES[id].station!==station||!Number.isSafeInteger(qty)||qty<1||qty>maxCook(state,id))return false;for(const [k,n] of Object.entries(RECIPES[id].needs))takeItem(state,k,n*qty);state.kitchen??={};const queue=state.kitchen[station]??=[];for(let i=0;i<qty;i++)queue.push({recipe:id,left:cookDuration(id)});return true;}
export function collectKitchen(state,station,legacyOnly=false){const queue=state.kitchen?.[station];if(!queue)return 0;let count=0;for(let i=0;i<queue.length;){const j=queue[i];if(j.left===0&&(!legacyOnly||!j.batch)&&addStack(state.slots,dishItem(j.recipe,j.quality||0),j.qty||1)){queue.splice(i,1);count+=j.qty||1;}else i++;}if(!queue.length)delete state.kitchen[station];return count;}
export function advanceKitchen(state,elapsed){if(!Number.isFinite(elapsed)||elapsed<0)return false;let changed=false;for(const station of Object.keys(state.kitchen||{})){let time=elapsed;const queue=state.kitchen[station];for(const j of queue){if(j.left<=0)continue;const rate=j.batch?batchRate(station,j.control):1;const spend=Math.min(time,j.left/rate),work=Math.min(j.left,spend*rate);if(j.batch&&isIdeal(station,j.control))j.ideal=Math.min(j.total,j.ideal+work);j.left-=work;time-=spend;if(j.left<1e-7){j.left=0;if(j.batch)j.quality=batchQuality(station,j);changed=true;}if(time<=0)break;}if(collectKitchen(state,station,true))changed=true;}return changed;}

// A batch is one timed operation, with optional active technique.
// Existing per-portion jobs remain readable and finish under their old rules.
export const batchDuration=(id,qty)=>(8+RECIPES[id].minutes*.6+qty*1.3)*1000;
export const jobDuration=j=>j.batch?j.total:cookDuration(j.recipe);
export const isIdeal=(station,value)=>station==='cauldron'?value>=50&&value<=70:station==='juice_press'?value>=55&&value<=80:true;
function batchRate(station,value){if(station==='work_table')return 1;if(isIdeal(station,value))return 1;if(value<35||value>85)return .65;return .85;}
export function batchQuality(station,j){if(!j.actions)return 0;const ratio=j.ideal/j.total;if(station==='work_table')return Math.min(3,j.actions);return ratio>=.8?Math.min(3,j.actions):ratio>=.45?Math.min(2,j.actions):Math.min(1,j.actions);}
export function activeBatch(state,station){return (state.kitchen?.[station]||[]).find(j=>j.left>0)||null;}
export function startBatch(state,station,id,qty=1){if(!Object.hasOwn(RECIPES,id)||RECIPES[id].station!==station||!Number.isSafeInteger(qty)||qty<1||qty>maxCook(state,id)||(state.kitchen?.[station]||[]).length)return false;for(const [k,n] of Object.entries(RECIPES[id].needs))takeItem(state,k,n*qty);state.kitchen??={};const total=batchDuration(id,qty);state.kitchen[station]=[{recipe:id,batch:true,qty,total,left:total,control:station==='juice_press'?45:50,ideal:0,actions:0,last:-1000,quality:0}];return true;}
export function adjustBatch(state,station,delta){const j=activeBatch(state,station);if(!j?.batch||station==='work_table'||![-10,10].includes(delta))return false;j.control=Math.max(0,Math.min(100,j.control+delta));return true;}
export function technique(state,station){const j=activeBatch(state,station);if(!j?.batch||j.actions>=3||!isIdeal(station,j.control))return false;const progress=1-j.left/j.total;const [lo,hi]=[[.08,.38],[.38,.68],[.68,.96]][j.actions]; // Missed windows never block normal cooking.
 // Each third allows one action; a missed third may still be followed by a later action.
 const phase=Math.min(2,Math.floor(progress*3));if(progress<.08||progress>.96||phase<=Math.floor(j.last/Math.max(1,j.total/3))&&j.last>=0)return false;
 j.actions++;j.last=j.total-j.left;return true;}

// Physical preparation table; ingredients are held outside the bag, never copied.
export function emptyTable(){return {items:[],slice:null,result:null};}
export function tableRecipe(items){if(!Array.isArray(items)||!items.length||items.length>3)return null;return Object.keys(RECIPES).find(id=>{const r=RECIPES[id];return r.station==='work_table'&&Object.values(r.needs).reduce((a,b)=>a+b,0)===items.length&&Object.entries(r.needs).every(([k,n])=>items.filter(v=>v===k).length===n);})||null;}
export function sliceQueue(recipe){const ingredients=Object.entries(RECIPES[recipe].needs).flatMap(([id,n])=>Array(n).fill(id));const out=[];for(let i=0;i<10;i++){out.push(ingredients[i%ingredients.length]);if([1,4,7].includes(i))out.push(null);}return out;}
export function validTable(raw){const t=emptyTable();if(!raw||typeof raw!=='object')return t;if(raw.result&&Object.hasOwn(RECIPES,raw.result.recipe)&&RECIPES[raw.result.recipe].station==='work_table'&&Number.isInteger(raw.result.quality)&&raw.result.quality>=0&&raw.result.quality<=3){t.result={recipe:raw.result.recipe,quality:raw.result.quality};return t;}if(raw.slice&&Object.hasOwn(RECIPES,raw.slice.recipe)&&RECIPES[raw.slice.recipe].station==='work_table'){const s=raw.slice,queue=sliceQueue(s.recipe);if(Number.isInteger(s.index)&&s.index>=0&&s.index<queue.length&&Number.isInteger(s.stars)&&s.stars>=0&&s.stars<=3){t.slice={recipe:s.recipe,index:s.index,stars:s.stars,left:Number.isFinite(s.left)?Math.max(0,Math.min(2000,s.left)):2000};return t;}}
 if(Array.isArray(raw.items))t.items=raw.items.filter(id=>Object.hasOwn(CROPS,id)).slice(0,3);return t;}
export function tableAction(state){const t=state.workTable;if(!t||state.carriedDish||t.slice||(state.kitchen?.work_table||[]).length)return false;if(t.result){if(!holdDish(state,dishItem(t.result.recipe,t.result.quality)))return false;t.result=null;return true;}const item=state.slots[state.selected];if(t.items.length<3&&item&&Object.hasOwn(CROPS,item.id)){t.items.push(item.id);if(!--item.qty)state.slots[state.selected]=null;return true;}const id=t.items.at(-1);if(!id||!addStack(state.slots,id,1))return false;t.items.pop();return true;}
export function startTableSlice(state){const t=state.workTable,id=tableRecipe(t?.items);if(!id||t.slice||t.result||(state.kitchen?.work_table||[]).length)return false;const candidate={...state,workTable:{items:[],slice:{recipe:id,index:0,stars:3,left:2000},result:null}};if(!menuSummary(candidate,state.menu?.day===state.day?state.menu.portions:{})?.valid)return false;state.workTable=candidate.workTable;return true;}
export function resolveSlice(state,cut){const t=state.workTable,s=t?.slice;if(!s)return null;const q=sliceQueue(s.recipe),good=q[s.index]!==null;const mistake=good?!cut:cut;if(mistake)s.stars=Math.max(0,s.stars-1);const result={good,mistake,stars:s.stars,processed:q.slice(0,s.index+1).filter(Boolean).length,finished:s.index+1===q.length};if(result.finished){t.result={recipe:s.recipe,quality:s.stars};t.slice=null;}else{s.index++;s.left=2000;}return result;}
export function sliceIntersects(ax,ay,bx,by,x,y,r){const dx=bx-ax,dy=by-ay,d=dx*dx+dy*dy;if(d<1e-8)return false;const u=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/d));return Math.hypot(ax+u*dx-x,ay+u*dy-y)<=r;}

// Cauldron: three ingredient positions, exact recipe, six independent heat rounds.
export const HEAT_ROUND_MS=1000;
export const HEAT_STEPS=6;
export const HEAT_NAMES=['Слабый','Средний','Сильный'];
export function emptyCauldron(){return {items:[],heat:null,result:null};}
export function cauldronRecipe(items){if(!Array.isArray(items)||!items.length||items.length>3)return null;return Object.keys(RECIPES).find(id=>{const r=RECIPES[id];return r.station==='cauldron'&&Object.values(r.needs).reduce((a,b)=>a+b,0)===items.length&&Object.entries(r.needs).every(([k,n])=>items.filter(v=>v===k).length===n);})||null;}
export function heatPattern(recipe){return recipe==='fireStew'?[2,1,2,0,1,2]:[0,1,2,1,0,1];}
// Continuous pointer position is independent from moving zone boundaries.
export function heatWidths(recipe,step){const layouts=[[.30,.40,.30],[.39,.27,.34],[.32,.30,.38],[.26,.39,.35],[.36,.38,.26],[.41,.32,.27]];return layouts[(step+(recipe==='fireStew'?2:0))%layouts.length].slice();}
export function heatZone(recipe,step,position){const w=heatWidths(recipe,step);return position<w[0]?0:position<w[0]+w[1]?1:2;}
export function heatCenter(recipe,step,power){const w=heatWidths(recipe,step);return w.slice(0,power).reduce((a,b)=>a+b,0)+w[power]/2;}
export function validCauldron(raw){const c=emptyCauldron();if(!raw||typeof raw!=='object')return c;const validRecipe=id=>Object.hasOwn(RECIPES,id)&&RECIPES[id].station==='cauldron';if(raw.result&&validRecipe(raw.result.recipe)&&Number.isInteger(raw.result.quality)&&raw.result.quality>=0&&raw.result.quality<=3){c.result={recipe:raw.result.recipe,quality:raw.result.quality};return c;}const h=raw.heat;if(h&&validRecipe(h.recipe)&&Number.isInteger(h.step)&&h.step>=0&&h.step<HEAT_STEPS&&Number.isInteger(h.stars)&&h.stars>=0&&h.stars<=3&&Number.isInteger(h.power)&&h.power>=0&&h.power<=2){const position=Number.isFinite(h.position)?Math.max(0,Math.min(1,h.position)):heatCenter(h.recipe,h.step,h.power);c.heat={recipe:h.recipe,step:h.step,stars:h.stars,power:heatZone(h.recipe,h.step,position),position,left:Number.isFinite(h.left)?Math.max(0,Math.min(HEAT_ROUND_MS,h.left)):HEAT_ROUND_MS};return c;}if(Array.isArray(raw.items))c.items=raw.items.filter(id=>Object.hasOwn(CROPS,id)).slice(0,3);return c;}
export function cauldronActionLabel(state){const c=state.cauldron;if(c.result)return 'Забрать блюдо';if(c.heat)return 'Варится';const selected=state.slots[state.selected];if(cauldronRecipe(c.items)||c.items.length===3)return 'Слить';if(selected&&Object.hasOwn(CROPS,selected.id))return 'Положить';return c.items.length?'Забрать':'Положить';}
export function drainCauldron(state){const c=state.cauldron;if(!c?.items.length||c.heat||c.result)return false;const copy=state.slots.map(s=>s?{...s}:null);for(const id of c.items)if(!addStack(copy,id,1))return false;state.slots=copy;c.items=[];return true;}
export function cauldronAction(state){const c=state.cauldron;if(!c||state.carriedDish||c.heat||(state.kitchen?.cauldron||[]).length)return false;if(c.result){if(!holdDish(state,dishItem(c.result.recipe,c.result.quality)))return false;c.result=null;return true;}const label=cauldronActionLabel(state);if(label==='Слить')return drainCauldron(state);const item=state.slots[state.selected];if(label==='Положить'&&item&&Object.hasOwn(CROPS,item.id)&&c.items.length<3){c.items.push(item.id);if(!--item.qty)state.slots[state.selected]=null;return true;}if(label==='Забрать'){const id=c.items.at(-1);if(!id||!addStack(state.slots,id,1))return false;c.items.pop();return true;}return false;}
export function startCauldronHeat(state){const c=state.cauldron,id=cauldronRecipe(c?.items);if(!id||c.heat||c.result||(state.kitchen?.cauldron||[]).length)return false;const candidate={...state,cauldron:{items:[],heat:{recipe:id,step:0,stars:3,power:heatZone(id,0,.5),position:.5,left:HEAT_ROUND_MS},result:null}};if(!menuSummary(candidate,state.menu?.day===state.day?state.menu.portions:{})?.valid)return false;state.cauldron=candidate.cauldron;return true;}
export function setHeatPower(state,power){const h=state.cauldron?.heat;if(!h||!Number.isInteger(power)||power<0||power>2)return false;return setHeatPosition(state,heatCenter(h.recipe,h.step,power));}
export function setHeatPosition(state,position){const h=state.cauldron?.heat;if(!h||!Number.isFinite(position))return false;h.position=Math.max(0,Math.min(1,position));h.power=heatZone(h.recipe,h.step,h.position);return true;}
export function advanceHeat(state,elapsed){if(!Number.isFinite(elapsed)||elapsed<0)return [];const events=[];let h=state.cauldron?.heat;while(h&&elapsed>=h.left){elapsed-=h.left;const correct=h.power===heatPattern(h.recipe)[h.step];if(!correct)h.stars=Math.max(0,h.stars-1);h.step++;const finished=h.step===HEAT_STEPS;events.push({correct,stars:h.stars,step:h.step,finished});if(finished){state.cauldron.result={recipe:h.recipe,quality:h.stars};state.cauldron.heat=null;h=null;}else{h.left=HEAT_ROUND_MS;h.power=heatZone(h.recipe,h.step,h.position);}}if(h)h.left-=elapsed;return events;}

// A carried serving is a separate, persistent object, never a backpack stack.
export const SERVING_SURFACES=Object.freeze(['f6','f10','f12']);
export const validDish=id=>typeof id==='string'&&Object.hasOwn(ITEMS,id)&&(ITEMS[id].recipe||id==='emptyMug')?id:null;
function validPlacedDishes(raw){const out={};for(const uid of SERVING_SURFACES){const id=validDish(raw?.[uid]);if(id)out[uid]=id;}return out;}
export function holdDish(state,id){if(state.carriedDish||!validDish(id))return false;state.carriedDish=id;state.selected=-1;return true;}
export function selectHandSlot(state,index){if(state.carriedDish||!Number.isInteger(index)||index<0||index>=SLOT_COUNT)return false;if(state.selected===index){state.selected=-1;return true;}const item=state.slots[index];if(item&&validDish(item.id)){if(!holdDish(state,item.id))return false;if(!--item.qty)state.slots[index]=null;return true;}state.selected=index;return true;}
export function heldItem(state){if(state.carriedDish)return state.carriedDish;const id=state.slots[state.selected]?.id;return id&&!['wateringCan','hoe','axe'].includes(id)?id:null;}
export function surfaceAction(state,uid){if(!SERVING_SURFACES.includes(uid))return false;state.placedDishes??={};const onTable=state.placedDishes[uid];if(state.carriedDish){if(onTable)return false;state.placedDishes[uid]=state.carriedDish;state.carriedDish=null;return true;}if(!onTable||!holdDish(state,onTable))return false;delete state.placedDishes[uid];return true;}
export function takeReadyDish(state,station){if(state.carriedDish)return false;const jobs=state.kitchen?.[station],i=jobs?.findIndex(j=>j.left===0)??-1;if(i<0)return false;const j=jobs[i];if(!holdDish(state,dishItem(j.recipe,j.quality||0)))return false;if((j.qty||1)>1){j.qty--;// Keep persisted batch duration consistent after removing one completed portion.
 j.total=batchDuration(j.recipe,j.qty);j.ideal=Math.min(j.ideal,j.total);j.last=Math.min(j.last,j.total);
 }else jobs.splice(i,1);if(!jobs.length)delete state.kitchen[station];return true;}

// Hand-cranked press. Pressure depends on angular work, not tapping.
export const PRESS_SECONDS=8, PRESS_LOW=.36, PRESS_HIGH=.64;
export const emptyPress=()=>({items:[],run:null,result:null});
export function pressRecipe(items){if(!Array.isArray(items)||!items.length||items.length>3)return null;return Object.keys(RECIPES).find(id=>{const r=RECIPES[id];return r.station==='juice_press'&&Object.values(r.needs).reduce((a,b)=>a+b,0)===items.length&&Object.entries(r.needs).every(([k,n])=>items.filter(v=>v===k).length===n);})||null;}
export function validPress(raw){const p=emptyPress(),valid=id=>Object.hasOwn(RECIPES,id)&&RECIPES[id].station==='juice_press',clamp=(n,a,b)=>Math.max(a,Math.min(b,n));if(!raw||typeof raw!=='object')return p;if(raw.result&&valid(raw.result.recipe)&&Number.isInteger(raw.result.quality)&&raw.result.quality>=0&&raw.result.quality<=3){p.result={recipe:raw.result.recipe,quality:raw.result.quality};return p;}const r=raw.run;if(r&&valid(r.recipe)&&Number.isInteger(r.second)&&r.second>=0&&r.second<PRESS_SECONDS&&Number.isInteger(r.stars)&&r.stars>=0&&r.stars<=3&&[r.left,r.pressure,r.goodMs].every(Number.isFinite)){const left=clamp(r.left,0,1000);p.run={recipe:r.recipe,second:r.second,stars:r.stars,left,pressure:clamp(r.pressure,0,1),goodMs:clamp(r.goodMs,0,1000-left)};return p;}if(Array.isArray(raw.items))p.items=raw.items.filter(id=>Object.hasOwn(CROPS,id)).slice(0,3);return p;}
export function pressLabel(state){const p=state.press;if(p.result)return 'Забрать напиток';if(p.run)return 'Отжим';if(pressRecipe(p.items)||p.items.length===3)return 'Очистить';const id=state.slots[state.selected]?.id;return Object.hasOwn(CROPS,id)?'Положить':p.items.length?'Забрать':'Положить';}
export function pressAction(state){const p=state.press;if(!p||state.carriedDish||p.run||(state.kitchen?.juice_press||[]).length)return false;if(p.result){if(!holdDish(state,dishItem(p.result.recipe,p.result.quality)))return false;p.result=null;return true;}const label=pressLabel(state);if(label==='Очистить'){const slots=state.slots.map(s=>s?{...s}:null);for(const id of p.items)if(!addStack(slots,id,1))return false;state.slots=slots;p.items=[];return true;}if(label==='Положить'){const s=state.slots[state.selected];if(!s||!Object.hasOwn(CROPS,s.id))return false;p.items.push(s.id);if(!--s.qty)state.slots[state.selected]=null;return true;}const id=p.items.at(-1);if(!id||!addStack(state.slots,id,1))return false;p.items.pop();return true;}
export function startPress(state){const p=state.press,id=pressRecipe(p?.items);if(!id||state.carriedDish||p.run||p.result||(state.kitchen?.juice_press||[]).length)return false;const candidate={...state,press:{items:[],run:{recipe:id,second:0,stars:3,left:1000,pressure:.5,goodMs:0},result:null}};if(!menuSummary(candidate,state.menu?.day===state.day?state.menu.portions:{})?.valid)return false;state.press=candidate.press;return true;}
export function pressResistance(second){return {loss:.27+.045*second,gain:.115/(1+.09*second)};}
export function crankDelta(from,to){return Math.atan2(Math.sin(to-from),Math.cos(to-from));}
export function advancePress(state,elapsed,radians=0){if(!Number.isFinite(elapsed)||elapsed<=0||!Number.isFinite(radians))return [];let r=state.press?.run;const events=[],speed=Math.max(0,Math.min(14,radians/(elapsed/1000)));while(r&&elapsed>1e-7){const dt=Math.min(20,elapsed,r.left),{loss,gain}=pressResistance(r.second);r.pressure=Math.max(0,Math.min(1,r.pressure+(speed*gain-loss)*dt/1000));if(r.pressure>=PRESS_LOW&&r.pressure<=PRESS_HIGH)r.goodMs+=dt;r.left-=dt;elapsed-=dt;if(r.left<=1e-7){const correct=r.goodMs>=650;if(!correct)r.stars=Math.max(0,r.stars-1);r.second++;const finished=r.second===PRESS_SECONDS;events.push({correct,stars:r.stars,second:r.second,finished});if(finished){state.press.result={recipe:r.recipe,quality:r.stars};state.press.run=null;r=null;}else{r.left=1000;r.goodMs=0;}}}return events;}

// The shelf and tap exchange a single physical mug, never an inventory stack.
export function mugShelfLabel(state){return state.carriedDish==='emptyMug'?'Вернуть кружку':!state.carriedDish&&!heldItem(state)?'Взять кружку':null;}
export function mugShelfAction(state){if(state.carriedDish==='emptyMug'){state.carriedDish=null;return true;}if(!mugShelfLabel(state))return false;return holdDish(state,'emptyMug');}
export function fillMug(state){if(state.carriedDish!=='emptyMug')return false;state.carriedDish='butterBeer';return true;}
