"use strict";
/* ============================================================ THE LIGHT OF THE MAP (v16)
   The interiors of Baldur's Gate are dark, warm, with a pool of light around each candle and dusk in the corners. Ours came
   out as a room under the midday sun: every place as bright as the next one. Here the whole finished picture (ground, rooms
   and objects of any game) gets one light, worked out in 3D:
   · RELIEF: for each pixel, how high it is and which way it looks. NWN's rooms, furniture and areas give it exactly
     (nwn/nwn_render.js, opts.gbuf); the pictures of the other games, by their outline (they stand on their lower edge);
     the rest is flat ground. Black is «nothing»: light does not cross it, so it does not jump from one room to the next.
   · LIGHT = the general light × (corners and contact shade) + the lamps: each one falls with the distance, lights what
     faces it and is stopped by furniture and walls (rays through the relief).
   · The lamps: the flames that NWN's tiles and objects carry, its two room lights per tile, the torches and lanterns of
     the other games, and those put by hand.
   · It is kept as three small pictures (what darkens, what brightens, the glow of the flames) put over the map with
     «multiply», «color-dodge» (= × more than 1) and «lighter»: the screen, the minimap and the exports use the same ones.
   With light inside a room, NWN's pictures are drawn without their sun (LUZ.soft).
   map.lighting = {on, pre, sun, amb, tone, lamp, room, reach, ao, C:{amb,room}, lights:[{id,x,y,z,k,c,r}], ov:{id:{off,k,c,r}}}
   Pixels ↔ metres: px = x·40, py = (SE·y − CE·z)·40 (y towards the viewer, z up). */
const LUZ=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PPM=40, EL=48.6*Math.PI/180, SE=Math.sin(EL), CE=Math.cos(EL);
  // amb: the general light · C: colours of the general and the room light · sun: NWN keeps its sun (outdoors)
  const PRE={
    casa:     {n:['Casa','House'],            i:'🏠', amb:36, room:100, lamp:100, ao:80, C:{amb:[1,.90,.79],  room:[1,.84,.62]}},
    taberna:  {n:['Taberna','Tavern'],        i:'🍺', amb:36, room:110, lamp:115, ao:80, C:{amb:[1,.82,.66],  room:[1,.74,.46]}},
    palacio:  {n:['Palacio','Palace'],        i:'👑', amb:34, room:85, lamp:110, ao:75, C:{amb:[1,.95,.88],  room:[1,.90,.72]}},
    templo:   {n:['Templo','Temple'],         i:'⛪', amb:32, room:85, lamp:115, ao:75, C:{amb:[.84,.90,1],  room:[.92,.94,1]}},
    biblio:   {n:['Biblioteca','Library'],    i:'📚', amb:27, room:80, lamp:120, ao:80, C:{amb:[.96,.86,.78],room:[1,.80,.55]}},
    mazmorra: {n:['Mazmorra','Dungeon'],      i:'⛓', amb:26, room:65, lamp:125, ao:85, C:{amb:[.74,.83,1],  room:[.80,.88,1]}},
    cripta:   {n:['Cripta','Crypt'],          i:'⚰', amb:23, room:55, lamp:125, ao:90, C:{amb:[.76,.93,.88],room:[.74,.96,.84]}},
    cueva:    {n:['Cueva','Cave'],            i:'🪨', amb:27, room:65, lamp:120, ao:85, C:{amb:[.84,.88,1],  room:[.95,.92,.88]}},
    dia:      {n:['Día','Day'],               i:'☀', amb:100, room:0, lamp:25,  ao:45, sun:true, C:{amb:[1,1,1],       room:[1,1,1]}},
    tarde:    {n:['Atardecer','Dusk'],        i:'🌇', amb:86, room:0,  lamp:90,  ao:50, sun:true, C:{amb:[1,.76,.58],   room:[1,.8,.6]}},
    noche:    {n:['Noche','Night'],           i:'🌙', amb:70, room:0,  lamp:130, ao:45, sun:true, C:{amb:[.56,.70,1],   room:[.7,.8,1]}} };
  // the kinds of lamp: strength, reach (m), size (m) of the bright core, colour, glow
  const KIND={ candle:{k:1.35,r:5.5,a:1.1,c:[1,.73,.43],g:.42}, torch:{k:1.55,r:7,a:1.4,c:[1,.66,.34],g:.42}, fire:{k:2.2,r:8.5,a:1.7,c:[1,.64,.34],g:.55}, lamp:{k:1.6,r:8.5,a:2,c:[1,.78,.50],g:.34}, lava:{k:1.3,r:5,a:1.2,c:[1,.34,.10],g:.25},
    ml1:{k:.62,r:8,a:3,z:3.1,room:true}, ml2:{k:1.35,r:7,a:2,z:2.3,room:true}, hand:{k:1.5,r:7,a:1.5,c:[1,.72,.42],g:.0}, dark:{k:1,r:9,a:1,c:[.35,.42,.62],g:0} };
  // dark: the opposite of a lamp. It takes away the general light of the room it is in (not that of its candles) and does not go through its walls
  const m_=()=>state.map, P=()=> m_() && m_().lighting || null, on=()=>{ const p=P(); return !!(p && p.on!==false); };
  const soft=()=>{ const p=P(); return !!(p && p.on!==false && !p.sun); };
  const fresh=pre=>{ const q=PRE[pre]||PRE.casa; return {on:true, pre, sun:!!q.sun, amb:q.amb, room:q.room, lamp:q.lamp, ao:q.ao, tone:0, reach:100, C:{amb:q.C.amb.slice(), room:q.C.room.slice()}, lights:[], ov:{}}; };

  /* ---------------------------------------------------------------- the relief of each picture */
  const G=new Map(), wait=new Set(); let late=false;                    // path of a NWN piece or object → {n, z} canvases at half size
  let chain=Promise.resolve();
  function gOf(path){
    if(G.has(path)) return G.get(path); late=true; if(wait.has(path) || typeof NWN1==='undefined' || !NWN1.ready) return null; wait.add(path);
    const M=NWNI.parse(path)? NWNI : NWNP; chain=chain.then(async()=>{ const me=await M.meta(path); if(!me){ G.set(path,null); return; } if(me.empty){ G.set(path,null); return; }
      const f=me.b.frame, r=await NWNRENDER.render(NWNPIECE.scene(me.b), NWN1.R.base||NWN1.R, {gbuf:true, ppm:PPM/2, frame:{x0:f.x0, top:f.top, W:Math.max(1,Math.round(f.W/2)), H:Math.max(1,Math.round(f.H/2))}, shadows:false, shadowMax:256, chunk:1024, back: M===NWNI && me.b.wall==='b' && !me.ext? 'black' : '', tex:NWNI.tex});
      if(G.size>900) G.clear(); G.set(path,{n:r.n, z:r.z}); }).catch(e=>{ console.warn('LUZ',path,e); G.set(path,null); }).then(()=>{ wait.delete(path); if(!wait.size) touch(0); });
    return null;
  }
  // the same relief, z metres higher
  const RAISED=new Map(), UP=new Map();
  function raised(path, g, z){ const key=path+'|'+z; if(RAISED.has(key)) return RAISED.get(key); const c=document.createElement('canvas'); c.width=g.z.width; c.height=g.z.height; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(g.z,0,0); const s=x.getImageData(0,0,c.width,c.height), d=s.data, a=Math.round(z/64*65535);
    for(let i=0;i<d.length;i+=4) if(d[i+3]){ const v=Math.min(65535,d[i]*256+d[i+1]+a); d[i]=v>>8; d[i+1]=v&255; } x.putImageData(s,0,0); const r={n:g.n,z:c}; if(RAISED.size>200) RAISED.clear(); RAISED.set(key,r); return r; }
  // the ground layer of NWN: its relief and its lamps, again when its tiles change
  function gLayer(L){
    const ver=(L._ver||0)+'|'+(L.own? '' : L.area); if(L._luz && L._luz.ver===ver) return L._luz;
    if(!L._ready || !L._cv || (L.own && NWNBUILD.pumping)){ late=true; return L._luz||null; }
    late=true; if(!L._luzW){ L._luzW=true; const w=L._cv.width, h=L._cv.height;
      const o=L.own, extra={gbuf:true, ppm:PPM/2, shadows:false, shadowMax:256, bg:null, grid:null}; if(o) extra.frame={x0:o.x0/PPM, top:NWNBUILD.topOf(o)-o.y0/PPM, W:Math.ceil(w/2), H:Math.ceil(h/2)};
      const k=L.own? 1 : PPM/(L.opt&&L.opt.ppm||PPM);
      NWN1.renderLayer(L, extra).then(r=>{ const S=[]; for(const q of r.scene.lights||[]){ const g=r.toPx(q.x,q.y,0); S.push({id:q.id, gx:g[0]*2/k, gy:g[1]*2/k, z:q.z, f:q.f||0, k:q.k}); } L._luz={ver, n:r.n, z:r.z, lights:S}; }).catch(e=>{ console.warn('LUZ',e); L._luz={ver, lights:[]}; }).then(()=>{ L._luzW=false; touch(0); }); }
    return L._luz||null;
  }
  // a picture of another game: it stands on its outline and looks at the camera, a little round
  const SIL=new WeakMap();
  const enc=(d,i,z)=>{ const v=Math.max(0,Math.min(65535,Math.round((z+16)/64*65535))); d[i]=v>>8; d[i+1]=v&255; d[i+2]=255; d[i+3]=255; };
  function silhouette(img, flat, sx, sy){                                // sx, sy: map px per px of the picture
    const key=(flat?'f':'u')+sx.toFixed(2)+sy.toFixed(2); let q=SIL.get(img); if(!q) SIL.set(img,q={}); if(q[key]!==undefined) return q[key];
    const iw=img.naturalWidth||img.width, ih=img.naturalHeight||img.height, W=Math.max(1,Math.round(iw*sx/2)), H=Math.max(1,Math.round(ih*sy/2)); if(!iw || !ih || W*H>4e6) return q[key]=null;
    const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d',{willReadFrequently:true}); try{ x.drawImage(img,0,0,W,H); }catch(_e){ return q[key]=null; }
    let s; try{ s=x.getImageData(0,0,W,H); }catch(_e){ return q[key]=null; } const d=s.data, body=new Uint8Array(W*H); let x0=W,x1=-1,y0=H,y1=-1,n=0;
    for(let y=0,i=0;y<H;y++) for(let u=0;u<W;u++,i++){ const a=d[i*4+3], m=Math.max(d[i*4],d[i*4+1],d[i*4+2]); if(a<100 || (a<236 && m<44)) continue; body[i]=1; n++; if(u<x0)x0=u; if(u>x1)x1=u; if(y<y0)y0=y; if(y>y1)y1=y; }
    if(!n) return q[key]=null; const nx=x.createImageData(W,H), nz=x.createImageData(W,H), D=nx.data, Z=nz.data; let bx=0,bn=0; for(let u=x0;u<=x1;u++) if(body[y1*W+u]){ bx+=u; bn++; } bx=bn? bx/bn : (x0+x1)/2;
    const bw=x1-x0+1, bh=y1-y0+1, foot=new Float32Array(W); let gr=0; for(let u=x0;u<=x1;u++){ let y=y1; while(y>=y0 && !body[y*W+u]) y--; const g=y1-0.78*Math.abs(u-bx); if(y>=g-6) gr++; foot[u]=Math.max(y,g); }
    { const r=Math.max(3,Math.round(bw*.07)), f=foot.slice(); for(let pass=0;pass<2;pass++){ const s=f.slice(); for(let u=x0;u<=x1;u++){ let t=0,k=0; for(let v=Math.max(x0,u-r);v<=Math.min(x1,u+r);v++){ t+=s[v]; k++; } f[u]=t/k; } } foot.set(f); }        // a smooth edge: no stripes in the crown of a tree
    const up=1-Math.min(0.6,0.5*bw*(gr/bw)/bh);
    for(let y=y0;y<=y1;y++) for(let u=x0;u<=x1;u++){ const i=y*W+u; if(!body[i]) continue; const j=i*4; let a=0,b=0,e=1;
      if(!flat){ a=(u-(x0+x1)/2)/(bw/2)*0.75; b=-0.72; e=0.62; const l=Math.hypot(a,b,e); a/=l; b/=l; e/=l; }
      D[j]=(a*.5+.5)*255; D[j+1]=(b*.5+.5)*255; D[j+2]=(e*.5+.5)*255; D[j+3]=255; enc(Z,j, flat? 0 : Math.max(0,foot[u]-y)*2/(PPM*CE)*up); }
    const A=document.createElement('canvas'), B=document.createElement('canvas'); A.width=B.width=W; A.height=B.height=H; A.getContext('2d').putImageData(nx,0,0); B.getContext('2d').putImageData(nz,0,0);
    return q[key]={n:A,z:B};
  }

  /* ---------------------------------------------------------------- the relief of the whole map, in the order it is painted */
  let U=0.5, GW=0, GH=0, cn=null, cz=null, kn=null, kz=null;            // U: cells of the relief per px of the map
  function sized(){
    const m=m_(), W=mapPxW(m), H=mapPxH(m); U=0.5; while(Math.max(W,H)*U>3072 || W*H*U*U>5.2e6) U/=2; GW=Math.max(1,Math.ceil(W*U)); GH=Math.max(1,Math.ceil(H*U));
    if(!cn){ cn=document.createElement('canvas'); cz=document.createElement('canvas'); kn=cn.getContext('2d',{willReadFrequently:true}); kz=cz.getContext('2d',{willReadFrequently:true}); }
    if(cn.width!==GW||cn.height!==GH){ cn.width=cz.width=GW; cn.height=cz.height=GH; base=null; }
  }
  let base=null, baseSig='';
  function ground(sig){                                                 // flat, except where it is black
    if(base && baseSig===sig) return base; const w=Math.max(1,Math.ceil(GW/4)), h=Math.max(1,Math.ceil(GH/4)), c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.fillStyle=m_().bgColor||'#000'; x.fillRect(0,0,w,h);
    x.imageSmoothingQuality='high'; if(terrainCanvas.width) x.drawImage(terrainCanvas,0,0,w,h); const s=x.getImageData(0,0,w,h), d=s.data; for(let i=0;i<d.length;i+=4){ const v=Math.max(d[i],d[i+1],d[i+2])>9; enc(d,i,0); d[i+2]=v?255:0; } x.putImageData(s,0,0); base=c; baseSig=sig; return c;
  }
  function relief(layerSig){
    kn.setTransform(1,0,0,1,0,0); kz.setTransform(1,0,0,1,0,0); kn.imageSmoothingEnabled=kz.imageSmoothingEnabled=false; kn.fillStyle='rgb(128,128,255)'; kn.fillRect(0,0,GW,GH); kz.drawImage(ground(layerSig),0,0,GW,GH);
    const put=(g,x,y,w,h,fh,fv,sx,sw)=>{ if(!g) return; const a=Math.round(x*U), b=Math.round(y*U), c=Math.max(1,Math.round((x+w)*U)-a), e=Math.max(1,Math.round((y+h)*U)-b);
      for(const [k,im] of [[kn,g.n],[kz,g.z]]){ if(!im) continue; const s0=sx? sx*im.width : 0, s1=sw? sw*im.width : im.width; if(fh||fv){ k.save(); k.translate(a+(fh?c:0),b+(fv?e:0)); k.scale(fh?-1:1,fv?-1:1); k.drawImage(im,s0,0,s1,im.height,0,0,c,e); k.restore(); } else k.drawImage(im,s0,0,s1,im.height,a,b,c,e); } };
    UP.clear(); const m=m_(); for(const L of m.terrainLayers) if(L.kind==='nwnground' && L.visible!==false && !(typeof isOver==='function' && isOver(L))){ const g=gLayer(L); if(g && g.n) put(g,-(L.ox||0),-(L.oy||0),L._cv.width,L._cv.height); }
    // paintObjects gives each thing in its order; here its relief is put instead of its picture
    const item=it=>{ const o=it.o; if(it.p){ const p=it.p; if(p.shadow || p.mode==='amplify') return; const sx=o.w/it.img.mw, sy=o.h/it.img.mh, g=silhouette(p.cv, !!p.ground, sx, sy); if(!g) return; const W=p.cv.width, H=p.cv.height, a=it.st? it.st.x0 : 0, b=it.st? it.st.x1 : W; let lx=p.x+a, ly=p.y; if(o.flipH) lx=it.img.mw-(lx+b-a); if(o.flipV) ly=it.img.mh-(ly+H); put(g,o.x+lx*sx,o.y+ly*sy,(b-a)*sx,H*sy,o.flipH,o.flipV,a/W,(b-a)/W); return; }
      if(NWNI.isKey(o.path) || NWNP.isKey(o.path)){ let g=gOf(o.path); const me=o.zo>0 && NWNP.isKey(o.path)? NWNP.metaNow(o.path) : null;
        if(g && me && me.small){ const f=NWNP.footOf(o), x=Math.round(f[0]*U), y=Math.round(f[1]*U); if(x>=0&&y>=0&&x<GW&&y<GH){ const d=kz.getImageData(x,y,1,1).data, z=Math.round(((d[0]*256+d[1])/65535*64-16)*10)/10; if(d[2] && z>.15 && z<2.2){ UP.set(o.id,z); g=raised(o.path,g,z); } } }   // on a table: as high as the table
        put(g,o.x,o.y,o.w,o.h,o.flipH,o.flipV); return; }
      const im= it.img || (typeof POR2!=='undefined' && POR2.isObj(o)? POR2.objImage(o) : typeof TOEE!=='undefined' && TOEE.isObj(o)? TOEE.objImage(o) : state.imgCache.get(o.path)); if(!im){ if(state.files.has(o.path)) late=true; return; }
      put(silhouette(im, (o.sortY!=null && o.sortY<FLOOR_K) || (typeof POR2!=='undefined' && POR2.isPiece(o)), o.w/(im.naturalWidth||im.width), o.h/(im.naturalHeight||im.height)),o.x,o.y,o.w,o.h,o.flipH,o.flipV); };
    paintObjects({luz:item}, m.objects.filter(effVisible), 1, v=>v, v=>v, ()=>null, null);
  }

  /* ---------------------------------------------------------------- the lamps of the map */
  // the picture of a lamp post: where its foot and its flame are (0…1): the brightest warm spot of its upper half
  const HEAD=new WeakMap();
  function head(img){
    let r=HEAD.get(img); if(r!==undefined) return r; const iw=img.naturalWidth||img.width, ih=img.naturalHeight||img.height; if(!iw||!ih) return null; const k=Math.max(1,Math.max(iw,ih)/200), W=Math.max(1,Math.round(iw/k)), H=Math.max(1,Math.round(ih/k)), c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(img,0,0,W,H); const d=x.getImageData(0,0,W,H).data; let y0=H,y1=-1,n=0;
    const solid=i=>d[i+3]>=100 && !(d[i+3]<236 && Math.max(d[i],d[i+1],d[i+2])<44); for(let y=0;y<H;y++) for(let u=0;u<W;u++) if(solid((y*W+u)*4)){ if(y<y0)y0=y; if(y>y1)y1=y; n++; } if(!n){ HEAD.set(img,null); return null; }
    let best=0; const lim=y0+(y1-y0)*.6, val=i=>(d[i]*.5+d[i+1]*.4+d[i+2]*.1)+Math.max(0,d[i]-d[i+2])*.35; for(let y=y0;y<=lim;y++) for(let u=0;u<W;u++){ const i=(y*W+u)*4; if(solid(i)) best=Math.max(best,val(i)); }
    let sx=0,sy=0,sw=0; for(let y=y0;y<=lim;y++) for(let u=0;u<W;u++){ const i=(y*W+u)*4; if(!solid(i)) continue; const v=val(i); if(v<best*.86) continue; sx+=u*v; sy+=y*v; sw+=v; } r={x:(sx/sw+.5)/W, y:(sy/sw+.5)/H, foot:(y1+1)/H}; HEAD.set(img,r); return r;
  }
  const NAME=/vela|candle|candel|farol|lantern|lamp|antorcha|torch|sconce|brasero|brazier|hoguera|bonfire|campfire|chandel/i, NOFIRE=/apagad|unlit|broken|rot[ao]/i;
  const kindOf=s=>/hoguera|bonfire|campfire|brasero|brazier|chimenea|fireplace/i.test(s)? 'fire' : /antorcha|torch/i.test(s)? 'torch' : /vela|candle|candel/i.test(s)? 'candle' : 'lamp';
  function lamps(){
    const m=m_(), p=P(), out=[]; if(!p) return out; const add=(id,x,y,z,k,f,o)=>out.push({id,x,y,z,k,f:f||0,o,auto:true});
    for(const L of m.terrainLayers) if(L.kind==='nwnground' && L.visible!==false && L._luz) for(const q of L._luz.lights||[]) add(L.id+q.id, q.gx-(L.ox||0), q.gy-(L.oy||0), q.z, q.k, q.f);
    const rest=[];
    for(const o of m.objects){ if(!effVisible(o) || o.edOnly) continue; const M=NWNI.isKey(o.path)? NWNI : NWNP.isKey(o.path)? NWNP : null; if(!M){ rest.push(o); continue; }
      const me=M.metaNow(o.path); if(!me){ late=true; M.meta(o.path).then(()=>touch(0)); continue; } const [fx,fy]=M.footOf(o), s=o.w/me.W, ca=Math.cos(me.ang||0), sa=Math.sin(me.ang||0), up=o.zo>0 && me.small? UP.get(o.id)||0 : 0; let n=0;   // on a table: its foot is higher
      const at=(q,k)=>{ const x=ca*q[0]-sa*q[1], y=sa*q[0]+ca*q[1]; add('o'+o.id+'.'+(n++), fx+x*PPM*s, fy+(-SE*y+CE*up)*PPM*s, q[2]*s+up, k, 0, o); };
      for(const q of me.lights||[]) at(q.p,q.k); if(M===NWNP && !n){ const nm=NWNP.nameOf(o.path); if((NAME.test(nm)||/plc_(torch|cndl|candl|lamp|lantrn)/i.test(o.path)) && !NOFIRE.test(nm)) at(/chimenea|fireplace/i.test(nm)? [0,-.55,.45] : [0,0,Math.max(.12,me.h*.92)],kindOf(nm)); } }
    if(typeof ARLIGHT!=='undefined' && rest.length){ const seen=new Set(); let i=0; for(const q of ARLIGHT.detect({...m, objects:rest},1,true)){ const o=q.o; seen.add(o.id); const gy=o.y+o.h*.95; add('o'+o.id+'.'+(i++), q.x, Math.max(q.y,gy), Math.max(.1,(gy-q.y)/(PPM*CE)), kindOf(q.name), 0, o); }
      for(const o of rest) if(!seen.has(o.id) && !isMdlKey(o.path) && ARLIGHT.isLightName(o.path.split(/[\\/]/).slice(-2).join(' '))){ const im=state.imgCache.get(o.path), h=im && head(im); if(!h){ if(state.files.has(o.path)) late=true; continue; } const fx=o.flipH? 1-h.x : h.x; add('o'+o.id+'.0', o.x+o.w*fx, o.y+o.h*h.foot, Math.max(.2,(h.foot-h.y)*o.h/(PPM*CE)), kindOf(o.path), 0, o); } }
    // what was cut away with the front walls gives no light: a flame has something right under it
    const seen=L=>{ const x=Math.round(L.x*U), y=Math.round((L.y-CE*L.z*PPM)*U), n=Math.max(2,Math.round(PPM*U*.3)); if(x<0||y<0||x>=GW||y>=GH) return true; const w=5, d=kz.getImageData(Math.max(0,x-2),y,w,n).data; for(let i=0;i<d.length;i+=4) if(d[i+2] && Math.abs((d[i]*256+d[i+1])/65535*64-16-L.z)<.5) return true; return false; };
    for(let i=out.length-1;i>=0;i--){ const L=out[i]; if((L.o && !NWNI.isKey(L.o.path)) || !kz) continue; if((KIND[L.k]||{}).room){ const x=Math.round(L.x*U), y=Math.round(L.y*U); if(x>=0&&y>=0&&x<GW&&y<GH && !kz.getImageData(x,y,1,1).data[2]) out.splice(i,1); else { L.z=L.f+KIND[L.k].z; let h=7; for(const c of L.id) h=(h*33+c.charCodeAt(0))>>>0; L.vary=.45+((h%97)/97)*.95; } } else if(!seen(L)) out.splice(i,1); else { const x=Math.round(L.x*U), y=Math.round((L.y-CE*L.f*PPM+PPM*SE*1.1)*U); if(x>=0&&y>=0&&x<GW&&y<GH && !kz.getImageData(x,y,1,1).data[2]){ L.dim=1; L.vary=.6; } } }   // on a front wall: its flame is not seen, only what it lights
    // several flames together (a candelabrum) are one lamp, a little stronger
    const keep=[]; for(const L of out){ if(L.k[0]!=='m'){ const q=keep.find(K=>K.k===L.k && Math.hypot(K.x-L.x,K.y-L.y)<26 && Math.abs(K.z-L.z)<.7); if(q){ q.n=(q.n||1)+1; q.x+=(L.x-q.x)/q.n; q.y+=(L.y-q.y)/q.n; q.z=Math.max(q.z,L.z); continue; } } keep.push(L); }
    for(const L of keep){ const v=p.ov && p.ov[L.id]; if(v){ L.off=!!v.off; L.kk=v.k; L.c=v.c; L.rr=v.r; } }
    for(const L of p.lights||[]) keep.push({...L, kk:L.k, rr:L.r, k:L.dark? 'dark' : 'hand', f:0, auto:false, off:!!L.off});
    return keep;
  }
  const own=L=>L.auto? (P().ov||(P().ov={}))[L.id]||(P().ov[L.id]={}) : P().lights.find(q=>q.id===L.id);
  const val=L=>{ const K=KIND[L.k]||KIND.lamp, p=P(); return {k:(L.kk!=null? L.kk/100 : 1)*(L.vary||1)*K.k*(1+.22*Math.min(4,(L.n||1)-1))*(L.k==='dark'? 100 : K.room? p.room : p.lamp)/100, r:(L.rr!=null? L.rr : K.r)*(L.k==='dark'? 100 : p.reach)/100, a:K.a, c:L.c||K.c||p.C.room, g:K.room||L.dim||L.k==='hand'? 0 : K.g, room:!!K.room}; };

  /* ---------------------------------------------------------------- the light, on the graphics card */
  const VS=`#version 300 es
in vec2 p; uniform vec4 uBox; void main(){ gl_Position=vec4(mix(uBox.xy,uBox.zw,p)*2.0-1.0,0.0,1.0); }`;
  const LIB=`#version 300 es
precision highp float; precision highp int; uniform sampler2D uN, uZ; uniform vec2 uS; uniform float uQ; out vec4 o;   // uS: size · uQ: cells per metre
const float SE=${SE.toFixed(6)}, CE=${CE.toFixed(6)};
float zof(vec4 h){ return floor(h.r*255.0+0.5)*256.0*64.0/65535.0+floor(h.g*255.0+0.5)*64.0/65535.0-16.0; }
vec4 H(ivec2 c){ return texelFetch(uZ,clamp(c,ivec2(0),ivec2(uS)-1),0); }
vec3 world(vec2 c, float z){ return vec3(c.x/uQ,(c.y/uQ+CE*z)/SE,z); }                                        // y towards the viewer
vec2 proj(vec3 w){ return vec2(w.x,SE*w.y-CE*w.z)*uQ; }
vec3 nor(ivec2 c){ vec3 n=texelFetch(uN,c,0).rgb*2.0-1.0; n.y=-n.y; return normalize(n); }
float rnd(vec2 c){ return fract(52.9829189*fract(dot(c,vec2(0.06711056,0.00583715)))); }
ivec2 cell(){ return ivec2(gl_FragCoord.xy); }`;
  // corners and contact: what rises around each point, near and in the room; the edge of the room darkens too
  const AO=LIB+`
uniform float uIn;
void main(){ ivec2 c=cell(); vec4 h=H(c); float z=zof(h); vec3 w=world(vec2(c)+0.5,z), n=nor(c); float a0=rnd(vec2(c))*6.2832, s1=0.0, s2=0.0, v=0.0;
  for(int i=0;i<14;i++){ float t=(float(i)+0.5)/14.0, a=a0+float(i)*2.39996, r=0.75*sqrt(t); vec2 d=vec2(cos(a),sin(a)*SE)*r*uQ; vec4 q=H(c+ivec2(d)); vec3 e=world(vec2(c)+0.5+d,zof(q))-w; float l=length(e); s1+=max(0.0,dot(n,e/max(l,1e-3))-0.12)*smoothstep(1.3,0.35,l); }
  for(int i=0;i<16;i++){ float t=(float(i)+0.5)/16.0, a=a0+float(i)*2.39996+1.0, r=3.0*sqrt(t); vec2 d=vec2(cos(a),sin(a)*SE)*r*uQ; vec4 q=H(c+ivec2(d)); if(q.b<0.5){ v+=1.0-t*0.6; continue; } vec3 e=world(vec2(c)+0.5+d,zof(q))-w; float l=length(e); s2+=max(0.0,dot(n,e/max(l,1e-3))-0.10)*smoothstep(4.2,0.8,l); }
  float near=clamp(1.0-s1/14.0*3.5,0.0,1.0), far=clamp(1.0-s2/16.0*1.9,0.0,1.0), edge=1.0-uIn*0.62*smoothstep(0.0,9.0,v);
  o=vec4(near,far,edge,1.0); }`;
  // one lamp: distance, side, and the rays that what stands between stops
  const LAMP=LIB+`
uniform vec4 uL; uniform vec3 uCol; uniform vec4 uK;                                                     // uL: x,y,z,floor · uK: strength, reach, core, room light
void main(){ ivec2 c=cell(); vec4 h=H(c); float z=zof(h); vec3 n=nor(c), w=world(vec2(c)+0.5,z)+n*0.05; float j=rnd(vec2(c)), j2=rnd(vec2(c)+37.0);
  vec3 L=uL.xyz+vec3(j-0.5,j2-0.5,0.0)*(uK.w>0.5? 0.7 : 0.22), d=L-w; float len=length(d); if(len>uK.y) discard; vec3 u=d/max(len,1e-3);
  float win=1.0-pow(len/uK.y,2.0), att=win*win/(1.0+pow(len/uK.z,2.0)), wrap=uK.w>0.5? 0.45 : 0.22, f=clamp((dot(n,u)+wrap)/(1.0+wrap),0.0,1.0); if(len<0.35) f=mix(1.0,f,len/0.35); float e=att*f; if(e<0.002) discard;
  int N=int(clamp(len/0.2,5.0,34.0)); float oc=0.0, hole=0.0, st=len/float(N);
  for(int i=0;i<N;i++){ float t=(float(i)+j)*st; if(t>len-0.22) break; vec3 q=w+u*t; vec4 s=H(ivec2(proj(q))); float dz=zof(s)-q.z; if(s.b>0.5) oc=max(oc,smoothstep(0.10,0.24,dz)*(1.0-smoothstep(0.85,1.5,dz)));
    vec4 g=H(ivec2(proj(vec3(q.xy,uL.w)))); if(g.b<0.5) hole+=st; }
  float v=(1.0-oc*(uK.w>0.5? 0.80 : 0.92))*exp(-max(0.0,hole-0.25)*3.2); o=vec4(uCol*uK.x*e*v,0.0); }`;
  // a patch of gloom: flat inside, soft at its edge; the black between two rooms stops it and the top of the walls stays as it was. It goes in the alpha of the lamps' picture
  const DARK=LIB+`
uniform vec4 uL; uniform vec3 uCol; uniform vec4 uK;
void main(){ ivec2 c=cell(); float z=zof(H(c)); vec3 w=world(vec2(c)+0.5,z); vec2 d=uL.xy-w.xy; float len=length(d); if(len>uK.y) discard;
  int N=int(clamp(len/0.2,3.0,60.0)); float hole=0.0, st=len/float(N), j=rnd(vec2(c)); for(int i=0;i<N;i++){ vec2 q=w.xy+d*(float(i)+j)/float(N); if(H(ivec2(proj(vec3(q,uL.w)))).b<0.5) hole+=st; }
  o=vec4(0.0,0.0,0.0,uK.x*(1.0-smoothstep(uK.y*0.6,uK.y,len))*(1.0-smoothstep(2.5,3.3,z-uL.w))*exp(-max(0.0,hole-0.25)*6.0)); }`;
  // the grain of the rays goes, the edges of things stay
  const BLUR=LIB+`
uniform sampler2D uT; uniform vec2 uD;
void main(){ ivec2 c=cell(); float z=zof(H(c)); vec3 n=nor(c); vec4 s=vec4(0.0); float k=0.0; for(int i=-4;i<=4;i++){ ivec2 q=clamp(c+ivec2(uD)*i,ivec2(0),ivec2(uS)-1); float w=exp(-float(i*i)*0.09)*exp(-abs(zof(H(q))-z-(uD.y>0.5? -float(i)*0.0 : 0.0))*3.5)*(0.15+max(0.0,dot(nor(q),n))); s+=texelFetch(uT,q,0)*w; k+=w; } o=s/max(k,1e-4); }`;
  const MIX=LIB+`
uniform sampler2D uT, uA; uniform vec3 uAmb; uniform float uAo, uIn, uWhat;
void main(){ ivec2 c=cell(); vec3 n=nor(c); vec4 h=H(c), a=texelFetch(uA,c,0); float z=zof(h);
  float near=mix(1.0,a.r,uAo), far=mix(1.0,a.g*a.b,uAo), key=0.90+0.22*dot(n,normalize(vec3(-0.55,0.35,0.75))), top=1.0-uIn*0.42*smoothstep(1.4,3.6,z);
  vec4 t=texelFetch(uT,c,0); vec3 L=uAmb*near*near*far*key*top*(1.0-min(t.a,0.94))+t.rgb*mix(1.0,near,0.75)*mix(1.0,far,0.25); if(h.b<0.5) L=min(L,vec3(1.0)); L=L/(1.0+max(vec3(0.0),L-1.0)*0.30);
  float r=(rnd(vec2(c)+11.0)-0.5)/255.0; o= uWhat<0.5? vec4(clamp(L,0.0,1.0)+r,1.0) : vec4(max(vec3(0.0),1.0-1.0/max(L,vec3(1.0)))+r*step(1.004,L),1.0); }`;
  const GLOW=LIB+`
uniform vec4 uL; uniform vec3 uCol; uniform vec4 uK;
void main(){ vec2 s=proj(uL.xyz); float d=length(gl_FragCoord.xy-s)/uQ, hid=smoothstep(0.35,0.8,zof(H(ivec2(s)))-uL.z); float g=uK.x*(0.55*exp(-d*d*18.0)+0.30*exp(-d*d*2.2)+0.10*exp(-d*1.6))*smoothstep(uK.y,0.0,d)*(1.0-hid); o=vec4(uCol*g+(rnd(gl_FragCoord.xy)-0.5)/255.0,1.0); }`;
  let gl=null, cv=null, PR=null, T=null, lost=false;
  function setup(){
    if(gl && !gl.isContextLost()) return true; if(lost) return false; cv=document.createElement('canvas'); gl=cv.getContext('webgl2',{antialias:false, premultipliedAlpha:false, preserveDrawingBuffer:true}); if(!gl || !gl.getExtension('EXT_color_buffer_float')){ if(gl && gl.getExtension('EXT_color_buffer_half_float')){} else { lost=true; gl=null; toast(X('Este navegador no puede calcular la iluminación (falta WebGL2)','This browser cannot work out the lighting (no WebGL2)'),true); return false; } }
    const mk=fs=>{ const sh=(t,s)=>{ const q=gl.createShader(t); gl.shaderSource(q,s); gl.compileShader(q); if(!gl.getShaderParameter(q,gl.COMPILE_STATUS)) throw new Error('LUZ '+gl.getShaderInfoLog(q)); return q; }, g=gl.createProgram(); gl.attachShader(g,sh(gl.VERTEX_SHADER,VS)); gl.attachShader(g,sh(gl.FRAGMENT_SHADER,fs)); gl.bindAttribLocation(g,0,'p'); gl.linkProgram(g); if(!gl.getProgramParameter(g,gl.LINK_STATUS)) throw new Error('LUZ '+gl.getProgramInfoLog(g));
      const u={}; for(let i=0,n=gl.getProgramParameter(g,gl.ACTIVE_UNIFORMS);i<n;i++){ const a=gl.getActiveUniform(g,i); u[a.name]=gl.getUniformLocation(g,a.name); } return {g,u}; };
    PR={ao:mk(AO), lamp:mk(LAMP), dark:mk(DARK), blur:mk(BLUR), mix:mk(MIX), glow:mk(GLOW)}; const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0); T=null; return true;
  }
  function targets(){
    if(T && T.w===GW && T.h===GH) return; if(T) for(const q of T.all){ gl.deleteTexture(q.t); if(q.f) gl.deleteFramebuffer(q.f); } cv.width=GW; cv.height=GH; const all=[];
    const tx=(fmt,fb)=>{ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.texStorage2D(gl.TEXTURE_2D,1,fmt,GW,GH); for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST); for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE); const q={t}; if(fb){ q.f=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,q.f); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); } all.push(q); return q; };
    T={w:GW,h:GH,all, n:tx(gl.RGBA8), z:tx(gl.RGBA8), a:tx(gl.RGBA8,1), a2:tx(gl.RGBA8,1), l:tx(gl.RGBA16F,1), l2:tx(gl.RGBA16F,1), out:null};
  }
  const OUT={m:null, d:null, a:null, w:0, h:0, sig:'', on:false};       // what is put over the map
  function light(L){
    if(!setup()) return false; targets(); const p=P(), Q=PPM*U, use=(k,tex)=>{ const q=PR[k]; gl.useProgram(q.g); let n=0; for(const [u,t] of [['uN',T.n],['uZ',T.z],...(tex||[])]) if(q.u[u]){ gl.activeTexture(gl.TEXTURE0+n); gl.bindTexture(gl.TEXTURE_2D,t.t); gl.uniform1i(q.u[u],n++); } if(q.u.uS) gl.uniform2f(q.u.uS,GW,GH); if(q.u.uQ) gl.uniform1f(q.u.uQ,Q); return q.u; };
    const to=(q)=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,q? q.f : null); gl.viewport(0,0,GW,GH); }, quad=(u,x0,y0,x1,y1)=>{ gl.uniform4f(u.uBox,x0,y0,x1,y1); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); }, full=u=>quad(u,0,0,1,1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE); gl.activeTexture(gl.TEXTURE0);
    for(const [t,c] of [[T.n,cn],[T.z,cz]]){ gl.bindTexture(gl.TEXTURE_2D,t.t); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,c); }
    gl.disable(gl.BLEND); const inside=p.sun? 0 : 1; let u=use('ao'); gl.uniform1f(u.uIn,inside); to(T.a); full(u);
    for(const [a,b,x,y] of [[T.a,T.a2,1,0],[T.a2,T.a,0,1]]){ to(b); u=use('blur',[['uT',a]]); gl.uniform2f(u.uD,x,y); full(u); }
    const pos=L=>[L.x/PPM, L.y/PPM/SE, L.z], box=(q,r)=>{ const cx=q[0]*Q, cy=(SE*q[1]-CE*q[2])*Q, k=r*Q; return [Math.max(0,(cx-k)/GW),Math.max(0,(cy-k)/GH),Math.min(1,(cx+k)/GW),Math.min(1,(cy+k)/GH)]; };
    const gloom=L.filter(q=>q.k==='dark' && !q.off).map(q=>({q,v:val(q)})), dim=q=> gloom.reduce((a,{q:g,v})=>{ const l=Math.hypot(g.x-q.x,(g.y-q.y)/SE)/PPM/v.r; return a*(1-Math.min(.94,v.k)*Math.max(0,Math.min(1,(1-l)/.4))); },1);      // the room lights of NWN go down with it
    to(T.l); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); u=use('dark');
    for(const {q,v} of gloom){ const w=[q.x/PPM,q.y/PPM/SE,0], b=box(w,v.r*1.05+1.5); if(b[2]<=b[0] || b[3]<=b[1]) continue; gl.uniform4f(u.uL,w[0],w[1],0,0); gl.uniform4f(u.uK,v.k,v.r,0,0); quad(u,...b); }
    u=use('lamp');
    for(const q of L){ if(q.off || q.k==='dark') continue; const v=val(q), w=pos(q), b=box(w,v.r); if(v.room && gloom.length) v.k*=dim(q); if(v.k<.01 || b[2]<=b[0] || b[3]<=b[1]) continue; gl.uniform4f(u.uL,w[0],w[1],w[2],q.f||0); gl.uniform3fv(u.uCol,v.c); gl.uniform4f(u.uK,v.k*(1+(gain-1)*(p.sun? .9 : .75)),v.r,v.a,v.room?1:0); quad(u,...b); }
    gl.disable(gl.BLEND); for(const [a,b,x,y] of [[T.l,T.l2,1,0],[T.l2,T.l,0,1]]){ to(b); u=use('blur',[['uT',a]]); gl.uniform2f(u.uD,x,y); full(u); }
    const t=p.tone/100, amb=p.C.amb.map((c,i)=>c*[1+t*.16,1+t*.02,1-t*.20][i]*p.amb/100*(p.sun? 1 : 1.12*gain)); const grab=k=>{ let c=OUT[k]; if(!c){ c=OUT[k]=document.createElement('canvas'); } if(c.width!==GW||c.height!==GH){ c.width=GW; c.height=GH; } const x=c.getContext('2d'); x.setTransform(1,0,0,-1,0,GH); x.globalCompositeOperation='copy'; x.drawImage(cv,0,0); x.setTransform(1,0,0,1,0,0); };
    for(const what of [0,1]){ to(null); u=use('mix',[['uT',T.l],['uA',T.a]]); gl.uniform3fv(u.uAmb,amb); gl.uniform1f(u.uAo,p.ao/100); gl.uniform1f(u.uIn,inside); gl.uniform1f(u.uWhat,what); full(u); grab(what? 'd' : 'm'); }
    to(null); gl.clearColor(0,0,0,1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE); u=use('glow');
    for(const q of L){ if(q.off) continue; const v=val(q); if(!v.g) continue; const w=pos(q), b=box(w,2.6); if(b[2]<=b[0]||b[3]<=b[1]) continue; gl.uniform4f(u.uL,w[0],w[1],w[2],0); gl.uniform3fv(u.uCol,v.c); gl.uniform4f(u.uK,v.g*Math.min(1.6,v.k/KIND[q.k].k),2.6,0,0); quad(u,...b); }
    gl.disable(gl.BLEND); grab('a'); OUT.w=mapPxW(m_()); OUT.h=mapPxH(m_()); return true;
  }

  /* ---------------------------------------------------------------- when: a moment after the last change */
  let timer=0, last='', L_=[], working=false, sig0='';
  const lsig=()=>m_().terrainLayers.map(L=>[L.id,L.visible!==false,L.opacity,L._ver||0,L.ox||0,L.oy||0,L._ready?1:0,L.over?1:0].join(',')).join(';')+'|'+(typeof terrVer==='number'? terrVer : 0)+'|'+(m_().bgColor||'');
  function stamp(){ const m=m_(); let h=17; const mul=v=>{ h=(Math.imul(h,31)+(v|0))|0; }; for(const o of m.objects){ if(!effVisible(o)) continue; mul(o.id); let s=0; for(let i=o.path.length-1,n=0;i>=0&&n<24;i--,n++) s=(s*31+o.path.charCodeAt(i))|0; mul(s); mul(o.x*7+o.y*13+o.w*3+o.h*5+(o.sortY||0)*2+(o.zo||0)+(o.flipH?1:0)+(o.flipV?2:0)); } return h+'|'+lsig()+'|'+JSON.stringify(m.lighting)+'|'+mapPxW(m)+'x'+mapPxH(m); }
  function touch(ms){ clearTimeout(timer); timer=setTimeout(run, ms==null? 220 : ms+30); }
  function work(){ sized(); late=false; relief(baseTag+'|'+lsig()); measure(stamp().replace(JSON.stringify(P()),'')+baseTag+soft()+[...state.imgCache.keys()].length); L_=lamps(); const ok=light(L_); OUT.on=ok; OUT.map=m_(); refreshCount(); return ok; }
  let baseTag=0, wasMap=null, gain=1, gainSig='';
  // the pictures of other games already bring their dusk: the light of a room is measured from how bright they are
  function measure(sig){ if(sig===gainSig) return; gainSig=sig; gain=1; try{ const c=DEV.preview(360), d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data; let s=0,n=0; for(let i=0;i<d.length;i+=4){ const y=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255; if(y>.025){ s+=y; n++; } } if(n>60) gain=Math.max(1,Math.min(3.2,.30/(s/n))); }catch(_e){} }
  function run(){ if(!on() || working) return; const s=stamp(); if(s===last && !late && !run.again) return; working=true; run.again=false; try{ work(); last=s; }catch(e){ console.error(e); OUT.on=false; lost=true; toast('⚠ '+(e&&e.message||e),true); } working=false; markDirty(); if(typeof renderMinimap==='function') renderMinimap(); if(late) retry(); }
  let rT=0; function retry(){ clearTimeout(rT); rT=setTimeout(()=>{ run.again=true; run(); },900); }
  // over what has just been painted: x, y, w, h = where the whole map is on that canvas
  function paint(c, x, y, w, h){
    if(wasMap!==m_()){ wasMap=m_(); loaded(m_()); } if(!on()) return; if(OUT.map!==m_()) OUT.on=false; const s=stamp(); if(s!==last || !OUT.on){ if(s!==sig0 || !timer){ sig0=s; touch(typeof dragMode!=='undefined' && dragMode? 420 : OUT.on? 160 : 0); } } if(!OUT.on) return; over(c,x,y,w,h);
  }
  function over(c,x,y,w,h){ c.save(); c.beginPath(); c.rect(x,y,w,h); c.clip(); c.imageSmoothingEnabled=true; c.imageSmoothingQuality='high'; const W=GW/U*w/OUT.w, H=GH/U*h/OUT.h; for(const [k,op] of [['m','multiply'],['d','color-dodge'],['a','lighter']]){ c.globalCompositeOperation=op; c.drawImage(OUT[k],x,y,W,H); } c.restore(); }
  // everything ready and into the exported picture
  async function bake(c, W, H){ if(!on()) return; for(let i=0;i<240;i++){ baseTag++; work(); if(!late) break; await new Promise(r=>setTimeout(r,250)); } last=stamp(); if(OUT.on) over(c,0,0,W,H); }
  // how lit a piece of the map is → [r,g,b] (0…1), for what is exported apart (animations)
  function shade(x,y,w,h){ if(!on()) return null; if(!OUT.on || OUT.map!==m_()) try{ work(); }catch(_e){ return null; } const a=Math.max(0,Math.floor(x*U)), b=Math.max(0,Math.floor(y*U)), c=Math.min(GW-a,Math.max(1,Math.ceil(w*U))), e=Math.min(GH-b,Math.max(1,Math.ceil(h*U))); if(c<1||e<1) return null; const t=document.createElement('canvas'); t.width=t.height=8; const q=t.getContext('2d',{willReadFrequently:true}); q.imageSmoothingQuality='high'; q.drawImage(OUT.m,a,b,c,e,0,0,8,8); const d=q.getImageData(0,0,8,8).data, s=[0,0,0]; for(let i=0;i<d.length;i+=4) for(let k=0;k<3;k++) s[k]+=d[i+k]; return s.map(v=>v/64/255); }
  // for the light map of the characters: [{x,y,r (px),c,name}]
  function sources(){ if(!on()) return null; if(!L_.length) L_=lamps(); return L_.filter(q=>!q.off && q.k!=='dark' && !(KIND[q.k]||{}).room && inMap(q)).map(q=>{ const v=val(q); return {x:q.x, y:q.y, r:v.r*PPM*.62, c:v.c.map(n=>Math.round(255*(n*.7+.3))), name:X('luz','light'), o:q.o||null, k:v.k}; }); }
  const inMap=q=>q.x>-20 && q.y>-20 && q.x<mapPxW(m_())+20 && q.y<mapPxH(m_())+20;

  /* ---------------------------------------------------------------- NWN with or without its sun */
  let wasSoft=null;
  function look(){ const s=soft(); if(wasSoft===null) wasSoft=false; const all= s!==wasSoft; wasSoft=s; if(!all || typeof NWN1==='undefined' || !NWN1.ready) return; for(const k of [...state.imgCache.keys()]) if(NWNI.isKey(k)||NWNP.isKey(k)) state.imgCache.delete(k); for(const L of m_().terrainLayers) if(L.kind==='nwnground' && L._ready) NWN1.redraw(L); markDirty(); }
  function changed(){ look(); if(!on()) OUT.on=false; last=''; touch(60); markDirty(); if(typeof renderMinimap==='function') renderMinimap(); if(typeof GFDOC!=='undefined') GFDOC.touch(); }
  /* ---------------------------------------------------------------- undo */
  const copy=p=>p? JSON.parse(JSON.stringify(p)) : null;
  let uT=0; const undo=()=>{ const t=performance.now(); if(t-uT>700) terrUndoPush({kind:'luz', p:copy(P())}); uT=t; };
  function undoApply(e){ const inv={kind:'luz', p:copy(P())}; if(e.p) m_().lighting=copy(e.p); else delete m_().lighting; uT=0; SEL=null; changed(); panel(); return inv; }

  /* ---------------------------------------------------------------- the panel */
  let open_=false, SEL=null, tool=null, drag=null;
  const css=`#luzP{position:absolute;right:12px;top:12px;width:284px;max-height:calc(100% - 24px);overflow:auto;z-index:40;background:#171b21f2;border:1px solid #323a45;border-radius:10px;padding:10px 12px;font-size:12.5px;color:#d6dbe2;box-shadow:0 10px 30px #0008}
#luzP .lz-h{display:flex;align-items:center;gap:8px;margin-bottom:8px}#luzP .lz-h b{flex:1;font-size:13.5px}#luzP .lz-x{background:none;border:0;color:#9aa4b0;font-size:15px;cursor:pointer}
#luzP .lz-g{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:9px}#luzP .lz-g button{background:#20262e;border:1px solid #323a45;border-radius:7px;color:#cfd6de;padding:5px 2px;font-size:11px;cursor:pointer;line-height:1.25}#luzP .lz-g button i{display:block;font-style:normal;font-size:16px}#luzP .lz-g button[data-on="1"]{border-color:#e8b54b;background:#2d2a1f;color:#f3d796}
#luzP label.r{display:grid;grid-template-columns:104px 1fr 34px;align-items:center;gap:7px;margin:4px 0}#luzP output{text-align:right;color:#9aa4b0;font-size:11.5px}#luzP input[type=range]{width:100%;min-width:0}
#luzP .lz-b{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}#luzP .lz-b button{flex:1 1 auto;background:#20262e;border:1px solid #323a45;border-radius:7px;color:#d6dbe2;padding:6px 8px;cursor:pointer}#luzP .lz-b button[data-on="1"]{border-color:#e8b54b;color:#f3d796}
#luzP .lz-n{color:#8b95a1;font-size:11.5px;margin-top:7px;line-height:1.4}#luzP .lz-s{border-top:1px solid #2a313a;margin-top:9px;padding-top:8px}`;
  function el(){ let e=document.getElementById('luzP'); if(!e){ const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s); e=document.createElement('div'); e.id='luzP'; for(const v of ['mousedown','pointerdown','wheel','dblclick','click']) e.addEventListener(v,q=>q.stopPropagation()); stage.appendChild(e); } return e; }
  const row=(k,t,a,b,v,f)=>`<label class="r"><span>${t}</span><input type="range" data-k="${k}" min="${a}" max="${b}" value="${v}"><output>${(f||(x=>x))(v)}</output></label>`;
  const hex=c=>'#'+c.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join(''), rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  const kindName=L=>({candle:X('Vela','Candle'),torch:X('Antorcha','Torch'),fire:X('Fuego','Fire'),lamp:X('Lámpara','Lamp'),lava:'Lava',ml1:X('Luz de sala','Room light'),ml2:X('Luz de sala','Room light'),hand:X('Luz puesta a mano','Light put by hand'), dark:X('Penumbra','Gloom')})[L.k]||X('Luz','Light');
  function panel(){
    const e=document.getElementById('luzP'); if(!open_){ if(e) e.remove(); markDirty(); return; } const q=el(), p=P(), act=on(), top=q.scrollTop;
    let h=`<div class="lz-h"><b>💡 ${X('Iluminación','Lighting')}</b><label style="display:flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" data-k="on" ${act?'checked':''}> ${X('Activa','On')}</label><button class="lz-x" title="Esc">✕</button></div><div class="lz-g">${Object.entries(PRE).map(([k,v])=>`<button data-pre="${k}" data-on="${act&&p.pre===k?1:0}"><i>${v.i}</i>${X(...v.n)}</button>`).join('')}</div>`;
    if(act){ h+=row('amb',X('Luz general','General light'),5,130,p.amb)+row('room',X('Luz de las salas','Room lights'),0,200,p.room)+row('lamp',X('Velas y fuegos','Candles and fires'),0,250,p.lamp)+row('reach',X('Alcance','Reach'),40,200,p.reach)+row('ao',X('Rincones','Corners'),0,100,p.ao)+row('tone',X('Frío ↔ cálido','Cold ↔ warm'),-100,100,p.tone)
      +`<label style="display:flex;gap:6px;align-items:center;margin:7px 0 2px;cursor:pointer" title="${X('Para exteriores. Dentro de una sala, el sol lo deja todo igual de claro.','For outdoors. Inside a room the sun makes everything equally bright.')}"><input type="checkbox" data-k="sun" ${p.sun?'checked':''}> ${X('Sol y sombras de NWN (exterior)','NWN sun and shadows (outdoors)')}</label>`
      +`<div class="lz-b"><button data-a="add" data-on="${tool==='add'?1:0}">➕ ${X('Poner una luz','Put a light')}</button><button data-a="dark" data-on="${tool==='dark'?1:0}" title="${X('Oscurece la sala donde la pongas, sin salirse de sus paredes. Las velas se siguen viendo.','Darkens the room where you put it, without going through its walls. Its candles still show.')}">🌑 ${X('Poner penumbra','Put gloom')}</button><button data-a="again" title="${X('Vuelve a los valores de este ambiente','Back to the values of this mood')}">↺ ${X('Como al principio','As at first')}</button></div><div class="lz-n" id="luzN"></div><div id="luzS"></div>`; }
    else h+=`<div class="lz-n">${X('Elige un ambiente y el mapa entero se ilumina: velas, chimeneas y rincones.','Choose a mood and the whole map is lit: candles, fireplaces and corners.')}</div>`;
    q.innerHTML=h; q.scrollTop=top; refreshCount(); selPanel();
    q.querySelector('.lz-x').onclick=()=>show(false);
    q.querySelectorAll('[data-pre]').forEach(b=>b.onclick=()=>preset(b.dataset.pre));
    q.querySelectorAll('[data-k]').forEach(i=>{ const k=i.dataset.k; if(i.type==='checkbox') i.onchange=()=>{ undo(); if(k==='on' && !P()) m_().lighting=fresh('casa'); else P()[k]=i.checked; uT=0; changed(); panel(); }; else i.oninput=()=>{ undo(); P()[k]=+i.value; i.nextElementSibling.textContent=i.value; changed(); }; });
    q.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{ if(b.dataset.a==='add' || b.dataset.a==='dark'){ tool=tool===b.dataset.a? null : b.dataset.a; panel(); } else { undo(); uT=0; const o=P(), n=fresh(o.pre); n.lights=o.lights; n.ov=o.ov; m_().lighting=n; changed(); panel(); } });
    markDirty();
  }
  function preset(k){ undo(); uT=0; const o=P(), n=fresh(k); if(o){ n.lights=o.lights||[]; n.ov=o.ov||{}; } m_().lighting=n; changed(); panel(); }
  function refreshCount(){ const e=document.getElementById('luzN'); if(!e) return; const L=L_.filter(inMap), a=L.filter(q=>!(KIND[q.k]||{}).room && q.k!=='dark').length; e.textContent= tool==='dark'? X('Pincha en el centro de la sala que quieras oscurecer. Esc para dejarlo.','Click on the middle of the room you want darker. Esc to stop.') : tool==='add'? X('Pincha en el mapa donde quieras la luz. Esc para dejarlo.','Click on the map where you want the light. Esc to stop.') : late? X('Calculando…','Working it out…') : X(`${a} ${a===1?'llama encontrada o puesta':'llamas encontradas o puestas'}. Pincha en una bolita del mapa para cambiarla, moverla o apagarla.`,`${a} flame${a===1?'':'s'} found or put. Click on a dot of the map to change it, move it or put it out.`); }
  function selPanel(){
    const e=document.getElementById('luzS'); if(!e) return; const L=SEL && L_.find(q=>q.id===SEL); if(!L){ e.innerHTML=''; return; } const K=KIND[L.k]||KIND.lamp, v=val(L);
    e.innerHTML=`<div class="lz-s"><b>${kindName(L)}</b>${row('k',X('Fuerza','Strength'),10,L.k==='dark'? 95 : 300,Math.round(L.kk!=null? L.kk : 100))}${row('r',X('Alcance (m)','Reach (m)'),1,18,Math.round(L.rr!=null? L.rr : K.r))}${L.auto || L.k==='dark'? '' : row('z',X('Altura (dm)','Height (dm)'),0,50,Math.round(L.z*10))}<label class="r"${L.k==='dark'? ' hidden style="display:none"' : ''}><span>${X('Color','Colour')}</span><input type="color" value="${hex(v.c)}"><output></output></label><div class="lz-b"><button data-s="off">${L.off? '💡 '+X('Encender','Light it') : '🌑 '+X('Apagar','Put it out')}</button>${L.auto? `<button data-s="reset">↺ ${X('Como estaba','As it was')}</button>` : `<button data-s="del">🗑 ${X('Quitar','Remove')}</button>`}</div></div>`;
    e.querySelectorAll('input[type=range]').forEach(i=>i.oninput=()=>{ undo(); own(L)[i.dataset.k]= i.dataset.k==='z'? +i.value/10 : +i.value; i.nextElementSibling.textContent=i.value; changed(); });
    e.querySelector('input[type=color]').oninput=ev=>{ undo(); own(L).c=rgb(ev.target.value); changed(); };
    e.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{ undo(); uT=0; const s=b.dataset.s; if(s==='off'){ const q=own(L); if(L.off) delete q.off; else q.off=1; } else if(s==='reset') delete P().ov[L.id]; else { P().lights=P().lights.filter(q=>q.id!==L.id); SEL=null; } changed(); setTimeout(selPanel,260); });
  }
  let back=false;                                         // opened over the room builder: closing it goes back there (v16.0.2)
  function show(v, quiet){ const was=open_; open_= v==null? !open_ : v; tool=null; SEL=null; drag=null; if(open_ && typeof NWNBUILD!=='undefined' && NWNBUILD.on){ back=true; NWNBUILD.stop(); } panel();
    if(was && !open_){ const b=back; back=false; if(b && !quiet && state.mode==='place' && NWNBUILD.layer()) NWNBUILD.start(); } if(open_ && !P()){ /* nothing yet: he chooses */ } }

  /* ---------------------------------------------------------------- the dots on the map */
  const dot=L=>[w2sX(L.x), w2sY(L.y-CE*L.z*PPM)];
  function drawOverlay(c){
    if(!open_ || !on()) return; c.save(); for(const L of L_){ if(!inMap(L)) continue; const room=(KIND[L.k]||{}).room, [x,y]=dot(L), s=SEL===L.id, r= s? 7 : room? 4 : 5.5; if(x<-20||y<-20||x>cv0().clientWidth+20||y>cv0().clientHeight+20) continue; if(cam.zoom<.2 && room && !s) continue;
      if(s){ const v=val(L); c.strokeStyle='rgba(232,181,75,.65)'; c.setLineDash([5,4]); c.beginPath(); c.ellipse(w2sX(L.x),w2sY(L.y),v.r*PPM*cam.zoom,v.r*PPM*SE*cam.zoom,0,0,7); c.stroke(); c.setLineDash([]); c.beginPath(); c.moveTo(x,y); c.lineTo(w2sX(L.x),w2sY(L.y)); c.stroke(); }
      c.beginPath(); c.arc(x,y,r,0,7); c.fillStyle= L.off? '#3a3f46' : hex(val(L).c); c.globalAlpha= room? .55 : .95; c.fill(); c.globalAlpha=1; c.lineWidth= s? 2 : 1.2; c.strokeStyle= s? '#fff' : 'rgba(0,0,0,.75)'; c.stroke(); }
    c.restore(); }
  const cv0=()=>$('canvas');
  const hit=(x,y)=>{ let b=null,d=13; for(const L of L_){ if(!inMap(L)) continue; const [a,e]=dot(L), q=Math.hypot(a-x,e-y)+((KIND[L.k]||{}).room? 3 : 0); if(q<d){ d=q; b=L; } } return b; };
  // the mouse, before the other tools, while the panel is open
  function down(e){ if(!open_ || !on() || e.button!==0 || e.altKey || e.target!==cv0()) return; const r=cv0().getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top; if(typeof spaceDown!=='undefined' && spaceDown) return;
    if(tool==='add' || tool==='dark'){ const dk=tool==='dark', z=dk? 0 : 1.6, p=P(), id='h'+(1+Math.max(0,...(p.lights||[]).map(q=>+String(q.id).slice(1)||0))); undo(); uT=0; (p.lights||(p.lights=[])).push({id, x:Math.round(s2wX(x)), y:Math.round(s2wY(y)), z, ...(dk? {dark:1, k:55, r:10} : {k:100, r:7, c:[1,.72,.42]})}); SEL=id; tool=null; changed(); panel(); setTimeout(selPanel,300); e.preventDefault(); e.stopImmediatePropagation(); return; }
    const L=hit(x,y); if(L){ SEL=L.id; drag=L.auto? null : {id:L.id, dx:L.x-s2wX(x), dy:L.y-s2wY(y), did:false}; selPanel(); markDirty(); e.preventDefault(); e.stopImmediatePropagation(); } else if(SEL){ SEL=null; selPanel(); markDirty(); } }
  function move(e){ if(!drag) return; const r=cv0().getBoundingClientRect(), q=P().lights.find(l=>l.id===drag.id); if(!q) return; if(!drag.did){ undo(); drag.did=true; } q.x=Math.round(s2wX(e.clientX-r.left)+drag.dx); q.y=Math.round(s2wY(e.clientY-r.top)+drag.dy); const L=L_.find(l=>l.id===q.id); if(L){ L.x=q.x; L.y=q.y; } touch(120); markDirty(); e.stopImmediatePropagation(); }
  function up(){ if(!drag) return; if(drag.did) changed(); drag=null; }
  function key(e){ if(e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key==='L'||e.key==='l') && !/INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||'') && !(typeof GFSTART!=='undefined' && GFSTART.visible)){ show(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if(!open_ || /INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||'') && e.key!=='Escape') return; if(e.key==='Escape'){ if(tool){ tool=null; panel(); } else show(false); e.stopImmediatePropagation(); e.preventDefault(); } else if((e.key==='Delete'||e.key==='Backspace') && SEL){ const L=L_.find(q=>q.id===SEL); if(!L) return; undo(); uT=0; if(L.auto) own(L).off=1; else { P().lights=P().lights.filter(q=>q.id!==L.id); SEL=null; } changed(); setTimeout(selPanel,260); e.stopImmediatePropagation(); e.preventDefault(); } }
  if(typeof window!=='undefined') window.addEventListener('load',()=>{ const c=stage, b=$('btnLuz'); if(b) b.onclick=()=>show(); c.addEventListener('pointerdown',down,true); c.addEventListener('mousedown',e=>{ if(open_ && (drag || SEL_NOW(e))) e.stopImmediatePropagation(); },true); window.addEventListener('pointermove',move,true); window.addEventListener('pointerup',up,true); window.addEventListener('keydown',key,true); });
  const SEL_NOW=e=>{ if(e.target!==cv0()) return false; const r=cv0().getBoundingClientRect(); return !!hit(e.clientX-r.left,e.clientY-r.top); };

  /* ---------------------------------------------------------------- the map as a whole */
  const loaded=m=>{ SEL=null; OUT.on=false; last=''; L_=[]; if(m.lighting && !m.lighting.C) delete m.lighting; look(); if(open_) panel(); };
  const cropped=(m,x,y)=>{ if(m.lighting) for(const q of m.lighting.lights||[]){ q.x-=x; q.y-=y; } };
  const groundDrawn=()=>{ baseTag++; if(on()){ run.again=true; touch(200); } };
  return { on, soft, paint, bake, shade, sources, show, panel, preset, fresh, changed, undoApply, drawOverlay, loaded, cropped, groundDrawn, touch, lamps, PRE, KIND, get list(){ return L_; }, get late(){ return late; }, get open(){ return open_; }, OUT, get relief(){ return {n:cn, z:cz, U, GW, GH}; }, _work:work };
})();
if(typeof window!=='undefined') window.LUZ=LUZ;
