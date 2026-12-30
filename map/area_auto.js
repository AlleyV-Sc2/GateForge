"use strict";
/* GateForge — automatic search map (SR) for a NEW area.
   Every cell of the BG grid (16×12 BG px) gets a material, which also decides the footstep sound:
   1. the ground under its centre: the Lionheart ground texture there (plasma selector → texture
      name), or the top painted terrain layer; the name says the material (grass, stone, wood,
      dirt, water…; stone echoes in dungeons / indoor areas); unknown names → the area's default;
   2. Lionheart ground polygons drawn over it (water, floors): ≥ half the cell;
   3. what blocks walking: every collideable object's footprint (the model's own POLY2D, placed,
      scaled and mirrored like the object) and the map's collideable polygons (CFreeRangePoly:
      walls, cliffs, buildings) — a quarter of the cell is enough. Tall things (≥ 100 BG px)
      block sight too (0 Obstacle); low ones don't (8 Obstacle, see-through).
   Cells outside the map are obstacles. Heights (HT) are not touched: Lionheart maps have none
   ("Elevations" are texture selectors, see terrain/lh_ground.js). */
const AREAAUTO=(()=>{
  const OBST=0, OBST_SEE=8, WATER=6, DEEP=12;
  const B='(^|[^a-z])', E='([^a-z]|$)';
  // [test, outdoor material, indoor / dungeon material] — first match wins (Spanish names too)
  const RULES=[
    [new RegExp('^\\s*(\\d+\\s*)?(black|negro|void|vacio)\\s*$','i'), OBST, OBST],
    [new RegExp(B+'(abyss|chasm|abismo|sima)'+E,'i'), OBST, OBST],
    [new RegExp('lava|magma|deep ?water|ocean|oceano|agua profunda|'+B+'(sea|mar)'+E,'i'), DEEP, DEEP],
    [new RegExp('water|agua|river|'+B+'rio'+E+'|lake|lago|pond|estanque|swamp|marsh|pantano|puddle|charco|stream|arroyo|fountain|fuente','i'), WATER, WATER],
    [/wood|madera|plank|tabl|board|deck|timber|bridge|puente|parquet|tarima/i, 2, 2],
    [/stone|piedra|rock|roca|cobble|adoqu|brick|ladrill|tile|baldosa|marble|marmol|floor|suelo|pave|street|calle|flag|slab|losa|granite|granito|crypt|cripta|dungeon|mazmorra|cave|cueva|concrete|stair|escaler/i, 7, 4],
    [/grass|hierba|cesped|meadow|prado|leaf|leaves|hoja|moss|musgo|forest|bosque|weed|bush|arbust|field|campo|garden|jardin/i, 5, 5],
    [/sand|arena|dirt|tierra|mud|barro|earth|soil|gravel|grava|dust|polvo|path|sender|road|camino|ground|grnd|snow|nieve|ice|hielo|ash|ceniza|beach|playa/i, 1, 1],
  ];
  // material from a texture name or path (-1 = unknown); the file name first, then its folders
  function matOf(name, indoor){
    const full=String(name||'').normalize('NFD').replace(/[̀-ͯ]/g,''), base=full.split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i,'');
    for(const s of [base, full]) for(const [re,o,i] of RULES) if(re.test(s)) return indoor? i : o;
    return -1;
  }
  const keyName=k=>{ const f=state.files&&state.files.get(k); return f&&f.name || String(k||''); };

  // polygon coverage per cell: 4×4 samples, scanlines; cb(cell index, samples inside 1..16)
  function raster(pts, gw, gh, cw, ch, cb){
    const SUB=4, sw=cw/SUB, sh=ch/SUB, n=pts.length>>1; if(n<3) return;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(let i=0;i<n;i++){ const x=pts[i*2], y=pts[i*2+1]; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
    const cx0=Math.max(0,Math.floor(x0/cw)), cx1=Math.min(gw-1,Math.floor(x1/cw)), cy0=Math.max(0,Math.floor(y0/ch)), cy1=Math.min(gh-1,Math.floor(y1/ch));
    if(cx0>cx1 || cy0>cy1) return;
    const W=cx1-cx0+1, cnt=new Uint8Array(W*(cy1-cy0+1)), xs=[];
    for(let sy=cy0*SUB; sy<(cy1+1)*SUB; sy++){
      const y=(sy+0.5)*sh; xs.length=0;
      for(let i=0,j=n-1;i<n;j=i++){ const yi=pts[i*2+1], yj=pts[j*2+1]; if((yi>y)!==(yj>y)) xs.push(pts[i*2]+(y-yi)*(pts[j*2]-pts[i*2])/(yj-yi)); }
      if(xs.length<2) continue;
      xs.sort((a,b)=>a-b);
      const row=((sy/SUB)|0)-cy0;
      for(let k=0;k+1<xs.length;k+=2){
        const a=Math.max(Math.ceil(xs[k]/sw-0.5), cx0*SUB), b=Math.min(Math.floor(xs[k+1]/sw-0.5), (cx1+1)*SUB-1);
        for(let sx=a; sx<=b; sx++) cnt[row*W+((sx/SUB)|0)-cx0]++;
      }
    }
    for(let r=0;r<=cy1-cy0;r++) for(let c=0;c<W;c++){ const v=cnt[r*W+c]; if(v) cb((cy0+r)*gw+cx0+c, v); }
  }

  // what blocks walking: [{pts, mat, kind:'obj'|'poly', o?}]
  function blockers(m, s){
    const out=[];
    for(const o of m.objects){
      if(typeof TOEE!=='undefined' && TOEE.isObj(o)){                 // ToEE model on another map: its shape at knee height
        const P=TOEE.parsePath(o.path), pts=effVisible(o) && P && !P.nb && TOEE.footprint(o);
        if(pts && pts.length>=3) out.push({pts:pts.flat(), mat: o.h*s>=100? OBST : OBST_SEE, kind:'obj', o});
        continue; }
      if(typeof NWN2!=='undefined' && NWN2.isObj(o)){                 // NWN2's renders: the plan worked out from their 8 pictures (nwn2/nwn2_foot.js)
        const L=effVisible(o) && !o.ground && o.coll!==false && NWN2FOOT.of(o), P=L && L.length && NWN2FOOT.plan(o); if(!P) continue;
        const d=NWN2.S.dims.get(o.path), tall=P.tall*(d? o.w/d[0] : 1)*s; L.forEach((pts,k)=>out.push({pts, mat: tall>=100? OBST : OBST_SEE, kind:'obj', o:k?null:o}));
        continue; }
      if(!effVisible(o) || o.edOnly || o.ground || o.cat==='ed' || o.cat==='fx' || !isMdlKey(o.path)) continue;
      if(o.coll===false) continue;                                   // the map says it doesn't collide
      if(typeof ARDOOR!=='undefined' && ARDOOR.isDoorObj(m.area, o)) continue;   // BG doors block their cells themselves (only while closed)
      const pts=mdlFootprint(o); if(!pts) continue;                  // no footprint in the model
      out.push({pts, mat: o.h*s>=100? OBST : OBST_SEE, kind:'obj', o});            // drawn height in BG px
    }
    for(const P of m.lhPolys||[]) if(P.coll && P.pts && P.pts.length>=6) out.push({pts:P.pts, mat:OBST, kind:'poly', name:P.name});
    return out;
  }

  // the whole search map → {sr, stats}
  function searchMap(m, a, d){
    const gw=a.gw, gh=a.gh, cw=d.cw, ch=d.ch, W=mapPxW(m), H=mapPxH(m), indoor= !!(a.flags.dungeon || !a.flags.outdoor);
    const def= a.srDefault!=null ? a.srDefault : 5, sr=new Uint8Array(gw*gh).fill(def);
    const LHL=m.terrainLayers.filter(L=>L.kind==='lhground' && L.visible!==false);
    const PL=m.terrainLayers.filter(L=>L.kind!=='lhground' && L.kind!=='ietiles' && L.visible!==false && L.texKey).reverse();   // top first
    // a colour layer over the objects: what it covers in (nearly) black is outside, nobody goes there
    const CL=m.terrainLayers.filter(L=>isOver(L) && L.type==='color' && L.visible!==false && (L.opacity??1)>0.5 && /^#[0-2][0-9a-f][0-2][0-9a-f][0-2][0-9a-f]$/i.test(L.color||''));
    const texMat=new Map(), mt=(name)=>{ let v=texMat.get(name); if(v===undefined){ v=matOf(name,indoor); texMat.set(name,v); } return v; };
    const stats={known:0, unknown:0, objs:0, polys:0, groundPolys:0, outside:0};
    // 1) ground under each cell centre
    for(let cy=0;cy<gh;cy++) for(let cx=0;cx<gw;cx++){
      const i=cy*gw+cx, wx=(cx+0.5)*cw, wy=(cy+0.5)*ch;
      if(wx>=W || wy>=H){ sr[i]=OBST; stats.outside++; continue; }
      let v=-1;
      for(const L of PL){ const mk=L.mask; const al= mk? mk.get(Math.floor(wx*mk.s), Math.floor(wy*mk.s)) : 255;
        if(al>=128){ v=mt(keyName(L.texKey)); break; } }
      for(const L of CL) if(L.mask.get(Math.floor(wx*L.mask.s), Math.floor(wy*L.mask.s))>=128){ v=OBST; break; }
      if(v<0) for(const L of LHL){ const T=LHG.texAt(L,wx+(L.ox||0),wy+(L.oy||0)); /* a map cut by «Recortar»: the ground from (ox, oy) */ const k= T.hi>=0 && T.a>=128 ? T.hi : T.lo; if(k>=0){ v=mt(L.texNames[k]||''); } if(v>=0) break; }
      if(v>=0){ sr[i]=v; stats.known++; } else stats.unknown++;
    }
    // 2) Lionheart ground polygons (water, floors…), in drawing order
    for(const L of LHL) for(const P of L.polys||[]){
      if(P.visible===false || !P.pts) continue;
      let v= P.type==='Black' ? OBST : /^(Shadow|Trans )/.test(P.type) ? -1 : mt(P.texName||'');
      if(v<0 && P.type==='Warped') v=WATER;                              // warped polygons are water surfaces
      if(v<0) continue;
      stats.groundPolys++;
      const pts= L.ox||L.oy ? P.pts.map((q,j)=>j%2? q-(L.oy||0) : q-(L.ox||0)) : P.pts;
      raster(pts, gw, gh, cw, ch, (i,c)=>{ if(c>=8 && (i%gw+0.5)*cw<W && ((i/gw|0)+0.5)*ch<H) sr[i]=v; });
    }
    // 3) obstacles
    for(const b of blockers(m, d.s)){
      let hit=false;
      raster(b.pts, gw, gh, cw, ch, (i,c)=>{ if(c>=4){ if(!(b.mat===OBST_SEE && sr[i]===OBST)) sr[i]=b.mat; hit=true; } });
      if(hit){ if(b.kind==='obj') stats.objs++; else stats.polys++; }
    }
    let walk=0; for(let i=0;i<sr.length;i++) if(![0,8,10,12,13].includes(sr[i])) walk++;
    stats.walk=walk/sr.length;
    return {sr, stats};
  }
  return { matOf, raster, blockers, searchMap, RULES };
})();
if(typeof window!=='undefined') window.AREAAUTO=AREAAUTO;
