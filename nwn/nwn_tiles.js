"use strict";
/* ============================================================ NEVERWINTER NIGHTS · building a map with a tileset: the rules (v15)
   What the Aurora Toolset does when it paints: the map is a grid of tiles (10 × 10 m) and what is painted is
     · the TERRAIN and the HEIGHT of each corner of the grid (grass, water, trees · floor, wall…),
     · the CROSSER of each edge between two tiles (road, stream, wall · doorway, corridor…),
     · GROUPS: buildings and features of one or more tiles, put as they are.
   The .set file says, for every tile, which terrain, height and crosser it has on its corners and edges; a tile can be
   used in a place when all of them agree, turned 0, 90, 180 or 270°. When what is painted leaves a place without a tile,
   the corners and edges around it are changed as little as possible until every place has one again (solve).
   Checked against the 113 areas of the first chapter: turns are counter-clockwise, rows go up from the south, and the
   tiles of a group come row by row from the south-west.
   Corners of a tile: 0 north-west · 1 south-west · 2 south-east · 3 north-east; edges: 0 west · 1 south · 2 east · 3 north
   (both counter-clockwise, so turning a tile is moving the list along).
   No DOM: also used in the tests. */
const NWNTILES=(()=>{
  const lc=s=>String(s==null? '' : s).trim().toLowerCase();
  const SETS=new WeakMap();

  /* ---------------------------------------------------------------- what a tileset offers */
  function rules(set){
    if(SETS.has(set)) return SETS.get(set);
    const I=set.ini||{}, count=k=>+((I[k]||{}).count||0), tiles=[], terr=[], cross=[], groups=[], inGroup=new Set();
    for(let i=0;i<count('terrain types');i++){ const t=I['terrain'+i]; if(t) terr.push({name:lc(t.name), strref:+t.strref}); }
    for(let i=0;i<count('crosser types');i++){ const t=I['crosser'+i]; if(t) cross.push({name:lc(t.name), strref:+t.strref}); }
    for(let i=0;i<set.tiles.length;i++){ const t=I['tile'+i]; if(!t || !t.model){ tiles.push(null); continue; }
      const doors=[]; for(let d=0;d<(+t.doors||0);d++){ const D=I['tile'+i+'door'+d]; if(D) doors.push({type:+D.type||0, x:+D.x||0, y:+D.y||0, z:+D.z||0, ang:+D.orientation||0}); }
      tiles.push({id:i, model:lc(t.model), c:[lc(t.topleft),lc(t.bottomleft),lc(t.bottomright),lc(t.topright)], h:[+t.topleftheight||0,+t.bottomleftheight||0,+t.bottomrightheight||0,+t.toprightheight||0],
        e:[lc(t.left),lc(t.bottom),lc(t.right),lc(t.top)], doors}); }
    for(let i=0;i<count('groups');i++){ const g=I['group'+i]; if(!g) continue; const R=+g.rows||1, C=+g.columns||1, t=[]; let any=false;
      for(let k=0;k<R*C;k++){ const v=g['tile'+k]===undefined? -1 : +g['tile'+k]; const ok=v>=0 && tiles[v]; t.push(ok? v : -1); if(ok){ any=true; inGroup.add(v); } }
      if(any) groups.push({i, name:String(g.name||'').trim(), strref:+g.strref, R, C, t}); }
    // what can be painted: every free tile in its 4 turns, by what it has on its corners and edges
    const byKey=new Map(), shapes=[], seen=new Map();
    for(const t of tiles){ if(!t || inGroup.has(t.id)) continue;
      for(let r=0;r<4;r++){ const s=turned(t,r), lo=Math.min(...s.h), h=s.h.map(v=>v-lo), k=keyOf(s.c,h,s.e); let L=byKey.get(k);
        if(!L){ byKey.set(k,L=[]); shapes.push({c:s.c, h, e:s.e, k}); }
        const q=L.find(z=>z.id===t.id); if(!q) L.push({id:t.id, rot:r, lo, rots:[r]}); else q.rots.push(r); } }
    const G=I.general||{}, names=new Set(terr.map(t=>t.name)); let def=lc(G.default);
    // the terrain a new map starts with: the tileset's own, if there is a tile for it
    const plain=n=>byKey.has(keyOf([n,n,n,n],[0,0,0,0],['','','','']));
    if(!plain(def)) def=[lc(G.floor),lc(G.border),...names].find(plain) || def;
    const X={ set, tiles, terr, cross, groups, inGroup, byKey, shapes, def, floor:lc(G.floor), border:lc(G.border), interior:!!set.interior, heights:+(G.hasheighttransition||0)===1, transition:set.transition||5, plain:terr.map(t=>t.name).filter(plain) };
    SETS.set(set,X); return X;
  }
  // a tile turned r × 90° counter-clockwise: its corner j is the one that was at j − r
  function turned(t, r){ const at=(L,j)=>L[(j-r+4)&3]; return {c:[0,1,2,3].map(j=>at(t.c,j)), h:[0,1,2,3].map(j=>at(t.h,j)), e:[0,1,2,3].map(j=>at(t.e,j))}; }
  const keyOf=(c,h,e)=>c.join(',')+'|'+h.join(',')+'|'+e.join(',');

  /* ---------------------------------------------------------------- the map: {W, H, T: terrain and Z: height of the corners, E: crossers of the edges, cells} */
  // corners: (W+1) × (H+1), row 0 = south · edges: first the ones between tiles side by side (west/east), then north/south
  const vi=(m,x,y)=>y*(m.W+1)+x;
  const corners=(m,c,r)=>[vi(m,c,r+1), vi(m,c,r), vi(m,c+1,r), vi(m,c+1,r+1)];
  const nWE=m=>(m.W+1)*m.H;
  const edges=(m,c,r)=>[r*(m.W+1)+c, nWE(m)+r*m.W+c, r*(m.W+1)+c+1, nWE(m)+(r+1)*m.W+c];
  function cellsOfCorner(m, v){ const x=v%(m.W+1), y=Math.floor(v/(m.W+1)), o=[]; for(const [c,r] of [[x-1,y-1],[x,y-1],[x-1,y],[x,y]]) if(c>=0&&r>=0&&c<m.W&&r<m.H) o.push(r*m.W+c); return o; }
  function cellsOfEdge(m, e){ const n=nWE(m), o=[]; let c,r; if(e<n){ c=e%(m.W+1); r=Math.floor(e/(m.W+1)); if(c>0) o.push(r*m.W+c-1); if(c<m.W) o.push(r*m.W+c); } else { c=(e-n)%m.W; r=Math.floor((e-n)/m.W); if(r>0) o.push((r-1)*m.W+c); if(r<m.H) o.push(r*m.W+c); } return o; }
  const isBorder=(m,v)=>{ const x=v%(m.W+1), y=Math.floor(v/(m.W+1)); return x===0||y===0||x===m.W||y===m.H; };

  // (mulberry32: seeds that follow each other give numbers with nothing in common)
  function rng(seed){ let s=seed>>>0; return ()=>{ s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
  // which of the tiles that fit: the plain one (the first of the list) more often than all the others together; turned any way it fits
  function choose(L, rnd){ const q= L.length<2 || rnd()<0.6? L[0] : L[1+Math.floor(rnd()*(L.length-1))]; return {id:q.id, lo:q.lo, rot:q.rots[Math.floor(rnd()*q.rots.length)]}; }

  function create(X, W, H, terrain, seed){
    const t=terrain||X.def, m={W,H,T:new Array((W+1)*(H+1)).fill(t), Z:new Array((W+1)*(H+1)).fill(0), E:new Array((W+1)*H+W*(H+1)).fill(''), cells:new Array(W*H).fill(null), ng:1, seed:(seed||Date.now())>>>0};
    // an interior is closed all round
    if(X.interior && t!==X.def) for(let v=0;v<m.T.length;v++) if(isBorder(m,v)) m.T[v]=X.def;
    const bad=[]; for(let i=0;i<m.cells.length;i++) if(!fit(X,m,i,rng(m.seed+i*7919))) bad.push(i);
    if(bad.length) solve(X,m,{V:new Map(),E:new Map()},bad);
    return m;
  }
  // from the tiles of an area ([{id, rot, h}]): corners and edges as its tiles say
  function fromTiles(X, W, H, list){
    const m={W,H,T:new Array((W+1)*(H+1)).fill(X.def), Z:new Array((W+1)*(H+1)).fill(0), E:new Array((W+1)*H+W*(H+1)).fill(''), cells:new Array(W*H).fill(null), ng:1, seed:1};
    for(let i=0;i<m.cells.length;i++){ const q=list[i], t=q && X.tiles[q.id]; if(!t) continue; const s=turned(t,q.rot&3), V=corners(m,i%W,Math.floor(i/W)), E=edges(m,i%W,Math.floor(i/W));
      m.cells[i]={id:q.id, rot:q.rot&3, lv:q.h|0, ...(q.g? {g:q.g} : {})}; if(q.g>=m.ng) m.ng=q.g+1; for(let j=0;j<4;j++){ m.T[V[j]]=s.c[j]; m.Z[V[j]]=s.h[j]+(q.h|0); m.E[E[j]]=s.e[j]; } }
    // tiles of a group that stand together as the group says (areas made in the toolset do not keep which ones)
    const first=new Map(); for(const g of X.groups) if(g.R*g.C>1 || true) for(let k=0;k<g.t.length;k++) if(g.t[k]>=0){ if(!first.has(g.t[k])) first.set(g.t[k],[]); first.get(g.t[k]).push([g,k]); }
    for(let i=0;i<m.cells.length;i++){ const c=m.cells[i]; if(!c || c.g || !first.has(c.id)) continue;
      let done=false; for(const [g,k] of first.get(c.id)){ const P=groupCells(g,c.rot), at=P.find(p=>p.k===k), c0=i%W-at.x, r0=Math.floor(i/W)-at.y;
        if(P.every(p=>{ const x=c0+p.x, y=r0+p.y, q= x>=0&&y>=0&&x<W&&y<H? m.cells[y*W+x] : null; return q && !q.g && q.id===p.id && q.rot===c.rot; })){ const n=m.ng++; for(const p of P){ const q=m.cells[(r0+p.y)*W+c0+p.x]; q.g=n; } done=true; break; } }
      if(!done) c.g=m.ng++; }
    return m;
  }
  const clone=m=>({...m, T:m.T.slice(), Z:m.Z.slice(), E:m.E.slice(), cells:m.cells.map(c=>c? {...c} : null)});
  const list=m=>m.cells.map(c=>c? [c.id,c.rot,c.lv,...(c.g? [c.g] : [])] : [-1,0,0]);

  // the shape a place needs, and a tile for it (the one it has, when it still fits)
  function need(m, i){ const c=i%m.W, r=Math.floor(i/m.W), V=corners(m,c,r), E=edges(m,c,r), z=V.map(v=>m.Z[v]), lo=Math.min(...z); return {k:keyOf(V.map(v=>m.T[v]), z.map(v=>v-lo), E.map(e=>m.E[e])), lo}; }
  function fit(X, m, i, rnd){
    const cur=m.cells[i]; if(cur && cur.g) return true;
    const n=need(m,i), L=X.byKey.get(n.k); if(!L) return false;
    if(cur && L.some(q=>q.id===cur.id && q.rots.includes(cur.rot) && n.lo-q.lo===cur.lv)) return true;
    const q=choose(L,rnd); m.cells[i]={id:q.id, rot:q.rot, lv:n.lo-q.lo}; return true;
  }

  /* ---------------------------------------------------------------- painting: put what is asked and mend the rest */
  /* want: {V: Map corner → [terrain, height], E: Map edge → crosser}; more: places to look at too.
     Works on m; → the places changed, or null when there is no way (m is left as it was). */
  function solve(X, m, want, more, opt){
    const T=m.T.slice(), Z=m.Z.slice(), E=m.E.slice(), hardV=new Set(), hardE=new Set(), maxSteps=(opt&&opt.steps)||1500;
    // corners and edges of the groups do not move
    for(let i=0;i<m.cells.length;i++){ const c=m.cells[i]; if(!c || !c.g) continue; for(const v of corners(m,i%m.W,Math.floor(i/m.W))) hardV.add(v); for(const e of edges(m,i%m.W,Math.floor(i/m.W))) hardE.add(e); }
    const touched=new Set(more||[]);
    for(const [v,[t,z]] of want.V){ if(hardV.has(v) && (T[v]!==t || Z[v]!==z)) return null; T[v]=t; Z[v]=z; hardV.add(v); for(const i of cellsOfCorner(m,v)) touched.add(i); }
    for(const [e,x] of want.E){ if(hardE.has(e) && E[e]!==x) return null; E[e]=x; hardE.add(e); for(const i of cellsOfEdge(m,e)) touched.add(i); }
    const free=i=>!(m.cells[i] && m.cells[i].g);
    const keyAt=i=>{ const c=i%m.W, r=Math.floor(i/m.W), V=corners(m,c,r), D=edges(m,c,r), z=V.map(v=>Z[v]), lo=Math.min(...z); return keyOf(V.map(v=>T[v]), z.map(v=>v-lo), D.map(e=>E[e])); };
    const bad=new Set(); for(const i of touched) if(free(i) && !X.byKey.has(keyAt(i))) bad.add(i);
    let steps=0;
    function options(i){
      const c=i%m.W, r=Math.floor(i/m.W), V=corners(m,c,r), D=edges(m,c,r), out=[];
      for(const s of X.shapes){
        // the edges first: they rule out most
        let cost=0, ok=true; for(let j=0;j<4 && ok;j++) if(s.e[j]!==E[D[j]]){ if(hardE.has(D[j])) ok=false; else cost+= s.e[j]===''? 3 : 7; } if(!ok) continue;
        for(let j=0;j<4 && ok;j++) if(s.c[j]!==T[V[j]]){ if(hardV.has(V[j])) ok=false; else cost+= s.c[j]===X.def? 2.6 : 3; } if(!ok) continue;
        let lvs=null; for(let j=0;j<4;j++) if(hardV.has(V[j])){ const l=Z[V[j]]-s.h[j]; if(lvs===null) lvs=[l]; else if(lvs[0]!==l){ ok=false; break; } } if(!ok) continue;
        if(lvs===null) lvs=[...new Set([0,1,2,3].map(j=>Z[V[j]]-s.h[j]))];
        for(const l of lvs){ let k=cost; for(let j=0;j<4;j++) k+=2*Math.abs(l+s.h[j]-Z[V[j]]); if(k>0) out.push({k, s, l}); } }
      out.sort((a,b)=>a.k-b.k); return out.slice(0,14);
    }
    function go(){
      if(!bad.size) return true; if(++steps>maxSteps) return false;
      // the place with the fewest ways out goes first
      let best=null, n=0; for(const i of bad){ const o=options(i); if(!o.length) return false; if(!best || o.length<best.o.length || (o.length===best.o.length && o[0].k<best.o[0].k)) best={i,o}; if(++n>10) break; }
      const i=best.i, c=i%m.W, r=Math.floor(i/m.W), V=corners(m,c,r), D=edges(m,c,r);
      for(const {s,l} of best.o){
        const uv=[], ue=[], look=new Set([i]);
        for(let j=0;j<4;j++){ if(T[V[j]]!==s.c[j] || Z[V[j]]!==l+s.h[j]){ uv.push([V[j],T[V[j]],Z[V[j]]]); T[V[j]]=s.c[j]; Z[V[j]]=l+s.h[j]; hardV.add(V[j]); for(const q of cellsOfCorner(m,V[j])) look.add(q); }
          if(E[D[j]]!==s.e[j]){ ue.push([D[j],E[D[j]]]); E[D[j]]=s.e[j]; hardE.add(D[j]); for(const q of cellsOfEdge(m,D[j])) look.add(q); } }
        const was=[]; for(const q of look){ const b=free(q) && !X.byKey.has(keyAt(q)); if(b!==bad.has(q)){ was.push([q,!b]); if(b) bad.add(q); else bad.delete(q); } }
        for(const q of look) touched.add(q);
        if(go()) return true;
        for(const [q,b] of was) if(b) bad.add(q); else bad.delete(q);
        for(const [v,t,z] of uv){ T[v]=t; Z[v]=z; hardV.delete(v); } for(const [e,x] of ue){ E[e]=x; hardE.delete(e); }
        if(steps>maxSteps) return false;
      }
      return false;
    }
    if(!go()) return null;
    m.T=T; m.Z=Z; m.E=E; const rnd=rng(m.seed=(m.seed*1103515245+12345)>>>0), out=[];
    for(const i of touched){ if(!free(i)) continue; const a=m.cells[i], b=a && `${a.id},${a.rot},${a.lv}`; m.cells[i]=a; fit(X,m,i,rnd); const c=m.cells[i]; if(!b || b!==`${c.id},${c.rot},${c.lv}`) out.push(i); }
    return out;
  }

  // terrain on some corners (keeping their height); all at once, or one by one what can be
  function paint(X, m, verts, terrain){
    const L=verts.filter(v=>!(X.interior && isBorder(m,v) && terrain!==X.def)), want={V:new Map(), E:new Map()}; for(const v of L) want.V.set(v,[terrain,m.Z[v]]);
    if(!L.length) return null; if(L.every(v=>m.T[v]===terrain)) return [];
    const all=solve(X,m,want); if(all || L.length<2) return all;
    const out=new Set(); let any=false; for(const v of L){ const r=solve(X,m,{V:new Map([[v,[terrain,m.Z[v]]]]),E:new Map()},null,{steps:1200}); if(r){ any=true; r.forEach(i=>out.add(i)); } } return any? [...out] : null;
  }
  function raise(X, m, verts, d, lo, hi){
    const want={V:new Map(), E:new Map()}; for(const v of verts){ const z=m.Z[v]+d; if(z<(lo==null? -4 : lo) || z>(hi==null? 12 : hi)) return null; want.V.set(v,[m.T[v],z]); }
    return solve(X,m,want);
  }
  const cross=(X, m, list, name)=>{ const want={V:new Map(), E:new Map(list.map(e=>[e,name]))}; if(list.every(e=>m.E[e]===name)) return []; return solve(X,m,want); };
  // the edge between two places side by side; b outside the map: the edge of a on that side
  function edgeBetween(m, c0,r0, c1,r1){ const inA=c0>=0&&r0>=0&&c0<m.W&&r0<m.H; if(!inA){ if(c1<0||r1<0||c1>=m.W||r1>=m.H) return -1; [c0,r0,c1,r1]=[c1,r1,c0,r0]; }
    const D=edges(m,c0,r0); return c1<c0? D[0] : r1<r0? D[1] : c1>c0? D[2] : r1>r0? D[3] : -1; }

  /* ---------------------------------------------------------------- groups */
  // where each tile of a group falls, turned: [{x, y, id, k}], from its south-west corner
  function groupCells(g, rot){ rot&=3; const o=[]; for(let y=0;y<g.R;y++) for(let x=0;x<g.C;x++){ const k=y*g.C+x; if(g.t[k]<0) continue;
      const [X,Y]= rot===0? [x,y] : rot===1? [g.R-1-y,x] : rot===2? [g.C-1-x,g.R-1-y] : [y,g.C-1-x]; o.push({x:X, y:Y, id:g.t[k], k}); } return o; }
  const groupSize=(g,rot)=> rot&1? [g.R,g.C] : [g.C,g.R];
  function drop(X, m, g, c0, r0, rot){
    const P=groupCells(g,rot); if(P.some(p=>c0+p.x<0||r0+p.y<0||c0+p.x>=m.W||r0+p.y>=m.H)) return null;
    const back=clone(m), gone=new Set(), look=new Set(); for(const p of P){ const c=m.cells[(r0+p.y)*m.W+c0+p.x]; if(c && c.g) gone.add(c.g); }
    for(const n of gone) for(const i of lift(X,m,n)) look.add(i);
    // the height: the one most of its corners have now
    const vote=new Map(); for(const p of P){ const s=turned(X.tiles[p.id],rot), V=corners(m,c0+p.x,r0+p.y); for(let j=0;j<4;j++){ const l=m.Z[V[j]]-s.h[j]; vote.set(l,(vote.get(l)||0)+1); } }
    const lvs=[...vote].sort((a,b)=>b[1]-a[1]).map(q=>q[0]);
    for(const lv of lvs.slice(0,3)){ const want={V:new Map(),E:new Map()}, t=clone(m), n=t.ng++, mine=[]; let ok=true;
      for(const p of P){ const s=turned(X.tiles[p.id],rot), V=corners(m,c0+p.x,r0+p.y), D=edges(m,c0+p.x,r0+p.y); for(let j=0;j<4;j++){ want.V.set(V[j],[s.c[j],lv+s.h[j]]); want.E.set(D[j],s.e[j]); } }
      if(X.interior) for(const [v,[q]] of want.V) if(isBorder(m,v) && q!==X.def) ok=false; if(!ok) break;
      // first its places are empty (no tile has to fit there), then the ones around are mended
      for(const p of P){ const i=(r0+p.y)*m.W+c0+p.x; t.cells[i]={id:p.id, rot:rot&3, lv, g:-1}; mine.push(i); }
      const around=new Set(look); for(const i of mine) for(const v of corners(m,i%m.W,Math.floor(i/m.W))) for(const q of cellsOfCorner(m,v)) around.add(q);
      const hold=mine.map(i=>t.cells[i]); for(const i of mine) t.cells[i]=null;
      const r=solveAround(X,t,want,[...around].filter(i=>!mine.includes(i)),new Set(mine)); if(!r) continue;
      mine.forEach((i,k)=>{ t.cells[i]={...hold[k], g:n}; }); Object.assign(m,t); return [...new Set([...r,...mine,...look])]; }
    Object.assign(m,back); return null;
  }
  // like solve, with places that are left alone (the ones a group is about to take)
  function solveAround(X, m, want, more, skip){
    const MARK=-7; for(const i of skip) m.cells[i]={id:-1,rot:0,lv:0,g:MARK};
    // their corners are asked for in «want»: let them be set there
    const keep=new Map(); for(const i of skip){ keep.set(i,m.cells[i]); m.cells[i]=null; }
    const byKey=X.byKey, X2={...X, byKey:{has:k=>byKey.has(k), get:k=>byKey.get(k)}};
    // the places to skip count as full whatever they ask for
    m.cells=m.cells.slice(); const res=solveSkip(X2,m,want,more,skip); return res;
  }
  function solveSkip(X, m, want, more, skip){
    const old=m.cells; const hv=new Set(want.V.keys()), he=new Set(want.E.keys());
    // set the group's corners first, then mend outside with them fixed
    for(let i=0;i<old.length;i++){ const c=old[i]; if(!c || !c.g || skip.has(i)) continue; const V=corners(m,i%m.W,Math.floor(i/m.W)), D=edges(m,i%m.W,Math.floor(i/m.W));
      for(const v of V) if(hv.has(v)){ const [t,z]=want.V.get(v); if(m.T[v]!==t || m.Z[v]!==z) return null; } for(const e of D) if(he.has(e) && m.E[e]!==want.E.get(e)) return null; }
    m.T=m.T.slice(); m.Z=m.Z.slice(); m.E=m.E.slice(); for(const [v,[t,z]] of want.V){ m.T[v]=t; m.Z[v]=z; } for(const [e,x] of want.E) m.E[e]=x;
    for(const i of skip) m.cells[i]={id:0,rot:0,lv:0,g:-1}; const r=solve(X,m,{V:new Map(),E:new Map()},more); for(const i of skip) m.cells[i]=null; return r;
  }
  // a group taken away: its inside goes back to the plain terrain → the places to look at
  function lift(X, m, n){
    const mine=[]; m.cells.forEach((c,i)=>{ if(c && c.g===n) mine.push(i); }); if(!mine.length) return [];
    const S=new Set(mine); for(const i of mine) m.cells[i]=null;
    const V=new Set(), E=new Set(); for(const i of mine){ for(const v of corners(m,i%m.W,Math.floor(i/m.W))) if(cellsOfCorner(m,v).every(q=>S.has(q))) V.add(v); for(const e of edges(m,i%m.W,Math.floor(i/m.W))) if(cellsOfEdge(m,e).every(q=>S.has(q))) E.add(e); }
    const zs=[]; for(const i of mine) for(const v of corners(m,i%m.W,Math.floor(i/m.W))) if(!V.has(v)) zs.push(m.Z[v]); zs.sort((a,b)=>a-b); const z= zs.length? zs[zs.length>>1] : 0;
    for(const v of V){ m.T[v]=X.def; m.Z[v]=z; } for(const e of E) m.E[e]='';
    return mine;
  }
  function remove(X, m, n){ const back=clone(m), L=lift(X,m,n); if(!L.length) return []; const r=solve(X,m,{V:new Map(),E:new Map()},L); if(!r){ Object.assign(m,back); return null; } return [...new Set([...r,...L])]; }

  // the next tile that also fits in a place (d: 1, −1); the number of them
  function vary(X, m, i, d){ const c=m.cells[i]; if(!c || c.g) return 0; const n=need(m,i), L=(X.byKey.get(n.k)||[]).flatMap(q=>q.rots.map(rot=>({...q,rot}))); if(L.length<2) return L.length;
    // the same tile in its other turns also counts, when it fits
    const k=L.findIndex(q=>q.id===c.id && q.rot===c.rot), q=L[(k+d+L.length)%L.length]; m.cells[i]={id:q.id, rot:q.rot, lv:n.lo-q.lo}; return L.length; }

  // the map with more or fewer rows and columns (n: west, south, east, north; negative takes away)
  function resize(X, m, w, s, e, n){
    const W=m.W+w+e, H=m.H+s+n; if(W<1||H<1) return null; const cut=new Set(); m.cells.forEach((c,i)=>{ const x=i%m.W+w, y=Math.floor(i/m.W)+s; if(c && c.g && (x<0||y<0||x>=W||y>=H)) cut.add(c.g); });
    const a=clone(m); for(const g of cut){ const L=lift(X,a,g); solve(X,a,{V:new Map(),E:new Map()},L); }
    const o=create(X,W,H,null,m.seed+1); o.ng=a.ng;
    for(let y=0;y<=a.H;y++) for(let x=0;x<=a.W;x++){ const X_=x+w, Y=y+s; if(X_<0||Y<0||X_>W||Y>H) continue; o.T[vi(o,X_,Y)]=a.T[vi(a,x,y)]; o.Z[vi(o,X_,Y)]=a.Z[vi(a,x,y)]; }
    for(let r=0;r<a.H;r++) for(let c=0;c<a.W;c++){ const x=c+w, y=r+s; if(x<0||y<0||x>=W||y>=H) continue; const A=edges(a,c,r), B=edges(o,x,y); for(let j=0;j<4;j++) o.E[B[j]]=a.E[A[j]]; o.cells[y*W+x]=a.cells[r*a.W+c]; }
    if(X.interior) for(let v=0;v<o.T.length;v++) if(isBorder(o,v)) o.T[v]=X.def;
    const r=solve(X,o,{V:new Map(),E:new Map()},o.cells.map((_,i)=>i)); if(!r) return null; Object.assign(m,o); return m;
  }
  return { rules, turned, keyOf, create, fromTiles, clone, list, solve, paint, raise, cross, edgeBetween, groupCells, groupSize, drop, remove, vary, resize, corners, edges, cellsOfCorner, cellsOfEdge, isBorder, vi, need, fit };
})();
if(typeof module!=='undefined') module.exports=NWNTILES;
