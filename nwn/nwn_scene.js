"use strict";
/* ============================================================ NEVERWINTER NIGHTS · an area as a 3D scene
   Reads an area (ARE: size, tileset, tiles; GIT: placeables and doors) and puts every visible mesh in world
   coordinates (metres; X east, Y north, Z up). Tiles are 10 × 10 m: tile i sits at column i % Width, row
   i / Width (row 0 = south), turned Tile_Orientation × 90° and raised Tile_Height × the tileset's Transition.
   Placeables: placeables.2da ModelName; doors: doortypes.2da Model (or genericdoors.2da ModelName when the
   door's Appearance is 0); both at X, Y, Z turned by Bearing.
   Walking: the walk meshes — tiles (their AABB node, the same as the .wok), placeables (.pwk) and doors (.dwk, the
   closed state) — as triangles in world coordinates with the game's surface material (surfacemat.2da).
   Out: parts grouped by texture (one draw each), the walk triangles, the area's light, and the list of objects.
   No DOM and no WebGL: also used in the tests. */
const NWNSCENE=(()=>{
  const F= typeof NWNF!=='undefined'? NWNF : require('./nwn_formats.js');
  const MDL= typeof NWNMDL!=='undefined'? NWNMDL : require('./nwn_mdl.js');
  const col=v=>{ v=Number(v)||0; return [(v&255)/255, ((v>>8)&255)/255, ((v>>16)&255)/255]; };   // 0x00BBGGRR

  async function model(R, cache, name){
    name=String(name||'').toLowerCase(); if(!name || name==='****') return null;
    if(cache.has(name)) return cache.get(name);
    let m=null; try{ const d=await R.get(name,'mdl'); if(d){ m=MDL.parse(d); m.W=MDL.worldMatrices(m); } }catch(e){ m=null; }
    cache.set(name,m); return m;
  }
  // smooth normals from the triangles, when the model has none
  function normalsOf(me){
    const v=me.verts, f=me.faces, n=new Float32Array(v.length);
    for(let i=0;i<f.length;i+=3){ const a=f[i]*3, b=f[i+1]*3, c=f[i+2]*3;
      const ux=v[b]-v[a], uy=v[b+1]-v[a+1], uz=v[b+2]-v[a+2], wx=v[c]-v[a], wy=v[c+1]-v[a+1], wz=v[c+2]-v[a+2];
      const nx=uy*wz-uz*wy, ny=uz*wx-ux*wz, nz=ux*wy-uy*wx;
      for(const k of [a,b,c]){ n[k]+=nx; n[k+1]+=ny; n[k+2]+=nz; } }
    return n;
  }

  /* opts: {hideFade (hide the upper parts that fade out indoors), placeables, doors, night} */
  async function build(R, res, opts){
    opts=Object.assign({placeables:true, doors:true, hideFade:null, night:false}, opts||{});
    const are=await R.gff(res,'are'); if(!are) throw new Error('No existe el área '+res);
    const git=await R.gff(res,'git') || {};
    const set=F.parseSet(await R.get(are.Tileset,'set') || new Uint8Array(0));
    const W=are.Width, H=are.Height, trans=set.transition||5, interior=!!(are.Flags&1);
    const hideFade= opts.hideFade==null? interior : !!opts.hideFade;
    const cache=new Map(), groups=new Map(), objects=[], missing=new Set(), WP=[], WM=[];
    const box={x0:1e9,y0:1e9,z0:1e9,x1:-1e9,y1:-1e9,z1:-1e9};
    let maxTop=-1e9;                                     // the highest point near the north edge (for the picture's top)
    const S=Math.sin(48.6*Math.PI/180), C=Math.cos(48.6*Math.PI/180);

    // walk triangles of a model (tiles: AABB nodes; .pwk / .dwk: their meshes, pick(name) chooses which)
    function addWalk(m, x, y, z, ang, pick){
      if(!m) return; const ca=Math.cos(ang), sa=Math.sin(ang), W=MDL.worldMatrices(m);
      m.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || !me.faces.length) return;
        if(pick? !pick(N.name) : !me.aabb) return;
        const M=W[ni], v=me.verts, f=me.faces;
        for(let i=0;i<f.length;i+=3){ for(let c=0;c<3;c++){ const k=f[i+c]*3, lx=v[k], ly=v[k+1], lz=v[k+2];
            const mx=M[0]*lx+M[4]*ly+M[8]*lz+M[12], my=M[1]*lx+M[5]*ly+M[9]*lz+M[13], mz=M[2]*lx+M[6]*ly+M[10]*lz+M[14];
            WP.push(x+ca*mx-sa*my, y+sa*mx+ca*my, z+mz); }
          WM.push(me.mats[i/3]|0); } });
    }
    async function walkFile(name, type){
      name=String(name||'').toLowerCase(); const key=name+'.'+type; if(cache.has(key)) return cache.get(key);
      let m=null; try{ const d=await R.get(name,type); if(d) m=MDL.parse(d); }catch(_e){ m=null; }
      cache.set(key,m); return m;
    }
    function add(m, x, y, z, ang, who){
      if(!m) return 0;
      const ca=Math.cos(ang), sa=Math.sin(ang); let n=0;
      m.nodes.forEach((N,ni)=>{
        // «render 0» meshes with a texture are seen in the game (ground, roofs…); without a texture they are helpers
        const me=N.mesh; if(!me || me.aabb || !me.vN || !me.faces.length || (!me.render && !me.tex && !opts.hidden)) return;
        if(N.alpha<0.02) return;
        if(hideFade && me.tilefade) return;
        const tex=me.tex||'', key=tex+'|'+(N.alpha<0.98?'a':'o')+'|'+(me.shadow?1:0);
        let g=groups.get(key); if(!g){ g={tex, alpha:N.alpha, cast:me.shadow, P:[], N:[], T:[], K:[], tint:tex? [1,1,1] : me.diffuse.slice(), who:new Set()}; groups.set(key,g); }
        g.who.add(who);
        const M=m.W[ni], v=me.verts, nn=me.normals || normalsOf(me), uv=me.uvs, base=g.P.length/3;
        for(let i=0;i<me.vN;i++){
          const lx=v[i*3], ly=v[i*3+1], lz=v[i*3+2];
          const mx=M[0]*lx+M[4]*ly+M[8]*lz+M[12], my=M[1]*lx+M[5]*ly+M[9]*lz+M[13], mz=M[2]*lx+M[6]*ly+M[10]*lz+M[14];
          const wx=x+ca*mx-sa*my, wy=y+sa*mx+ca*my, wz=z+mz;
          g.P.push(wx,wy,wz);
          if(wx<box.x0)box.x0=wx; if(wx>box.x1)box.x1=wx; if(wy<box.y0)box.y0=wy; if(wy>box.y1)box.y1=wy; if(wz<box.z0)box.z0=wz; if(wz>box.z1)box.z1=wz;
          if(wx>=0 && wx<=W*10 && wy<=H*10+1){ const t=S*wy+C*wz; if(t>maxTop) maxTop=t; }
          const ax=nn[i*3], ay=nn[i*3+1], az=nn[i*3+2];
          const bx=M[0]*ax+M[4]*ay+M[8]*az, by=M[1]*ax+M[5]*ay+M[9]*az, bz=M[2]*ax+M[6]*ay+M[10]*az;
          const qx=ca*bx-sa*by, qy=sa*bx+ca*by, l=Math.hypot(qx,qy,bz)||1;
          g.N.push(qx/l,qy/l,bz/l);
          g.T.push(uv[i*2]||0, uv[i*2+1]||0);
        }
        for(let i=0;i<me.faces.length;i++) g.K.push(base+me.faces[i]);
        n++;
      });
      return n;
    }

    // tiles
    const tl=are.Tile_List||[];
    for(let i=0;i<tl.length;i++){
      const t=tl[i], st=set.tiles[t.Tile_ID]; if(!st){ missing.add('tile '+t.Tile_ID); continue; }
      const m=await model(R, cache, st.model); if(!m){ missing.add(st.model); continue; }
      const c=i%W, r=Math.floor(i/W);
      add(m, c*10+5, r*10+5, (t.Tile_Height||0)*trans, (t.Tile_Orientation||0)*Math.PI/2, 'tile');
      addWalk(m, c*10+5, r*10+5, (t.Tile_Height||0)*trans, (t.Tile_Orientation||0)*Math.PI/2, null);
    }
    // placeables and doors
    const P2=opts.placeables? await R.twoda('placeables') : null;
    for(const p of (opts.placeables? git['Placeable List']||[] : [])){
      const row=P2 && P2.rows[p.Appearance], mn=row && row.modelname;
      const m=await model(R, cache, mn); if(!m){ if(mn) missing.add(mn); continue; }
      const id='plc:'+objects.length;
      objects.push({id, kind:'placeable', tag:p.Tag||'', name:R.name(p.LocName)||p.Tag||mn, model:String(mn).toLowerCase(), x:p.X, y:p.Y, z:p.Z, bearing:p.Bearing||0, template:p.TemplateResRef||'', static:!!p.Static});
      add(m, p.X, p.Y, p.Z, p.Bearing||0, id);
      if(opts.walk!==false) addWalk(await walkFile(mn,'pwk'), p.X, p.Y, p.Z, p.Bearing||0, ()=>true);
    }
    const GD=opts.doors? await R.twoda('genericdoors') : null, DT=opts.doors? await R.twoda('doortypes') : null;
    for(const d of (opts.doors? git['Door List']||[] : [])){
      const mn= d.Appearance? (DT && DT.rows[d.Appearance] && DT.rows[d.Appearance].model) : (GD && GD.rows[d.GenericType] && GD.rows[d.GenericType].modelname);
      const m=await model(R, cache, mn); if(!m){ if(mn) missing.add(mn); continue; }
      const id='door:'+objects.length;
      objects.push({id, kind:'door', tag:d.Tag||'', name:R.name(d.LocName)||d.Tag||mn, model:String(mn).toLowerCase(), x:d.X, y:d.Y, z:d.Z, bearing:d.Bearing||0, linked:d.LinkedTo||''});
      add(m, d.X, d.Y, d.Z, d.Bearing||0, id);
      if(opts.walk!==false) addWalk(await walkFile(mn,'dwk'), d.X, d.Y, d.Z, d.Bearing||0, n=>/wg_closed/i.test(n));
    }
    const night=!!opts.night;
    const light={ amb: col(night? are.MoonAmbientColor : are.SunAmbientColor), dif: col(night? are.MoonDiffuseColor : are.SunDiffuseColor),
      shadows: !!(night? are.MoonShadows : are.SunShadows), interior, night };
    const list=[...groups.values()].map(g=>({...g, who:[...g.who], P:new Float32Array(g.P), N:new Float32Array(g.N), T:new Float32Array(g.T),
      K: g.P.length/3>65535? new Uint32Array(g.K) : new Uint16Array(g.K)}));
    const walk={P:new Float32Array(WP), M:new Uint8Array(WM)};
    return { res, are, git, set, W, H, groups:list, walk, objects, box, maxTop, light, missing:[...missing], name:R.name(are.Name)||res, interior };
  }
  return { build, col };
})();
if(typeof module!=='undefined') module.exports=NWNSCENE;
