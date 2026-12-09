import { loadMap, assetUrl } from './shared/world.js';

async function main() {
const map = await loadMap(), sources = {};
const furnitureCatalog = Object.fromEntries(map.interior.catalog.map(a => [a.id, {...a, data: a.file}]));
const W=map.width,H=map.height,T=map.tileSize,L=map.layers,MW=W*T,MH=H*T;
const cv=document.getElementById('game'),ctx=cv.getContext('2d'),view=document.getElementById('view'),pad=document.getElementById('pad'),knob=document.getElementById('knob');
const scene=document.createElement('canvas');scene.width=MW;scene.height=MH;const sc=scene.getContext('2d');sc.imageSmoothingEnabled=false;
const images={}; const keys=new Set();let joy={x:0,y:0},pid=null,debug=false,zoomMode=0,zoom=2,vw=MW,vh=MH,cx=0,cy=0,ready=false;
const marked=L.markers.indexOf('player');const start=marked>=0?marked:Math.floor(H/2)*W+Math.floor(W/2);const spawn={x:(start%W+.5)*T,y:(Math.floor(start/W)+.5)*T};const p={...spawn,dir:'down',moving:false,phase:0};
function collisionRects(tx,ty){if(tx<0||ty<0||tx>=W||ty>=H)return [[0,0,T,T]];const i=ty*W+tx;if(!L.collision[i])return [];if(L.structures[i]||L.terrain[i])return [[0,0,T,T]];const r=map.collisionShapes.decor[L.decor[i]];return r===undefined?[[0,0,T,T]]:r;}
const furniture=map.interior.furniture.map(o=>{const a=furnitureCatalog[o.assetId];const x=o.x*T, y=o.y*T, bottom=y+o.footprint[1]*T;return {...o,a,xPx:x,yPx:bottom-a.h,depth:bottom,rect:o.collisionRect?[x+o.collisionRect[0],y+o.collisionRect[1],o.collisionRect[2],o.collisionRect[3]]:null};});
const furnitureRects=furniture.map(o=>o.rect).filter(Boolean);
const lightPresets=[
  {label:'Свет: день', ambient:'rgba(28,23,18,0.08)', wall:'rgba(44,32,20,0.18)', side:'rgba(30,20,12,0.07)', furnitureA:'rgba(32,20,12,0.14)', furnitureB:'rgba(32,20,12,0.07)', window:'rgba(255,243,210,0.22)', windowFade:'rgba(255,243,210,0)', oven:'rgba(255,184,96,0.16)', vignette:'rgba(18,15,11,0.06)'},
  {label:'Свет: вечер', ambient:'rgba(39,27,22,0.17)', wall:'rgba(58,40,28,0.30)', side:'rgba(40,24,18,0.10)', furnitureA:'rgba(36,22,14,0.18)', furnitureB:'rgba(36,22,14,0.09)', window:'rgba(255,218,172,0.12)', windowFade:'rgba(255,218,172,0)', oven:'rgba(255,170,78,0.23)', vignette:'rgba(25,17,14,0.10)'},
  {label:'Свет: ночь', ambient:'rgba(18,20,32,0.32)', wall:'rgba(12,15,24,0.38)', side:'rgba(8,12,18,0.12)', furnitureA:'rgba(16,14,20,0.22)', furnitureB:'rgba(16,14,20,0.12)', window:'rgba(92,120,180,0.06)', windowFade:'rgba(92,120,180,0)', oven:'rgba(255,166,74,0.28)', vignette:'rgba(10,12,18,0.16)'}
];
let lightMode=0;
function shadowRect(g,x,y,w,h,c1,c2){g.fillStyle=c2;g.fillRect(x+1,y+1,w,h);g.fillStyle=c1;g.fillRect(x+3,y+4,w,h);}
function drawInteriorLighting(ox=0,oy=0){
  const lp=lightPresets[lightMode];
  ctx.fillStyle=lp.ambient;ctx.fillRect(0,0,vw,vh);
  for(const room of map.rooms||[]){
    const [rx,ry,rw,rh]=room.bounds;
    const x=rx*T-ox,y=ry*T-oy,w=rw*T,h=rh*T;
    let g=ctx.createLinearGradient(0,y+T*2,0,y+T*2+42);
    g.addColorStop(0,lp.wall);g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(x,y+T*2,w,42);
    g=ctx.createLinearGradient(x,y,x+12,y);g.addColorStop(0,lp.side);g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(x,y,12,h);
    g=ctx.createLinearGradient(x+w-12,y,x+w,y);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,lp.side);
    ctx.fillStyle=g;ctx.fillRect(x+w-12,y,12,h);
  }
  ctx.save();
  ctx.globalCompositeOperation='screen';
  for(const o of furniture){
    if(o.assetId!=='window')continue;
    const cx=o.xPx+16-ox, startY=o.yPx+18-oy, endY=startY+88;
    const topW=14,bottomW=44;
    const grad=ctx.createLinearGradient(cx,startY,cx,endY);
    grad.addColorStop(0,lp.window);grad.addColorStop(1,lp.windowFade);
    ctx.fillStyle=grad;ctx.beginPath();
    ctx.moveTo(cx-topW/2,startY);ctx.lineTo(cx+topW/2,startY);ctx.lineTo(cx+bottomW/2,endY);ctx.lineTo(cx-bottomW/2,endY);ctx.closePath();ctx.fill();
  }
  ctx.restore();
  let vg=ctx.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*0.35,vw/2,vh/2,Math.max(vw,vh)*0.8);
  vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,lp.vignette);ctx.fillStyle=vg;ctx.fillRect(0,0,vw,vh);
}
function drawFurnitureShadows(ox=0,oy=0){
  const lp=lightPresets[lightMode];
  for(const o of furniture){
    if(o.layer==='wallDecoration')continue;
    let r=o.rect||[o.xPx,o.yPx+o.a.h-Math.max(10,o.footprint[1]*T*.55),o.footprint[0]*T,Math.max(10,o.footprint[1]*T*.55)];
    shadowRect(ctx,r[0]-ox,r[1]-oy,r[2],r[3],lp.furnitureA,lp.furnitureB);
  }
}
function drawDynamicLights(ox=0,oy=0){
  const lp=lightPresets[lightMode];
  ctx.save();ctx.globalCompositeOperation='screen';
  for(const o of furniture){
    if(o.assetId!=='oven')continue;
    const cx=o.xPx+o.a.w/2-ox, cy=o.yPx+30-oy, r=lightMode===2?88:72;
    const g=ctx.createRadialGradient(cx,cy,6,cx,cy,r);
    g.addColorStop(0,lp.oven);g.addColorStop(.35,lp.oven);g.addColorStop(1,'rgba(255,170,80,0)');
    ctx.fillStyle=g;ctx.fillRect(cx-r,cy-r,r*2,r*2);
  }
  ctx.restore();
}
function drawFurniture(g,o,ox=0,oy=0){const a=o.a,im=images['furniture_'+o.assetId],fr=a.frames?.find(f=>f.direction===o.direction);if(fr)g.drawImage(im,fr.x,fr.y,a.w,a.h,o.xPx-ox,o.yPx-oy,a.w,a.h);else if(map.fenceSpriteFit?.[o.assetId]){let [sx,sy,sw,sh,dx,dy,dw,dh]=map.fenceSpriteFit[o.assetId];g.drawImage(im,sx,sy,sw,sh,o.xPx-ox+dx,o.yPx-oy+dy,dw,dh)}else g.drawImage(im,o.xPx-ox,o.yPx-oy,a.w,a.h);}
function free(x,y){const [rx,ry]=map.collisionShapes.footprintHalfSize;const left=x-rx,right=x+rx,top=y-ry,bottom=y+ry;for(let ty=Math.floor(top/T);ty<=Math.floor(bottom/T);ty++)for(let tx=Math.floor(left/T);tx<=Math.floor(right/T);tx++)for(const [a,b,w,h] of collisionRects(tx,ty)){const l=tx*T+a,t=ty*T+b;if(left<l+w&&right>l&&top<t+h&&bottom>t)return false;}for(const [l,t,w,h] of furnitureRects)if(left<l+w&&right>l&&top<t+h&&bottom>t)return false;return true;}
function reset(){Object.assign(p,spawn,{dir:'down',phase:0,moving:false});keys.clear();release();}
function paintMap(){sc.fillStyle='#283c22';sc.fillRect(0,0,MW,MH);for(const layer of ['ground','terrain','plots','structures','decor'])for(let i=0;i<W*H;i++){let ref=L[layer][i];if(!ref)continue;let [id,frame]=ref.split(':'),im=images[id];if(!im)throw Error('Не найдена текстура '+id);let cols=im.width/T,n=Number(frame);sc.drawImage(im,n%cols*T,Math.floor(n/cols)*T,T,T,i%W*T,Math.floor(i/W)*T,T,T);}}
function paintWallDecor(){for(const o of furniture)if(o.layer==='wallDecoration')drawFurniture(sc,o);}
function resize(){let a=view.clientWidth,b=view.clientHeight;if(!a||!b)return;let fit=Math.min(a/MW,b/MH);zoom=zoomMode===1?Math.max(.2,Math.min(fit,4)):zoomMode===2?3:Math.max(1,Math.min(3,Math.floor(Math.min(a/320,b/320))));vw=Math.min(MW,Math.floor(a/zoom));vh=Math.min(MH,Math.floor(b/zoom));cv.width=vw;cv.height=vh;cv.style.width=vw*zoom+'px';cv.style.height=vh*zoom+'px';ctx.imageSmoothingEnabled=false;}
const playerRows={down:0,left:1,right:2,up:3};
function sprite(dir,step){return [Math.floor(step)%4*32,playerRows[dir]*48];}
function tick(dt){let x=joy.x+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),y=joy.y+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);let mag=Math.hypot(x,y);if(mag>1){x/=mag;y/=mag;}if(mag>.08){if(Math.abs(x)>Math.abs(y))p.dir=x>0?'right':'left';else p.dir=y>0?'down':'up';}let ox=p.x,oy=p.y;let dx=x*96*dt,dy=y*96*dt;if(free(p.x+dx,p.y))p.x+=dx;if(free(p.x,p.y+dy))p.y+=dy;p.moving=Math.hypot(p.x-ox,p.y-oy)>.001;p.phase=p.moving?(p.phase+dt*8)%4:0;}
function draw(){cx=Math.max(0,Math.min(MW-vw,Math.round(p.x-vw/2)));cy=Math.max(0,Math.min(MH-vh,Math.round(p.y-vh/2)));ctx.clearRect(0,0,vw,vh);ctx.drawImage(scene,cx,cy,vw,vh,0,0,vw,vh);drawInteriorLighting(cx,cy);drawFurnitureShadows(cx,cy);let px=Math.round(p.x)-cx,py=Math.round(p.y)-cy;const drawPlayer=()=>{ctx.fillStyle='#171d1655';ctx.fillRect(px-10,py-4,20,6);const [sx,sy]=sprite(p.dir,Math.floor(p.phase));ctx.drawImage(images.player_walk,sx,sy,32,48,px-16,py-44,32,48);};let queue=furniture.filter(o=>o.layer!=='wallDecoration').map(o=>({depth:o.depth,draw:()=>drawFurniture(ctx,o,cx,cy)}));queue.push({depth:p.y,draw:drawPlayer});queue.sort((a,b)=>a.depth-b.depth).forEach(o=>o.draw());drawDynamicLights(cx,cy);if(debug){ctx.fillStyle='#e94b4b66';for(let i=0;i<W*H;i++)for(const [a,b,w,h] of collisionRects(i%W,Math.floor(i/W)))ctx.fillRect(i%W*T+a-cx,Math.floor(i/W)*T+b-cy,w,h);for(const [x,y,w,h] of furnitureRects)ctx.fillRect(x-cx,y-cy,w,h);}document.getElementById('status').textContent=`${Math.floor(p.x/T)+1} : ${Math.floor(p.y/T)+1}`;}

let last=0;function loop(t){let dt=Math.min(.033,(t-last)/1000||0);last=t;if(ready){tick(dt);draw()}requestAnimationFrame(loop);}
const allowed=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'];const codes={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d'};function key(e){return codes[e.code]||e.key.toLowerCase()}window.addEventListener('keydown',e=>{let k=key(e);if(allowed.includes(k)){e.preventDefault();keys.add(k)}});window.addEventListener('keyup',e=>keys.delete(key(e)));window.addEventListener('blur',()=>{keys.clear();release()});document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();release()}});
function joystick(e){let r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,limit=r.width*.31,len=Math.hypot(x,y),fac=len>limit?limit/len:1;knob.style.transform=`translate(${x*fac}px,${y*fac}px)`;joy={x:len<6?0:x*fac/limit,y:len<6?0:y*fac/limit};}function release(){pid=null;joy={x:0,y:0};knob.style.transform='';}pad.addEventListener('pointerdown',e=>{if(pid!==null)return;e.preventDefault();pid=e.pointerId;pad.setPointerCapture(pid);joystick(e)});pad.addEventListener('pointermove',e=>{if(e.pointerId===pid)joystick(e)});for(let n of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(n,e=>{if(e.pointerId===pid)release()});
document.getElementById('reset').onclick=reset;document.getElementById('debug').onclick=e=>{debug=!debug;e.target.classList.toggle('active',debug)};document.getElementById('zoom').onclick=e=>{zoomMode=(zoomMode+1)%3;e.target.textContent=['Масштаб: авто','Вся карта','Масштаб: 3×'][zoomMode];resize()};document.getElementById('light').onclick=e=>{lightMode=(lightMode+1)%lightPresets.length;e.target.textContent=lightPresets[lightMode].label;};new ResizeObserver(resize).observe(view);
(async()=>{try{for(const [id,a] of Object.entries(map.customAssets||{}))sources[id]=a.data;for(const a of Object.values(furnitureCatalog))sources['furniture_'+a.id]=a.data;sources.player_walk="public/assets/characters/innkeeper/walk.png";await Promise.all(Object.entries(sources).map(([id,src])=>new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>{images[id]=im;resolve()};im.onerror=()=>reject(Error(id));im.src=assetUrl(src)})));paintMap();paintWallDecor();if(!free(p.x,p.y))throw Error('Стартовая точка заблокирована');resize();ready=true;requestAnimationFrame(loop)}catch(e){let el=document.getElementById('err');el.style.display='block';el.textContent='Ошибка загрузки: '+e.message;}})();
}
main().catch(error => {
  const el = document.getElementById('err');
  el.textContent = 'Ошибка загрузки: ' + error.message;
  el.style.display = 'block';
});
