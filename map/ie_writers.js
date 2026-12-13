"use strict";
/* ===================== INFINITY ENGINE WRITERS =====================
   Byte-exact writers for the files of an area, following IESDP and real BG2 EE files
   (AR0700 / AR2600 from BG-Database): TIS V1 (palette), WED V1.3, ARE V1.0, MOS V1,
   4/8-bit BMP (search, height, light maps) and a small ZIP writer. No DOM needed. */
const IEW = (()=>{
  /* ---------- byte buffer */
  class Buf{
    constructor(n){ this.u=new Uint8Array(n); this.d=new DataView(this.u.buffer); this.p=0; }
    u8(v){ this.u[this.p++]=v&255; return this; }  u16(v){ this.d.setUint16(this.p,v&0xffff,true); this.p+=2; return this; }
    i16(v){ this.d.setInt16(this.p,v,true); this.p+=2; return this; }  u32(v){ this.d.setUint32(this.p,v>>>0,true); this.p+=4; return this; }
    i32(v){ this.d.setInt32(this.p,v|0,true); this.p+=4; return this; }
    str(s,n){ for(let i=0;i<n;i++) this.u[this.p+i]= i<s.length ? s.charCodeAt(i)&255 : 0; this.p+=n; return this; }
    bytes(a){ this.u.set(a,this.p); this.p+=a.length; return this; }
    skip(n){ this.p+=n; return this; }  at(p){ this.p=p; return this; }
  }
  const RES=s=>String(s||'').toUpperCase().slice(0,8);

  /* ---------- colour quantizer: median cut (weighted) over the unique colours of a block.
     Returns {pal: Uint8Array(256*3) RGB, idx: Uint8Array(n)} using indices first..first+maxC-1. */
  function quantize(rgba, n, maxC, first){
    maxC=maxC||255; first=first==null?1:first;
    const col=new Uint32Array(n); for(let i=0,j=0;i<n;i++,j+=4) col[i]=(rgba[j]<<16)|(rgba[j+1]<<8)|rgba[j+2];
    const srt=col.slice().sort();
    let U=0; const uc=new Uint32Array(n), cnt=new Uint32Array(n);
    for(let i=0;i<n;i++){ if(i===0||srt[i]!==srt[i-1]){ uc[U]=srt[i]; cnt[U]=1; U++; } else cnt[U-1]++; }
    const pal=new Uint8Array(256*3), map=new Map();
    if(U<=maxC){ for(let i=0;i<U;i++){ const c=uc[i], k=first+i; pal[k*3]=c>>16; pal[k*3+1]=(c>>8)&255; pal[k*3+2]=c&255; map.set(c,k); } }
    else {
      // boxes = ranges of 'ord' (indices into the unique colours); split the box with the largest
      // range×√weight at its weighted median along its longest axis (typed-array sorts: fast)
      const CH=[new Uint8Array(U),new Uint8Array(U),new Uint8Array(U)]; for(let i=0;i<U;i++){ const c=uc[i]; CH[0][i]=c>>16; CH[1][i]=(c>>8)&255; CH[2][i]=c&255; }
      const ord=new Uint32Array(U); for(let i=0;i<U;i++) ord[i]=i;
      const keys=new Uint32Array(U), tmp=new Uint32Array(U);
      const boxes=[{s:0,e:U}];
      const stat=b=>{ let r0=255,r1=0,g0=255,g1=0,b0=255,b1=0,w=0; const R=CH[0],G=CH[1],B=CH[2];
        for(let i=b.s;i<b.e;i++){ const k=ord[i], r=R[k], g=G[k], bl=B[k]; if(r<r0)r0=r; if(r>r1)r1=r; if(g<g0)g0=g; if(g>g1)g1=g; if(bl<b0)b0=bl; if(bl>b1)b1=bl; w+=cnt[k]; }
        const dr=r1-r0, dg=g1-g0, db=b1-b0; b.ax= dr>=dg&&dr>=db?0 : dg>=db?1:2; b.range=Math.max(dr,dg,db); b.w=w; b.score= b.e-b.s>1 ? b.range*Math.sqrt(w) : 0; };
      stat(boxes[0]);
      while(boxes.length<maxC){
        let bi=-1, best=0; for(let i=0;i<boxes.length;i++){ const sc=boxes[i].score; if(sc>best){ best=sc; bi=i; } }
        if(bi<0) break;
        const b=boxes[bi], A=CH[b.ax], len=b.e-b.s;
        for(let i=0;i<len;i++) keys[i]=(A[ord[b.s+i]]<<20)|i;
        const ks=keys.subarray(0,len).sort();
        for(let i=0;i<len;i++) tmp[i]=ord[b.s+(ks[i]&0xfffff)];
        ord.set(tmp.subarray(0,len),b.s);
        let acc=0, half=b.w/2, m=b.s+1; for(let i=b.s;i<b.e-1;i++){ acc+=cnt[ord[i]]; if(acc>=half){ m=i+1; break; } }
        const nb={s:m,e:b.e}; b.e=m; stat(b); stat(nb); boxes.push(nb);
      }
      boxes.forEach((b,k0)=>{ const k=first+k0; let r=0,g=0,bl=0,w=0; for(let i=b.s;i<b.e;i++){ const u=ord[i], q=cnt[u]; r+=CH[0][u]*q; g+=CH[1][u]*q; bl+=CH[2][u]*q; w+=q; }
        pal[k*3]=Math.round(r/w); pal[k*3+1]=Math.round(g/w); pal[k*3+2]=Math.round(bl/w); for(let i=b.s;i<b.e;i++) map.set(uc[ord[i]],k); });
    }
    const idx=new Uint8Array(n); for(let i=0;i<n;i++) idx[i]=map.get(col[i]);
    return {pal, idx};
  }

  /* ---------- TIS V1 (palette): 24-byte header + per tile 256×BGRA palette + 64×64 indices.
     Index 0 is reserved for pure green (transparent in IE), real colours use 1..255. */
  const TIS_TILE=1024+4096;
  function tisStart(nTiles){ const b=new Buf(24+nTiles*TIS_TILE); b.str('TIS ',4).str('V1  ',4).u32(nTiles).u32(TIS_TILE).u32(24).u32(64); return b; }
  function tisTile(b, rgba64){                       // rgba of exactly 64×64 px
    const q=quantize(rgba64,4096,255,1); const pal=new Uint8Array(1024);
    pal[0]=0; pal[1]=255; pal[2]=0; pal[3]=0;          // BGRA: green
    for(let k=1;k<256;k++){ pal[k*4]=q.pal[k*3+2]; pal[k*4+1]=q.pal[k*3+1]; pal[k*4+2]=q.pal[k*3]; pal[k*4+3]=0; }
    b.bytes(pal).bytes(q.idx);
  }

  /* ---------- WED V1.3: base overlay + 4 empty overlays, no doors, wall polygons + wall groups.
     walls: [{pts:[x,y,…], base:[x0,y0,x1,y1]|null, flags}] — with a 'base', flag 4 (hover) is set and
     the two baseline points precede the polygon vertices, exactly as the engine reads them. */
  function wed(o){
    // o.alt: {tile index → alternate TIS tile} (the CLOSED state of door tiles; the primary tile is the open one)
    // o.doors: [{name, isClosed, cells:[tile indices], polyOpen:[{pts,base}], polyClosed:[…]}] — door walls
    // come after the area walls (the secondary header counts only those), as in the game's files
    const tw=o.tilesW, th=o.tilesH, nT=tw*th, walls=(o.walls||[]).filter(w=>w.pts && w.pts.length>=6), doors=o.doors||[], alt=o.alt||{};
    const gW=Math.ceil(tw/10), gH=Math.ceil(th*2/15), nG=gW*gH;
    const polys=[], verts=[];
    const addPoly=(w,defFlags)=>{
      let fl=w.flags==null?defFlags:w.flags; const pv=[]; for(let i=0;i<w.pts.length;i+=2) pv.push([Math.round(w.pts[i]),Math.round(w.pts[i+1])]);
      const first=verts.length;
      if(w.base){ fl|=4|1; verts.push([Math.round(w.base[0]),Math.round(w.base[1])],[Math.round(w.base[2]),Math.round(w.base[3])]); } else fl&=~4;
      for(const v of pv) verts.push(v);
      // box over every vertex, baseline included (as the game's files)
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const [x,y] of verts.slice(first)){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
      polys.push({first, count:verts.length-first, flags:fl&255, x0:Math.max(0,x0), x1:Math.max(0,x1), y0:Math.max(0,y0), y1:Math.max(0,y1)});
    };
    for(const w of walls) addPoly(w,9);
    const nWall=polys.length, dp=[];
    for(const D of doors){ const o0=polys.length; for(const w of D.polyOpen||[]) if(w.pts&&w.pts.length>=6) addPoly(w,0x89);
      const c0=polys.length; for(const w of D.polyClosed||[]) if(w.pts&&w.pts.length>=6) addPoly(w,0x89); dp.push({o0, no:c0-o0, c0, nc:polys.length-c0}); }
    // wall groups: 640×480 cells, each lists the polygons whose box touches it (door walls too)
    const pil=[], groups=[];
    for(let gy=0;gy<gH;gy++) for(let gx=0;gx<gW;gx++){ const X0=gx*640, Y0=gy*480, X1=X0+640, Y1=Y0+480, st=pil.length;
      polys.forEach((p,i)=>{ if(p.x0<X1 && p.x1>=X0 && p.y0<Y1 && p.y1>=Y0) pil.push(i); }); groups.push([st,pil.length-st]); }
    const nDc=doors.reduce((n,D)=>n+D.cells.length,0);
    const oOv=0x20, oSec=oOv+5*24, oDoors=oSec+20, oTm=oDoors+doors.length*0x1a, oDtc=oTm+nT*10, oLk=oDtc+nDc*2, oWg=oLk+nT*2, oPoly=oWg+nG*4, oPil=oPoly+polys.length*18, oVert=oPil+pil.length*2, size=oVert+verts.length*4;
    const b=new Buf(size);
    b.str('WED ',4).str('V1.3',4).u32(5).u32(doors.length).u32(oOv).u32(oSec).u32(oDoors).u32(oDtc);
    b.at(oOv).u16(tw).u16(th).str(RES(o.tis),8).u16(0).u16(0).u32(oTm).u32(oLk);
    for(let i=1;i<5;i++) b.u16(0).u16(0).str('',8).u16(0).u16(0).u32(oDtc).u32(oWg);
    b.at(oSec).u32(nWall).u32(oPoly).u32(oVert).u32(oWg).u32(oPil);
    let dc=0; doors.forEach((D,d)=>{ const P=dp[d];
      b.at(oDoors+d*0x1a).str(RES(D.name),8).u16(D.isClosed?1:0).u16(dc).u16(D.cells.length).u16(P.no).u16(P.nc).u32(oPoly+P.o0*18).u32(oPoly+P.c0*18); dc+=D.cells.length; });
    b.at(oTm); for(let i=0;i<nT;i++) b.u16(i).u16(1).u16(alt[i]!=null? alt[i] : 0xffff).u8(0).skip(3);
    b.at(oDtc); for(const D of doors) for(const c of D.cells) b.u16(c);
    b.at(oLk); for(let i=0;i<nT;i++) b.u16(i);
    b.at(oWg); for(const [s,c] of groups) b.u16(s).u16(c);
    b.at(oPoly); for(const p of polys) b.u32(p.first).u32(p.count).u8(p.flags).u8(255).u16(p.x0).u16(p.x1).u16(p.y0).u16(p.y1);
    b.at(oPil); for(const i of pil) b.u16(i);
    b.at(oVert); for(const [x,y] of verts) b.u16(Math.max(0,x)).u16(Math.max(0,y));
    return b.u;
  }

  /* ---------- ARE V1.0: header, travel regions, entrances, vertices, songs, rest interruptions */
  function are(o){
    const regions=o.regions||[], entr=o.entrances||[], anims=o.anims||[], doors=o.doors||[];
    const verts=[]; const R=regions.map(r=>{ const first=verts.length; for(let i=0;i<r.pts.length;i+=2) verts.push([Math.round(r.pts[i]),Math.round(r.pts[i+1])]); return {...r, first, n:verts.length-first}; });
    // doors: open / closed outlines (map px) and the search-map cells they block (cell x, y) → the same vertex list
    const addV=pts=>{ const first=verts.length; for(let i=0;i+1<(pts||[]).length;i+=2) verts.push([Math.round(pts[i]),Math.round(pts[i+1])]); return [first, verts.length-first]; };
    const DV=doors.map(d=>({o:addV(d.open), c:addV(d.closed), io:addV(d.impOpen), ic:addV(d.impClosed)}));
    const H=0x11c, oAct=H, oReg=oAct, oSpawn=oReg+R.length*0xc4, oEnt=oSpawn, oCont=oEnt+entr.length*0x68, oItems=oCont, oVert=oItems,
      oAmb=oVert+verts.length*4, oVars=oAmb, oExpl=oVars, oDoors=oVars, oDoorsEnd=oDoors+doors.length*0xc8, oTiled=oDoorsEnd, oAnim=oDoorsEnd, oSongs=oAnim+anims.length*0x4c, oRest=oSongs+0x90, oNotes=oRest+0xe4, oTraps=oNotes, size=oNotes;
    const b=new Buf(size);
    b.str('AREA',4).str('V1.0',4).str(RES(o.wed),8).u32(0).u32(o.areaFlags||0);
    for(let i=0;i<4;i++) b.str('',8).u32(0);                                  // N/E/S/W links
    b.u16(o.type||0).u16(o.rain||0).u16(o.snow||0).u16(o.fog||0).u16(o.lightning||0).u16(0);
    b.u32(oAct).u16(0).u16(R.length).u32(oReg).u32(oSpawn).u32(0).u32(oEnt).u32(entr.length).u32(oCont).u16(0).u16(0).u32(oItems)
     .u32(oVert).u16(verts.length).u16(0).u32(oAmb).u32(oVars).u32(0).u16(0).u16(0).str(RES(o.script),8).u32(0).u32(oExpl)
     .u32(doors.length).u32(oDoors).u32(anims.length).u32(oAnim).u32(0).u32(oTiled).u32(oSongs).u32(oRest).u32(oNotes).u32(0).u32(oTraps).u32(0)
     .str(RES(o.restMovieDay),8).str(RES(o.restMovieNight),8);
    // travel / info / trigger regions
    b.at(oReg);
    for(const r of R){ const s=b.p; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<r.pts.length;i+=2){ x0=Math.min(x0,r.pts[i]); x1=Math.max(x1,r.pts[i]); y0=Math.min(y0,r.pts[i+1]); y1=Math.max(y1,r.pts[i+1]); }
      b.str(r.name||'Tran',32).u16(r.type??2).u16(Math.max(0,Math.round(x0))).u16(Math.max(0,Math.round(y0))).u16(Math.round(x1)).u16(Math.round(y1)).u16(r.n).u32(r.first).u32(0)
       .u32(r.cursor??30).str(RES(r.dest),8).str(r.entrance||'',32).u32(r.flags??4).i32(r.info??-1);
      b.at(s+0x70).u16(Math.round((x0+x1)/2)).u16(Math.round((y0+y1)/2));            // trap launch point = centre (as in BG2 files)
      b.at(s+0x84).u16(Math.round(r.useX||0)).u16(Math.round(r.useY||0)); b.at(s+0xc4); }
    b.at(oEnt);
    for(const e of entr){ const s=b.p; b.str(e.name||'Entry',32).u16(Math.max(0,Math.round(e.x))).u16(Math.max(0,Math.round(e.y))).u16((e.orient||0)&15); b.at(s+0x68); }
    b.at(oVert); for(const [x,y] of verts) b.u16(Math.max(0,x)).u16(Math.max(0,y));
    // doors (0xC8 each), laid out as in the game's files (see ie/ie_formats.js)
    b.at(oDoors);
    doors.forEach((d,i)=>{ const s=b.p, V=DV[i], cl=v=>Math.max(0,Math.min(65535,Math.round(v||0)));
      const bx=pts=>{ if(!pts||pts.length<2) return [0,0,0,0]; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let k=0;k<pts.length;k+=2){ x0=Math.min(x0,pts[k]); x1=Math.max(x1,pts[k]); y0=Math.min(y0,pts[k+1]); y1=Math.max(y1,pts[k+1]); } return [x0,y0,x1,y1].map(cl); };
      const bo=bx(d.open), bc=bx(d.closed);
      b.str(d.name||'Door',32).str(RES(d.id),8).u32(d.flags||0).u32(V.o[0]).u16(V.o[1]).u16(V.c[1]).u32(V.c[0])
       .u16(bo[0]).u16(bo[1]).u16(bo[2]).u16(bo[3]).u16(bc[0]).u16(bc[1]).u16(bc[2]).u16(bc[3])
       .u32(V.io[0]).u16(V.io[1]).u16(V.ic[1]).u32(V.ic[0]).u16(0).u16(0).str(RES(d.sndOpen),8).str(RES(d.sndClose),8).u32(d.cursor??30)
       .u16(0).u16(0).u16(0).u16(0).u16(cl(d.launchX)).u16(cl(d.launchY)).str(RES(d.key),8).str(RES(d.script),8).u32(0).u32(d.lock||0)
       .u16(cl(d.p1x)).u16(cl(d.p1y)).u16(cl(d.p2x)).u16(cl(d.p2y)).u32(0xffffffff).str(d.travel||'',24).u32(0).str(RES(d.dialog),8);
      b.at(s+0xc8); });
    // area animations (0x4C each): name · x,y · schedule · BAM · cycle · frame · flags · height ·
    // translucency · start frame · loop chance · skip cycles · palette · (WBM/PVRZ size: 0)
    b.at(oAnim);
    for(const n of anims){ const s=b.p, cl=v=>Math.max(0,Math.min(65535,Math.round(v||0)));
      b.str(n.name||'Animation',32).u16(cl(n.x)).u16(cl(n.y)).u32(n.schedule??0xffffffff).str(RES(n.bam),8).u16(n.seq||0).u16(n.frame||0)
       .u32(n.flags??1).i16(Math.max(-32768,Math.min(32767,Math.round(n.height||0)))).u16(n.trans||0).u16(n.startRange||0).u8(n.loopChance||0).u8(n.skip||0).str(RES(n.palette),8);
      b.at(s+0x4c); }
    b.at(oSongs).u32(o.songDay||0).u32(o.songNight||0).u32(o.songWin||0).u32(o.songBattle||0).u32(o.songLose||0);
    for(let i=0;i<5;i++) b.u32(0xffffffff);
    b.str(RES(o.ambDay1),8).str(RES(o.ambDay2),8).u32(o.ambVol??100).str(RES(o.ambNight1),8).str(RES(o.ambNight2),8).u32(o.ambVolN??100).u32(0);
    b.at(oRest).str('',32);                                                          // rest interruptions: none
    return b.u;
  }

  /* ---------- MOS V1 (minimap): 64×64 blocks, each with its own 256-colour palette */
  function mos(rgba, W, H){
    const cols=Math.ceil(W/64), rows=Math.ceil(H/64), nb=cols*rows;
    const blocks=[]; let dataLen=0;
    for(let by=0;by<rows;by++) for(let bx=0;bx<cols;bx++){ const w=Math.min(64,W-bx*64), h=Math.min(64,H-by*64), px=new Uint8ClampedArray(w*h*4);
      for(let y=0;y<h;y++) px.set(rgba.subarray(((by*64+y)*W+bx*64)*4, ((by*64+y)*W+bx*64+w)*4), y*w*4);
      const q=quantize(px,w*h,255,1); blocks.push(q); dataLen+=w*h; }
    const oPal=24, oOff=oPal+nb*1024, oData=oOff+nb*4, b=new Buf(oData+dataLen);
    b.str('MOS ',4).str('V1  ',4).u16(W).u16(H).u16(cols).u16(rows).u32(64).u32(oPal);
    blocks.forEach((q,i)=>{ b.at(oPal+i*1024); b.u8(0).u8(255).u8(0).u8(0); for(let k=1;k<256;k++) b.u8(q.pal[k*3+2]).u8(q.pal[k*3+1]).u8(q.pal[k*3]).u8(0); });
    let rel=0; b.at(oOff); blocks.forEach(q=>{ b.u32(rel); rel+=q.idx.length; });
    b.at(oData); blocks.forEach(q=>b.bytes(q.idx));
    return b.u;
  }

  /* ---------- BMP: 4 bpp (search / height map) and 8 bpp (light map), bottom-up, BGR0 palettes */
  function bmp(W,H,bpp,pix,palBGR0){
    const nc=bpp===4?16:256, rowB=Math.ceil(W*bpp/32)*4, off=14+40+nc*4, size=off+rowB*H, b=new Buf(size);
    b.str('BM',2).u32(size).u32(0).u32(off).u32(40).i32(W).i32(H).u16(1).u16(bpp).u32(0).u32(rowB*H).i32(0).i32(0).u32(nc).u32(0);
    b.bytes(palBGR0.subarray(0,nc*4));
    for(let y=0;y<H;y++){ const r=off+(H-1-y)*rowB;
      if(bpp===8) b.u.set(pix.subarray(y*W,(y+1)*W), r);
      else for(let x=0;x<W;x+=2){ const a=pix[y*W+x]&15, c= x+1<W ? pix[y*W+x+1]&15 : 0; b.u[r+(x>>1)]=(a<<4)|c; } }
    return b.u;
  }
  // standard palettes copied from BG2 EE files
  const SR_PAL=new Uint8Array([0,0,0,0, 0,0,128,0, 0,128,0,0, 0,128,128,0, 128,0,0,0, 128,0,128,0, 128,128,0,0, 192,192,192,0, 128,128,128,0, 0,0,255,0, 0,255,0,0, 0,255,255,0, 255,0,0,0, 255,0,255,0, 255,255,0,0, 255,255,255,0]);
  const HT_PAL=new Uint8Array([0,0,0,0, 8,8,8,0, 16,16,16,0, 32,32,32,0, 57,57,54,0, 63,63,63,0, 82,82,82,0, 98,98,98,0, 128,128,128,0, 136,136,136,0, 148,148,148,0, 164,164,164,0, 186,186,186,0, 197,197,197,0, 218,218,218,0, 239,239,239,0]);
  // light map from an RGB grid: exact palette when ≤256 colours, else quantized
  function lightBmp(W,H,rgb){
    const n=W*H, rgba=new Uint8ClampedArray(n*4); for(let i=0;i<n;i++){ rgba[i*4]=rgb[i*3]; rgba[i*4+1]=rgb[i*3+1]; rgba[i*4+2]=rgb[i*3+2]; rgba[i*4+3]=255; }
    const q=quantize(rgba,n,256,0), pal=new Uint8Array(1024); for(let k=0;k<256;k++){ pal[k*4]=q.pal[k*3+2]; pal[k*4+1]=q.pal[k*3+1]; pal[k*4+2]=q.pal[k*3]; }
    return bmp(W,H,8,q.idx,pal);
  }

  /* ---------- ZIP (deflate when CompressionStream exists, else stored) */
  const CRC=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c= c&1 ? 0xedb88320^(c>>>1) : c>>>1; t[n]=c>>>0; } return t; })();
  function crc32(u){ let c=0xffffffff; for(let i=0;i<u.length;i++) c=CRC[(c^u[i])&255]^(c>>>8); return (c^0xffffffff)>>>0; }
  async function deflate(u){
    if(typeof CompressionStream==='undefined') return null;
    try{ const s=new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); }catch(e){ return null; }
  }
  async function zip(files, onProgress){
    const enc=new TextEncoder(), parts=[], central=[]; let off=0, i=0;
    for(const f of files){
      const name=enc.encode(f.name), data= typeof f.data==='string' ? enc.encode(f.data) : f.data, crc=crc32(data);
      let comp=await deflate(data), method=8; if(!comp || comp.length>=data.length){ comp=data; method=0; }
      const h=new Buf(30+name.length); h.u32(0x04034b50).u16(20).u16(0x0800).u16(method).u16(0).u16(0x21).u32(crc).u32(comp.length).u32(data.length).u16(name.length).u16(0).bytes(name);
      parts.push(h.u, comp);
      const c=new Buf(46+name.length); c.u32(0x02014b50).u16(20).u16(20).u16(0x0800).u16(method).u16(0).u16(0x21).u32(crc).u32(comp.length).u32(data.length).u16(name.length).u16(0).u16(0).u16(0).u16(0).u32(0).u32(off).bytes(name);
      central.push(c.u); off+=h.u.length+comp.length;
      if(onProgress) onProgress(++i/files.length);
    }
    const cdSize=central.reduce((s,c)=>s+c.length,0), e=new Buf(22); e.u32(0x06054b50).u16(0).u16(0).u16(files.length).u16(files.length).u32(cdSize).u32(off).u16(0);
    return new Blob([...parts,...central,e.u],{type:'application/zip'});
  }
  return { Buf, quantize, tisStart, tisTile, TIS_TILE, wed, are, mos, bmp, lightBmp, SR_PAL, HT_PAL, zip, crc32 };
})();
if(typeof module!=='undefined') module.exports={IEW};
