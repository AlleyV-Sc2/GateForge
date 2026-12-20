"use strict";
/* Pool of Radiance: the maps drawn as one picture — the surface of Myth Drannor and the places under or inside it
   (caves, towers, the House of Wonders, the shrine…). Unlike the dungeon rooms, which are drawn one by one and
   can be joined in any order, these pieces were drawn together:
   · their depth runs on over the whole map: the same floor is A·1280 depth units further away one piece-row up;
   · one collision mesh (WMC) for the whole map, in world units, with a list of triangles per floor level
     (ground, castle wall walk, raised platform…);
   · the small maps (caves, towers…) are drawn where they are in the world: their collision sits c0 pieces to
     the right and e piece-rows up from the corner of the 14 × 9 world of the surface.
   With that, every pixel of a piece is a point of the world (x, y, z), and the collision says where one can walk.
   Map pixels: a piece is 1664 × 1280; world y grows upwards (towards the back), z is height.
   Works in the browser and in Node (tests). */
const POR2W=(()=>{
  const PW=1664, PH=1280, TW=1301.2164306640625, K=PW/TW, S=0.5, C=0.8660254, A=4.931, Q0=13256.0, ZS=7.2818;
  const G=8, HUMAN=110, GROW=260, NEAR=6;
  // the surface: 14 × 9 pieces shared by nine game maps (each one a part of it, with its own collision)
  const SURF=['castle','cp','drannor','druins','hog','marshes','ruins','spec','swruins'];
  // where each small map was drawn in the world (found by matching its pictures with its collision)
  const WORLDS={
    surface:{layout:'drannor', wmc:SURF, c0:0, e:0, kind:'outdoor'},
    cc1:{c0:2, e:5, kind:'cave'}, cc2:{c0:2, e:5, kind:'cave'}, cc3:{c0:2, e:4, kind:'cave'},
    h_twr1:{c0:12, e:7, kind:'indoor'}, h_twr2:{c0:12, e:7, kind:'indoor'}, h_twr3:{c0:12, e:7, kind:'indoor'},
    hgint1:{c0:11, e:7, kind:'indoor'}, hgint2:{c0:12, e:7, kind:'indoor'},
    how:{c0:7, e:1, kind:'indoor'}, nr_shrine:{c0:4, e:6, kind:'cave'}, pcav:{c0:2, e:3, kind:'cave'}, tut:{c0:2, e:0, kind:'indoor'} };
  for(const [k,w] of Object.entries(WORLDS)){ w.id=k; if(!w.layout) w.layout=k; if(!w.wmc) w.wmc=[k]; }
  const worldOfLevel=lv=>{ lv=String(lv||'').toLowerCase(); return SURF.includes(lv)? WORLDS.surface : WORLDS[lv]||null; };
  /* ---------- the camera of one world (layout rows R) */
  function model(W,R){
    const Rw=R+W.e, sh=W.c0*PW;
    const zAt=(V,d)=> d===0xFFFF ? NaN : (Q0+A*((Rw-1)*1280-V)-d)/ZS;          // V: pixel row of the layout
    const yAt=(V,z)=> ((Rw*1280-V)/K-C*z)/S;
    const xAt=U=> (U+sh)/K;
    const toPix=(x,y,z)=>[x*K-sh, Rw*1280-K*(S*y+C*z)];
    return {Rw, zAt, yAt, xAt, toPix};
  }
  /* ---------- the collision of a world as grids of G units: ground height per level, walkable, blocked */
  // wmcs: [{tris, layer, ver}] · box: [x0,y0,x1,y1] of the part needed
  function ground(wmcs, box){
    const x0=Math.floor(box[0]/G)*G-G, y0=Math.floor(box[1]/G)*G-G, gw=Math.ceil((box[2]-x0)/G)+2, gh=Math.ceil((box[3]-y0)/G)+2, N=gw*gh;
    // levels: per collision file, its first list (the ground) and its other lists (upper floors), kept apart —
    // a file can hold a floor plane under its whole zone that is not the ground the picture shows elsewhere
    const H=[], ok=[], blk=[], low=new Float32Array(N).fill(Infinity);
    const inBox=w=> !(w.box[3]<x0 || w.box[0]>x0+gw*G || w.box[4]<y0 || w.box[1]>y0+gh*G);
    const lvMaps=[];
    for(const w of wmcs){ if(!inBox(w) || !w.tris.length){ lvMaps.push(null); continue; }
      const used=[...new Set(w.layer)], first=Math.min(...used), a=H.length;
      H.push(new Float32Array(N).fill(NaN)); ok.push(new Uint8Array(N)); blk.push(new Uint8Array(N));
      let b=-1; if(used.length>1){ b=H.length; H.push(new Float32Array(N).fill(NaN)); ok.push(new Uint8Array(N)); blk.push(new Uint8Array(N)); }
      lvMaps.push(l=> l===first ? a : b); }
    const NL=H.length;
    for(let wi=0;wi<wmcs.length;wi++){ const w=wmcs[wi], lv=lvMaps[wi]; if(!lv) continue; const T=w.tris;
      // the ground (and slopes): the highest surface of the level in each cell
      for(let t=0,k=0;t<T.length;t+=13,k++){ const nz=Math.abs(T[t+11]); if(nz<0.5) continue; const L=lv(w.layer[k]), Hl=H[L], Ol=ok[L];
        const ax=T[t],ay=T[t+1],az=T[t+2], bx=T[t+3],by=T[t+4],bz=T[t+5], cx=T[t+6],cy=T[t+7],cz=T[t+8];
        // the plane z = pa·x + pb·y + pc, filled row by row between the triangle's edges
        const ux=bx-ax, uy=by-ay, uz=bz-az, vx=cx-ax, vy=cy-ay, vz=cz-az, nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nzz=ux*vy-uy*vx;
        if(Math.abs(nzz)<1e-6) continue;
        const pa=-nx/nzz, pb=-ny/nzz, pc=az-pa*ax-pb*ay, walk= nz>=0.7 ? 1 : 0, E=[[ax,ay,bx,by],[bx,by,cx,cy],[cx,cy,ax,ay]];
        const j0=Math.max(0,Math.ceil((Math.min(ay,by,cy)-y0)/G-0.5)), j1=Math.min(gh-1,Math.floor((Math.max(ay,by,cy)-y0)/G+0.5));
        for(let j=j0;j<=j1;j++){ const y=y0+j*G; let xa=Infinity, xb=-Infinity;
          for(const [px,py,qx,qy] of E){ const lo=Math.min(py,qy), hi=Math.max(py,qy); if(y<lo-G*0.5 || y>hi+G*0.5) continue;
            if(hi-lo<1e-6){ xa=Math.min(xa,px,qx); xb=Math.max(xb,px,qx); continue; }
            const yy=Math.max(lo,Math.min(hi,y)), x=px+(qx-px)*(yy-py)/(qy-py); xa=Math.min(xa,x); xb=Math.max(xb,x); }
          if(!(xb>=xa)) continue;
          const i0=Math.max(0,Math.ceil((xa-x0)/G-0.55)), i1=Math.min(gw-1,Math.floor((xb-x0)/G+0.55));
          for(let i=i0;i<=i1;i++){ const x=x0+i*G, z=pa*x+pb*y+pc, q=j*gw+i;
            if(isNaN(Hl[q]) || z>Hl[q]+1){ Hl[q]=z; Ol[q]=walk; } else if(Math.abs(z-Hl[q])<=1 && walk) Ol[q]=1;
            if(z<low[q]) low[q]=z; } } }
      // the walls: where they stand between a person's knees and head on the ground next to them
      const line=(B,xa,ya,xb,yb)=>{ let i=Math.round((xa-x0)/G), j=Math.round((ya-y0)/G); const ib=Math.round((xb-x0)/G), jb=Math.round((yb-y0)/G);
        const dx=Math.abs(ib-i), sx=i<ib?1:-1, dy=-Math.abs(jb-j), sy=j<jb?1:-1; let e=dx+dy;
        for(let g=0;g<1e6;g++){ if(i>=0&&j>=0&&i<gw&&j<gh) B[j*gw+i]=1; if(i===ib&&j===jb) break; const e2=2*e; if(e2>=dy){ e+=dy; i+=sx; } if(e2<=dx){ e+=dx; j+=sy; } } };
      for(let t=0,k=0;t<T.length;t+=13,k++){ if(Math.abs(T[t+11])>=0.5) continue; const L=lv(w.layer[k]), Hl=H[L];
        const V3=[[T[t],T[t+1],T[t+2]],[T[t+3],T[t+4],T[t+5]],[T[t+6],T[t+7],T[t+8]]];
        const mx=(V3[0][0]+V3[1][0]+V3[2][0])/3, my=(V3[0][1]+V3[1][1]+V3[2][1])/3, zb=Math.min(V3[0][2],V3[1][2],V3[2][2]);
        // the ground beside it: the highest one not above the wall's foot (a cliff: the bottom; a parapet: the walk)
        let g=NaN; for(let dj=-2;dj<=2;dj++) for(let di=-2;di<=2;di++){ const i=Math.round((mx-x0)/G)+di, j=Math.round((my-y0)/G)+dj; if(i<0||j<0||i>=gw||j>=gh) continue;
          const h=Hl[j*gw+i]; if(!isNaN(h) && h<=zb+12 && !(h<g)) g=h; }
        if(isNaN(g)) g=zb;
        const zlo=g+10, zhi=g+70, pts=V3.filter(q=>q[2]>=zlo && q[2]<=zhi);
        for(let i=0;i<3;i++){ const p=V3[i], q=V3[(i+1)%3]; for(const zc of [zlo,zhi]) if((p[2]-zc)*(q[2]-zc)<0){ const f=(zc-p[2])/(q[2]-p[2]); pts.push([p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1]),zc]); } }
        if(pts.length<2) continue;
        for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++) line(blk[L],pts[i][0],pts[i][1],pts[j][0],pts[j][1]); }
    }
    const at=(x,y)=>{ const i=Math.round((x-x0)/G), j=Math.round((y-y0)/G); return i>=0&&j>=0&&i<gw&&j<gh ? j*gw+i : -1; };
    return {x0,y0,gw,gh,G,NL,H,ok,blk,low,at};
  }
  /* ---------- binary morphology on a grid */
  function dilate(src,w,h){ const o=new Uint8Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=y*w+x; if(!src[i]) continue; o[i]=1; if(x>0) o[i-1]=1; if(x<w-1) o[i+1]=1; if(y>0) o[i-w]=1; if(y<h-1) o[i+w]=1;
      if(x>0&&y>0) o[i-w-1]=1; if(x<w-1&&y>0) o[i-w+1]=1; if(x>0&&y<h-1) o[i+w-1]=1; if(x<w-1&&y<h-1) o[i+w+1]=1; }
    return o; }
  /* ---------- where one can walk.
     P = [{name, mc, mr (cell on the map), hc, hr (cell in the game map), depth: Uint16Array}], W = world, R = layout rows */
  function build(W, R, P, wmcs){
    const M=model(W,R);
    // the part of the world the pieces show (with room for what stands behind them)
    let bx0=Infinity, by0=Infinity, bx1=-Infinity, by1=-Infinity, zlo=Infinity, zhi=-Infinity;
    for(const w of wmcs){ zlo=Math.min(zlo,w.box[2]); zhi=Math.max(zhi,w.box[5]); }
    if(!isFinite(zlo)){ zlo=-1000; zhi=3000; }
    for(const p of P){ const U0=p.hc*PW, V0=p.hr*PH;
      bx0=Math.min(bx0,M.xAt(U0)); bx1=Math.max(bx1,M.xAt(U0+PW));
      for(const V of [V0,V0+PH]) for(const z of [zlo,zhi]){ const y=M.yAt(V,z); by0=Math.min(by0,y); by1=Math.max(by1,y); } }
    let wb=[Infinity,Infinity,-Infinity,-Infinity]; for(const w of wmcs){ wb=[Math.min(wb[0],w.box[0]),Math.min(wb[1],w.box[1]),Math.max(wb[2],w.box[3]),Math.max(wb[3],w.box[4])]; }
    const box=[Math.max(bx0-200,wb[0]), Math.max(by0-200,wb[1]), Math.min(bx1+200,wb[2]), Math.min(by1+200,wb[3])];
    if(!(box[2]>box[0] && box[3]>box[1])) return null;
    const g=ground(wmcs, box), {gw,gh,NL,H,ok,blk,at}=g, N=gw*gh;
    // floor seen in the pictures: a pixel on the ground of a level
    const seed=[]; for(let L=0;L<NL;L++) seed.push(new Uint8Array(N));
    // (several levels can match one pixel: the same ground in two zones' files)
    for(const p of P){ if(!p.depth) continue; const dep=p.depth;
      for(let v=1;v<PH;v+=2){ const V=p.hr*PH+v;
        for(let u=1;u<PW;u+=2){ const d=dep[v*PW+u]; if(d===0xFFFF) continue; const z=M.zAt(V,d), q=at(M.xAt(p.hc*PW+u), M.yAt(V,z)); if(q<0) continue;
          for(let L=0;L<NL;L++){ const h=H[L][q]; if(!isNaN(h) && Math.abs(z-h)<NEAR && ok[L][q]) seed[L][q]=1; } } } }
    const walk=[], Qe=new Int32Array(N), dist=new Int16Array(N), lab=new Int32Array(N), lim=Math.floor(GROW/G);
    for(let L=0;L<NL;L++){
      const bl=dilate(blk[L],gw,gh), free=new Uint8Array(N), wl=new Uint8Array(N), sd=seed[L];
      for(let i=0;i<N;i++) free[i]= !isNaN(H[L][i]) && ok[L][i] && !bl[i] ? 1 : 0;
      dist.fill(-1); let qh=0, qt=0;
      for(let i=0;i<N;i++) if(sd[i] && free[i]){ dist[i]=0; Qe[qt++]=i; } else sd[i]=0;
      while(qh<qt){ const i=Qe[qh++], d=dist[i]; if(d>=lim) continue; const x=i%gw;
        const hi=H[L][i];
        for(const j of [x>0?i-1:-1, x<gw-1?i+1:-1, i>=gw?i-gw:-1, i+gw<N?i+gw:-1]) if(j>=0 && free[j] && dist[j]<0 && Math.abs(H[L][j]-hi)<G*1.2){ dist[j]=d+1; Qe[qt++]=j; } }
      // keep the pieces of ground that are mostly seen (not ground far behind a house)
      lab.fill(-1); let nl=0;
      for(let s0=0;s0<N;s0++){ if(dist[s0]<0 || lab[s0]>=0) continue;
        let h=0,t=0,area=0,seeds=0; Qe[t++]=s0; lab[s0]=nl;
        while(h<t){ const i=Qe[h++]; area++; seeds+=sd[i]; const x=i%gw;
          for(const j of [x>0?i-1:-1, x<gw-1?i+1:-1, i>=gw?i-gw:-1, i+gw<N?i+gw:-1]) if(j>=0 && dist[j]>=0 && lab[j]<0){ lab[j]=nl; Qe[t++]=j; } }
        if(seeds>=0.25*area && seeds>=4) for(let k=0;k<t;k++) wl[Qe[k]]=1;
        nl++; }
      walk.push(wl); }
    // where a level is the ground the pictures show (near what is seen of it, or walkable): the rest of a file's
    // surfaces (a zone's floor plane elsewhere) does not hide anything
    const conf=[]; for(let L=0;L<NL;L++){ let c=seed[L]; for(let k=0;k<4;k++) c=dilate(c,gw,gh); for(let i=0;i<N;i++) if(walk[L][i]) c[i]=1; conf.push(c); }
    // per cell, the (up to) two highest of those surfaces and whether one can walk there: what the line of sight meets
    const TH=[new Float32Array(N).fill(NaN), new Float32Array(N).fill(NaN)], TW=[new Uint8Array(N), new Uint8Array(N)];
    for(let i=0;i<N;i++){ let h0=NaN,w0=0,h1=NaN,w1=0;
      for(let L=0;L<NL;L++){ if(!conf[L][i]) continue; const h=H[L][i]; if(isNaN(h)) continue; const w=walk[L][i];
        if(!isNaN(h0) && Math.abs(h-h0)<2){ w0|=w; continue; } if(!isNaN(h1) && Math.abs(h-h1)<2){ w1|=w; continue; }
        if(isNaN(h0) || h>h0){ h1=h0; w1=w0; h0=h; w0=w; } else if(isNaN(h1) || h>h1){ h1=h; w1=w; } }
      TH[0][i]=h0; TW[0][i]=w0; TH[1][i]=h1; TW[1][i]=w1; }
    return {W, R, M, g, walk, seed, conf, TH, TW, P, zlo, zhi};
  }
  // the ground hit by the line of sight through a pixel (behind what the pixel shows): {L, q, h} or null
  function hitBehind(st, U, V, z0, far){
    const {M,g}=st, x=M.xAt(U);
    for(let z=z0+3; z>=z0-far; z-=4){ const q=g.at(x, M.yAt(V,z)); if(q<0) continue;
      let top=-Infinity, L0=-1; for(let L=0;L<g.NL;L++){ const h=g.H[L][q]; if(!isNaN(h) && z<=h+3 && h>top){ top=h; L0=L; } }
      if(L0>=0) return {L:L0, q, h:top}; }
    return null;
  }
  // can a character's feet be at this pixel? On the ground the pixel shows (walkable there), or — when the pixel shows
  // something standing above the ground (a wall, a roof, a tree) — on walkable ground right behind it
  function feetAt(st,U,V,z0){
    const {M,g,TH,TW}=st, x=M.xAt(U), q0=g.at(x,M.yAt(V,z0));
    if(q0>=0){ let seen=false; for(let k=0;k<2;k++){ const h=TH[k][q0]; if(!isNaN(h) && Math.abs(z0-h)<NEAR){ if(TW[k][q0]) return true; seen=true; } } if(seen) return false; }
    for(let z=z0-3; z>=z0-900; z-=4){ const q=g.at(x, M.yAt(V,z)); if(q<0) continue; let under=false;
      for(let k=0;k<2;k++){ const h=TH[k][q]; if(isNaN(h)) continue;
        if(z<=h+3){ if(TW[k][q] && z0-h>=8) return true; under=true; } }
      if(under) return false; }
    return false;
  }
  const pieceAt=(st,X,Y)=>{ const c=Math.floor(X/PW), r=Math.floor(Y/PH); for(const p of st.P) if(p.mc===c && p.mr===r) return p; return null; };
  // search map: the cells over these pieces (others are left as they are) — walkable where the feet would stand on walkable ground
  // ox, oy: where the grid of pieces starts on the map (a map cut by «Recortar»)
  function srFill(st, sr, gw, gh, cw, ch, matOf, ox, oy){
    let n=0; ox=ox||0; oy=oy||0;
    for(let y=0;y<gh;y++) for(let x=0;x<gw;x++){ const X=(x+0.5)*cw-ox, Y=(y+0.5)*ch-oy, p=pieceAt(st,X,Y); if(!p || !p.depth) continue;
      const u=Math.min(PW-1,Math.floor(X-p.mc*PW)), v=Math.min(PH-1,Math.floor(Y-p.mr*PH)), U=p.hc*PW+u, V=p.hr*PH+v, d=p.depth[v*PW+u];
      let walk=false;
      if(d!==0xFFFF) walk=feetAt(st,U,V,st.M.zAt(V,d));
      sr[y*gw+x]= walk ? matOf(p,u,v) : 0; if(walk) n++; }
    return n;
  }
  // what hides walkable ground (a grid of CELL px over the map): G = 1 there, F = the row of its foot
  function occFill(st, occ, ox, oy){
    const {G:Gr,F,gw,gh,CELL}=occ, {M,g}=st; ox=ox||0; oy=oy||0;
    for(const p of st.P){ if(!p.depth) continue; const px0=p.mc*PW+ox, py0=p.mr*PH+oy;          // the piece on the map
      for(let gy=Math.max(0,Math.floor(py0/CELL)); gy<Math.ceil((py0+PH)/CELL) && gy<gh; gy++){
        const v=Math.min(PH-1, Math.max(0, Math.floor((gy+0.5)*CELL-py0))), Y=py0+v, V=p.hr*PH+v;
        for(let gx=Math.max(0,Math.floor(px0/CELL)); gx<Math.ceil((px0+PW)/CELL) && gx<gw; gx++){
          const u=Math.min(PW-1, Math.max(0, Math.floor((gx+0.5)*CELL-px0))), U=p.hc*PW+u, d=p.depth[v*PW+u]; if(d===0xFFFF) continue;
          const z0=M.zAt(V,d), x=M.xAt(U), y0=M.yAt(V,z0), q0=g.at(x,y0);
          // the pixel is ground (walkable or not): it hides nothing
          let onGround=false, gUnder=NaN;
          if(q0>=0) for(let k=0;k<2;k++){ const h=st.TH[k][q0]; if(isNaN(h)) continue; if(Math.abs(z0-h)<NEAR) onGround=true; if(h<=z0+4 && !(h<gUnder)) gUnder=h; }
          if(onGround) continue;
          // along the line of sight behind it: a person standing on walkable ground there?
          let found=-1;
          for(let z=z0-4; z>=z0-1400; z-=6){ const q=g.at(x, M.yAt(V,z)); if(q<0) continue; let under=false;
            for(let k=0;k<2;k++){ const h=st.TH[k][q]; if(isNaN(h)) continue;
              if(z>=h && z<=h+HUMAN && st.TW[k][q]){ found=h; break; }
              if(z<h-4) under=true; }
            if(found>=0 || under) break; }
          if(found<0) continue;
          if(isNaN(gUnder)) gUnder=found;
          Gr[gy*gw+gx]=1; F[gy*gw+gx]=Y+K*C*(z0-gUnder); } } }
  }
  // the zone of a game map (cells of its layout that its collision covers): {c0,r0,c1,r1}
  function zoneCells(W, R, cols, wmc){
    const M=model(W,R), T=wmc.tris; let c0=Infinity,r0=Infinity,c1=-Infinity,r1=-Infinity;
    for(let t=0;t<T.length;t+=13){ if(Math.abs(T[t+11])<0.7) continue;
      for(let k=0;k<3;k++){ const [U,V]=M.toPix(T[t+k*3],T[t+k*3+1],T[t+k*3+2]); const c=Math.floor(U/PW), r=Math.floor(V/PH);
        if(c<0||r<0||c>=cols||r>=R) continue; c0=Math.min(c0,c); r0=Math.min(r0,r); c1=Math.max(c1,c); r1=Math.max(r1,r); } }
    return isFinite(c0)? {c0,r0,c1,r1} : null;
  }
  return { WORLDS, SURF, worldOfLevel, model, ground, build, srFill, occFill, hitBehind, zoneCells, PW, PH, K, C, S, G };
})();
if(typeof window!=='undefined') window.POR2W=POR2W;
if(typeof module!=='undefined') module.exports=POR2W;
