"use strict";
/* ===================== BRUSH ENGINE =====================
   Photoshop-style strokes on the full-resolution layer masks:
   · every dab accumulates into a 16-bit STROKE buffer with its FLOW (and pressure/jitter);
   · the layer is then "before-stroke value + stroke × OPACITY", so a stroke never exceeds its
     opacity no matter how often you go over the same spot — flow builds up, opacity caps.
   Tips: procedural round/square (hardness, roundness, angle, anti-aliased edge) or images
   (bilinear, mip-mapped). Spacing, scatter, size/angle/flow jitter, follow-direction,
   world-space grain, a lazy-mouse stabilizer, Shift+click straight lines.
   Tools: brush · eraser · smooth (blurs the mask) · gradient (linear/radial) · shape (click its corners, filled) · layer picker. */
const PAINT = (()=>{
  const DEF={ tool:'brush', presetId:'p-soft', tip:'round', size:96, hardness:0.05, opacity:1, flow:0.5, spacing:0.08, angle:0, roundness:1,
    scatter:0, jSize:0, jAngle:0, jFlow:0, followDir:false, grain:0, grainScale:1, smoothing:0, gradShape:'linear' };
  const BR={...DEF};
  try{ Object.assign(BR, JSON.parse(localStorage.getItem('gf.brush')||'{}')); }catch(_e){}
  const save=()=>{ try{ localStorage.setItem('gf.brush',JSON.stringify(BR)); }catch(_e){} };
  let stroke=null, lastEnd=null, ptr=null, grad=null, pickHold=false, lastPressure=1;

  /* ---------- tileable grain texture (256², two octaves of periodic value noise) */
  const GRAIN=(()=>{ const N=256, g=new Uint8Array(N*N); let s=99991; const rnd=()=>{ s^=s<<13; s>>>=0; s^=s>>>17; s^=s<<5; s>>>=0; return s/4294967296; };
    const oct=(cells)=>{ const L=new Float32Array(cells*cells); for(let i=0;i<L.length;i++) L[i]=rnd(); const cs=N/cells, f=t=>t*t*(3-2*t);
      return (x,y)=>{ const gx=x/cs, gy=y/cs, x0=Math.floor(gx), y0=Math.floor(gy), u=f(gx-x0), v=f(gy-y0), X0=x0%cells, Y0=y0%cells, X1=(X0+1)%cells, Y1=(Y0+1)%cells;
        const a=L[Y0*cells+X0], b=L[Y0*cells+X1], c=L[Y1*cells+X0], d=L[Y1*cells+X1]; return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v; }; };
    const o1=oct(32), o2=oct(64), o3=oct(128);
    for(let y=0;y<N;y++) for(let x=0;x<N;x++) g[y*N+x]=Math.round(Math.max(0,Math.min(1,(o1(x,y)*0.5+o2(x,y)*0.3+o3(x,y)*0.2-0.5)*1.8+0.5))*255);
    return g; })();

  /* ---------- stroke */
  class Stroke{
    constructor(L){ this.L=L; this.mask=L.mask; this.before=new Map(); this.S=new Map(); this.rect=null; this.last=null; this.res=0; this.seed=(Math.random()*4294967295)>>>0; }
    rnd(){ let s=this.seed; s^=s<<13; s>>>=0; s^=s>>>17; s^=s<<5; s>>>=0; this.seed=s; return s/4294967296; }
    touch(ti){ let b=this.before.get(ti); if(b===undefined){ const a=this.mask.t[ti]; b= a instanceof Uint8Array? a.slice() : a; this.before.set(ti,b); } return b; }
    sbuf(ti){ let S=this.S.get(ti); if(!S){ S=new Uint16Array(MASK_TS2); this.S.set(ti,S); } return S; }
    addRect(x0,y0,x1,y1){ const r=this.rect; this.rect= r? [Math.min(r[0],x0),Math.min(r[1],y0),Math.max(r[2],x1),Math.max(r[3],y1)] : [x0,y0,x1,y1]; }
    flush(){ if(this.rect){ markTerrDirty(...this.rect); this.rect=null; } }
    // world-space path with spacing
    moveTo(wx,wy,pr){
      if(!this.last){ this.dab(wx,wy,pr,0); this.last={x:wx,y:wy,p:pr}; this.res=0; return; }
      const dx=wx-this.last.x, dy=wy-this.last.y, dist=Math.hypot(dx,dy); if(dist<1e-6) return;
      const step=Math.max(0.35/this.mask.s, BR.size*Math.max(0.005,BR.spacing)), dir=Math.atan2(dy,dx);
      let tt=step-this.res;
      while(tt<=dist){ const f=tt/dist; this.dab(this.last.x+dx*f, this.last.y+dy*f, this.last.p+(pr-this.last.p)*f, dir); tt+=step; }
      this.res=dist-(tt-step); this.last={x:wx,y:wy,p:pr};
    }
    dab(wx,wy,pr,dir){
      const tool=BR.tool, sz=Math.max(0.5, BR.size*(1-BR.jSize*this.rnd()));
      let ang=(BR.angle*Math.PI/180)+(BR.followDir?dir:0)+(BR.jAngle? (this.rnd()-0.5)*2*Math.PI*BR.jAngle : 0);
      if(BR.scatter){ wx+=(this.rnd()-0.5)*2*BR.scatter*sz; wy+=(this.rnd()-0.5)*2*BR.scatter*sz; }
      const alpha=BR.flow*(1-BR.jFlow*this.rnd())*pr;
      const s=this.mask.s, r=Math.max(0.5,sz*0.5*s), mx=wx*s, my=wy*s;
      if(tool==='smooth') dabSmooth(this,mx,my,r,alpha); else dabPaint(this,mx,my,r,ang,alpha,tool==='eraser');
      const e=(r+2)/s; this.addRect(wx-e,wy-e,wx+e,wy+e);
    }
    end(){ this.flush(); if(this.before.size){ terrUndoPush({kind:'mask', layerId:this.L.id, snap:this.before}); this.mask.ver++; } }
  }
  const fall=t=>1-t*t*(3-2*t);
  function tipOf(){ return BRUSHLIB.tips.get(BR.tip)||BRUSHLIB.tips.get('round')||{id:'round',kind:'round'}; }
  function dabPaint(st,mx,my,r,ang,alpha,erase){
    const M=st.mask, ext=r+1.5;
    const bx0=Math.max(0,Math.floor(mx-ext)), by0=Math.max(0,Math.floor(my-ext)), bx1=Math.min(M.W,Math.ceil(mx+ext)), by1=Math.min(M.H,Math.ceil(my+ext));
    if(bx1<=bx0||by1<=by0||alpha<=0) return;
    const T=tipOf(), kind=T.kind||'image', cs=Math.cos(ang), sn=Math.sin(ang), ir=1/r, iro=1/Math.max(0.05,BR.roundness);
    const h=Math.min(0.999,Math.max(0,BR.hardness)), op=BR.opacity, edge=1+0.5*ir, edge2=edge*edge;
    let mip=null, tw=0, th=0;
    if(kind==='image'){ let lv=Math.floor(Math.log2(Math.max(1,T.w/(2*r)))); lv=Math.max(0,Math.min(T.mips.length-1,lv)); mip=T.mips[lv]; tw=mip.w; th=mip.h; }
    const grain=BR.grain, gs=1/(Math.max(0.05,BR.grainScale)*M.s), gTex=GRAIN;
    for(let ty=by0>>8; ty<=(by1-1)>>8; ty++) for(let tx=bx0>>8; tx<=(bx1-1)>>8; tx++){
      const ti=ty*M.tw+tx, before=st.touch(ti), S=st.sbuf(ti), arr=M.arr(ti);
      const ya=Math.max(by0,ty<<8), yb=Math.min(by1,(ty+1)<<8), xa=Math.max(bx0,tx<<8), xb=Math.min(bx1,(tx+1)<<8);
      for(let y=ya;y<yb;y++){ const dy=y+0.5-my, row=(y&255)<<8;
        for(let x=xa;x<xb;x++){ const dx=x+0.5-mx;
          const u=(dx*cs+dy*sn)*ir, v=(-dx*sn+dy*cs)*ir*iro;
          let a;
          if(kind==='round'){ const d2=u*u+v*v; if(d2>=edge2) continue; const d=Math.sqrt(d2); a= d<=h?1:(d>=1?0:fall((d-h)/(1-h))); const aa=(1-d)*r+0.5; if(aa<1) a*= aa<0?0:aa; }
          else if(kind==='square'){ const d=Math.max(Math.abs(u),Math.abs(v)); if(d>=edge) continue; a= d<=h?1:(d>=1?0:fall((d-h)/(1-h))); const aa=(1-d)*r+0.5; if(aa<1) a*= aa<0?0:aa; }
          else { const fu=(u*0.5+0.5)*tw-0.5, fv=(v*0.5+0.5)*th-0.5; if(fu<=-1||fv<=-1||fu>=tw||fv>=th) continue;
            const x0=Math.floor(fu), y0=Math.floor(fv), ax=fu-x0, ay=fv-y0, D=mip.d;
            const g=(xx,yy)=>(xx<0||yy<0||xx>=tw||yy>=th)?0:D[yy*tw+xx];
            a=((g(x0,y0)*(1-ax)+g(x0+1,y0)*ax)*(1-ay)+(g(x0,y0+1)*(1-ax)+g(x0+1,y0+1)*ax)*ay)/255; }
          if(grain>0){ a-=grain*(1-gTex[((Math.floor(y*gs)&255)<<8)|(Math.floor(x*gs)&255)]/255); }
          if(a<=0) continue;
          const k=row|(x&255), af=a*alpha;
          let sv=S[k]; sv=sv+(65535-sv)*af; S[k]=sv;
          const v0= before===0?0 : before===1?255 : before[k], so=S[k]*op/65535;
          arr[k]= erase ? Math.round(v0*(1-so)) : Math.round(v0+so*(255-v0));
        } }
    }
  }
  function dabSmooth(st,mx,my,r,alpha){
    const M=st.mask, ext=r+1.5, R=Math.max(1,Math.round(r*0.12));
    const bx0=Math.max(0,Math.floor(mx-ext)), by0=Math.max(0,Math.floor(my-ext)), bx1=Math.min(M.W,Math.ceil(mx+ext)), by1=Math.min(M.H,Math.ceil(my+ext));
    if(bx1<=bx0||by1<=by0) return;
    const gw=bx1-bx0+2*R, gh=by1-by0+2*R, src=new Float32Array(gw*gh);
    for(let y=0;y<gh;y++) for(let x=0;x<gw;x++) src[y*gw+x]=M.get(bx0-R+x,by0-R+y);
    // separable box blur of radius R
    const tmp=new Float32Array(gw*gh), n=2*R+1;
    for(let y=0;y<gh;y++){ let acc=0; for(let i=-R;i<=R;i++) acc+=src[y*gw+Math.min(gw-1,Math.max(0,i))]; for(let x=0;x<gw;x++){ tmp[y*gw+x]=acc/n; acc+=src[y*gw+Math.min(gw-1,x+R+1)]-src[y*gw+Math.max(0,x-R)]; } }
    const bl=new Float32Array(gw*gh);
    for(let x=0;x<gw;x++){ let acc=0; for(let i=-R;i<=R;i++) acc+=tmp[Math.min(gh-1,Math.max(0,i))*gw+x]; for(let y=0;y<gh;y++){ bl[y*gw+x]=acc/n; acc+=tmp[Math.min(gh-1,y+R+1)*gw+x]-tmp[Math.max(0,y-R)*gw+x]; } }
    const h=0.3;
    for(let ty=by0>>8; ty<=(by1-1)>>8; ty++) for(let tx=bx0>>8; tx<=(bx1-1)>>8; tx++){
      const ti=ty*M.tw+tx; st.touch(ti); const arr=M.arr(ti);
      const ya=Math.max(by0,ty<<8), yb=Math.min(by1,(ty+1)<<8), xa=Math.max(bx0,tx<<8), xb=Math.min(bx1,(tx+1)<<8);
      for(let y=ya;y<yb;y++) for(let x=xa;x<xb;x++){ const d=Math.hypot(x+0.5-mx,y+0.5-my)/r; if(d>=1) continue;
        const a=(d<=h?1:fall((d-h)/(1-h)))*alpha, k=((y&255)<<8)|(x&255), gi=(y-by0+R)*gw+(x-bx0+R);
        arr[k]=Math.round(arr[k]+(bl[gi]-arr[k])*a); }
    }
  }
  /* ---------- gradient (whole layer) */
  function applyGradient(L,A,B){
    const M=L.mask, s=M.s, vx=B.x-A.x, vy=B.y-A.y, len2=vx*vx+vy*vy; if(len2<4) return;
    const len=Math.sqrt(len2), op=BR.opacity, erase=BR.tool==='eraser'||gradErase, radial=BR.gradShape==='radial';
    const snap=M.snapAll();
    for(let ty=0;ty<M.th;ty++) for(let tx=0;tx<M.tw;tx++){ const ti=ty*M.tw+tx, arr=M.arr(ti), b=snap.get(ti);
      for(let y=0;y<256;y++){ const my=ty*256+y; if(my>=M.H) break; const wy=(my+0.5)/s;
        for(let x=0;x<256;x++){ const mx=tx*256+x; if(mx>=M.W) break; const wx=(mx+0.5)/s;
          let tt= radial ? Math.hypot(wx-A.x,wy-A.y)/len : ((wx-A.x)*vx+(wy-A.y)*vy)/len2; tt=tt<0?0:tt>1?1:tt;
          const g=(1-tt)*op, k=(y<<8)|x, v0= b===0?0 : b===1?255 : b[k];
          arr[k]= erase ? Math.round(v0*(1-g)) : Math.round(v0+g*(255-v0)); } } }
    M.compact(); M.ver++;
    terrUndoPush({kind:'mask', layerId:L.id, snap});
    compositeTerrain(); markDirty(); renderMinimap();
  }
  let gradErase=false;
  /* ---------- shape (v14.4): click its corners; Enter, double click or the first point fill it (Ctrl: erase it) */
  let poly=null;                                                  // {id: the layer's, pts:[[x,y]…]}
  const polyNear=P=>poly && poly.pts.length>2 && Math.hypot((P.x-poly.pts[0][0])*cam.zoom,(P.y-poly.pts[0][1])*cam.zoom)<9;
  function polyClick(L, P, e){
    if(!poly || poly.id!==L.id) poly={id:L.id, pts:[]};
    const last=poly.pts[poly.pts.length-1], er=e.ctrlKey||e.metaKey;
    if(polyNear(P)) return polyEnd(er);
    if(last && Math.hypot((P.x-last[0])*cam.zoom,(P.y-last[1])*cam.zoom)<5){ if(performance.now()-poly.t<450) polyEnd(er); else poly.t=performance.now(); return; }
    poly.pts.push([P.x,P.y]); poly.t=performance.now(); markDirty();
  }
  function polyEnd(erase){
    const p=poly; poly=null; markDirty(); if(!p || p.pts.length<3) return;
    const L=state.map.terrainLayers.find(x=>x.id===p.id); if(!isPaintable(L) || L.locked) return;
    fillPoly(L, p.pts, erase); refreshTerrThumbs(); renderMinimap();
  }
  function fillPoly(L, pts, erase){
    const M=L.mask, s=M.s, X=pts.map(q=>q[0]*s), Y=pts.map(q=>q[1]*s);
    const bx0=Math.max(0,Math.floor(Math.min(...X))-1), by0=Math.max(0,Math.floor(Math.min(...Y))-1), bx1=Math.min(M.W,Math.ceil(Math.max(...X))+1), by1=Math.min(M.H,Math.ceil(Math.max(...Y))+1);
    if(bx1<=bx0||by1<=by0) return;
    const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d',{willReadFrequently:true}), op=BR.opacity, snap=new Map();
    for(let ty=by0>>8; ty<=(by1-1)>>8; ty++) for(let tx=bx0>>8; tx<=(bx1-1)>>8; tx++){
      g.clearRect(0,0,256,256); g.beginPath(); X.forEach((x,i)=>g[i?'lineTo':'moveTo'](x-tx*256,Y[i]-ty*256)); g.closePath(); g.fill();
      const d=g.getImageData(0,0,256,256).data; let any=false; for(let k=3;k<d.length;k+=4) if(d[k]){ any=true; break; } if(!any) continue;
      const ti=ty*M.tw+tx, a0=M.t[ti]; snap.set(ti, a0 instanceof Uint8Array? a0.slice() : a0); const arr=M.arr(ti), xm=Math.min(256,M.W-tx*256), ym=Math.min(256,M.H-ty*256);
      for(let y=0;y<ym;y++) for(let x=0;x<xm;x++){ const k=(y<<8)|x, a=d[k*4+3]*op/255; if(a) arr[k]=Math.round(erase? arr[k]*(1-a) : arr[k]+a*(255-arr[k])); } }
    if(!snap.size) return;
    M.ver++; terrUndoPush({kind:'mask', layerId:L.id, snap}); markTerrDirty(bx0/s,by0/s,bx1/s,by1/s);
  }
  // a brush for flat areas: hard edge and full strength (the size stays)
  function solid(){ applyPreset('p-hard'); BR.flow=1; BR.opacity=1; if(BR.tool!=='poly') BR.tool='brush'; save(); syncUI(); markDirty(); }
  /* ---------- picker */
  function pickLayerAt(wx,wy){
    const a=state.map.terrainLayers;
    for(let i=a.length-1;i>=0;i--){ const L=a[i]; if(L.visible===false) continue;
      if(L.type==='curb'){ if(CURB.hitAny(L,wx,wy)){ state.map.activeTerr=L.id; renderTerrList(); toast('💉 '+L.name); return L; } continue; }
      if(L.kind==='lhground' || !L.mask || L.mask.get(Math.floor(wx*L.mask.s),Math.floor(wy*L.mask.s))>12){ state.map.activeTerr=L.id; renderTerrList(); toast('💉 '+L.name); return L; } }
    return null;
  }
  /* ---------- pointer input (paint mode) */
  function canPaint(){ const L=activeTerrLayer(); if(!L){ toast(t('t_needLayer'),true); return null; } if(!isPaintable(L)){ toast(t('z_noPaint'),true); return null; } if(L.locked){ toast(t('tl_locked'),true); return null; } return L; }
  function evPoint(e){ const r=cv.getBoundingClientRect(); return {x:s2wX(e.clientX-r.left), y:s2wY(e.clientY-r.top), p:(e.pointerType==='pen'&&e.pressure>0)?e.pressure:1}; }
  function down(e){
    if(state.mode!=='paint' || e.button!==0 || spaceDown) return false;
    if(typeof CURB!=='undefined' && CURB.down(e)) return true;      // curb layer: points, not paint
    const P=evPoint(e);
    if(BR.tool==='picker' || e.altKey){ pickLayerAt(P.x,P.y); return true; }
    const L=canPaint(); if(!L) return true;
    if(BR.tool==='poly'){ polyClick(L,P,e); return true; }
    if(BR.tool==='gradient'){ gradErase=e.ctrlKey||e.metaKey; grad={L,A:{x:P.x,y:P.y},B:{x:P.x,y:P.y}}; cv.setPointerCapture(e.pointerId); markDirty(); return true; }
    stroke=new Stroke(L); ptr={x:P.x,y:P.y};
    if(e.shiftKey && lastEnd && lastEnd.id===L.id){ stroke.last={x:lastEnd.x,y:lastEnd.y,p:P.p}; stroke.moveTo(P.x,P.y,P.p); }
    else stroke.moveTo(P.x,P.y,P.p);
    stroke.brush={x:P.x,y:P.y}; stroke.flush();
    cv.setPointerCapture(e.pointerId); return true;
  }
  function move(e){
    const P=evPoint(e); brushWX=P.x; brushWY=P.y; lastPressure=P.p;
    if(typeof CURB!=='undefined' && CURB.move(P)) return;
    if(grad){ grad.B={x:P.x,y:P.y}; markDirty(); return; }
    if(!stroke){ markDirty(); return; }
    const evs=(e.getCoalescedEvents&&e.getCoalescedEvents())||[e];
    for(const ce of (evs.length?evs:[e])){ const q=evPoint(ce); ptr={x:q.x,y:q.y};
      let bx=q.x, by=q.y;
      if(BR.smoothing>0){ const R=BR.smoothing*90/cam.zoom, dx=q.x-stroke.brush.x, dy=q.y-stroke.brush.y, d=Math.hypot(dx,dy);
        if(d<=R) continue; bx=q.x-dx/d*R; by=q.y-dy/d*R; }
      stroke.brush={x:bx,y:by}; stroke.moveTo(bx,by,q.p); }
    stroke.flush(); markDirty();
  }
  function up(e){
    if(typeof CURB!=='undefined' && CURB.up(e)) return;
    if(grad){ const g=grad; grad=null; applyGradient(g.L,g.A,g.B); return; }
    if(!stroke) return;
    const L=stroke.L; stroke.end(); lastEnd={id:L.id,x:stroke.last?stroke.last.x:ptr.x,y:stroke.last?stroke.last.y:ptr.y}; stroke=null;
    clearTimeout(up._t); up._t=setTimeout(()=>{ refreshTerrThumbs(); renderMinimap(); },150);
  }
  cv.addEventListener('pointerdown',e=>{ if(down(e)){ e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  cv.addEventListener('pointermove',e=>{ if(state.mode==='paint') move(e); });
  cv.addEventListener('pointerup',e=>{ if(state.mode==='paint') up(e); });
  cv.addEventListener('pointercancel',e=>{ if(state.mode==='paint') up(e); });

  /* ---------- cursor */
  const tipCv=new Map();
  function tipCanvas(T){ let c=tipCv.get(T.id); if(c) return c; const m=T.mips[Math.min(T.mips.length-1,1)]||T.mips[0];
    c=document.createElement('canvas'); c.width=m.w; c.height=m.h; const x=c.getContext('2d'), im=x.createImageData(m.w,m.h);
    for(let i=0;i<m.d.length;i++){ im.data[i*4]=255; im.data[i*4+1]=240; im.data[i*4+2]=200; im.data[i*4+3]=m.d[i]*0.55; } x.putImageData(im,0,0); tipCv.set(T.id,c); return c; }
  function drawCursor(c){
    if(typeof CURB!=='undefined' && CURB.drawOverlay(c)) return;
    if(grad){ const a={x:w2sX(grad.A.x),y:w2sY(grad.A.y)}, b={x:w2sX(grad.B.x),y:w2sY(grad.B.y)};
      c.save(); c.lineWidth=2; c.strokeStyle='rgba(0,0,0,.6)'; c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke();
      c.strokeStyle='#e3c64b'; c.lineWidth=1; c.setLineDash([6,4]); c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y); c.stroke(); c.setLineDash([]);
      if(BR.gradShape==='radial'){ c.beginPath(); c.arc(a.x,a.y,Math.hypot(b.x-a.x,b.y-a.y),0,Math.PI*2); c.stroke(); }
      c.fillStyle='#e3c64b'; c.beginPath(); c.arc(a.x,a.y,4,0,7); c.fill(); c.restore(); return; }
    if(poly && (BR.tool!=='poly' || state.map.activeTerr!==poly.id)) poly=null;
    if(BR.tool==='poly'){ const P=brushWX==null? null : {x:brushWX,y:brushWY}, S=q=>[w2sX(q[0]),w2sY(q[1])]; c.save(); c.lineJoin='round';
      if(poly){ const near=P && polyNear(P), Q=poly.pts.map(S); if(P && !near) Q.push(S([P.x,P.y]));
        c.beginPath(); Q.forEach((q,i)=>c[i?'lineTo':'moveTo'](q[0],q[1])); if(Q.length>2){ c.fillStyle='rgba(227,198,75,.18)'; c.fill(); } if(near) c.closePath(); c.lineWidth=3; c.strokeStyle='rgba(0,0,0,.6)'; c.stroke(); c.lineWidth=1.3; c.strokeStyle='#e3c64b'; c.stroke();
        poly.pts.map(S).forEach((q,i)=>{ c.beginPath(); c.arc(q[0],q[1],i? 3 : near? 7 : 5,0,7); c.fillStyle= i? '#e3c64b' : '#fff'; c.fill(); c.strokeStyle='rgba(0,0,0,.7)'; c.stroke(); }); }
      if(P){ const [x,y]=S([P.x,P.y]); c.lineWidth=1; c.strokeStyle='#fff'; c.beginPath(); c.moveTo(x-8,y); c.lineTo(x+8,y); c.moveTo(x,y-8); c.lineTo(x,y+8); c.stroke(); }
      c.restore(); return; }
    if(brushWX==null) return;
    const bx= stroke&&stroke.brush? stroke.brush.x : brushWX, by= stroke&&stroke.brush? stroke.brush.y : brushWY;
    const sx=w2sX(bx), sy=w2sY(by);
    c.save();
    if(BR.tool==='picker'){ c.strokeStyle='#fff'; c.lineWidth=1; c.beginPath(); c.arc(sx,sy,7,0,7); c.moveTo(sx-12,sy); c.lineTo(sx+12,sy); c.moveTo(sx,sy-12); c.lineTo(sx,sy+12); c.stroke(); c.restore(); return; }
    if(BR.tool==='gradient'){ c.strokeStyle='#e3c64b'; c.lineWidth=1; c.beginPath(); c.moveTo(sx-10,sy); c.lineTo(sx+10,sy); c.moveTo(sx,sy-10); c.lineTo(sx,sy+10); c.stroke(); c.restore(); return; }
    const T=tipOf(), rr=Math.max(1.5,BR.size*0.5*cam.zoom), ang=BR.angle*Math.PI/180;
    c.translate(sx,sy); c.rotate(ang);
    if(T.kind==='image' && rr>6){ const tc=tipCanvas(T); c.globalAlpha=0.9; c.drawImage(tc,-rr,-rr*BR.roundness,rr*2,rr*2*BR.roundness); c.globalAlpha=1; }
    const outline=k=>{ c.beginPath(); if(T.kind==='square') c.rect(-k,-k*BR.roundness,2*k,2*k*BR.roundness); else c.ellipse(0,0,k,k*BR.roundness,0,0,Math.PI*2); c.stroke(); };
    c.lineWidth=1.5; c.strokeStyle='rgba(0,0,0,.6)'; outline(rr+1);
    c.strokeStyle= BR.tool==='eraser' ? '#e07b39' : BR.tool==='smooth' ? '#6ec1e4' : '#e3c64b'; c.lineWidth=1; outline(rr);
    if((T.kind==='round'||T.kind==='square') && BR.hardness<0.97 && rr>8){ c.setLineDash([3,3]); c.globalAlpha=.55; outline(rr*Math.max(0.05,BR.hardness)); c.setLineDash([]); c.globalAlpha=1; }
    c.rotate(-ang); c.strokeStyle='rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(-4,0); c.lineTo(4,0); c.moveTo(0,-4); c.lineTo(0,4); c.stroke();
    c.restore();
    if(stroke && BR.smoothing>0 && ptr){ c.save(); c.strokeStyle='rgba(227,198,75,.55)'; c.setLineDash([2,3]); c.beginPath(); c.moveTo(sx,sy); c.lineTo(w2sX(ptr.x),w2sY(ptr.y)); c.stroke(); c.restore(); }
  }

  /* ---------- presets & UI */
  function applyPreset(id){
    const p=BRUSHLIB.presets.find(x=>x.id===id); if(!p) return;
    for(const k of ['tip','hardness','spacing','flow','scatter','jSize','jAngle','jFlow','angle','roundness','followDir','grain','grainScale']) if(p[k]!==undefined) BR[k]=p[k];
    BR.presetId=id; save(); syncUI(); markDirty();
  }
  const SIZE_MAX=1200;
  const sizeToSlider=v=>Math.round(Math.log(Math.max(1,v))/Math.log(SIZE_MAX)*1000), sliderToSize=v=>Math.max(1,Math.round(Math.pow(SIZE_MAX,v/1000)));
  function syncUI(){
    const q=id=>$(id);
    document.querySelectorAll('#bbTools .bb-tool').forEach(b=>b.dataset.active= b.dataset.tool===BR.tool?'1':'0');
    if(q('bbSize')){ q('bbSize').value=sizeToSlider(BR.size); q('bbSizeN').value=Math.round(BR.size); }
    const setR=(id,v,txt)=>{ if(q(id)){ q(id).value=v; const o=q(id+'V'); if(o) o.textContent=txt; } };
    setR('bbHard',Math.round(BR.hardness*100),Math.round(BR.hardness*100)+'%');
    setR('bbOpac',Math.round(BR.opacity*100),Math.round(BR.opacity*100)+'%');
    setR('bbFlow',Math.round(BR.flow*100),Math.round(BR.flow*100)+'%');
    setR('bbSmooth',Math.round(BR.smoothing*100),Math.round(BR.smoothing*100)+'%');
    const T=tipOf(); if(q('bbHardWrap')) q('bbHardWrap').style.opacity= (T.kind==='image')?.4:1;
    const p=BRUSHLIB.presets.find(x=>x.id===BR.presetId); if(q('bbPresetName')) q('bbPresetName').textContent=p?(p.name[state.lang]||p.name.es):'—';
    if(q('bbPresetCv')) BRUSHLIB.thumb(q('bbPresetCv'),BR.tip,BR.hardness);
    const dyn=[['dySpacing',BR.spacing*100,'%'],['dyAngle',BR.angle,'°'],['dyRound',BR.roundness*100,'%'],['dyScatter',BR.scatter*100,'%'],['dyJSize',BR.jSize*100,'%'],['dyJAngle',BR.jAngle*100,'%'],['dyJFlow',BR.jFlow*100,'%'],['dyGrain',BR.grain*100,'%'],['dyGrainS',BR.grainScale*100,'%']];
    for(const [id,v,u] of dyn) setR(id,Math.round(v),Math.round(v)+u);
    if(q('dyFollow')) q('dyFollow').checked=!!BR.followDir;
    document.querySelectorAll('[data-gshape]').forEach(b=>b.dataset.active=b.dataset.gshape===BR.gradShape?'1':'0');
  }
  function renderLibrary(){
    const g=$('bpGrid'); if(!g) return; g.innerHTML='';
    for(const sec of [true,false]){
      const list=BRUSHLIB.presets.filter(p=>p.builtin===sec); if(!list.length) continue;
      const h=document.createElement('div'); h.className='bp-sec'; h.textContent= sec? t('bp_builtin') : t('bp_imported'); g.appendChild(h);
      for(const p of list){
        const card=document.createElement('div'); card.className='bp-card'; if(p.id===BR.presetId) card.dataset.active='1';
        const c=document.createElement('canvas'); c.width=56; c.height=56; BRUSHLIB.thumb(c,p.tip,p.hardness);
        const n=document.createElement('div'); n.className='bp-name'; n.textContent=p.name[state.lang]||p.name.es; card.title=n.textContent;
        card.append(c,n); card.onclick=()=>{ applyPreset(p.id); renderLibrary(); };
        if(!p.builtin){ const x=document.createElement('button'); x.className='bp-del'; x.textContent='✕'; x.title=t('bp_delete');
          x.onclick=async ev=>{ ev.stopPropagation(); await BRUSHLIB.removeImported(p.id); if(BR.presetId===p.id) applyPreset('p-soft'); renderLibrary(); }; card.appendChild(x); }
        g.appendChild(card);
      }
    }
  }
  function togglePop(id, anchor){
    const p=$(id), show=!p.classList.contains('show');
    document.querySelectorAll('.pop.show').forEach(x=>x.classList.remove('show'));
    if(show){ const r=anchor.getBoundingClientRect(); p.style.left=Math.max(8,Math.min(window.innerWidth-p.offsetWidth-8, r.left))+'px'; p.style.top=(r.bottom+6)+'px'; p.classList.add('show'); if(id==='brushPop') renderLibrary(); }
  }
  function wireUI(){
    document.querySelectorAll('#bbTools .bb-tool').forEach(b=>b.onclick=()=>{ BR.tool=b.dataset.tool; save(); syncUI(); markDirty(); });
    $('bbSize').oninput=e=>{ BR.size=sliderToSize(+e.target.value); $('bbSizeN').value=BR.size; save(); markDirty(); };
    $('bbSizeN').onchange=e=>{ BR.size=Math.max(1,Math.min(SIZE_MAX,+e.target.value||1)); save(); syncUI(); markDirty(); };
    const pct=(id,key,min)=>{ $(id).oninput=e=>{ BR[key]=Math.max(min||0,+e.target.value/100); const o=$(id+'V'); if(o) o.textContent=e.target.value+'%'; save(); markDirty(); }; };
    pct('bbHard','hardness'); pct('bbOpac','opacity',0.01); pct('bbFlow','flow',0.01); pct('bbSmooth','smoothing');
    $('bbPreset').onclick=e=>{ e.stopPropagation(); togglePop('brushPop',$('bbPreset')); };
    $('bbDyn').onclick=e=>{ e.stopPropagation(); togglePop('dynPop',$('bbDyn')); };
    document.addEventListener('pointerdown',e=>{ if(!e.target.closest('.pop') && !e.target.closest('#bbPreset') && !e.target.closest('#bbDyn')) document.querySelectorAll('.pop.show').forEach(x=>x.classList.remove('show')); });
    $('bpImport').onclick=()=>$('brushFileInput').click();
    $('brushFileInput').onchange=async e=>{ const files=[...e.target.files]; e.target.value=''; if(!files.length) return;
      toast(t('bp_importing')); const r=await BRUSHLIB.importFiles(files); renderLibrary();
      toast(t('bp_imported_n',{n:r.n})+(r.fail?' · '+t('bp_failed',{n:r.fail}):''), r.fail>0);
      const last=BRUSHLIB.presets.filter(p=>!p.builtin).pop(); if(r.n && last) { applyPreset(last.id); renderLibrary(); } };
    const dy=(id,key,div,u,min)=>{ $(id).oninput=e=>{ BR[key]=Math.max(min??-1e9,+e.target.value/div); const o=$(id+'V'); if(o) o.textContent=e.target.value+u; save(); markDirty(); }; };
    dy('dySpacing','spacing',100,'%',0.01); dy('dyAngle','angle',1,'°'); dy('dyRound','roundness',100,'%',0.05); dy('dyScatter','scatter',100,'%',0);
    dy('dyJSize','jSize',100,'%',0); dy('dyJAngle','jAngle',100,'%',0); dy('dyJFlow','jFlow',100,'%',0); dy('dyGrain','grain',100,'%',0); dy('dyGrainS','grainScale',100,'%',0.05);
    $('dyFollow').onchange=e=>{ BR.followDir=e.target.checked; save(); };
    document.querySelectorAll('[data-gshape]').forEach(b=>b.onclick=()=>{ BR.gradShape=b.dataset.gshape; save(); syncUI(); });
    $('dyReset').onclick=()=>applyPreset(BR.presetId);
    syncUI();
  }
  // keyboard (paint mode); returns true when handled
  function key(e){
    const k=e.key, low=k.toLowerCase(), set=tool=>{ BR.tool=tool; save(); syncUI(); markDirty(); };
    if(e.ctrlKey||e.metaKey) return false;
    if(typeof CURB!=='undefined' && CURB.key(e)) return true;
    if(poly){ if(k==='Enter'){ polyEnd(false); return true; } if(k==='Escape'){ poly=null; markDirty(); return true; } if(k==='Backspace'||k==='Delete'){ poly.pts.pop(); if(!poly.pts.length) poly=null; markDirty(); return true; } }
    if(low==='f'){ set('poly'); return true; }
    if(low==='b'){ set('brush'); return true; } if(low==='e'){ set('eraser'); return true; } if(low==='r'){ set('smooth'); return true; }
    if(low==='g'){ set('gradient'); return true; } if(low==='i'){ set('picker'); return true; }
    if(low==='x'){ set(BR.tool==='eraser'?'brush':'eraser'); return true; }
    if(k==='['||k===']'||k==='{'||k==='}'){
      if(e.shiftKey||k==='{'||k==='}'){ BR.hardness=Math.max(0,Math.min(1,BR.hardness+((k===']'||k==='}')?0.1:-0.1))); }
      else { const f=k===']'?1.15:1/1.15; BR.size=Math.max(1,Math.min(SIZE_MAX,Math.round(BR.size*f)||1)); }
      save(); syncUI(); markDirty(); return true; }
    if(/^[0-9]$/.test(k)){ const v=k==='0'?1:(+k)/10; if(e.shiftKey) BR.flow=v; else BR.opacity=v; save(); syncUI(); toast((e.shiftKey?t('bb_flow'):t('bb_opacity'))+' '+Math.round(v*100)+'%'); return true; }
    if(e.code && /^Digit[0-9]$/.test(e.code) && e.shiftKey){ const d=+e.code.slice(5), v=d===0?1:d/10; BR.flow=v; save(); syncUI(); toast(t('bb_flow')+' '+Math.round(v*100)+'%'); return true; }
    return false;
  }
  return { BR, solid, fillPoly, get poly(){ return poly; }, drawCursor, wireUI, syncUI, key, applyPreset, pickLayerAt, isBusy:()=>!!(stroke||grad||(typeof CURB!=='undefined'&&CURB.isBusy())), _Stroke:Stroke, _applyGradient:applyGradient };
})();
