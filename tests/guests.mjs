import fs from 'node:fs';
import {createState,DAY_MS,ITEMS,RECIPES} from '../src/systems/progression.js';
import {createGuests} from '../src/systems/guests.js';
const map=JSON.parse(fs.readFileSync(new URL('../public/maps/tavern.json',import.meta.url),'utf8'));

const assert=(x,m)=>{if(!x)throw Error(m)};
const T=map.tileSize,furniture=map.interior.furniture.map(o=>({...o,xPx:o.x*T,depth:(o.y+o.footprint[1])*T,rect:o.collisionRect?[o.x*T+o.collisionRect[0],o.y*T+o.collisionRect[1],o.collisionRect[2],o.collisionRect[3]]:null}));
const state=createState();state.dayClockMs=DAY_MS*10/24;state.menu={day:1,portions:{goldenSoup:2,moonJuice:2}};
const guests=createGuests({state,map,furniture,free:()=>true,items:ITEMS,recipes:RECIPES});
assert(guests.seatCount()===4,'4 seats');
for(let i=0;i<4;i++)assert(guests.devSpawn(i<2?'goldenSoup':'moonJuice'),'spawn '+i);
assert(!guests.devSpawn(),'no overflow');assert(new Set(state.guests.map(g=>g.chair)).size===4,'unique chairs');assert(guests.available('goldenSoup')===0,'portion reserved');
for(let i=0;i<40;i++)guests.update(1,false);
assert(state.guests.every(g=>g.phase==='waiting'),'all seated');
const order=[...state.guests];for(const g of order){state.carriedDish=g.recipe;assert(guests.serve(g.table),'serve '+g.chair);}
assert(guests.meals().length===4,'4 meals');assert(state.guests.every(g=>g.phase==='eating'),'all eating');assert(Object.keys(state.menu.portions).length===0,'menu depleted');
const serialized=JSON.stringify(state);const restored=JSON.parse(serialized);const resumed=createGuests({state:restored,map,furniture,free:()=>true,items:ITEMS,recipes:RECIPES});
const before=restored.coins;for(let i=0;i<11;i++)resumed.update(1,false);assert(restored.coins===before+60,'all 4 paid');for(let i=0;i<80;i++)resumed.update(1,false);assert(restored.guests.length===0,'all left');assert(restored.coins===before+60,'no duplicate payment');
restored.menu={day:1,portions:{goldenSoup:1}};assert(resumed.devSpawn('goldenSoup'),'chair reused');assert(!resumed.devSpawn('goldenSoup'),'no overbooking');restored.dayClockMs=DAY_MS*22/24;resumed.update(1,false);assert(restored.guests.every(g=>g.phase==='leaving'),'close');assert(!resumed.devSpawn(),'no late arrivals');
console.log('4 seats, concurrent orders, reserved portions, four payments, save/reload, no duplicate payment, seat reuse, closing passed');