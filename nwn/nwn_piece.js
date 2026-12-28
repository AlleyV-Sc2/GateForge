"use strict";
/* ============================================================ NEVERWINTER NIGHTS · an interior tile as a loose piece
   One 10 × 10 m tile of an interior tileset (tavern, castle, crypt, mines, sewers…) made into an object to place on
   any ground, the way it would show in a Baldur's Gate interior:
   · the FLOOR ('a' by itself · 'p' kept · 'q' left out). Left out: what lies on the tile's walk mesh near ground
     level (a cave's bumpy ground too), flat triangles at ground level and what faces up just above it (rubble); in its
     place only the shadows that fall on it are kept (a «catcher»: see-through, dark where the walls and furniture
     shade it). What lies deeper (a pit, a sunken floor, a channel) always stays: it is the depth of the place.
     By itself ('a'): kept with the walls 'b' (a room on black), in caves (o.cave: the tileset is a cave) and in sunken tiles (more than DEEP m² of ground
     below the floor: a lava pit, a sewer channel), left out in the others (a house, a castle: flat rooms to put on
     any ground; a stair down or a cellar hole in them stays, it is deeper than the floor);
   · the BLACK FILL is left out (textures whose solid pixels are nearly black): around the walls at floor level and the
     black lids the game puts on top of the walls and the rock (o.lids keeps those, as the game shows them);
   · the SKIRT of a sunken tile (its south side below the ground, hidden in the game by the tile in front) goes;
   · the FRONT WALL (what stands between the camera and the floor: the south wall, the rock of a cave's south side)
     can stay whole ('e'), be cut at half height ('m', 2 m) or be taken away ('q'). A triangle is «front» when its
     part above the cut hides the tile's floor from the camera (seen down the BG camera, 48.6°) and it belongs to a
     piece of geometry that reaches the south side of the tile; free-standing pillars and furniture stay whole.
   · walls 'b' (v14.3), as in Baldur's Gate: cut where the game itself cuts them for its camera (what it fades out goes:
     the high part of the walls, arches, banners), the cut black (the black fill and lids stay) and the backs black too
     (nwn_render.js, back), so the front walls are only a black edge. For rooms on a black map.
   · turned 0, 90, 180 or 270° (the game's own tile orientations): the front is always the side facing the camera.
   · o.yaw 45 (v14.3): the tile seen from its corner, as the rooms of Baldur's Gate are drawn: its walls run along the
     diagonals and the front is made of TWO sides (the south-west and the south-east one). Everything is worked out in
     the tile's own axes, with the camera looking along VX, VY; only what goes out is turned.
   Out: groups (one per texture) for nwn_render.js, a catcher group, and the frame of the picture: the tile's centre
   (its foot) falls on a whole pixel, so pieces put 400 × 300 px apart (10 m at 40 px per metre) fit together.
   No DOM: also used in the tests. */
const NWNPIECE=(()=>{
  const MDL= typeof NWNMDL!=='undefined'? NWNMDL : require('./nwn_mdl.js');
  const EL=48.6*Math.PI/180, SE=Math.sin(EL), CE=Math.cos(EL);
  const CUT={b:null, e:null, m:2.0, q:0.0}, WALLS=['b','m','e','q'];
  const FLOOR_Z=0.25, LOW_Z=0.5, WALK_Z=0.6, WALK_D=0.45, LID_Z=1.2, BAND=-2.8, EDGE=4.4, CELL=0.25;
  const NOWALK=new Set([0,7,8,15,16,17,23,24]);                   // surfacemat.2da: not walked on (nonwalk, lava, pits, deep water…)
  const FLOORS=['a','p','q'], DEEP=50;                            // the floor: by itself · kept · left out

  function normalsOf(v, f, n){
    const o=new Float32Array(v.length);
    for(let i=0;i<f.length;i+=3){ const a=f[i]*3, b=f[i+1]*3, c=f[i+2]*3;
      const ux=v[b]-v[a], uy=v[b+1]-v[a+1], uz=v[b+2]-v[a+2], wx=v[c]-v[a], wy=v[c+1]-v[a+1], wz=v[c+2]-v[a+2];
      const nx=uy*wz-uz*wy, ny=uz*wx-ux*wz, nz=ux*wy-uy*wx;
      for(const k of [a,b,c]){ o[k]+=nx; o[k+1]+=ny; o[k+2]+=nz; } }
    return o;
  }

  /* model: the parsed MDL (NWNMDL.parse); o: {turn 0-3, wall 'e'|'m'|'q', ppm 40, dark(tex) → true for a black fill} */
  function build(model, o){
    o=Object.assign({turn:0, yaw:0, wall:'m', floor:'a', cave:false, ppm:40, dark:()=>false, catcher:true, lids:false, walkable:m=>!NOWALK.has(m)}, o||{});
    const W=MDL.worldMatrices(model), ang=(o.turn&3)*Math.PI/2, ca=Math.round(Math.cos(ang)), sa=Math.round(Math.sin(ang));
    const cutH=CUT[o.wall]===undefined? CUT.m : CUT[o.wall], bg=o.wall==='b';
    // the view: the way the camera looks along the ground (VX, VY) and the turn of what goes out
    const yaw=(+o.yaw||0)*Math.PI/180, yc=Math.cos(yaw), ys=Math.sin(yaw), VX=ys, VY=yc, corner=Math.abs(ys)>0.01;
    const rx=(x,y)=>yc*x-ys*y, ry=(x,y)=>ys*x+yc*y;
    // seen from the corner the edges of two tiles meet along a diagonal: 1 px more on each side, so no line shows between them
    const bleed=v=> corner && Math.abs(v)>4.97? v*1.005 : v;
    const meshes=[], stats={nodes:0, black:0, floor:0, kept:0, cut:0, gone:0, flatA:0, bumpA:0, deepA:0};
    // 1) every visible mesh in tile coordinates (metres, the tile's centre at 0,0, turned)
    const GN=Math.round(12/CELL), g0=-6, cellOf=(x,y)=>{ const i=Math.floor((x-g0)/CELL), j=Math.floor((y-g0)/CELL); return i>=0 && j>=0 && i<GN && j<GN? j*GN+i : -1; };
    // rasterise triangles (x,y of three corners) onto the 12 × 12 m grid of cells: fn(cell, barycentric weights)
    function raster(ax,ay,bx,by,cx,cy,fn){
      const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy); if(Math.abs(den)<1e-12) return;
      const i0=Math.max(0,Math.floor((Math.min(ax,bx,cx)-g0)/CELL)), i1=Math.min(GN-1,Math.floor((Math.max(ax,bx,cx)-g0)/CELL));
      const j0=Math.max(0,Math.floor((Math.min(ay,by,cy)-g0)/CELL)), j1=Math.min(GN-1,Math.floor((Math.max(ay,by,cy)-g0)/CELL));
      for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++){ const x=g0+(i+0.5)*CELL, y=g0+(j+0.5)*CELL;
        const l0=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/den, l1=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/den, l2=1-l0-l1;
        if(l0>=-0.02 && l1>=-0.02 && l2>=-0.02) fn(j*GN+i, l0, l1, l2); }
    }
    const tr=(M,lx,ly,lz,out,k)=>{ const mx=M[0]*lx+M[4]*ly+M[8]*lz+M[12], my=M[1]*lx+M[5]*ly+M[9]*lz+M[13], mz=M[2]*lx+M[6]*ly+M[10]*lz+M[14];
      out[k]=ca*mx-sa*my; out[k+1]=sa*mx+ca*my; out[k+2]=mz; };
    // the walk mesh (the tile's AABB node): the height of the ground people walk on, near ground level
    const walkZ=new Float32Array(GN*GN).fill(NaN);
    model.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || !me.aabb || !me.faces.length) return; const M=W[ni], v=me.verts, f=me.faces, Q=new Float32Array(9);
      for(let t=0;t<f.length;t+=3){ if(!o.walkable(me.mats[t/3]|0)) continue;
        for(let c=0;c<3;c++) tr(M, v[f[t+c]*3], v[f[t+c]*3+1], v[f[t+c]*3+2], Q, c*3);
        if(Math.max(Q[2],Q[5],Q[8])>WALK_Z+WALK_D) continue;
        raster(Q[0],Q[1],Q[3],Q[4],Q[6],Q[7],(k,l0,l1,l2)=>{ const z=l0*Q[2]+l1*Q[5]+l2*Q[8]; if(!(walkZ[k]>=z)) walkZ[k]=z; }); } });
    // the walk mesh whole, turned like the picture: where one stands and what blocks the way (nwn_rooms.js)
    const walk={P:[], M:[]};
    model.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || !me.aabb || !me.faces.length) return; const M=W[ni], v=me.verts, f=me.faces, q=[0,0,0];
      for(let t=0;t<f.length;t++){ tr(M, v[f[t]*3], v[f[t]*3+1], v[f[t]*3+2], q, 0); walk.P.push(rx(q[0],q[1]), ry(q[0],q[1]), q[2]); if(t%3===0) walk.M.push(me.mats[t/3]|0); } });
    const nearWalk=(x,y,z)=>{ const k=cellOf(x,y); return k>=0 && walkZ[k]===walkZ[k] && Math.abs(z-walkZ[k])<WALK_D; };
    model.nodes.forEach((N,ni)=>{
      const me=N.mesh; if(!me || me.aabb || !me.vN || !me.faces.length || (!me.render && !me.tex) || N.alpha<0.02 || (bg && me.tilefade)) return;
      stats.nodes++;
      const dark= me.tex? o.dark(me.tex) : !!(me.diffuse && me.diffuse[0]+me.diffuse[1]+me.diffuse[2]<0.12);
      const M=W[ni], v=me.verts, nn=me.normals || normalsOf(v, me.faces), n=me.vN, P=new Float32Array(n*3), Nn=new Float32Array(n*3), T=new Float32Array(n*2);
      for(let i=0;i<n;i++){
        tr(M, v[i*3], v[i*3+1], v[i*3+2], P, i*3);
        const ax=nn[i*3], ay=nn[i*3+1], az=nn[i*3+2];
        const bx=M[0]*ax+M[4]*ay+M[8]*az, by=M[1]*ax+M[5]*ay+M[9]*az, bz=M[2]*ax+M[6]*ay+M[10]*az;
        const qx=ca*bx-sa*by, qy=sa*bx+ca*by, l=Math.hypot(qx,qy,bz)||1;
        Nn[i*3]=qx/l; Nn[i*3+1]=qy/l; Nn[i*3+2]=bz/l;
        T[i*2]=me.uvs[i*2]||0; T[i*2+1]=me.uvs[i*2+1]||0;
      }
      meshes.push({N, me, P, Nn, T, F:me.faces, dark});
    });
    // 2) the floor (on the walk mesh near ground level, or flat at ground level) → the catcher, and a grid of where
    //    there is floor; black fill low down goes, black lids high up stay
    const grid=new Uint8Array(GN*GN), gridAt=(x,y)=>{ const k=cellOf(x,y); return k>=0 && grid[k]; };
    const CP=[];
    for(const m of meshes){ const P=m.P, F=m.F; m.isFloor=new Uint8Array(F.length/3);
      for(let t=0;t<F.length;t+=3){ const a=F[t]*3, b=F[t+1]*3, c=F[t+2]*3;
        const ux=P[b]-P[a], uy=P[b+1]-P[a+1], uz=P[b+2]-P[a+2], wx=P[c]-P[a], wy=P[c+1]-P[a+1], wz=P[c+2]-P[a+2];
        const nx=uy*wz-uz*wy, ny=uz*wx-ux*wz, nz=ux*wy-uy*wx, l=Math.hypot(nx,ny,nz);
        const z0=Math.min(P[a+2],P[b+2],P[c+2]), z1=Math.max(P[a+2],P[b+2],P[c+2]);
        if(m.dark){ if(bg) continue; if(!o.lids || z0<LID_Z){ m.isFloor[t/3]=2; stats.black++; } continue; }
        if(!o.loose && z1<=0.05 && (Math.max(P[a+1],P[b+1],P[c+1])<=-4.9 || (corner && Math.max(P[a],P[b],P[c])<=-4.9))){ m.isFloor[t/3]=3; stats.gone++; continue; }   // the south skirt below the ground
        if(l>1e-9 && z1<-0.6 && nz/l>0.5) stats.deepA+=l/2*(nz/l);
        const flat= l>1e-9 && ((Math.abs(nz/l)>0.95 && z0>-FLOOR_Z && z1<FLOOR_Z) || (nz/l>0.7 && z0>-LOW_Z && z1<LOW_Z));   // flat, or facing up just above the ground (a cave's rubble)
        const onWalk= !flat && l>1e-9 && Math.abs(nz/l)>0.5 && z1<WALK_Z && z0>-LOW_Z && nearWalk((P[a]+P[b]+P[c])/3,(P[a+1]+P[b+1]+P[c+1])/3,(z0+z1)/2)
          && nearWalk(P[a],P[a+1],P[a+2]) && nearWalk(P[b],P[b+1],P[b+2]) && nearWalk(P[c],P[c+1],P[c+2]);
        if(!flat && !onWalk) continue;
        m.isFloor[t/3]=1; stats.floor++; const ar=l/2*Math.abs(nz/l); if(flat) stats.flatA+=ar; else stats.bumpA+=ar;
        raster(P[a],P[a+1],P[b],P[b+1],P[c],P[c+1],k=>{ grid[k]=1; });
        CP.push(P[a],P[a+1],P[a+2], P[b],P[b+1],P[b+2], P[c],P[c+1],P[c+2]); } }
    // kept or left out: by itself, a cave or a tile with depth keeps it
    const fl= FLOORS.includes(o.floor)? o.floor : 'a', keepFloor= fl==='p' || (fl==='a' && (bg || o.cave || stats.deepA>DEEP));
    // a point hides the floor when, seen down the camera, the floor is behind it
    const hidesFloor=(x,y,z)=>{ if(!corner && Math.abs(x)>EDGE) return false; const k=z*CE/SE; return !!gridAt(x+k*VX, y+k*VY); };
    // 3) pieces of geometry (triangles sharing corners) that reach the south side of the tile
    for(const m of meshes){
      const P=m.P, F=m.F, n=P.length/3, par=new Int32Array(n).map((_,i)=>i), key=new Map();
      const find=i=>{ while(par[i]!==i){ par[i]=par[par[i]]; i=par[i]; } return i; }, join=(a,b)=>{ a=find(a); b=find(b); if(a!==b) par[a]=b; };
      for(let i=0;i<n;i++){ const k=Math.round(P[i*3]*50)+','+Math.round(P[i*3+1]*50)+','+Math.round(P[i*3+2]*50); const j=key.get(k); if(j===undefined) key.set(k,i); else join(i,j); }
      for(let t=0;t<F.length;t+=3) if(!m.isFloor[t/3]){ join(F[t],F[t+1]); join(F[t],F[t+2]); }
      const south=new Set(); for(let i=0;i<n;i++) if(P[i*3+1]<BAND || (corner && P[i*3]<BAND)) south.add(find(i));
      m.front=new Uint8Array(F.length/3);
      if(cutH===null) continue;
      for(let t=0;t<F.length;t+=3){ if(m.isFloor[t/3] || !south.has(find(F[t]))) continue;
        const V=[F[t],F[t+1],F[t+2]].map(i=>[P[i*3],P[i*3+1],P[i*3+2]]); if(Math.max(V[0][2],V[1][2],V[2][2])<=cutH+0.01) continue;
        const pts=[]; for(const p of V) if(p[2]>cutH) pts.push(p);
        for(let a=0;a<3;a++){ const p=V[a], q=V[(a+1)%3]; if(p[2]>cutH && q[2]>cutH) pts.push([(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2]);
          else if((p[2]>cutH)!==(q[2]>cutH)){ const k=(cutH-p[2])/(q[2]-p[2]); pts.push([p[0]+(q[0]-p[0])*k, p[1]+(q[1]-p[1])*k, cutH+0.05]); } }
        if(pts.length){ const c=pts.reduce((s,p)=>[s[0]+p[0]/pts.length, s[1]+p[1]/pts.length, s[2]+p[2]/pts.length],[0,0,0]); pts.push(c); }
        if(pts.some(p=>hidesFloor(p[0],p[1],p[2]))) m.front[t/3]=1; }
    }
    // 4) the groups: what is kept (front triangles cut at the height), by texture
    const groups=new Map(), box={x0:1e9,y0:1e9,z0:1e9,x1:-1e9,y1:-1e9,z1:-1e9};
    let vTop=-1e9, vBot=1e9, uL=-5, uR=5;
    const grow=(x,y,z)=>{ if(x<box.x0)box.x0=x; if(x>box.x1)box.x1=x; if(y<box.y0)box.y0=y; if(y>box.y1)box.y1=y; if(z<box.z0)box.z0=z; if(z>box.z1)box.z1=z;
      const vv=SE*y+CE*z; if(vv>vTop) vTop=vv; if(vv<vBot) vBot=vv; if(x<uL) uL=x; if(x>uR) uR=x; };
    for(const m of meshes){
      const me=m.me, N=m.N, tex=me.tex||'', k=tex+'|'+(N.alpha<0.98?'a':'o')+'|'+(me.shadow?1:0);
      let g=groups.get(k); if(!g){ g={tex, alpha:N.alpha, cast:me.shadow, P:[], N:[], T:[], K:[], tint:tex? [1,1,1] : me.diffuse.slice(), who:['piece']}; groups.set(k,g); }
      const P=m.P, Nn=m.Nn, T=m.T, F=m.F;
      const put=(p,nrm,uv)=>{ const bx=bleed(p[0]), by=bleed(p[1]), X=rx(bx,by), Y=ry(bx,by); g.P.push(X,Y,p[2]); g.N.push(rx(nrm[0],nrm[1]),ry(nrm[0],nrm[1]),nrm[2]); g.T.push(uv[0],uv[1]); grow(X,Y,p[2]); return g.P.length/3-1; };
      const vx=i=>({p:[P[i*3],P[i*3+1],P[i*3+2]], n:[Nn[i*3],Nn[i*3+1],Nn[i*3+2]], t:[T[i*2],T[i*2+1]]});
      for(let t=0;t<F.length;t+=3){ const fk=m.isFloor[t/3]; if(fk>1 || (fk===1 && !keepFloor)) continue;
        let poly=[vx(F[t]),vx(F[t+1]),vx(F[t+2])];
        if(m.front[t/3]){ stats.cut++;
          const out=[]; for(let a=0;a<poly.length;a++){ const A=poly[a], B=poly[(a+1)%poly.length], ia=A.p[2]<=cutH, ib=B.p[2]<=cutH;
            if(ia) out.push(A);
            if(ia!==ib){ const s=(cutH-A.p[2])/(B.p[2]-A.p[2]), L=(x,y)=>x+(y-x)*s;
              out.push({p:[L(A.p[0],B.p[0]),L(A.p[1],B.p[1]),cutH], n:[L(A.n[0],B.n[0]),L(A.n[1],B.n[1]),L(A.n[2],B.n[2])], t:[L(A.t[0],B.t[0]),L(A.t[1],B.t[1])]}); } }
          poly=out; if(poly.length<3){ stats.gone++; continue; } }
        const ids=poly.map(q=>put(q.p,q.n,q.t)); for(let i=1;i+1<ids.length;i++) g.K.push(ids[0],ids[i],ids[i+1]); stats.kept++; }
    }
    const list=[...groups.values()].filter(g=>g.K.length).map(g=>({...g, P:new Float32Array(g.P), N:new Float32Array(g.N), T:new Float32Array(g.T),
      K: g.P.length/3>65535? new Uint32Array(g.K) : new Uint16Array(g.K)}));
    // the catcher: the floor's triangles, only to show the shadows on it
    if(corner) for(let i=0;i<CP.length;i+=3){ const x=bleed(CP[i]), y=bleed(CP[i+1]); CP[i]=rx(x,y); CP[i+1]=ry(x,y); }
    if(o.catcher && !keepFloor && CP.length){ const n=CP.length/3, Nn=new Float32Array(n*3), K=n>65535? new Uint32Array(n) : new Uint16Array(n);
      for(let i=0;i<n;i++){ Nn[i*3+2]=1; K[i]=i; } list.push({tex:'', alpha:1, cast:false, catch:true, P:new Float32Array(CP), N:Nn, T:new Float32Array(n*2), K, tint:[1,1,1], who:['floor']}); }
    // the floor square is always in the picture: the tile's centre (its foot) at the same place of every piece
    for(const [x,y] of [[-5,-5],[5,-5],[-5,5],[5,5]]) grow(rx(x,y),ry(x,y),0);
    const ppm=o.ppm, Ux=Math.ceil(-uL*ppm)+2, Wp=Ux+Math.ceil(uR*ppm)+2, Vt=Math.ceil(vTop*ppm)+2, Hp=Vt+Math.ceil(-vBot*ppm)+2;
    return { groups:list, box, stats, empty:!stats.kept, frame:{x0:-Ux/ppm, top:Vt/ppm, W:Wp, H:Hp}, foot:[Ux,Vt], ppm, turn:o.turn&3, yaw:+o.yaw||0, wall:o.wall, floor:fl, keepFloor, walk };
  }
  // a scene for nwn_render.js: the BG light, sun and shadows
  const scene=(b)=>({ W:1, H:1, groups:b.groups, box:b.box, maxTop:0, walk:null, light:{amb:[0.42,0.44,0.5], dif:[1,0.93,0.8], shadows:true, interior:true, night:false} });
  return { build, scene, CUT, WALLS, FLOORS, DEEP, SE, CE };
})();
if(typeof module!=='undefined') module.exports=NWNPIECE;
