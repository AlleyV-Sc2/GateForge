"use strict";
/* ============================================================ NEVERWINTER NIGHTS 2 · where each render stands (v16.2)
   The renders are pictures: nothing in them says which floor the model covers. But there are 8 of each, one per 45°, and
   what is solid is solid in all of them. A point a hand above the floor belongs to the model when no picture lets the
   floor be seen there. That gives the plan of the model: the shaft of a column (not its capital), the posts of an arch
   (not the way through), the trunk of a tree, the four walls of a house.
   · prepare(objects): reads the pictures of their models (once per model). Then, at once:
   · of(o): its outlines on the map, [[x,y,…],…]; [] = you walk over it (a rug, scattered papers); null = not known.
   · front(o): the line of its feet towards the viewer, for its walls. hung(o): it hangs on a wall. */
const NWN2FOOT=(()=>{
  const SY=0.75, CZ=Math.sqrt(1-SY*SY);                 // Baldur's Gate's camera: the depth and the height of things on the picture
  const LEVELS=[15,22,30,40,50];                        // BG px over the floor: from a shin to a hip (40 px = 1 m)
  const OVER=/dock|bridge|pier|plank|rug|carpet|stair|ramp|floor|platform|walkway|road|puddle|decal|sewerent|plaza|curtain|banner/i;   // you walk on it, or through it
  const HUNG=/painting|wmount|manacle|drape|tapestr|window/i;                                                  // it hangs on a wall
  const M=new Map();                                    // group|model → plan
  const id=w=>w.g+'|'+w.mi;

  async function mask(key){
    const info=state.files.get(key); if(!info || !info.file) return null;
    try{
      const b=await createImageBitmap(info.file), f=Math.min(1, 480/Math.max(b.width,b.height)), w=Math.max(1,Math.round(b.width*f)), h=Math.max(1,Math.round(b.height*f));
      const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(b,0,0,w,h);
      const r={W:b.width, H:b.height, w, h, fx:w/b.width, fy:h/b.height, a:new Uint8Array(w*h)}; b.close();
      const d=x.getImageData(0,0,w,h).data; let l=w, rr=-1, t=h, bt=-1;
      for(let i=0;i<r.a.length;i++) if(d[i*4+3]>=200){ r.a[i]=1; const X=i%w, Y=(i/w)|0; if(X<l) l=X; if(X>rr) rr=X; if(Y<t) t=Y; if(Y>bt) bt=Y; }      // its shadow is half seen through: not the model
      if(rr<0) return null;
      r.half=Math.max(r.W/2-l/r.fx, (rr+1)/r.fx-r.W/2); r.tall=(bt+1-t)/r.fy; return r;
    }catch(e){ return null; }
  }
  async function plan(w){
    const mo=NWN2.groups.get(w.g).models[w.mi], name=mo.name, P={name, hung:HUNG.test(name), over:OVER.test(name), loops:[], cells:null, tall:0, small:false};
    if(mo.keys.length<8) return null;
    const V=await Promise.all(mo.keys.slice(0,8).map(mask)); if(V.some(v=>!v)) return null;
    const a=V[0].half, b=V[2].half; P.tall=Math.max(...V.map(v=>v.tall)); P.small=Math.max(a,b)<10;
    if(P.hung || P.over || P.small) return P;
    const c=Math.max(2, Math.max(a,b)*2/150), nu=Math.ceil(2*a/c)+2, nv=Math.ceil(2*b/c)+2, u0=-nu*c/2, v0=-nv*c/2, G=new Uint8Array(nu*nv); let n=0;
    const T=V.map((m,k)=>({m, C:Math.cos(k*Math.PI/4), S:Math.sin(k*Math.PI/4)}));
    for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){
      const u=u0+(i+.5)*c, v=v0+(j+.5)*c;
      for(const z of LEVELS){ let all=true;
        for(const {m,C,S} of T){ const x=((m.W/2+u*C-v*S)*m.fx)|0, y=((m.H/2-SY*(u*S+v*C)-CZ*z)*m.fy)|0; if(x<0||y<0||x>=m.w||y>=m.h||!m.a[y*m.w+x]){ all=false; break; } }
        if(all){ G[j*nu+i]=1; n++; break; } } }
    if(!n) return P;                                    // nothing over a shin: papers, plates on the floor
    P.cells={c, nu, nv, u0, v0};
    for(const L of AREA.contours(G,nu,nv)){ let A=0; for(let i=0,k=L.length-2;i<L.length;k=i,i+=2) A+=L[k]*L[i+1]-L[i]*L[k+1];
      if(Math.abs(A)/2*c*c<60) continue;
      const s=AREA.simplify(L,.8), q=[]; for(let i=0;i<s.length;i+=2) q.push(u0+s[i]*c, v0+s[i+1]*c); P.loops.push(q); }
    return P;
  }
  async function prepare(list){
    const need=new Map(); for(const o of list||[]) if(NWN2.isObj(o)){ const w=NWN2.where(o.path); if(w && !M.has(id(w))) need.set(id(w),w); }
    const Q=[...need.values()]; let k=0; if(Q.length>12) toast(state.lang==='en'? `🧱 NWN2: working out the floor of ${Q.length} models…` : `🧱 NWN2: calculando el suelo de ${Q.length} modelos…`);
    const one=async()=>{ while(k<Q.length){ const w=Q[k++]; let p=null; try{ p=await plan(w); }catch(e){ console.warn('NWN2FOOT',w,e); } M.set(id(w),p); } };
    await Promise.all([one(),one(),one()]);
  }
  const get=o=>{ const w=NWN2.isObj(o) && NWN2.where(o.path); return w? {w, P:M.get(id(w))||null} : null; };
  function of(o){
    const r=get(o); if(!r || !r.P) return null; const {w,P}=r, d=NWN2.S.dims.get(o.path), img=state.imgCache.get(o.path), W= d? d[0] : img && (img.naturalWidth||img.width); if(!W) return null;
    const s=o.w/W, C=Math.cos(w.v*Math.PI/4), S=Math.sin(w.v*Math.PI/4), cx=o.x+o.w/2, cy=o.y+o.h/2;
    return P.loops.map(L=>{ const q=[]; for(let i=0;i<L.length;i+=2) q.push(cx+s*(L[i]*C-L[i+1]*S), cy-s*SY*(L[i]*S+L[i+1]*C)); return q; });
  }
  // its feet seen from the front, left to right: [x0,y0,x1,y1,…] with few corners
  function front(o){
    const L=of(o); if(!L || !L.length) return null;
    let x0=Infinity, x1=-Infinity; for(const q of L) for(let i=0;i<q.length;i+=2){ x0=Math.min(x0,q[i]); x1=Math.max(x1,q[i]); }
    x0=Math.floor(x0); x1=Math.ceil(x1); const n=Math.max(2,x1-x0+1), F=new Float32Array(n).fill(-1e9);
    for(const q of L) for(let i=0,k=q.length-2;i<q.length;k=i,i+=2){ let ax=q[k], ay=q[k+1], bx=q[i], by=q[i+1]; if(ax>bx) [ax,ay,bx,by]=[bx,by,ax,ay];
      for(let x=Math.max(0,Math.floor(ax-x0)); x<=Math.min(n-1,Math.ceil(bx-x0)); x++){ const t= bx-ax<1e-6? 1 : Math.min(1,Math.max(0,(x+x0-ax)/(bx-ax))), y=ay+(by-ay)*t; if(y>F[x]) F[x]=y; if(bx-ax<1e-6) F[x]=Math.max(F[x],ay,by); } }
    let last=-1; for(let i=0;i<n;i++) if(F[i]>-1e8){ if(last<0) for(let k=0;k<i;k++) F[k]=F[i]; else for(let k=last+1;k<i;k++) F[k]=F[last]+(F[i]-F[last])*(k-last)/(i-last); last=i; } for(let k=last+1;k<n;k++) F[k]=F[last];
    const keep=new Set([0,n-1]); let eps=Math.max(6,(x1-x0)*.012);
    const cut=(a,b)=>{ let m=-1, md=eps; for(let i=a+1;i<b;i++){ const e=Math.abs(F[i]-(F[a]+(F[b]-F[a])*(i-a)/(b-a))); if(e>md){ md=e; m=i; } } if(m>0){ keep.add(m); cut(a,m); cut(m,b); } }; cut(0,n-1);
    let K=[...keep].sort((a,b)=>a-b);
    while(K.length>25){ eps*=1.4; keep.clear(); keep.add(0); keep.add(n-1); cut(0,n-1); K=[...keep].sort((a,b)=>a-b); }
    if(K.length>7 && L.length>2 && x1-x0<260){ const H=[]; for(let i=0;i<n;i+=Math.max(1,n>>7)){ while(H.length>1 && (F[H[H.length-1]]-F[H[H.length-2]])*(i-H[H.length-2]) <= (F[i]-F[H[H.length-2]])*(H[H.length-1]-H[H.length-2])) H.pop(); H.push(i); }      // a jumble: the string around its front
      for(let i=0;i<n;i++){ let k=1; while(k<H.length-1 && H[k]<i) k++; const a=H[k-1], b=H[k]; F[i]=F[a]+(F[b]-F[a])*Math.min(1,(i-a)/Math.max(1,b-a)); } keep.clear(); keep.add(0); keep.add(n-1); cut(0,n-1); K=[...keep].sort((a,b)=>a-b); }
    const out=[]; for(const i of K) out.push(x0+i, F[i]); return out;
  }
  return { prepare, of, front, plan:o=>{ const r=get(o); return r && r.P; }, reset(){ M.clear(); } };
})();
