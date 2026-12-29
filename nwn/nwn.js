"use strict";
/* ============================================================ NEVERWINTER NIGHTS: ENHANCED EDITION → 2D MAPS
   The game folder is read as it is (nwn/nwn_res.js: its keys and BIFs, the campaigns data/nwm, the premium modules
   data/mod, their haks, ovr and the texts of lang/<language>). 👁 dialog: pick a module and one of its areas, see a
   small picture, choose the options and:
   · «Abrir como mapa nuevo»: a new map whose ground is the area drawn with the BG camera (terrain layer kind
     'nwnground'): orthographic, 48.6°, 40 px per metre (BG size, like the NWN2 renders), sun from the upper left with
     shadows (nwn/nwn_scene.js + nwn/nwn_render.js). The picture is drawn again from the game when the map is opened
     (the map file keeps only which area and which options), so the NWN folder must be loaded to see it.
   · «Guardar PNG»: the same picture as a file.
   · ⚙️ Automático (and when the area is opened): from the game's walk meshes and the drawing itself —
     search map (the surface under each spot, surfacemat.2da → the 16 BG materials), light map (sun and shadow
     where a character stands), walls (where the picture is nearer the camera than the floor behind it, with the
     baseline at the foot of what covers), exits (transition triggers and doors), entrances (the waypoints and doors
     that transitions of the module lead to) and map notes. Doors stay drawn closed in the picture. */
const NWN1=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const OPT_KEY='gf.nwnopt', OPT_DEF={ppm:40, shadows:true, obj:true, lowWalls:true, northTop:false, auto:true, style:'', yaw:0};   // yaw: 45 seen from its corner, as BG's areas (v14.3); 0 straight on
  const SE=Math.sin(48.6*Math.PI/180), CE=Math.cos(48.6*Math.PI/180), U32=0xFFFFFFFF;
  const opts=()=>{ try{ return {...OPT_DEF, ...JSON.parse(localStorage.getItem(OPT_KEY)||'{}')}; }catch(_e){ return {...OPT_DEF}; } };
  const saveOpts=o=>{ try{ localStorage.setItem(OPT_KEY, JSON.stringify(o)); }catch(_e){} };
  let R=null, ready=false, modNames=new Map(), areaCache=new Map(), queue=Promise.resolve(), curMod=null;
  const EL=48.6*Math.PI/180;

  /* ---------- the game folder: only what is needed is kept (keys, BIFs, modules, haks, override, texts) */
  const KEEP=/(^|\/)(data\/[^\/]+\.(key|bif)|data\/(nwm|mod|hk)\/[^\/]+\.(nwm|mod|hak)|ovr\/[^\/]+\.[a-z0-9]{3}|lang\/[a-z]{2}\/data\/dialog\.tlk)$/i;
  const keep=p=>KEEP.test(String(p).replace(/\\/g,'/'));
  /* ---------- the user's folder (v12.6): Documents/Neverwinter Nights — the modules of the Aurora Toolset (.mod, or a
     module kept as a folder, like the toolset's temp0), haks, override, development, the modules' own TLK */
  const KEEPU=/(^|\/)(modules\/[^\/]+\.mod|modules\/[^\/]+\/[^\/]+\.[a-z0-9]{3,4}|hak\/[^\/]+\.hak|override\/.+\.[a-z0-9]{3,4}|development\/[^\/]+\.[a-z0-9]{3,4}|tlk\/[^\/]+\.tlk)$/i;
  const keepUser=p=>KEEPU.test(String(p).replace(/\\/g,'/'));
  let userFiles=null, userInfo=null;
  async function loadUser(fileList){
    const files=[...fileList].filter(f=>keepUser(f.webkitRelativePath||f.name));
    if(!files.length){ toast(T('⚠ Ahí no veo módulos, haks ni override: elige tu carpeta de Neverwinter Nights (en Documentos)','⚠ No modules, haks or override there: pick your Neverwinter Nights folder (in Documents)'),true); return; }
    userFiles=files.map(f=>({path:f.webkitRelativePath||f.name, file:f})); userInfo=null;
    if(!R){ toast(T('👁 Tu carpeta de NWN, lista: se usará al cargar el juego','👁 Your NWN folder is ready: it will be used when the game loads')); return; }
    await attachUser();
  }
  async function attachUser(){
    if(!R || !userFiles) return;
    try{ userInfo=await R.addUser(userFiles.map(x=>({path:x.path, src:R.fileSrc(x.file)})));
      modNames=new Map(); areaCache=new Map(); curMod=null;
      toast(T(`👁 Tu carpeta de NWN: ${userInfo.modules} módulos tuyos · ${userInfo.haks} haks · ${userInfo.override+userInfo.development} archivos sueltos`,
              `👁 Your NWN folder: ${userInfo.modules} modules of yours · ${userInfo.haks} haks · ${userInfo.override+userInfo.development} loose files`));
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return; }
    if(typeof NWNI!=='undefined' && NWNI.ready) try{ await NWNI.catalog(); if(typeof NWNP!=='undefined') await NWNP.catalog(); }catch(e){ console.error(e); }
    for(const L of (state.map.terrainLayers||[])) if(L.kind==='nwnground' && L.user && !L._ready){ L._warned=false; NWN_ensure(L); }
    const md=$('mdlToolModal'); if(md && md.classList.contains('show') && $('nwBody')) dialog();
  }
  const isUser=m=>!!m && (m.kind==='user' || m.kind==='userdir');
  const userMod=file=>isUser(modules().find(m=>m.file===file));
  async function load(fileList){
    const files=[...fileList].filter(f=>keep(f.webkitRelativePath||f.name));
    if(!files.some(f=>/(^|\/)data\/nwn_base\.key$/i.test(f.webkitRelativePath||f.name))){
      toast(T('⚠ No encuentro data/nwn_base.key: elige la carpeta de Neverwinter Nights: Enhanced Edition (la que tiene data, lang y ovr)','⚠ No data/nwn_base.key found: pick the Neverwinter Nights: Enhanced Edition folder (the one with data, lang and ovr)'),true); return; }
    toast(T('👁 Leyendo Neverwinter Nights…','👁 Reading Neverwinter Nights…'));
    try{
      const r=NWNResources();
      const info=await r.load(files.map(f=>({path:f.webkitRelativePath||f.name, src:r.fileSrc(f)})), {lang: state.lang==='en'? 'en' : 'es'});
      R=r; ready=true; modNames=new Map(); areaCache=new Map(); curMod=null;
      toast(T(`👁 Neverwinter Nights: ${info.modules} módulos listos`,`👁 Neverwinter Nights: ${info.modules} modules ready`));
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return; }
    if(userFiles) await attachUser();                      // the user's folder came first: join it now
    for(const L of (state.map.terrainLayers||[])) if(L.kind==='nwnground' && !L._ready){ L._warned=false; NWN_ensure(L); }
    const md=$('mdlToolModal'); if(md && md.classList.contains('show') && $('nwBody')) dialog();
  }

  /* ---------- modules and areas */
  const modules=()=> R? R.modules : [];
  async function modName(m){
    if(modNames.has(m.file)) return modNames.get(m.file);
    let n=m.file;
    try{ let d=null;
      if(m.kind==='userdir'){ const src=m.files.get('module.'+NWNF.TYPE_ID.ifo); if(src) d=await src.read(0,src.size); }
      else { const list=await NWNF.erfIndex(m.src), e=list.find(x=>x.name==='module' && x.type===NWNF.TYPE_ID.ifo); if(e) d=await m.src.read(e.off,e.size); }
      if(d){ const ifo=NWNF.parseGff(d); n=R.name(ifo.Mod_Name)||m.file; } }catch(_e){}
    modNames.set(m.file,n); return n;
  }
  // one job at a time (opening a module changes where resources come from)
  const job=fn=>{ const p=queue.then(fn,fn); queue=p.catch(()=>{}); return p; };
  async function useModule(file){
    if(curMod===file && R.module) return R.module;
    const i=modules().findIndex(m=>m.file.toLowerCase()===String(file).toLowerCase());
    if(i<0) throw new Error(T(`El módulo ${file} no está en esta carpeta de Neverwinter Nights`,`Module ${file} is not in this Neverwinter Nights folder`));
    const mod=await R.openModule(i); curMod=file; return mod;
  }
  function areas(file){
    if(areaCache.has(file)) return areaCache.get(file);
    const p=job(async()=>{ await useModule(file); return R.areas(); });
    areaCache.set(file,p); p.catch(()=>areaCache.delete(file)); return p;
  }
  // the size of the picture for an area: width = W·10 m, height = H·10 m seen at 48.6°
  // the view chosen for each kind of area: interiors from the corner and exteriors straight on (they are square: from the corner their picture has black corners), unless changed
  const yawFor=(o,flags)=>{ const v=o[(flags&1)? 'viewIn' : 'viewOut']; return v===45 || v===0? v : (flags&1)? 45 : 0; };
  const sizeOf=(a,ppm,yaw)=> yaw? {w:Math.round((a.w+a.h)*10*Math.SQRT1_2*ppm), h:Math.round((a.w+a.h)*10*Math.SQRT1_2*Math.sin(EL)*ppm)} : {w:Math.round(a.w*10*ppm), h:Math.round(a.h*10*Math.sin(EL)*ppm)};

  // the tiles of an area: {set, W, H, t:[[tile, turn, level]…]} (nwn_builder.js opens them to be changed)
  const areaTiles=(file, res)=>job(async()=>{ await useModule(file); const are=await R.gff(res,'are'); return are && {set:String(are.Tileset).toLowerCase(), W:are.Width, H:are.Height, t:(are.Tile_List||[]).map(t=>[t.Tile_ID, t.Tile_Orientation||0, t.Tile_Height||0])}; });
  /* ---------- drawing an area */
  function render(file, res, o, extra){
    o={...OPT_DEF, ...(o||{})};
    return job(async()=>{
      await useModule(file);
      const sc=await NWNSCENE.build(R, res, {placeables:o.obj, doors:o.obj, hideFade: o.lowWalls? null : false, yaw:o.yaw});
      const st= o.style && typeof NWNSTYLE!=='undefined'? NWNSTYLE.get(o.style) : null;    // a texture style (v12.5)
      if(extra && extra.join) await extra.join(sc);
      const r=await NWNRENDER.render(sc, R, {ppm:o.ppm, shadows:o.shadows, northTop:o.northTop || !!o.yaw, back:o.yaw && sc.interior? 'black' : '', ...(st? {tex:n=>NWNSTYLE.tex(R,n,st)} : {}), ...(extra||{})});
      r.scene=sc; return r;
    });
  }

  /* ---------- ⚙️ automatic: search map, light map, walls, exits, entrances, notes */
  // surfacemat.2da → BG search map: 0 obstacle · 1 sand · 2 wood · 4 stone (echo) · 5 grass · 6 water · 7 stone ·
  // 8 obstacle you can see over · 9 wood 2 · 11 water 2 · 12 deep water · 15 grass 2
  const SRMAP={0:0, 1:1, 2:0, 3:5, 4:7, 5:2, 6:6, 7:8, 8:8, 9:9, 10:7, 11:6, 12:11, 13:11, 14:15, 15:0, 16:0, 17:12, 18:7, 19:15, 20:1, 21:7, 22:4, 30:7};
  let SMAT=null; const BLOCK=new Set([0,8,10,12,13]);
  async function srTable(){ if(SMAT) return SMAT; SMAT=new Uint8Array(256).fill(8);
    const t=await R.twoda('surfacemat'); if(t) t.rows.forEach((r,i)=>{ if(i<256) SMAT[i]= r && r.walk==='1'? 7 : 8; });
    for(const k in SRMAP) SMAT[k]=SRMAP[k]; return SMAT; }
  // the tags transitions of a module lead to (their waypoints and doors are the entrances)
  const targets=new Map();
  async function moduleTargets(file){
    if(targets.has(file)) return targets.get(file);
    const out=new Set();
    for(const a of await R.areas()){ const g=await R.gff(a.res,'git'); if(!g) continue;
      for(const t of (g.TriggerList||[])) if(t.LinkedTo) out.add(String(t.LinkedTo).toLowerCase());
      for(const d of (g['Door List']||[])) if(d.LinkedTo) out.add(String(d.LinkedTo).toLowerCase()); }
    targets.set(file,out); return out;
  }
  const nm=(s,n)=>String(s||'').replace(/[^\x20-\x7E]/g,'').trim().slice(0,n||32);
  function recs(a){
    if(!a.recs) a.recs={ isNew:true, res:'', name:'', wed:'', header:{flags:0, north:'', northFlags:0, east:'', eastFlags:0, south:'', southFlags:0, west:'', westFlags:0, restDay:'', restNight:'', fog:0, wind:0},
      songs:null, rest:null, variables:[], tiled:[], actors:[], triggers:[], infos:[], containers:[], doors:[], anims:[], ambients:[], spawns:[], notes:[], traps:[], explored:'', wedDoors:[], wedOverlays:null };
    if(!Array.isArray(a.recs.notes)) a.recs.notes=[]; return a.recs;
  }
  // walls: a spot is a wall where the picture is nearer the camera than the floor at that spot, and someone can
  // stand on that floor (a street behind a roof, the ground behind a fence); deep water and the inside of
  // buildings are left out: nobody stands there. Out: the polygons and the floor's height grid
  function wallsOf(G, sc, ppm, top, tab, fx0){
    fx0=fx0||0;
    const W=sc.W*10, H=sc.H*10, HC=0.5, hw=Math.ceil(W/HC)+1, hh=Math.ceil(H/HC)+1, zlo=new Float32Array(hw*hh).fill(NaN), zhi=new Float32Array(hw*hh).fill(NaN), hsr=new Uint8Array(hw*hh);
    const P=sc.walk.P, WM=sc.walk.M;
    for(let f=0;f<P.length;f+=9){ const ax=P[f],ay=P[f+1],az=P[f+2],bx=P[f+3],by=P[f+4],bz=P[f+5],cx=P[f+6],cy=P[f+7],cz=P[f+8];
      const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy); if(Math.abs(den)<1e-9) continue;
      const i0=Math.max(0,Math.floor(Math.min(ax,bx,cx)/HC)), i1=Math.min(hw-1,Math.ceil(Math.max(ax,bx,cx)/HC)), j0=Math.max(0,Math.floor(Math.min(ay,by,cy)/HC)), j1=Math.min(hh-1,Math.ceil(Math.max(ay,by,cy)/HC));
      for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++){ const px=i*HC, py=j*HC;
        const l0=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/den, l1=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/den, l2=1-l0-l1;
        if(l0<-0.02||l1<-0.02||l2<-0.02) continue;
        const z=l0*az+l1*bz+l2*cz, k=j*hw+i; if(!(z>=zlo[k])) zlo[k]= isNaN(zlo[k])? z : Math.min(zlo[k],z);
        if(!(z<=zhi[k])){ zhi[k]= isNaN(zhi[k])? z : Math.max(zhi[k],z); hsr[k]=tab[WM[f/9]]; } } }
    const span=G.d1-G.d0, thr=Math.round(0.6/span*65535), occ=new Uint8Array(G.gw*G.gh), F=new Float32Array(G.gw*G.gh);
    for(let gy=0;gy<G.gh;gy++) for(let gx=0;gx<G.gw;gx++){ const k=gy*G.gw+gx;
      if(!G.mat[k] || BLOCK.has(tab[G.mat[k]-1]) || G.dv[k]===65535 || G.dv[k]>=G.dw[k]-thr) continue;
      occ[k]=1;
      const px=(gx+0.5)*G.cell, py=(gy+0.5)*G.cell, A=top-py/ppm, D=G.d0+G.dv[k]/65535*span, y=SE*A+CE*D, z=CE*A-SE*D, x=px/ppm+fx0;
      const hk=Math.max(0,Math.min(hh-1,Math.round(y/HC)))*hw+Math.max(0,Math.min(hw-1,Math.round(x/HC)));
      let zg= zhi[hk]<=z+0.3? zhi[hk] : zlo[hk]; if(isNaN(zg)) zg=z;
      F[k]=Math.max(py,(top-SE*y-CE*zg)*ppm); }
    return { WP:POR2AUTO.wallPolys({G:occ, F, gw:G.gw, gh:G.gh, CELL:G.cell}, 32), zhi, hsr, hw, hh, HC };
  }
  // r: a render made with {grid}; writes into the open map's area
  async function apply(m, r, file){
    const G=r.grid, sc=r.scene, ppm=r.ppm, top=r.top, tab=await srTable();
    if(!G) throw new Error(T('Esta área no tiene suelo para andar','This area has no walking floor'));
    // everything that has to be read first, so the area changes all at once
    let tg=null; if(r.own) tg=new Set((sc.git['Door List']||[]).map(d=>String(d.Tag||'').toLowerCase()).filter(Boolean)); else try{ tg=await moduleTargets(curMod); }catch(e){ console.warn('nwn targets',e); tg=new Set(); }
    if(state.map!==m) return null;
    const a=AREA.A(), d=AREA.dims();
    // a map cut by «Recortar»: its picture starts (OX, OY) px into the area's picture
    const NL=m.terrainLayers.find(x=>x.kind==='nwnground'), OX=NL&&NL.ox||0, OY=NL&&NL.oy||0;
    const out={walk:0, walls:0, exits:0, entr:0, notes:0};
    // --- search map and light map: each BG cell takes the grid cells inside it
    const L=r.light, flat=Math.SQRT1_2, sr=a.sr, lm=a.lm, cnt=new Uint16Array(16);
    for(let sy=0;sy<a.gh;sy++) for(let sx=0;sx<a.gw;sx++){
      const gx0=Math.floor((sx*d.cw+OX)/G.cell), gx1=Math.max(gx0+1,Math.floor(((sx+1)*d.cw+OX)/G.cell)), gy0=Math.floor((sy*d.ch+OY)/G.cell), gy1=Math.max(gy0+1,Math.floor(((sy+1)*d.ch+OY)/G.cell));
      cnt.fill(0); let lit=0, n=0;
      for(let gy=gy0;gy<gy1&&gy<G.gh;gy++) for(let gx=gx0;gx<gx1&&gx<G.gw;gx++){ const k=gy*G.gw+gx, mt=G.mat[k]; if(!mt) continue; cnt[tab[mt-1]]++; lit+=G.lit[k]; n++; }
      const i=sy*a.gw+sx;
      if(!n){ sr[i]=0; continue; }
      let best=0; for(let v=1;v<16;v++) if(cnt[v]>cnt[best]) best=v;
      sr[i]=best; if(!BLOCK.has(best)) out.walk++;
      const v=lit/n/255;
      for(let c=0;c<3;c++) lm[i*3+c]=Math.round(255*Math.min(1,(L.amb[c]+L.dif[c]*v)/(L.amb[c]+L.dif[c]*flat)));
    }
    // --- walls
    const {WP, zhi, hsr, hw, hh, HC}=wallsOf(G, sc, ppm, top, tab, r.fx0), Hm=mapPxH(m)-1, cy=v=>Math.max(0,Math.min(Hm,v));
    const Wm=mapPxW(m), WPin=WP.map(w=>({...w, pts:w.pts.map((v,i)=>i%2? v-OY : v-OX), base:[w.base[0]-OX,w.base[1]-OY,w.base[2]-OX,w.base[3]-OY]}))
      .filter(w=>{ let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity; for(let i=0;i<w.pts.length;i+=2){ x0=Math.min(x0,w.pts[i]); x1=Math.max(x1,w.pts[i]); y0=Math.min(y0,w.pts[i+1]); y1=Math.max(y1,w.pts[i+1]); } return x1>0 && y1>0 && x0<Wm && y0<=Hm; });
    a.walls=a.walls.filter(w=>!w.nwn).concat(WPin.map(w=>({id:a.nextId++, pts:w.pts, base:[w.base[0],cy(w.base[1]),w.base[2],cy(w.base[3])], flags:13, auto:true, nwn:true})));
    out.walls=WPin.length;
    // --- exits: transition triggers and doors; entrances: where the module's transitions lead; notes
    const px=(x,y,z)=>[Math.round((x-(r.fx0||0))*ppm)-OX, Math.round((top-SE*y-CE*(z||0))*ppm)-OY], git=sc.git||{};
    const travel=a.travel.filter(t=>!t.nwn), entr=a.entr.filter(e=>!e.nwn), usedT=new Set(travel.map(t=>t.name)), usedE=new Set(entr.map(e=>e.name));
    const uniqIn=used=>b=>{ b=b||'Exit'; let n=b, i=2; while(used.has(n)) n=(b.slice(0,29)+i++); used.add(n); return n; };
    let uniq=uniqIn(usedT);
    // can someone stand at a world point? (the walk mesh under it)
    const standWorld=(x,y)=>{ const i=Math.round(x/HC), j=Math.round(y/HC); if(i<0||j<0||i>=hw||j>=hh) return false; const k=j*hw+i; return !isNaN(zhi[k]) && !BLOCK.has(hsr[k]); };
    for(const t of (git.TriggerList||[])){ if(t.Type!==1 && !t.LinkedTo) continue; const g=t.Geometry||[]; if(g.length<3) continue;
      const pts=[]; for(const q of g){ const [X,Y]=px(t.XPosition+q.PointX, t.YPosition+q.PointY, t.ZPosition+q.PointZ); pts.push(X,Y); }
      travel.push({id:a.nextId++, name:uniq(nm(t.Tag)||'Tran'), pts, dest:'', entrance:'', nwn:true, nwnDest:String(t.LinkedTo||'')}); }
    // a door at the back of a house, hidden by it, is no way in for anybody (only in maps made here: the game's own keep all theirs)
    const seen=dr=>{ if(!r.own) return true; const y=dr.Y, z=(dr.Z||0)+1.1, X_=Math.floor((dr.X-(r.fx0||0))*ppm/G.cell), Y_=Math.floor((top-SE*y-CE*z)*ppm/G.cell); if(X_<0||Y_<0||X_>=G.gw||Y_>=G.gh) return false; return G.d0+G.dv[Y_*G.gw+X_]/65535*(G.d1-G.d0) > CE*y-SE*z-1.3; };
    for(const dr of (git['Door List']||[])){ if(!dr.LinkedTo || !seen(dr)) continue;
      const c=Math.cos(dr.Bearing||0), s2=Math.sin(dr.Bearing||0), pts=[];
      for(const [u,v] of [[-1.3,-1],[1.3,-1],[1.3,1],[-1.3,1]]){ const [X,Y]=px(dr.X+c*u-s2*v, dr.Y+s2*u+c*v, dr.Z); pts.push(X,Y); }
      travel.push({id:a.nextId++, name:uniq(nm(dr.Tag)||'Door'), pts, dest:'', entrance:'', nwn:true, nwnDest:String(dr.LinkedTo), door:true}); }
    const orient=(dx,dy)=>{ if(!dx && !dy) return 0; const ang=Math.atan2(-dx,-dy)*180/Math.PI; return ((Math.round(ang/22.5)%16)+16)%16; };
    uniq=uniqIn(usedE);
    for(const w of (git.WaypointList||[])){ if(!tg.has(String(w.Tag||'').toLowerCase())) continue; const [X,Y]=px(w.XPosition,w.YPosition,w.ZPosition);
      entr.push({id:a.nextId++, name:uniq(nm(w.Tag)||'Entry'), x:X, y:Y, orient:orient(w.XOrientation||0,w.YOrientation||0), nwn:true}); }
    // a door that transitions lead to: the entrance is in front of it, on the side where one can stand, facing away
    for(const dr of (git['Door List']||[])){ if(!tg.has(String(dr.Tag||'').toLowerCase()) || !seen(dr)) continue;
      const c=Math.cos(dr.Bearing||0), s2=Math.sin(dr.Bearing||0), nx=-s2, ny=c; let best=null;
      for(const sd of [-1,1]){ const wx=dr.X+nx*1.6*sd, wy=dr.Y+ny*1.6*sd; if(standWorld(wx,wy)){ const [X,Y]=px(wx,wy,dr.Z); best={X,Y,dx:nx*sd,dy:ny*sd}; break; } }
      if(!best){ const [X,Y]=px(dr.X,dr.Y,dr.Z); best={X,Y,dx:0,dy:-1}; }
      entr.push({id:a.nextId++, name:uniq(nm(dr.Tag)||'Entry'), x:best.X, y:best.Y, orient:orient(best.dx,best.dy), nwn:true}); }
    // after «Recortar», what falls outside the map is left out
    const inMap=(x,y)=>x>=0 && y>=0 && x<mapPxW(m) && y<mapPxH(m);
    a.travel=travel.filter(t=>!t.nwn || t.pts.some((v,i)=>i%2===0 && inMap(v,t.pts[i+1]))); a.entr=entr.filter(e=>!e.nwn || inMap(e.x,e.y));
    out.exits=a.travel.filter(t=>t.nwn).length; out.entr=a.entr.filter(e=>e.nwn).length;
    const rc=recs(a); rc.notes=rc.notes.filter(n=>!n.nwn);
    for(const w of (git.WaypointList||[])){ if(!w.HasMapNote) continue; const t=R.name(w.MapNote)||R.name(w.LocalizedName); if(!t) continue; const [X,Y]=px(w.XPosition,w.YPosition,w.ZPosition);
      if(inMap(X,Y)) rc.notes.push({x:X, y:Y, text:U32, where:1, color:0, text_new:t, nwn:true}); }
    out.notes=rc.notes.filter(n=>n.nwn).length;
    out.walkPct=Math.round(out.walk/Math.max(1,a.gw*a.gh)*100);
    return out;
  }
  // the map without its doors (nwn_doors.js): its walls, in map px and as «apply» leaves them, and its search map (the floor a leaf hides)
  async function wallsBare(m, L){
    const top=NWNBUILD.world, toW=(X_,Y_)=>top(L,X_,Y_);
    const r=await renderLayer(L, {grid:{cell:4}, picture:false, bare:true, join: typeof NWNROOMS!=='undefined'? sc=>NWNROOMS.join(m, sc, toW) : null}); if(!r.grid) return null;
    const tab=await srTable(), OX=L.ox||0, OY=L.oy||0, Wm=mapPxW(m), Hm=mapPxH(m)-1, cy=v=>Math.max(0,Math.min(Hm,v));
    const G=r.grid, a=AREA.A(), d=AREA.dims(), sr=new Uint8Array(a.gw*a.gh), cnt=new Uint16Array(16);
    for(let sy=0;sy<a.gh;sy++) for(let sx=0;sx<a.gw;sx++){ const gx0=Math.floor((sx*d.cw+OX)/G.cell), gx1=Math.max(gx0+1,Math.floor(((sx+1)*d.cw+OX)/G.cell)), gy0=Math.floor((sy*d.ch+OY)/G.cell), gy1=Math.max(gy0+1,Math.floor(((sy+1)*d.ch+OY)/G.cell));
      cnt.fill(0); for(let gy=gy0;gy<gy1&&gy<G.gh;gy++) for(let gx=gx0;gx<gx1&&gx<G.gw;gx++){ const mt=G.mat[gy*G.gw+gx]; if(mt) cnt[tab[mt-1]]++; } let best=0; for(let v=1;v<16;v++) if(cnt[v]>cnt[best]) best=v; sr[sy*a.gw+sx]=best; }
    const walls=wallsOf(r.grid, r.scene, r.ppm, r.top, tab, r.fx0).WP.map(w=>({...w, pts:w.pts.map((v,i)=>i%2? v-OY : v-OX), base:[w.base[0]-OX,cy(w.base[1]-OY),w.base[2]-OX,cy(w.base[3]-OY)], flags:13, auto:true, nwn:true}))
      .filter(w=>{ let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; for(let i=0;i<w.pts.length;i+=2){ x0=Math.min(x0,w.pts[i]); x1=Math.max(x1,w.pts[i]); y0=Math.min(y0,w.pts[i+1]); y1=Math.max(y1,w.pts[i+1]); } return x1>0 && y1>0 && x0<Wm && y0<=Hm; });
    return {walls, sr};
  }
  const summary=o=>T(`✅ ${o.walkPct} % transitable · ${o.walls} muros · ${o.exits} salidas · ${o.entr} entradas · ${o.notes} notas`,`✅ ${o.walkPct} % walkable · ${o.walls} walls · ${o.exits} exits · ${o.entr} entrances · ${o.notes} notes`);
  let busy=false;
  async function auto(){
    const m=state.map; if(!(m && m.source && m.source.kind==='nwn')) return null;
    if(!ready){ toast(T('⚠ Carga antes Neverwinter Nights (botón del ojo)','⚠ Load Neverwinter Nights first (the eye button)'),true); return null; }
    const L=m.terrainLayers.find(x=>x.kind==='nwnground'); if(!L) return null;
    if(busy) return null; busy=true;
    try{
      toast(T('⚙️ Automático: leyendo el suelo del área…','⚙️ Automatic: reading the area\'s floor…'));
      // NWN's furniture and pieces put on it: they stand on its ground, block the way and hide who is behind
      const top=L.own? 0 : (L.opt.yaw||L.opt.northTop? L.h/(L.opt.ppm||40) : null), pp=L.opt.ppm||40, S_=Math.sin(EL);
      const toW=(X_,Y_)=>{ if(L.own) return NWNBUILD.world(L,X_,Y_); const x=X_+(L.ox||0), y=Y_+(L.oy||0); return [x/pp, ((top==null? L.h/pp : top)-y/pp)/S_, 0]; };
      const r=await renderLayer(L, {grid:{cell:4}, picture:false, join: typeof NWNROOMS!=='undefined' && pp===40? sc=>NWNROOMS.join(m, sc, toW) : null});
      if(state.map!==m) return null;
      AREA.pushUndo();
      const o=await job(()=>apply(m, r, L.module)); if(!o) return null; await AREA.othersToo();
      AREA.renderPanel(); markDirty(); toast(summary(o)); return o;
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
    finally{ busy=false; }
  }

  /* ---------- texture styles (v12.5): an area as a source for the window, the open map's style, redraw on change */
  // the open map made here (nwn_builder.js), as a source for the styles window
  function ownSource(L){
    return { id:'area', label:T('Este mapa: ','This map: ')+L.name.replace(/^\S+\s*/,''), tex:async()=>{ const sc=await NWNBUILD.scene(L); return [...new Set(sc.groups.map(g=>String(g.tex||'').toLowerCase()).filter(Boolean))].sort(); },
      sample:async(st)=> (await NWNBUILD.sample(L, st? st.id : '')).canvas };
  }
  function areaSource(file, res, label, w){
    let W=w||0;
    return { id:'area', label,
      tex: async()=>{ const o=opts(); const sc=await job(async()=>{ await useModule(file); return NWNSCENE.build(R, res, {placeables:o.obj, doors:o.obj, hideFade: o.lowWalls? null : false}); });
        W=W||sc.W||8; return [...new Set(sc.groups.map(g=>String(g.tex||'').toLowerCase()).filter(Boolean))].sort(); },
      sample: async(st)=>{ const k=Math.min(6, 420/((W||8)*10)); const r=await render(file, res, {...opts(), ppm:k, style: st? st.id : ''}, {bg:'#000000', shadowMax:1024, chunk:1024}); return r.canvas; } };
  }
  // Games ▸ NWN ▸ Texture styles: the open NWN map (when no interior piece is chosen), else the interior pieces
  function styles(){
    if(typeof NWNI==='undefined' || typeof NWNSTYLE==='undefined') return;
    const m=state.map, L=m && (m.terrainLayers||[]).find(x=>x.kind==='nwnground'), sel=(typeof selection==='function'? selection() : []).filter(o=>NWNI.isObj(o));
    if(!L || sel.length) return NWNI.styles();
    const set=id=>{ L.opt.style=id||''; redraw(L); markDirty(); };
    NWNI.styles({ first:[L.own? ownSource(L) : areaSource(L.module, L.area, T('Este mapa: ','This map: ')+L.name.replace(/^👁\s*/,''), Math.round(L.w/((L.opt.ppm||40)*10)))], style:L.opt.style||null,
      apply:{label:T('✔ Poner este estilo a este mapa','✔ Put this style on this map'), fn:async id=>set(id)},
      clear:{label:T('Quitar el estilo del mapa','Take the style off the map'), fn:async()=>set('')} });
  }
  function redraw(L){ if(L._pend){ L._pend.then(()=>redraw(L)); return; } L._ready=false; L._warned=false; NWN_ensure(L); }
  if(typeof NWNSTYLE!=='undefined') NWNSTYLE.onChange((id, how)=>{
    if(how==='name' || how==='new' || typeof state==='undefined' || !state.map) return;
    for(const L of state.map.terrainLayers||[]) if(L.kind==='nwnground' && L.opt && L.opt.style && (id==null || L.opt.style===id)){ if(how==='gone') L.opt.style=''; if(ready) redraw(L); } });

  /* ---------- the ground layer ('nwnground') */
  // its picture: an area of a module, or a map made here with a tileset (L.own, nwn_builder.js)
  const renderLayer=(L,extra)=> L.own? NWNBUILD.render(L, extra) : render(L.module, L.area, L.opt, extra);
  async function ensure(L){
    if(!ready) throw new Error(T('Carga Neverwinter Nights para ver este mapa','Load Neverwinter Nights to see this map'));
    toast(T(`👁 Dibujando ${L.name.replace(/^👁\s*/,'')}…`,`👁 Drawing ${L.name.replace(/^👁\s*/,'')}…`));
    const r=await renderLayer(L, {bg:'#000000'});
    L._cv=r.canvas; L._ready=true; return 0;
  }
  function toCanvas(L,x0,y0,ow,oh,k){
    const out=document.createElement('canvas'); out.width=ow; out.height=oh;
    if(!L._cv) return out;
    const c=out.getContext('2d'); c.imageSmoothingEnabled=true; c.imageSmoothingQuality= k>1.5? 'medium' : 'high';
    // the part of the picture that falls in the region (the picture starts at the map's 0,0)
    const sx=Math.max(0,x0), sy=Math.max(0,y0), ex=Math.min(L._cv.width, x0+ow*k), ey=Math.min(L._cv.height, y0+oh*k);
    if(ex>sx && ey>sy) c.drawImage(L._cv, sx, sy, ex-sx, ey-sy, (sx-x0)/k, (sy-y0)/k, (ex-sx)/k, (ey-sy)/k);
    return out;
  }
  function serialize(L){ return {kind:'nwnground', id:L.id, name:L.name, module:L.module, area:L.area, user:!!L.user, ...(L.own? {own:NWNBUILD.save(L.own)} : {}), opt:{...L.opt}, w:L.w, h:L.h, ox:L.ox||0, oy:L.oy||0, opacity:L.opacity, visible:L.visible!==false, blend:L.blend||'source-over', locked:!!L.locked}; }
  function deserialize(d){ return {kind:'nwnground', id:d.id, name:d.name, module:d.module, area:d.area, user:!!d.user, ...(d.own? {own:NWNBUILD.open(d.own)} : {}), opt:{...OPT_DEF, ...(d.opt||{})}, w:d.w, h:d.h, ox:+d.ox||0, oy:+d.oy||0, opacity:d.opacity==null?1:d.opacity, visible:d.visible!==false, blend:d.blend||'source-over', locked:!!d.locked}; }

  /* ---------- an area → a new map */
  async function openArea(file, a, o){
    o={...OPT_DEF, ...(o||{})};
    const md=$('mdlToolModal'); if(md) md.classList.remove('show');
    let r;
    try{
      toast(T(`👁 Dibujando ${a.name}… (puede tardar unos segundos)`,`👁 Drawing ${a.name}… (it may take a few seconds)`));
      r=await render(file, a.res, o, {bg:'#000000', grid: o.auto? {cell:4} : null, onProgress:t=>toast('👁 '+a.name+' · '+t)});
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
    const W=r.w, H=r.h, m=newMap(Math.ceil(W/TILE), Math.ceil(H/TILE));
    m.pxW=W; m.pxH=H; m.source={kind:'nwn', name:'NWN_'+a.res, module:file, area:a.res, user:userMod(file)}; m.bgColor='#000000';
    state.map=m; state.undo.length=0; state.redo.length=0; deselect();
    if(typeof AREA!=='undefined') AREA.load(m,null);
    if(typeof IEAREA!=='undefined') IEAREA.load(m,null);
    const L={id:m.nextTerrId++, kind:'nwnground', name:'👁 '+a.name, module:file, area:a.res, user:userMod(file), opt:{ppm:o.ppm, shadows:o.shadows, obj:o.obj, lowWalls:o.lowWalls, northTop:o.northTop, style:o.style||'', yaw:+o.yaw||0},
      w:W, h:H, opacity:1, visible:true, blend:'source-over', locked:true, _cv:r.canvas, _ready:true};
    m.terrainLayers.push(L); m.activeTerr=L.id;
    if(typeof AREA!=='undefined'){ const A=AREA.A(), fl=a.flags|0, inside=!!(fl&1), under=!!(fl&2), natural=!!(fl&4);
      Object.assign(A.flags,{outdoor:!inside && !under, daynight:false, weather:!inside && !under, city:!inside && !under && !natural, forest:!inside && natural, dungeon:under, night:false});
      A.rain=0; A.snow=0; A.lightning=0; A.scale=1;
      A.modName=('NWN_'+a.res).replace(/[^A-Za-z0-9_]+/g,'_').slice(0,24); AREA.A(); }
    const em=$('empty'); if(em) em.style.display='none';
    if(typeof GFSTART!=='undefined' && GFSTART.visible) GFSTART.hide();
    compositeTerrain(); renderTerrList(); renderTerrProps();
    fitView(); if(state.mode!=='place') setMode('place');
    renderObjList(); markDirty(); renderMinimap(); updateStatus();
    let au=null;
    if(o.auto && r.grid && typeof AREA!=='undefined'){ try{ au=await job(()=>apply(m, r, file)); AREA.renderPanel(); markDirty(); }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); } }
    toast(T(`👁 ${a.name}: ${W}×${H} px`,`👁 ${a.name}: ${W}×${H} px`)+(au? ' · '+summary(au).replace(/^✅ /,'') : ''));
    return m;
  }
  async function savePng(file, a, o){
    try{
      toast(T(`👁 Dibujando ${a.name}…`,`👁 Drawing ${a.name}…`));
      const r=await render(file, a.res, o, {bg:null});
      const blob=await new Promise(ok=>r.canvas.toBlob(ok,'image/png'));
      const url=URL.createObjectURL(blob), el=document.createElement('a'); el.href=url; el.download=`${a.res}.png`;
      document.body.appendChild(el); el.click(); el.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000);
      toast(T(`💾 ${a.res}.png (${r.w}×${r.h} px)`,`💾 ${a.res}.png (${r.w}×${r.h} px)`));
      return r;
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
  }

  /* ---------- the dialog */
  let D={file:null, area:null, list:[], prevTok:0};
  async function dialog(){
    const body=mdlModal('👁 Neverwinter Nights → '+T('mapa 2D','2D map'), `<div id="nwBody" class="iex" style="font-size:13.5px"></div>`), box=body.querySelector('#nwBody');
    if(!ready){
      box.innerHTML=`
        <div class="iex-hint">${T('Convierte las áreas de <i>Neverwinter Nights: Enhanced Edition</i> en mapas 2D con la cámara de Baldur\'s Gate (vista desde arriba en diagonal, 40 px por metro, sol y sombras).','Turns the areas of <i>Neverwinter Nights: Enhanced Edition</i> into 2D maps with the Baldur\'s Gate camera (seen from above at an angle, 40 px per metre, sun and shadows).')}</div>
        <div class="iex-card plain"><div class="iex-lab">${T('Elige la carpeta del juego (la que tiene <code>data</code>, <code>lang</code> y <code>ovr</code>). No se copia nada: se lee donde está.','Choose the game folder (the one with <code>data</code>, <code>lang</code> and <code>ovr</code>). Nothing is copied: it is read where it is.')}</div>
          <div class="iex-btns"><button class="iex-btn big" id="nwPick">📁 ${T('Elegir la carpeta de Neverwinter Nights…','Choose the Neverwinter Nights folder…')}</button></div></div>`;
      box.querySelector('#nwPick').onclick=()=>$('nwnInput').click();
      return;
    }
    const o=opts(), mods=modules(), mine=mods.filter(isUser), game=mods.filter(m=>!isUser(m));
    if(!D.file || !mods.some(m=>m.file===D.file)) D.file=((mine[0])||mods.find(m=>/^chapter1$/i.test(m.file))||mods[0]||{}).file||null;
    const modOpt=m=>`<option value="${esc(m.file)}">${isUser(m)? '★ ' : ''}${esc(m.file)}${m.kind==='userdir'? ' '+T('(carpeta)','(folder)') : ''}</option>`;
    box.innerHTML=`
      <div class="iex-hint">${T('Elige un módulo y un área. El dibujo sale con la cámara de BG: lo que ves abajo es una muestra pequeña.','Pick a module and an area. The picture comes out with the BG camera: below is a small sample.')}</div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${T('Módulo','Module')}</label><div class="iex-val"><select class="iex-in" id="nwMod">${mine.length? `<optgroup label="${esc(T('★ Tus módulos (Aurora Toolset)','★ Your modules (Aurora Toolset)'))}">${mine.map(modOpt).join('')}</optgroup><optgroup label="${esc(T('Del juego','The game\'s'))}">${game.map(modOpt).join('')}</optgroup>` : game.map(modOpt).join('')}</select></div></div>
        ${userFiles? '' : `<div class="iex-row"><label></label><div class="iex-val iex-ro" style="font-size:12.5px">${T('¿Tus módulos del editor de NWN y tus haks? Carga tu carpeta de Neverwinter Nights (la de Documentos).','Your modules from the NWN editor and your haks? Load your Neverwinter Nights folder (the one in Documents).')} <button class="iex-btn" id="nwUser">📁 ${T('Tu carpeta de NWN…','Your NWN folder…')}</button></div></div>`}
        <div style="display:flex;gap:10px;align-items:stretch;margin-top:8px">
          <select id="nwArea" size="14" class="iex-in" style="width:46%;min-width:220px;height:auto"></select>
          <div style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0">
            <div id="nwPrevBox" style="flex:1;min-height:220px;max-height:46vh;overflow:auto;border:1px solid #2c333c;border-radius:6px;background:#000;display:flex;align-items:center;justify-content:center"><canvas id="nwPrev" style="display:block;max-width:100%"></canvas></div>
            <div class="iex-ro" id="nwInfo" style="min-height:2.6em"></div>
          </div>
        </div>
      </div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${T('Vista','View')}</label><div class="iex-val"><select class="iex-in" id="nwView" title="${esc(T('De esquina: paredes en diagonal, como en Baldur\'s Gate. De frente: paredes rectas','From the corner: walls along the diagonals, as in Baldur\'s Gate. Straight on: level walls'))}">
          <option value="45">${T('de esquina, como en Baldur\'s Gate','from the corner, as in Baldur\'s Gate')}</option><option value="0">${T('de frente','straight on')}</option></select></div></div>
        <div class="iex-row"><label>${T('Escala','Scale')}</label><div class="iex-val"><select class="iex-in" id="nwPpm">
          <option value="40">${T('40 px por metro (tamaño BG)','40 px per metre (BG size)')}</option><option value="30">30 px ${T('por metro','per metre')}</option><option value="20">20 px ${T('por metro','per metre')}</option></select></div></div>
        <div class="iex-row"><label></label><div class="iex-val" style="display:flex;flex-wrap:wrap;gap:6px 18px">
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="nwSh" ${o.shadows?'checked':''}> ${T('Sombras','Shadows')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="nwObj" ${o.obj?'checked':''}> ${T('Muebles y puertas del área','The area\'s furniture and doors')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="${esc(T('En interiores, NWN esconde lo alto de las paredes para ver dentro','Indoors, NWN hides the top of the walls to see inside'))}"><input type="checkbox" id="nwLow" ${o.lowWalls?'checked':''}> ${T('Interiores: paredes bajas','Interiors: low walls')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="${esc(T('Sin marcar, el dibujo acaba en el borde norte del área, como en BG','Unticked, the picture ends at the north edge of the area, as in BG'))}"><input type="checkbox" id="nwTop" ${o.northTop?'checked':''}> ${T('Ver lo alto del borde norte','Show what rises above the north edge')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="${esc(T('Al abrirla: mapa de búsqueda, mapa de luz, muros, salidas, entradas y notas sacados del juego','When opened: search map, light map, walls, exits, entrances and notes from the game'))}"><input type="checkbox" id="nwAuto" ${o.auto?'checked':''}> ${T('Mapa de búsqueda, muros y salidas','Search map, walls and exits')}</label>
        </div></div>
        <div class="iex-row"><label>${T('Estilo de texturas','Texture style')}</label><div class="iex-val" style="display:flex;gap:6px"><select class="iex-in" id="nwStyle"></select><button class="iex-btn" id="nwStyleEd" style="white-space:nowrap" title="${esc(T('Cambiar texturas o colores de esta área','Change textures or colours of this area'))}">🎨 ${T('Estilos…','Styles…')}</button></div></div>
        <div class="iex-btns"><button class="iex-btn" id="nwOpen" disabled>🗺 ${T('Abrir como mapa nuevo','Open as a new map')}</button><button class="iex-btn" id="nwEdit" disabled title="${esc(T('Abre el área con sus casillas para cambiarla: terreno, caminos, edificios… (sin sus muebles ni su gente)','Opens the area with its tiles, to change it: terrain, roads, buildings… (without its furniture or people)'))}">🧱 ${T('Abrir para cambiarla','Open to change it')}</button><button class="iex-btn" id="nwPng" disabled>💾 ${T('Guardar PNG','Save PNG')}</button></div>
      </div>`;
    const selM=box.querySelector('#nwMod'), selA=box.querySelector('#nwArea'), cv=box.querySelector('#nwPrev'), info=box.querySelector('#nwInfo');
    const ppm=box.querySelector('#nwPpm'), bOpen=box.querySelector('#nwOpen'), bPng=box.querySelector('#nwPng'), bEdit=box.querySelector('#nwEdit');
    ppm.value=String(o.ppm);
    const selV=box.querySelector('#nwView'), views={viewIn:o.viewIn, viewOut:o.viewOut};
    const selS=box.querySelector('#nwStyle');
    const fillStyles=v=>{ const L= typeof NWNSTYLE!=='undefined'? NWNSTYLE.list() : [];
      selS.innerHTML=`<option value="">${T('Ninguno (las del juego)','None (the game\'s own)')}</option>`+L.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
      selS.value= L.some(s=>s.id===v)? v : ''; };
    fillStyles(o.style);
    const cur=()=>({ppm:+ppm.value||40, shadows:box.querySelector('#nwSh').checked, obj:box.querySelector('#nwObj').checked, lowWalls:box.querySelector('#nwLow').checked, northTop:box.querySelector('#nwTop').checked, auto:box.querySelector('#nwAuto').checked, style:selS.value||'', yaw:+selV.value||0, ...views});
    const area=()=>D.list.find(a=>a.res===selA.value)||null;
    const setView=()=>{ const a=area(); if(a) selV.value=String(yawFor(views, a.flags|0)); };
    const showInfo=()=>{ const a=area(); bOpen.disabled=bPng.disabled=bEdit.disabled=!a; if(!a){ info.textContent=''; return; }
      const s=sizeOf(a,cur().ppm,cur().yaw), big=s.w*s.h>60e6;
      const mh=(R && R.module && R.module.file===D.file && R.module.missingHaks)||[];
      info.innerHTML=`<b>${esc(a.name)}</b> · ${a.w}×${a.h} ${T('casillas de NWN','NWN tiles')} · ${esc(a.tileset)} · ${(a.flags&1)? T('interior','interior') : T('exterior','exterior')}<br>${T('Dibujo','Picture')}: ${s.w} × ${s.h} px`
        +(mh.length? `<br><span style="color:#e8b54b">⚠ ${T('Faltan haks de este módulo (ponlos en tu carpeta hak)','This module\'s haks are missing (put them in your hak folder)')}: ${esc(mh.join(', '))}</span>` : '')
        +(cur().yaw && !(a.flags&1)? '<br>'+T('De esquina, las cuatro puntas del dibujo quedan en negro: se quitan con ✂ Recortar','From the corner, the four corners of the picture stay black: cut them off with ✂ Crop') : '')
        +(big? ` · <span style="color:#e8b54b">${T('⚠ muy grande: mejor a 30 o 20 px por metro','⚠ very big: better at 30 or 20 px per metre')}</span>` : ''); };
    const preview=async()=>{ const a=area(); showInfo(); if(!a) return; const tok=++D.prevTok; cv.dataset.res='';
      const o2=cur(), k=Math.min(8, 520/(o2.yaw? (a.w+a.h)*10*Math.SQRT1_2 : a.w*10));
      try{ const r=await render(D.file, a.res, {...o2, ppm:k}, {bg:'#000000', shadowMax:2048, chunk:1024});
        if(tok!==D.prevTok || !document.body.contains(cv)) return;
        cv.width=r.w; cv.height=r.h; cv.getContext('2d').drawImage(r.canvas,0,0); cv.dataset.res=a.res;
        if(r.missing && r.missing.length) info.innerHTML+=`<br><span style="color:#e8b54b">${T('Faltan texturas','Missing textures')}: ${esc(r.missing.slice(0,6).join(', '))}${r.missing.length>6?'…':''}</span>`;
      }catch(e){ console.error(e); if(tok===D.prevTok) info.innerHTML+=`<br><span style="color:#e06c6c">⚠ ${esc(e&&e.message||e)}</span>`; } };
    const fillAreas=async()=>{
      selA.innerHTML=`<option disabled>${T('Leyendo…','Reading…')}</option>`;
      try{ D.list=(await areas(D.file)).slice().sort((x,y)=>x.name.localeCompare(y.name,undefined,{numeric:true})); }
      catch(e){ console.error(e); D.list=[]; selA.innerHTML=`<option disabled>⚠ ${esc(e&&e.message||e)}</option>`; return; }
      selA.innerHTML=D.list.map(a=>`<option value="${esc(a.res)}">${(a.flags&1)?'🏠':'🌲'} ${esc(a.name)} — ${a.w}×${a.h}</option>`).join('');
      // the last one chosen, else the biggest outdoor area
      const big=D.list.filter(a=>!(a.flags&1)).sort((x,y)=>y.w*y.h-x.w*x.h)[0];
      const pick=D.list.find(a=>a.res===D.area)||big||D.list[0];
      if(pick){ selA.value=pick.res; D.area=pick.res; setView(); preview(); } else showInfo();
    };
    selM.value=D.file||''; selM.onchange=()=>{ D.file=selM.value; D.area=null; fillAreas(); };
    const bU=box.querySelector('#nwUser'); if(bU) bU.onclick=()=>{ if(typeof GFSTART!=='undefined') GFSTART.choose('nwnu'); else $('nwnuInput').click(); };
    selA.onchange=()=>{ D.area=selA.value; setView(); preview(); };
    selV.onchange=()=>{ const a=area(); if(a) views[(a.flags&1)? 'viewIn' : 'viewOut']=+selV.value||0; saveOpts(cur()); preview(); };
    for(const id of ['nwSh','nwObj','nwLow','nwTop']) box.querySelector('#'+id).onchange=()=>{ saveOpts(cur()); preview(); };
    box.querySelector('#nwAuto').onchange=()=>saveOpts(cur());
    selS.onchange=()=>{ saveOpts(cur()); preview(); };
    box.querySelector('#nwStyleEd').onclick=()=>{ const a=area(); if(!a || typeof NWNI==='undefined') return;
      NWNI.styles({ first:[areaSource(D.file, a.res, T('Esta área: ','This area: ')+a.name, a.w)], style:selS.value||null,
        apply:{label:T('✔ Usar este estilo en esta área','✔ Use this style on this area'), fn:async id=>{ fillStyles(id); saveOpts(cur()); NWNSTYLE.close(); preview(); }},
        onClose:()=>{ if(!box.isConnected) return; const v=selS.value; fillStyles(v); preview(); } }); };
    ppm.onchange=()=>{ saveOpts(cur()); showInfo(); };
    bOpen.onclick=()=>{ const a=area(); if(a){ saveOpts(cur()); openArea(D.file, a, cur()); } };
    bEdit.onclick=async()=>{ const a=area(); if(!a) return; saveOpts(cur()); const v=cur().yaw? 45 : 0; $('mdlToolModal').classList.remove('show'); toast('🧱 '+a.name+'…'); try{ await NWNBUILD.fromArea(D.file, a, v); }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); } };
    bPng.onclick=()=>{ const a=area(); if(a){ saveOpts(cur()); savePng(D.file, a, cur()); } };
    fillAreas();
    // module names (read from each module): put in the list as they come
    (async()=>{ for(const m of mods){ const n=await modName(m); const op=[...selM.options].find(x=>x.value===m.file); if(op && n!==m.file) op.textContent=`${isUser(m)? '★ ' : ''}${n} — ${m.file}${m.kind==='userdir'? ' '+T('(carpeta)','(folder)') : ''}`; } })();
  }

  return { areaTiles, renderLayer, wallsBare, redraw, moduleTargets, wallsOf, srTable, BLOCK, job, load, loadUser, keepUser, dialog, render, ensure, toCanvas, serialize, deserialize, openArea, savePng, areas, modules, modName, sizeOf, keep, auto, apply, SRMAP, styles, areaSource,
    get userReady(){ return !!userFiles; }, get userInfo(){ return userInfo; }, isUser,
    get ready(){ return ready; }, get R(){ return R; }, has:m=>!!(m && m.source && m.source.kind==='nwn'),
    get counts(){ return {modules:modules().length, mine:modules().filter(isUser).length}; } };
})();
// draw the picture of an NWN ground once, then refresh everything that shows it
function NWN_ensure(L){
  if(L._ready || L._pend) return L._pend;
  if(!NWN1.ready){ if(!L._warned){ L._warned=true; toast(state.lang==='en'?'👁 Load Neverwinter Nights (the eye button) to see this map\'s picture':'👁 Carga Neverwinter Nights (botón del ojo) para ver el dibujo de este mapa',true); } return null; }
  L._pend=NWN1.ensure(L).then(miss=>{ L._pend=null; TV.dropLayer(L); compositeTerrain(); renderMinimap(); renderTerrList(); markDirty(); return miss; })
    .catch(e=>{ L._pend=null; L._ready=false; console.error(e); toast('⚠ '+(e&&e.message||e),true); });
  return L._pend;
}
if(typeof window!=='undefined') window.NWN1=NWN1;
if(typeof document!=='undefined' && document.getElementById('btnNwn')){
  $('btnNwn').onclick=()=>NWN1.dialog();
  $('nwnInput').addEventListener('change',e=>{ NWN1.load(e.target.files); e.target.value=''; });
  if($('nwnuInput')) $('nwnuInput').addEventListener('change',e=>{ NWN1.loadUser(e.target.files); e.target.value=''; });
}
