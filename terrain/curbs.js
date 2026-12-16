"use strict";
/* ===================== CURB BRUSH — terrain layer type 'curb' =====================
   Curbs drawn point by point, kept in a terrain layer like a texture or a colour.
   Each curb is a STEP: the pavement side is level with the stone (only a fine joint line);
   the road side drops, shows its bevel and face, and casts the shadow.
   Drawn in 3D with the camera and light of the NWN2 renders (IE_Render_Masivo.ms):
   orthographic camera at 48.6°, 40 px per metre, sun 45° high from the upper left
   (shadows fall to the lower right), cold fill light from the other side.
   So the curbs sit with those buildings.
   terrain_view.js draws them with CURB.render (screen, minimap and export use the same picture).
   Saved with the map.

   Layer: {type:'curb',
           curb:{tone, color, width, height, block, vary, grain, shadow, soft, ramp, side},
           curbs:[{pts:[[x,y]…] (world px), sharp:[0|1…], closed, side:±1, seed}]}
   side +1: the road is on the right of the drawing direction (outside, for a closed shape). */
const CURB=(()=>{
  const EL=48.6*Math.PI/180, S=Math.sin(EL), C=Math.cos(EL), PPM=40;
  const nrm=v=>{ const l=Math.hypot(v[0],v[1],v[2]||0)||1; return [v[0]/l, v[1]/l, (v[2]||0)/l]; };
  const SOL=nrm([-0.5,0.5,Math.SQRT1_2]), REL=nrm([0.5,-0.5,Math.SQRT1_2]);
  const LSOL=[255,236,205].map(x=>x/255*1.1), LREL=[170,186,225].map(x=>x/255*0.45), LSKY=[150,160,190].map(x=>x/255*0.30);
  const SHC='rgb(16,18,30)', SH=[-SOL[0]/SOL[2], -SOL[1]/SOL[2]];   // shadow shift on the ground per metre of height
  const BEVEL=0.03, NOISE_AMP=0.25, AZQ=4*Math.PI/180;
  // [id, es, en, colour, preset values]
  const TONES=[
    ['gris','Piedra gris','Grey stone','#504c46'],
    ['caliza','Caliza clara','Pale limestone','#8a8476'],
    ['marmol','Mármol','Marble','#a3a19b',{vary:4,grain:5}],
    ['arenisca','Arenisca','Sandstone','#7a6448'],
    ['ocre','Piedra ocre','Ochre stone','#8a6a3a'],
    ['rojiza','Piedra rojiza','Reddish stone','#6e4a3e'],
    ['ladrillo','Ladrillo','Brick','#7a3e2c',{block:0.24,vary:10}],
    ['granito','Granito oscuro','Dark granite','#3a393a',{grain:14}],
    ['basalto','Basalto','Basalt','#2c2d30'],
    ['pizarra','Pizarra azulada','Bluish slate','#3e4550'],
    ['musgo','Piedra con musgo','Mossy stone','#4a5038',{vary:9}],
  ];
  const DEF={tone:'gris', color:'#504c46', width:0.32, height:0.26, block:0.7, vary:7, grain:10, shadow:60, soft:3, ramp:0.35, side:1};
  const en=()=>state.lang==='en';
  const toneName=id=>{ const T=TONES.find(x=>x[0]===id); return T? (en()?T[2]:T[1]) : (en()?'Custom':'Personalizado'); };
  const hexRgb=h=>{ const m=/^#?([0-9a-f]{6})$/i.exec(h||''); const v=m?parseInt(m[1],16):0x504c46; return [(v>>16)/255,((v>>8)&255)/255,(v&255)/255]; };
  const rgbStr=c=>`rgb(${Math.round(Math.min(1,Math.max(0,c[0]))*255)},${Math.round(Math.min(1,Math.max(0,c[1]))*255)},${Math.round(Math.min(1,Math.max(0,c[2]))*255)})`;
  function light(n,ao){ const s=Math.max(0,n[0]*SOL[0]+n[1]*SOL[1]+n[2]*SOL[2]), r=Math.max(0,n[0]*REL[0]+n[1]*REL[1]+n[2]*REL[2]);
    return [0,1,2].map(i=>LSKY[i]*ao+LSOL[i]*s+LREL[i]*r); }
  const topColour=hex=>{ const b=hexRgb(hex), l=light([0,0,1],1); return rgbStr([b[0]*l[0],b[1]*l[1],b[2]*l[2]]); };
  function rng(seed){ let a=(seed|0)||1; const u=()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
    return ()=>{ const u1=Math.max(1e-9,u()), u2=u(); return Math.sqrt(-2*Math.log(u1))*Math.cos(2*Math.PI*u2); }; }
  const toG=(x,y)=>[x/PPM, -y/(S*PPM)];                 // world px → ground metres (X right, Y away from the camera)
  const toW=(X,Y,Z)=>[X*PPM, -(Y*S+Z*C)*PPM];            // 3D metres → world px
  const depth=(X,Y,Z)=>-Y*C+Z*S;                         // towards the camera = bigger
  function style(L){ return L.curb || (L.curb={...DEF}); }

  /* ---------- centre line: Catmull-Rom through the points; sharp points make corners */
  function sample(c){
    const n=c.pts.length, closed=!!c.closed && n>=3, P=c.pts.map(p=>toG(p[0],p[1])), sharp=i=>!!(c.sharp&&c.sharp[i]);
    const pts=[], corner=[];
    const nseg=closed? n : n-1;
    for(let i=0;i<nseg;i++){
      const i1=(i+1)%n, p1=P[i], p2=P[i1];
      const len=Math.hypot(p2[0]-p1[0],p2[1]-p1[1]); if(len<1e-4) continue;
      let p0= closed? P[(i-1+n)%n] : (i>0? P[i-1] : null), p3= closed? P[(i+2)%n] : (i+2<n? P[i+2] : null);
      if(!p0 || sharp(i)) p0=[2*p1[0]-p2[0], 2*p1[1]-p2[1]];
      if(!p3 || sharp(i1)) p3=[2*p2[0]-p1[0], 2*p2[1]-p1[1]];
      const straight=(sharp(i)||(!closed&&i===0)) && (sharp(i1)||(!closed&&i1===n-1)) || n===2;
      const m=Math.max(1, Math.ceil(len/(straight?0.25:0.08)));
      for(let k=0;k<m;k++){ const t=k/m, t2=t*t, t3=t2*t;
        const f=j=>0.5*((2*p1[j]) + (-p0[j]+p2[j])*t + (2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2 + (-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3);
        pts.push([f(0),f(1)]); corner.push(k===0 && sharp(i) && (closed || i>0)); }
    }
    if(!closed && n>=2) { pts.push(P[n-1]); corner.push(false); }
    // drop repeated points (a corner flag moves onto the point kept)
    const q=[], qc=[];
    for(let j=0;j<pts.length;j++){ const l=q[q.length-1]; if(l && Math.hypot(pts[j][0]-l[0],pts[j][1]-l[1])<1e-5){ qc[qc.length-1]=qc[qc.length-1]||corner[j]; continue; } q.push(pts[j]); qc.push(corner[j]); }
    if(closed && q.length>2 && Math.hypot(q[0][0]-q[q.length-1][0],q[0][1]-q[q.length-1][1])<1e-5){ q.pop(); qc.pop(); }
    return {pts:q, corner:qc, closed: closed && q.length>=3};
  }
  // per-sample normal (left of the travel direction), mitred at corners
  function normals(s){
    const p=s.pts, n=p.length, cl=s.closed, out=[];
    const dir=(a,b)=>{ const dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1; return [dx/l,dy/l]; };
    const left=d=>[-d[1],d[0]];
    for(let j=0;j<n;j++){
      const pr= j>0? p[j-1] : (cl? p[n-1] : null), nx= j<n-1? p[j+1] : (cl? p[0] : null);
      if(s.corner[j] && pr && nx){ const a=left(dir(pr,p[j])), b=left(dir(p[j],nx)); let v=[a[0]+b[0],a[1]+b[1]]; const l=Math.hypot(v[0],v[1]);
        if(l<1e-3){ out.push(b); continue; } v=[v[0]/l,v[1]/l]; const k=1/Math.max(0.25, v[0]*b[0]+v[1]*b[1]); out.push([v[0]*k,v[1]*k]); continue; }
      const d= pr&&nx? dir(pr,nx) : nx? dir(p[j],nx) : dir(pr,p[j]); out.push(left(d));
    }
    return out;
  }

  /* ---------- geometry of one curb: faces (sorted far → near), joint lines, shadows, centre line */
  function build(c, st){
    const s=sample(c), n=s.pts.length, g={items:[], sh:[], bb:[1e9,1e9,-1e9,-1e9], cl:[], rd:[], cl2:null};
    if(n<2) return g;
    let nr=normals(s);
    if(s.closed){ let a=0; for(let j=0;j<n;j++){ const p=s.pts[j], q=s.pts[(j+1)%n]; a+=p[0]*q[1]-q[0]*p[1]; } if(a>0) nr=nr.map(v=>[-v[0],-v[1]]); }
    const side=(c.side<0?-1:1)*(s.closed?1:-1), road=nr.map(v=>[v[0]*side,v[1]*side]);   // open: road on the right of the drawing direction · closed: outside
    const nseg=s.closed? n : n-1, larg=[0];
    for(let j=0;j<nseg;j++){ const p=s.pts[j], q=s.pts[(j+1)%n]; larg.push(larg[j]+Math.hypot(q[0]-p[0],q[1]-p[1])); }
    const total=larg[nseg], block=Math.max(0.05,st.block||DEF.block), nb=Math.max(1,Math.round(total/block)), lb=total/nb;
    const gauss=rng(c.seed||1), vary=(st.vary??DEF.vary)/100, tones=[]; for(let i=0;i<=nb;i++) tones.push(1+gauss()*vary);
    const base=hexRgb(st.color), w2=Math.max(0.02,(st.width||DEF.width)/2), alto=Math.max(0.005,st.height||DEF.height), ramp=st.ramp??DEF.ramp;
    const H=L=> (s.closed||ramp<=0)? alto : alto*Math.max(0,Math.min(1, L/ramp, (total-L)/ramp));
    const P=(p,o,k,z)=>[p[0]+o[0]*k, p[1]+o[1]*k, z];
    const bbAdd=(bb,x,y)=>{ if(x<bb[0]) bb[0]=x; if(y<bb[1]) bb[1]=y; if(x>bb[2]) bb[2]=x; if(y>bb[3]) bb[3]=y; };
    const proj=(pts, fixOrient)=>{ const a=new Float32Array(pts.length*2), bb=[1e9,1e9,-1e9,-1e9];
      for(let i=0;i<pts.length;i++){ const w=toW(pts[i][0],pts[i][1],pts[i][2]); a[i*2]=w[0]; a[i*2+1]=w[1]; bbAdd(bb,w[0],w[1]); }
      if(fixOrient){ let ar=0; const m=pts.length; for(let i=0;i<m;i++){ const j=(i+1)%m; ar+=a[i*2]*a[j*2+1]-a[j*2]*a[i*2+1]; }
        if(ar<0){ const r=new Float32Array(a.length); for(let i=0;i<m;i++){ r[i*2]=a[(m-1-i)*2]; r[i*2+1]=a[(m-1-i)*2+1]; } return {p:r,bb}; } }
      return {p:a,bb}; };
    const dep=pts=>{ let d=0; for(const p of pts) d+=depth(p[0],p[1],p[2]); return d/pts.length; };
    for(let i=0;i<nseg;i++){
      const j=(i+1)%n, A=s.pts[i], B=s.pts[j], rA=road[i], rB=road[j];
      const bi=Math.min(nb-1, Math.floor(((larg[i]+larg[i+1])/2)/lb)), alb=[base[0]*tones[bi], base[1]*tones[bi], base[2]*tones[bi]];
      const hA=H(larg[i]), hB=H(larg[i+1]), bA=Math.min(BEVEL,hA), bB=Math.min(BEVEL,hB);
      const r0A=P(A,rA,w2,0), r0B=P(B,rB,w2,0), r1A=P(A,rA,w2,hA-bA), r1B=P(B,rB,w2,hB-bB);
      const rtA=P(A,rA,w2-bA,hA), rtB=P(B,rB,w2-bB,hB), stA=P(A,rA,-w2,hA), stB=P(B,rB,-w2,hB);
      const rm=nrm([(rA[0]+rB[0])/2,(rA[1]+rB[1])/2,0]);
      // light from the road direction rounded to 4° → long same-colour runs (filled together, much faster; no visible steps)
      const az=Math.round(Math.atan2(rm[1],rm[0])/AZQ)*AZQ, rq=[Math.cos(az),Math.sin(az),0];
      const quads=[[[r0A,r0B,r1B,r1A],rm,rq,0.85,0], [[r1A,r1B,rtB,rtA],rm,nrm([rq[0],rq[1],1]),1,1], [[rtA,rtB,stB,stA],null,[0,0,1],1,2]];
      for(const [q,vis,nn,ao,ty] of quads){
        if(vis && vis[1]*-C<=0) continue;                                   // the step's road side faces away from the camera
        const l=light(nn,ao), {p,bb}=proj(q,true);
        g.items.push({t:ty, d:dep(q), k:0, col:rgbStr([alb[0]*l[0],alb[1]*l[1],alb[2]*l[2]]), p, bb});
      }
      { const {p,bb}=proj([stA,stB]); g.items.push({t:3, d:dep([stA,stB]), k:2, p, bb}); }       // fine joint with the pavement
      if(SH[0]*rm[0]+SH[1]*rm[1]>0){                                         // shadow only towards the road
        const q=[r0A, r0B, [r0B[0]+SH[0]*hB, r0B[1]+SH[1]*hB, 0], [r0A[0]+SH[0]*hA, r0A[1]+SH[1]*hA, 0]];
        g.sh.push(proj(q,true)); }
      for(let k=1;k<nb;k++){ const Lk=k*lb; if(!(larg[i]<=Lk && Lk<larg[i+1])) continue;        // joints between the stones
        const t=(Lk-larg[i])/Math.max(1e-9,larg[i+1]-larg[i]), M=[A[0]+(B[0]-A[0])*t, A[1]+(B[1]-A[1])*t], rk=[rA[0]+(rB[0]-rA[0])*t, rA[1]+(rB[1]-rA[1])*t];
        const hk=H(Lk), bk=Math.min(BEVEL,hk), line=[P(M,rk,w2,0), P(M,rk,w2,hk-bk), P(M,rk,w2-bk,hk), P(M,rk,-w2,hk)];
        const {p,bb}=proj(line); g.items.push({t:4, d:depth(M[0],M[1],hk), k:1, p, bb}); }
    }
    // drawn by kind — road faces, bevels, tops, lines. At the same height a nearer road face never covers a farther
    // top, so this looks like a full depth sort; inside a kind the order doesn't show, so same colours go together
    g.items.sort((a,b)=>a.t-b.t || (a.col<b.col?-1:a.col>b.col?1:0) || a.d-b.d);
    for(const it of g.items){ bbAdd(g.bb,it.bb[0],it.bb[1]); bbAdd(g.bb,it.bb[2],it.bb[3]); }
    for(const q of g.sh){ bbAdd(g.bb,q.bb[0],q.bb[1]); bbAdd(g.bb,q.bb[2],q.bb[3]); }
    const pad=(st.soft||0)*2+3; g.bb=[g.bb[0]-pad,g.bb[1]-pad,g.bb[2]+pad,g.bb[3]+pad];
    // centre line and road direction (world px) for picking and the arrows
    for(let j=0;j<n;j++){ const w=toW(s.pts[j][0],s.pts[j][1],0), r=road[j]; let dx=r[0]*PPM, dy=-r[1]*S*PPM; const l=Math.hypot(dx,dy)||1;
      g.cl.push(w[0],w[1]); g.rd.push(dx/l,dy/l); }
    if(s.closed) g.cl.push(g.cl[0],g.cl[1]);
    g.total=total;
    return g;
  }
  const _cache=new WeakMap();
  function geo(L){
    if(L._geo) return L._geo;
    const st=style(L), sk=JSON.stringify([st.color,st.width,st.height,st.block,st.vary,st.soft,st.ramp]);
    const byCurb=(L.curbs||[]).map(c=>{ const key=sk+JSON.stringify([c.pts,c.sharp,c.closed,c.side,c.seed]); const e=_cache.get(c);
      if(e && e.key===key) return e.g; const g=build(c,st); _cache.set(c,{key,g}); return g; });
    const list=byCurb.map((g,i)=>({g,i})).filter(e=>e.g.items.length).sort((a,b)=>a.g.bb[3]-b.g.bb[3]);
    return (L._geo={byCurb, list});
  }
  function touch(L){ delete L._geo; }

  /* ---------- drawing (shared renderer: screen chunks, low-res composite, export strips) */
  let shCv=null, bodyCv=null, nCv=null, outCv=null, noiseTile=null;
  const cvs=(c,w,h)=>{ c=c||document.createElement('canvas'); if(c.width!==w||c.height!==h){ c.width=w; c.height=h; } return c; };
  function poly(ctx,p,close){ ctx.moveTo(p[0],p[1]); for(let i=2;i<p.length;i+=2) ctx.lineTo(p[i],p[i+1]); if(close) ctx.closePath(); }
  // grey stone grain (tileable, 128 px): 0.5 ± noise; drawn with «overlay» it multiplies the stone by 1 ± amount
  function noise(){
    if(noiseTile) return noiseTile;
    const N=128, v=new Float32Array(N*N), g=rng(7);
    for(const [cell,w] of [[1,0.5],[4,0.35],[8,0.25]]){ const m=N/cell, grid=new Float32Array(m*m); for(let i=0;i<grid.length;i++) grid[i]=g();
      for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const fx=x/cell, fy=y/cell, x0=Math.floor(fx), y0=Math.floor(fy), tx=fx-x0, ty=fy-y0;
        const a=grid[(y0%m)*m+x0%m], b=grid[(y0%m)*m+(x0+1)%m], c2=grid[((y0+1)%m)*m+x0%m], d=grid[((y0+1)%m)*m+(x0+1)%m];
        v[y*N+x]+=w*((a*(1-tx)+b*tx)*(1-ty)+(c2*(1-tx)+d*tx)*ty); } }
    const c=document.createElement('canvas'); c.width=c.height=N; const x=c.getContext('2d'), im=x.createImageData(N,N);
    for(let i=0;i<N*N;i++){ const s=Math.round(255*Math.min(1,Math.max(0,0.5+0.5*NOISE_AMP*v[i]))); im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=s; im.data[i*4+3]=255; }
    x.putImageData(im,0,0); return (noiseTile=c);
  }
  // the curbs of layer L in world rect (x0,y0)+(ow,oh)·k → canvas ow×oh (transparent around), or null when none is there
  function render(L,x0,y0,ow,oh,k){
    const G=geo(L); if(!G.list.length) return null;
    const st=style(L), sc=1/k, x1=x0+ow*k, y1=y0+oh*k;
    const hit=bb=>bb[0]<x1+1 && bb[2]>x0-1 && bb[1]<y1+1 && bb[3]>y0-1;
    const vis=G.list.filter(e=>hit(e.g.bb)); if(!vis.length) return null;
    outCv=cvs(outCv,ow,oh); const o=outCv.getContext('2d'); o.setTransform(1,0,0,1,0,0); o.globalAlpha=1; o.globalCompositeOperation='source-over'; o.clearRect(0,0,ow,oh);
    // 1) shadows, blurred (drawn with a margin so chunk edges don't show)
    const shA=Math.max(0,Math.min(1,(st.shadow??DEF.shadow)/100));
    if(shA>0){
      const blur=Math.max(0,(st.soft??DEF.soft)*0.5*sc), M=Math.ceil(blur*3)+2, pad=(st.soft||0)*2+3;
      shCv=cvs(shCv,ow+2*M,oh+2*M); const s=shCv.getContext('2d'); s.setTransform(1,0,0,1,0,0); s.clearRect(0,0,shCv.width,shCv.height);
      s.setTransform(sc,0,0,sc,-x0*sc+M,-y0*sc+M); s.fillStyle=SHC; let any=false;
      for(const e of vis){ s.beginPath(); let n=0; for(const q of e.g.sh) if(q.bb[0]<x1+pad && q.bb[2]>x0-pad && q.bb[1]<y1+pad && q.bb[3]>y0-pad){ poly(s,q.p,true); n++; } if(n){ s.fill(); any=true; } }
      if(any){ if(blur>0.25) o.filter=`blur(${blur.toFixed(2)}px)`; o.globalAlpha=shA; o.drawImage(shCv,-M,-M); o.filter='none'; o.globalAlpha=1; }
    }
    // 2) the stone: faces far → near (same-colour runs filled together), joints and the pavement line
    bodyCv=cvs(bodyCv,ow,oh); const b=bodyCv.getContext('2d'); b.setTransform(1,0,0,1,0,0); b.globalAlpha=1; b.globalCompositeOperation='source-over'; b.clearRect(0,0,ow,oh);
    b.setTransform(sc,0,0,sc,-x0*sc,-y0*sc); b.lineJoin='round';
    let drew=false;
    for(const e of vis){ let kind=-1, cur='';
      const flush=()=>{ if(kind===0){ b.fillStyle=cur; b.strokeStyle=cur; b.lineWidth=0.6; b.fill(); b.stroke(); }
        else if(kind===1){ b.strokeStyle='rgba(15,14,13,.85)'; b.lineWidth=1.1; b.stroke(); }
        else if(kind===2){ b.strokeStyle='rgba(13,11,10,.45)'; b.lineWidth=0.9; b.stroke(); } };
      for(const f of e.g.items){
        if(f.k!==kind || (f.k===0 && f.col!==cur)){ flush(); b.beginPath(); kind=f.k; cur=f.col||''; }   // runs don't depend on what is cut off → chunks match
        if(!hit(f.bb)) continue;
        poly(b,f.p,f.k===0); drew=true; }
      flush();
    }
    if(drew){
      // 3) grain inside the stone only
      const gr=Math.max(0,(st.grain??DEF.grain)/100);
      if(gr>0.001){ nCv=cvs(nCv,ow,oh); const n=nCv.getContext('2d'); n.setTransform(1,0,0,1,0,0); n.globalCompositeOperation='source-over'; n.globalAlpha=1; n.clearRect(0,0,ow,oh);
        const pat=n.createPattern(noise(),'repeat'); n.setTransform(sc,0,0,sc,-x0*sc,-y0*sc); n.imageSmoothingEnabled=true; n.fillStyle=pat; n.fillRect(x0,y0,ow*k,oh*k);
        n.setTransform(1,0,0,1,0,0); n.globalCompositeOperation='destination-in'; n.drawImage(bodyCv,0,0); n.globalCompositeOperation='source-over';
        b.setTransform(1,0,0,1,0,0); b.globalCompositeOperation='overlay'; b.globalAlpha=Math.min(1,gr/NOISE_AMP); b.drawImage(nCv,0,0); b.globalAlpha=1; b.globalCompositeOperation='source-over'; }
      o.drawImage(bodyCv,0,0);
    }
    return outCv;
  }
  // a small picture of the layer for the layers list
  function thumb(cx,L){
    const st=style(L), w=cx.canvas.width, h=cx.canvas.height, base=hexRgb(st.color);
    const col=(n,ao)=>{ const l=light(nrm(n),ao); return rgbStr([base[0]*l[0],base[1]*l[1],base[2]*l[2]]); };
    cx.fillStyle='#4a4d52'; cx.fillRect(0,0,w,h);                                          // pavement
    cx.fillStyle='#2f3237'; cx.beginPath(); cx.moveTo(0,h*0.62); cx.lineTo(w,h*0.62); cx.lineTo(w,h); cx.lineTo(0,h); cx.fill();   // road
    cx.fillStyle='rgba(16,18,30,.55)'; cx.fillRect(0,h*0.62,w,h*0.12);                    // shadow
    cx.fillStyle=col([0,-1,0],0.85); cx.fillRect(0,h*0.47,w,h*0.15);                     // face
    cx.fillStyle=col([0,0,1],1); cx.fillRect(0,h*0.30,w,h*0.17);                         // top
    cx.strokeStyle='rgba(15,14,13,.8)'; cx.lineWidth=1; cx.beginPath();
    for(let x=w*0.3;x<w;x+=w*0.4){ cx.moveTo(x,h*0.30); cx.lineTo(x,h*0.62); } cx.stroke();
  }

  /* ---------- editing (paint mode, curb layer active) */
  let drawing=null, sel=null, drag=null, lastDown=null;      // drawing / sel: {id: layer id, ci: curb index, pi: point index or -1}
  function active(){ if(state.mode!=='paint') return null; const L=activeTerrLayer(); return L && L.type==='curb' ? L : null; }
  function valid(L){
    if(drawing && (!L || drawing.id!==L.id || !L.curbs[drawing.ci])) drawing=null;
    if(sel && (!L || sel.id!==L.id || !L.curbs[sel.ci])) sel=null;
    if(sel && sel.pi>=L.curbs[sel.ci].pts.length) sel.pi=-1;
  }
  const undo=L=>terrUndoPush({kind:'lprops', layerId:L.id, props:snapProps(L)});
  function curbRect(L,ci){ const G=geo(L), g=G.byCurb[ci]; return g && g.items.length ? g.bb.slice() : null; }
  // redraw only around what changed (before ∪ after)
  function changed(L, ci, before){
    touch(L); const after= ci!=null? curbRect(L,ci) : null; let r=before;
    if(after) r= r? [Math.min(r[0],after[0]),Math.min(r[1],after[1]),Math.max(r[2],after[2]),Math.max(r[3],after[3])] : after;
    if(r) markTerrDirty(r[0]-2,r[1]-2,r[2]+2,r[3]+2); else markDirty();
  }
  const scr=(x,y)=>[w2sX(x),w2sY(y)];
  function hitPoint(L,mx,my,only){
    for(let ci=L.curbs.length-1;ci>=0;ci--){ if(only!=null && ci!==only) continue; const c=L.curbs[ci];
      for(let pi=c.pts.length-1;pi>=0;pi--){ const s=scr(c.pts[pi][0],c.pts[pi][1]); if(Math.hypot(s[0]-mx,s[1]-my)<=8) return {ci,pi}; } }
    return null;
  }
  function distSeg(px,py,ax,ay,bx,by){ const dx=bx-ax, dy=by-ay, l=dx*dx+dy*dy; let t=l? ((px-ax)*dx+(py-ay)*dy)/l : 0; t=Math.max(0,Math.min(1,t)); return Math.hypot(px-(ax+dx*t), py-(ay+dy*t)); }
  function hitLine(L,mx,my){
    const G=geo(L), st=style(L), tol=Math.max(6, (st.width||DEF.width)*PPM*cam.zoom*0.5+3);
    for(let ci=L.curbs.length-1;ci>=0;ci--){ const g=G.byCurb[ci]; if(!g||g.cl.length<4) continue;
      for(let i=0;i+3<g.cl.length;i+=2){ const a=scr(g.cl[i],g.cl[i+1]), b=scr(g.cl[i+2],g.cl[i+3]); if(distSeg(mx,my,a[0],a[1],b[0],b[1])<=tol) return ci; } }
    return -1;
  }
  // Alt+click picker: does a curb of this layer lie under the world point?
  function hitAny(L,wx,wy){ return hitLine(L,w2sX(wx),w2sY(wy))>=0; }
  function finish(){
    const L=active(); if(!drawing){ return; } const id=drawing.ci; drawing=null;
    if(L && L.curbs[id] && L.curbs[id].pts.length<2){ const before=curbRect(L,id); L.curbs.splice(id,1); sel=null; changed(L,null,before); }
    else if(L) sel={id:L.id, ci:id, pi:-1};
    renderTerrProps(); markDirty();
  }
  function evW(e){ const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top; return {mx,my,x:s2wX(mx),y:s2wY(my)}; }
  function down(e){
    const L=active(); if(!L || e.altKey) return false;
    valid(L);
    if(L.locked){ toast(t('tl_locked'),true); return true; }
    const P=evW(e), now=performance.now();
    const dbl= lastDown && now-lastDown.t<350 && Math.hypot(P.mx-lastDown.mx,P.my-lastDown.my)<6; lastDown={t:now,mx:P.mx,my:P.my};
    const pt=[Math.round(P.x*10)/10, Math.round(P.y*10)/10];
    if(drawing){
      const c=L.curbs[drawing.ci];
      if(dbl){ finish(); lastDown=null; return true; }
      if(c.pts.length>=3){ const f=scr(c.pts[0][0],c.pts[0][1]); if(Math.hypot(f[0]-P.mx,f[1]-P.my)<=9){ const before=curbRect(L,drawing.ci); undo(L); c.closed=true; changed(L,drawing.ci,before); finish(); lastDown=null; return true; } }
      const l=c.pts[c.pts.length-1], ls=scr(l[0],l[1]); if(Math.hypot(ls[0]-P.mx,ls[1]-P.my)<3) return true;      // same spot again
      const before=curbRect(L,drawing.ci); undo(L); c.pts.push(pt); c.sharp.push(e.shiftKey?1:0); changed(L,drawing.ci,before); renderTerrProps(); return true;
    }
    if(!(e.ctrlKey||e.metaKey)){
      const hp=hitPoint(L,P.mx,P.my);
      if(hp){ sel={id:L.id, ci:hp.ci, pi:hp.pi};
        if(e.shiftKey){ const c=L.curbs[hp.ci], before=curbRect(L,hp.ci); undo(L); c.sharp[hp.pi]=c.sharp[hp.pi]?0:1; changed(L,hp.ci,before); }
        else { drag={ci:hp.ci, pi:hp.pi, x:P.x, y:P.y, mx:P.mx, my:P.my, orig:L.curbs[hp.ci].pts.map(p=>p.slice()), moved:false}; cv.setPointerCapture(e.pointerId); }
        renderTerrProps(); markDirty(); return true; }
      const hl=hitLine(L,P.mx,P.my);
      if(hl>=0){ sel={id:L.id, ci:hl, pi:-1}; drag={ci:hl, pi:-1, x:P.x, y:P.y, mx:P.mx, my:P.my, orig:L.curbs[hl].pts.map(p=>p.slice()), moved:false}; cv.setPointerCapture(e.pointerId);
        renderTerrProps(); markDirty(); return true; }
    }
    // a new curb
    undo(L); const st=style(L);
    L.curbs.push({pts:[pt], sharp:[e.shiftKey?1:0], closed:false, side:st.side<0?-1:1, seed:1+Math.floor(Math.random()*1e9)});
    drawing={id:L.id, ci:L.curbs.length-1}; sel={id:L.id, ci:drawing.ci, pi:-1}; touch(L); renderTerrProps(); markDirty(); return true;
  }
  function move(P){
    const L=active(); if(!L) return false;
    if(!drag){ markDirty(); return false; }
    if(!L.curbs[drag.ci]){ drag=null; return false; }
    const c=L.curbs[drag.ci], mx=w2sX(P.x), my=w2sY(P.y);
    if(!drag.moved){ if(Math.hypot(mx-drag.mx,my-drag.my)<3) return true; drag.moved=true; const keep=c.pts; c.pts=drag.orig.map(p=>p.slice()); undo(L); c.pts=keep; }
    const before=curbRect(L,drag.ci), dx=P.x-drag.x, dy=P.y-drag.y, r=v=>Math.round(v*10)/10;
    if(drag.pi>=0) c.pts[drag.pi]=[r(drag.orig[drag.pi][0]+dx), r(drag.orig[drag.pi][1]+dy)];
    else c.pts=drag.orig.map(p=>[r(p[0]+dx), r(p[1]+dy)]);
    changed(L,drag.ci,before); return true;
  }
  function up(){ if(!drag) return false; const moved=drag.moved; drag=null; if(moved){ clearTimeout(up._t); up._t=setTimeout(()=>{ refreshTerrThumbs(); renderMinimap(); },150); } return true; }
  // commands on the curb being drawn, or the selected one
  function target(L){ valid(L); const s=drawing||sel; return s? s.ci : -1; }
  function flip(){ const L=active(); if(!L||L.locked) return false; const ci=target(L); const st=style(L);
    if(ci<0){ st.side=-(st.side<0?-1:1); toast('⇄ '+t('cb_sideNext')); renderTerrProps(); return true; }
    const c=L.curbs[ci], before=curbRect(L,ci); undo(L); c.side=c.side<0?1:-1; st.side=c.side; changed(L,ci,before); renderTerrProps(); return true; }
  function toggleClosed(){ const L=active(); if(!L||L.locked) return false; const ci=target(L); if(ci<0) return false; const c=L.curbs[ci];
    if(!c.closed && c.pts.length<3){ toast(t('cb_need3'),true); return true; }
    const before=curbRect(L,ci); undo(L); c.closed=!c.closed; changed(L,ci,before); if(drawing && c.closed) finish(); renderTerrProps(); return true; }
  function delCurb(){ const L=active(); if(!L||L.locked) return false; const ci=target(L); if(ci<0) return false;
    const before=curbRect(L,ci); undo(L); L.curbs.splice(ci,1); drawing=null; sel=null; changed(L,null,before); renderTerrProps(); refreshTerrThumbs(); return true; }
  function backspace(){ const L=active(); if(!L||L.locked) return false; valid(L);
    if(drawing){ const ci=drawing.ci, c=L.curbs[ci], before=curbRect(L,ci); undo(L); c.pts.pop(); c.sharp.pop();
      if(!c.pts.length){ L.curbs.splice(ci,1); drawing=null; sel=null; } changed(L,c.pts.length?ci:null,before); renderTerrProps(); return true; }
    if(sel && sel.pi>=0){ const ci=sel.ci, c=L.curbs[ci], before=curbRect(L,ci); undo(L); c.pts.splice(sel.pi,1); c.sharp.splice(sel.pi,1);
      if(c.pts.length<2){ L.curbs.splice(ci,1); sel=null; changed(L,null,before); } else { if(c.pts.length<3) c.closed=false; sel.pi=-1; changed(L,ci,before); }
      renderTerrProps(); return true; }
    return delCurb();
  }
  function key(e){
    const L=active(); if(!L || e.ctrlKey || e.metaKey || e.altKey) return false;
    valid(L); const k=e.key;
    if(k==='Enter'){ if(drawing){ finish(); return true; } return false; }
    if(k==='Escape'){ if(drawing){ finish(); return true; } if(sel){ sel=null; renderTerrProps(); markDirty(); return true; } return false; }
    if(k==='Backspace') return backspace();
    if(k==='Delete') return delCurb();
    if(k==='f'||k==='F') return flip();
    if(k==='c'||k==='C') return toggleClosed();
    return false;
  }
  // K: the curb brush from anywhere (Shift+K: always a new curb layer)
  function shortcut(newLayer){
    if(state.mode!=='paint') setMode('paint');
    let L=activeTerrLayer();
    if(newLayer || !(L && L.type==='curb')){
      const ex= !newLayer && [...state.map.terrainLayers].reverse().find(x=>x.type==='curb');
      if(ex){ state.map.activeTerr=ex.id; renderTerrList(); L=ex; } else L=addCurbLayer();
    }
    if(typeof setModeHint==='function') setModeHint();
    toast('🧱 '+t('cb_ready')); markDirty(); return L;
  }

  /* ---------- on-screen guides (the brush cursor of a curb layer) */
  function drawOverlay(c){
    const L=active(); if(!L) return false; valid(L);
    const G=geo(L), z=cam.zoom;
    c.save(); c.lineJoin='round'; c.lineCap='round';
    const sci= drawing? drawing.ci : sel? sel.ci : -1;
    // every curb of the layer: a thin line to find it
    for(let ci=0;ci<L.curbs.length;ci++){ const g=G.byCurb[ci]; if(!g || g.cl.length<4 || ci===sci) continue;
      c.strokeStyle='rgba(232,181,75,.35)'; c.lineWidth=1; c.beginPath(); for(let i=0;i<g.cl.length;i+=2){ const p=scr(g.cl[i],g.cl[i+1]); if(i) c.lineTo(p[0],p[1]); else c.moveTo(p[0],p[1]); } c.stroke(); }
    if(sci>=0 && L.curbs[sci]){
      const cb=L.curbs[sci], g=G.byCurb[sci];
      if(g && g.cl.length>=4){
        c.strokeStyle='rgba(0,0,0,.55)'; c.lineWidth=3; c.beginPath(); for(let i=0;i<g.cl.length;i+=2){ const p=scr(g.cl[i],g.cl[i+1]); if(i) c.lineTo(p[0],p[1]); else c.moveTo(p[0],p[1]); } c.stroke();
        c.strokeStyle='#e8b54b'; c.lineWidth=1.4; c.stroke();
        // arrows: the road side (where the step drops and the shadow goes)
        let acc=40; c.fillStyle='#e8b54b'; c.strokeStyle='rgba(0,0,0,.7)'; c.lineWidth=1;
        const n=g.rd.length;
        for(let j=0;j<n;j++){ const p=scr(g.cl[j*2],g.cl[j*2+1]); if(j){ const q=scr(g.cl[j*2-2],g.cl[j*2-1]); acc+=Math.hypot(p[0]-q[0],p[1]-q[1]); }
          if(acc<70) continue; acc=0;
          const dx=g.rd[j*2], dy=g.rd[j*2+1], o=Math.max(7,(style(L).width||DEF.width)*PPM*z*0.5+3), L1=11;
          const ax=p[0]+dx*o, ay=p[1]+dy*o, tx=ax+dx*L1, ty=ay+dy*L1;
          c.beginPath(); c.moveTo(tx,ty); c.lineTo(ax-dy*5,ay+dx*5); c.lineTo(ax+dy*5,ay-dx*5); c.closePath(); c.fill(); c.stroke(); }
      }
      // control points: ● curved, ■ sharp corner; the selected one filled
      for(let pi=0;pi<cb.pts.length;pi++){ const p=scr(cb.pts[pi][0],cb.pts[pi][1]), on= sel && sel.ci===sci && sel.pi===pi, first= drawing && pi===0 && cb.pts.length>=3;
        c.beginPath(); if(cb.sharp[pi]) c.rect(p[0]-4,p[1]-4,8,8); else c.arc(p[0],p[1],4.2,0,Math.PI*2);
        c.fillStyle= on? '#e8b54b' : first? '#7fd07a' : 'rgba(20,22,26,.85)'; c.fill(); c.lineWidth=1.4; c.strokeStyle= first? '#7fd07a' : '#e8b54b'; c.stroke(); }
      // next segment while drawing
      if(drawing && brushWX!=null){ const l=cb.pts[cb.pts.length-1], a=scr(l[0],l[1]), b=[w2sX(brushWX),w2sY(brushWY)];
        c.setLineDash([5,4]); c.strokeStyle='rgba(232,181,75,.9)'; c.lineWidth=1.2; c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(b[0],b[1]); c.stroke(); c.setLineDash([]);
        if(cb.pts.length>=3){ const f=scr(cb.pts[0][0],cb.pts[0][1]); if(Math.hypot(f[0]-b[0],f[1]-b[1])<=9){ c.strokeStyle='#7fd07a'; c.lineWidth=2; c.beginPath(); c.arc(f[0],f[1],9,0,Math.PI*2); c.stroke(); } } }
    }
    // cursor
    if(brushWX!=null){ const x=w2sX(brushWX), y=w2sY(brushWY);
      c.strokeStyle='rgba(0,0,0,.7)'; c.lineWidth=3; c.beginPath(); c.moveTo(x-9,y); c.lineTo(x+9,y); c.moveTo(x,y-9); c.lineTo(x,y+9); c.stroke();
      c.strokeStyle='#e8b54b'; c.lineWidth=1.2; c.stroke(); }
    c.restore(); return true;
  }

  /* ---------- layer, panel, saving */
  function newLayer(){
    const m=state.map;
    return { id:m.nextTerrId++, type:'curb', name:t('cb_layer'), visible:true, locked:false, opacity:1, blend:'source-over',
      texKey:null, tex:{...TEX0}, adj:{...ADJ0}, color:null, mask:null, curb:{...DEF}, curbs:[] };
  }
  function setTone(L,id){ const T=TONES.find(x=>x[0]===id); if(!T) return; const st=style(L); undo(L);
    st.tone=id; st.color=T[3]; const x=T[4]||{}; st.block=x.block??DEF.block; st.vary=x.vary??DEF.vary; st.grain=x.grain??DEF.grain;
    touch(L); requestComposite(); renderTerrProps(); refreshTerrThumbs(); }
  const SLIDERS=[ // [key, label, min, max, step, toUI, fromUI, unit]
    ['width','cb_width',8,80,1,v=>Math.round(v*100),v=>v/100,' cm'],
    ['height','cb_height',2,50,1,v=>Math.round(v*100),v=>v/100,' cm'],
    ['block','cb_block',10,200,1,v=>Math.round(v*100),v=>v/100,' cm'],
    ['vary','cb_vary',0,25,1,v=>v,v=>v,' %'],
    ['grain','cb_grain',0,25,1,v=>v,v=>v,' %'],
    ['shadow','cb_shadow',0,100,1,v=>v,v=>v,' %'],
    ['soft','cb_soft',0,12,0.5,v=>v,v=>v,' px'],
    ['ramp','cb_ramp',0,150,1,v=>Math.round(v*100),v=>v/100,' cm'],
  ];
  function propsHtml(L){
    const st=style(L); valid(active()===L?L:null);
    let h=`<details class="tp" open><summary>🧱 ${t('cb_title')}</summary>
      <div class="tp-sub">${t('cb_tone')}: <b id="cbToneName">${esc(toneName(st.tone))}</b></div>
      <div class="cb-tones">${TONES.map(T=>`<button class="cb-sw" data-tone="${T[0]}" data-active="${st.tone===T[0]?1:0}" title="${esc(en()?T[2]:T[1])}" style="background:${topColour(T[3])}"></button>`).join('')}</div>
      <label class="tp-row"><span>${t('cb_colour')}</span><input type="color" id="cbColor" value="${st.color}"></label>`;
    for(const [k,lbl,mn,mx,stp,toU,,u] of SLIDERS){ const v=toU(st[k]??DEF[k]);
      h+=`<label class="tp-row"><span>${t(lbl)}</span><input type="range" id="cb_${k}" min="${mn}" max="${mx}" step="${stp}" value="${v}"><output id="cb_${k}V">${v}${u}</output></label>`; }
    h+=`</details>`;
    const L2=active(), s= L2===L ? (drawing||sel) : null, c= s? L.curbs[s.ci] : null;
    h+=`<details class="tp" open><summary>${t('cb_sel')}</summary>`;
    if(c){ h+=`<div class="tp-sub">${t('cb_points',{n:c.pts.length})}${c.closed?' · '+t('cb_closedTag'):''}${drawing?' · ✏️ '+t('cb_drawing'):''}</div>
      <div class="tp-btns"><button class="mini-btn" id="cbFlip">⇄ ${t('cb_flip')} (F)</button><button class="mini-btn" id="cbClose">${c.closed?t('cb_open'):t('cb_close')} (C)</button><button class="mini-btn" id="cbDel">🗑 ${t('cb_del')}</button></div>`; }
    else h+=`<div class="tp-sub">${t('cb_none',{n:(L.curbs||[]).length})}</div>`;
    h+=`</details><details class="tp"><summary>❔ ${t('cb_how')}</summary><div class="cb-help">${t('cb_help')}</div></details>`;
    return h;
  }
  function wireProps(L){
    const box=$('terrProps'); if(!box) return; const st=style(L);
    box.querySelectorAll('.cb-sw').forEach(b=>b.onclick=()=>setTone(L,b.dataset.tone));
    const col=$('cbColor'); if(col) col.oninput=e=>{ propUndo(L); st.color=e.target.value; st.tone='custom'; const n=$('cbToneName'); if(n) n.textContent=toneName('custom');
      box.querySelectorAll('.cb-sw').forEach(b=>b.dataset.active=0); touch(L); requestComposite(); renderTerrListRowsOnly(); };
    for(const [k,,,,,,fromU,u] of SLIDERS){ const el=$('cb_'+k); if(!el) continue;
      el.oninput=e=>{ const v=+e.target.value; const o=$('cb_'+k+'V'); if(o) o.textContent=v+u; propUndo(L); st[k]=fromU(v); touch(L); requestComposite(); renderTerrListRowsOnly(); }; }
    const on=(id,fn)=>{ const el=$(id); if(el) el.onclick=fn; };
    on('cbFlip',()=>flip()); on('cbClose',()=>toggleClosed()); on('cbDel',()=>delCurb());
  }
  function serialize(L){
    return { id:L.id, type:'curb', name:L.name, visible:L.visible!==false, locked:!!L.locked, opacity:(L.opacity==null?1:L.opacity), blend:L.blend||'source-over',
      mask:'empty',                        // older GateForge versions open the layer empty instead of failing
      curb:{...style(L)}, curbs:(L.curbs||[]).map(c=>({pts:c.pts.map(p=>[Math.round(p[0]*10)/10, Math.round(p[1]*10)/10]), sharp:c.pts.map((_,i)=>c.sharp&&c.sharp[i]?1:0), closed:!!c.closed, side:c.side<0?-1:1, seed:c.seed||1})) };
  }
  function deserialize(sl){
    return { id:sl.id, type:'curb', name:sl.name||t('cb_layer'), visible:sl.visible!==false, locked:!!sl.locked, opacity:(sl.opacity==null?1:sl.opacity), blend:sl.blend||'source-over',
      texKey:null, tex:{...TEX0}, adj:{...ADJ0}, color:null, mask:null, curb:{...DEF,...(sl.curb||{})},
      curbs:(sl.curbs||[]).filter(c=>c && Array.isArray(c.pts) && c.pts.length).map(c=>({pts:c.pts.map(p=>[+p[0]||0,+p[1]||0]), sharp:c.pts.map((_,i)=>c.sharp&&c.sharp[i]?1:0), closed:!!c.closed, side:c.side<0?-1:1, seed:c.seed||1})) };
  }
  function clone(L){ const D={...L, id:state.map.nextTerrId++, name:L.name+' ©', curb:{...style(L)}, curbs:JSON.parse(JSON.stringify(L.curbs||[])).map(c=>({...c, seed:1+Math.floor(Math.random()*1e9)}))}; delete D._geo; return D; }
  function modeHint(){ return active()? t('hint_curb') : null; }
  return { TONES, DEF, render, thumb, touch, geo, newLayer, serialize, deserialize, clone, propsHtml, wireProps, hitAny,
    down, move, up, key, drawOverlay, shortcut, active, modeHint, isBusy:()=>!!drag, _state:()=>({drawing,sel,drag}), _build:build };
})();
function addCurbLayer(){
  terrUndoPush({kind:'lorder', before:state.map.terrainLayers.slice(), active:state.map.activeTerr});
  const L=CURB.newLayer(); insertTerrLayer(L); toast('🧱 '+t('cb_new')); return L;
}
