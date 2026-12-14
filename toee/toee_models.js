"use strict";
/* ============================================================ ToEE OBJECTS: what the game draws in 3D on top of a map
   (trees, furniture, doors, chests, statues…)
   · objects: the static ones at the end of each sector (.sec) and the mobile ones (maps/<map>/*.mob),
     same format (after OpenTemple's GameObject.Load): u32 0x77, prototype id (24 bytes), object id
     (24), u32 type, u16 count, a bitmap of the fields it has (32-bit blocks), then those fields in
     order; field list and types in toee/toee_fields.js;
   · rules/protos.tab: the prototype of every object (tab-separated; column 34 = its 3D model,
     column 6 = size %, column 20 = flags); art/meshes/meshes.mes: model number → file;
   · .skm: i32 bones, bone start, materials, material start (128-byte .mdf names), vertices, vertex
     start (80 bytes: position xyzw, normal xyzw, uv, …), faces, face start (8 bytes: material, 3
     vertices); .mdf: text, «Texture "x.tga"»; .tga: plain or RLE, 24 / 32 bits;
   · placement (OpenTemple's AnimatedModelAdapter): mirror x, turn about the up axis by
     rotation − 135°, scale by size %, move to the tile centre + offsets (inches).
   Drawn with the game's camera (toee/toee_formats.js); a pixel is hidden where a clipping mesh is
   nearer the camera, as in the game. Works in the browser and in Node. */
const TOEEM=(()=>{
  const F_=typeof TOEEF!=='undefined'? TOEEF : require('./toee_formats.js');
  const FD=typeof TOEEFIELDS!=='undefined'? TOEEFIELDS : require('./toee_fields.js');
  const TYPES=['portal','container','scenery','projectile','weapon','ammo','armor','money','food','scroll','key','written','generic','pc','npc','trap','bag'];
  const SECT={0:['portal'],1:['container'],2:['scenery'],3:['projectile'],4:['item','weapon'],5:['item','ammo'],6:['item','armor'],7:['item','money'],8:['item','food'],
    9:['item','scroll'],10:['item','key'],11:['item','written'],12:['item','generic'],13:['critter','pc'],14:['critter','npc'],15:['trap'],16:['item','bag']};
  const IDX=new Map(FD.map((f,i)=>[f[0],i]));
  const fieldsOf=new Map(), blocksOf=new Map();
  for(let t=0;t<TYPES.length;t++){ const L=[]; for(let f=IDX.get('begin')+1; f<IDX.get('end'); f++) L.push(f);
    for(const s of SECT[t]) for(let f=IDX.get(s+'_begin')+1; f<IDX.get(s+'_end'); f++) L.push(f);
    fieldsOf.set(t,L); blocksOf.set(t, Math.max(...L.map(f=>((f-1)>>5)))+1); }
  /* ---------- one object */
  function readObject(u8,p){
    const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
    if(v.getUint32(p,true)!==0x77) throw new Error('objeto de ToEE roto');
    const protoKind=v.getUint16(p+4,true), proto= protoKind===1? v.getUint16(p+12,true) : null;
    const t=v.getUint32(p+52,true), cnt=v.getUint16(p+56,true), nb=blocksOf.get(t); if(nb==null) throw new Error('tipo de objeto '+t);
    const bm=[]; for(let i=0;i<nb;i++) bm.push(v.getUint32(p+58+i*4,true));
    let q=p+58+nb*4, n=0; const o={type:TYPES[t], proto};
    for(const f of fieldsOf.get(t)){ if(!(bm[(f-1)>>5] & (1<<((f-1)&31)))) continue;
      const [name,ty]=FD[f]; let val=null;
      switch(ty){
        case 'Int32': val=v.getInt32(q,true); q+=4; break;
        case 'Float32': val=v.getFloat32(q,true); q+=4; break;
        case 'Int64': if(u8[q]){ val=[v.getUint32(q+1,true), v.getUint32(q+5,true)]; q+=9; } else q+=1; break;
        case 'Obj': q+= u8[q]? 25 : 1; break;
        case 'String': if(u8[q]){ const len=v.getInt32(q+1,true); q+=5+len+1; } else q+=1; break;
        default:                                       // arrays: elem size, count, (unused), data, bitmap blocks
          if(u8[q]){ const es=v.getInt32(q+1,true), c=v.getInt32(q+5,true); let r=q+13;
            if(ty==='Int32Array' && es===4){ val=[]; for(let i=0;i<c;i++) val.push(v.getInt32(r+i*4,true)); }
            r+=es*c; const blocks=v.getInt32(r,true); q=r+4+blocks*4; } else q+=1;
      }
      o[name]=val; n++; }
    if(n!==cnt) throw new Error('objeto de ToEE: campos '+n+' ≠ '+cnt);
    return {o, end:q};
  }
  // the static objects of a sector: they follow the tiles and a few small sections; the count is at the end
  function sectorObjects(u8){
    const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); let p=0; const nl=v.getInt32(0,true); p=4;
    for(let i=0;i<nl;i++){ const fl=v.getInt32(p+8,true); p+=0x40; if(fl&0x10) p+=8; else if(fl&0x40) p+=0x2C; }
    p+=4096*16; const roof=v.getInt32(p,true); p+=4; if(roof!==1) p+=0x400;
    const sh=v.getInt32(p,true); p+=4;
    if(sh!==0xAA0000){ if(sh>=0xAA0001){ const n=v.getInt32(p,true); p+=4+n*24; } if(sh>=0xAA0002) p+=12; if(sh>=0xAA0003) p+=24; }
    const cnt=v.getInt32(u8.length-4,true), out=[];
    for(let i=0;i<cnt;i++){ const r=readObject(u8,p); out.push(r.o); p=r.end; }
    return out;
  }
  /* ---------- prototypes and model names */
  function protos(text){
    const out=new Map();
    for(const line of text.split('\n')){ const c=line.replace(/\r$/,'').split('\t'); const id=+c[0]; if(!c[0] || !isFinite(id)) continue;
      out.set(id,{id, type:c[1]||'', scale:+c[6]||100, flags:c[20]||'', mesh:+c[34]||0, rot:+c[31]||0}); }
    return out;
  }
  // where an object stands and how it is turned and sized (its own fields first, then its prototype's)
  function place(o,P){
    const L=o.location; if(!L) return null;
    const tx=L[0], ty=L[1];
    return {X:tx*F_.T+F_.T/2+(o.offset_x||0), Z:ty*F_.T+F_.T/2+(o.offset_y||0), h:o.offset_z||0,
      rot: o.rotation!=null? o.rotation : (P? P.rot : 0), scale:(o.model_scale!=null? o.model_scale : (P? P.scale : 100))/100,
      mesh:o.base_mesh!=null && o.base_mesh>0? o.base_mesh : (P? P.mesh : 0)};
  }
  const HIDE=0x1|0x2|0x100|0x200;
  const PFLAG={OF_DESTROYED:1, OF_OFF:2, OF_FLAT:4, OF_DONTDRAW:0x100, OF_INVISIBLE:0x200, OF_NO_BLOCK:0x400, OF_DONTLIGHT:0x100000};
  const protoFlags=P=>{ let f=0; for(const n of String(P&&P.flags||'').split(/[\x0b|\s]+/)) f|=PFLAG[n]||0; return f; };
  const flagsOf=(o,P)=> o.flags!=null? (o.flags>>>0) : protoFlags(P);
  const drawn=(o,P)=> !(flagsOf(o,P)&HIDE);
  /* ---------- models */
  function skm(u8){
    const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength), h=[]; for(let i=0;i<8;i++) h.push(v.getInt32(i*4,true));
    const [,, nm, ms, nv, vs, nf, fs]=h, mats=[];
    for(let i=0;i<nm;i++){ let s=''; for(let k=0;k<128;k++){ const c=u8[ms+i*128+k]; if(!c) break; s+=String.fromCharCode(c); } mats.push(s.replace(/\\/g,'/')); }
    const V=new Float32Array(nv*3), N=new Float32Array(nv*3), UV=new Float32Array(nv*2);
    for(let i=0;i<nv;i++){ const b=vs+i*80; V[i*3]=v.getFloat32(b,true); V[i*3+1]=v.getFloat32(b+4,true); V[i*3+2]=v.getFloat32(b+8,true);
      N[i*3]=v.getFloat32(b+16,true); N[i*3+1]=v.getFloat32(b+20,true); N[i*3+2]=v.getFloat32(b+24,true); UV[i*2]=v.getFloat32(b+32,true); UV[i*2+1]=v.getFloat32(b+36,true); }
    const Fc=new Int16Array(nf*4); for(let i=0;i<nf*4;i++) Fc[i]=v.getInt16(fs+i*2,true);
    return {mats, V, N, UV, F:Fc};
  }
  function mdf(text){
    const m=text.match(/texture\s+(?:\d+\s+)?"([^"]+)"/i);
    return {tex: m? m[1].replace(/\\/g,'/') : null, notlit:/\bnotlit/i.test(text), add:/materialblendtype\s+add/i.test(text) || /blendtype\s+add\b/i.test(text),
      alpha:/materialblendtype\s+alpha/i.test(text), overlay:/\bdisablez\b/i.test(text)};
  }
  function tga(u8){
    const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength), idl=u8[0], type=u8[2], w=v.getUint16(12,true), h=v.getUint16(14,true), bpp=u8[16], desc=u8[17];
    if(!(type===2||type===10) || !(bpp===24||bpp===32) || !w || !h) return null;
    const px=bpp>>3, out=new Uint8ClampedArray(w*h*4), top=!!(desc&0x20); let p=18+idl+(u8[1]? v.getUint16(5,true)*Math.ceil(u8[7]/8) : 0), i=0;
    const put=(k,b)=>{ const x=k%w, y=(k/w)|0, row= top? y : h-1-y, o=(row*w+x)*4; out[o]=u8[b+2]; out[o+1]=u8[b+1]; out[o+2]=u8[b]; out[o+3]= px===4? u8[b+3] : 255; };
    if(type===2){ for(;i<w*h;i++){ put(i,p); p+=px; } }
    else while(i<w*h && p<u8.length){ const c=u8[p++], n=(c&127)+1;
      if(c&128){ for(let k=0;k<n&&i<w*h;k++) put(i++,p); p+=px; } else for(let k=0;k<n&&i<w*h;k++){ put(i++,p); p+=px; } }
    return {w,h,data:out};
  }
  /* ---------- drawing: world (inches) → map px with the game's camera; depth grows away from it */
  const DZ=(X,Z,h)=>-0.7*h-0.505*(X+Z);
  const LIGHT=(()=>{ const l=[-0.4,0.8,0.45], n=Math.hypot(...l); return l.map(x=>x/n); })();
  // the model laid on the map: per vertex [map x, map y, depth, light]
  function layout(M,pl,R){
    const n=M.V.length/3, P=new Float32Array(n*4), th=pl.rot-2.3561945, c=Math.cos(th), s=Math.sin(th);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(let i=0;i<n;i++){ const x=-M.V[i*3]*pl.scale, y=M.V[i*3+1]*pl.scale, z=M.V[i*3+2]*pl.scale;
      const X=pl.X+x*c+z*s, Z=pl.Z-x*s+z*c, h=pl.h+y;
      const gx=F_.gX(X,Z)-R.gx0, gy=F_.gY(X,Z,h)-R.gy0;
      const nx=-M.N[i*3], ny=M.N[i*3+1], nz=M.N[i*3+2], wx=nx*c+nz*s, wz=-nx*s+nz*c;
      P[i*4]=gx; P[i*4+1]=gy; P[i*4+2]=DZ(X,Z,h); P[i*4+3]=Math.abs(wx*LIGHT[0]+ny*LIGHT[1]+wz*LIGHT[2]);
      if(gx<x0)x0=gx; if(gx>x1)x1=gx; if(gy<y0)y0=gy; if(gy>y1)y1=gy; }
    return {P, box:[Math.floor(x0)-1,Math.floor(y0)-1,Math.ceil(x1)+1,Math.ceil(y1)+1]};
  }
  // → {x, y, w, h, rgba, cov}; clipDepth(x, y) = depth of the nearest clipping mesh at that map px (NaN none)
  // view = [x0, y0, x1, y1]: draw only that part (big water planes are drawn square by square)
  function render(M,pl,R,mats,texOf,clipDepth,shade,view){
    const Ly=layout(M,pl,R); let [bx0,by0,bx1,by1]=Ly.box;
    if(view){ bx0=Math.max(bx0,view[0]); by0=Math.max(by0,view[1]); bx1=Math.min(bx1,view[2]); by1=Math.min(by1,view[3]); }
    const w=bx1-bx0+1, h=by1-by0+1;
    if(w<=0||h<=0||w*h>9e6) return null;
    const rgba=new Uint8ClampedArray(w*h*4), zb=new Float32Array(w*h).fill(Infinity), P=Ly.P, F=M.F, UV=M.UV; let cov=0;
    const amb=shade&&shade.amb!=null? shade.amb : 0.55, dif=shade&&shade.dif!=null? shade.dif : 0.55;
    for(let f=0;f<F.length;f+=4){ const mat=mats[F[f]]; if(!mat || mat.add || mat.overlay) continue; const T=texOf(mat.tex), soft=mat.alpha;
      const a=F[f+1]*4, b=F[f+2]*4, c=F[f+3]*4;
      const ax=P[a]-bx0, ay=P[a+1]-by0, bx=P[b]-bx0, by=P[b+1]-by0, cx=P[c]-bx0, cy=P[c+1]-by0;
      const den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy); if(Math.abs(den)<1e-9) continue;
      const xa=Math.max(0,Math.floor(Math.min(ax,bx,cx))), xb=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx))), ya=Math.max(0,Math.floor(Math.min(ay,by,cy))), yb=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
      const ua=UV[F[f+1]*2], va=UV[F[f+1]*2+1], ub=UV[F[f+2]*2], vb=UV[F[f+2]*2+1], uc=UV[F[f+3]*2], vc=UV[F[f+3]*2+1];
      for(let y=ya;y<=yb;y++){ const py=y+0.5;
        for(let x=xa;x<=xb;x++){ const px=x+0.5;
          const l0=((by-cy)*(px-cx)+(cx-bx)*(py-cy))/den, l1=((cy-ay)*(px-cx)+(ax-cx)*(py-cy))/den, l2=1-l0-l1;
          if(l0<-1e-5||l1<-1e-5||l2<-1e-5) continue;
          const d=l0*P[a+2]+l1*P[b+2]+l2*P[c+2], k=y*w+x; if(d>=zb[k]) continue;
          if(clipDepth){ const cd=clipDepth(bx0+x,by0+y); if(cd===cd && cd<d-2) continue; }
          let r=150,g=150,bl=150,al=255;
          if(T){ const u=l0*ua+l1*ub+l2*uc, vv=l0*va+l1*vb+l2*vc, tx=((Math.floor((u-Math.floor(u))*T.w))%T.w+T.w)%T.w, ty=((Math.floor((vv-Math.floor(vv))*T.h))%T.h+T.h)%T.h, o=(ty*T.w+tx)*4;
            al=T.data[o+3]; if(al<(soft?8:100)) continue; r=T.data[o]; g=T.data[o+1]; bl=T.data[o+2]; }
          const li= mat.notlit? 1 : amb+dif*(l0*P[a+3]+l1*P[b+3]+l2*P[c+3]);
          const q=k*4;
          if(soft && al<250){ const A=al/255, O=rgba[q+3]/255*(1-A), S=A+O;
            rgba[q]=(r*li*A+rgba[q]*O)/S; rgba[q+1]=(g*li*A+rgba[q+1]*O)/S; rgba[q+2]=(bl*li*A+rgba[q+2]*O)/S;
            if(!rgba[q+3]) cov++; rgba[q+3]=255*S; if(al>200) zb[k]=d; continue; }
          zb[k]=d; if(!rgba[q+3]) cov++; rgba[q]=r*li; rgba[q+1]=g*li; rgba[q+2]=bl*li; rgba[q+3]=255; } } }
    return {x:bx0, y:by0, w, h, rgba, cov, zb};
  }
  return { TYPES, readObject, sectorObjects, protos, place, skm, mdf, tga, layout, render, DZ, flagsOf, drawn, PFLAG };
})();
if(typeof window!=='undefined') window.TOEEM=TOEEM;
if(typeof module!=='undefined') module.exports=TOEEM;
