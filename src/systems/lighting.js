// Cached, world-space lighting. No screen-centred vignette; sprites and terrain share light.
const PRESETS = [
  {label:'Свет: день', outside:[30,44,55,.035], inside:[46,32,28,.19], window:[255,230,167,.24,.68,128], fire:[255,158,66,.08,.28,82]},
  {label:'Свет: вечер', outside:[62,37,67,.24], inside:[48,31,43,.40], window:[255,177,106,.17,.48,126], fire:[255,151,60,.18,.65,108]},
  {label:'Свет: ночь', outside:[13,22,55,.64], inside:[18,20,43,.73], window:[134,175,255,.085,.20,78], fire:[255,156,64,.25,.86,130]}
];
const rgba=(r,g,b,a)=>`rgba(${r},${g},${b},${a})`;
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function radial(g,x,y,rx,ry,rgb,alpha){
  g.save();g.translate(x,y);g.scale(rx,ry);
  const d=g.createRadialGradient(0,0,0,0,0,1);
  for(const [p,a] of [[0,1],[.28,.88],[.58,.42],[.83,.11],[1,0]]) d.addColorStop(p,rgba(...rgb,alpha*a));
  g.fillStyle=d;g.fillRect(-1,-1,2,2);g.restore();
}
function clipRoom(g,room,T){const [x,y,w,h]=room.bounds;g.beginPath();g.rect(x*T,y*T,w*T,h*T);g.clip();}
function beam(g,x,y,len,rgb,alpha){
  // Two overlapping tapered shafts; soft falloff at the ends, pixel-scale edges.
  for(const [scale,strength] of [[1,.37],[.72,.63]]){
    const dx=16, a=7*scale,b=25*scale;
    const d=g.createLinearGradient(x,y,x+dx,y+len);
    d.addColorStop(0,rgba(...rgb,alpha*strength));d.addColorStop(.42,rgba(...rgb,alpha*strength*.85));d.addColorStop(1,rgba(...rgb,0));
    g.fillStyle=d;g.beginPath();g.moveTo(x-a,y);g.lineTo(x+a,y);g.lineTo(x+dx+b,y+len);g.lineTo(x+dx-b,y+len);g.closePath();g.fill();
  }
}
export function createLighting(map,furniture){
  const T=map.tileSize,W=map.width,H=map.height,MW=W*T,MH=H*T,L=map.layers;
  const rooms=map.rooms||[];
  const roomOf=o=>rooms.find(r=>{const [x,y,w,h]=r.bounds;return o.x>=x&&o.x<x+w&&o.y>=y&&o.y<y+h;});
  const indoor=canvas(MW,MH),ig=indoor.getContext('2d');ig.fillStyle='#fff';
  for(let i=0;i<W*H;i++)if(/^(wood_floor_32|stone_floor_32):/.test(L.ground[i]||'')||L.structures[i])ig.fillRect(i%W*T,Math.floor(i/W)*T,T,T);
  const shadow=canvas(MW,MH),sg=shadow.getContext('2d');
  // Contact shadows: independent of camera and drawn under all moving sprites.
  for(const o of furniture){if(o.layer==='wallDecoration'||o.a.group==='fence'||!o.rect)continue;const [x,y,w,h]=o.rect;radial(sg,x+w/2,y+h*.68,w*.61+3,h*.52+3,[28,20,20],.32);radial(sg,x+w/2,y+h*.82,w*.47+1,Math.max(3,h*.28),[34,21,17],.20);}
  // Ambient occlusion on the floor beside actual wooden trim (door gaps stay clear).
  const ao=canvas(MW,MH),ag=ao.getContext('2d');
  for(let i=0;i<W*H;i++){
    const tx=i%W*T,ty=Math.floor(i/W)*T;
    const wall=Boolean(L.structures[i]);
    const hasWall=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&Boolean(L.structures[y*W+x]);
    const col=i%W,row=Math.floor(i/W);
    const shapes=wall?[[0,0,T,T]]:(map.collisionShapes.decor[L.decor[i]]||[]);
    for(const [x,y,w,h] of shapes){
      const cx=tx+x,cy=ty+y;
      if(w>=h){
        if(!wall||!hasWall(col,row+1)){const d=ag.createLinearGradient(0,cy+h,0,cy+h+10);d.addColorStop(0,'rgba(32,23,21,.22)');d.addColorStop(1,'rgba(32,23,21,0)');ag.fillStyle=d;ag.fillRect(cx,cy+h,w,10);}
        if(!wall||!hasWall(col,row-1)){const d=ag.createLinearGradient(0,cy,0,cy-7);d.addColorStop(0,'rgba(32,23,21,.16)');d.addColorStop(1,'rgba(32,23,21,0)');ag.fillStyle=d;ag.fillRect(cx,cy-7,w,7);}
      }
      if(h>=w){for(const [edge,sign] of [[cx,-1],[cx+w,1]]){if(wall&&hasWall(col+sign,row))continue;const d=ag.createLinearGradient(edge,0,edge+sign*9,0);d.addColorStop(0,'rgba(32,23,21,.20)');d.addColorStop(1,'rgba(32,23,21,0)');ag.fillStyle=d;ag.fillRect(Math.min(edge,edge+sign*9),cy,9,h);}}
    }
  }
  ag.globalCompositeOperation='destination-in';ag.drawImage(indoor,0,0);ag.globalCompositeOperation='source-over';sg.drawImage(ao,0,0);
  const lamps=furniture.filter(o=>o.assetId==='oven'&&roomOf(o));
  const windows=furniture.filter(o=>o.assetId==='window'&&roomOf(o));
  const overlays=PRESETS.map(p=>{
    const shade=canvas(MW,MH),g=shade.getContext('2d');
    g.fillStyle=rgba(...p.outside);g.fillRect(0,0,MW,MH);
    const interior=canvas(MW,MH),inside=interior.getContext('2d');inside.fillStyle=rgba(...p.inside);inside.fillRect(0,0,MW,MH);inside.globalCompositeOperation='destination-in';inside.drawImage(indoor,0,0);
    // Replace, rather than add, the outside ambient inside the building.
    g.globalCompositeOperation='destination-out';g.drawImage(indoor,0,0);g.globalCompositeOperation='source-over';g.drawImage(interior,0,0);
    const glow=canvas(MW,MH),cg=glow.getContext('2d');
    for(const [i,target] of [[0,g],[1,cg]]){
      target.globalCompositeOperation=i===0?'destination-out':'source-over';
      for(const o of windows){const [r,b,c,tint,cut,len]=p.window;const x=o.xPx+o.a.w/2,y=o.yPx+o.a.h-5;target.save();clipRoom(target,roomOf(o),T);radial(target,x,y+12,32,40,i?[r,b,c]:[255,255,255],(i?tint:cut)*.7);beam(target,x,y,len,i?[r,b,c]:[255,255,255],i?tint:cut);target.restore();}
      for(const o of lamps){const [r,b,c,tint,cut,range]=p.fire;const x=o.xPx+o.a.w/2,y=o.yPx+o.a.h*.77;target.save();clipRoom(target,roomOf(o),T);radial(target,x,y,range,range*.83,i?[r,b,c]:[255,255,255],i?tint:cut);target.restore();}
      target.globalCompositeOperation='source-over';
    }
    return {shade,glow};
  });
  const shimmer=canvas(MW,MH),fg=shimmer.getContext('2d');for(const o of lamps){fg.save();clipRoom(fg,roomOf(o),T);radial(fg,o.xPx+o.a.w/2,o.yPx+o.a.h*.77,56,47,[255,159,62],.15);fg.restore();}
  let target=[1,0,0],weights=[1,0,0],time=0;const mix=canvas(1,1),mg=mix.getContext('2d');
  function drawMix(g,kind,x,y,w,h,operation){
    const active=weights.filter(a=>a>.0001).length;
    g.save();g.globalCompositeOperation=operation;
    if(active===1){const n=weights.indexOf(Math.max(...weights));g.drawImage(overlays[n][kind],x,y,w,h,0,0,w,h);}
    else{if(mix.width!==w||mix.height!==h){mix.width=w;mix.height=h;}mg.clearRect(0,0,w,h);mg.globalCompositeOperation='lighter';for(let i=0;i<weights.length;i++){mg.globalAlpha=weights[i];mg.drawImage(overlays[i][kind],x,y,w,h,0,0,w,h);}mg.globalAlpha=1;mg.globalCompositeOperation='source-over';g.drawImage(mix,0,0);}
    g.restore();
  }
  return {
    setDaylight(level){const v=Math.max(0,Math.min(1,level));target=v>=.5?[2*v-1,2*(1-v),0]:[0,2*v,1-2*v];},
    update(dt){time+=dt;const k=1-Math.exp(-dt*5);weights=weights.map((a,i)=>a+(target[i]-a)*k);if(weights.every((a,i)=>Math.abs(a-target[i])<.0001))weights=[...target];},
    shadows(g,x,y,w,h){g.drawImage(shadow,x,y,w,h,0,0,w,h);},
    playerShadow(g,x,y){radial(g,x,y-1,12,5,[27,19,18],.38);},
    apply(g,x,y,w,h){drawMix(g,'shade',x,y,w,h,'source-over');drawMix(g,'glow',x,y,w,h,'screen');g.save();g.globalCompositeOperation='screen';g.globalAlpha=(.28*weights[0]+.65*weights[1]+weights[2])*(.48+.18*Math.sin(time*5.2)+.12*Math.sin(time*8.9+.7));g.drawImage(shimmer,x,y,w,h,0,0,w,h);g.restore();}
  };
}
