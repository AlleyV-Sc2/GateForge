"use strict";
/* PoR2 rooms → what an IE area needs, worked out from the game's own data (no guessing):
   · every piece is a picture plus its depth (how far each pixel is) and its collision (walls);
   · the camera is the same for every piece: looks down 30°, 1664 px = 1301.2 world units across,
     floors at z = −143.9 and the tops of walls / solid rock at z = 0;
   · walkable = floor seen in the picture, grown under walls and through doorways, stopped by the
     collision walls and by big rock tops (rooms under a black roof stay shut);
   · wall polygons = every pixel that hides walkable floor behind it (up to a person's height),
     cut in strips so each polygon gets its own baseline (its foot on the floor).
   Map pixels: piece (c, r) sits at (c·1664, r·1280); world y grows upwards (towards the back). */
const POR2AUTO=(()=>{
  const TW=1301.2164306640625, TH=2001.86865234375, PW=1664, PH=1280, K=PW/TW, S=0.5, C=0.8660254;
  const A=4.931, Q0=13256.0, ZS=7.2818, FLOOR=-143.9, R=4.0, M=400.0, HUMAN=110, GROW=260;
  const zOf=(d,v)=> d===0xFFFF ? NaN : (Q0-(d+A*v))/ZS;
  // floor pixels of one piece: flat and at floor height (Uint8Array 1664×1280)
  function floorMask(dep){
    const f=new Uint8Array(PW*PH);
    for(let v=0;v<PH;v++){ const o=v*PW;
      for(let u=0;u<PW;u++){ const i=o+u, a=zOf(dep[i],v);
        if(!(Math.abs(a-FLOOR)<10)) continue;
        const dvv= v<PH-1 ? Math.abs(zOf(dep[i+PW],v+1)-a) : 0, dhh= u<PW-1 ? Math.abs(zOf(dep[i+1],v)-a) : 0;
        if(dvv<0.5 && dhh<0.5) f[i]=1; } }
    return f;
  }
  /* ---- binary morphology (out-of-bounds ignored, like OpenCV's default) */
  function runAny(src,w,h,r,horiz,all){
    const out=new Uint8Array(w*h), n=horiz?w:h, m=horiz?h:w, at=(a,b)=>horiz? b*w+a : a*w+b;
    for(let b=0;b<m;b++){ let cnt=0, len=0;
      for(let a=0;a<Math.min(n,r);a++){ cnt+=src[at(a,b)]; len++; }
      for(let a=0;a<n;a++){ const add=a+r, rem=a-r-1;
        if(add<n){ cnt+=src[at(add,b)]; len++; } if(rem>=0){ cnt-=src[at(rem,b)]; len--; }
        out[at(a,b)]= all ? (cnt===len?1:0) : (cnt>0?1:0); } }
    return out;
  }
  const dilate=(g,w,h,r)=>runAny(runAny(g,w,h,r,true,false),w,h,r,false,false);
  const erode=(g,w,h,r)=>runAny(runAny(g,w,h,r,true,true),w,h,r,false,true);
  function line(G,w,h,x0,y0,x1,y1){                     // 8-connected
    let dx=Math.abs(x1-x0), sx=x0<x1?1:-1, dy=-Math.abs(y1-y0), sy=y0<y1?1:-1, e=dx+dy;
    for(let g=0;g<1e6;g++){ if(x0>=0&&y0>=0&&x0<w&&y0<h) G[y0*w+x0]=1; if(x0===x1&&y0===y1) break; const e2=2*e; if(e2>=dy){ e+=dy; x0+=sx; } if(e2<=dx){ e+=dx; y0+=sy; } }
  }
  /* ---- the walkable map of a layout.  L = {cols, rows, pieces:[{c, r, depth:Uint16Array, wmc}]} */
  function build(L, opt){
    opt=opt||{};
    const nx=Math.floor((L.cols*TW+2*M)/R)+1, ny=Math.floor((L.rows*TH+2*M)/R)+1, N=nx*ny;
    const block=new Uint8Array(N), seed=new Uint8Array(N), cover=new Uint8Array(N), cap=new Uint8Array(N);
    const ix=x=>Math.floor((x+M)/R), iy=y=>Math.floor((y+M)/R), y0of=r=>(L.rows-1-r)*TH;
    const zlo=FLOOR+10, zhi=FLOOR+70;
    for(const P of L.pieces){
      const x0=P.c*TW, y0=y0of(P.r), fy0=y0-C*FLOOR/S;
      const a0=ix(x0), b0=iy(fy0), a1=ix(x0+TW), b1=iy(fy0+TH);
      for(let y=Math.max(0,b0);y<=Math.min(ny-1,b1);y++) cover.fill(1,y*nx+Math.max(0,a0),y*nx+Math.min(nx-1,a1)+1);
      if(P.wmc){ const T=P.wmc.tris;
        for(let t=0;t<T.length;t+=13){ if(Math.abs(T[t+11])>0.3) continue;
          const V=[[T[t]+x0,T[t+1]+y0,T[t+2]],[T[t+3]+x0,T[t+4]+y0,T[t+5]],[T[t+6]+x0,T[t+7]+y0,T[t+8]]];
          const pts=V.filter(q=>q[2]>=zlo && q[2]<=zhi);
          for(let i=0;i<3;i++){ const p=V[i], q=V[(i+1)%3];
            for(const zc of [zlo,zhi]) if((p[2]-zc)*(q[2]-zc)<0){ const f=(zc-p[2])/(q[2]-p[2]); pts.push([p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1]),zc]); } }
          if(pts.length<2) continue;
          const Q=pts.map(p=>[Math.round((p[0]+M)/R),Math.round((p[1]+M)/R)]);
          for(let i=0;i<Q.length;i++) for(let j=i+1;j<Q.length;j++) line(block,nx,ny,Q[i][0],Q[i][1],Q[j][0],Q[j][1]); } }
      if(!P.depth) continue;
      const f=P.floor || (P.floor=floorMask(P.depth)), dep=P.depth;
      for(let v=0;v<PH;v++){ const yF=y0+((PH-v)/K-C*FLOOR)/S, y0z=y0+((PH-v)/K)/S, o=v*PW;
        const jF=iy(yF), jC=iy(y0z);
        for(let u=0;u<PW;u++){ const i=o+u, x=ix(x0+u/K);
          if(f[i]){ if(jF>=0&&jF<ny&&x>=0&&x<nx) seed[jF*nx+x]=1; }
          else if(jC>=0&&jC<ny&&x>=0&&x<nx && dep[i]!==0xFFFF && Math.abs(zOf(dep[i],v))<6) cap[jC*nx+x]=1; } }
    }
    // what else blocks (objects standing on the floor): cb(mark(x0,y0,x1,y1) line, fill(pts) polygon) in world units
    if(opt.blockers){
      const mark=(xa,ya,xb,yb)=>line(block,nx,ny,Math.round((xa+M)/R),Math.round((ya+M)/R),Math.round((xb+M)/R),Math.round((yb+M)/R));
      const fill=(xs)=>{ // even-odd fill of a set of segments [x0,y0,x1,y1,…] (closed outlines)
        let y0=Infinity,y1=-Infinity; for(let i=1;i<xs.length;i+=2){ y0=Math.min(y0,xs[i]); y1=Math.max(y1,xs[i]); }
        for(let j=Math.max(0,Math.floor((y0+M)/R)); j<=Math.min(ny-1,Math.ceil((y1+M)/R)); j++){ const y=j*R-M+R/2, cr=[];
          for(let i=0;i<xs.length;i+=4){ const ya=xs[i+1], yb=xs[i+3]; if((ya>y)!==(yb>y)) cr.push(xs[i]+(y-ya)*(xs[i+2]-xs[i])/(yb-ya)); }
          cr.sort((a,b)=>a-b); for(let k=0;k+1<cr.length;k+=2){ const a=Math.max(0,Math.ceil((cr[k]+M)/R-0.5)), b=Math.min(nx-1,Math.floor((cr[k+1]+M)/R-0.5)); for(let i=a;i<=b;i++) block[j*nx+i]=1; } } };
      opt.blockers({mark, fill, rows:L.rows});
    }
    const capC=erode(dilate(cap,nx,ny,1),nx,ny,1), op=Math.floor(Math.floor(70/R)/2);
    const capO=dilate(erode(capC,nx,ny,op),nx,ny,op);
    const blk=dilate(block,nx,ny,1), free=new Uint8Array(N);
    for(let i=0;i<N;i++) free[i]= !blk[i] && cover[i] && !capO[i] ? 1 : 0;
    // grow from the floor that can be seen, through free cells, up to GROW units
    const dist=new Int16Array(N).fill(-1), Qe=new Int32Array(N); let qh=0, qt=0;
    for(let i=0;i<N;i++) if(seed[i] && free[i]){ dist[i]=0; Qe[qt++]=i; } else seed[i]=0;
    const lim=Math.floor(GROW/R);
    while(qh<qt){ const i=Qe[qh++], d=dist[i]; if(d>=lim) continue; const x=i%nx;
      const nb=[x>0?i-1:-1, x<nx-1?i+1:-1, i>=nx?i-nx:-1, i+nx<N?i+nx:-1];
      for(const j of nb) if(j>=0 && free[j] && dist[j]<0){ dist[j]=d+1; Qe[qt++]=j; } }
    // keep only the pieces of ground that are mostly visible floor (not rock behind a doorway)
    const lab=new Int32Array(N).fill(-1), walk=new Uint8Array(N); let nl=0;
    for(let s0=0;s0<N;s0++){ if(dist[s0]<0 || lab[s0]>=0) continue;
      let h=0,t=0, area=0, seeds=0; Qe[t++]=s0; lab[s0]=nl;
      while(h<t){ const i=Qe[h++]; area++; seeds+=seed[i]; const x=i%nx;
        const nb=[x>0?i-1:-1, x<nx-1?i+1:-1, i>=nx?i-nx:-1, i+nx<N?i+nx:-1];
        for(const j of nb) if(j>=0 && dist[j]>=0 && lab[j]<0){ lab[j]=nl; Qe[t++]=j; } }
      if(seeds>=0.25*area) for(let k=0;k<t;k++) walk[Qe[k]]=1;
      nl++; }
    return {nx,ny,walk,seed,block:blk,cap:capO,cols:L.cols,rows:L.rows};
  }
  // walkable at map pixel (X, Y) — a point on the floor
  function walkAt(st,X,Y){
    const x=X/K, y=((st.rows*PH-Y)/K-C*FLOOR)/S, i=Math.floor((x+M)/R), j=Math.floor((y+M)/R);
    return i>=0&&j>=0&&i<st.nx&&j<st.ny ? st.walk[j*st.nx+i]===1 : false;
  }
  // search map on the engine grid: gw×gh cells of cw×ch map px
  // ox, oy: where the grid of pieces starts on the map (a map cut by «Recortar»)
  function srGrid(st,gw,gh,cw,ch,matWalk,matBlock,ox,oy){
    const sr=new Uint8Array(gw*gh).fill(matBlock||0); ox=ox||0; oy=oy||0;
    for(let y=0;y<gh;y++) for(let x=0;x<gw;x++) if(walkAt(st,(x+0.5)*cw-ox,(y+0.5)*ch-oy)) sr[y*gw+x]=matWalk;
    return sr;
  }
  /* ---- what hides walkable floor: a grid of CELL px over the map */
  function occGrid(st,L,CELL){
    CELL=CELL||4; const gw=Math.ceil(st.cols*PW/CELL), gh=Math.ceil(st.rows*PH/CELL), G=new Uint8Array(gw*gh), F=new Float32Array(gw*gh);
    const walk=(x,y)=>{ const i=Math.floor((x+M)/R), j=Math.floor((y+M)/R); return i>=0&&j>=0&&i<st.nx&&j<st.ny && st.walk[j*st.nx+i]===1; };
    for(const P of L.pieces){ if(!P.depth) continue;
      const f=P.floor || (P.floor=floorMask(P.depth));
      for(let gy=Math.floor(P.r*PH/CELL); gy<Math.ceil((P.r+1)*PH/CELL) && gy<gh; gy++){
        const V=Math.min((P.r+1)*PH-1, Math.floor((gy+0.5)*CELL)), v=V-P.r*PH;
        for(let gx=Math.floor(P.c*PW/CELL); gx<Math.ceil((P.c+1)*PW/CELL) && gx<gw; gx++){
          const U=Math.min((P.c+1)*PW-1, Math.floor((gx+0.5)*CELL)), u=U-P.c*PW, i=v*PW+u, z=zOf(P.depth[i],v);
          if(f[i] || !(z>FLOOR+8)) continue;
          const top=Math.min(z,FLOOR+HUMAN), x=U/K;
          for(let zp=FLOOR; zp<=top+1e-6; zp+=6){ const y=((st.rows*PH-V)/K-C*zp)/S; if(walk(x,y)){ G[gy*gw+gx]=1; F[gy*gw+gx]=V+K*C*(z-FLOOR); break; } } } } }
    return {G,F,gw,gh,CELL};
  }
  /* ---- outlines (same rules as the editor's automatic walls) */
  function contours(G,w,h){
    const reach=new Uint8Array(w*h), st=[]; for(let x=0;x<w;x++){ st.push(x,(h-1)*w+x); } for(let y=0;y<h;y++){ st.push(y*w,y*w+w-1); }
    while(st.length){ const i=st.pop(); if(reach[i]||G[i]) continue; reach[i]=1; const x=i%w, y=(i/w)|0; if(x>0) st.push(i-1); if(x<w-1) st.push(i+1); if(y>0) st.push(i-w); if(y<h-1) st.push(i+w); }
    for(let i=0;i<w*h;i++) if(!G[i]&&!reach[i]) G[i]=1;
    const at=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&G[y*w+x], out=new Map(), W1=w+1, key=(x,y)=>y*W1+x;
    const add=(x0,y0,x1,y1)=>{ const k=key(x0,y0); if(!out.has(k)) out.set(k,[]); out.get(k).push([x1,y1]); };
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(G[y*w+x]){ if(!at(x,y-1)) add(x,y,x+1,y); if(!at(x+1,y)) add(x+1,y,x+1,y+1); if(!at(x,y+1)) add(x+1,y+1,x,y+1); if(!at(x-1,y)) add(x,y+1,x,y); }
    const loops=[];
    for(const [k0] of out){ while(out.has(k0)&&out.get(k0).length){
      let sx=k0%W1, sy=(k0/W1)|0, px=sx, py=sy, dx=0, dy=0; const pts=[];
      for(let g=0;g<1e6;g++){ const Lk=out.get(key(px,py)); if(!Lk||!Lk.length) break;
        let j=0; if(Lk.length>1){ let b=9; Lk.forEach(([nx,ny],q)=>{ const ex=nx-px, ey=ny-py, turn=dx*ey-dy*ex, pr=turn>0?0:turn===0?1:2; if(pr<b){ b=pr; j=q; } }); }
        const [nx,ny]=Lk.splice(j,1)[0]; if(!Lk.length) out.delete(key(px,py));
        const ndx=nx-px, ndy=ny-py; if(ndx!==dx||ndy!==dy) pts.push(px,py); dx=ndx; dy=ndy; px=nx; py=ny; if(px===sx&&py===sy) break; }
      if(pts.length>=6) loops.push(pts); } }
    return loops;
  }
  function simplify(pts,eps){
    const n=pts.length/2; if(n<=4) return pts;
    let far=0, fd=-1; for(let i=1;i<n;i++){ const d=(pts[i*2]-pts[0])**2+(pts[i*2+1]-pts[1])**2; if(d>fd){ fd=d; far=i; } }
    const P=i=>[pts[(i%n)*2],pts[(i%n)*2+1]], keep=new Uint8Array(n); keep[0]=keep[far]=1;
    const rec=(a,b)=>{ if(b-a<2) return; const [ax,ay]=P(a),[bx,by]=P(b); let mi=-1, md=eps; const Ln=Math.hypot(bx-ax,by-ay)||1;
      for(let i=a+1;i<b;i++){ const [x,y]=P(i), d=Math.abs((bx-ax)*(ay-y)-(ax-x)*(by-ay))/Ln; if(d>md){ md=d; mi=i; } }
      if(mi>=0){ keep[mi%n]=1; rec(a,mi); rec(mi,b); } };
    rec(0,far); rec(far,n);
    const out=[]; for(let i=0;i<n;i++) if(keep[i]) out.push(pts[i*2],pts[i*2+1]); return out;
  }
  // wall polygons in map px: [{pts, base:[x0,y0,x1,y1]}]. The mask is cut in vertical strips and a strip
  // is cut again where the foot of a wall bends (a corner), so every polygon's baseline follows its foot.
  // The foot of a pixel is where the thing it shows meets the floor (straight below it in the world):
  // over a doorway the lintel's foot is the floor line of the wall, not the lintel's lower edge.
  // opt.fit: the baseline is the line that best follows the foot (for ragged feet: trees, rocks); opt.minCells: smaller ones are left out
  function wallPolys(occ,STRIP,opt){
    STRIP=STRIP||32; opt=opt||{}; const {G,F,gw,gh,CELL}=occ, out=[], TOL=opt.tol||3.5, MINW=6, MINC=opt.minCells||6;
    const todo=[]; for(let s0=0;s0<gw;s0+=STRIP) todo.push([s0,Math.min(gw,s0+STRIP)]);
    while(todo.length){
      const [s0,s1]=todo.pop(), w=s1-s0, lab=new Int32Array(w*gh).fill(-1), comps=[];
      for(let y=0;y<gh;y++) for(let x=0;x<w;x++){ const i=y*w+x; if(!G[y*gw+s0+x] || lab[i]>=0) continue;
        const id=comps.length, cells=[i], bot=new Float32Array(w).fill(-1); lab[i]=id;
        for(let h=0;h<cells.length;h++){ const k=cells[h], cx=k%w, cy=(k/w)|0, ft=F? F[cy*gw+s0+cx]/CELL : cy+1; if(ft>bot[cx]) bot[cx]=ft;
          const nb=[cx>0?k-1:-1, cx<w-1?k+1:-1, cy>0?k-w:-1, cy<gh-1?k+w:-1];
          for(const j of nb) if(j>=0 && lab[j]<0 && G[((j/w)|0)*gw+s0+(j%w)]){ lab[j]=id; cells.push(j); } }
        comps.push({cells,bot}); }
      // a bent foot → cut the strip where it bends most
      let cut=-1, worst=TOL;
      for(const C0 of comps){ const xs=[]; for(let x=0;x<w;x++) if(C0.bot[x]>=0) xs.push(x); if(xs.length<MINW*2) continue;
        // the foot, smoothed (median of 5 columns) so ragged pixels do not count as bends
        const sm=x=>{ const v=[]; for(let k=-2;k<=2;k++){ const b=C0.bot[x+k]; if(b>=0) v.push(b); } v.sort((a,b)=>a-b); return v[v.length>>1]; };
        const xa=xs[0], xb=xs[xs.length-1], ya=sm(xa), yb=sm(xb);
        for(const x of xs){ const d=Math.abs(sm(x)-(ya+(yb-ya)*(x-xa)/Math.max(1,xb-xa))); if(d>worst && x-xa>=MINW && xb-x>=MINW){ worst=d; cut=x; } } }
      if(cut>0){ todo.push([s0,s0+cut],[s0+cut,s1]); continue; }
      for(const C0 of comps){ if(C0.cells.length<MINC) continue;
        const sub=new Uint8Array(w*gh); for(const k of C0.cells) sub[k]=1;
        const xs=[]; for(let x=0;x<w;x++) if(C0.bot[x]>=0) xs.push(x);
        const xa=xs[0], xb=xs[xs.length-1];
        let ba=C0.bot[xa], bb=C0.bot[xb];
        if(opt.fit){ // a robust line: the middle foot, and the slope between the feet of its left and right thirds (not steeper than a stair)
          const med=a=>{ const v=a.slice().sort((p,q)=>p-q); return v[v.length>>1]; }, ym=med(xs.map(x=>C0.bot[x]));
          if(xs.length<16){ ba=bb=ym; }
          else { const k=Math.floor(xs.length/3), Lx=xs.slice(0,k), Rx=xs.slice(-k), xm=med(xs);
            const sl=Math.max(-0.6,Math.min(0.6,(med(Rx.map(x=>C0.bot[x]))-med(Lx.map(x=>C0.bot[x])))/Math.max(1,med(Rx)-med(Lx))));
            ba=ym+sl*(xa-xm); bb=ym+sl*(xb+1-xm); } }
        const base=[(s0+xa)*CELL,Math.round(ba*CELL),(s0+xb+1)*CELL,Math.round(bb*CELL)];
        for(const loop of contours(sub,w,gh)){
          let ar=0; for(let i=0,j=loop.length-2;i<loop.length;j=i,i+=2) ar+=loop[j]*loop[i+1]-loop[i]*loop[j+1];
          if(Math.abs(ar)/2<6) continue;
          let eps=1.2, sp=simplify(loop,eps); while(sp.length/2>40 && eps<8){ eps*=1.4; sp=simplify(loop,eps); }
          if(sp.length<6) sp=loop;
          const pts=sp.map((v,i)=> i%2? v*CELL : (s0+v)*CELL);
          if(pts.length<6 || base[2]<=base[0]) continue;
          out.push({pts, base, area:Math.abs(ar)/2});
        } } }
    return out;
  }
  function seamClass(edge,isRow,vRow){
    const out=new Int8Array(edge.length);
    for(let i=0;i<edge.length;i++){ const v= isRow? vRow : i, z=zOf(edge[i],v); out[i]= Math.abs(z-FLOOR)<12 ? 0 : z>-12 ? 1 : 2; }
    return out;
  }
  // how two pieces join along their seam: every stretch of floor on either side should meet floor
  // on the other (a corridor running into a wall is the problem; a rock edge cut short is not)
  function seamInfo(eA,eB,dir){                 // dir 'h': A left of B · 'v': A above B
    const a= dir==='h' ? seamClass(eA.r,false) : seamClass(eA.b,true,PH-1), b= dir==='h' ? seamClass(eB.l,false) : seamClass(eB.t,true,0);
    let same=0; for(let i=0;i<a.length;i++) if(a[i]===b[i]) same++;
    let runs=0, ok=0, bad=0;
    for(const [p,q] of [[a,b],[b,a]]){
      for(let i=0;i<p.length;){ if(p[i]!==0){ i++; continue; } let j=i, meet=0; while(j<p.length && p[j]===0){ if(q[j]===0) meet++; j++; }
        const len=j-i; if(len>=24){ runs++; if(meet>=0.3*len || meet>=64) ok++; else if(len>=96) bad++; } i=j; } }
    const level= bad ? 'red' : ok===runs ? 'green' : 'amber';
    return {level, same:same/a.length, runs, ok, bad};
  }
  return { build, walkAt, srGrid, occGrid, wallPolys, contours, simplify, seamInfo, floorMask, PW, PH, TW, TH, K, FLOOR };
})();
if(typeof window!=='undefined') window.POR2AUTO=POR2AUTO;
if(typeof module!=='undefined') module.exports=POR2AUTO;
