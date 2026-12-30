"use strict";
/* GateForge — NEVERWINTER NIGHTS · the doors of a map made here (v16.1).
   In a map built with a tileset (nwn_builder.js) every door comes with its tile. Here they become real BG doors:
   · each one is listed in the Doors panel with a stand-in object {nwnDoor} (as Planescape's, map/area_doors.js);
     its key is «place.number», so it stays the same while its tile does;
   · open: the model takes the pose of its own animation «opened1» (or «opened2»: it opens to the other side);
   · on export the picture around each door is drawn twice, all open and all closed; the tiles that change go to the
     TIS twice. Its outline and its wall are the leaf's silhouette in each state; closed, it blocks the cells under it;
   · the map's own walls are worked out again without the doors: a leaf that opens leaves nothing behind.
   Doors that start open are kept in the layer (own.open); own.swing: those that open to the other side. */
const NWNDOOR=(()=>{
  const R=()=>NWN1.R.base||NWN1.R, MODELS=new Map(), OBJ=new WeakMap(), READY=new WeakMap();
  const SHUT=new Set([0,8,10,12,13]);
  const hides=L=>L.opt && L.opt.obj===false;
  const layer=m=> (m && !m.ie && (m.terrainLayers||[]).find(L=>L.kind==='nwnground' && L.own && L.own.m && L.own.X && !hides(L)))||null;
  const poseOf=(o,k)=> (o.swing||[]).includes(k)? 'opened2' : 'opened1';

  /* ---------- the doors of the map, with their stand-ins */
  function all(L){ return NWNBUILD.doorsOf(L.own); }
  function objOf(L, D){
    let by=OBJ.get(L); if(!by) OBJ.set(L,by=new Map());
    let o=by.get(D.key); const q=READY.get(L), S=q && q.shapes.get(D.key), ox=L.ox||0, oy=L.oy||0;
    if(!o){ o={id:'nwn:'+D.key, path:'NWN/'+L.own.set+'/'+D.key, nwnDoor:D.key}; by.set(D.key,o); }
    const c=NWNBUILD.px(L.own, D.X, D.Y, D.Z), r= S? S.closed.rect : {x:c[0]-ox-50, y:c[1]-oy-105, w:100, h:120};
    o.x=r.x; o.y=r.y; o.w=r.w; o.h=r.h; o.seq= D.open? 'Open' : 'Closed'; return o;
  }
  function list(m){
    const L=layer(m), out=[]; if(!L) return out; const W=mapPxW(m), H=mapPxH(m), inside=!!L.own.X.interior; let n=0;
    for(const D of all(L)){ n++; const o=objOf(L,D); if(o.x+o.w<0 || o.y+o.h<0 || o.x>W || o.y>H) continue;
      out.push({o, open:'Open', closed:'Closed', name:(state.lang==='en'? 'Door ' : 'Puerta ')+n, isDoor:inside, startOpen:!!D.open, nwn:true}); }     // outdoors a door is the way into a house: its exit does the work
    return out;
  }
  const doorAt=(L,k)=> all(L).find(D=>D.key===k)||null;

  /* ---------- a leaf in one state: its silhouette and its foot, in map px */
  async function modelName(D){ const r=R(); const T= D.Appearance? await r.twoda('doortypes') : await r.twoda('genericdoors'), q=T && T.rows[D.Appearance||D.GenericType||0]; return q && String(q.model||q.modelname||'').toLowerCase(); }
  function hull(P){
    P=P.slice().sort((p,q)=>p[0]-q[0]||p[1]-q[1]); if(P.length<3) return P; const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]), lo=[], up=[];
    for(const q of P){ while(lo.length>=2 && cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
    for(let k=P.length-1;k>=0;k--){ const q=P[k]; while(up.length>=2 && cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
    return lo.slice(0,-1).concat(up.slice(0,-1)).reverse();                    // bottom left, bottom right, top right…: the order of the other doors
  }
  async function leaf(L, D, open){
    const o=L.own, m=await NWNSCENE.model(R(), MODELS, await modelName(D), false, open? poseOf(o,D.key) : ''); if(!m || (open && !m.posed)) return null;
    const c=Math.cos(D.Bearing), s=Math.sin(D.Bearing), P=[], F=[], ox=L.ox||0, oy=L.oy||0, G=[1e9,1e9,-1e9,-1e9];
    m.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || me.aabb || !me.vN || !me.faces.length || (!me.render && !me.tex)) return; const M=m.W[ni], v=me.verts;
      for(let i=0;i<v.length;i+=3){ const x=M[0]*v[i]+M[4]*v[i+1]+M[8]*v[i+2]+M[12], y=M[1]*v[i]+M[5]*v[i+1]+M[9]*v[i+2]+M[13], z=M[2]*v[i]+M[6]*v[i+1]+M[10]*v[i+2]+M[14], X=D.X+c*x-s*y, Y=D.Y+s*x+c*y;
        const p=NWNBUILD.px(o,X,Y,D.Z+z), f=NWNBUILD.px(o,X,Y,D.Z); P.push([p[0]-ox,p[1]-oy]); F.push([f[0]-ox,f[1]-oy]); G[0]=Math.min(G[0],x); G[1]=Math.min(G[1],y); G[2]=Math.max(G[2],x); G[3]=Math.max(G[3],y); } });
    if(!P.length) return null; const H=hull(P), pts=H.flat().map(Math.round), xs=P.map(p=>p[0]), ys=P.map(p=>p[1]), rect={x:Math.min(...xs), y:Math.min(...ys)}; rect.w=Math.max(1,Math.max(...xs)-rect.x); rect.h=Math.max(1,Math.max(...ys)-rect.y);
    // the baseline: from the leftmost to the rightmost point of the foot
    let a=F[0], b=F[0]; for(const q of F){ if(q[0]<a[0]-.5 || (Math.abs(q[0]-a[0])<=.5 && q[1]>a[1])) a=q; if(q[0]>b[0]+.5 || (Math.abs(q[0]-b[0])<=.5 && q[1]>b[1])) b=q; }
    const base=[a[0],a[1],b[0],b[1]].map(Math.round);
    return { walls:[{pts, base, area:rect.w*rect.h}], outline:pts.slice(), rect, base:Math.max(base[1],base[3]), local:G };
  }
  const at=(L,D,u,v)=>{ const c=Math.cos(D.Bearing), s=Math.sin(D.Bearing), p=NWNBUILD.px(L.own, D.X+c*u-s*v, D.Y+s*u+c*v, D.Z); return [p[0]-(L.ox||0), p[1]-(L.oy||0)]; };

  /* ---------- before an export: shapes, both pictures and the walls without doors */
  async function prepare(m, on){
    let L=(m.terrainLayers||[]).find(q=>q.kind==='nwnground' && q.own && !hides(q)); if(!L) return null; await NWNBUILD.need(L.own); L=layer(m); if(!L) return null;
    if(!L._ready || !L._cv) await NWN_ensure(L); while(NWNBUILD.pumping || !L._cv) await new Promise(r=>setTimeout(r,120));
    const q={shapes:new Map(), pics:new Map(), walls:null, sr:null}, list_=[];
    for(const D of all(L)){ const closed=await leaf(L,D,false), open=closed && await leaf(L,D,true); if(!open) continue;
      const g=closed.local, mx=(g[0]+g[2])/2; q.shapes.set(D.key,{closed, open, foot:[at(L,D,g[0],-.35),at(L,D,g[2],-.35),at(L,D,g[2],.35),at(L,D,g[0],.35)].flat(), pass:(v0,v1)=>[at(L,D,g[0]+.12,v0),at(L,D,g[2]-.12,v0),at(L,D,g[2]-.12,v1),at(L,D,g[0]+.12,v1)].flat(), row:v=>[.15,.3,.5,.7,.85].map(k=>at(L,D,g[0]+k*(g[2]-g[0]),v)), use:[at(L,D,mx,-1.3),at(L,D,mx,1.3)].flat()}); list_.push(D); }
    READY.set(L,q); const want=list(m).filter(c=>(!on || on(c)) && q.shapes.has(c.o.nwnDoor)); if(!want.length) return q;
    const keys=new Set(want.map(c=>c.o.nwnDoor)), stay=new Set(list_.filter(D=>D.open && !keys.has(D.key)).map(D=>D.key)), OPEN=new Set([...keys,...stay]), ox=L.ox||0, oy=L.oy||0, cv=L._cv;
    for(const k of keys){ const S=q.shapes.get(k), A=S.closed.rect, B=S.open.rect;
      const r=[Math.max(0,Math.floor(Math.min(A.x,B.x)+ox-24)), Math.max(0,Math.floor(Math.min(A.y,B.y)+oy-24)), Math.min(cv.width,Math.ceil(Math.max(A.x+A.w,B.x+B.w)+ox+110)), Math.min(cv.height,Math.ceil(Math.max(A.y+A.h,B.y+B.h)+oy+80))]; if(r[2]<=r[0] || r[3]<=r[1]) continue;
      const pic=async open=>(await NWNBUILD.render(L, {bg:'#000000', shadowMax:4096}, {rect:r, only:await NWNBUILD.cellsAt(L,r), open})).canvas;
      const keep=document.createElement('canvas'); keep.width=r[2]-r[0]; keep.height=r[3]-r[1]; keep.getContext('2d').drawImage(cv,-r[0],-r[1]);
      q.pics.set(k,{r, open:await pic(OPEN), closed:await pic(stay), keep}); }
    try{ const B=await NWN1.wallsBare(m, L); if(B){ q.walls=B.walls; q.sr=B.sr; } }catch(e){ console.warn('nwn doors: walls',e); }
    return q;
  }
  const ready=()=>{ const L=layer(state.map); return L && READY.get(L) || null; };
  const shape=(o,which)=>{ const q=ready(), S=q && q.shapes.get(o.nwnDoor); return S? S[which] : {walls:[], outline:[o.x,o.y+o.h, o.x+o.w,o.y+o.h, o.x+o.w,o.y, o.x,o.y], rect:{x:o.x,y:o.y,w:o.w,h:o.h}, base:o.y+o.h}; };
  const use=o=>{ const q=ready(), S=q && q.shapes.get(o.nwnDoor); return S? S.use : null; };
  const walls=()=>{ const q=ready(); return q && q.walls; };
  // under a leaf there is floor: the search map of an export takes it from the map without doors
  function floor(sr, list, a, d){ const q=ready(); if(!q || !q.sr) return;
    for(const o of list){ const S=q.shapes.get(o.nwnDoor); if(!S) continue; const r=S.closed.rect, X0=Math.max(0,Math.floor(r.x/d.cw)-1), X1=Math.min(a.gw-1,Math.floor((r.x+r.w)/d.cw)+1), Y0=Math.max(0,Math.floor(r.y/d.ch)-1), Y1=Math.min(a.gh-1,Math.floor((r.y+r.h)/d.ch)+1);
      for(let y=Y0;y<=Y1;y++) for(let x=X0;x<=X1;x++){ const i=y*a.gw+x; if(sr[i]===8 || sr[i]===0) sr[i]=q.sr[i]; }
      // the way through: on the far side the picture shows the back of a wall, and there is floor all the same
      // (a high wall in front hides more of it: the way goes on, up to 4.5 m, until it meets floor from side to side)
      const free=p=>{ const x=Math.floor(p[0]/d.cw), y=Math.floor(p[1]/d.ch); return x>=0 && y>=0 && x<a.gw && y<a.gh && !SHUT.has(sr[y*a.gw+x]); };
      const reach=g=>{ for(let v=1.5;v<=4.5;v+=.25) if(S.row(g*v).filter(free).length>=4) return Math.max(1.75,v+.4); return 1.75; };
      const near={}, hit=[]; AREAAUTO.raster(S.pass(-reach(-1),reach(1)), a.gw, a.gh, d.cw, d.ch, (i,c)=>{ if(c<4) return; const v=sr[i]; if(SHUT.has(v)) hit.push(i); else near[v]=(near[v]||0)+1; });
      const best=Object.entries(near).sort((p,q)=>q[1]-p[1])[0]; for(const i of hit) sr[i]= best? +best[0] : 7; } }
  // the picture of a door in one state ('open' | 'closed' | 'keep': as it was)
  function put(o, which){ const L=layer(state.map), q=L && READY.get(L), P=q && q.pics.get(o.nwnDoor); if(!P || !L._cv) return false;
    L._cv.getContext('2d').drawImage(P[which], P.r[0], P.r[1]); if(typeof TV!=='undefined') TV.dropLayer(L); o.seq= which==='open'? 'Open' : which==='closed'? 'Closed' : o.seq; return true; }
  // the cells it blocks while it is closed: those under its leaf
  function blocked(o, sh, a, d){
    const cells=[], seen=new Set(), add=i=>{ if(!seen.has(i)){ seen.add(i); cells.push(i%a.gw,(i/a.gw)|0); } }, L=layer(state.map), D=L && doorAt(L,o.nwnDoor); if(!D) return cells;
    const q=READY.get(L), S=q && q.shapes.get(o.nwnDoor), foot= S? S.foot : [at(L,D,-1.1,-.35),at(L,D,1.1,-.35),at(L,D,1.1,.35),at(L,D,-1.1,.35)].flat();
    AREAAUTO.raster(foot, a.gw, a.gh, d.cw, d.ch, (i,c)=>{ if(c>=3) add(i); });
    return cells;
  }

  /* ---------- in the editor: open or close one, or make it open to the other side */
  function mark(L, fn, key){ const o=L.own, D=doorAt(L,key); if(!D) return false; fn(o); READY.delete(L); NWNBUILD.redraw(L,[D.cell]); return true; }
  const flip=(a,k)=>{ a=(a||[]).filter(q=>q!==undefined); return a.includes(k)? a.filter(q=>q!==k) : a.concat(k); };
  function set(o, open){ const L=layer(state.map); if(!L || !NWN1.ready) return false; const D=doorAt(L,o.nwnDoor); if(!D || !!D.open===!!open) return !!D; o.seq=open? 'Open' : 'Closed'; return mark(L, w=>{ w.open=flip(w.open,o.nwnDoor); }, o.nwnDoor); }
  function swing(o){ const L=layer(state.map); return !!L && mark(L, w=>{ w.swing=flip(w.swing,o.nwnDoor); }, o.nwnDoor); }
  return { list, prepare, shape, use, walls, floor, put, blocked, set, swing, poseOf, layer };
})();
if(typeof window!=='undefined') window.NWNDOOR=NWNDOOR;
