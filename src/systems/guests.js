import {tavernIsOpen} from './progression.js?v=124';
// Independent visitors, seat reservations, orders, consumption and saved payments.
export function createGuests({state,map,furniture,free,items,recipes,save=()=>{}}){
 const T=map.tileSize,step=8,waitTime=120,eatTime=10,spawnTime=6,speed=56;
 const road={x:Math.round((8.5*T)/step)*step,y:Math.round((map.height-1.5)*T/step)*step};
 const chairList=furniture.filter(o=>o.assetId==='chair'&&o.rect);
 const tables=furniture.filter(o=>o.assetId==='round_table'&&o.rect);
 function path(start,end){
  if(!free(start.x,start.y)||!free(end.x,end.y))return null;
  const key=(x,y)=>x+','+y, root=key(start.x,start.y),goal=key(end.x,end.y),prev=new Map([[root,null]]),q=[start];
  for(let i=0;i<q.length;i++){
   const a=q[i],k=key(a.x,a.y);
   if(k===goal){const out=[];let z=k;while(z!==null){const [x,y]=z.split(',').map(Number);out.push({x,y});z=prev.get(z);}return out.reverse();}
   for(const [dx,dy] of [[0,-step],[-step,0],[step,0],[0,step]]){
    const x=a.x+dx,y=a.y+dy,n=key(x,y);if(prev.has(n)||x<0||y<0||x>=map.width*T||y>=map.height*T)continue;
    if(!free(x,y)||!free(a.x+dx/2,a.y+dy/2))continue;prev.set(n,k);q.push({x,y});
   }
  }return null;
 }
 const seats=[];
 for(const table of tables)for(const chair of chairList){
  if(chair.y!==table.y)continue;
  if(!((chair.x===table.x-1&&chair.direction==='right')||(chair.x===table.x+table.footprint[0]&&chair.direction==='left')))continue;
  const approach={x:Math.round((chair.xPx+T/2)/step)*step,y:Math.ceil((chair.rect[1]+chair.rect[3]+map.collisionShapes.footprintHalfSize[1]+2)/step)*step};
  const route=path(road,approach);if(route&&route.length>1)seats.push({chair,table,route});
 }
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,Number.isFinite(n)?n:lo));
 const findSeat=g=>seats.find(s=>s.chair.uid===g?.chair&&s.table.uid===g?.table);
 const remaining=id=>state.menu?.day===state.day?(state.menu.portions?.[id]||0):0;
 let cooldown=spawnTime;
 const active=g=>g.phase==='entering'||g.phase==='waiting';
 const promised=id=>state.guests.filter(g=>active(g)&&g.day===state.day&&g.recipe===id).length;
 const unlimited=()=>state.dailyMenuEnabled!==undefined;
 const available=id=>unlimited()?(state.dailyMenuEnabled[id]===true?Infinity:0):Math.max(0,remaining(id)-promised(id));
 const raw=Array.isArray(state.guests)?state.guests:state.guest?[state.guest]:[];
 state.guests=[];delete state.guest;
 for(const saved of raw){
  const seat=findSeat(saved);
  if(!saved||!seat||state.guests.some(g=>g.chair===saved.chair)||!Object.hasOwn(recipes,saved.recipe)||!Number.isSafeInteger(saved.day)||!['entering','waiting','eating','leaving'].includes(saved.phase)||(saved.phase==='eating'&&items[saved.meal]?.recipe!==saved.recipe))continue;
  state.guests.push({chair:saved.chair,table:saved.table,recipe:saved.recipe,day:saved.day,phase:saved.phase,elapsed:clamp(saved.elapsed,0,saved.phase==='waiting'?waitTime:saved.phase==='eating'?eatTime:1000),progress:clamp(saved.progress,0,seat.route.length-1),meal:saved.phase==='eating'?saved.meal:null,paid:saved.phase==='leaving'?clamp(saved.paid,0,10000):0});
 }
 function spawn(devRecipe=null){
  if(!tavernIsOpen(state))return false;
  const orders=Object.keys(recipes).filter(id=>available(id)>0&&(!devRecipe||id===devRecipe));
  if(!orders.length)return false;
  const choices=seats.filter(s=>!state.guests.some(g=>g.chair===s.chair.uid));
  if(!choices.length)return false;
  const s=choices[Math.floor(Math.random()*choices.length)],placed=items[state.placedDishes?.[s.table.uid]]?.recipe;
  const recipe=orders.includes(placed)?placed:orders[Math.floor(Math.random()*orders.length)];
  state.guests.push({chair:s.chair.uid,table:s.table.uid,recipe,day:state.day,phase:'entering',elapsed:0,progress:0,meal:null,paid:0});save();return true;
 }
 function leave(g){g.phase='leaving';g.elapsed=0;g.meal=null;save();}
 function pay(g){const quality=items[g.meal]?.quality||0,amount=Math.round(recipes[g.recipe].price*[1,1.15,1.3,1.5][quality]);g.paid=Math.max(0,Math.min(amount,Number.MAX_SAFE_INTEGER-state.coins));state.coins+=g.paid;leave(g);}
 function update(dt,allowSpawn=true){
  dt=clamp(dt,0,1);if(!dt)return;
  // A changed menu can cancel surplus unserved reservations; keep the earliest reservations.
  const quota={};
  for(const g of [...state.guests]){
   const s=findSeat(g);if(!s){state.guests=state.guests.filter(v=>v!==g);save();continue;}
   if(active(g)){
    const count=quota[g.recipe]||0;
    if(!tavernIsOpen(state)||g.day!==state.day||(!unlimited()&&count>=remaining(g.recipe))){leave(g);continue;}
    quota[g.recipe]=count+1;
   }
   g.elapsed+=dt;
   if(g.phase==='entering'){
    g.progress=Math.min(s.route.length-1,g.progress+speed*dt/step);
    if(g.progress===s.route.length-1){g.phase='waiting';g.elapsed=0;save();}
   }else if(g.phase==='waiting'){
    if(g.elapsed>=waitTime)leave(g);
   }else if(g.phase==='eating'){
    if(g.elapsed>=eatTime)pay(g);
   }else if(g.phase==='leaving'){
    g.progress=Math.max(0,g.progress-speed*dt/step);
    if(g.progress<=0){state.guests=state.guests.filter(v=>v!==g);save();}
   }
  }
  if(!allowSpawn)return;
  if(!tavernIsOpen(state)||state.guests.length>=seats.length||!Object.keys(recipes).some(id=>available(id)>0)){cooldown=spawnTime;return;}
  cooldown-=dt;if(cooldown<=0){spawn();cooldown=spawnTime;}
 }
 function reserved(uid){return state.guests.some(g=>g.table===uid&&active(g));}
 function eligible(g){if(!tavernIsOpen(state)||!g||g.phase!=='waiting'||g.day!==state.day||(!unlimited()&&remaining(g.recipe)<=0))return false;const held=state.carriedDish,placed=state.placedDishes?.[g.table];return items[held||placed]?.recipe===g.recipe;}
 function target(uid){return state.guests.filter(g=>g.table===uid&&eligible(g)).sort((a,b)=>b.elapsed-a.elapsed)[0];}
 function label(uid){return target(uid)?'Подать':null;}
 function hint(uid){const waiting=state.guests.filter(g=>g.table===uid&&g.phase==='waiting');return waiting.length?waiting.map(g=>recipes[g.recipe].name).join(' / '):null;}
 function serve(uid){
  const g=target(uid);if(!g)return false;
  const held=state.carriedDish,meal=held||state.placedDishes[uid];if(held)state.carriedDish=null;else delete state.placedDishes[uid];
  if(!unlimited()){const n=remaining(g.recipe)-1;if(n>0)state.menu.portions[g.recipe]=n;else delete state.menu.portions[g.recipe];}
  g.phase='eating';g.elapsed=0;g.meal=meal;g.paid=0;save();return true;
 }
 function view(g){
  const s=findSeat(g);if(!s)return null;
  const seated=g.phase==='waiting'||g.phase==='eating';
  if(seated){const cycle=g.elapsed%2.8,eating=g.phase==='eating'&&cycle<1.5,frame=eating?Math.min(5,Math.floor(cycle*4)):Math.floor(g.elapsed*2)%4;return {...g,x:s.chair.xPx+T/2+(s.chair.direction==='right'?2:-2),y:s.chair.depth-9,depth:s.chair.depth+.1,dir:s.chair.direction,seated:true,animation:eating?'eat':'sit',frame,patience:Math.max(0,1-g.elapsed/waitTime),raised:eating&&frame>=1&&frame<=4};}
  const i=Math.min(s.route.length-2,Math.floor(g.progress)),f=g.progress-i,a=s.route[i],b=s.route[i+1],sign=g.phase==='leaving'?-1:1,dx=(b.x-a.x)*sign,dy=(b.y-a.y)*sign;
  const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f,dir=dx>0?'right':dx<0?'left':dy>0?'down':'up';return {...g,x,y,depth:y,dir,seated:false,animation:'walk',frame:Math.floor(g.elapsed*8)%4,raised:false};
 }
 function views(){return state.guests.map(view).filter(Boolean);}
 function meals(){return views().filter(g=>g.phase==='eating'&&!(g.raised&&recipes[g.recipe].type==='drink'));}
 function endDay(){for(const g of state.guests)if(g.phase==='eating')pay(g);state.guests=[];cooldown=spawnTime;}
 return {update,reserved,label,hint,serve,views,meals,endDay,devSpawn:spawn,available,seatCount:()=>seats.length};
}
