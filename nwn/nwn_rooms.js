"use strict";
/* ============================================================ NEVERWINTER NIGHTS · rooms made of loose pieces → area (v14.3)
   The automatic of the area mode for a map made with NWN's interior pieces (nwn_interior.js) and its furniture
   (nwn_placeable.js), done like that of the whole areas (nwn.js): the pieces are put back together in 3D where they
   stand on the map, with the walk meshes of the game (tiles: AABB node; furniture: .pwk), and seen with the same camera:
   · search map: what the floor is made of and what blocks the way;
   · walls: only what hides someone standing on the floor. (Taking each piece as one object, as with other pictures,
     made a wall of its whole floor: everybody would have been hidden.)
   The other objects of the map (NWN2, Lionheart, pictures) keep their own automatic, in map/area.js. */
const NWNROOMS=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PPM=40, SE=Math.sin(48.6*Math.PI/180);
  const isNwn=o=>NWNI.isObj(o) || (typeof NWNP!=='undefined' && NWNP.isObj(o));
  // rooms, or buildings of a tileset put on any ground
  const has=m=>!!(m && !m.ie && typeof NWNI!=='undefined' && (m.objects||[]).some(o=>(NWNI.isObj(o) || (typeof NWNP!=='undefined' && NWNP.isObj(o) && /^NWNP\\[gu]\\=/.test(o.path))) && effVisible(o)));
  const AROUND=254, onBlack=m=>!hasGround(m) && m.objects.some(o=>NWNI.isObj(o));     // the walk mesh's own material for the ground around
  const ready=()=> typeof NWN1!=='undefined' && NWN1.ready;

  // the furniture's walk mesh, turned dir × 45°. It always blocks the way, whatever material it names (as in the game)
  const SOLID=7;                                                  // surfacemat.2da: non-walk
  const pwk=new Map();
  async function furnitureWalk(model, dir){
    if(!pwk.has(model)){ const r=NWN1.R.base||NWN1.R; let out=null;
      try{ const d=await r.get(model,'pwk'); if(d){ const m=NWNMDL.parse(d), W=NWNMDL.worldMatrices(m); out={P:[],M:[]};
        m.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || !me.faces.length) return; const M=W[ni], v=me.verts, f=me.faces;
          for(let t=0;t<f.length;t++){ const k=f[t]*3, a=v[k], b=v[k+1], c=v[k+2]; out.P.push(M[0]*a+M[4]*b+M[8]*c+M[12], M[1]*a+M[5]*b+M[9]*c+M[13], M[2]*a+M[6]*b+M[10]*c+M[14]); if(t%3===0) out.M.push(SOLID); } }); } }catch(_e){ out=null; }
      pwk.set(model,out); }
    const w=pwk.get(model); if(!w) return null; const k=dir*Math.PI/4, c=Math.cos(k), s=Math.sin(k), P=new Array(w.P.length);
    for(let i=0;i<w.P.length;i+=3){ P[i]=c*w.P[i]-s*w.P[i+1]; P[i+1]=s*w.P[i]+c*w.P[i+1]; P[i+2]=w.P[i+2]; } return {P, M:w.M};
  }
  // without one in the game: what it has below 1 m, laid on the floor (small things and what hangs block nothing)
  function print(b){
    if(b.small || b.flat || b.hang || b.h<0.5) return null; const P=[], M=[];
    for(const g of b.groups){ if(g.catch) continue; for(let i=0;i<g.K.length;i+=3){ const q=[g.K[i]*3,g.K[i+1]*3,g.K[i+2]*3]; if(Math.min(g.P[q[0]+2],g.P[q[1]+2],g.P[q[2]+2])>1) continue; for(const k of q) P.push(g.P[k],g.P[k+1],0.03); M.push(SOLID); } }
    return M.length? {P,M} : null;
  }
  // every piece where it stands: metres, x = px / 40, the bottom of the map at y = 0
  // (toW: a point of the map, on the floor → metres [x, y, height])
  async function collect(m, box, toW){
    const G=new Map(), P=[], M=[];
    for(const o of m.objects){ if(!isNwn(o) || !effVisible(o)) continue; const room=NWNI.isObj(o), N=room? NWNI : NWNP, me=await N.meta(o.path); if(!me) continue;
      const [fx,fy]=N.footOf(o), [x,y,z0]=toW(fx,fy), w= room || me.b.walk? me.b.walk : await furnitureWalk(N.parse(o.path).model, N.parse(o.path).dir) || print(me.b);
      if(w) { for(let i=0;i<w.P.length;i+=3) P.push(w.P[i]+x, w.P[i+1]+y, w.P[i+2]+(z0||0)); for(const v of w.M) M.push(v); }
      if(!room && me.flat) continue;                                                             // rugs, stains: they hide nobody
      for(const g of me.b.groups){ if(g.catch) continue; const k=g.tex+'|'+(g.alpha<0.98? 1 : 0); let q=G.get(k); if(!q){ q={tex:g.tex, alpha:g.alpha, cast:false, P:[], T:[], K:[], tint:[1,1,1], who:['room']}; G.set(k,q); }
        const b=q.P.length/3; for(let i=0;i<g.P.length;i+=3){ const X_=g.P[i]+x, Y=g.P[i+1]+y, Z=g.P[i+2]+(z0||0); q.P.push(X_,Y,Z);
          if(X_<box.x0)box.x0=X_; if(X_>box.x1)box.x1=X_; if(Y<box.y0)box.y0=Y; if(Y>box.y1)box.y1=Y; if(Z<box.z0)box.z0=Z; if(Z>box.z1)box.z1=Z; }
        for(const v of g.T) q.T.push(v); for(const v of g.K) q.K.push(b+v); } }
    return {P, M, groups:[...G.values()].map(g=>({...g, P:new Float32Array(g.P), N:new Float32Array(g.P.length), T:new Float32Array(g.T), K:new Uint32Array(g.K)}))};
  }
  async function scene(m){
    const Wm=mapPxW(m), Hm=mapPxH(m), box={x0:0,y0:0,z0:0,x1:Wm/PPM,y1:Hm/PPM/SE,z1:0.1}, {P,M,groups}=await collect(m, box, (fx,fy)=>[fx/PPM, (Hm-fy)/PPM/SE, 0]);
    // on a ground of another kind: people can stand on it all round
    if(!onBlack(m)){ const x=box.x1, y=box.y1; P.push(0,0,-0.02, x,0,-0.02, x,y,-0.02, 0,0,-0.02, x,y,-0.02, 0,y,-0.02); M.push(AROUND,AROUND); }
    return { W:Wm/PPM/10, H:Hm/PPM/SE/10, groups, box, maxTop:0, walk:{P:new Float32Array(P), M:new Uint8Array(M)}, light:{amb:[.4,.4,.4], dif:[1,1,1], shadows:false, interior:true, night:false} };
  }
  // the same pieces put in the scene of an NWN area or of a map made with a tileset (they stand on its ground)
  async function join(m, sc, toW){
    if(!m.objects.some(o=>isNwn(o) && effVisible(o))) return; const {P,M,groups}=await collect(m, sc.box, toW); if(!M.length && !groups.length) return;
    const p=new Float32Array(sc.walk.P.length+P.length), q=new Uint8Array(sc.walk.M.length+M.length); p.set(sc.walk.P); p.set(P,sc.walk.P.length); q.set(sc.walk.M); q.set(M,sc.walk.M.length); sc.walk={P:p,M:q}; sc.groups.push(...groups);
  }
  async function look(m){
    const sc=await scene(m); if(!sc.walk.M.length) return null;
    const r=await NWNRENDER.render(sc, NWN1.R.base||NWN1.R, {ppm:PPM, shadows:false, picture:false, grid:{cell:4}, tex:NWNI.tex});
    const tab=(await NWN1.srTable()).slice(); tab[AROUND]=7; return { sc, r, G:r.grid, tab };
  }
  // the walls the rooms make: [{pts, base}]
  async function walls(m){
    const L=await NWN1.job(()=>look(m)); if(!L) return []; const {WP}=NWN1.wallsOf(L.G, L.sc, L.r.ppm, L.r.top, L.tab), Hm=mapPxH(m)-1, c=v=>Math.max(0,Math.min(Hm,v));
    return WP.map(w=>({pts:w.pts, base:[w.base[0],c(w.base[1]),w.base[2],c(w.base[3])]}));
  }
  // sr: the search map the other things of the map make (objects, painted ground); the rooms are written over it
  async function search(m, a, d, sr){
    const L=await NWN1.job(()=>look(m)); if(!L) return null; const {G,tab}=L, bare=onBlack(m), cnt=new Uint16Array(16); let walk=0;
    for(let y=0;y<a.gh;y++) for(let x=0;x<a.gw;x++){ const i=y*a.gw+x, x0=Math.floor(x*d.cw/G.cell), x1=Math.max(x0+1,Math.floor((x+1)*d.cw/G.cell)), y0=Math.floor(y*d.ch/G.cell), y1=Math.max(y0+1,Math.floor((y+1)*d.ch/G.cell)); let n=0, z=0; cnt.fill(0);
      for(let gy=y0;gy<y1&&gy<G.gh;gy++) for(let gx=x0;gx<x1&&gx<G.gw;gx++){ const t=G.mat[gy*G.gw+gx]; if(t===AROUND+1) z++; else if(t){ cnt[tab[t-1]]++; n++; } }
      if(!n || z>3*n){ if(bare) sr[i]=0; }                                                                // nothing drawn there: nobody goes there
      else if(!NWN1.BLOCK.has(sr[i])){ let b=0; for(let v=1;v<16;v++) if(cnt[v]>cnt[b]) b=v; sr[i]=b; }
      if(!NWN1.BLOCK.has(sr[i])) walk++; }
    return { sr, walk:walk/sr.length };
  }
  return { has, ready, isNwn, walls, search, join, X };
})();
if(typeof window!=='undefined') window.NWNROOMS=NWNROOMS;
