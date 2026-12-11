// Root & Tankard — persistent woodland, harvesting and map extension.
const NORTH = 16, TILE = 32, MATURE = 4, HITS = 4, FALL_SECONDS = .68;
const POSITIONS = [[14,3],[17,3],[20,4],[23,3],[13,6],[16,7],[20,7],[23,6],[14,9],[17,10],[20,10],[24,9],[13,12],[16,13],[20,13],[23,12],[14,15],[17,15],[21,15],[24,15]];
const FRAMES = {
 spruce:[[31,74,16,15],[76,52,23,38],[124,37,34,54],[178,20,48,71],[241,3,56,88]],
 birch:[[31,79,13,11],[74,55,23,36],[120,40,38,51],[171,21,56,70],[238,6,64,85]]
};
export function expandForestMap(map){
 if(map.forest?.version===1)return map;
 const w=map.width,n=w*NORTH;
 for(const [name,layer] of Object.entries(map.layers)){
  if(!Array.isArray(layer)||layer.length!==w*map.height)throw Error('Неизвестный слой: '+name);
  const added=Array.from({length:n},(_,i)=>name==='ground'?'grass_32:'+((i%w*3+Math.floor(i/w)*5)%9):name==='collision'?0:null);
  map.layers[name]=added.concat(layer);
 }
 map.height+=NORTH;
 for(const room of map.rooms||[]){room.bounds[1]+=NORTH;for(const p of room.entrance||[])p[1]+=NORTH;if(room.futureBed)room.futureBed[1]+=NORTH;}
 for(const f of map.interior.furniture)f.y+=NORTH;
 for(const p of map.farming?.initialPlots||[])p.y+=NORTH;
 map.forest={version:1,northRows:NORTH,positions:POSITIONS.map(([x,y],id)=>({id,x:(x+.5)*TILE,y:(y+.75)*TILE,type:id%2?'birch':'spruce'}))};
 map.name='Стартовая таверна — огород и северный лес';
 return map;
}
export function createForest({state,map,player,save,addStack,renderSlots,note}){
 const points=map.forest.positions;
 const stored=state.forest;
 const fresh=(p)=>({id:p.id,type:p.type,bornDay:state.day-MATURE,cutDay:null,hp:HITS});
 const validTree=(t,p)=>t&&t.id===p.id&&['birch','spruce'].includes(t.type)&&Number.isSafeInteger(t.bornDay)&&(t.cutDay===null||Number.isSafeInteger(t.cutDay))&&Number.isInteger(t.hp)&&t.hp>=0&&t.hp<=HITS;
 const data={version:1,lastDay:Number.isSafeInteger(stored?.lastDay)?stored.lastDay:state.day,serial:Number.isSafeInteger(stored?.serial)?Math.max(0,stored.serial):0,trees:points.map(p=>{const t=stored?.trees?.find(t=>t?.id===p.id);return validTree(t,p)?{...t}:fresh(p);}),drops:Array.isArray(stored?.drops)?stored.drops.filter(d=>d&&Number.isSafeInteger(d.id)&&Number.isFinite(d.x)&&Number.isFinite(d.y)&&Number.isInteger(d.tree)&&points[d.tree]&&Number.isInteger(d.qty)&&d.qty>=1&&d.qty<=3).map(d=>({...d})):[]};
 data.serial=Math.max(data.serial,...data.drops.map(d=>d.id),0);
 state.forest=data;state.forestMapVersion=1;
 const shake=new Map(),fall=new Map(),particles=[];
 let cooldown=0;
 const stage=t=>Math.max(0,Math.min(MATURE,state.day-t.bornDay));
 const rect=p=>[p.x-6,p.y-10,12,12];
 function sync(){
  if(state.day<data.lastDay){const delta=state.day-data.lastDay;for(const t of data.trees){t.bornDay+=delta;if(t.cutDay!==null)t.cutDay+=delta;}}
  for(const t of data.trees)if(t.cutDay!==null&&state.day>t.cutDay){
   t.bornDay=t.cutDay+1;t.cutDay=null;t.hp=HITS;
  }
  data.lastDay=state.day;
 }
 sync();
 function overlaps(x,y,rx,ry,r){return x+rx>r[0]&&x-rx<r[0]+r[2]&&y+ry>r[1]&&y-ry<r[1]+r[3];}
 function blocks(x,y,rx,ry){
  for(const t of data.trees){if(t.cutDay!==null||stage(t)<2||fall.has(t.id))continue;
   const p=points[t.id],r=rect(p);if(!overlaps(x,y,rx,ry,r))continue;
   // If a sapling grew around the player at midnight, let them walk out.
   if(overlaps(player.x,player.y,rx,ry,r)&&Math.hypot(x-p.x,y-(p.y-4))>Math.hypot(player.x-p.x,player.y-(p.y-4)))continue;
   return true;
  }return false;
 }
 function candidates(){
  const out=[],axe=state.slots[state.selected]?.id==='axe'&&!state.carriedDish;
  for(const t of data.trees){if(t.cutDay!==null||fall.has(t.id))continue;
   const p=points[t.id],s=stage(t),r=rect(p),fr=FRAMES[t.type][s],x=Math.max(r[0],Math.min(r[0]+r[2],player.x)),y=Math.max(r[1],Math.min(r[1]+r[3],player.y));
   out.push({id:'tree:'+t.id,kind:'tree',treeId:t.id,x,y,range:32,highlight:r,hit:[p.x-fr[2]/2,p.y-fr[3],fr[2],fr[3]],action:s===MATURE&&axe?'Рубить':null,hint:s<MATURE?'Растёт · '+(s+1)+'/5':'Выбери топор'});
  }
  for(const d of data.drops)if(!fall.has(d.tree))out.push({id:'wood:'+d.id,kind:'wood',dropId:d.id,x:d.x,y:d.y,range:32,highlight:[d.x-9,d.y-9,18,18],hit:[d.x-16,d.y-16,32,32],action:'Подобрать'});
  return out;
 }
 function chip(p,dir,type){
  for(let i=0;i<8;i++){const a=Math.random()*Math.PI*2,v=20+Math.random()*40;particles.push({x:p.x+dir*5,y:p.y-11,vx:Math.cos(a)*v+dir*18,vy:Math.sin(a)*v-25,life:.27+Math.random()*.16,max:.43,color:(type==='spruce'?['#c86b37','#8f4431','#e6a14e']:['#e3c3a2','#b28b6b','#815f4c'])[i%3],size:i%3===0?3:2});}
 }
 function collect(d){
  if(!d||fall.has(d.tree))return false;
  if(!addStack(state.slots,'wood',d.qty))return false;
  data.drops=data.drops.filter(v=>v.id!==d.id);renderSlots();save();return true;
 }
 function perform(target){
  if(target.kind==='wood'){const ok=collect(data.drops.find(d=>d.id===target.dropId));if(!ok)note('Рюкзак заполнен');return ok;}
  const t=data.trees[target.treeId];
  if(!t||t.cutDay!==null||stage(t)!==MATURE||state.slots[state.selected]?.id!=='axe'||state.carriedDish||cooldown>0||fall.has(t.id))return false;
  cooldown=.24;
  const p=points[t.id],dir=player.x<=p.x?1:-1;
  t.hp--;shake.set(t.id,{left:.15,dir});chip(p,dir,t.type);
  if(t.hp<=0){
   t.cutDay=state.day;fall.set(t.id,{elapsed:0,dir,type:t.type});shake.delete(t.id);
   const count=1+Math.floor(Math.random()*3), offsets=[[0,0],[-13,9],[13,9]];
   for(let i=0;i<count;i++)data.drops.push({id:++data.serial,tree:t.id,x:p.x+offsets[i][0],y:p.y+offsets[i][1],qty:1});
  }
  note('');save();return true;
 }
 function update(dt,canCollect){
  sync();dt=Math.max(0,Math.min(.1,dt));cooldown=Math.max(0,cooldown-dt);
  for(const [id,s] of shake){s.left-=dt;if(s.left<=0)shake.delete(id);}
  for(const [id,f] of fall){f.elapsed+=dt;if(f.elapsed>=FALL_SECONDS){fall.delete(id);chip(points[id],f.dir,f.type);}}
  for(let i=particles.length-1;i>=0;i--){const a=particles[i];a.life-=dt;if(a.life<=0){particles.splice(i,1);continue;}a.x+=a.vx*dt;a.y+=a.vy*dt;a.vy+=150*dt;}
  if(canCollect)for(const d of [...data.drops])if(!fall.has(d.tree)&&Math.hypot(d.x-player.x,d.y-player.y)<17)collect(d);
 }
 function drawQueue(ctx,images,cx,cy){
  const q=[];
  for(const t of data.trees){
   const f=fall.get(t.id);if(t.cutDay!==null&&!f)continue;
   const p=points[t.id],s=f?MATURE:stage(t),type=f?f.type:t.type,fr=FRAMES[type][s],im=images['forest_'+type];
   if(!im)continue;
   const [sx,sy,w,h]=fr;
   q.push({depth:p.y,draw:()=>{
    const sh=shake.get(t.id),x=Math.round(p.x-cx),y=Math.round(p.y-cy),offset=sh?Math.round(Math.sin(sh.left*110)*2*sh.left/.15)*sh.dir:0;
    ctx.save();ctx.translate(x+offset,y);
    if(f){const progress=Math.min(1,f.elapsed/FALL_SECONDS);ctx.rotate(f.dir*Math.PI/2*progress*progress);if(progress>.88)ctx.globalAlpha=(1-progress)/.12;}
    ctx.drawImage(im,sx,sy,w,h,Math.round(-w/2),-h,w,h);ctx.restore();
   }});
  }
  for(const d of data.drops){if(fall.has(d.tree))continue;const im=images.held_wood;if(im)q.push({depth:d.y,draw:()=>ctx.drawImage(im,Math.round(d.x-cx-16),Math.round(d.y-cy-16),32,32)});}
  return q;
 }
 function drawParticles(ctx,cx,cy){ctx.save();for(const a of particles){ctx.globalAlpha=Math.min(1,a.life/.12);ctx.fillStyle=a.color;ctx.fillRect(Math.round(a.x-cx),Math.round(a.y-cy),a.size,a.size);}ctx.restore();}
 function stats(){const growing=data.trees.filter(t=>t.cutDay===null&&stage(t)<MATURE).length,cut=data.trees.filter(t=>t.cutDay!==null).length;return {mature:points.length-growing-cut,growing,cut,drops:data.drops.length};}
 function mature(){for(const t of data.trees)if(t.cutDay===null){t.bornDay=state.day-MATURE;t.hp=HITS;}}
 return {sync,blocks,candidates,perform,update,drawQueue,drawParticles,stats,mature};
}
function replace(source,old,next){if(!source.includes(old))throw Error('Лес: не найден участок кода '+old.slice(0,90));return source.replace(old,()=>next);}
export function patchForestSource(path,source){
 if(path==='src/systems/progression.js')return replace(source,'export const ITEMS=Object.freeze({','export const ITEMS=Object.freeze({\n wood:{name:"Древесина",max:99,icon:"forest-wood.png"},');
 if(path==='src/systems/controls.js')return replace(source,"c.kind==='furniture'?","(c.kind==='furniture'||c.kind==='tree')?");
 if(path==='src/game.js'){
  source=replace(source,'const images={};','const images={}; let forest=null;');
  source=replace(source,'for(const [l,t,w,h] of furnitureRects)if(left<l+w&&right>l&&top<t+h&&bottom>t)return false;return true;}','for(const [l,t,w,h] of furnitureRects)if(left<l+w&&right>l&&top<t+h&&bottom>t)return false;return !forest?.blocks(x,y,rx,ry);}');
  source=replace(source,'const gameplay=createGameplay({player:p,free,furniture,lighting,map,release:()=>{keys.clear();release();}});','const gameplay=createGameplay({player:p,free,furniture,lighting,map,release:()=>{keys.clear();release();}});forest=gameplay.forest;');
  source=replace(source,'if(guest)queue.push({depth:guest.depth','queue.push(...forest.drawQueue(ctx,images,cx,cy));if(guest)queue.push({depth:guest.depth');
  source=replace(source,'forEach(o=>o.draw());lighting.apply','forEach(o=>o.draw());forest.drawParticles(ctx,cx,cy);lighting.apply');
  source=replace(source,'sources.player_walk="public/assets/characters/innkeeper/walk.png";','sources.forest_spruce="public/assets/forest/fire-spruce.webp";sources.forest_birch="public/assets/forest/magic-birch.webp";sources.player_walk="public/assets/characters/innkeeper/walk.png";');
  return source;
 }
 if(path==='src/systems/gameplay.js'){
  source="import {createForest} from './forest.js';\n"+source;
  source=replace(source,'state.guest=JSON.parse(raw).guest;','const old=JSON.parse(raw);state.guest=old.guest;state.forest=old.forest;state.forestMapVersion=old.forestMapVersion;if(old.forestMapVersion!==1){const rows=map.forest.northRows;if(state.player)state.player.y+=rows*map.tileSize;state.crops=Object.fromEntries(Object.entries(state.crops).map(([k,v])=>[Number(k)+rows*map.width,v]));}');
  source=replace(source,' function save(){',' const forest=createForest({state,map,player,save:()=>save(),addStack,renderSlots:()=>renderSlots(),note:s=>{$("control-note").textContent=s;}});\n function save(){');
  source=replace(source,'if(!saving||!restored)return false;try','if(!saving||!restored)return false;forest.sync();try');
  source=replace(source,'function render(){const c=','function render(){forest.sync();const c=');
  source=replace(source,'furnitureLabels[o.assetId]});}return out;}','furnitureLabels[o.assetId]});}return out.concat(forest.candidates());}');
  source=replace(source,'guests.update(dt);}syncKitchen();','guests.update(dt);}forest.update(dt,!blocked());syncKitchen();');
  source=replace(source,"actionHold.held=true;if(t?.kind==='plot'","actionHold.held=true;if(t?.kind==='tree'&&t.action&&actionHold.age>=(actionHold.nextTreeHit||.28)){actionHold.nextTreeHit=actionHold.age+.38;perform(t,true);}if(t?.kind==='plot'");
  source=replace(source,"if(blocked()||!t?.action)return false;if(t.kind==='plot')","if(blocked()||!t?.action)return false;if(t.kind==='tree'||t.kind==='wood'){const ok=forest.perform(t);if(ok)refreshTarget();return ok;}if(t.kind==='plot')");
  source=replace(source,'return {update,blocked,restorePosition,save,crops:','return {forest,update,blocked,restorePosition,save,crops:');
  return source;
 }
 return source;
}
export function patchForestDev(code){
 code=replace(code,"['Время','Ресурсы','Ферма','Кухня','Гости','Карта']","['Время','Ресурсы','Ферма','Кухня','Гости','Лес','Карта']");
 code=replace(code," const mapGrid=grid('Карта');"," const fg=grid('Лес');btn(fg,'К лесу',()=>{if(!safe())return false;const x=11.5*map.tileSize,y=13.5*map.tileSize;if(!free(x,y))return false;player.x=x;player.y=y;pinned=null;release();return true;});btn(fg,'Следующий день',()=>{tickClock(state,DAY_MS-state.dayClockMs+DAY_MS/4);forest.sync();});btn(fg,'Все деревья взрослые',()=>{forest.mature();});btn(fg,'Состояние леса',()=>{const f=forest.stats();return 'Взрослых: '+f.mature+' · растут: '+f.growing+' · срублено: '+f.cut+' · древесина: '+f.drops;});\n const mapGrid=grid('Карта');");
 return code;
}
