"use strict";
/* GateForge — doors in a NEW area.
   A Lionheart model with an «Open» and a «Closed» state (doors, gates, portcullises… also chests or
   coffins if you want) becomes a BG door:
   · the picture is drawn twice, all doors open and all doors closed; the 64×64 tiles that change
     go to the TIS twice (open = primary tile, closed = alternate tile, as the engine reads them);
   · WED: one door per object with its tiles and its wall polygons in each state (the door's
     silhouette, baseline at its foot);
   · ARE: the door with its outlines (where you click), the search-map cells it blocks when closed
     (the model's footprint, or a band at its foot), the two points where a character stands to
     open it, the cursor, and whether it starts open (the state the object shows in the editor).
   Doors found by the map itself (Lionheart's CDoorAI) or with door / gate / puerta… in their path
   are ticked by default; chests, coffins, switches… with open/closed states can be ticked by hand.
   Planescape: Torment areas (pst/pst.js) bring their own doors: tiles that change in the PST ground
   (open / closed), the WED polygons and the ARE outlines and blocked cells. They are listed and
   exported the same way; their «object» is a stand-in {pstDoor} made here. So are the doors of a map
   made with a Neverwinter Nights tileset ({nwnDoor}, nwn/nwn_doors.js, v16.1). */
const ARDOOR=(()=>{
  const DOORISH=/door|gate|puerta|porton|portcullis|reja|verja|cancela/i;
  const P2=()=> typeof POR2!=='undefined' ? POR2 : null;      // Pool of Radiance doors: 3D models with an «open» animation (por2/por2.js)
  const NW=o=> o && o.nwnDoor && typeof NWNDOOR!=='undefined' ? NWNDOOR : null;
  const baseName=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  const norm=s=>String(s||'').trim().toLowerCase();
  const pick=(list, exact, loose)=> list.find(n=>exact.test(n.trim())) || list.find(n=>loose.test(n));
  function statesOf(o){
    const e=mdlData.get(o.path); if(!e || !e.seqs || !e.seqs.length) return null;
    const st=mdlStates(e).map(i=>e.seqs[i].name);
    const op=pick(st, /^(open|opened|abiert[ao])$/i, /open(?!ing)|abiert/i), cl=pick(st, /^(closed?|cerrad[ao])$/i, /clos(?!ing)|cerrad/i);
    return op && cl && op!==cl ? {open:op, closed:cl} : null;
  }
  /* ---------- Planescape: Torment doors (area.pst.doors, the PST ground layer shows them open / closed) */
  const pstList=m=> (m && !m.ie && m.area && m.area.pst && Array.isArray(m.area.pst.doors)) ? m.area.pst.doors : [];
  const pstLayer=m=> m.terrainLayers.find(L=>L.kind==='ietiles' && L.src==='pst');
  const PSTO=new WeakMap();                                   // map → Map(door id → stand-in object), so the objects stay the same
  function pstObj(m, D){
    let byId=PSTO.get(m); if(!byId){ byId=new Map(); PSTO.set(m,byId); }
    let o=byId.get(D.id);
    if(!o){ const r=D.rect||[0,0,64,64]; o={ id:'pst:'+D.id, path:'PST/'+((m.area.pst&&m.area.pst.res)||'')+'/'+D.id, pstDoor:D.id, x:r[0], y:r[1], w:Math.max(1,r[2]-r[0]), h:Math.max(1,r[3]-r[1]) }; byId.set(D.id,o); }
    return o;
  }
  const pstD=o=> pstList(state.map).find(D=>D.id===o.pstDoor)||null;
  function pstIsOpen(m, D){ const L=pstLayer(m), W=L && L.doors.find(x=>x.name===D.id); return W? !!W.open : !!D.startOpen; }
  function pstSet(o, open){
    const m=state.map, L=pstLayer(m), D=pstD(o); if(!D) return false;
    if(L && IETILES.setDoor(L, D.id, !!open) && typeof TV!=='undefined') TV.dropLayer(L);
    o.seq= open? 'Open' : 'Closed'; return true;
  }
  const polyArea=p=>{ let s=0; for(let i=0;i+1<p.length;i+=2){ const j=(i+2)%p.length; s+=p[i]*p[j+1]-p[j]*p[i+1]; } return Math.abs(s/2); };
  function pstShape(o, which){
    const D=pstD(o), S= D && (which==='open'? D.open : D.closed) || {polys:[], outline:[]};
    const walls=(S.polys||[]).map(p=>{ const hov=(p.flags&4) && p.pts.length>=10;
      return { pts: hov? p.pts.slice(4) : p.pts.slice(), base: hov? p.pts.slice(0,4) : null, flags:p.flags, area:polyArea(p.pts) }; });
    const ol=(S.outline&&S.outline.length>=6)? S.outline : null;
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; const grow=(x,y)=>{ x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y); };
    if(ol) for(let i=0;i+1<ol.length;i+=2) grow(ol[i],ol[i+1]);
    for(const w of walls) for(let i=0;i+1<w.pts.length;i+=2) grow(w.pts[i],w.pts[i+1]);
    if(x1<x0){ const r=D&&D.rect||[o.x,o.y,o.x+o.w,o.y+o.h]; grow(r[0],r[1]); grow(r[2],r[3]); }
    const rect={x:x0, y:y0, w:Math.max(1,x1-x0), h:Math.max(1,y1-y0)};
    return { walls, outline: ol? ol.slice() : [x0,y1, x1,y1, x1,y0, x0,y0], rect, base: y1 };
  }
  // the PST door's blocked cells (16×12 cells of the PST picture) → cells of this map's search grid
  function pstBlocked(o, sh, a, d){
    const D=pstD(o), src=(D && D.impClosed)||[], cells=[], seen=new Set();
    for(let k=0;k+1<src.length;k+=2){ const X=src[k]*16+8, Y=src[k+1]*12+6, gx=Math.floor(X/d.cw), gy=Math.floor(Y/d.ch);
      if(gx<0||gy<0||gx>=a.gw||gy>=a.gh) continue; const i=gy*a.gw+gx; if(!seen.has(i)){ seen.add(i); cells.push(gx,gy); } }
    if(!cells.length && sh && sh.outline.length>=6) AREAAUTO.raster(sh.outline, a.gw, a.gh, d.cw, d.ch, (i,c)=>{ if(c>=4 && !seen.has(i)){ seen.add(i); cells.push(i%a.gw, (i/a.gw)|0); } });
    return cells;
  }

  // candidates: [{o, open, closed, name, isDoor, startOpen}]
  function scan(m){
    m=m||state.map; const out=[];
    for(const D of pstList(m)) out.push({o:pstObj(m,D), open:'Open', closed:'Closed', name:D.name||D.id, isDoor:true, startOpen:pstIsOpen(m,D), pst:true});
    if(typeof NWNDOOR!=='undefined') out.push(...NWNDOOR.list(m));
    for(const o of m.objects){
      if(P2() && P2().isDoor(o)){ if(effVisible(o)) out.push({o, open:'Open', closed:'Closed', name:baseName(o.path), isDoor:true, startOpen:/^open$/i.test(o.seq||''), por2:true}); continue; }   // Pool of Radiance doors
      if(!effVisible(o) || o.edOnly || o.cat==='ed' || !isMdlKey(o.path) || !mdlData.get(o.path) || mdlBroken.has(o.path)) continue;
      const st=statesOf(o); if(!st) continue;
      out.push({o, open:st.open, closed:st.closed, name:baseName(o.path), isDoor: o.door===true || (o.door==null && DOORISH.test(o.path)), startOpen: norm(o.seq)===norm(st.open)});
    }
    return out;
  }
  const isOn=(a,c)=> a && a.doorSel && a.doorSel[c.o.id]!=null ? !!a.doorSel[c.o.id] : c.isDoor;
  function isDoorObj(a, o){ if(o && (o.pstDoor || o.nwnDoor)) return false; if(P2() && P2().isDoor(o)) return !!a && a.doorsOn!==false && isOn(a,{o, isDoor:true});
    if(!a || a.doorsOn===false || !isMdlKey(o.path) || !mdlData.get(o.path)) return false; const st=statesOf(o); if(!st) return false;
    return isOn(a,{o, isDoor: o.door===true || (o.door==null && DOORISH.test(o.path))}); }

  // puts a placed model in another state keeping its entity position (mirroring and moves included)
  function switchTo(o, name){
    if(o && o.pstDoor) return pstSet(o, /^open$/i.test(name));
    if(NW(o)) return NWNDOOR.set(o, /^open$/i.test(name));
    if(P2() && P2().isObj(o)) return P2().setDoorState(o, name);
    const S0=mdlSprite(o.path, o.seq); if(!S0) return false;
    const P=mdlEntityPos(o,S0), sx=o.w/S0.mw, sy=o.h/S0.mh;
    const S=mdlSprite(o.path, name); if(!S) return false;
    o.seq=name; o.w=Math.max(1,Math.round(S.mw*sx)); o.h=Math.max(1,Math.round(S.mh*sy));
    const hx= o.flipH ? S.mw+(S.main.posX||0) : -(S.main.posX||0);
    o.x=Math.round(P.x-hx*sx); o.y=Math.round(P.y+(S.main.posY||0)*sy-(o.rh||0));
    const e=mdlData.get(o.path); if(o.sortY!=null) o.sortY=P.y+(e&&e.sortY||0)+(S.seq&&S.seq.sortY||0);
    return true;
  }
  // every door in one state; returns the function that puts everything back
  function setState(list, which){
    const keep=list.map(c=>({o:c.o, k:{x:c.o.x, y:c.o.y, w:c.o.w, h:c.o.h, seq:c.o.seq, sortY:c.o.sortY}, pst: c.o.pstDoor? pstIsOpen(state.map, pstD(c.o)||{id:c.o.pstDoor}) : null}));
    for(const c of list) if(NW(c.o)) NWNDOOR.put(c.o, which); else switchTo(c.o, c[which]);
    return ()=>{ for(const {o,k,pst} of keep){ if(NW(o)){ NWNDOOR.put(o,'keep'); o.seq=k.seq; } else if(o.pstDoor) pstSet(o, pst); else Object.assign(o,k); } };
  }
  // shape of a door in its current state (map px): wall polygons, click outline, drawn rect
  function shape(o, objWalls){
    if(o && o.pstDoor) return pstShape(o, /^open$/i.test(o.seq||'') ? 'open' : 'closed');
    if(NW(o)) return NWNDOOR.shape(o, /^open$/i.test(o.seq||'') ? 'open' : 'closed');
    const W= P2() && P2().isObj(o) ? P2().objWalls(o) : objWalls(o), R=mdlDrawRect(o), big=W.slice().sort((a,b)=>(b.area||0)-(a.area||0))[0];
    return { walls:W, outline: big? big.pts : [R.x,R.y+R.h, R.x+R.w,R.y+R.h, R.x+R.w,R.y, R.x,R.y], rect:R, base: big? big.base[1] : R.y+R.h };
  }
  // search-map cells the closed door blocks: its footprint, else a band at its foot → [cx,cy,…]
  function blocked(o, sh, a, d){
    if(o && o.pstDoor) return pstBlocked(o, sh, a, d);
    if(NW(o)) return NWNDOOR.blocked(o, sh, a, d);
    const cells=[], seen=new Set(), add=i=>{ if(!seen.has(i)){ seen.add(i); cells.push(i%a.gw, (i/a.gw)|0); } };
    const fp= P2() && P2().isObj(o) ? P2().footprint(o) : mdlFootprint(o);
    if(fp) AREAAUTO.raster(fp, a.gw, a.gh, d.cw, d.ch, (i,c)=>{ if(c>=4) add(i); });
    if(!cells.length){ const R=sh.rect, b=sh.base;
      AREAAUTO.raster([R.x,b-d.ch*1.5, R.x+R.w,b-d.ch*1.5, R.x+R.w,b, R.x,b], a.gw, a.gh, d.cw, d.ch, (i,c)=>{ if(c>=4) add(i); }); }
    return cells;
  }
  return { scan, isOn, isDoorObj, statesOf, switchTo, setState, shape, blocked };
})();
if(typeof window!=='undefined') window.ARDOOR=ARDOOR;
