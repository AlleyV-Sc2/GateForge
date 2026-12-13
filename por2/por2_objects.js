"use strict";
/* Pool of Radiance objects (pillars, arches, bookcases, rocks, tables…): PoR2 draws them live in 3D on
   top of the rooms, so the room pictures don't have them. Here they are drawn with the game's own camera:
   · NAT  text model: bones (only offsets), segments (vertices in their bone's space, texture coords,
          triangles «f vertex texcoord» × 3) and the texture of every triangle list (an INK file);
   · INK  texture: 16-bit RGB 565 or ARGB 4444, 68-byte header (width at 52, height at 56);
   · where each object stands: the map's LMM (rooms of a game map) or Rand/MRK/UnitNNNN.mrk (random
     rooms); a record = position (3 floats) + 01 01 C0 03; +40 tilt, +44 turn (degrees), +62 model (8 chars);
   · every pixel of an object is tested against the room's depth buffer, so walls in front cover it, and
     takes the light of the floor it stands on (the rooms are lit by hand-placed lamps).
   Works in the browser and in Node (tests). */
const POR2OBJ=(()=>{
  const TW=1301.2164306640625, TH=2001.86865234375, K=1664/TW, S=0.5, C=0.8660254, A=4.931, Q0=13256.0, ZS=7.2818, FLOOR=-143.9;
  const LIGHT=(()=>{ const l=[-0.3,-0.5,0.8], n=Math.hypot(...l); return l.map(v=>v/n); })();
  /* ---------- bone matrices: 3×4, rows; a bone = its offset «t» and its turn «e» (degrees x y z, R = Rz · Ry · Rx) */
  const mulM=(a,b)=>{ const r=new Array(12); for(let i=0;i<3;i++){ for(let j=0;j<3;j++) r[i*4+j]=a[i*4]*b[j]+a[i*4+1]*b[4+j]+a[i*4+2]*b[8+j]; r[i*4+3]=a[i*4]*b[3]+a[i*4+1]*b[7]+a[i*4+2]*b[11]+a[i*4+3]; } return r; };
  const localM=(t,e)=>{ const [x,y,z]=(e||[0,0,0]).map(v=>v*Math.PI/180), cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y),cz=Math.cos(z),sz=Math.sin(z);
    return [cz*cy, cz*sy*sx-sz*cx, cz*sy*cx+sz*sx, t[0], sz*cy, sz*sy*sx+cz*cx, sz*sy*cx-cz*sx, t[1], -sy, cy*sx, cy*cx, t[2]]; };
  const ID=[1,0,0,0, 0,1,0,0, 0,0,1,0];
  function boneWorld(bones){ const W=new Map();
    const f=b=>{ if(W.has(b)) return W.get(b); const B=bones.get(b); if(!B) return ID; const L=localM(B.t||[0,0,0], B.e), r= B.parent? mulM(f(B.parent),L) : L; W.set(b,r); return r; };
    return f; }
  /* ---------- NAT */
  function parseNat(text){
    const s=String(text), bones=new Map(), stack=[]; let pending=null;
    const gi=s.search(/geometry_(seg|physique)/), hier=s.slice(s.indexOf('hierarchy'), gi<0? s.length : gi);
    const re=/(bone\s+(\S+))|(\{)|(\})|(\b([te])\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+))/g; let m;
    while((m=re.exec(hier))){
      if(m[1]) pending=m[2];
      else if(m[3]){ if(pending!=null){ const parent=[...stack].reverse().find(x=>x)||null; bones.set(pending,{parent,t:[0,0,0]}); stack.push(pending); pending=null; } else stack.push(null); }
      else if(m[4]) stack.pop();
      else if(m[5]){ const b=stack[stack.length-1]; if(b) bones.get(b)[m[6]]=[+m[7],+m[8],+m[9]]; }
    }
    const world=b=>{ const p=[0,0,0]; while(b && bones.has(b)){ const t=bones.get(b).t; p[0]+=t[0]; p[1]+=t[1]; p[2]+=t[2]; b=bones.get(b).parent; } return p; };
    const partsOf=blk=>{ const parts=[], pre=/texture\s+(\S+)\s*polyList\s+\d+\s*\{([^}]*)\}/g; let pm;
      while((pm=pre.exec(blk))){ const F=[]; for(const l of pm[2].split('\n')){ const p=l.trim().split(/\s+/); if(p[0]==='f') F.push(+p[1],+p[2]); }
        const n=F.length-F.length%6; const tex=pm[1].toLowerCase(); parts.push({tex:tex.replace(/\.tga$/,''), F:Int32Array.from(F.slice(0,n)), fx:/\.(avi|ifl)$/.test(tex)}); }
      return parts; };
    const texList=blk=>{ const T=[], tl=blk.match(/textList\s+\d+\s*\{([^}]*)\}/); if(tl) for(const l of tl[1].split('\n')){ const p=l.trim().split(/\s+/); if(p[0]==='t') T.push(+p[1],+p[2]); } return new Float32Array(T); };
    const segs=[];
    // skinned models (flag, vine ladder, portal, orrery…): every vertex hangs from one or more bones
    // (offset in the bone's space, with a weight); the bones carry turns («e», degrees) as well
    const gp=s.indexOf('geometry_physique');
    if(gp>=0){
      const Wm=boneWorld(bones), body=s.slice(gp), pre=/physique\s*\{/g;
      while((m=pre.exec(body))){
        let i=pre.lastIndex, d=1; while(d && i<body.length){ const ch=body[i]; if(ch==='{') d++; else if(ch==='}') d--; i++; }
        const blk=body.slice(pre.lastIndex,i-1), tli=blk.indexOf('textList'), vpart=tli<0? blk : blk.slice(0,tli), V=[], vre=/v_phys\s+\d+\s*\{([^}]*)\}/g; let vm;
        while((vm=vre.exec(vpart))){ let x=0,y=0,z=0,ws=0;
          for(const l of vm[1].split('\n')){ const p=l.trim().split(/\s+/); if(p[0]!=='xyz') continue; const w=+p[2], a=+p[3], b=+p[4], c=+p[5], M=Wm(p[1]);
            x+=w*(M[0]*a+M[1]*b+M[2]*c+M[3]); y+=w*(M[4]*a+M[5]*b+M[6]*c+M[7]); z+=w*(M[8]*a+M[9]*b+M[10]*c+M[11]); ws+=w; }
          if(ws>0){ x/=ws; y/=ws; z/=ws; } V.push(x,y,z); }
        const Vf=new Float32Array(V); segs.push({name:'physique', V:Vf, L:Vf, bone:null, T:texList(blk), parts:partsOf(blk), skin:true});
        pre.lastIndex=i; }
    }
    const g=s.indexOf('geometry_seg'); if(g<0) return {segs, bones};
    const body=s.slice(g), sre=/seg\s+(\S+)\s*\{/g;
    while((m=sre.exec(body))){
      let i=sre.lastIndex, d=1; while(d && i<body.length){ const ch=body[i]; if(ch==='{') d++; else if(ch==='}') d--; i++; }
      const blk=body.slice(sre.lastIndex,i-1), off=world(m[1]);
      const vl=blk.match(/vertList\s+\d+\s*\{([^}]*)\}/), tl=blk.match(/textList\s+\d+\s*\{([^}]*)\}/);
      const V=[], T=[];
      if(vl) for(const l of vl[1].split('\n')){ const p=l.trim().split(/\s+/); if(p[0]==='v') V.push(+p[1]+off[0],+p[2]+off[1],+p[3]+off[2]); }
      if(tl) for(const l of tl[1].split('\n')){ const p=l.trim().split(/\s+/); if(p[0]==='t') T.push(+p[1],+p[2]); }
      const parts=partsOf(blk);
      const Lv=new Float32Array(V.length); for(let k=0;k<V.length;k+=3){ Lv[k]=V[k]-off[0]; Lv[k+1]=V[k+1]-off[1]; Lv[k+2]=V[k+2]-off[2]; }
      segs.push({name:m[1], V:new Float32Array(V), L:Lv, bone:bones.has(m[1])? m[1] : null, T:new Float32Array(T), parts});
      sre.lastIndex=i;
    }
    return {segs, bones};
  }
  /* ---------- animations (doors, chests…): CNB = list of NAB; a NAB key «frar» = time + 3 floats + 3 angles (degrees, x y z) */
  function cnb(d){
    const u32=o=>d[o]|d[o+1]<<8|d[o+2]<<16|(d[o+3]<<24>>>0), n=u32(0), E=[];
    for(let i=0;i<n && 8+i*56+56<=d.length;i++){ let nm=''; for(let k=0;k<52;k++){ const c=d[8+i*56+k]; if(!c) break; nm+=String.fromCharCode(c); } E.push({name:nm.toLowerCase(), off:u32(8+i*56+52)}); }
    E.sort((a,b)=>a.off-b.off); const out=new Map();
    E.forEach((e,i)=>{ const end= i+1<E.length? E[i+1].off : d.length; if(e.off<end && end<=d.length) out.set(e.name, d.subarray(e.off,end)); });
    return out;
  }
  // the last pose of an animation: bone → [rx, ry, rz] (degrees)
  function nabFinal(b){
    if(!b || b[0]!==0x4e || b[1]!==0x41 || b[2]!==0x42) return null;
    const V=new DataView(b.buffer,b.byteOffset,b.byteLength), tag=p=>String.fromCharCode(b[p],b[p+1],b[p+2],b[p+3]), out=new Map();
    let p=4; while(p+4<=b.length && tag(p)!=='anim') p++; p+=8;
    while(p+4<=b.length){
      const t=tag(p); if(t==='done'){ p+=4; continue; } if(t!=='node' && t!=='tode') break;
      let e=p+4; while(e<b.length && b[e]) e++; let name=''; for(let k=p+4;k<e;k++) name+=String.fromCharCode(b[k]); p=e+1+4;
      while(p+4<=b.length){ const k=tag(p);
        if(k==='frar'){ out.set(name,[V.getFloat32(p+20,true),V.getFloat32(p+24,true),V.getFloat32(p+28,true)]); p+=32; }
        else if(k==='frat' || k==='fras') p+=20; else break; } }
    return out;
  }
  // the model in a pose: bone → [rx, ry, rz] degrees, turned about the bone's own origin (children follow)
  function pose(M,rots){
    if(!M.bones || !rots) return M;
    const W=new Map();
    const world=b=>{ if(W.has(b)) return W.get(b); const B=M.bones.get(b), L=localM(B.t, rots.get(b)), r= B.parent? mulM(world(B.parent),L) : L; W.set(b,r); return r; };
    return {bones:M.bones, segs:M.segs.map(sg=>{ if(!sg.bone) return sg; const m=world(sg.bone), V=new Float32Array(sg.L.length);
      for(let k=0;k<V.length;k+=3){ const x=sg.L[k],y=sg.L[k+1],z=sg.L[k+2]; V[k]=m[0]*x+m[1]*y+m[2]*z+m[3]; V[k+1]=m[4]*x+m[5]*y+m[6]*z+m[7]; V[k+2]=m[8]*x+m[9]*y+m[10]*z+m[11]; }
      return {...sg, V}; })};
  }
  /* ---------- INK texture → {w,h,data RGBA} (rows as stored; v=1 is the first row) */
  function inkTex(d){
    if(!d || d.length<68) return null;
    const u32=o=>d[o]|d[o+1]<<8|d[o+2]<<16|(d[o+3]<<24>>>0), w=u32(52), h=u32(56), argb=u32(16)!==0;
    if(!w||!h||d.length<68+w*h*2) return null;
    const out=new Uint8ClampedArray(w*h*4);
    for(let i=0;i<w*h;i++){ const v=d[68+i*2]|d[69+i*2]<<8, o=i*4;
      if(argb){ out[o]=((v>>8)&15)*17; out[o+1]=((v>>4)&15)*17; out[o+2]=(v&15)*17; out[o+3]=((v>>12)&15)*17; }
      else { out[o]=((v>>11)&31)*255/31; out[o+1]=((v>>5)&63)*255/63; out[o+2]=(v&31)*255/31; out[o+3]=255; } }
    return {w,h,data:out};
  }
  /* ---------- objects of a map file (LMM / MRK) */
  function records(d){
    const out=[], seen=new Set(), V=new DataView(d.buffer,d.byteOffset,d.byteLength);
    for(let m=12;m+70<=d.length;m++){
      if(d[m]!==1||d[m+1]!==1||d[m+2]!==0xc0||d[m+3]!==3) continue;
      let name=''; for(let k=0;k<8;k++){ const c=d[m+62+k]; if(!c) break; name+=String.fromCharCode(c); }
      if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue;
      const x=V.getFloat32(m-12,true), y=V.getFloat32(m-8,true), z=V.getFloat32(m-4,true);
      if(!isFinite(x)||!isFinite(y)||!isFinite(z)) continue;
      const key=name.toLowerCase()+'|'+x.toFixed(1)+'|'+y.toFixed(1); if(seen.has(key)) continue; seen.add(key);
      out.push({name:name.toLowerCase(), x, y, z, rot:V.getInt16(m+44,true), tilt:V.getInt16(m+40,true), type:V.getUint32(m+70,true)});
    }
    return out;
  }
  // objects of every piece of a game map: {pieceName → [{name, fu, fv, z, rot}]} (foot offset inside the piece, map px)
  function byPiece(layout, recs){
    const out=new Map(), rows=layout.rows;
    for(const o of recs){
      const U=o.x*K, V=rows*1280-K*(0.5*o.y+C*o.z), c=Math.floor(U/1664), r=Math.floor(V/1280);
      if(c<0||r<0||c>=layout.cols||r>=rows) continue;
      const n=layout.at(c,r); if(!n) continue;
      const lx=o.x-c*TW, ly=o.y-(rows-1-r)*TH;
      if(!out.has(n)) out.set(n,[]);
      out.get(n).push({name:o.name, fu:lx*K, fv:1280-K*(0.5*ly+C*o.z), z:o.z, rot:o.rot});
    }
    return out;
  }
  // objects of a random room (MRK: room-local positions)
  const unitObjects=recs=>recs.map(o=>({name:o.name, fu:o.x*K, fv:1280-K*(0.5*o.y+C*o.z), z:o.z, rot:o.rot}));
  /* ---------- drawing */
  // screen offsets of the model turned by rot (degrees): per vertex du, dv (map px from the foot) and dz (world)
  function placeModel(M,rot){
    const th=rot*Math.PI/180, c=Math.cos(th), s=Math.sin(th), segs=[];
    let u0=Infinity,v0=Infinity,u1=-Infinity,v1=-Infinity;
    for(const sg of M.segs){ const n=sg.V.length/3, P=new Float32Array(n*3), Q=new Float32Array(n*3);
      for(let i=0;i<n;i++){ const x=sg.V[i*3], y=sg.V[i*3+1], z=sg.V[i*3+2], X=x*c-y*s, Y=x*s+y*c;
        P[i*3]=X; P[i*3+1]=Y; P[i*3+2]=z; const du=X*K, dv=-K*(0.5*Y+C*z); Q[i*3]=du; Q[i*3+1]=dv; Q[i*3+2]=z;
        if(du<u0)u0=du; if(du>u1)u1=du; if(dv<v0)v0=dv; if(dv>v1)v1=dv; }
      segs.push({sg,P,Q}); }
    return {segs, box:[Math.floor(u0)-1,Math.floor(v0)-1,Math.ceil(u1)+1,Math.ceil(v1)+1]};
  }
  /* render one object. o = {model M, rot, z, footU, footV (map px, integers)}
     depthAt(U,V) → room depth at that map pixel or NaN (nothing there: always visible)
     lightAt(U,V) → light factor of the floor at that pixel (1 = full)
     texOf(name) → texture or null
     → {x, y, w, h, rgba (Uint8ClampedArray), cov (pixels drawn)} in map px */
  function render(o, depthAt, lightAt, texOf){
    const pm=placeModel(o.M,o.rot), [bx0,by0,bx1,by1]=pm.box, w=bx1-bx0+1, h=by1-by0+1;
    const rgba=new Uint8ClampedArray(w*h*4), zb=new Float32Array(w*h).fill(Infinity), bg=new Float32Array(w*h), lt=new Float32Array(w*h).fill(-1);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const d=depthAt(o.footU+bx0+x, o.footV+by0+y); bg[y*w+x]= isNaN(d)? Infinity : d+3; }
    let cov=0;
    for(const {sg,P,Q} of pm.segs) for(const part of sg.parts){
      if(part.fx) continue;                                   // flames and glows (animated textures): not drawn here
      const T=texOf(part.tex), F=part.F;
      for(let f=0;f<F.length;f+=6){
        const i0=F[f], i1=F[f+2], i2=F[f+4], t0=F[f+1], t1=F[f+3], t2=F[f+5];
        if(i0*3+2>=P.length||i1*3+2>=P.length||i2*3+2>=P.length) continue;
        // face light (both sides)
        const ax=P[i1*3]-P[i0*3], ay=P[i1*3+1]-P[i0*3+1], az=P[i1*3+2]-P[i0*3+2], cx=P[i2*3]-P[i0*3], cy=P[i2*3+1]-P[i0*3+1], cz=P[i2*3+2]-P[i0*3+2];
        let nx=ay*cz-az*cy, ny=az*cx-ax*cz, nz=ax*cy-ay*cx; const ln=Math.hypot(nx,ny,nz); if(ln<1e-9) continue;
        const sh=0.35+0.65*Math.abs((nx*LIGHT[0]+ny*LIGHT[1]+nz*LIGHT[2])/ln);
        const x0=Q[i0*3]-bx0, y0=Q[i0*3+1]-by0, x1=Q[i1*3]-bx0, y1=Q[i1*3+1]-by0, x2=Q[i2*3]-bx0, y2=Q[i2*3+1]-by0;
        const den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2); if(Math.abs(den)<1e-9) continue;
        const z0=o.z+Q[i0*3+2], z1=o.z+Q[i1*3+2], z2=o.z+Q[i2*3+2];
        const X0=P[i0*3],Y0=P[i0*3+1],X1=P[i1*3],Y1=P[i1*3+1],X2=P[i2*3],Y2=P[i2*3+1];
        const uv=(t,k)=> sg.T.length>t*2+k ? sg.T[t*2+k] : 0;
        const u0=uv(t0,0),v0=uv(t0,1),u1=uv(t1,0),v1=uv(t1,1),u2=uv(t2,0),v2=uv(t2,1);
        const xa=Math.max(0,Math.floor(Math.min(x0,x1,x2))), xb=Math.min(w-1,Math.ceil(Math.max(x0,x1,x2))), ya=Math.max(0,Math.floor(Math.min(y0,y1,y2))), yb=Math.min(h-1,Math.ceil(Math.max(y0,y1,y2)));
        for(let py=ya;py<=yb;py++){ const yy=py+0.5;
          for(let px=xa;px<=xb;px++){ const xx=px+0.5;
            const l0=((y1-y2)*(xx-x2)+(x2-x1)*(yy-y2))/den, l1=((y2-y0)*(xx-x2)+(x0-x2)*(yy-y2))/den, l2=1-l0-l1;
            if(l0<-1e-6||l1<-1e-6||l2<-1e-6) continue;
            const zz=l0*z0+l1*z1+l2*z2, V=o.footV+by0+py, dz=Q0-ZS*zz-A*(((V%1280)+1280)%1280), k=py*w+px;
            if(!(dz<=bg[k]) || dz>=zb[k]) continue;
            let r=160,g=160,b=160;
            if(T){ const tu=l0*u0+l1*u1+l2*u2, tv=l0*v0+l1*v1+l2*v2, fx=tu*T.w-0.5, fy=(1-tv)*T.h-0.5, ix=Math.floor(fx), iy=Math.floor(fy), axx=fx-ix, ayy=fy-iy;
              const at=(X,Y)=>((((Y%T.h)+T.h)%T.h)*T.w+(((X%T.w)+T.w)%T.w))*4, a=at(ix,iy), bq=at(ix+1,iy), cq=at(ix,iy+1), dq=at(ix+1,iy+1), D=T.data;
              const mix=j=>(D[a+j]*(1-axx)+D[bq+j]*axx)*(1-ayy)+(D[cq+j]*(1-axx)+D[dq+j]*axx)*ayy;
              if(mix(3)<128) continue; r=mix(0); g=mix(1); b=mix(2); }
            // light of the floor under this point of the object
            const wx=l0*X0+l1*X1+l2*X2, wy=l0*Y0+l1*Y1+l2*Y2;
            const fU=o.footU+wx*K, fV=o.footV-K*(0.5*wy+C*(FLOOR-o.z));
            const L=lightAt(fU,fV), f=sh*L;
            zb[k]=dz; const q=k*4; rgba[q]=r*f; rgba[q+1]=g*f; rgba[q+2]=b*f; if(!rgba[q+3]) cov++; rgba[q+3]=255;
          } } } }
    return {x:o.footU+bx0, y:o.footV+by0, w, h, rgba, cov, box:pm.box};
  }
  // the object cut by a horizontal plane at height zPlane (world): segments [x0,y0,x1,y1,…] relative to its foot
  function slice(M,rot,zBase,zPlane){
    const th=rot*Math.PI/180, c=Math.cos(th), s=Math.sin(th), out=[];
    for(const sg of M.segs){ const V=sg.V;
      for(const part of sg.parts){ const F=part.F;
        for(let f=0;f<F.length;f+=6){ const ix=[F[f],F[f+2],F[f+4]]; if(ix.some(i=>i*3+2>=V.length)) continue;
          const p=ix.map(i=>[V[i*3]*c-V[i*3+1]*s, V[i*3]*s+V[i*3+1]*c, zBase+V[i*3+2]]), pts=[];
          for(let k=0;k<3;k++){ const a=p[k], b=p[(k+1)%3]; if((a[2]-zPlane)*(b[2]-zPlane)<0){ const t=(zPlane-a[2])/(b[2]-a[2]); pts.push(a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])); } }
          if(pts.length===4) out.push(...pts); } } }
    return out;
  }
  function height(M){ let z0=Infinity,z1=-Infinity; for(const sg of M.segs) for(let i=2;i<sg.V.length;i+=3){ z0=Math.min(z0,sg.V[i]); z1=Math.max(z1,sg.V[i]); } return z1>z0? z1-z0 : 0; }
  // floor light of a room: luminance of its floor, blurred, at ¼ size; 1 = the brightest floor of the room
  function lightMap(rgba,depth,W,H){
    const q=4, w=W/q, h=H/q, num=new Float32Array(w*h), den=new Float32Array(w*h);
    for(let y=0;y<H;y++){ const zr=y; for(let x=0;x<W;x++){ const i=y*W+x, d=depth[i]; if(d===0xFFFF) continue; const z=(Q0-(d+A*zr))/ZS; if(Math.abs(z-FLOOR)>=10) continue;
      const j=((y/q)|0)*w+((x/q)|0); num[j]+=(rgba[i*4]+rgba[i*4+1]+rgba[i*4+2])/3; den[j]+=1; } }
    const box=(a,r)=>{                                     // box blur (window 2r+1, clipped at the edges), rows then columns
      const pre=new Float64Array(Math.max(w,h)+1);
      for(let y=0;y<h;y++){ const o=y*w; pre[0]=0; for(let x=0;x<w;x++) pre[x+1]=pre[x]+a[o+x]; for(let x=0;x<w;x++) a[o+x]=pre[Math.min(w,x+r+1)]-pre[Math.max(0,x-r)]; }
      for(let x=0;x<w;x++){ pre[0]=0; for(let y=0;y<h;y++) pre[y+1]=pre[y]+a[y*w+x]; for(let y=0;y<h;y++) a[y*w+x]=pre[Math.min(h,y+r+1)]-pre[Math.max(0,y-r)]; }
    };
    const blur=a=>{ box(a,6); box(a,6); box(a,6); };
    blur(num); blur(den);
    const L=new Float32Array(w*h), vals=[];
    for(let j=0;j<w*h;j++){ L[j]= den[j]>1e-3 ? num[j]/den[j] : 0; if(den[j]>1) vals.push(L[j]); }
    vals.sort((a,b)=>a-b); const ref=vals.length? vals[Math.floor(vals.length*0.97)] : 255;
    for(let j=0;j<w*h;j++) L[j]=Math.min(1,Math.max(0.12, L[j]/(ref||1)))*1.25;
    return {w,h,q,L, at:(x,y)=>{ const i=Math.min(w-1,Math.max(0,(x/q)|0)), j=Math.min(h-1,Math.max(0,(y/q)|0)); return L[j*w+i]; }};
  }
  return { parseNat, inkTex, records, byPiece, unitObjects, placeModel, render, lightMap, slice, height, cnb, nabFinal, pose, K, TW, TH, C, S, FLOOR };
})();
if(typeof window!=='undefined') window.POR2OBJ=POR2OBJ;
if(typeof module!=='undefined') module.exports=POR2OBJ;
