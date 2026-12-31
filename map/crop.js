"use strict";
/* ============================================================ ✂ CROP THE MAP TO BG SIZE
   Maps from other games (Lionheart, Pool of Radiance, ToEE, Neverwinter Nights…) are far bigger than any BG
   area. A frame is dragged over the map (moved, and made smaller from its edges and corners); it never gets
   bigger than BG1's largest areas, 5120 × 3840 px (80 × 60 tiles), counted at the size the area is exported
   («Escala BG»: a Pool of Radiance map at 70 % lets 7314 × 5486 px of the original in). Then everything is cut
   to it: the picture (paint layers, curbs, the grounds of the other games), the objects, the search / height /
   light maps, walls, exits, entrances, the area's records, Lionheart's polygons. One step of Ctrl+Z.
   · The frame's corner sits on a cell of the search map, so the grids move by whole cells (nothing resampled),
     and its size is whole BG tiles (64 px).
   · The grounds of the other games are not cut: they keep their picture and show it from a new corner (ox, oy).
   · Pool of Radiance rooms keep their grid (map.p2o: where its corner is now); ToEE maps their ground corner.
   · Game areas (already BG size) and Infinity Engine / Planescape tile maps are not cropped. */
const CROP=(()=>{
  const BGW=5120, BGH=3840, HS=9;                        // BG1's largest area · handle size (screen px)
  const T=(es,en)=>state.lang==='en'? en : es;
  let F=null, drag=null, bar=null, keyH=null;
  const scaleOf=()=> (typeof AREA!=='undefined'? AREA.dims(state.map).s : 1);
  const cellX=()=>16/scaleOf(), cellY=()=>12/scaleOf(), tile=()=>64/scaleOf();
  const maxW=()=>BGW/scaleOf(), maxH=()=>BGH/scaleOf();
  function why(m){
    if(!m) return T('No hay mapa','No map');
    if(m.ie) return T('Las áreas del juego ya tienen tamaño BG: no hace falta recortarlas.','Game areas are already BG size: no need to crop them.');
    if(m.terrainLayers.some(L=>L.kind==='ietiles')) return T('Los mapas de losetas del IE y de Planescape no se recortan: sus losetas y puertas van unidas a su rejilla (y a tamaño BG ya caben).','Infinity Engine and Planescape tile maps are not cropped: their tiles and doors are tied to their grid (and at BG size they fit).');
    return null;
  }
  /* ---------- the frame: inside the map, corner on a search-map cell, size in whole BG tiles, up to BG1's largest */
  function fit(f, fixed){
    const m=state.map, MW=mapPxW(m), MH=mapPxH(m), cx=cellX(), cy=cellY(), tl=tile();
    const capW=Math.min(maxW(),MW), capH=Math.min(maxH(),MH);
    let w=Math.min(f.w,capW), h=Math.min(f.h,capH);
    w= w>=capW-0.5 && capW===MW ? MW : Math.max(Math.min(tl,capW), Math.floor(w/tl+1e-6)*tl);
    h= h>=capH-0.5 && capH===MH ? MH : Math.max(Math.min(tl,capH), Math.floor(h/tl+1e-6)*tl);
    let x=f.x, y=f.y;
    if(fixed && fixed.r!=null) x=fixed.r-w; if(fixed && fixed.b!=null) y=fixed.b-h;          // dragging the left / top edge: the other one stays
    x=Math.max(0,Math.min(MW-w, x)); y=Math.max(0,Math.min(MH-h, y));
    x=Math.min(Math.round(x/cx)*cx, Math.floor((MW-w)/cx+1e-6)*cx); y=Math.min(Math.round(y/cy)*cy, Math.floor((MH-h)/cy+1e-6)*cy);
    return {x:Math.max(0,x), y:Math.max(0,y), w, h};
  }
  const bgSize=f=>{ const s=scaleOf(); return [Math.round(f.w*s), Math.round(f.h*s)]; };
  /* ---------- start / stop */
  function start(){
    const m=state.map, no=why(m); if(no){ toast('✂ '+no, true); return false; }
    if(F) return true;
    const W=cv.clientWidth||1200, H=cv.clientHeight||800, ccx=s2wX(W/2), ccy=s2wY(H/2);
    const w=Math.min(maxW(),mapPxW(m)), h=Math.min(maxH(),mapPxH(m));
    F=fit({x:ccx-w/2, y:ccy-h/2, w, h});
    // see all of it
    const z=Math.min(1, 0.85*Math.min(W/F.w, H/F.h)); cam.zoom=Math.max(0.03,z); cam.x=F.x+F.w/2-W/cam.zoom/2; cam.y=F.y+F.h/2-H/cam.zoom/2;
    showBar(); listen(true); renderMinimap(); markDirty();
    const [bw,bh]=bgSize({w:mapPxW(m),h:mapPxH(m)});
    if(bw<=BGW && bh<=BGH) toast(T(`✂ Este mapa ya cabe en BG (${bw}×${bh} px): puedes recortarlo más pequeño`,`✂ This map already fits in BG (${bw}×${bh} px): you can still crop it smaller`));
    return true;
  }
  function stop(){ F=null; drag=null; listen(false); if(bar){ bar.remove(); bar=null; } cv.style.cursor=''; markDirty(); }
  function showBar(){
    if(bar) bar.remove();
    bar=document.createElement('div'); bar.id='cropBar'; bar.className='crop-bar';
    bar.innerHTML=`<span class="crop-t">✂ ${T('Recortar al tamaño BG','Crop to BG size')}</span><span class="crop-sz" id="cropSz"></span>
      <span class="crop-h">${T('Arrastra el marco para moverlo; sus bordes y esquinas, para hacerlo más pequeño.','Drag the frame to move it; its edges and corners to make it smaller.')}</span>
      <button class="iex-btn" id="cropMax" title="${esc(T('El marco al tamaño máximo','The frame at the largest size'))}">⤢ ${T('Máximo','Largest')}</button>
      <button class="iex-btn big" id="cropGo">✂ ${T('Recortar','Crop')}</button><button class="iex-btn" id="cropNo">${T('Cancelar','Cancel')}</button>`;
    (document.getElementById('stage')||document.body).appendChild(bar);
    bar.querySelector('#cropGo').onclick=()=>apply();
    bar.querySelector('#cropNo').onclick=()=>stop();
    bar.querySelector('#cropMax').onclick=()=>{ F=fit({x:F.x+F.w/2-maxW()/2, y:F.y+F.h/2-maxH()/2, w:maxW(), h:maxH()}); info(); markDirty(); };
    info();
  }
  function info(){ const el=bar&&bar.querySelector('#cropSz'); if(!el||!F) return; const [w,h]=bgSize(F);
    el.innerHTML=`<b>${w}×${h}</b> px ${T('en BG','in BG')} · ${Math.ceil(w/64)}×${Math.ceil(h/64)} ${T('casillas','tiles')} <span class="crop-max">(${T('máx.','max')} 5120×3840)</span>`; }
  /* ---------- mouse: the frame takes the clicks while cropping (outside it: the view moves) */
  function handleAt(mx,my){
    if(!F) return null; const x0=w2sX(F.x), y0=w2sY(F.y), x1=w2sX(F.x+F.w), y1=w2sY(F.y+F.h);
    const nx=Math.abs(mx-x0)<=HS, ex=Math.abs(mx-x1)<=HS, ny=Math.abs(my-y0)<=HS, sy=Math.abs(my-y1)<=HS, inX=mx>x0-HS&&mx<x1+HS, inY=my>y0-HS&&my<y1+HS;
    if(!inX || !inY) return null;
    const v= ny? 'n' : sy? 's' : '', h= nx? 'w' : ex? 'e' : '';
    if(v||h) return v+h;
    return mx>x0&&mx<x1&&my>y0&&my<y1 ? 'move' : null;
  }
  const CURS={n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize',nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize',move:'move'};
  function pos(e){ const r=cv.getBoundingClientRect(); return [e.clientX-r.left, e.clientY-r.top]; }
  function down(e){
    if(!F || e.target!==cv) return;
    const [mx,my]=pos(e);
    if(e.button!==0 || (typeof spaceDown!=='undefined' && spaceDown)) return;           // middle button / space: the view moves as always
    const hnd=handleAt(mx,my);
    e.preventDefault(); e.stopImmediatePropagation();
    drag= hnd ? {hnd, mx, my, f:{...F}} : {hnd:'pan', mx, my, cx:cam.x, cy:cam.y};
  }
  function move(e){
    if(!F) return; const [mx,my]=pos(e);
    if(!drag){ if(e.target===cv){ const h=handleAt(mx,my); cv.style.cursor= h? CURS[h] : ''; } return; }
    e.preventDefault(); e.stopImmediatePropagation();
    const dx=(mx-drag.mx)/cam.zoom, dy=(my-drag.my)/cam.zoom, f=drag.f, h=drag.hnd;
    if(h==='pan'){ cam.x=drag.cx-(mx-drag.mx)/cam.zoom; cam.y=drag.cy-(my-drag.my)/cam.zoom; renderMinimap(); markDirty(); return; }
    if(h==='move') F=fit({x:f.x+dx, y:f.y+dy, w:f.w, h:f.h});
    else { let x=f.x, y=f.y, w=f.w, hh=f.h; const fixed={};
      if(h.includes('e')) w=f.w+dx; if(h.includes('s')) hh=f.h+dy;
      if(h.includes('w')){ w=f.w-dx; fixed.r=f.x+f.w; } if(h.includes('n')){ hh=f.h-dy; fixed.b=f.y+f.h; }
      F=fit({x, y, w:Math.max(1,w), h:Math.max(1,hh)}, fixed); }
    info(); markDirty();
  }
  function up(e){ if(!drag) return; e.preventDefault(); e.stopImmediatePropagation(); drag=null; renderMinimap(); }
  function key(e){
    if(!F) return;
    if(e.key==='Escape'){ e.preventDefault(); e.stopImmediatePropagation(); stop(); }
    else if(e.key==='Enter' && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target&&e.target.tagName)||'')){ e.preventDefault(); e.stopImmediatePropagation(); apply(); }
  }
  function listen(on){
    const f= on? 'addEventListener' : 'removeEventListener';
    window[f]('pointerdown',down,true); window[f]('pointermove',move,true); window[f]('pointerup',up,true); window[f]('keydown',key,true);
  }
  /* ---------- drawing */
  function drawOverlay(c,W,H){
    if(!F) return;
    const x0=w2sX(F.x), y0=w2sY(F.y), x1=w2sX(F.x+F.w), y1=w2sY(F.y+F.h);
    c.save(); c.fillStyle='rgba(6,8,10,.62)';
    c.fillRect(0,0,W,Math.max(0,y0)); c.fillRect(0,y1,W,Math.max(0,H-y1)); c.fillRect(0,y0,Math.max(0,x0),y1-y0); c.fillRect(x1,y0,Math.max(0,W-x1),y1-y0);
    c.strokeStyle='#e8b54b'; c.lineWidth=2; c.strokeRect(x0,y0,x1-x0,y1-y0);
    c.fillStyle='#e8b54b'; for(const [hx,hy] of [[x0,y0],[x1,y0],[x0,y1],[x1,y1],[(x0+x1)/2,y0],[(x0+x1)/2,y1],[x0,(y0+y1)/2],[x1,(y0+y1)/2]]) c.fillRect(hx-5,hy-5,10,10);
    const [w,h]=bgSize(F), txt=`✂ ${w}×${h} px ${T('en BG','in BG')}`;
    c.font='600 13px Inter,system-ui,sans-serif'; const tw=c.measureText(txt).width;
    c.fillStyle='rgba(10,12,16,.88)'; c.fillRect(x0+6,y0+6,tw+14,22); c.fillStyle='#e8b54b'; c.fillText(txt,x0+13,y0+22);
    c.restore();
  }
  /* ---------- cutting */
  // polygon (flat [x,y,…]) moved by (-cx,-cy) and cut to 0..W × 0..H (Sutherland–Hodgman)
  function clipPoly(pts,cx,cy,W,H){
    let P=[]; for(let i=0;i+1<pts.length;i+=2) P.push([pts[i]-cx, pts[i+1]-cy]);
    const edge=(inside,cut)=>{ const out=[]; for(let i=0;i<P.length;i++){ const a=P[i], b=P[(i+1)%P.length], ia=inside(a), ib=inside(b);
      if(ia) out.push(a); if(ia!==ib) out.push(cut(a,b)); } P=out; };
    const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
    edge(p=>p[0]>=0, (a,b)=>lerp(a,b,(0-a[0])/(b[0]-a[0]))); if(P.length) edge(p=>p[0]<=W, (a,b)=>lerp(a,b,(W-a[0])/(b[0]-a[0])));
    if(P.length) edge(p=>p[1]>=0, (a,b)=>lerp(a,b,(0-a[1])/(b[1]-a[1]))); if(P.length) edge(p=>p[1]<=H, (a,b)=>lerp(a,b,(H-a[1])/(b[1]-a[1])));
    const r=[]; for(const [x,y] of P) r.push(Math.max(0,Math.min(W,Math.round(x*10)/10)), Math.max(0,Math.min(H,Math.round(y*10)/10)));
    return r.length>=6 ? r : [];
  }
  const bbox=p=>{ let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity; for(let i=0;i<p.length;i+=2){ x0=Math.min(x0,p[i]); x1=Math.max(x1,p[i]); y0=Math.min(y0,p[i+1]); y1=Math.max(y1,p[i+1]); } return p.length? [Math.round(x0),Math.round(y0),Math.round(x1),Math.round(y1)] : [0,0,0,0]; };
  // the area's records (creatures, regions, containers, animations, sounds, spawns, notes, traps…)
  function cropRecs(R,cx,cy,W,H){
    const n={...R}, inside=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
    const pt=(o,kx,ky,need)=>{ if(o[kx]==null||o[ky]==null) return true; if(!need && !o[kx] && !o[ky]) return true;
      o[kx]=Math.round(o[kx]-cx); o[ky]=Math.round(o[ky]-cy); if(!need){ o[kx]=Math.max(0,Math.min(Math.round(W)-1,o[kx])); o[ky]=Math.max(0,Math.min(Math.round(H)-1,o[ky])); return true; } return inside(o[kx],o[ky]); };
    for(const k of ['actors','triggers','infos','containers','doors','anims','ambients','spawns','notes','traps']){
      if(!Array.isArray(R[k])) continue;
      n[k]=R[k].map(o0=>{ const o=JSON.parse(JSON.stringify(o0));
        let keep=true;
        for(const pk of ['pts','open','closed']) if(Array.isArray(o[pk]) && o[pk].length){ o[pk]=clipPoly(o[pk],cx,cy,W,H); if(pk==='pts' && !o.pts.length) keep=false; }
        if(k==='doors' && !(o.open&&o.open.length) && !(o.closed&&o.closed.length)) keep=false;
        if(o.pts) o.box=bbox(o.pts); if(o.open) o.boxOpen=bbox(o.open); if(o.closed) o.boxClosed=bbox(o.closed);
        const pointKind=!o.pts && k!=='doors';
        if(!pt(o,'x','y',pointKind)) keep=false;
        if(k==='actors') pt(o,'dx','dy',false);
        for(const [a,b] of [['useX','useY'],['launchX','launchY'],['p1x','p1y'],['p2x','p2y']]) pt(o,a,b,false);
        return keep? o : null; }).filter(Boolean);
    }
    return n;
  }
  function cropArea(m, nm, a, cx, cy, W, H){
    const d1=AREA.dims(nm,a), s0=+a.gs||d1.s, ocw=16/s0, och=12/s0, gw=d1.gw, gh=d1.gh, N=gw*gh;
    const n={...a, flags:{...a.flags}, animSel:{...(a.animSel||{})}, doorSel:{...(a.doorSel||{})}}, sr=new Uint8Array(N), ht=new Uint8Array(N).fill(8), lm=new Uint8Array(N*3).fill(255), ln=a.ln? new Uint8Array(N*3).fill(128) : null;
    for(let y=0;y<gh;y++){ const Y=(y+0.5)*d1.ch, oy=Math.floor((Y+cy)/och);
      for(let x=0;x<gw;x++){ const X=(x+0.5)*d1.cw, ox=Math.floor((X+cx)/ocw), i=y*gw+x;
        if(X>=W || Y>=H || ox<0 || oy<0 || ox>=a.gw || oy>=a.gh){ sr[i]=0; continue; }          // past the cut: nobody walks there
        const s=oy*a.gw+ox; sr[i]=a.sr[s]; ht[i]=a.ht[s]; lm[i*3]=a.lm[s*3]; lm[i*3+1]=a.lm[s*3+1]; lm[i*3+2]=a.lm[s*3+2];
        if(ln){ ln[i*3]=a.ln[s*3]; ln[i*3+1]=a.ln[s*3+1]; ln[i*3+2]=a.ln[s*3+2]; } } }
    if(a.doorOpts) n.doorOpts=JSON.parse(JSON.stringify(a.doorOpts));
    Object.assign(n,{gw,gh,gs:d1.s,sr,ht,lm,ln});
    const Hm=Math.max(0,H-1), cl=(v,mx)=>Math.max(0,Math.min(mx,v));
    n.walls=(a.walls||[]).map(w=>{ const p=clipPoly(w.pts,cx,cy,W,H); if(!p.length) return null;
      const b=w.base||[0,0,0,0]; return {...w, pts:p, base:[cl(b[0]-cx,W),cl(b[1]-cy,Hm),cl(b[2]-cx,W),cl(b[3]-cy,Hm)]}; }).filter(Boolean);
    // exits: the outline, and with it the points where the party walks to and uses it (kept in _ie; 0,0 = none)
    const mvIe=I=>{ if(!I) return I; const o={...I}; for(const [kx,ky] of [['useX','useY'],['launchX','launchY']]) if(o[kx]||o[ky]){ o[kx]=Math.round(cl(o[kx]-cx,W-1)); o[ky]=Math.round(cl(o[ky]-cy,H-1)); } return o; };
    n.travel=(a.travel||[]).map(t=>{ const p=clipPoly(t.pts,cx,cy,W,H); return p.length? {...t, pts:p, ...(t._ie? {_ie:mvIe(t._ie)} : {})} : null; }).filter(Boolean);
    n.entr=(a.entr||[]).map(e=>({...e, x:Math.round(e.x-cx), y:Math.round(e.y-cy)})).filter(e=>e.x>=0&&e.y>=0&&e.x<W&&e.y<H);
    if(a.refX!=null && a.refY!=null){ n.refX=a.refX-cx; n.refY=a.refY-cy; if(n.refX<0||n.refY<0||n.refX>=W||n.refY>=H){ n.refX=null; n.refY=null; } }
    if(a.recs) n.recs=cropRecs(a.recs,cx,cy,W,H);
    return n;
  }
  function apply(){
    const m=state.map, f=F; if(!m || !f) return null;
    const no=why(m); if(no){ toast('✂ '+no,true); stop(); return null; }
    const cx=f.x, cy=f.y, W=f.w, H=f.h, inR=(x0,y0,x1,y1)=>x1>0 && y1>0 && x0<W && y0<H;
    if(m.area) AREA.A();                                       // the area's grids fitted to the map before cutting
    const nm={...m, source:m.source? {...m.source} : m.source, develop:m.develop? {...m.develop} : m.develop, ...(m.lighting? {lighting:JSON.parse(JSON.stringify(m.lighting))} : {})}; if(nm.lighting) LUZ.cropped(nm,cx,cy);
    nm.pxW=W; nm.pxH=H; nm.gridW=Math.max(1,Math.ceil(W/TILE)); nm.gridH=Math.max(1,Math.ceil(H/TILE));
    nm.terrain=Array.from({length:nm.gridH},()=>Array(nm.gridW).fill(null));
    delete nm.maskScale; const ms=maskScaleFor(nm);
    // objects: moved; the ones that end up outside go
    let gone=0; nm.objects=[];
    for(const o of m.objects){ const n={...o, x:o.x-cx, y:o.y-cy};
      if(o.ax!=null){ n.ax=o.ax-cx; n.ay=o.ay-cy; } if(typeof o.sortY==='number') n.sortY=o.sortY-cy;
      if(!inR(n.x,n.y,n.x+n.w,n.y+n.h)){ gone++; continue; } nm.objects.push(n); }
    nm.groups=m.groups.map(g=>({...g}));
    // the picture
    nm.terrainLayers=m.terrainLayers.map(L0=>{ let L=L0;
      if(L.adj) L={...L, adj:{...L.adj}};                        // the old map keeps its own settings (Ctrl+Z)
      if(L.type==='curb'){ const n={...L, curb:L.curb? {...L.curb} : L.curb, curbs:(L.curbs||[]).map(c=>({...c, pts:c.pts.map(p=>[p[0]-cx,p[1]-cy]), sharp:c.sharp? c.sharp.slice() : c.sharp}))}; delete n._geo; return n; }
      if(L.kind==='lhground' || L.kind==='toeeground' || L.kind==='nwnground'){ const n={...L, ox:(L.ox||0)+cx, oy:(L.oy||0)+cy}; delete n._uid; if(!L._ready) delete n._pend; return n; }
      const n={...L}; delete n._lowCv; delete n._lowK; delete n._uid;
      if(L.mask) n.mask=L.mask.cropped(cx,cy,W,H,ms);
      if(L.type!=='color'){ const T0=L.tex||TEX0; n.tex={...T0, ox:(T0.ox||0)-cx, oy:(T0.oy||0)-cy}; }
      return n; });
    // Lionheart's own polygons and starting points
    if(Array.isArray(m.lhPolys)) nm.lhPolys=m.lhPolys.map(P=>({...P, pts:P.pts? clipPoly(P.pts,cx,cy,W,H) : P.pts})).filter(P=>!P.pts || P.pts.length>=6);
    if(Array.isArray(m.lhSpawns)) nm.lhSpawns=m.lhSpawns.map(S=>({...S, x:S.x-cx, y:S.y-cy})).filter(S=>!Number.isFinite(S.x) || (S.x>=0&&S.y>=0&&S.x<W&&S.y<H));
    // ToEE: where the map's corner is on the game's ground picture · Pool of Radiance: where the rooms' grid starts
    if(m.source && m.source.kind==='toee') nm.source={...m.source, gx0:(+m.source.gx0||0)+cx, gy0:(+m.source.gy0||0)+cy};
    if(m.p2o || m.objects.some(o=>/^PoR2\\/.test(o.path||''))) nm.p2o={x:(m.p2o? +m.p2o.x||0 : 0)-cx, y:(m.p2o? +m.p2o.y||0 : 0)-cy};
    // the area
    if(m.area) nm.area=cropArea(m,nm,m.area,cx,cy,W,H);
    // one step back: the whole map as it was
    deselect(); stop();
    terrUndoPush({kind:'crop', map:m, dx:cx, dy:cy});
    swap(nm,-cx,-cy);
    const [bw,bh]=bgSize({w:W,h:H});
    toast(T(`✂ Recortado: ${bw}×${bh} px en BG`,`✂ Cropped: ${bw}×${bh} px in BG`)+(gone? T(` · ${gone} objetos quedaban fuera`,` · ${gone} objects were outside`) : ''));
    return {w:bw, h:bh, gone};
  }
  function swap(map,dx,dy){
    state.map=map; cam.x+=dx; cam.y+=dy;
    if(typeof TV!=='undefined') TV.clearAll();
    compositeTerrain(); renderTerrList(); if(typeof renderTerrProps==='function') renderTerrProps();
    renderObjList(); if(typeof AREA!=='undefined' && AREA.refresh) AREA.refresh();
    renderMinimap(); updateStatus(); markDirty();
  }
  // undo / redo: the map before / after the cut
  function undoApply(e){ if(F) stop(); deselect(); const inv={kind:'crop', map:state.map, dx:-e.dx, dy:-e.dy}; swap(e.map,e.dx,e.dy); return inv; }
  return { start, stop, apply, undoApply, drawOverlay, why, fit, get frame(){ return F? {...F} : null; }, set frame(f){ if(F){ F=fit(f); info(); markDirty(); } }, BGW, BGH };
})();
if(typeof window!=='undefined') window.CROP=CROP;
