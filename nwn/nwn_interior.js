"use strict";
/* ============================================================ NEVERWINTER NIGHTS · interior tiles as loose pieces (v12.4)
   The tiles of NWN:EE's interior tilesets (city interior, castle, crypt, dungeon, mines and caverns, ruins, sewers,
   beholder caves, drow, illithid…) as objects to place on any ground, made by nwn/nwn_piece.js and drawn with the
   same camera and light as the NWN maps and the NWN2 renders (nwn/nwn_render.js): without the black fill, the front
   wall whole, cut at half height or taken away, in 4 turns; the floor by itself (caves and tiles with depth keep it:
   they are the depths; a house or a flat room leaves it out, only the shadows on it), kept or left out.
   · Files → «NWN · Interiores» → one folder per tileset, one entry per tile (drawn when it is looked at or placed).
   · On the map: «,» «.» or R / Shift+R turn it 90° · W / Shift+W the walls: as in BG (black cut) → front wall at half height → whole → taken away;
     F / Shift+F the floor: by itself → kept → left out;
     the arrow keys move it a whole tile (Shift: 1 px). Dragged near other pieces it fits on their grid (10 m:
     400 × 300 px), so the pieces join as in the game.
   · Drawn before the other objects (they are the room: the floor and walls behind what is placed in it).
   · Texture styles (v12.5, nwn/nwn_style.js): a piece can carry one (E opens the styles; «Poner a las piezas
     elegidas»); its picture is drawn with the style's textures and drawn again when the style changes.
   · The view (v14.3): «esquina» sees the room from its corner, as the rooms of Baldur's Gate are drawn (walls along the
     diagonals, two front walls), «de frente» straight on, as until v14.2. C / Shift+C changes a whole map from one to
     the other with everything in it (NWNI.changeView). The pieces of one map should all have the same one: a new piece
     takes that of the ones already there. In the corner view the grid is made of diamonds (HALF × 2).
   · Key of a placed piece: NWNI\<tileset>\<tile model>\<turn 0-3, +4 in the corner view><wall b|e|m|q><floor a|p|q>[@<style id>]. The picture is drawn
     again from the game when the map is opened (the NWN folder must be loaded: GFSTART.needs). */
const NWNI=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PRE='NWNI\\', PPM=40, SE=Math.sin(48.6*Math.PI/180), PITCH=[10*PPM, 10*SE*PPM];   // 400 × 300.04 px
  const HALF=[10*PPM*Math.SQRT1_2, 10*SE*PPM*Math.SQRT1_2];        // corner view: the next tile is 282.84 px to the side and 212.16 px up or down
  const WALL={b:['como en BG','as in BG'], m:['media altura','half height'], e:['entera','whole'], q:['quitada','taken away']};
  const VIEW={4:['de esquina (BG)','from the corner (BG)'], 0:['de frente','straight on']};
  const FLOOR={a:['automático','by itself'], p:['puesto','kept'], q:['quitado','left out']};
  // the caves: their ground is part of the place (the depths), kept by itself
  const CAVES=new Set(['tdm01','tib01','tii01']);                  // mines and caverns, beholder caves, illithid
  const S={ ready:false, sets:[], bySet:new Map(), meta:new Map(), metaP:new Map(), tex:new Map(), dark:new Map(), setTex:new Map(), last:{turn:0, view:4, wall:'b', floor:'a', style:''}, n:0 };
  try{ const l=JSON.parse(localStorage.getItem('gf.nwni')||'null'); if(l && l.wall in WALL) S.last={turn:(l.turn|0)&3, view: l.view===0? 0 : 4, wall: l.view===undefined? 'b' : l.wall, floor: l.floor in FLOOR? l.floor : 'a', style: typeof l.style==='string'? l.style : ''}; }catch(_e){}
  const ST=()=> typeof NWNSTYLE!=='undefined'? NWNSTYLE : null;
  const styleOf=id=>{ const s=ST(); return s && id? s.get(id) : null; };
  const lastStyle=()=> styleOf(S.last.style)? S.last.style : '';
  const saveLast=()=>{ try{ localStorage.setItem('gf.nwni', JSON.stringify(S.last)); }catch(_e){} };
  // the game and the user's folder, never the open module (a piece looks the same whatever module is open)
  const R=()=> typeof NWN1!=='undefined' && NWN1.ready? (NWN1.R.base || NWN1.R) : null;
  const keyOf=(set, model, turn, wall, floor, style)=>`${PRE}${set}\\${model}\\${turn&7}${wall}${floor||'a'}${style? '@'+style : ''}`;
  const parse=k=>{ const m=/^NWNI\\([^\\]+)\\([^\\]+)\\([0-7])([bemq])([apq])(?:@([a-z0-9]+))?$/i.exec(String(k||'')); return m? {set:m[1], model:m[2], turn:+m[3], wall:m[4], floor:m[5], style:m[6]||''} : null; };
  // the geometry does not depend on the style: kept once, under the key without it
  const baseKey=k=>String(k||'').replace(/@[a-z0-9]+$/i,'');
  const M=k=>S.meta.get(baseKey(k));
  const isKey=k=>!!parse(k), isObj=o=>!!(o && isKey(o.path));

  /* ---------------------------------------------------------------- the catalog (when NWN is loaded) */
  async function catalog(){
    const r=R(); if(!r) return;
    for(const [k,v] of [...state.files]) if(v.nwi){ state.files.delete(k); state.imgCache.delete(k); }
    S.sets=[]; S.bySet.clear(); S.meta.clear(); S.metaP.clear(); S.tex.clear(); S.dark.clear(); S.setTex.clear(); S.n=0;
    // the game's tilesets and those of the user's folder (haks, override: custom tilesets, v12.6)
    const t=NWNF.TYPE_ID.set; let names=new Set();
    if(r.names) names=r.names(['set']); else for(const k of r.S.keys) for(const key of k.map.keys()) if(key.endsWith('.'+t)) names.add(key.slice(0,key.lastIndexOf('.')));
    for(const sn of [...names].sort()){
      let set=null; try{ const d=await r.get(sn,'set'); if(d) set=NWNF.parseSet(d); }catch(_e){}
      if(!set || !set.tiles.length) continue;
      const tiles=[...new Set(set.tiles.map(x=>String(x.model||'').toLowerCase()).filter(m=>m && r.has(m,'mdl')))];
      if(!tiles.length) continue;
      const user= !!(r.origin && r.origin(sn,'set')!=='game');
      const name=(user? '★ ' : '')+((r.tlk(+set.displayName)||set.name||sn).trim()||sn), E={res:sn, name, tiles, cave:CAVES.has(sn), user, ext:!set.interior, rules:NWNTILES.rules(set)};
      S.sets.push(E); S.bySet.set(sn,E);
    }
    S.sets.sort((a,b)=>a.name.localeCompare(b.name));
    const root0=X('NWN · Interiores','NWN · Interiors'), root1=X('NWN · Exteriores (casillas)','NWN · Outdoors (tiles)');
    for(const E of S.sets) for(const m of E.tiles){ const root=E.ext? root1 : root0; const k=keyOf(E.res,m,0,'m','a');
      state.files.set(k,{kind:'obj', name:m, nwi:parse(k), treePath:`NWNI\\${root}\\${E.name} (${E.res})\\${m}`}); S.n++; }
    S.ready=true;
    // a map already open with pieces: their pictures can be drawn now
    for(const o of (state.map && state.map.objects)||[]) if(isObj(o)) ensure(o.path);
    if(typeof buildTree==='function'){ buildTree(); renderTree($('search')? $('search').value : ''); }
    markDirty();
    toast('🏰 '+X(`NWN: ${S.sets.length} tilesets · ${S.n} casillas`,`NWN: ${S.sets.length} tilesets · ${S.n} tiles`));
  }
  // a key not listed (another turn or wall, a saved map): its entry, hidden from the list
  function ensure(key){
    if(state.files.has(key)) return state.files.get(key);
    const p=parse(key); if(!p || !S.ready) return null;
    const info={kind:'obj', name:p.model, nwi:p, hide:true, treePath:'NWNI\\-\\'+key.slice(PRE.length)};
    state.files.set(key,info); return info;
  }

  /* ---------------------------------------------------------------- textures (read once) and black fill */
  function tex(name){
    const k=String(name||'').toLowerCase(); if(!k) return Promise.resolve(null);
    if(!S.tex.has(k)){ if(S.tex.size>160) S.tex.clear(); S.tex.set(k, NWNTEX.load(R(), k).catch(()=>null)); }
    return S.tex.get(k);
  }
  async function isDark(name){
    const k=String(name||'').toLowerCase(); if(S.dark.has(k)) return S.dark.get(k);
    const t=await tex(k); let d;
    if(!t) d=/black|blk|grad/.test(k);                                        // not in this folder: by its name
    else { let s=0, n=0; for(let i=0;i<t.rgba.length;i+=16){ if(t.rgba[i+3]<128) continue; s+=t.rgba[i]+t.rgba[i+1]+t.rgba[i+2]; n++; } d= n? s/n/3<10 : false; }
    S.dark.set(k,d); return d;
  }

  /* ---------------------------------------------------------------- a piece: geometry, frame, picture */
  function meta(key0){
    const key=baseKey(key0);
    if(S.meta.has(key)) return Promise.resolve(S.meta.get(key));
    if(!S.metaP.has(key)) S.metaP.set(key,(async()=>{
      const p=parse(key), r=R(); if(!p || !r) return null;
      let m=null; try{ const d=await r.get(p.model,'mdl'); if(d) m=NWNMDL.clean(NWNMDL.parse(d), r, true); }catch(e){ console.warn('NWNI', key, e); }
      if(!m){ S.metaP.delete(key); return null; }
      const D=new Set(); for(const N of m.nodes){ const tx=N.mesh && N.mesh.tex; if(tx && !D.has(tx.toLowerCase()) && await isDark(tx)) D.add(tx.toLowerCase()); }
      const E=S.bySet.get(p.set), ext=!!(E && E.ext), b=NWNPIECE.build(m,ext? {turn:p.turn&3, yaw: p.turn&4? 45 : 0, wall:'e', floor: p.floor==='q'? 'q' : 'p', lids:true, ppm:PPM} : {turn:p.turn&3, yaw: p.turn&4? 45 : 0, wall:p.wall, floor:p.floor, cave:!!(E? E.cave : CAVES.has(p.set)), ppm:PPM, dark:t=>D.has(String(t).toLowerCase())});
      const me={key, p, b, W:b.frame.W, H:b.frame.H, foot:b.foot, empty:b.empty, ext, lights:NWNMDL.lightsOf(m), ang:(p.turn&3)*Math.PI/2+(p.turn&4? Math.PI/4 : 0)};
      S.meta.set(key,me); S.metaP.delete(key); return me; })());
    return S.metaP.get(key);
  }
  // one picture at a time (each uses the GPU)
  let chain=Promise.resolve();
  function picture(key, stOver){
    const run=chain.then(async()=>{
      const me=await meta(key), r=R(); if(!me || !r) return null;
      if(me.empty){ const c=document.createElement('canvas'); c.width=me.W; c.height=me.H; c._mipOk=true; return c; }
      const p=parse(key), st= stOver!==undefined? stOver : styleOf(p && p.style);
      const out=await NWNRENDER.render(NWNPIECE.scene(me.b), r, {frame:me.b.frame, ppm:PPM, back: me.b.wall==='b' && !me.ext? 'black' : '', tex: st? n=>ST().tex(r,n,st) : tex});
      const cv=out.canvas; cv._mipOk=true; return cv; });
    chain=run.catch(()=>{}); return run;
  }

  /* ---------------------------------------------------------------- on the map */
  const footOf=o=>{ const me=M(o.path); const s= me? o.w/me.W : 1; return me? [o.x+me.foot[0]*s, o.y+me.foot[1]*s] : [o.x+o.w/2, o.y+o.h/2]; };
  const settle=o=>{ const [,fy]=footOf(o); o.sortY=-1e8+fy; };        // the room: before the objects placed in it
  async function place(o, key, fx, fy){
    const me=await meta(key); if(!me) return false; ensure(key);
    const s= o.path && M(o.path)? o.w/M(o.path).W : 1;
    o.path=key; o.w=Math.round(me.W*s); o.h=Math.round(me.H*s); o.x=Math.round(fx-me.foot[0]*s); o.y=Math.round(fy-me.foot[1]*s); settle(o);
    getImage(key); return true;
  }
  async function drop(key, wx, wy){
    const p=parse(key); if(!p) return;
    const vw=viewHere(), k=keyOf(p.set, p.model, S.last.turn|vw, S.last.wall, S.last.floor, lastStyle()), me=await meta(k); if(!me) return;
    if(me.empty) toast(X('Esta casilla solo tiene suelo: no queda nada que poner','This tile is only floor: nothing is left to place'), true);
    const o={id:state.map.nextId++, path:'', x:0, y:0, w:0, h:0, visible:true, groupId:null};
    const [sx,sy]=snapFoot(wx, wy, new Set(), vw);
    await place(o, k, sx, sy); state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); updateStatus();
  }
  // the grid of the pieces already on the map (their feet are 400 × 300 px apart)
  function snapFoot(fx, fy, skip, view){
    const L=state.map.objects.filter(q=>isObj(q) && !skip.has(q) && effVisible(q) && M(q.path) && viewOf(q)===(view||0));
    let best=null, bd=1e9, from=null;
    for(const q of L){ const g=gridNear(footOf(q), fx, fy, view), d=Math.hypot(g[0]-fx, g[1]-fy);
      if(d<bd){ bd=d; best=g; from=q; } }
    if(!best || bd>=90) return [Math.round(fx), Math.round(fy)];
    // corner view: every place comes out rounded, so it is measured from the first piece of the same grid and the roundings do not add up
    if(view) for(const q of L){ if(q===from) break; const g=gridNear(footOf(q), best[0], best[1], view); if(Math.hypot(g[0]-best[0], g[1]-best[1])<4){ best=g; break; } }
    return [Math.round(best[0]), Math.round(best[1])];
  }
  // the place of the grid of a piece (its foot q) nearest to a point
  function gridNear([qx,qy], fx, fy, view){
    if(!view){ const i=Math.round((fx-qx)/PITCH[0]), j=Math.round((fy-qy)/PITCH[1]); return [qx+i*PITCH[0], qy+Math.round(j*PITCH[1])]; }
    const a=(fx-qx)/HALF[0], b=(fy-qy)/HALF[1], i=Math.round((a+b)/2), j=Math.round((b-a)/2); return [qx+(i-j)*HALF[0], qy+(i+j)*HALF[1]];
  }
  const viewOf=o=>{ const p=parse(o.path); return p? p.turn&4 : 0; };
  // the view of the pieces already on the map (of most of them); with none, the last one used
  function viewHere(){ let c=0, f=0; for(const o of (state.map && state.map.objects)||[]) if(isObj(o)){ if(viewOf(o)) c++; else f++; } return c+f? (c>=f? 4 : 0) : S.last.view; }
  function dragSnap(items){
    const mine=(items||[]).filter(it=>isObj(it.o) && M(it.o.path)); if(!mine.length) return;
    const skip=new Set((items||[]).map(it=>it.o)), lead=mine[0].o, [fx,fy]=footOf(lead), [sx,sy]=snapFoot(fx,fy,skip,viewOf(lead)), dx=sx-fx, dy=sy-fy;
    for(const it of items) it.o.x=Math.round(it.o.x+dx), it.o.y=Math.round(it.o.y+dy);
    for(const it of mine) settle(it.o);
  }
  const objsMoved=list=>{ for(const o of list||[]) if(isObj(o)) settle(o); };

  // turn / wall of the selected pieces, keeping their foot
  let q=Promise.resolve();
  const queue=fn=>(q=q.then(fn).catch(e=>console.warn('NWNI',e)));
  function change(list, f){ return queue(async()=>{ let msg='';
    for(const o of list){ const p=parse(o.path); if(!p) continue; const n=f(p); const [fx,fy]=footOf(o);
      await place(o, keyOf(p.set,p.model,n.turn,n.wall,n.floor,n.style), fx, fy); S.last={turn:n.turn&3, view:n.turn&4, wall:n.wall, floor:n.floor, style:n.style||''}; msg=label(o); }
    saveLast(); after(msg); }); }
  const turn=(list,d)=>change(list,p=>({...p, turn:(p.turn&4)|((p.turn+d+4)&3)}));
  const wall=(list,d)=>change(list,p=>{ const W=NWNPIECE.WALLS, i=W.indexOf(p.wall); return {...p, wall:W[(i+d+W.length)%W.length]}; });
  const floor=(list,d)=>change(list,p=>{ const F=NWNPIECE.FLOORS, i=F.indexOf(p.floor); return {...p, floor:F[(i+d+F.length)%F.length]}; });
  // a texture style on the pieces ('' takes it off)
  const setStyle=(list,id)=>change(list,p=>({...p, style:id||''}));
  /* The whole map to the other view: every piece and object turns 45° round the middle of the rooms, as if the camera
     had walked to the corner (or back). The pieces and NWN's objects are drawn again from the game in their new turn,
     the renders of NWN2 take the picture of that turn, and anything else (Lionheart, your pictures) only changes place.
     On a black map (without a ground) the walls are put as in BG ('b'); W changes them.
     The search map, the exits and the rest of the area go with them; the walls are left out (they are made again with
     🤖 Walls from objects, nwn_rooms.js) and the map grows if it needs to. */
  function changeView(to){ return queue(async()=>{
    const m=state.map, L=m.objects, rooms=L.filter(isObj), from=viewHere(); if(to==null) to= from? 0 : 4;
    if(!rooms.length){ S.last.view=to; saveLast(); toast(X('Este mapa no tiene piezas de NWN: la vista queda puesta para las próximas','This map has no NWN pieces: the view is set for the next ones')); return; }
    if(!R()){ toast(X('Carga primero Neverwinter Nights','Load Neverwinter Nights first'), true); return; }
    if(m.ie){ toast(X('El dibujo de un área del juego no se puede girar: sus piezas se quedan como están','The picture of a game area cannot be turned: its pieces stay as they are'), true); return; }
    if(rooms.every(o=>viewOf(o)===to)) return;
    terrUndoPush(viewSnap());
    toast('🎥 '+X('Cambiando la vista del mapa…','Changing the view of the map…'));
    for(const o of rooms) await meta(o.path);
    const P1= typeof NWNP!=='undefined'? NWNP : null, N2= typeof NWN2!=='undefined'? NWN2 : null, d=to? 1 : -1, k=d*Math.PI/4, c=Math.cos(k), s=Math.sin(k);
    const foot=o=> isObj(o)? footOf(o) : P1 && P1.isObj(o)? P1.footOf(o) : typeof o.sortY==='number' && o.sortY>o.y && o.sortY<=o.y+o.h+1? [o.x+o.w/2, o.sortY] : [o.x+o.w/2, o.y+o.h*0.8];
    for(const o of L) if(P1 && P1.isObj(o)) await P1.meta(o.path);
    // the middle of the rooms stays where it is
    let px=0, py=0; for(const o of rooms){ const [x,y]=footOf(o); px+=x/rooms.length; py+=y/rooms.length; }
    const go=(x,y)=>{ const X_=x-px, Y=-(y-py)/SE; return [px+c*X_-s*Y, py-SE*(s*X_+c*Y)]; };
    const black=to && !hasGround(m), painted=(m.terrainLayers||[]).some(L=>isOver(L) && L.mask && !L.mask.isEmpty());
    const jobs=L.map(o=>[o, go(...foot(o)), foot(o)]);
    // the rooms on one exact grid, measured from the first one
    if(jobs.length){ const J=jobs.filter(j=>isObj(j[0])), a=J[0][1].map(Math.round); for(const j of J) if(viewOf(j[0])!==to){ const g=gridNear(a, j[1][0], j[1][1], to); if(Math.hypot(g[0]-j[1][0], g[1]-j[1][1])<6) j[1]=g; } }
    for(const [o,[nx,ny],[ox,oy]] of jobs){
      if(isObj(o)){ const p=parse(o.path); if((p.turn&4)===to){ continue; }
        // straight on, turn t; from the corner, the same t seen 45° more to the side
        await place(o, keyOf(p.set,p.model,(p.turn&3)|to,black? 'b' : p.wall,p.floor,p.style), Math.round(nx), Math.round(ny)); }
      else if(P1 && P1.isObj(o)) await P1.setDir(o, d, nx, ny);
      else { if(N2 && N2.isObj(o)) await N2.turnTo(o, d); const nf=foot(o); const dx=Math.round(nx-nf[0]), dy=Math.round(ny-nf[1]); o.x+=dx; o.y+=dy; if(typeof o.sortY==='number') o.sortY+=dy; if(o.ax!=null){ o.ax+=dx; o.ay+=dy; } } }
    const hadWalls=!!(m.area && (m.area.walls||[]).length); if(typeof AREA!=='undefined' && m.area) turnArea(m, go, c, s, px, py);
    fitMap(m);
    S.last.view=to; saveLast(); if(P1) P1.objsMoved(L);
    if(typeof fitView==='function') fitView();
    if(black) S.last.wall='b'; saveLast(); after('🎥 '+X('Vista: ','View: ')+X(...VIEW[to])+(black? ' · '+X('paredes como en BG (W las cambia)','walls as in BG (W changes them)') : '')+(hadWalls? ' · '+X('los muros se han quitado: hazlos otra vez con 🤖 Muros desde objetos','the walls were taken away: make them again with 🤖 Walls from objects') : '')+(painted? ' · '+X('lo pintado por encima no gira','what is painted over does not turn') : ''));
  }); }
  // undo of the change of view: the objects and the area together
  function viewSnap(){ const a= state.map.area && typeof AREA!=='undefined'? AREA.snap() : null; if(a && a.data.recs) a.data.recs=JSON.parse(JSON.stringify(a.data.recs)); return {kind:'view', objs:snapshot(), area:a}; }
  function undoApply(e){ const inv=viewSnap(); restore(e.objs); if(e.area) AREA.undoApply(e.area); compositeTerrain(); S.last.view=viewHere(); saveLast(); return inv; }
  // everything inside the map: moved, and the map made bigger, when something fell outside
  function fitMap(m){
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const o of m.objects){ x0=Math.min(x0,o.x); y0=Math.min(y0,o.y); x1=Math.max(x1,o.x+o.w); y1=Math.max(y1,o.y+o.h); }
    const W=mapPxW(m), H=mapPxH(m), M0=32; if(x0>=0 && y0>=0 && x1<=W && y1<=H) return;
    const snapA= m.area? [16/(m.area.scale||1), 12/(m.area.scale||1)] : [1,1];                    // whole cells of the search map
    let dx=0, dy=0; if(x1-x0+2*M0<=W) dx= x0<0? M0-x0 : x1>W? W-M0-x1 : 0; else dx=M0-x0; if(y1-y0+2*M0<=H) dy= y0<0? M0-y0 : y1>H? H-M0-y1 : 0; else dy=M0-y0;
    dx=Math.round(Math.round(dx/snapA[0])*snapA[0]); dy=Math.round(Math.round(dy/snapA[1])*snapA[1]);
    for(const o of m.objects){ o.x+=dx; o.y+=dy; if(typeof o.sortY==='number' && !isObj(o)) o.sortY+=dy; if(o.ax!=null){ o.ax+=dx; o.ay+=dy; } if(isObj(o)) settle(o); }
    const nw=Math.max(W, x1+dx+M0), nh=Math.max(H, y1+dy+M0);
    if((nw>W || nh>H) && !(m.terrainLayers||[]).length){ m.gridW=Math.max(m.gridW, Math.ceil(nw/TILE)); m.gridH=Math.max(m.gridH, Math.ceil(nh/TILE)); if(m.pxW) m.pxW=m.gridW*TILE; if(m.pxH) m.pxH=m.gridH*TILE;
      m.terrain=Array.from({length:m.gridH},()=>Array(m.gridW).fill(null)); }
    if(m.area) moveArea(m, dx, dy);
  }
  // the points of the area (entrances, exits, people, notes…): fn(x,y) → [x,y]
  function areaPoints(a, fn){
    const pt=(o,kx,ky)=>{ if(o && (o[kx]||o[ky])){ const [x,y]=fn(+o[kx]||0,+o[ky]||0); o[kx]=Math.round(x); o[ky]=Math.round(y); } }, pts=P=>{ for(let i=0;i+1<P.length;i+=2){ const [x,y]=fn(P[i],P[i+1]); P[i]=Math.round(x); P[i+1]=Math.round(y); } };
    for(const t of a.travel||[]){ pts(t.pts); if(t._ie){ pt(t._ie,'useX','useY'); pt(t._ie,'launchX','launchY'); } }
    for(const e of a.entr||[]) pt(e,'x','y'); if(a.refX!=null && a.refY!=null) pt(a,'refX','refY');
    const R_=a.recs||{}; for(const k of ['actors','triggers','infos','containers','doors','anims','ambients','spawns','notes','traps']) for(const o of R_[k]||[]){
      for(const pk of ['pts','open','closed']) if(Array.isArray(o[pk])) pts(o[pk]);
      for(const [kx,ky] of [['x','y'],['dx','dy'],['useX','useY'],['launchX','launchY'],['p1x','p1y'],['p2x','p2y']]) pt(o,kx,ky); }
  }
  function turnArea(m, go, c, s, px, py){
    const a=AREA.A(), d=AREA.dims(); areaPoints(a, go); a.walls=[]; const o16=o=>{ if(typeof o.orient==='number') o.orient=(o.orient-(s>0? 2 : -2)+16)&15; }; (a.entr||[]).forEach(o16); ((a.recs||{}).actors||[]).forEach(o16);
    // (which way they look, too: 16 steps, clockwise)
    // the search, height and light maps: each cell takes what was at the spot it shows now
    const sr=a.sr.slice(), ht=a.ht.slice(), lm=a.lm.slice(), df=a.srDefault|0;
    for(let y=0;y<a.gh;y++) for(let x=0;x<a.gw;x++){ const X_=(x+0.5)*d.cw-px, Y=-((y+0.5)*d.ch-py)/SE, ox=Math.floor((px+c*X_+s*Y)/d.cw), oy=Math.floor((py-SE*(-s*X_+c*Y))/d.ch), i=y*a.gw+x;
      if(ox<0||oy<0||ox>=a.gw||oy>=a.gh){ a.sr[i]=df; a.ht[i]=8; a.lm[i*3]=a.lm[i*3+1]=a.lm[i*3+2]=255; continue; }
      const j=oy*a.gw+ox; a.sr[i]=sr[j]; a.ht[i]=ht[j]; for(let q=0;q<3;q++) a.lm[i*3+q]=lm[j*3+q]; }
  }
  function moveArea(m, dx, dy){
    if(typeof AREA==='undefined') return; const a0=m.area, gw=a0.gw, gh=a0.gh, sr=a0.sr && a0.sr.slice(), ht=a0.ht && a0.ht.slice(), lm=a0.lm && a0.lm.slice(); areaPoints(a0, (x,y)=>[x+dx,y+dy]);
    const a=AREA.A(), d=AREA.dims(), ix=Math.round(dx/d.cw), iy=Math.round(dy/d.ch); if(!sr || (!ix && !iy)) return;
    for(let y=0;y<a.gh;y++) for(let x=0;x<a.gw;x++){ const ox=x-ix, oy=y-iy, i=y*a.gw+x, j=oy*gw+ox, ok=ox>=0&&oy>=0&&ox<gw&&oy<gh;
      a.sr[i]= ok? sr[j] : a.srDefault|0; a.ht[i]= ok? ht[j] : 8; for(let q=0;q<3;q++) a.lm[i*3+q]= ok? lm[j*3+q] : 255; }
  }
  // the floor as it came out: «automático (puesto)»
  const floorText=(f,me)=> X(...FLOOR[f]) + (f==='a' && me? ' ('+X(...FLOOR[me.b.keepFloor?'p':'q'])+')' : '');
  function after(msg){ markDirty(); renderMinimap(); updateStatus(); if(typeof renderObjList==='function') renderObjList(); if(msg) toast(msg); }

  function label(o){
    const p=isObj(o) && parse(o.path); if(!p) return null; const E=S.bySet.get(p.set);
    const st=styleOf(p.style);
    return `${p.model} · ${E? E.name : p.set} · NWN · ${X('giro','turn')} ${(p.turn&3)+1}/4 (${(p.turn&3)*90}°) · ${X('vista','view')}: ${X(...VIEW[p.turn&4])} · ${X('pared delantera','front wall')}: ${X(...WALL[p.wall])} · ${X('suelo','floor')}: ${floorText(p.floor, M(o.path))}`
      + (st? ` · ${X('estilo','style')}: ${st.name}` : '');
  }

  /* ---------------------------------------------------------------- the preview in Files (with its turn and wall) */
  function preview(key, box){
    const p=parse(key); if(!p) return false;
    const vw=viewHere(), k=keyOf(p.set,p.model,S.last.turn|vw,S.last.wall,S.last.floor,lastStyle()), E=S.bySet.get(p.set), SL=ST()? ST().list() : [];
    box.innerHTML=`<div class="nwi-prev"><div class="nwi-pic">…</div><div class="nwi-bar">
      <button class="tb-btn" data-t="-1" title="${X('Girar a la izquierda («,»)','Turn left («,»)')}">⟲</button>
      <button class="tb-btn" data-t="1" title="${X('Girar a la derecha («.» o R)','Turn right («.» or R)')}">⟳</button>
      <select data-s="view" title="${X('Desde dónde se ve la sala. De esquina: como los interiores de Baldur\'s Gate. Todas las piezas de un mapa deben llevar la misma: para cambiarlas todas, tecla C','Where the room is seen from. From the corner: as the interiors of Baldur\'s Gate. All the pieces of a map should have the same: to change them all, key C')}">${[4,0].map(v=>`<option value="${v}" ${v===vw?'selected':''}>${X('Vista','View')}: ${X(...VIEW[v])}</option>`).join('')}</select>
      <select data-s="wall" title="${X('La pared de delante (W)','The front wall (W)')}">${NWNPIECE.WALLS.map(w=>`<option value="${w}" ${w===S.last.wall?'selected':''}>${X('Pared','Wall')}: ${X(...WALL[w])}</option>`).join('')}</select>
      <select data-s="floor" title="${X('El suelo (F): automático = lo dejan las cuevas y las casillas con profundidad, lo quitan las casas','The floor (F): by itself = caves and tiles with depth keep it, houses leave it out')}">${NWNPIECE.FLOORS.map(f=>`<option value="${f}" ${f===S.last.floor?'selected':''}>${X('Suelo','Floor')}: ${X(...FLOOR[f])}</option>`).join('')}</select>
      <select data-s="style" title="${X('Estilo de texturas de la próxima pieza','Texture style of the next piece')}"><option value="">${X('Estilo: ninguno','Style: none')}</option>${SL.map(x=>`<option value="${x.id}" ${x.id===lastStyle()?'selected':''}>${X('Estilo','Style')}: ${x.name.replace(/[<&"]/g,'')}</option>`).join('')}</select>
      <button class="tb-btn" data-a="styles" title="${X('Estilos de texturas (E)','Texture styles (E)')}">🎨</button></div></div>`;
    const pic=box.querySelector('.nwi-pic');
    box.querySelectorAll('button[data-t]').forEach(b=>b.onclick=()=>{ S.last.turn=(S.last.turn+(+b.dataset.t)+4)&3; saveLast(); preview(key,box); });
    box.querySelectorAll('select[data-s]').forEach(sel=>sel.onchange=e=>{ const v=e.target.value; if(sel.dataset.s==='view'){ S.last.view=+v; saveLast(); if(+v!==vw && state.map.objects.some(isObj)) changeView(+v).then(()=>preview(key,box)); else preview(key,box); return; } S.last[sel.dataset.s]=v; saveLast(); preview(key,box); });
    box.querySelector('[data-a="styles"]').onclick=()=>styles({set:p.set, tile:p.model, onClose:()=>{ if(state.selectedPath===key && box.isConnected) preview(key,box); }});
    $('previewName').textContent=`${p.model} · ${E? E.name : p.set} · ${X('giro','turn')} ${S.last.turn+1}/4 · NWN`;
    if(!R()){ pic.textContent=X('Carga Neverwinter Nights','Load Neverwinter Nights'); return true; }
    ensure(k);
    const show=cv=>{ if(state.selectedPath!==key || !box.contains(pic)) return; pic.innerHTML=''; const me=M(k);
      if(!cv || (me && me.empty)){ pic.textContent=X('Solo suelo: no queda nada','Only floor: nothing left'); return; }
      const stl=styleOf(lastStyle());
      pic.appendChild(cv); $('previewName').textContent=`${p.model} · ${E? E.name : p.set} · ${cv.width}×${cv.height} · ${X('giro','turn')} ${S.last.turn+1}/4 · ${X('suelo','floor')}: ${floorText(S.last.floor, me)}${stl? ' · '+X('estilo','style')+': '+stl.name : ''} · NWN`; };
    const ready=state.imgCache.get(k);
    if(ready) show(ready);
    else picture(k).then(cv=>{ if(cv && !state.imgCache.has(k)){ state.imgCache.set(k,cv); if(typeof IMIP!=='undefined') IMIP.prepare(cv); } show(cv); }).catch(e=>{ console.error(e); pic.textContent='⚠'; });
    return true;
  }
  // Games ▸ NWN: show the interiors in Files
  function reveal(){
    if(!S.ready){ toast(X('Carga primero Neverwinter Nights','Load Neverwinter Nights first'), true); return; }
    if(state.mode!=='place') setMode('place');
    const root='NWNI\\'+X('NWN · Interiores','NWN · Interiors');
    if(typeof TREE!=='undefined'){ TREE.shut.delete(root); renderTree(''); const s=$('search'); if(s) s.value=''; }
    const r=[...document.querySelectorAll('#tree .tfolder')].find(x=>x.dataset.path===root); if(r) r.scrollIntoView({block:'start'});
    toast(X('Arrastra una casilla al mapa · «,» «.» o R girar · W pared delantera · F suelo · C vista de esquina o de frente · E estilo de texturas · encajan solas','Drag a tile onto the map · «,» «.» or R turn · W front wall · F floor · C view from the corner or straight on · E texture style · they fit together'));
  }

  /* ---------------------------------------------------------------- texture styles */
  // the textures of a tileset (what its tiles show; not the black fill) and the first tile that shows each one
  function setTex(res){
    if(!S.setTex.has(res)) S.setTex.set(res,(async()=>{
      const E=S.bySet.get(res), r=R(); if(!E || !r) return {tex:[], tile:new Map()};
      const tile=new Map();
      for(const m of E.tiles){ let md=null; try{ const d=await r.get(m,'mdl'); if(d) md=NWNMDL.clean(NWNMDL.parse(d), r, true); }catch(_e){} if(!md) continue;
        for(const N of md.nodes){ const me=N.mesh; if(!me || me.aabb || !me.tex || !me.faces.length) continue; const t=me.tex.toLowerCase(); if(!tile.has(t)) tile.set(t,m); } }
      const tex=[]; for(const t of [...tile.keys()].sort()) if(!(await isDark(t))) tex.push(t);
      return {tex, tile}; })());
    return S.setTex.get(res);
  }
  // what the pieces show (their kept parts)
  async function piecesTex(list){ const out=new Set(); for(const o of list){ const me=await meta(o.path); if(me) for(const g of me.b.groups) if(g.tex) out.add(g.tex.toLowerCase()); } return [...out].sort(); }
  const sampleOf=(key, st)=>picture(key, st||null);
  // the sources the window lists: the chosen pieces, then each kind of interior
  function sources(o){
    o=o||{}; const out=[], sel=(typeof selection==='function'? selection() : []).filter(isObj);
    if(sel.length){ const first=parse(sel[0].path);
      out.push({id:'sel', label:X(`Las piezas elegidas (${sel.length})`,`The chosen pieces (${sel.length})`), tex:()=>piecesTex(sel),
        sample:(st)=>sampleOf(keyOf(first.set, first.model, first.turn, first.wall, first.floor), st)}); }
    for(const E of S.sets) out.push({id:'set:'+E.res, label:`${E.name} (${E.res})`, tex:async()=>(await setTex(E.res)).tex,
      sample:async(st, t)=>{ const T=await setTex(E.res), m= (o.set===E.res && o.tile) || T.tile.get(String(t).toLowerCase()) || E.tiles[0];
        return sampleOf(keyOf(E.res, m, S.last.turn|viewHere(), S.last.wall, S.last.floor), st); }});
    return out;
  }
  // the window (E): from the chosen pieces, else from the kind of the piece looked at
  function styles(o){
    o=o||{}; if(!ST()) return;
    if(!S.ready){ toast(X('Carga primero Neverwinter Nights','Load Neverwinter Nights first'), true); return; }
    const src=[...(o.first||[]), ...sources(o)], sel=(typeof selection==='function'? selection() : []).filter(isObj);
    if(o.apply){ ST().editor({ sources:src, source:(src[0]||{}).id, style:o.style||null, apply:o.apply, clear:o.clear, use:o.use, onClose:o.onClose }); return; }
    ST().editor({ sources:src, source: o.set? 'set:'+o.set : (sel.length? 'sel' : (src[0]||{}).id), style: o.style || (sel.length && parse(sel[0].path).style) || lastStyle() || null,
      apply: sel.length? {label:X(`✔ Poner este estilo a las ${sel.length} piezas elegidas`,`✔ Put this style on the ${sel.length} chosen pieces`), fn:async id=>{ if(typeof pushUndo==='function') pushUndo(); await setStyle(sel,id); }}
                       : {label:X('✔ Usarlo en las próximas piezas','✔ Use it on the next pieces'), fn:async id=>{ S.last.style=id; saveLast(); toast(X('Las próximas piezas llevarán este estilo','The next pieces will carry this style')); }},
      clear: sel.length? {label:X('Quitar el estilo de las elegidas','Take the style off the chosen ones'), fn:async()=>{ if(typeof pushUndo==='function') pushUndo(); await setStyle(sel,''); }}
                       : {label:X('Próximas piezas sin estilo','Next pieces without a style'), fn:async()=>{ S.last.style=''; saveLast(); toast(X('Las próximas piezas irán sin estilo','The next pieces will have no style')); }},
      onClose:o.onClose });
  }
  // a style changed: the pictures that use it are drawn again; a style gone leaves its pieces without it
  if(ST()) ST().onChange((id, how)=>{
    if(how==='name' || how==='new'){ if(typeof updateStatus==='function') updateStatus(); return; }
    const hit=k=>{ const p=parse(k); return p && p.style && (id==null || p.style===id); };
    for(const k of [...state.imgCache.keys()]) if(hit(k)){ state.imgCache.delete(k); masks.delete(k); }
    for(const o of (state.map && state.map.objects)||[]) if(isObj(o) && hit(o.path)) state.pending.delete(o.path);   // drawn again, not kept from before
    if(how==='gone'){ if(S.last.style===id){ S.last.style=''; saveLast(); }
      for(const o of (state.map && state.map.objects)||[]){ const p=isObj(o) && parse(o.path); if(p && p.style===id) o.path=keyOf(p.set,p.model,p.turn,p.wall,p.floor); } }
    for(const o of (state.map && state.map.objects)||[]) if(isObj(o)) getImage(o.path);
    if(typeof markDirty==='function'){ markDirty(); renderMinimap(); }
  });

  /* ---------------------------------------------------------------- picking and drawing order */
  const masks=new Map(), loose=o=>isObj(o) || (typeof NWNP!=='undefined' && NWNP.isObj(o));     // pieces and placeables: picked where they are solid
  function solidAt(o, wx, wy){
    const img=state.imgCache.get(o.path); if(!img) return true;
    let m=masks.get(o.path);
    if(!m){ const W=img.naturalWidth||img.width, H=img.naturalHeight||img.height, k=4, w=Math.max(1,Math.ceil(W/k)), h=Math.max(1,Math.ceil(H/k));
      const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,w,h);
      const d=x.getImageData(0,0,w,h).data, a=new Uint8Array(w*h); for(let i=0;i<a.length;i++) a[i]=d[i*4+3]>110?1:0; m={w,h,a}; if(masks.size>400) masks.clear(); masks.set(o.path,m); }
    const u=Math.floor((wx-o.x)/o.w*m.w), v=Math.floor((wy-o.y)/o.h*m.h);
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X_=u+dx, Y=v+dy; if(X_>=0&&Y>=0&&X_<m.w&&Y<m.h&&m.a[Y*m.w+X_]) return true; }
    return false;
  }
  // the object drawn on top under the pointer, in the order paintObjects draws them (by sortY, an object without one
  // takes the one before it, then by place in the list); a piece only where its picture is solid
  if(typeof hitObject==='function'){ const h0=hitObject;
    hitObject=function(wx, wy){
      const L=state.map.objects; if(!L.some(loose)) return h0(wx,wy);
      const others=L.filter(o=>!loose(o)); let ho=null;
      if(others.length){ state.map.objects=others; try{ ho=h0(wx,wy); } finally { state.map.objects=L; } }
      const K=objKeys(L); let best=null, bk=-Infinity, bi=-1, hk=-Infinity, hi=-1;
      for(let i=0;i<L.length;i++){ const b=L[i]; const e=K.get(b), k=e? e.k : -Infinity;
        if(b===ho){ hk=k; hi=i; }
        if(!loose(b) || !effVisible(b) || wx<b.x || wx>b.x+b.w || wy<b.y || wy>b.y+b.h || !solidAt(b,wx,wy)) continue;
        if(k>bk || (k===bk && i>bi)){ best=b; bk=k; bi=i; } }
      if(!best) return ho; if(!ho) return best;
      return (hk>bk || (hk===bk && hi>bi))? ho : best; }; }
  if(typeof paintObjects==='function'){ const p0=paintObjects;
    paintObjects=function(c, list){ for(const o of list) if(isObj(o)){ ensure(o.path); if(M(o.path)) settle(o); else if(o.sortY==null) o.sortY=-1e8+o.y+o.h/2; } else if(typeof NWNP!=='undefined' && NWNP.isObj(o)){ NWNP.ensure(o.path); if(o.sortY==null) NWNP.settle(o); } return p0.apply(this, arguments); }; }

  // NWN loaded → the catalog
  if(typeof NWN1!=='undefined'){ const l0=NWN1.load;
    NWN1.load=async function(...a){ const r=await l0.apply(this,a); if(NWN1.ready){ try{ await catalog(); }catch(e){ console.error(e); } } return r; }; }

  return { undoApply, changeView, viewHere, viewOf, gridNear, HALF, tex, isDark, solidAt, catalog, ensure, isKey, isObj, parse, keyOf, baseKey, meta, metaNow:M, picture, drop, turn, wall, floor, setStyle, styles, sources, setTex, label, CAVES, preview, reveal, dragSnap, objsMoved, footOf, snapFoot,
    PITCH, S, get ready(){ return S.ready; }, get sets(){ return S.sets; } };
})();
