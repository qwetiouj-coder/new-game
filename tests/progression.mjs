import assert from 'node:assert/strict';
import {DAY_MS,createState,tickClock,sleepSevenHours,calendarAt,clockLabel,moveSlot,splitSlot,deserialize,CROPS,farmAction,menuSummary,setDailyMenu,buySeeds,sellCrop,maxBuy,maxSell,claimSeeds,canClaimSeeds} from '../src/systems/progression.js';
let s=createState();assert.equal(clockLabel(s),'06:00');assert.equal(s.hp,100);assert.equal('energy' in s,false);tickClock(s,DAY_MS*17/24);assert.equal(clockLabel(s),'23:00');sleepSevenHours(s);assert.equal(s.day,2);assert.equal(clockLabel(s),'06:00');assert.equal(calendarAt(29).season,'summer');assert.equal(calendarAt(113).year,2);assert.ok(moveSlot(s,{area:'slots',index:0},{area:'chest',index:0}));assert.equal(s.chest[0].id,'wateringCan');assert.ok(splitSlot(s,{area:'slots',index:1},{area:'chest',index:1}));assert.equal(s.chest[1].qty,5);assert.equal(s.slots[1].qty,5);assert.ok(moveSlot(s,{area:'chest',index:1},{area:'slots',index:1}));assert.equal(s.slots[1].qty,10);assert.equal(s.chest[1],null);assert.deepEqual(deserialize(JSON.stringify(s)),s);assert.throws(()=>deserialize(JSON.stringify({...s,hp:101})));console.log('progression tests passed');

const legacy=createState();legacy.version=1;legacy.slots[3]=null;const migrated=deserialize(JSON.stringify(legacy));assert.equal(migrated.version,3);assert.equal(migrated.slots[2].id,'hoe');assert.equal(migrated.slots[3].id,'axe');assert.deepEqual(deserialize(JSON.stringify(migrated)),migrated);

for(const [id,c] of Object.entries(CROPS)){
 let q=createState();q.dayClockMs=0;q.selected=1;q.slots[1]={id:c.seed,qty:1};assert.ok(farmAction(q,100));q.selected=0;
 assert.ok(farmAction(q,100));assert.equal(q.water,11);assert.equal(farmAction(q,100),false);
 tickClock(q,DAY_MS/4);assert.equal(q.crops[100].stage,Math.floor(1/c.days));
 tickClock(q,DAY_MS*3/4);
 for(let d=1;d<c.days;d++){assert.ok(farmAction(q,100));tickClock(q,DAY_MS);}
 assert.equal(q.crops[100].stage,4);assert.ok(farmAction(q,100));assert.equal(q.slots.filter(v=>v?.id===id).reduce((a,v)=>a+v.qty,0),c.yield);assert.equal(q.crops[100],undefined);
}
let dry=createState();dry.crops[100]={type:'goldenCarrot',progress:0,stage:0,watered:false};tickClock(dry,DAY_MS);assert.equal(dry.crops[100].stage,0);
let full=createState();full.slots=Array.from({length:30},()=>({id:'carrotSeed',qty:99}));full.crops[100]={type:'goldenCarrot',progress:DAY_MS,stage:4,watered:false};assert.equal(farmAction(full,100),false);assert.equal(full.crops[100].stage,4);
let menu=createState();menu.slots[12]={id:'goldenCarrot',qty:5};menu.chest[0]={id:'crystalTurnip',qty:4};assert.ok(setDailyMenu(menu,{goldenSoup:2,crystalSalad:1}));assert.equal(menuSummary(menu,menu.menu.portions).remaining.goldenCarrot,0);assert.equal(setDailyMenu(menu,{goldenSoup:3}),false);assert.deepEqual(deserialize(JSON.stringify(menu)),menu);tickClock(menu,DAY_MS);assert.deepEqual(menu.menu.portions,{});
let old=createState();old.version=2;old.crops[100]={stage:2,watered:true};old.slots[6]=null;let newer=deserialize(JSON.stringify(old));assert.equal(newer.crops[100].type,'goldenCarrot');assert.equal(newer.crops[100].stage,2);assert.ok(newer.slots.some(v=>v?.id==='moonBerrySeed'));console.log('all crops, daily menu and migration tests passed');

let trade=createState();trade.coins=4;assert.equal(maxBuy(trade,'carrotSeed'),1);assert.equal(buySeeds(trade,'carrotSeed',2),false);assert.equal(trade.coins,4);assert.ok(buySeeds(trade,'carrotSeed',1));assert.equal(trade.coins,0);assert.equal(trade.slots[1].qty,11);
trade.slots[15]={id:'goldenCarrot',qty:3};trade.chest[0]={id:'goldenCarrot',qty:2};assert.ok(setDailyMenu(trade,{goldenSoup:2}));assert.equal(maxSell(trade,'goldenCarrot'),1);assert.equal(sellCrop(trade,'goldenCarrot',2),false);assert.ok(sellCrop(trade,'goldenCarrot',1));assert.equal(trade.coins,2);assert.equal(maxSell(trade,'goldenCarrot'),0);assert.equal(trade.tradeLog.length,2);assert.deepEqual(deserialize(JSON.stringify(trade)),trade);
let noSpace=createState();noSpace.slots=Array.from({length:30},()=>({id:'axe',qty:1}));assert.equal(buySeeds(noSpace,'carrotSeed',1),false);assert.equal(noSpace.coins,100);
let aid=createState();aid.coins=0;aid.slots=Array(30).fill(null);assert.ok(canClaimSeeds(aid));assert.ok(claimSeeds(aid));aid.slots=Array(30).fill(null);assert.equal(claimSeeds(aid),false);tickClock(aid,DAY_MS);assert.ok(claimSeeds(aid));assert.equal(aid.tradeLog.length,2);
let previous=createState();delete previous.tradeLog;delete previous.rescueDay;let restored=deserialize(JSON.stringify(previous));assert.deepEqual(restored.tradeLog,[]);assert.equal(restored.rescueDay,0);console.log('trade, menu protection, capacity and rescue tests passed');
