"use strict";
/* ============================================================ LIONHEART GROUND  (CPlasmaTileMap · "Plasma Ground")
   Reproduces the game's ground pass. Reverse-engineered from Lionheart.exe and checked
   BIT-FOR-BIT against the exe's own code run under x86 emulation (Unicorn):
     · selector plasma ........ 507/507 tiles identical (fns 0x550300 / 0x550740 / 0x5503f0)
     · 256-slot texture table . 40/40 (N, Blending) combinations identical (fn 0x5ec6e0)
     · per-pixel blend ........ 49 152/49 152 px identical (fn 0x5ec200, 16-bit path)
     · light overlay .......... 163 840/163 840 px identical (fns 0x5e9dc0 / 0x5e9830 / 0x5e8fb0)

   THE MODEL
   · Vertex grid every 64 px: cols = floor(Width/64)+1, rows = floor(Height/64)+1.
   · "Elevations Row N" is NOT a height: one byte per vertex = texture SELECTOR (0..255).
   · Inside each 64×64 tile the selector is a PLASMA FRACTAL between its 4 corners
     (midpoint displacement, amplitude size/8 halving per level, clamp to [1,255]),
     driven by an R250 generator seeded with the constant 0xE6CEF and RESET before each of
     the 4 edges and the interior → shared edges match exactly, tiles join seamlessly.
   · Selector s → slot table (256 entries) built from the N declared textures and Blending b:
        v = s·N/256, lo = ⌊v⌋, hi = lo+1 (hi = lo, frac = 0 when hi ≥ N), frac = v−lo
        t = frac > 1−b ? (frac−(1−b))·(1/b) : 0      (x87 in single precision)
        α = ⌊t·255⌋ → colour = texture[lo] crossfaded towards texture[hi] by α
     (565 maths: R,B use α>>3 /32, G uses α>>2 /64, floor).
   · Texel = texture[(y mod 128)][(x mod 128)] — world-aligned tiling.
   · "Light Overlay Row N": 3 bytes per vertex in B,G,R order (128 = neutral). Per tile:
     all four corners 808080 → untouched; all 000000 → black; all equal → flat; else
     bilinear. channel = min(max, (c·L + 64) >> 7), green uses (g6 & 0x3E).
   · Draw order in the game: ground → on-ground polygons → LIGHT → sprites.
   CRenderablePolygon render types (Textured / Animated Texture / Black / Shadow) are
   reproduced approximately (texture tiling; Shadow = 50 % darken) — not yet verified. */
const LHG = (()=>{
  const CELL=64, TP=65;
  const R8=new Uint8Array(32), G8=new Uint8Array(64);
  for(let i=0;i<32;i++) R8[i]=(i<<3)|(i>>2);
  for(let i=0;i<64;i++) G8[i]=(i<<2)|(i>>4);

  /* ---------- R250 generator, seeded like the engine (CPlasmaTileMap static init: seed 0xE6CEF) */
  const SEED=(()=>{
    const st=new Uint32Array(250); let S=0xE6CEFn;
    for(let i=249;i>=0;i--){ const p=S*0x41C64E6Dn+0x3039n; st[i]=Number((p>>16n)&0xFFFFFFFFn); S=p&0xFFFFFFFFn; }
    let mask=0xFFFFFFFF, bit=0x80000000, k=3;
    while(bit){ st[k]=((st[k]&mask)|bit)>>>0; k+=7; mask>>>=1; bit>>>=1; }
    return st;
  })();
  let rs=null, r1=0, r2=0;                                       // single shared generator state
  function rngReset(){ if(!rs) rs=new Uint32Array(250); rs.set(SEED); r1=0; r2=103; }
  function rngNext(){ const a=r1, b=r2; r1=a===249?0:a+1; r2=b===249?0:b+1; const x=(rs[a]^rs[b])>>>0; rs[a]=x; return x; }
  function disp(v,amp){ const x=(rngNext()&(2*amp-1))-amp+v; return (x>=0&&x<=255)? x : (x>=1?255:1); }

  /* ---------- plasma tile (65×65 selector bytes) */
  function edge(buf,start,n,stride){
    let amp=n>>3, step=n;
    while(step>1){ const half=step>>1;
      for(let p=0;p<n;p+=step){ let m=(buf[start+p*stride]+buf[start+(p+step)*stride])>>1; if(amp) m=disp(m,amp); buf[start+(p+half)*stride]=m; }
      step=half; amp>>=1; }
  }
  function interior(buf,N){
    let size=N, amp=N>>3;
    while(size>1){ const h=size>>1;
      for(let py=0;py<N;py+=size) for(let px=0;px<N;px+=size){
        const o=py*TP+px, TL=buf[o], TR=buf[o+size], BL=buf[o+size*TP], BR=buf[o+size*TP+size];
        buf[o+h*TP+h]=(TL+TR+BL+BR+2)>>2;
        let q=o+h*TP+size; if(!buf[q]) buf[q]= amp? disp((BR+TR)>>1,amp) : (BR+TR)>>1;   // right
        q=o+h*TP;          if(!buf[q]) buf[q]= amp? disp((BL+TL)>>1,amp) : (BL+TL)>>1;   // left
        q=o+h;             if(!buf[q]) buf[q]= amp? disp((TR+TL)>>1,amp) : (TR+TL)>>1;   // top
        q=o+size*TP+h;     if(!buf[q]) buf[q]= amp? disp((BR+BL)>>1,amp) : (BR+BL)>>1;   // bottom
      }
      size>>=1; amp>>=1; }
  }
  const plasmaCache=new Map();
  function plasma(s00,s10,s01,s11){
    const key=((s00<<24)|(s10<<16)|(s01<<8)|s11)>>>0;
    let b=plasmaCache.get(key); if(b) return b;
    b=new Uint8Array(TP*TP); const N=CELL;
    b[0]=s00; b[N]=s10; b[N*TP]=s01; b[N*TP+N]=s11;
    rngReset(); edge(b,0,N,1);          // top
    rngReset(); edge(b,0,N,TP);         // left
    rngReset(); edge(b,N,N,TP);         // right
    rngReset(); edge(b,N*TP,N,1);       // bottom
    rngReset(); interior(b,N);
    if(plasmaCache.size>6000) plasmaCache.clear();
    plasmaCache.set(key,b); return b;
  }

  /* ---------- texture slot table (fn 0x5ec6e0) */
  function buildSlots(L){
    const n=L.texKeys.length, b=Math.fround(L.blending), omb=Math.fround(1-b), inv=Math.fround(1/b);
    const LO=new Int16Array(256), HI=new Int16Array(256), AL=new Uint8Array(256);
    for(let i=0;i<256;i++){
      if(!n){ LO[i]=-1; HI[i]=-1; continue; }
      const v=(i*n)/256; let lo=Math.trunc(v), fr=v-lo, hi=lo+1;
      if(hi>=n){ hi=lo; fr=0; }
      const t = fr>omb ? Math.fround(Math.fround(fr-omb)*inv) : 0;
      const a = Math.trunc(Math.fround(t*255));
      LO[i]=lo; AL[i]=a>0?a:0; HI[i]= a>0? hi : -1;
    }
    L._slots={LO,HI,AL};
  }
  function blend565(A,B,a){
    const a31=a>>3, a63=a>>2;
    const Ar=A>>11, Ag=(A>>5)&63, Ab=A&31, Br=B>>11, Bg=(B>>5)&63, Bb=B&31;
    return ((Ar+Math.floor((Br-Ar)*a31/32))<<11) | ((Ag+Math.floor((Bg-Ag)*a63/64))<<5) | (Ab+Math.floor((Bb-Ab)*a31/32));
  }
  function shade(p,Lr,Lg,Lb){
    let r=((p>>11)*Lr+64)>>7, g=((((p>>5)&0x3e))*Lg+64)>>7, b=((p&31)*Lb+64)>>7;
    if(r>31) r=31; if(g>63) g=63; if(b>31) b=31;
    return (r<<11)|(g<<5)|b;
  }

  /* ---------- .frm16 → RGB565 (raw ground textures; RLE frames as fallback) */
  function decode565(d){
    if(!d || d.length<40) return null;
    let hs=-1;
    if(d[0]===0x32 && d[1]===0x10) hs=0;
    else for(let i=0;i+37<d.length;i++) if(d[i]===0x01&&d[i+1]===0x32&&d[i+2]===0x10){ hs=i+1; break; }
    if(hs<0) return null;
    const u32=o=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0;
    const W=d[hs+6]|(d[hs+7]<<8), H=d[hs+8]|(d[hs+9]<<8), flags=u32(hs+12), size0=u32(hs+16);
    if(W<1||H<1||W>4096||H>4096) return null;
    const px=new Uint16Array(W*H);
    if((flags&6)===0){                                   // RAW: buffer 1 = W·H·2 bytes right after the 36-byte header
      let st=hs+36; if(size0===W*H*2+4 && u32(st)===size0) st+=4;
      for(let i=0;i<W*H;i++){ const p=st+i*2; if(p+1<d.length) px[i]=d[p]|(d[p+1]<<8); }
      return {w:W,h:H,px};
    }
    if(typeof MDL!=='undefined'){                         // RLE frame (rare for ground) → composite, transparent = 0
      const fr=MDL.decodeFrameComposite(d,hs); if(!fr) return null;
      for(let y=0;y<H;y++){ const r=fr.rows[y]; if(!r) continue; for(let x=0;x<W;x++){ const v=r[x]; if(v!=null) px[y*W+x]=v&0xffff; } }
      return {w:W,h:H,px};
    }
    return null;
  }

  /* ---------- layer construction from a parsed .zax */
  const hexBytes=(s,out,off,max)=>{ s=(s||'').trim(); const n=Math.min(max,s.length>>1); for(let i=0;i<n;i++){ const v=parseInt(s.substr(i*2,2),16); out[off+i]=Number.isNaN(v)?0:v; } return n; };
  function fromZax(root, opts){
    const W=Math.max(1,Math.round(LHZ.num(LHZ.get(root,'Width'),0))), H=Math.max(1,Math.round(LHZ.num(LHZ.get(root,'Height'),0)));
    const pg=LHZ.get(root,'Plasma Ground'); if(!LHZ.isNode(pg)) return null;
    const ix=LHZ.index(pg);
    const tex=[];
    for(const [k,v] of pg.f){ const m=/^Texture (\d+)$/.exec(k); if(m && typeof v==='string') tex.push([+m[1],v]); }
    tex.sort((a,b)=>a[0]-b[0]);
    const cols=Math.floor(W/CELL)+1, rows=Math.floor(H/CELL)+1;
    const sel=new Uint8Array(cols*rows), light=new Uint8Array(cols*rows*3).fill(0x80);
    let selRows=0, lightRows=0;
    for(let r=0;r<rows;r++){
      const e=ix.get('Elevations Row '+r); if(typeof e==='string'){ hexBytes(e,sel,r*cols,cols); selRows++; }
      const l=ix.get('Light Overlay Row '+r); if(typeof l==='string'){ hexBytes(l,light,r*cols*3,cols*3); lightRows++; }
    }
    const L={ kind:'lhground', name:opts&&opts.name||'Lionheart ground', opacity:1, visible:true,
      mapW:W, mapH:H, cols, rows, blending:LHZ.num(ix.get('Blending'),0.25),
      texNames:tex.map(t=>t[1]), texKeys:tex.map(t=>opts.texKey(t[1])),
      sel, light, polys:[], _info:{selRows,lightRows} };
    buildSlots(L);
    return L;
  }
  // Render Type (enum of the exe, CRenderablePolygon): Black · Shadow · Trans Blue · Trans Green · Trans Red ·
  // Textured · Animated Texture · Animated Texture Transparent · Warped. The animated ones take
  // their image from "Animated Texture" (a sequence: first frame here), the others from "Static Texture".
  function polyFromPart(p, texKey, animKey){
    const g=k=>LHZ.get(p,k);
    const raw=(g('Polygon')||'').split(',').map(s=>parseFloat(s)).filter(Number.isFinite);
    if(raw.length<6) return null;
    const pts=new Float64Array(raw.length&~1); for(let i=0;i<pts.length;i++) pts[i]=raw[i];
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<pts.length;i+=2){ x0=Math.min(x0,pts[i]); x1=Math.max(x1,pts[i]); y0=Math.min(y0,pts[i+1]); y1=Math.max(y1,pts[i+1]); }
    const type=g('Render Type')||'Textured', st=g('Static Texture')||'', an=g('Animated Texture')||'';
    const animated=/^Animated Texture/.test(type);
    const name= animated ? an : st;
    let key=null;
    if(name && name!=='!None') key= animated ? (animKey?animKey(name):null) : texKey(name);
    return { pts, bb:[x0,y0,x1,y1], type, texName:name, texKey:key,
      onGround: g('On Ground')==='1', ysort: LHZ.num(g('YSort'),0), visible: g('Visible')!=='0' };
  }

  /* ---------- texture loading (565 arrays, not canvases) */
  async function ensureTextures(L, files){
    const need=new Set(L.texKeys.filter(Boolean)); for(const p of L.polys) if(p.texKey) need.add(p.texKey);
    const tex=new Map(L._tex||[]);                       // published only when complete
    const jobs=[];
    for(const key of need){ if(tex.get(key)) continue;
      const info=files.get(key);
      if(!info){ tex.set(key,null); continue; }
      jobs.push(info.file.arrayBuffer().then(buf=>{ let t=null; try{ t=decode565(new Uint8Array(buf)); }catch(e){} tex.set(key,t); }).catch(()=>tex.set(key,null)));
    }
    await Promise.all(jobs);
    L._tex=tex;
    if(!L._slots) buildSlots(L);
    L._ver=(L._ver||0)+1;
    return L.texKeys.filter(k=>!L._tex.get(k)).length;     // missing textures
  }

  /* ---------- polygon scanline fill into a 565 buffer (sample grid wxs × wys) */
  const TRANS={'Trans Blue':0x001F, 'Trans Green':0x07E0, 'Trans Red':0xF800};
  function fillPolys(L, list, buf, wxs, wys){
    const w=wxs.length, h=wys.length, xs=[];
    const gx0=wxs[0], gx1=wxs[w-1], gy0=wys[0], gy1=wys[h-1];
    for(const P of list){
      if(!P.visible) continue;
      const bx0=P.bb[0], by0=P.bb[1], bx1=P.bb[2], by1=P.bb[3];
      if(bx1<gx0 || by1<gy0 || bx0>gx1+1 || by0>gy1+1) continue;
      const T=P.type;
      // 0 black · 1 shadow · 2 translucent colour · 3 texture · 4 translucent texture
      const mode = T==='Black'?0 : T==='Shadow'?1 : TRANS[T]!=null?2 : T==='Animated Texture Transparent'?4 : (T==='Textured'||T==='Animated Texture'||T==='Warped')?3 : -1;
      if(mode<0) continue;
      const tex = mode>=3 && P.texKey && L._tex ? L._tex.get(P.texKey) : null;
      if(mode>=3 && !(tex && tex.px && tex.w && tex.h)) continue;
      const col=TRANS[T]||0, n=P.pts.length;
      for(let oy=0;oy<h;oy++){
        const wy=wys[oy], yc=wy+0.5; if(yc<by0||yc>by1) continue;
        xs.length=0;
        for(let i=0;i<n;i+=2){ const ax=P.pts[i], ay=P.pts[i+1], j=(i+2)%n, bx=P.pts[j], by=P.pts[j+1];
          if((ay<=yc&&by>yc)||(by<=yc&&ay>yc)) xs.push(ax+(yc-ay)*(bx-ax)/(by-ay)); }
        if(xs.length<2) continue;
        xs.sort((a,b)=>a-b);
        const row=oy*w;
        for(let k=0;k+1<xs.length;k+=2){
          const xa=xs[k], xb=xs[k+1];                       // pixel centre (wx+0.5) inside [xa, xb)
          for(let ox=0;ox<w;ox++){
            const xc=wxs[ox]+0.5; if(xc<xa) continue; if(xc>=xb) break;
            const i=row+ox;
            if(mode===0) buf[i]=0;
            else if(mode===1) buf[i]=(buf[i]>>1)&0x7BEF;
            else if(mode===2) buf[i]=blend565(buf[i],col,128);
            else { const wx=wxs[ox], t=tex.px[(wy%tex.h)*tex.w+(wx%tex.w)]; buf[i]= mode===3 ? t : (t? blend565(buf[i],t,128) : buf[i]); }
          }
        }
      }
    }
  }

  /* ---------- render a region: world (x0,y0), w×h output pixels, 'step' world px per output px.
     step=1 → exact engine output. step≠1 → point-sampled preview (pixel centres). RGBA out. */
  function sampleAxis(o0,n,step,max){
    const a=new Int32Array(n);
    for(let i=0;i<n;i++){ let v= step===1 ? o0+i : Math.floor(o0+(i+0.5)*step); a[i]= v<0?0:(v>max?max:v); }
    return a;
  }
  function render(L, x0,y0,w,h,step, out){
    step=step||1; out=out||new Uint8ClampedArray(w*h*4);
    const buf=new Uint16Array(w*h);
    const S=L._slots||(buildSlots(L),L._slots), LO=S.LO, HI=S.HI, AL=S.AL;
    const texs=L.texKeys.map(k=>L._tex&&L._tex.get(k)||null);
    const fb=texs.find(Boolean)||null;                       // missing texture → first loaded one
    for(let i=0;i<texs.length;i++) if(!texs[i]) texs[i]=fb;
    const cols=L.cols, rows=L.rows, sel=L.sel, light=L.light;
    const wxs=sampleAxis(x0,w,step,L.mapW-1), wys=sampleAxis(y0,h,step,L.mapH-1);
    // --- 1) ground
    if(fb){
      let ptx=-1, pty=-1, P=null;
      for(let oy=0;oy<h;oy++){
        const wy=wys[oy];
        const ty=wy>>6, fy=wy&63, vy0=Math.min(ty,rows-1), vy1=Math.min(ty+1,rows-1), row=oy*w;
        for(let ox=0;ox<w;ox++){
          const wx=wxs[ox], tx=wx>>6;
          if(tx!==ptx||ty!==pty){ const vx0=Math.min(tx,cols-1), vx1=Math.min(tx+1,cols-1);
            P=plasma(sel[vy0*cols+vx0], sel[vy0*cols+vx1], sel[vy1*cols+vx0], sel[vy1*cols+vx1]); ptx=tx; pty=ty; }
          const s=P[fy*TP+(wx&63)], lo=LO[s], A=texs[lo];
          let p=A.px[(wy%A.h)*A.w+(wx%A.w)];
          const hi=HI[s]; if(hi>=0){ const B=texs[hi]; p=blend565(p, B.px[(wy%B.h)*B.w+(wx%B.w)], AL[s]); }
          buf[row+ox]=p;
        }
      }
    }
    // --- 2) on-ground polygons (lit with the ground)
    if(L.polys.length) fillPolys(L, L.polys.filter(p=>p.onGround), buf, wxs, wys);
    // --- 3) light overlay
    if(light){
      let ptx=-1, pty=-1, mode=0;
      const cc=new Float64Array(12);
      for(let oy=0;oy<h;oy++){
        const wy=wys[oy];
        const ty=wy>>6, fy=(wy&63)/64, row=oy*w;
        for(let ox=0;ox<w;ox++){
          const wx=wxs[ox], tx=wx>>6;
          if(tx!==ptx||ty!==pty){ ptx=tx; pty=ty;
            const vx0=Math.min(tx,cols-1), vx1=Math.min(tx+1,cols-1), vy0=Math.min(ty,rows-1), vy1=Math.min(ty+1,rows-1);
            const o=[(vy0*cols+vx0)*3,(vy0*cols+vx1)*3,(vy1*cols+vx0)*3,(vy1*cols+vx1)*3];   // TL TR BL BR
            for(let k=0;k<4;k++){ cc[k*3]=light[o[k]+2]; cc[k*3+1]=light[o[k]+1]; cc[k*3+2]=light[o[k]]; }   // → R,G,B
            const same = o.every(q=>light[q]===light[o[0]]&&light[q+1]===light[o[0]+1]&&light[q+2]===light[o[0]+2]);
            mode = !same ? 3 : (cc[0]===128&&cc[1]===128&&cc[2]===128 ? 0 : (cc[0]===0&&cc[1]===0&&cc[2]===0 ? 1 : 2));
          }
          if(mode===0) continue;
          const i=row+ox;
          if(mode===1){ buf[i]=0; continue; }
          if(mode===2){ buf[i]=shade(buf[i],cc[0],cc[1],cc[2]); continue; }
          const fx=(wx&63)/64;
          const lr=cc[0]+(cc[6]-cc[0])*fy, rr=cc[3]+(cc[9]-cc[3])*fy;
          const lg=cc[1]+(cc[7]-cc[1])*fy, rg=cc[4]+(cc[10]-cc[4])*fy;
          const lb=cc[2]+(cc[8]-cc[2])*fy, rb=cc[5]+(cc[11]-cc[5])*fy;
          buf[i]=shade(buf[i], Math.floor(lr+(rr-lr)*fx), Math.floor(lg+(rg-lg)*fx), Math.floor(lb+(rb-lb)*fx));
        }
      }
    }
    // --- 4) polygons drawn with the sprites (not lit), sorted by YSort
    if(L.polys.length){ const up=L.polys.filter(p=>!p.onGround).sort((a,b)=>a.ysort-b.ysort); if(up.length) fillPolys(L, up, buf, wxs, wys); }
    // --- 5) 565 → RGBA
    for(let i=0,j=0;i<buf.length;i++,j+=4){ const p=buf[i]; out[j]=R8[p>>11]; out[j+1]=G8[(p>>5)&63]; out[j+2]=R8[p&31]; out[j+3]=255; }
    return out;
  }
  function toCanvas(L, x0,y0,w,h,step){
    const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
    const c=cv.getContext('2d'), im=c.createImageData(w,h);
    render(L,x0,y0,w,h,step,im.data); c.putImageData(im,0,0); return cv;
  }

  /* ---------- persistence (map JSON v5) */
  const b64=u8=>{ let s=''; const CH=0x8000; for(let i=0;i<u8.length;i+=CH) s+=String.fromCharCode.apply(null,u8.subarray(i,i+CH)); return btoa(s); };
  const unb64=s=>{ const t=atob(s||''), o=new Uint8Array(t.length); for(let i=0;i<t.length;i++) o[i]=t.charCodeAt(i); return o; };
  function serialize(L){
    return { kind:'lhground', id:L.id, name:L.name, opacity:L.opacity, visible:L.visible!==false, blend:L.blend||'source-over', locked:!!L.locked, adj:L.adj||null,
      mapW:L.mapW, mapH:L.mapH, cols:L.cols, rows:L.rows, blending:L.blending, texNames:L.texNames, texKeys:L.texKeys, ox:L.ox||0, oy:L.oy||0,
      sel:b64(L.sel), light:b64(L.light),
      polys:L.polys.map(p=>({pts:Array.from(p.pts), type:p.type, texName:p.texName, texKey:p.texKey, onGround:p.onGround, ysort:p.ysort, visible:p.visible})) };
  }
  function deserialize(d, resolve){
    const L={ kind:'lhground', id:d.id, name:d.name||'Lionheart ground', opacity:d.opacity==null?1:d.opacity, visible:d.visible!==false, blend:d.blend||'source-over', locked:!!d.locked, adj:d.adj||null,
      ox:+d.ox||0, oy:+d.oy||0, mapW:d.mapW, mapH:d.mapH, cols:d.cols, rows:d.rows, blending:d.blending, texNames:d.texNames||[], texKeys:(d.texKeys||[]).map(k=>resolve?resolve(k):k),
      sel:unb64(d.sel), light:unb64(d.light), polys:[] };
    for(const p of (d.polys||[])){ const pts=new Float64Array(p.pts||[]); if(pts.length<6) continue;
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<pts.length;i+=2){ x0=Math.min(x0,pts[i]); x1=Math.max(x1,pts[i]); y0=Math.min(y0,pts[i+1]); y1=Math.max(y1,pts[i+1]); }
      L.polys.push({pts, bb:[x0,y0,x1,y1], type:p.type, texName:p.texName, texKey:p.texKey?(resolve?resolve(p.texKey):p.texKey):null, onGround:!!p.onGround, ysort:p.ysort||0, visible:p.visible!==false}); }
    if(L.sel.length!==L.cols*L.rows) L.sel=new Uint8Array(L.cols*L.rows);
    if(L.light.length!==L.cols*L.rows*3) L.light=new Uint8Array(L.cols*L.rows*3).fill(0x80);
    buildSlots(L);
    return L;
  }

  // which ground texture(s) are at map pixel (wx,wy): {lo, hi, a} = texture index, the one it fades
  // to (−1 = none) and how far (0..255) — same selector + slot table as the render
  function texAt(L, wx, wy){
    if(!L._slots) buildSlots(L);
    const x=Math.max(0,Math.min(L.mapW-1,Math.floor(wx))), y=Math.max(0,Math.min(L.mapH-1,Math.floor(wy)));
    const cols=L.cols, rows=L.rows, tx=x>>6, ty=y>>6, vx0=Math.min(tx,cols-1), vx1=Math.min(tx+1,cols-1), vy0=Math.min(ty,rows-1), vy1=Math.min(ty+1,rows-1);
    const P=plasma(L.sel[vy0*cols+vx0], L.sel[vy0*cols+vx1], L.sel[vy1*cols+vx0], L.sel[vy1*cols+vx1]), s=P[(y&63)*TP+(x&63)], S=L._slots;
    return {lo:S.LO[s], hi:S.HI[s], a:S.AL[s]};
  }
  return { CELL, plasma, buildSlots, blend565, shade, decode565, fromZax, polyFromPart, ensureTextures, render, toCanvas, serialize, deserialize, texAt, _seed:SEED };
})();
if(typeof module!=='undefined') module.exports={LHG};
