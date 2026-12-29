"use strict";
/* ============================================================ NEVERWINTER NIGHTS · compiled models (binary MDL)
   The geometry of a model as the game keeps it (layout as read by the xoreos project and the community's
   format notes): a tree of nodes, each with its place (position + orientation from its controllers) and, for
   meshes, its vertices, texture coordinates, triangles, texture name, colours and «render» flag. Lights, emitters
   and animations are not needed for a still picture. The walk mesh of a tile (AABB node) comes with its
   triangles' surface material (walkable, water, stone…). No DOM: also used in the tests. */
const NWNMDL=(()=>{
  const F= typeof NWNF!=='undefined'? NWNF : require('./nwn_formats.js');
  const {u16,u32,f32,str}=F;
  const FLAG={header:1, light:2, emitter:4, camera:8, reference:16, mesh:32, skin:64, anim:128, dangly:256, aabb:512};

  function parse(d){
    if(u32(d,0)!==0) return parseAscii(d);
    const M=12, R=M+u32(d,4);                     // model data, raw data (vertex arrays)
    const name=str(d,M+8,64).toLowerCase(), root=u32(d,M+72);
    const superModel=str(d,M+168,64).toLowerCase();                  // after animations, bounding box, radius, scale
    const nodes=[];
    const arr=o=>({off:u32(d,o), n:u32(d,o+4)});
    function node(off, parent){
      const o=M+off, idx=nodes.length;
      const nm=str(d,o+32,32).toLowerCase();
      const ch=arr(o+72), ck=arr(o+84), cd=arr(o+96), flags=u32(d,o+108);
      const N={name:nm, parent, flags, pos:[0,0,0], rot:[0,0,0,1], alpha:1, scale:1, children:[]};
      nodes.push(N);
      // controllers: the first key of position (8), orientation (20), scale (36), alpha (132)
      for(let i=0;i<ck.n;i++){ const k=M+ck.off+i*12, type=u32(d,k), rows=u16(d,k+4), di=u16(d,k+8), cols=d[k+10]&0x0F;
        if(!rows) continue; const v=j=>f32(d, M+cd.off+(di+j)*4);
        if(type===8 && cols>=3) N.pos=[v(0),v(1),v(2)];
        else if(type===20 && cols>=4) N.rot=[v(0),v(1),v(2),v(3)];
        else if(type===36) N.scale=v(0);
        else if(type===132) N.alpha=v(0);
        else if(type===88 && (flags&FLAG.emitter)) N.rate=v(0); }                    // sparks per second: 0, only when it breaks
      let p=o+112;
      if(flags&FLAG.light) p+=0x5C;
      if(flags&FLAG.emitter){ N.em={tex:str(d,p+120,64).toLowerCase(), blend:str(d,p+88,32).toLowerCase(), rate:N.rate||0}; p+=0xD8; }
      if(flags&FLAG.reference) p+=0x44;
      if(flags&FLAG.mesh) N.mesh=mesh(p, !!(flags&FLAG.aabb));
      for(let i=0;i<ch.n;i++){ const c=u32(d,M+ch.off+i*4); N.children.push(nodes.length); node(c, idx); }
      return idx;
    }
    function mesh(p, aabb){
      const fa=arr(p+8);
      const diffuse=[f32(d,p+0x3C),f32(d,p+0x40),f32(d,p+0x44)], ambient=[f32(d,p+0x48),f32(d,p+0x4C),f32(d,p+0x50)];
      const shadow=u32(d,p+0x64)===1, render=u32(d,p+0x6C)===1, transp=u32(d,p+0x70);
      const tex=[0,1,2,3].map(i=>str(d,p+0x78+i*64,64).trim().toLowerCase()).filter(t=>t && t!=='null');
      const q=p+0x78+256;                           // after the 4 texture names
      const tilefade=u32(d,q);
      const r=q+4+12*4+8, triMode=d[r];
      const vOff=u32(d,r+8), vN=u16(d,r+12), tN=u16(d,r+14), tOff=u32(d,r+16), nOff=u32(d,r+32), cOff=u32(d,r+36);
      const lightMapped= d[r+64]===1;
      const verts=new Float32Array(vN*3), uvs=new Float32Array(vN*2);
      if(vOff!==0xFFFFFFFF) for(let i=0;i<vN*3;i++) verts[i]=f32(d,R+vOff+i*4);
      if(tN && tOff!==0xFFFFFFFF) for(let i=0;i<vN*2;i++) uvs[i]=f32(d,R+tOff+i*4);
      let normals=null; if(nOff!==0xFFFFFFFF && nOff){ normals=new Float32Array(vN*3); for(let i=0;i<vN*3;i++) normals[i]=f32(d,R+nOff+i*4); }
      const faces=new Uint16Array(fa.n*3), mats=new Uint16Array(fa.n);
      for(let i=0;i<fa.n;i++){ const f=M+fa.off+i*32; mats[i]=u32(d,f+16); faces[i*3]=u16(d,f+26); faces[i*3+1]=u16(d,f+28); faces[i*3+2]=u16(d,f+30); }
      return { verts, uvs, normals, faces, mats, tex:tex[0]||'', tex2:tex[1]||'', diffuse, ambient, shadow, render: render && !aabb, aabb, transp, tilefade, triMode, lightMapped, vN, hasUV: tN>0 };
    }
    node(root, -1);
    return { name, superModel, nodes };
  }

  /* ---------- ASCII models (a few loose files are text): geometry only */
  function parseAscii(d){
    const txt=F.str(d,0,d.length), L=txt.split(/\r?\n/); let i=0, name='', superModel='';
    const nodes=[], stack=new Map();
    while(i<L.length){
      const t=L[i].trim().split(/\s+/); i++;
      if(t[0]==='newmodel') name=(t[1]||'').toLowerCase();
      else if(t[0]==='setsupermodel') superModel=(t[2]||'').toLowerCase();
      else if(t[0]==='node'){
        const kind=t[1], N={name:(t[2]||'').toLowerCase(), parent:-1, flags:0, pos:[0,0,0], rot:[0,0,0,1], alpha:1, scale:1, children:[]};
        let parentName=null, verts=[], uvs=[], faces=[], mats=[], tex='', render=true, diffuse=[1,1,1], ambient=[1,1,1], tf=0, transp=0, tuv=[];
        while(i<L.length){ const s=L[i].trim().split(/\s+/); i++; const k=(s[0]||'').toLowerCase();
          if(k==='endnode') break;
          if(k==='parent') parentName=(s[1]||'').toLowerCase();
          else if(k==='position') N.pos=[+s[1],+s[2],+s[3]];
          else if(k==='orientation'){ const ax=[+s[1],+s[2],+s[3]], an=+s[4], l=Math.hypot(...ax)||1, h=Math.sin(an/2); N.rot=[ax[0]/l*h,ax[1]/l*h,ax[2]/l*h,Math.cos(an/2)]; }
          else if(k==='bitmap'){ tex=(s[1]||'').toLowerCase(); if(tex==='null') tex=''; }
          else if(k==='render') render=s[1]!=='0';
          else if(k==='diffuse') diffuse=[+s[1],+s[2],+s[3]];
          else if(k==='ambient') ambient=[+s[1],+s[2],+s[3]];
          else if(k==='alpha') N.alpha=+s[1];
          else if(k==='tilefade') tf=+s[1];
          else if(k==='transparencyhint') transp=+s[1];
          else if(k==='verts'){ const n=+s[1]; for(let j=0;j<n;j++){ const v=L[i++].trim().split(/\s+/); verts.push(+v[0],+v[1],+v[2]); } }
          else if(k==='tverts'){ const n=+s[1]; for(let j=0;j<n;j++){ const v=L[i++].trim().split(/\s+/); tuv.push(+v[0],+v[1]); } }
          else if(k==='faces'){ const n=+s[1]; for(let j=0;j<n;j++){ const v=L[i++].trim().split(/\s+/); faces.push([+v[0],+v[1],+v[2]],[+v[4],+v[5],+v[6]],+v[7]); } }
        }
        if(parentName && parentName!=='null' && stack.has(parentName)){ N.parent=stack.get(parentName); nodes[N.parent].children.push(nodes.length); }
        if((kind==='trimesh'||kind==='danglymesh'||kind==='skin'||kind==='aabb') && verts.length && faces.length){
          // ASCII faces index positions and texture coordinates separately: one vertex per corner
          const nF=faces.length/3, V=new Float32Array(nF*9), U=new Float32Array(nF*6), I=new Uint16Array(nF*3), Mt=new Uint16Array(nF);
          for(let f=0;f<nF;f++){ const [pv,tv,mat]=[faces[f*3],faces[f*3+1],faces[f*3+2]]; Mt[f]=mat;
            for(let c=0;c<3;c++){ const k2=f*3+c; V.set(verts.slice(pv[c]*3,pv[c]*3+3),k2*3); if(tuv.length) U.set(tuv.slice(tv[c]*2,tv[c]*2+2),k2*2); I[k2]=k2; } }
          N.mesh={ verts:V, uvs:U, normals:null, faces:I, mats:Mt, tex, tex2:'', diffuse, ambient, shadow:true, render: render && kind!=='aabb', aabb:kind==='aabb', transp, tilefade:tf, vN:nF*3, hasUV:tuv.length>0 };
          N.flags|= FLAG.mesh | (kind==='aabb'? FLAG.aabb : 0);
        }
        stack.set(N.name, nodes.length); nodes.push(N);
      }
    }
    return { name, superModel, nodes, ascii:true };
  }

  /* ---------- the pose of an animation («opened1» of a door): node name → its place at the first key (v16.1) */
  function pose(d, want){
    const out=new Map();
    if(u32(d,0)!==0){                                                           // a text model
      let on=false, cur=null; for(const l of F.str(d,0,d.length).split(/\r?\n/)){ const s=l.trim().split(/\s+/), k=(s[0]||'').toLowerCase();
        if(k==='newanim') on=(s[1]||'').toLowerCase()===want; else if(k==='doneanim'){ if(on) break; } else if(!on) continue;
        else if(k==='node') out.set((s[2]||'').toLowerCase(), cur={}); else if(!cur) continue;
        else if(k==='position' && s.length>3) cur.pos=[+s[1],+s[2],+s[3]];
        else if(k==='orientation' && s.length>4){ const ax=[+s[1],+s[2],+s[3]], an=+s[4], q=Math.hypot(...ax)||1, h=Math.sin(an/2); cur.rot=[ax[0]/q*h,ax[1]/q*h,ax[2]/q*h,Math.cos(an/2)]; }
        else if(k==='positionkey'||k==='orientationkey') cur.key=k; else if(cur.key && s.length>=4 && !isNaN(+s[0])){ if(cur.key==='positionkey') cur.pos=[+s[1],+s[2],+s[3]]; else if(s.length>4){ const ax=[+s[1],+s[2],+s[3]], an=+s[4], q=Math.hypot(...ax)||1, h=Math.sin(an/2); cur.rot=[ax[0]/q*h,ax[1]/q*h,ax[2]/q*h,Math.cos(an/2)]; } cur.key=null; } }
      return out.size? out : null;
    }
    const M=12, off=u32(d,M+120), n=u32(d,M+124); let root=-1;
    for(let k=0;k<n && k<200;k++){ const a=M+u32(d,M+off+k*4); if(str(d,a+8,64).toLowerCase()===want){ root=u32(d,a+72); break; } }
    if(root<0) return null;
    (function node(o0){ const o=M+o0, q={}, ch=[u32(d,o+72),u32(d,o+76)], ck=[u32(d,o+84),u32(d,o+88)], cd=u32(d,o+96);
      for(let i=0;i<ck[1];i++){ const k=M+ck[0]+i*12, type=u32(d,k), rows=u16(d,k+4), di=u16(d,k+8), cols=d[k+10]&0x0F; if(!rows) continue; const v=j=>f32(d, M+cd+(di+j)*4);
        if(type===8 && cols>=3) q.pos=[v(0),v(1),v(2)]; else if(type===20 && cols>=4) q.rot=[v(0),v(1),v(2),v(3)]; }
      out.set(str(d,o+32,32).toLowerCase(), q); for(let i=0;i<ch[1];i++) node(u32(d,M+ch[0]+i*4)); })(root);
    return out;
  }

  /* ---------- world matrices: each node = parent × translate(pos) × rotate(rot) × scale */
  function worldMatrices(model){
    const W=new Array(model.nodes.length);
    const mul=(a,b)=>{ const o=new Float32Array(16); for(let r=0;r<4;r++) for(let c=0;c<4;c++){ let s=0; for(let k=0;k<4;k++) s+=a[k*4+r]*b[c*4+k]; o[c*4+r]=s; } return o; };
    const local=N=>{ const [x,y,z,w]=N.rot, s=N.scale||1, m=new Float32Array(16);
      m[0]=(1-2*(y*y+z*z))*s; m[1]=(2*(x*y+z*w))*s; m[2]=(2*(x*z-y*w))*s;
      m[4]=(2*(x*y-z*w))*s; m[5]=(1-2*(x*x+z*z))*s; m[6]=(2*(y*z+x*w))*s;
      m[8]=(2*(x*z+y*w))*s; m[9]=(2*(y*z-x*w))*s; m[10]=(1-2*(x*x+y*y))*s;
      m[12]=N.pos[0]; m[13]=N.pos[1]; m[14]=N.pos[2]; m[15]=1; return m; };
    model.nodes.forEach((N,i)=>{ const l=local(N); W[i]= N.parent>=0? mul(W[N.parent], l) : l; });
    return W;
  }
  /* ---------- what the game keeps in a model and never shows as part of it (v15.1): every door carries a flat sheet,
     «sam», that only glows blue under the mouse; «selectme» and «vishelp» are the same kind of help; a mesh with
     «render 0» whose texture does not exist is a box to click on or a simple shape for the shadow. R: where to look for
     the textures. tile: the tiles' bare white sheets are the black filling between rooms (Fort Interior). */
  // the castles' dungeons: shackles that hang from a ceiling nobody draws, 6 m high: rings and chains float over the floor (v16.0.1)
  const HANG=/^t(ic01|ni02)_(chain|pipe|metal)0\d$|^black$/, CASTLE=/^t(ic01|ni02)_/i;
  const HELP=/^(sam|selectme\d*|vishelp.*|fire!.*)$/, NOSEE=/transp|obscur|non_?walk/;
  function unhang(m, N, me){                                              // each ring, bracket and chain on its own: one mesh can hold a whole room of them
    const a=(m.W||(m.W=worldMatrices(m)))[m.nodes.indexOf(N)], v=me.verts, F=me.faces, up=Array.from({length:me.vN},(_,i)=>i), top=i=>{ while(up[i]!==i) i=up[i]=up[up[i]]; return i; };
    const at=new Map(); for(let k=0;k<me.vN;k++){ const q=[0,1,2].map(c=>v[k*3+c].toFixed(2)).join(); if(at.has(q)) up[top(k)]=top(at.get(q)); else at.set(q,k); }
    for(let f=0;f<F.length;f+=3){ const r=top(F[f]); up[top(F[f+1])]=r; up[top(F[f+2])]=r; }
    const box=new Map(); for(let k=0;k<me.vN;k++){ const r=top(k); let b=box.get(r); if(!b) box.set(r,b=[1e9,1e9,1e9,-1e9,-1e9,-1e9]); for(let c=0;c<3;c++){ const q=a[c]*v[k*3]+a[4+c]*v[k*3+1]+a[8+c]*v[k*3+2]+a[12+c]; if(q<b[c]) b[c]=q; if(q>b[c+3]) b[c+3]=q; } }
    const what=/chain|pipe/.exec(me.tex), gone=b=> !what? b[2]>3.25 && b[5]>3.95 && b[5]<4.35 && Math.max(b[3]-b[0],b[4]-b[1])<0.95 : what[0]==='pipe'? b[2]>3.3 : b[5]>3.3 && b[5]<9;
    const keep=[]; for(let f=0;f<F.length;f+=3) if(!gone(box.get(top(F[f])))) keep.push(F[f],F[f+1],F[f+2]);
    if(keep.length<F.length){ me.faces= keep.length? new F.constructor(keep) : keep; if(!keep.length){ me.tex=''; me.render=false; me.shadow=false; me.help=true; } }
  }
  function clean(m, R, tile){
    if(!m || !R || !R.has || m.clean) return m; m.clean=true;
    const seen=new Map(), has=t=>{ if(!seen.has(t)) seen.set(t, ['dds','tga','plt','mtr'].some(k=>R.has(t,k))); return seen.get(t); };
    for(const N of m.nodes){ const me=N.mesh; if(!me || me.aabb) continue;
      if(HELP.test(N.name) || (me.tex && (!me.render || NOSEE.test(me.tex)) && !has(me.tex))){ me.tex=''; me.render=false; me.shadow=false; me.help=true; }
      else if(tile && !me.tex && me.render && me.diffuse.every(v=>v===1)) me.diffuse=[0,0,0];
      else if(tile && me.render && me.vN && HANG.test(me.tex) && CASTLE.test(m.name)) unhang(m, N, me); }
    return m;
  }
  /* what gives light in a model (v16): the flames of its candles and fires (sparks with those pictures) and, in a tile, the
     places of its two room lights → [{k: candle | fire | lava | ml1 | ml2, p: [x,y,z]}] */
  function lightsOf(m){
    const out=[]; if(!m) return out; const W=m.W||worldMatrices(m);
    m.nodes.forEach((N,i)=>{ let k=null; if(N.em){ const t=N.em.tex; k=/cndl|candle/.test(t)? 'candle' : /flame|fxpa_fire/.test(t)? 'fire' : /lava/.test(t)? 'lava' : null; }
      else if(N.flags&FLAG.light){ const q=/ml([12])$/.exec(N.name); if(q) k='ml'+q[1]; }
      if(k) out.push({k, p:[W[i][12],W[i][13],W[i][14]]}); });
    return out;
  }
  return { parse, parseAscii, clean, lightsOf, worldMatrices, pose, FLAG };
})();
if(typeof module!=='undefined') module.exports=NWNMDL;
