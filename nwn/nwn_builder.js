"use strict";
/* ============================================================ NEVERWINTER NIGHTS · maps built with a tileset (v15)
   Any tileset of the game or of the user's folder (haks, override: custom ones), outdoors or indoors, painted on the map
   as in the Aurora Toolset: terrain, height, roads and walls, buildings. The rules are those of the .set file
   (nwn/nwn_tiles.js); the picture is drawn like that of the game's areas (nwn/nwn_scene.js, nwn/nwn_render.js): one single
   scene, so the shadows of a building fall on the ground beside it.
   · It is a ground layer ('nwnground') with its own tiles, L.own = {set, view 45 | 0, W, H (tiles), t: [[tile, turn, level, group]…],
     x0, y0, w, h: the part of the whole picture that is the map}. Seen from the corner (view 45) the tiles make a diamond and
     the map is a rectangle inside it, all covered: like the outdoor areas of Baldur's Gate, without black corners.
   · Painting only draws again the part that changed (dirty → pump). One Ctrl+Z per stroke.
   · The automatic of the area mode (search map, walls, exits at the doors) is that of the NWN areas (nwn.js, apply). */
const NWNBUILD=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PPM=40, EL=48.6*Math.PI/180, SE=Math.sin(EL), CE=Math.cos(EL), K=Math.SQRT1_2, HX=10*PPM*K, HY=10*PPM*K*SE, TL=NWNTILES;
  const R=()=> NWN1.R.base||NWN1.R;
  const S={ L:null, tool:null, size:2, rect:false, grid:true, hover:null, stroke:null, find:'', busy:0 };
  const SETS=new Map(), MODELS=new Map(), TOPS=new Map(), dirty=new Map();

  /* ---------------------------------------------------------------- tilesets */
  async function loadSet(name){
    name=String(name).toLowerCase(); if(SETS.has(name)) return SETS.get(name);
    const d=await R().get(name,'set'); if(!d) throw new Error(X(`No encuentro el tileset «${name}»: si es de un hak, carga tu carpeta de NWN`,`Tileset “${name}” not found: if it comes from a hak, load your NWN folder`));
    const set=NWNF.parseSet(d), q={name, set, X:TL.rules(set)}; SETS.set(name,q); return q;
  }
  // the names of terrains, roads and buildings: the game's texts, else the ones of the file
  const WORDS={grass:'Hierba',grass2:'Hierba 2',water:'Agua',trees:'Árboles',forest:'Bosque',road:'Camino',street:'Calle',stream:'Arroyo',river:'Río',wall:'Muro',wall1:'Muro 1',wall2:'Muro 2',bridge:'Puente',dock:'Muelle',cobble:'Adoquines',building:'Edificio',
    floor:'Suelo',floor2:'Suelo 2',pit:'Foso',chasm:'Abismo',mountain:'Montaña',sand:'Arena',snow:'Nieve',dirt:'Tierra',cliff:'Acantilado',desert:'Desierto',corridor:'Pasillo',doorway:'Puerta',door:'Puerta',fence:'Valla',lava:'Lava',ridge:'Desnivel',trench:'Zanja',tracks:'Raíles',
    black:'Vacío',rock:'Roca',goodcastle:'Castillo',evilcastle:'Castillo oscuro',keep:'Fortaleza',inn:'Taberna',shop:'Tienda',kitchen:'Cocina',livingroom:'Salón',library:'Biblioteca',storage:'Almacén',jail:'Cárcel',rich:'Lujoso',stone:'Piedra',alley:'Callejón',plaza:'Plaza',smallwall:'Muro bajo',stonewall:'Muro de piedra',castlewall:'Muralla',sandbank:'Orilla'};
  function nameOf(q){ const r=R(), t=q.strref>0 && q.strref<0x01000000? String(r.tlk(q.strref)||'').trim() : ''; if(t && !/^bad ?strref/i.test(t)) return t.replace(/\s+\d+x\d+$/i,'');
    const n=q.name||''; if(state.lang!=='en' && WORDS[n.toLowerCase()]) return WORDS[n.toLowerCase()]; const s=n.replace(/[_ ]?\d+x\d+$/i,'').replace(/_/g,' ').trim()||n; return s.charAt(0).toUpperCase()+s.slice(1); }

  /* ---------------------------------------------------------------- the layer's data */
  const save=o=>({v:1, ...(o.open&&o.open.length? {open:o.open} : {}), ...(o.swing&&o.swing.length? {swing:o.swing} : {}), set:o.set, view:o.view, W:o.W, H:o.H, x0:o.x0, y0:o.y0, w:o.w, h:o.h, t: o.m? TL.list(o.m) : o.t});
  const open=d=>({set:String(d.set||'').toLowerCase(), view:d.view? 45 : 0, W:+d.W||1, H:+d.H||1, x0:+d.x0||0, y0:+d.y0||0, w:+d.w||1, h:+d.h||1, t:Array.isArray(d.t)? d.t : [], open:Array.isArray(d.open)? d.open.map(String) : [], swing:Array.isArray(d.swing)? d.swing.map(String) : [], m:null});
  const toMap=(X_,o,t)=>TL.fromTiles(X_, o.W, o.H, t.map(q=>q[0]>=0? {id:q[0], rot:q[1], h:q[2], g:q[3]||0} : null));
  async function need(o){ if(o.m && o.X) return o; const q=await loadSet(o.set); o.X=q.X; if(!o.m) o.m=toMap(q.X,o,o.t); return o; }
  const layer=()=>state.map && (state.map.terrainLayers||[]).find(L=>L.own)||null;

  /* ---------------------------------------------------------------- where things are (metres of the tileset ↔ pixels of the picture) */
  const top=o=> o.view? SE*K*(o.W+o.H)*10 : SE*o.H*10;
  function px(o, x, y, z){ const fx= o.view? K*(x-y+o.H*10) : x, fy= o.view? K*(x+y) : y; return [fx*PPM-o.x0, (top(o)-SE*fy-CE*(z||0))*PPM-o.y0]; }
  function at(o, X_, Y_, z){ const fx=(X_+o.x0)/PPM, fy=(top(o)-(Y_+o.y0)/PPM-CE*(z||0))/SE; if(!o.view) return [fx,fy]; const a=fx/K-o.H*10, b=fy/K; return [(a+b)/2,(b-a)/2]; }
  // the place under a point of the map, on the ground at its height
  function pick(L, wx, wy){
    const o=L.own, m=o.m, X_=wx+(L.ox||0), Y_=wy+(L.oy||0), tr=o.X.transition; let z=0, p=[0,0];
    for(let k=0;k<5;k++){ p=at(o,X_,Y_,z); const c=Math.max(0,Math.min(o.W-1e-6,p[0]/10)), r=Math.max(0,Math.min(o.H-1e-6,p[1]/10)), i=Math.floor(c), j=Math.floor(r), u=c-i, v=r-j, Z=(a,b)=>m.Z[TL.vi(m,a,b)];
      z=((Z(i,j)*(1-u)+Z(i+1,j)*u)*(1-v)+(Z(i,j+1)*(1-u)+Z(i+1,j+1)*u)*v)*tr; }
    return {x:p[0]/10, y:p[1]/10, c:Math.floor(p[0]/10), r:Math.floor(p[1]/10), vx:Math.round(p[0]/10), vy:Math.round(p[1]/10)};
  }
  // a point of the map, on its ground → metres of the drawn scene (turned like the view) and height
  function world(L, wx, wy){ const o=L.own, p=pick(L,wx,wy), X_=wx+(L.ox||0), Y_=wy+(L.oy||0), c=Math.max(0,Math.min(o.W-1e-6,p.x)), r=Math.max(0,Math.min(o.H-1e-6,p.y)), i=Math.floor(c), j=Math.floor(r), u=c-i, v=r-j, Z=(a,b)=>o.m.Z[TL.vi(o.m,a,b)], z=((Z(i,j)*(1-u)+Z(i+1,j)*u)*(1-v)+(Z(i,j+1)*(1-u)+Z(i+1,j+1)*u)*v)*o.X.transition;
    return [(X_+o.x0)/PPM, (top(o)-(Y_+o.y0)/PPM-CE*z)/SE, z]; }
  const foot=(o,i)=>px(o,(i%o.W)*10+5,Math.floor(i/o.W)*10+5,0);
  // the tiles that can show: those of the map and a few more below it (what is tall there reaches up)
  function active(o){ const hx=o.view? HX : 5*PPM, hy=o.view? HY : 5*PPM*SE, s=new Set(); for(let i=0;i<o.W*o.H;i++){ const [x,y]=foot(o,i); if(x>-hx-200 && x<o.w+hx+200 && y>-hy-200 && y<o.h+hy+640) s.add(i); } return s; }

  /* ---------------------------------------------------------------- the picture */
  // how high (and how deep) a tile reaches, in metres
  async function reach(o, id){
    const t=o.X.tiles[id]; if(!t) return [0,0]; if(TOPS.has(t.model)) return TOPS.get(t.model);
    const m=await NWNSCENE.model(R(), MODELS, t.model, true); let hi=0, lo=0;
    if(m) m.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || me.aabb || !me.vN || (!me.render && !me.tex)) return; const M=m.W[ni], v=me.verts; for(let i=0;i<v.length;i+=3){ const z=M[2]*v[i]+M[6]*v[i+1]+M[10]*v[i+2]+M[14]; if(z>hi) hi=z; if(z<lo) lo=z; } });
    const q=[Math.min(hi,45), Math.max(lo,-20)]; TOPS.set(t.model,q); return q;
  }
  // the rectangle of the picture a tile touches, with its shadow (it falls to the lower right)
  async function touches(o, i, c){
    const [hi,lo]=await reach(o,c.id), z=c.lv*o.X.transition, x=(i%o.W)*10, y=Math.floor(i/o.W)*10; let a=1e9,b=1e9,d=-1e9,e=-1e9;
    for(const [u,v] of [[0,0],[10,0],[0,10],[10,10]]) for(const h of [z+hi,z+lo]){ const [p,q]=px(o,x+u,y+v,h); a=Math.min(a,p); d=Math.max(d,p); b=Math.min(b,q); e=Math.max(e,q); }
    return [a-60, b-20, d+60+hi*0.72*PPM, e+20+hi*0.72*SE*PPM];
  }
  const meets=(a,b)=>a[0]<b[2] && a[2]>b[0] && a[1]<b[3] && a[3]>b[1];
  // a door stands on the edge of two places: it is drawn when either is
  const near=(o,only,x,y)=>{ for(const [u,v] of [[-.6,0],[.6,0],[0,-.6],[0,.6]]){ const c=Math.floor((x+u)/10), r=Math.floor((y+v)/10); if(c>=0 && r>=0 && c<o.W && r<o.H && only.has(r*o.W+c)) return true; } return false; };
  // openSet: the doors to draw open (their keys); without it, those that start open
  function doorsOf(o, only, openSet){
    const out=[], OP=openSet||new Set(o.open||[]), had=new Set(); let n=0; o.m.cells.forEach((c,i)=>{ if(!c) return; const t=o.X.tiles[c.id]; if(!t || !t.doors.length) return; const k=c.rot*Math.PI/2, cs=Math.cos(k), sn=Math.sin(k);
      let nd=0; for(const D of t.doors){ n++; const key=i+'.'+(nd++), dx=(i%o.W)*10+5+cs*D.x-sn*D.y, dy=Math.floor(i/o.W)*10+5+sn*D.x+cs*D.y, spot=Math.round(dx*2)+','+Math.round(dy*2)+','+c.lv;
        if(had.has(spot)) continue; had.add(spot);                                       // the two rooms on each side of a doorway name the same door
        if(only && !only.has(i) && !near(o,only,dx,dy)) continue; const tag='Puerta'+String(n).padStart(2,'0');
        // outdoors a door is a way into a house: it gets its exit and its entrance
        out.push({key, cell:i, type:D.type, open: OP.has(key)? ((o.swing||[]).includes(key)? 'opened2' : 'opened1') : '', Appearance:D.type, GenericType:0, X:(i%o.W)*10+5+cs*D.x-sn*D.y, Y:Math.floor(i/o.W)*10+5+sn*D.x+cs*D.y, Z:D.z+c.lv*o.X.transition, Bearing:D.ang*Math.PI/180+k, Tag:o.X.interior? '' : tag, LinkedTo:o.X.interior? '' : tag}); } });
    return out;
  }
  async function scene(L, only, openSet, bare){ const o=await need(L.own), opt=L.opt||{}, act=only||active(o);
    return NWNSCENE.build(R(), null, {own:{tileset:o.set, set:o.X.set, W:o.W, H:o.H, tiles:o.m.cells, doors:opt.obj===false || bare? [] : doorsOf(o,act,openSet)}, only:act, cache:MODELS, doors:opt.obj!==false, placeables:false, hideFade: opt.lowWalls===false? false : null, yaw:o.view}); }
  const frame=(o,r,p)=>({x0:(o.x0+r[0])/PPM, top:top(o)-(o.y0+r[1])/PPM, W:Math.max(1,Math.round((r[2]-r[0])*p/PPM)), H:Math.max(1,Math.round((r[3]-r[1])*p/PPM))});
  const styleTex=id=>{ const st=id && typeof NWNSTYLE!=='undefined'? NWNSTYLE.get(id) : null; return st? n=>NWNSTYLE.tex(R(),n,st) : NWNI.tex; };
  // extra: what NWNRENDER takes (grid…); part: {rect, only} just a piece of it
  function render(L, extra, part){ return NWN1.job(async()=>{ const o=await need(L.own), sc=await scene(L, part && part.only, part && part.open, extra && extra.bare), opt=L.opt||{}; if(extra && extra.join) await extra.join(sc);
    const r=await NWNRENDER.render(sc, R(), {ppm:PPM, shadows:opt.shadows!==false, frame:frame(o, part? part.rect : [0,0,o.w,o.h], PPM), back:o.view && sc.interior? 'black' : '', tex:styleTex(opt.style), ...(extra||{})});
    r.scene=sc; r.own=true; return r; }); }
  function sample(L, style){ return NWN1.job(async()=>{ const o=await need(L.own), sc=await scene(L), p=Math.min(8, 420/(o.w/PPM)); return NWNRENDER.render(sc, R(), {ppm:p, frame:frame(o,[0,0,o.w,o.h],p), bg:'#000000', shadowMax:2048, chunk:1024, tex:styleTex(style)}); }); }

  // what changed is drawn again, a piece at a time
  let pumping=false;
  async function mark(L, cells, was){ for(const i of cells){ const q=dirty.get(i)||[]; for(const c of [was && was[i], L.own.m.cells[i]]) if(c) q.push(c); dirty.set(i,q); } pump(L); }
  async function pump(L){
    if(pumping) return; pumping=true; busy(1);
    try{ while(dirty.size){
      const o=await need(L.own), take=[...dirty]; dirty.clear(); if(!L._ready || !L._cv){ await NWN_ensure(L); continue; }
      let r=null; for(const [i,cs] of take) for(const c of cs){ const t=await touches(o,i,c); r= r? [Math.min(r[0],t[0]),Math.min(r[1],t[1]),Math.max(r[2],t[2]),Math.max(r[3],t[3])] : t; }
      if(!r) continue; r=[Math.max(0,Math.floor(r[0])),Math.max(0,Math.floor(r[1])),Math.min(o.w,Math.ceil(r[2])),Math.min(o.h,Math.ceil(r[3]))]; if(r[2]<=r[0] || r[3]<=r[1]) continue;
      const only=new Set(); for(const i of active(o)){ const c=o.m.cells[i]; if(c && meets(await touches(o,i,c), r)) only.add(i); }
      const p=await render(L, {bg:'#000000', shadowMax:4096}, {rect:r, only}); if(!L._cv) continue;
      const g=L._cv.getContext('2d'); g.drawImage(p.canvas, r[0], r[1]); L._ver=(L._ver||0)+1; TV.dropLayer(L); const ox=L.ox||0, oy=L.oy||0; markTerrDirty(r[0]-ox, r[1]-oy, r[2]-ox, r[3]-oy); markDirty();
      clearTimeout(pump.t); pump.t=setTimeout(renderMinimap,250);
    } }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); }
    finally{ pumping=false; busy(-1); }
  }
  // the places whose picture falls in a rectangle of the layer's picture; those places drawn again (a door that opens)
  async function cellsAt(L, r){ const o=await need(L.own), only=new Set(); for(const i of active(o)){ const c=o.m.cells[i]; if(c && meets(await touches(o,i,c), r)) only.add(i); } return only; }
  function redraw(L, cells){ mark(L, cells); }
  function busy(d){ S.busy+=d; const e=$('nwbBusy'); if(e) e.style.visibility= S.busy>0? 'visible' : 'hidden'; }

  /* ---------------------------------------------------------------- undo: the tiles before the stroke */
  function undoApply(e){ const L=state.map.terrainLayers.find(q=>q.id===e.id); if(!L || !L.own || !L.own.m) return null; const o=L.own, inv={kind:'nwnown', id:L.id, t:TL.list(o.m)}, was=o.m.cells, n=toMap(o.X,o,e.t), ch=[];
    n.cells.forEach((c,i)=>{ const a=was[i]; if(!a!==!c || (a && (a.id!==c.id || a.rot!==c.rot || a.lv!==c.lv))) ch.push(i); }); o.m=n; mark(L,ch,was); markDirty(); return inv; }
  // fn(X, m) → the places changed | null (no way)
  function act(fn, quiet){ const L=S.L, o=L.own, was=o.m.cells.slice(); let r=null; try{ r=fn(o.X,o.m); }catch(e){ console.error(e); }
    if(!r){ if(!quiet) no(); return false; } if(r.length){ if(S.stroke) S.stroke.did=true; mark(L,r,was); } return true; }
  let noT=0; const no=()=>{ if(performance.now()-noT<1500) return; noT=performance.now(); toast(X('Ahí no encaja: este tileset no tiene casilla para esa mezcla','It does not fit there: this tileset has no tile for that mix'),true); };
  const begin=()=>{ S.stroke={t:TL.list(S.L.own.m), did:false}; }, end=()=>{ const s=S.stroke; S.stroke=null; if(s && s.did) terrUndoPush({kind:'nwnown', id:S.L.id, t:s.t}); };

  /* ---------------------------------------------------------------- the tools */
  const mapOf=()=>S.L.own.m;
  function brush(p){ const m=mapOf(), n=S.size, a= n%2? p.vx-(n>>1) : Math.floor(p.x)-(n/2-1), b= n%2? p.vy-(n>>1) : Math.floor(p.y)-(n/2-1), L=[]; for(let y=b;y<b+n;y++) for(let x=a;x<a+n;x++) if(x>=0&&y>=0&&x<=m.W&&y<=m.H) L.push(TL.vi(m,x,y)); return L; }
  function box(p, q){ const m=mapOf(), L=[]; for(let y=Math.max(0,Math.min(p.vy,q.vy));y<=Math.min(m.H,Math.max(p.vy,q.vy));y++) for(let x=Math.max(0,Math.min(p.vx,q.vx));x<=Math.min(m.W,Math.max(p.vx,q.vx));x++) L.push(TL.vi(m,x,y)); return L; }
  function side(p){ const u=p.x-p.c, v=p.y-p.r, d=[u,v,1-u,1-v], k=d.indexOf(Math.min(...d)); return k===0? [p.c-1,p.r] : k===1? [p.c,p.r-1] : k===2? [p.c+1,p.r] : [p.c,p.r+1]; }
  const groupAt=p=>{ const t=S.tool, [w,h]=TL.groupSize(t.g,t.rot); return [Math.round(p.x-w/2), Math.round(p.y-h/2)]; };
  const onVerts=(L)=>{ const t=S.tool; if(t.k==='terr') act((X_,m)=>TL.paint(X_,m,L,t.name)); else if(t.k==='up'||t.k==='down') act((X_,m)=>TL.raise(X_,m,L,t.k==='up'? 1 : -1)); };
  function use(p, first){
    const t=S.tool, m=mapOf(), s=S.stroke; if(!t) return;
    if(t.k==='terr'||t.k==='up'||t.k==='down'){ if(S.rect){ if(first) s.from=p; s.to=p; return; } const L=brush(p), k=L.join(); if(k===s.last) return; s.last=k;
      if(t.k!=='terr'){ s.seen=s.seen||new Set(); const N=L.filter(v=>!s.seen.has(v)); N.forEach(v=>s.seen.add(v)); if(N.length) onVerts(N); } else if(L.length) onVerts(L); return; }
    if(t.k==='cross'){ if(first){ s.cell=[p.c,p.r]; s.p0=p; return; } let [c,r]=s.cell, n=0; while((c!==p.c||r!==p.r) && n++<80){ const c1= c!==p.c? c+Math.sign(p.c-c) : c, r1= c!==p.c? r : r+Math.sign(p.r-r), e=TL.edgeBetween(m,c,r,c1,r1); c=c1; r=r1; s.moved=true; if(e>=0) act((X_,mm)=>TL.cross(X_,mm,[e],t.name)); } s.cell=[p.c,p.r]; return; }
    if(!first && t.k!=='erase') return;
    if(t.k==='group'){ const [c,r]=groupAt(p); act((X_,mm)=>TL.drop(X_,mm,t.g,c,r,t.rot)); return; }
    if(p.c<0||p.r<0||p.c>=m.W||p.r>=m.H) return; const i=p.r*m.W+p.c, cell=m.cells[i];
    if(t.k==='vary'){ if(cell && cell.g){ toast(X('Es parte de un edificio: no tiene variaciones','It is part of a building: it has no variations')); return; } act((X_,mm)=>{ const n=TL.vary(X_,mm,i,S.back? -1 : 1); if(n<2){ toast(X('Esta casilla no tiene variaciones','This tile has no variations')); return []; } return [i]; }); return; }
    if(t.k==='erase'){ const key=cell && cell.g? 'g'+cell.g : p.c+','+p.r+'|'+side(p); if(key===s.last) return; s.last=key;
      if(cell && cell.g){ act((X_,mm)=>TL.remove(X_,mm,cell.g)); return; }
      const [c1,r1]=side(p), e=TL.edgeBetween(m,p.c,p.r,c1,r1); if(e>=0 && m.E[e]){ act((X_,mm)=>TL.cross(X_,mm,[e],''),true); return; }
      const D=TL.edges(m,p.c,p.r).filter(q=>m.E[q]); if(D.length){ act((X_,mm)=>TL.cross(X_,mm,D,'')); return; }
      const v=TL.vi(m,Math.max(0,Math.min(m.W,p.vx)),Math.max(0,Math.min(m.H,p.vy))); if(m.T[v]!==S.L.own.X.def) act((X_,mm)=>TL.paint(X_,mm,[v],X_.def)); }
  }
  function release(){ const t=S.tool, s=S.stroke; if(!s) return;
    if(t && s.from && s.to) onVerts(box(s.from,s.to));
    if(t && t.k==='cross' && s.p0 && !s.moved){ const p=s.p0, [c1,r1]=side(p), e=TL.edgeBetween(mapOf(),p.c,p.r,c1,r1); if(e>=0) act((X_,m)=>TL.cross(X_,m,[e],t.name)); }
    end(); }

  /* ---------------------------------------------------------------- pointer and keys (only while the builder is open) */
  const here=e=>{ const r=cv.getBoundingClientRect(); return pick(S.L, s2wX(e.clientX-r.left), s2wY(e.clientY-r.top)); };
  // another map was opened, or its layer taken away: nothing to build any more
  const gone=()=>{ if(state.map && state.map.terrainLayers.includes(S.L)) return false; S.stroke=null; stop(); return true; };
  function down(e){ if(gone()) return; if(e.target!==cv || e.button!==0 || spaceDown || !S.L.own.m) return; e.preventDefault(); e.stopImmediatePropagation(); if(document.activeElement && document.activeElement!==document.body) document.activeElement.blur();
    if(!S.tool){ toast(X('Elige en el panel qué quieres pintar','Choose in the panel what to paint')); return; } S.back=e.shiftKey; try{ cv.setPointerCapture(e.pointerId); }catch(_e){} begin(); S.hover=here(e); use(S.hover,true); markDirty(); }
  function move(e){ if(gone()) return; if(!S.L.own.m || (e.target!==cv && !S.stroke)) { if(S.hover && !S.stroke){ S.hover=null; markDirty(); } return; } S.hover=here(e); if(S.stroke){ e.stopImmediatePropagation(); use(S.hover,false); } markDirty(); }
  function up(e){ if(!S.stroke) return; e.preventDefault(); e.stopImmediatePropagation(); release(); markDirty(); }
  function key(e){ if(gone()) return; if(/^(INPUT|SELECT|TEXTAREA)$/.test((e.target&&e.target.tagName)||'') || e.ctrlKey || e.metaKey || e.altKey) return; const k=e.key.toLowerCase(), t=S.tool; let ok=true;
    if(k==='escape'){ if(t) setTool(null); else stop(); }
    else if((k==='r'||k===','||k==='.') && t && t.k==='group'){ t.rot=(t.rot+(k===','||(k==='r'&&e.shiftKey)? 3 : 1))&3; }
    else if(k==='[' || k==='-'){ S.size=Math.max(1,S.size-1); panel(); } else if(k===']' || k==='+'){ S.size=Math.min(7,S.size+1); panel(); }
    else if(k==='b'){ setTool({k:'erase'}); } else if(k==='v'){ setTool({k:'vary'}); } else if(k==='m' || k==='g'){ if(k==='g'){ S.grid=!S.grid; panel(); } else { S.rect=!S.rect; panel(); } } else ok=false;
    if(ok){ e.preventDefault(); e.stopImmediatePropagation(); markDirty(); } }
  function listen(on){ const f= on? 'addEventListener' : 'removeEventListener'; window[f]('pointerdown',down,true); window[f]('pointermove',move,true); window[f]('pointerup',up,true); window[f]('pointercancel',up,true); window[f]('keydown',key,true); }

  /* ---------------------------------------------------------------- over the map: the grid and what the tool would touch */
  function drawOverlay(c, W, H){
    door();
    const L=S.L; if(!L || !L.own.m || !state.map.terrainLayers.includes(L)) return; const o=L.own, m=o.m, tr=o.X.transition, ox=L.ox||0, oy=L.oy||0;
    const P=(x,y,z)=>{ const q=px(o,x*10,y*10,z); return [w2sX(q[0]-ox), w2sY(q[1]-oy)]; }, V=(x,y)=>P(x,y,m.Z[TL.vi(m,x,y)]*tr);
    const line=(a,b)=>{ c.moveTo(a[0],a[1]); c.lineTo(b[0],b[1]); }, cell=(x,y)=>{ const q=[V(x,y),V(x+1,y),V(x+1,y+1),V(x,y+1)]; c.beginPath(); q.forEach((p,i)=>c[i?'lineTo':'moveTo'](p[0],p[1])); c.closePath(); };
    c.save();
    if(S.grid && cam.zoom>0.09){ c.strokeStyle='rgba(255,255,255,.17)'; c.lineWidth=1; c.beginPath(); for(let y=0;y<=o.H;y++) for(let x=0;x<=o.W;x++){ const a=V(x,y); if(a[0]<-400||a[0]>W+400||a[1]<-300||a[1]>H+300) continue; if(x<o.W) line(a,V(x+1,y)); if(y<o.H) line(a,V(x,y+1)); } c.stroke(); }
    const p=S.hover, t=S.tool; if(p && t){ c.lineJoin='round';
      const dots=(vs,col)=>{ for(const v of vs){ const x=v%(m.W+1), y=Math.floor(v/(m.W+1)), q=V(x,y), a=Math.max(4,HX*0.5*cam.zoom), b=a*0.75; c.beginPath(); if(o.view){ c.moveTo(q[0]-a,q[1]); c.lineTo(q[0],q[1]-b); c.lineTo(q[0]+a,q[1]); c.lineTo(q[0],q[1]+b); } else c.rect(q[0]-a,q[1]-b,2*a,2*b); c.closePath(); c.fillStyle=col; c.fill(); c.strokeStyle='rgba(227,198,75,.95)'; c.lineWidth=1.2; c.stroke(); } };
      const inside=p.c>=0&&p.r>=0&&p.c<m.W&&p.r<m.H;
      if(t.k==='terr'||t.k==='up'||t.k==='down') dots(S.rect? (S.stroke&&S.stroke.from? box(S.stroke.from,p) : box(p,p)) : brush(p), t.k==='down'? 'rgba(90,160,240,.25)' : 'rgba(227,198,75,.25)');
      else if(t.k==='group'){ const [c0,r0]=groupAt(p), G=TL.groupCells(t.g,t.rot), ok=G.every(q=>c0+q.x>=0&&r0+q.y>=0&&c0+q.x<m.W&&r0+q.y<m.H);
        for(const q of G){ const x=c0+q.x, y=r0+q.y; if(x<0||y<0||x>=m.W||y>=m.H) continue; cell(x,y); c.fillStyle= ok? 'rgba(127,208,140,.28)' : 'rgba(220,90,80,.3)'; c.fill(); c.strokeStyle= ok? '#7fd08c' : '#dc5a50'; c.lineWidth=1.5; c.stroke(); }
        // how it will look, turned like this
        const gh=ghost(o,t.g,t.rot); if(gh && gh.im){ const x=Math.max(0,Math.min(m.W,c0)), y=Math.max(0,Math.min(m.H,r0)), q=P(c0,r0,m.Z[TL.vi(m,x,y)]*tr), k=cam.zoom*PPM/gh.p; c.globalAlpha=ok? .78 : .4; c.imageSmoothingEnabled=true; c.drawImage(gh.im, q[0]-gh.at[0]*k, q[1]-gh.at[1]*k, gh.im.width*k, gh.im.height*k); c.globalAlpha=1; } }
      else if(t.k==='cross' && inside){ const [c1,r1]=S.stroke&&S.stroke.moved? [p.c,p.r] : side(p), mid=(a,b)=>P(a+.5,b+.5,m.Z[TL.vi(m,Math.max(0,Math.min(m.W,a)),Math.max(0,Math.min(m.H,b)))]*tr); cell(p.c,p.r); c.strokeStyle='#e3c64b'; c.lineWidth=1.4; c.stroke(); if(!S.stroke){ c.beginPath(); line(mid(p.c,p.r),mid(c1,r1)); c.lineWidth=4; c.strokeStyle='rgba(227,198,75,.8)'; c.stroke(); } }
      else if(inside){ const g=m.cells[p.r*m.W+p.c]; if(t.k==='erase' && g && g.g){ m.cells.forEach((q,i)=>{ if(q && q.g===g.g){ cell(i%m.W,Math.floor(i/m.W)); c.fillStyle='rgba(220,90,80,.3)'; c.fill(); c.strokeStyle='#dc5a50'; c.lineWidth=1.4; c.stroke(); } }); } else { cell(p.c,p.r); c.strokeStyle= t.k==='erase'? '#dc5a50' : '#e3c64b'; c.lineWidth=1.6; c.stroke(); } } }
    c.restore();
  }

  /* ---------------------------------------------------------------- small pictures of terrains and buildings */
  const thumbs=new Map(); let chain=Promise.resolve();
  function thumb(key, q, spec, cvs){           // spec: {W, H, tiles:[{id,rot,lv}|null]}
    const put=im=>{ if(!im || !cvs.isConnected) return; const k=Math.min(cvs.width/im.width, cvs.height/im.height, 1.6), g=cvs.getContext('2d'); g.clearRect(0,0,cvs.width,cvs.height); g.imageSmoothingQuality='high'; g.drawImage(im,(cvs.width-im.width*k)/2,(cvs.height-im.height*k)/2,im.width*k,im.height*k); };
    if(thumbs.has(key)){ Promise.resolve(thumbs.get(key)).then(put); return; }
    const p=chain.then(()=>NWN1.job(async()=>{ if(!cvs.isConnected && !thumbs.has(key)) return null;
      const m={...spec, cells:spec.tiles}, o={set:q.name, X:q.X, W:spec.W, H:spec.H, m}, sc=await NWNSCENE.build(R(), null, {own:{tileset:q.name, set:q.set, W:spec.W, H:spec.H, tiles:spec.tiles, doors:doorsOf(o)}, cache:MODELS, doors:true, placeables:false, yaw:45});
      const r=await NWNRENDER.render(sc, R(), {ppm:Math.max(3,Math.min(14,cvs.width/((spec.W+spec.H)*10*K))), northTop:true, shadowMax:2048, chunk:512, back:sc.interior? 'black' : '', tex:NWNI.tex}); return crop(r.canvas); })).catch(e=>{ console.warn('NWNBUILD thumb',key,e); return null; });
    thumbs.set(key,p); chain=p; p.then(im=>{ if(im) thumbs.set(key,im); else thumbs.delete(key); put(im); });
  }
  function crop(c){ const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data; let x0=w,y0=h,x1=-1,y1=-1; for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(d[(y*w+x)*4+3]>16){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; } if(x1<0) return null; const o=document.createElement('canvas'); o.width=x1-x0+1; o.height=y1-y0+1; o.getContext('2d').drawImage(c,-x0,-y0); return o; }
  const plainSpec=(X_,n)=>{ const L=X_.byKey.get(TL.keyOf([n,n,n,n],[0,0,0,0],['','','',''])); return L? {W:1,H:1,tiles:[{id:L[0].id,rot:L[0].rot,lv:-L[0].lo}]} : null; };
  const crossSpec=(X_,n)=>{ for(const s of X_.shapes) if(s.e[0]===n && s.e[2]===n && !s.e[1] && !s.e[3] && s.h.every(h=>!h)){ const q=X_.byKey.get(s.k)[0]; return {W:1,H:1,tiles:[{id:q.id,rot:q.rot,lv:-q.lo}]}; } const s=X_.shapes.find(z=>z.e.includes(n)); if(!s) return null; const q=X_.byKey.get(s.k)[0]; return {W:1,H:1,tiles:[{id:q.id,rot:q.rot,lv:0}]}; };
  const groupSpec=g=>({W:g.C, H:g.R, tiles:g.t.map(id=>id<0? null : {id,rot:0,lv:0})});

  // a building as it will look on the map, small; at: where its south-west corner is in the picture
  const ghosts=new Map();
  function ghost(o, g, rot){
    const key=o.set+'|'+g.i+'|'+rot+'|'+o.view; if(ghosts.has(key)) return ghosts.get(key); const e={im:null, p:16, at:[0,0]}; ghosts.set(key,e); if(ghosts.size>60) ghosts.delete(ghosts.keys().next().value);
    NWN1.job(async()=>{ const q=SETS.get(o.set), [W,H]=TL.groupSize(g,rot), tiles=new Array(W*H).fill(null); for(const c of TL.groupCells(g,rot)) tiles[c.y*W+c.x]={id:c.id,rot,lv:0}; const s={set:o.set, X:q.X, W, H, view:o.view, x0:0, y0:0, m:{W,H,cells:tiles}}; s.w=Math.round(o.view? (W+H)*HX : W*400); s.h=Math.round(o.view? (W+H)*HY : H*400*SE);
      const pad=700, sc=await NWNSCENE.build(R(), null, {own:{tileset:o.set, set:q.set, W, H, tiles, doors:doorsOf(s)}, cache:MODELS, doors:true, placeables:false, yaw:o.view}), r=await NWNRENDER.render(sc, R(), {ppm:e.p, frame:frame(s,[0,-pad,s.w,s.h],e.p), shadowMax:2048, chunk:512, back:o.view && sc.interior? 'black' : '', tex:NWNI.tex}), a=px(s,0,0,0);
      e.im=r.canvas; e.at=[a[0]*e.p/PPM,(a[1]+pad)*e.p/PPM]; markDirty(); }).catch(x=>console.warn('NWNBUILD ghost',x)); return e;
  }

  /* ---------------------------------------------------------------- the panel */
  function setTool(t){ S.tool=t; panel(); markDirty(); }
  const isT=(k,n)=> S.tool && S.tool.k===k && (n===undefined || S.tool.name===n);
  let io=null;
  function panel(){
    let el=$('nwbPanel'); if(!S.L){ if(el) el.remove(); return; }
    const o=S.L.own, X_=o.X; if(!X_){ return; } const q=SETS.get(o.set), keep= el? el.querySelector('.nwb-groups') && el.querySelector('.nwb-groups').scrollTop : 0, sc0= el? el.scrollTop : 0;
    if(!el){ el=document.createElement('div'); el.id='nwbPanel'; stage.appendChild(el); for(const ev of ['pointerdown','mousedown','wheel','dblclick']) el.addEventListener(ev,e=>e.stopPropagation()); }
    const E=NWNI.S.bySet.get(o.set), b=(k,n,t,a,extra)=>`<button class="nwb-b" data-k="${k}" ${n!==undefined?`data-n="${esc(n)}"`:''} data-on="${a?1:0}" title="${esc(extra||t)}">${/^(terr|cross)$/.test(k)&&n?'<canvas width="112" height="76"></canvas>':''}<span>${esc(t)}</span></button>`;
    const terr=X_.terr.filter(t=>X_.shapes.some(s=>s.c.includes(t.name))), cross=X_.cross.filter(c=>X_.shapes.some(s=>s.e.includes(c.name)));
    el.innerHTML=`<div class="nwb-h"><b>🧱 ${esc(E? E.name : o.set)}</b><span id="nwbBusy" style="visibility:${S.busy>0?'visible':'hidden'}">⏳</span><button class="nwb-x" title="${X('Terminar de montar (Esc)','Finish building (Esc)')}">✕</button></div>
      <div class="nwb-s">${X_.interior? X('Salas','Rooms') : X('Terreno','Terrain')}</div><div class="nwb-g">${terr.map(t=>b('terr',t.name,nameOf(t),isT('terr',t.name))).join('')}</div>
      <div class="nwb-r"><label>${X('Tamaño','Size')} <input type="range" min="1" max="7" value="${S.size}" id="nwbSize"> <output>${S.size}</output></label><label title="${X('Arrastra para llenar un rectángulo (M)','Drag to fill a rectangle (M)')}"><input type="checkbox" id="nwbRect" ${S.rect?'checked':''}> ${X('Rectángulo','Rectangle')}</label></div>
      ${X_.heights? `<div class="nwb-g two">${b('up',undefined,'⛰ '+X('Subir','Raise'),isT('up'),X('Sube el terreno','Raises the ground'))}${b('down',undefined,'🕳 '+X('Bajar','Lower'),isT('down'),X('Baja el terreno','Lowers the ground'))}</div>` : ''}
      ${cross.length? `<div class="nwb-s">${X_.interior? X('Pasos y vallas','Ways and fences') : X('Caminos, ríos y muros','Roads, rivers and walls')} <i>${X('arrastra de casilla a casilla','drag from tile to tile')}</i></div><div class="nwb-g">${cross.map(t=>b('cross',t.name,nameOf(t),isT('cross',t.name))).join('')}</div>` : ''}
      <div class="nwb-g two">${b('erase',undefined,'🧽 '+X('Quitar','Remove'),isT('erase'),X('Quita un edificio, un camino o el terreno (B)','Removes a building, a road or the terrain (B)'))}${b('vary',undefined,'🎲 '+X('Variar','Vary'),isT('vary'),X('Cambia la casilla por otra igual (V · Mayús: la anterior)','Changes the tile for another alike (V · Shift: the previous one)'))}</div>
      <div class="nwb-s">${X('Edificios y conjuntos','Buildings and features')} <i>${X('R gira','R turns')}</i></div>
      <input type="text" id="nwbFind" placeholder="${X('Buscar…','Search…')}" value="${esc(S.find)}">
      <div class="nwb-groups"></div>
      <div class="nwb-r"><label title="G"><input type="checkbox" id="nwbGrid" ${S.grid?'checked':''}> ${X('Rejilla','Grid')}</label><button class="nwb-t" id="nwbAuto" title="${X('Mapa de búsqueda, muros, salidas y entradas en las puertas','Search map, walls, exits and entrances at the doors')}">⚙️ ${X('Automático','Automatic')}</button></div>`;
    el.querySelector('.nwb-x').onclick=()=>stop();
    el.querySelectorAll('.nwb-b').forEach(B=>{ const k=B.dataset.k, n=B.dataset.n; B.onclick=()=>{ const on=B.dataset.on==='1'; setTool(on? null : n!==undefined? {k,name:n} : {k}); };
      const c=B.querySelector('canvas'); if(c){ const s= k==='terr'? plainSpec(X_,n)||crossLess(X_,n) : crossSpec(X_,n); if(s) thumb(o.set+'|'+k+'|'+n,q,s,c); } });
    const sz=$('nwbSize'); sz.oninput=()=>{ S.size=+sz.value; sz.nextElementSibling.textContent=S.size; markDirty(); }; $('nwbRect').onchange=e=>{ S.rect=e.target.checked; }; $('nwbGrid').onchange=e=>{ S.grid=e.target.checked; markDirty(); };
    $('nwbFind').oninput=e=>{ S.find=e.target.value; groups(el,q); }; $('nwbAuto').onclick=async()=>{ while(pumping) await new Promise(r=>setTimeout(r,120)); NWN1.auto(); };
    groups(el,q); el.querySelector('.nwb-groups').scrollTop=keep||0; el.scrollTop=sc0;
  }
  const crossLess=(X_,n)=>{ const s=X_.shapes.find(z=>z.c.filter(q=>q===n).length>=3 && z.e.every(e=>!e)) || X_.shapes.find(z=>z.c.includes(n)); if(!s) return null; const q=X_.byKey.get(s.k)[0]; return {W:1,H:1,tiles:[{id:q.id,rot:q.rot,lv:0}]}; };
  function groups(el, q){
    const box_=el.querySelector('.nwb-groups'), f=S.find.trim().toLowerCase(), X_=q.X; box_.innerHTML=''; if(io) io.disconnect();
    const L=X_.groups.map(g=>({g, n:nameOf(g)})); // and every loose tile that no brush gives, at the end
    const loose=X_.tiles.filter(t=>t && !X_.inGroup.has(t.id)).map(t=>({g:{i:'t'+t.id, name:t.model, R:1, C:1, t:[t.id]}, n:t.model, loose:true}));
    io=new IntersectionObserver(es=>{ for(const e of es) if(e.isIntersecting){ io.unobserve(e.target); const c=e.target.querySelector('canvas'); thumb(q.name+'|g|'+e.target._g.i, q, groupSpec(e.target._g), c); } },{root:null, rootMargin:'120px'});
    const add=x=>{ const B=document.createElement('button'); B.className='nwb-gr'; B._g=x.g; B.dataset.on= S.tool && S.tool.k==='group' && S.tool.g.i===x.g.i? '1' : '0'; B.title=`${x.n} · ${x.g.C}×${x.g.R}`; B.innerHTML=`<canvas width="112" height="84"></canvas><span>${esc(x.n)}</span>`;
      B.onclick=()=>{ const on=B.dataset.on==='1'; S.tool= on? null : {k:'group', g:x.g, rot:S.tool && S.tool.k==='group'? S.tool.rot : 0}; el.querySelectorAll('.nwb-gr,.nwb-b').forEach(b=>b.dataset.on='0'); if(!on) B.dataset.on='1'; markDirty(); }; box_.appendChild(B); io.observe(B); };
    for(const x of L) if(!f || x.n.toLowerCase().includes(f) || String(x.g.name).toLowerCase().includes(f)) add(x);
    const T_=loose.filter(x=>!f || x.n.includes(f)); if(T_.length){ const h=document.createElement('button'); h.className='nwb-more'; h.textContent=X(`Casillas sueltas (${T_.length})`,`Loose tiles (${T_.length})`)+(S.loose? ' ▴' : ' ▾'); h.onclick=()=>{ S.loose=!S.loose; groups(el,q); }; box_.appendChild(h); if(S.loose) T_.forEach(add); }
  }

  /* ---------------------------------------------------------------- open and close */
  async function start(L){
    L=L||layer(); if(!L) return false; if(!NWN1.ready && typeof GFSTART!=='undefined' && GFSTART.use) await GFSTART.use('nwn'); if(!NWN1.ready){ toast(X('Carga primero Neverwinter Nights','Load Neverwinter Nights first'),true); return false; }
    if(typeof LUZ!=='undefined' && LUZ.open) LUZ.show(false,true);
    if(typeof CROP!=='undefined' && CROP.frame) CROP.stop(); if(state.mode!=='place') setMode('place'); deselect(); await need(L.own); S.L=L; S.tool=null; listen(false); listen(true); panel(); markDirty();
    if(typeof AREAWIN!=='undefined') AREAWIN.place(); return true;
  }
  // the way back (v16.0.2): while the window is closed, a button waits in the corner of any map made with a tileset · Shift+B
  function door(){
    const L= S.L? null : layer(), have=$('nwbOpen'); if(!L){ if(have) have.remove(); return; }
    let b=have; if(!b){ b=document.createElement('button'); b.id='nwbOpen'; b.type='button'; for(const ev of ['pointerdown','mousedown','dblclick']) b.addEventListener(ev,e=>e.stopPropagation()); b.onclick=()=>start(); stage.appendChild(b); }
    const E=typeof NWNI!=='undefined' && NWNI.S.bySet && NWNI.S.bySet.get(L.own.set), inside= L.own.X? L.own.X.interior : E? !E.ext : /interior/i.test(L.name), t='🧱 '+(inside? X('Salas y piezas','Rooms and pieces') : X('Terreno y edificios','Terrain and buildings'));
    if(b.textContent!==t){ b.textContent=t; b.title=X('Abre la ventana para seguir montando este mapa (Mayús+B)','Opens the window to go on building this map (Shift+B)'); }
  }
  function toggle(){ if(S.L) stop(); else if(layer()) start(); else dialog(); }
  if(typeof window!=='undefined') window.addEventListener('keydown',e=>{ if(!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !/^b$/i.test(e.key) || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target&&e.target.tagName)||'') || (e.target&&e.target.isContentEditable) || (typeof GFSTART!=='undefined' && GFSTART.visible) || !(S.L||layer())) return; toggle(); e.preventDefault(); e.stopImmediatePropagation(); },true);
  function stop(){ if(!S.L) return; if(S.stroke) release(); listen(false); S.L=null; S.tool=null; S.hover=null; panel(); markDirty(); }

  // a map of w × h px made of a tileset; o: {view, terrain (the one it starts with), name, prefix, res}
  async function create(set, w, h, o){
    o=o||{}; const q=await loadSet(set), view= o.view===0? 0 : 45, big=q.X.interior? 0 : 1; let W,H,x0,y0;
    if(view){ const N=Math.ceil((w+500)/(2*HX)+(h+500+big*300)/(2*HY)); W=H=N; x0=Math.round(N*HX-w/2); y0=Math.round(N*HY-h/2-big*150); }
    else { W=Math.ceil(w/400)+2; H=Math.ceil(h/(400*SE))+3; x0=400; y0=Math.round(400*SE); }
    const own={set:q.name, view, W, H, x0, y0, w, h, t:[], X:q.X, m:TL.create(q.X,W,H,o.terrain||null,o.seed)};
    return place(q, own, o.name||nameSet(q));
  }
  const nameSet=q=>{ const E=NWNI.S.bySet.get(q.name); return E? E.name.replace(/^★ /,'') : q.name; };
  async function place(q, own, name){
    const w=own.w, h=own.h, m=newMap(Math.ceil(w/TILE), Math.ceil(h/TILE)); m.pxW=w; m.pxH=h; m.source={kind:'nwn', name:'NWN_'+q.name, own:true}; m.bgColor='#000000';
    stop(); state.map=m; state.undo.length=0; state.redo.length=0; deselect(); if(typeof GFDOC!=='undefined') GFDOC.expect(null);
    if(typeof AREA!=='undefined') AREA.load(m,null); if(typeof IEAREA!=='undefined') IEAREA.load(m,null);
    const E=NWNI.S.bySet.get(q.name), L={id:m.nextTerrId++, kind:'nwnground', name:'🧱 '+name, module:null, area:null, user:!!(E && E.user), own, opt:{ppm:PPM, shadows:true, obj:true, lowWalls:true, northTop:false, style:'', yaw:own.view}, w, h, opacity:1, visible:true, blend:'source-over', locked:true};
    m.terrainLayers.push(L); m.activeTerr=L.id;
    if(typeof AREA!=='undefined'){ const A=AREA.A(), i=q.X.interior; Object.assign(A.flags,{outdoor:!i, daynight:false, weather:!i, city:/^tcn/.test(q.name), forest:!i && !/^tcn/.test(q.name), dungeon:/^td/.test(q.name) && i, night:false}); A.rain=0; A.snow=0; A.lightning=0; A.scale=1; A.modName='NWN_'+q.name; AREA.A(); }
    const em=$('empty'); if(em) em.style.display='none'; if(typeof GFSTART!=='undefined' && GFSTART.visible) GFSTART.hide();
    compositeTerrain(); renderTerrList(); renderTerrProps(); fitView(); renderObjList(); markDirty(); renderMinimap(); updateStatus();
    await start(L); await NWN_ensure(L); return L;
  }
  // an area of a module, with its tiles ready to change (its furniture and people are not brought)
  async function fromArea(file, a, view){
    const are=await NWN1.areaTiles(file, a.res); if(!are) throw new Error('ARE'); const q=await loadSet(are.set), W=are.W, H=are.H, v= view===0? 0 : 45, pad=Math.round((q.X.interior? 6 : 16)*CE*PPM);
    const own={set:q.name, view:v, W, H, x0:0, y0:-pad, w:Math.round(v? (W+H)*HX : W*400), h:Math.round(v? (W+H)*HY : H*400*SE)+pad, t:are.t, X:q.X, m:null}; own.m=toMap(q.X,own,own.t);
    return place(q, own, a.name);
  }

  /* ---------------------------------------------------------------- the dialog */
  const SIZES=[[2560,1920],[3840,2880],[5120,3840],[7680,5760]];
  async function dialog(){
    if(!NWN1.ready){ if(typeof GFSTART!=='undefined' && GFSTART.use) await GFSTART.use('nwn'); if(!NWN1.ready) return; } for(let i=0;i<40 && !NWNI.ready;i++) await new Promise(r=>setTimeout(r,150));
    let last={}; try{ last=JSON.parse(localStorage.getItem('gf.nwnb')||'{}')||{}; }catch(_e){}
    const all=NWNI.S.sets, ex=all.filter(e=>e.ext), it=all.filter(e=>!e.ext), opt=e=>`<option value="${esc(e.res)}">${esc(e.name)} (${esc(e.res)})</option>`, L0=layer();
    const body=mdlModal('🧱 '+X('Montar un mapa con un tileset de NWN','Build a map with an NWN tileset'),`<div class="iex" style="font-size:13.5px">
      <div class="iex-hint">${X('Elige el tipo de sitio y pinta el mapa: terreno, alturas, caminos, muros y edificios. Las casillas se escogen y se unen solas. Los tuyos (haks) llevan ★.','Choose the kind of place and paint the map: terrain, heights, roads, walls and buildings. The tiles are chosen and joined by themselves. Yours (haks) have a ★.')}</div>
      <div class="iex-card plain" style="display:flex;gap:14px"><select id="nbSet" class="iex-in" size="16" style="width:46%;height:auto"><optgroup label="${X('Exteriores','Outdoors')}">${ex.map(opt).join('')}</optgroup><optgroup label="${X('Interiores','Indoors')}">${it.map(opt).join('')}</optgroup></select>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px"><div style="background:#0b0d10;border:1px solid #2c333c;border-radius:6px;height:230px;display:flex;align-items:center;justify-content:center"><canvas id="nbPic" width="400" height="224" style="max-width:100%"></canvas></div><div class="iex-ro" id="nbInfo" style="min-height:2.4em"></div></div></div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${X('Empezar con','Start with')}</label><div class="iex-val"><select class="iex-in" id="nbTer"></select></div></div>
        <div class="iex-row"><label>${X('Tamaño','Size')}</label><div class="iex-val" style="display:flex;gap:6px;align-items:center"><select class="iex-in" id="nbSize">${SIZES.map(([w,h],i)=>`<option value="${w}x${h}">${w} × ${h} px · ${[X('pequeño','small'),X('mediano','medium'),X('grande (exterior de BG)','large (BG exterior)'),X('muy grande','very large')][i]}</option>`).join('')}<option value="x">${X('otro…','other…')}</option></select><span id="nbOther" hidden><input class="iex-in" type="number" id="nbW" min="800" max="12000" step="64" value="${last.w||5120}" style="width:92px"> × <input class="iex-in" type="number" id="nbH" min="600" max="12000" step="64" value="${last.h||3840}" style="width:92px"> px</span></div></div>
        <div class="iex-row"><label>${X('Vista','View')}</label><div class="iex-val"><select class="iex-in" id="nbView"><option value="45">${X('de esquina, como en Baldur\'s Gate','from the corner, as in Baldur\'s Gate')}</option><option value="0">${X('de frente','straight on')}</option></select></div></div>
        <div class="iex-btns"><button class="iex-btn big" id="nbGo">🧱 ${X('Empezar a montar','Start building')}</button>${L0? `<button class="iex-btn" id="nbBack">↩ ${X('Seguir con el mapa abierto','Go on with the open map')}</button>` : ''}</div></div></div>`), g=id=>body.querySelector('#'+id);
    const sel=g('nbSet'), pic=g('nbPic'); sel.value= all.some(e=>e.res===last.set)? last.set : (ex.find(e=>e.res==='ttr01')||ex[0]||all[0]||{}).res||''; g('nbView').value=String(last.view===0? 0 : 45);
    const sz=`${last.w||5120}x${last.h||3840}`; g('nbSize').value=[...g('nbSize').options].some(o=>o.value===sz)? sz : 'x'; const other=()=>{ g('nbOther').hidden=g('nbSize').value!=='x'; }; other(); g('nbSize').onchange=other;
    let tok=0; const show=async()=>{ const id=++tok; pic.getContext('2d').clearRect(0,0,pic.width,pic.height); g('nbInfo').textContent=''; let q; try{ q=await loadSet(sel.value); }catch(e){ g('nbInfo').textContent='⚠ '+e.message; return; } if(id!==tok) return; const X_=q.X;
      const P=X_.plain.length? X_.plain : [X_.def]; g('nbTer').innerHTML=P.map(n=>{ const t=X_.terr.find(z=>z.name===n)||{name:n}; return `<option value="${esc(n)}" ${n===X_.def?'selected':''}>${esc(nameOf(t))}</option>`; }).join('');
      g('nbInfo').textContent=[X_.terr.map(nameOf).join(', '), X_.groups.length+' '+X('edificios y conjuntos','buildings and features'), X_.heights? X('con alturas','with heights') : ''].filter(Boolean).join(' · ');
      thumb('set|'+q.name, q, demo(X_), pic); };
    sel.onchange=show; show(); sel.ondblclick=()=>g('nbGo').click(); if(g('nbBack')) g('nbBack').onclick=()=>{ $('mdlToolModal').classList.remove('show'); start(L0); };
    g('nbGo').onclick=async()=>{ const [w,h]= g('nbSize').value==='x'? [Math.max(800,Math.min(12000,+g('nbW').value||5120)),Math.max(600,Math.min(12000,+g('nbH').value||3840))] : g('nbSize').value.split('x').map(Number), view=+g('nbView').value;
      try{ localStorage.setItem('gf.nwnb',JSON.stringify({set:sel.value,w,h,view})); }catch(_e){} $('mdlToolModal').classList.remove('show'); toast('🧱 '+X('Preparando el mapa…','Preparing the map…')); try{ await create(sel.value,w,h,{view,terrain:g('nbTer').value}); }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); } };
  }
  // a little place with some of everything, to show a tileset
  function demo(X_){
    const W=7, H=6, m=TL.create(X_,W,H,null,11), v=(x,y)=>TL.vi(m,x,y), ot=X_.terr.map(t=>t.name).filter(n=>n!==X_.def && n!=='black');
    if(X_.interior){ const a=ot.includes(X_.floor)? X_.floor : ot[0]; if(a) TL.paint(X_,m,[1,2,3,4,5,6].flatMap(x=>[1,2,3,4].map(y=>v(x,y))).filter(q=>!TL.isBorder(m,q)),a); if(ot[1]) TL.paint(X_,m,[v(4,2),v(5,2),v(4,3),v(5,3)],ot.find(n=>n!==a)); }
    else { if(ot[0]) TL.paint(X_,m,[v(1,0),v(2,0),v(1,1),v(2,1),v(0,0),v(0,1)],ot[0]); if(ot[1]) TL.paint(X_,m,[v(6,5),v(7,5),v(6,6),v(7,6),v(5,6)],ot[1]); const x=X_.cross.find(c=>/road|street|stream/.test(c.name)); if(x) TL.cross(X_,m,Array.from({length:W+1},(_,c)=>TL.edgeBetween(m,c-1,3,c,3)),x.name); }
    let n=0; for(const g of X_.groups){ if(g.R*g.C<2 || g.R>3 || g.C>3) continue; for(const [c,r] of X_.interior? [[2,1],[4,3]] : [[3,0],[0,4],[4,4]]) if(m.cells[r*W+c] && !m.cells[r*W+c].g && TL.drop(X_,m,g,c,r,0)){ n++; break; } if(n>=(X_.interior?1:3)) break; }
    return {W,H,tiles:m.cells};
  }
  return { world, topOf:top, loadSet, nameOf, save, open, need, layer, doorsOf, cellsAt, redraw, render, scene, sample, px, at, pick, active, start, stop, toggle, create, fromArea, dialog, undoApply, drawOverlay, setTool, act, S, get on(){ return !!S.L; }, get pumping(){ return pumping||dirty.size>0; } };
})();
if(typeof window!=='undefined') window.NWNBUILD=NWNBUILD;
