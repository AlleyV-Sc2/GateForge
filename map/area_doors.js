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
   are ticked by default; chests, coffins, switches… with open/closed states can be ticked by hand. */
const ARDOOR=(()=>{
  const DOORISH=/door|gate|puerta|porton|portcullis|reja|verja|cancela/i;
  const P2=()=> typeof POR2!=='undefined' ? POR2 : null;      // Pool of Radiance doors: 3D models with an «open» animation (por2/por2.js)
  const baseName=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  const norm=s=>String(s||'').trim().toLowerCase();
  const pick=(list, exact, loose)=> list.find(n=>exact.test(n.trim())) || list.find(n=>loose.test(n));
  function statesOf(o){
    const e=mdlData.get(o.path); if(!e || !e.seqs || !e.seqs.length) return null;
    const st=mdlStates(e).map(i=>e.seqs[i].name);
    const op=pick(st, /^(open|opened|abiert[ao])$/i, /open(?!ing)|abiert/i), cl=pick(st, /^(closed?|cerrad[ao])$/i, /clos(?!ing)|cerrad/i);
    return op && cl && op!==cl ? {open:op, closed:cl} : null;
  }
  // candidates: [{o, open, closed, name, isDoor, startOpen}]
  function scan(m){
    m=m||state.map; const out=[];
    for(const o of m.objects){
      if(P2() && P2().isDoor(o)){ if(effVisible(o)) out.push({o, open:'Open', closed:'Closed', name:baseName(o.path), isDoor:true, startOpen:/^open$/i.test(o.seq||''), por2:true}); continue; }   // Pool of Radiance doors
      if(!effVisible(o) || o.edOnly || o.cat==='ed' || !isMdlKey(o.path) || !mdlData.get(o.path) || mdlBroken.has(o.path)) continue;
      const st=statesOf(o); if(!st) continue;
      out.push({o, open:st.open, closed:st.closed, name:baseName(o.path), isDoor: o.door===true || (o.door==null && DOORISH.test(o.path)), startOpen: norm(o.seq)===norm(st.open)});
    }
    return out;
  }
  const isOn=(a,c)=> a && a.doorSel && a.doorSel[c.o.id]!=null ? !!a.doorSel[c.o.id] : c.isDoor;
  function isDoorObj(a, o){ if(P2() && P2().isDoor(o)) return !!a && a.doorsOn!==false && isOn(a,{o, isDoor:true});
    if(!a || a.doorsOn===false || !isMdlKey(o.path) || !mdlData.get(o.path)) return false; const st=statesOf(o); if(!st) return false;
    return isOn(a,{o, isDoor: o.door===true || (o.door==null && DOORISH.test(o.path))}); }

  // puts a placed model in another state keeping its entity position (mirroring and moves included)
  function switchTo(o, name){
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
    const keep=list.map(c=>({o:c.o, k:{x:c.o.x, y:c.o.y, w:c.o.w, h:c.o.h, seq:c.o.seq, sortY:c.o.sortY}}));
    for(const c of list) switchTo(c.o, c[which]);
    return ()=>{ for(const {o,k} of keep) Object.assign(o,k); };
  }
  // shape of a door in its current state (map px): wall polygons, click outline, drawn rect
  function shape(o, objWalls){
    const W= P2() && P2().isObj(o) ? P2().objWalls(o) : objWalls(o), R=mdlDrawRect(o), big=W.slice().sort((a,b)=>(b.area||0)-(a.area||0))[0];
    return { walls:W, outline: big? big.pts : [R.x,R.y+R.h, R.x+R.w,R.y+R.h, R.x+R.w,R.y, R.x,R.y], rect:R, base: big? big.base[1] : R.y+R.h };
  }
  // search-map cells the closed door blocks: its footprint, else a band at its foot → [cx,cy,…]
  function blocked(o, sh, a, d){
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
