"use strict";
/* ============================================================ INFINITY ENGINE FILE FORMATS
   Readers for the files an area is made of (layouts from the IESDP, checked on BG2 EE / EET files):
   KEY + BIF (game archives), TLK (texts), ARE (area), WED (tile layout, doors, walls), TIS (tiles:
   palette or PVRZ), PVRZ (compressed DXT1/DXT5 textures of the EE games), MOS (minimap), BMP (search,
   light and height maps). No DOM here: the same code runs in the browser and in the tests. */
const IEF = (()=>{
  const u8=(d,o)=>d[o], u16=(d,o)=>d[o]|(d[o+1]<<8), s16=(d,o)=>{ const v=u16(d,o); return v>=0x8000? v-0x10000 : v; };
  const u32=(d,o)=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0, s32=(d,o)=>u32(d,o)|0;
  const str=(d,o,n)=>{ let s=''; for(let i=0;i<n;i++){ const c=d[o+i]; if(!c) break; s+=String.fromCharCode(c); } return s; };
  const res=(d,o)=>str(d,o,8).toUpperCase().trim();
  const sig=(d,n)=>str(d,0,n||8);

  /* ---------- inflate (zlib): DecompressionStream in the browser, replaceable in tests */
  let inflate = async (bytes)=>{
    const ds=new DecompressionStream('deflate'); const out=new Response(new Blob([bytes]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  };

  /* ---------- resource types */
  const TYPES={0x001:'BMP',0x002:'MVE',0x004:'WAV',0x005:'WFX',0x006:'PLT',0x3E8:'BAM',0x3E9:'WED',0x3EA:'CHU',0x3EB:'TIS',
    0x3EC:'MOS',0x3ED:'ITM',0x3EE:'SPL',0x3EF:'BCS',0x3F0:'IDS',0x3F1:'CRE',0x3F2:'ARE',0x3F3:'DLG',0x3F4:'2DA',0x3F5:'GAM',
    0x3F6:'STO',0x3F7:'WMP',0x3F8:'EFF',0x3F9:'BS',0x3FA:'CHR',0x3FB:'VVC',0x3FC:'VEF',0x3FD:'PRO',0x3FE:'BIO',0x3FF:'WBM',
    0x400:'FNT',0x402:'GUI',0x403:'SQL',0x404:'PVRZ',0x405:'GLSL',0x408:'MENU',0x409:'LUA',0x40A:'TTF',0x40B:'PNG',0x44C:'BAH',0x802:'INI',0x803:'SRC'};

  /* ---------- KEY (chitin.key) */
  function parseKey(d){
    if(sig(d)!=='KEY V1  ') throw new Error('chitin.key no válido');
    const nBif=u32(d,8), nRes=u32(d,12), oBif=u32(d,16), oRes=u32(d,20), bifs=[], out=[];
    for(let i=0;i<nBif;i++){ const o=oBif+i*12; bifs.push({size:u32(d,o), name:str(d,u32(d,o+4),u16(d,o+8)).replace(/\\/g,'/'), loc:u16(d,o+10)}); }
    for(let i=0;i<nRes;i++){ const o=oRes+i*14, loc=u32(d,o+10);
      out.push({name:res(d,o), type:TYPES[u16(d,o+8)]||('0x'+u16(d,o+8).toString(16)), bif:loc>>>20, tile:(loc>>>14)&0x3F, file:loc&0x3FFF}); }
    return {bifs, res:out};
  }
  /* ---------- BIF: BIFFV1 (plain), BIFCV1.0 (zlib blocks), BIF V1.0 (one zlib stream) → plain BIFF bytes */
  async function bifPlain(d){
    const s=sig(d);
    if(s==='BIFFV1  ') return d;
    if(s==='BIFCV1.0'){ const total=u32(d,8), out=new Uint8Array(total); let p=12, q=0;
      while(p<d.length && q<total){ const dl=u32(d,p), cl=u32(d,p+4); const b=await inflate(d.subarray(p+8,p+8+cl)); out.set(b.subarray(0,dl),q); q+=dl; p+=8+cl; }
      return out; }
    if(s==='BIF V1.0'){ const nl=u32(d,8), p=12+nl, cl=u32(d,p+4); return await inflate(d.subarray(p+8,p+8+cl)); }
    throw new Error('BIF desconocido: '+s);
  }
  function bifEntries(d){
    const nF=u32(d,8), nT=u32(d,12), o=u32(d,16), files=new Map(), tiles=new Map();
    for(let i=0;i<nF;i++){ const e=o+i*16; files.set(u32(d,e)&0x3FFF, {off:u32(d,e+4), size:u32(d,e+8)}); }
    for(let i=0;i<nT;i++){ const e=o+nF*16+i*20; tiles.set((u32(d,e)>>>14)&0x3F, {off:u32(d,e+4), n:u32(d,e+8), tsize:u32(d,e+12)}); }
    return {files, tiles};
  }
  // a tileset stored in a BIF has no TIS header: rebuild one
  function tisFromBif(d, t){
    const h=new Uint8Array(24+t.n*t.tsize), dv=new DataView(h.buffer);
    h.set([84,73,83,32,86,49,32,32]); dv.setUint32(8,t.n,true); dv.setUint32(12,t.tsize,true); dv.setUint32(16,24,true); dv.setUint32(20,64,true);
    h.set(d.subarray(t.off,t.off+t.n*t.tsize),24); return h;
  }

  /* ---------- TLK */
  function parseTlk(d){
    if(sig(d)!=='TLK V1  ') throw new Error('TLK no válido');
    const n=u32(d,10), base=u32(d,14), dec=new TextDecoder('utf-8');
    return { count:n, get(i){ if(i==null||i<0||i>=n||i===0xFFFFFFFF) return ''; const e=18+i*26, off=u32(d,e+18), len=u32(d,e+22);
      return len? dec.decode(d.subarray(base+off, base+off+len)) : ''; } };
  }

  /* ---------- BMP (search / light / height maps): 4, 8 or 24 bit → {w,h,idx|rgb,pal} */
  function parseBmp(d){
    if(d[0]!==0x42||d[1]!==0x4D) throw new Error('BMP no válido');
    const off=u32(d,10), hs=u32(d,14), w=s32(d,18), hh=s32(d,22), bpp=u16(d,28), h=Math.abs(hh), bottomUp=hh>0;
    const nCol= bpp<=8 ? (u32(d,46)||(1<<bpp)) : 0, pal=[];
    for(let i=0;i<nCol;i++){ const o=14+hs+i*4; pal.push([d[o+2],d[o+1],d[o]]); }
    const stride=((w*bpp+31)>>5)<<2;
    if(bpp<=8){ const idx=new Uint8Array(w*h);
      for(let y=0;y<h;y++){ const ro=off+(bottomUp? h-1-y : y)*stride;
        for(let x=0;x<w;x++){ let v; if(bpp===8) v=d[ro+x]; else if(bpp===4){ const b=d[ro+(x>>1)]; v= x&1 ? b&15 : b>>4; } else { const b=d[ro+(x>>3)]; v=(b>>(7-(x&7)))&1; } idx[y*w+x]=v; } }
      return {w,h,bpp,idx,pal}; }
    const rgb=new Uint8Array(w*h*3), bs=bpp>>3;
    for(let y=0;y<h;y++){ const ro=off+(bottomUp? h-1-y : y)*stride; for(let x=0;x<w;x++){ const o=ro+x*bs, i=(y*w+x)*3; rgb[i]=d[o+2]; rgb[i+1]=d[o+1]; rgb[i+2]=d[o]; } }
    return {w,h,bpp,rgb};
  }

  /* ---------- PVRZ → RGBA (DXT1 / DXT5) */
  async function parsePvrz(d){
    const p=await inflate(d.subarray(4));
    if(u32(p,0)!==0x03525650) throw new Error('PVR no válido');
    const fmt=u32(p,8), H=u32(p,24), W=u32(p,28), meta=u32(p,48), data=52+meta;
    const rgba=new Uint8Array(W*H*4);
    const c565=(c,o)=>{ o[0]=((c>>11)&31)*255/31|0; o[1]=((c>>5)&63)*255/63|0; o[2]=(c&31)*255/31|0; };
    const C=[[0,0,0],[0,0,0],[0,0,0],[0,0,0]];
    const bw=W>>2, bh=H>>2, bsz= fmt===7? 8 : 16;
    for(let by=0;by<bh;by++) for(let bx=0;bx<bw;bx++){
      let o=data+(by*bw+bx)*bsz; let alpha=null;
      if(fmt===11){ // DXT5 alpha block
        const a0=p[o], a1=p[o+1], A=[a0,a1]; if(a0>a1){ for(let i=1;i<7;i++) A.push(((7-i)*a0+i*a1)/7|0); } else { for(let i=1;i<5;i++) A.push(((5-i)*a0+i*a1)/5|0); A.push(0,255); }
        alpha=new Uint8Array(16); let bits=0n; for(let i=0;i<6;i++) bits|=BigInt(p[o+2+i])<<BigInt(8*i);
        for(let i=0;i<16;i++) alpha[i]=A[Number((bits>>BigInt(3*i))&7n)];
        o+=8; }
      const c0=u16(p,o), c1=u16(p,o+2); c565(c0,C[0]); c565(c1,C[1]);
      const opaque4 = c0>c1 || fmt===11;
      if(opaque4){ for(let k=0;k<3;k++){ C[2][k]=(2*C[0][k]+C[1][k])/3|0; C[3][k]=(C[0][k]+2*C[1][k])/3|0; } }
      else { for(let k=0;k<3;k++){ C[2][k]=(C[0][k]+C[1][k])>>1; C[3][k]=0; } }
      const bits=u32(p,o+4);
      for(let i=0;i<16;i++){ const ci=(bits>>>(2*i))&3, x=bx*4+(i&3), y=by*4+(i>>2), q=(y*W+x)*4, c=C[ci];
        rgba[q]=c[0]; rgba[q+1]=c[1]; rgba[q+2]=c[2]; rgba[q+3]= alpha? alpha[i] : (!opaque4 && ci===3 ? 0 : 255); }
    }
    return {w:W,h:H,rgba,fmt};
  }

  /* ---------- TIS: palette tiles (5120 bytes) or PVRZ references (12 bytes) */
  function parseTis(d){
    if(sig(d)!=='TIS V1  ') throw new Error('TIS no válido');
    const n=u32(d,8), len=u32(d,12), hdr=u32(d,16), dim=u32(d,20)||64;
    return { n, dim, pvrz: len===12, tile(i){ const o=hdr+i*len;
      if(len===12) return {page:s32(d,o), x:u32(d,o+4), y:u32(d,o+8)};
      const pal=d.subarray(o,o+1024), px=d.subarray(o+1024,o+1024+dim*dim); return {pal, px}; } };
  }
  // EE PVRZ name of a tileset page: first letter + letters 3-6 (+N for night) + 2-digit page
  const pvrzName=(tis,page)=>{ const t=tis.toUpperCase(); return t[0]+t.slice(2,6)+(t.length>6 && t[6]==='N' ? 'N' : '')+String(page).padStart(2,'0'); };

  /* ---------- MOS (minimap): V1 palette blocks, V2 PVRZ blocks, MOSC compressed */
  async function parseMos(d){
    if(sig(d)==='MOSCV1  ') d=await inflate(d.subarray(12));
    const s=sig(d);
    if(s==='MOS V1  '){ const W=u16(d,8), H=u16(d,10), cols=u16(d,12), rows=u16(d,14), bs=u32(d,16), po=u32(d,20);
      const rgba=new Uint8Array(W*H*4), nb=cols*rows, to=po+nb*1024, dataBase=to+nb*4;
      for(let b=0;b<nb;b++){ const bx=b%cols, by=(b/cols)|0, bw=Math.min(bs,W-bx*bs), bh=Math.min(bs,H-by*bs), pal=po+b*1024, px=dataBase+u32(d,to+b*4);
        for(let y=0;y<bh;y++) for(let x=0;x<bw;x++){ const v=d[px+y*bw+x], q=((by*bs+y)*W+bx*bs+x)*4, pp=pal+v*4;
          rgba[q]=d[pp+2]; rgba[q+1]=d[pp+1]; rgba[q+2]=d[pp]; rgba[q+3]=(d[pp]===0&&d[pp+1]===255&&d[pp+2]===0)?0:255; } }
      return {w:W,h:H,rgba}; }
    if(s==='MOS V2  '){ const W=u32(d,8), H=u32(d,12), nb=u32(d,16), bo=u32(d,20), blocks=[];
      for(let i=0;i<nb;i++){ const o=bo+i*28; blocks.push({page:u32(d,o), sx:u32(d,o+4), sy:u32(d,o+8), w:u32(d,o+12), h:u32(d,o+16), dx:u32(d,o+20), dy:u32(d,o+24)}); }
      return {w:W,h:H,blocks}; }
    throw new Error('MOS no válido: '+s);
  }

  /* ---------- WED V1.3 */
  function parseWed(d){
    if(sig(d)!=='WED V1.3') throw new Error('WED no válido');
    const nOv=u32(d,8), nDoor=u32(d,12), oOv=u32(d,16), oSec=u32(d,20), oDoor=u32(d,24), oDoorCells=u32(d,28);
    const nPoly=u32(d,oSec), oPoly=u32(d,oSec+4), oVert=u32(d,oSec+8), oWG=u32(d,oSec+12), oPLook=u32(d,oSec+16);
    const verts=(start,n)=>{ const p=[]; for(let i=0;i<n;i++){ const o=oVert+(start+i)*4; p.push(u16(d,o), u16(d,o+2)); } return p; };
    const poly=o=>({ pts:verts(u32(d,o),u32(d,o+4)), flags:u8(d,o+8), height:s8(d,o+9), box:[u16(d,o+10),u16(d,o+12),u16(d,o+14),u16(d,o+16)] });
    const s8=(dd,o)=>{ const v=dd[o]; return v>127? v-256 : v; };
    const overlays=[];
    for(let i=0;i<nOv;i++){ const o=oOv+i*24, w=u16(d,o), h=u16(d,o+2), tm=u32(d,o+16), lu=u32(d,o+20);
      const cells=[]; for(let c=0;c<w*h;c++){ const e=tm+c*10; cells.push({start:u16(d,e), count:u16(d,e+2), alt:s16(d,e+4), mask:u8(d,e+6)}); }
      overlays.push({w, h, tis:res(d,o+4), unique:u16(d,o+12), movement:u16(d,o+14), cells, lookup:lu}); }
    const lookup=(ov,i)=>u16(d, ov.lookup+i*2);
    const walls=[]; for(let i=0;i<nPoly;i++) walls.push(poly(oPoly+i*18));
    const doors=[]; for(let i=0;i<nDoor;i++){ const o=oDoor+i*26, fc=u16(d,o+10), nc=u16(d,o+12), npo=u16(d,o+14), npc=u16(d,o+16), opo=u32(d,o+18), opc=u32(d,o+22);
      const cells=[]; for(let k=0;k<nc;k++) cells.push(u16(d, oDoorCells+(fc+k)*2));
      const open=[], closed=[]; for(let k=0;k<npo;k++) open.push(poly(opo+k*18)); for(let k=0;k<npc;k++) closed.push(poly(opc+k*18));
      doors.push({name:res(d,o), closed:u16(d,o+8)===1, cells, open, closed_:closed}); }
    // wall groups: 10×7 tiles each → indices into the polygon lookup table
    const ov0=overlays[0], gw=ov0? Math.ceil(ov0.w/10) : 0, gh=ov0? Math.ceil(ov0.h*2/15) : 0, groups=[];
    for(let i=0;i<gw*gh;i++){ const o=oWG+i*4; if(o+4>d.length) break; const st=u16(d,o), n=u16(d,o+2), ids=[]; for(let k=0;k<n;k++) ids.push(u16(d,oPLook+(st+k)*2)); groups.push(ids); }
    return {overlays, walls, doors, groups, lookup};
  }

  /* ---------- ARE V1.0 (BG1 / BG2 / EE / EET) */
  function parseAre(d){
    if(sig(d)!=='AREAV1.0') throw new Error('ARE V1.0 no válido ('+sig(d)+')');
    const H={ wed:res(d,8), lastSaved:u32(d,0x10), flags:u32(d,0x14),
      north:res(d,0x18), northFlags:u32(d,0x20), east:res(d,0x24), eastFlags:u32(d,0x2C), south:res(d,0x30), southFlags:u32(d,0x38), west:res(d,0x3C), westFlags:u32(d,0x44),
      type:u16(d,0x48), rain:u16(d,0x4A), snow:u16(d,0x4C), fog:u16(d,0x4E), lightning:u16(d,0x50), wind:u16(d,0x52),
      script:res(d,0x94), restDay:res(d,0xD4), restNight:res(d,0xDC) };
    const n={ actors:[0x54,u16(d,0x58)], regions:[0x5C,u16(d,0x5A)], spawns:[0x60,u32(d,0x64)], entrances:[0x68,u32(d,0x6C)],
      containers:[0x70,u16(d,0x74)], items:[0x78,u16(d,0x76)], vertices:[0x7C,u16(d,0x80)], ambients:[0x84,u16(d,0x82)],
      variables:[0x88,u32(d,0x8C)], doors:[0xA8,u32(d,0xA4)], animations:[0xB0,u32(d,0xAC)], tiled:[0xB8,u32(d,0xB4)],
      notes:[0xC4,u32(d,0xC8)], traps:[0xCC,u32(d,0xD0)] };
    const off=k=>u32(d,n[k][0]), cnt=k=>n[k][1];
    const V=(i,c)=>{ const p=[], o=off('vertices'); for(let k=0;k<c;k++){ p.push(u16(d,o+(i+k)*4), u16(d,o+(i+k)*4+2)); } return p; };
    const list=(k,size,fn)=>{ const out=[], o=off(k), c=cnt(k); if(!o) return out; for(let i=0;i<c;i++){ if(o+(i+1)*size>d.length) break; const r=fn(o+i*size,i); r._raw=d.slice(o+i*size,o+(i+1)*size); out.push(r); } return out; };
    const box=o=>[u16(d,o),u16(d,o+2),u16(d,o+4),u16(d,o+6)];
    const actors=list('actors',0x110,o=>({ name:str(d,o,32), x:u16(d,o+0x20), y:u16(d,o+0x22), dx:u16(d,o+0x24), dy:u16(d,o+0x26), flags:u32(d,o+0x28),
      spawned:u16(d,o+0x2C), anim:u32(d,o+0x30), orient:u16(d,o+0x34), removal:u32(d,o+0x38), moveDist:u16(d,o+0x3C), moveDistObj:u16(d,o+0x3E), schedule:u32(d,o+0x40),
      talked:u32(d,o+0x44), dialog:res(d,o+0x48), scrOverride:res(d,o+0x50), scrGeneral:res(d,o+0x58), scrClass:res(d,o+0x60), scrRace:res(d,o+0x68),
      scrDefault:res(d,o+0x70), scrSpecific:res(d,o+0x78), cre:res(d,o+0x80), creOff:u32(d,o+0x88), creSize:u32(d,o+0x8C),
      creData: u32(d,o+0x88) && u32(d,o+0x8C) && u32(d,o+0x88)+u32(d,o+0x8C)<=d.length ? d.slice(u32(d,o+0x88), u32(d,o+0x88)+u32(d,o+0x8C)) : null }));
    const regions=list('regions',0xC4,o=>({ name:str(d,o,32), type:u16(d,o+0x20), box:box(o+0x22), pts:V(u32(d,o+0x2C),u16(d,o+0x2A)),
      trigger:u32(d,o+0x30), cursor:u32(d,o+0x34), dest:res(d,o+0x38), entrance:str(d,o+0x40,32), flags:u32(d,o+0x60), info:u32(d,o+0x64),
      trapDetect:u16(d,o+0x68), trapRemove:u16(d,o+0x6A), trapped:u16(d,o+0x6C), trapDetected:u16(d,o+0x6E), launchX:u16(d,o+0x70), launchY:u16(d,o+0x72),
      key:res(d,o+0x74), script:res(d,o+0x7C), useX:u16(d,o+0x84), useY:u16(d,o+0x86), sound:res(d,o+0xBC) }));
    const spawns=list('spawns',0xC8,o=>{ const cres=[]; for(let k=0;k<10;k++){ const r=res(d,o+0x24+k*8); if(r) cres.push(r); }
      return { name:str(d,o,32), x:u16(d,o+0x20), y:u16(d,o+0x22), cres, count:u16(d,o+0x74), base:u16(d,o+0x76), freq:u16(d,o+0x78), method:u16(d,o+0x7A),
        removal:u32(d,o+0x7C), moveDist:u16(d,o+0x80), moveDistObj:u16(d,o+0x82), max:u16(d,o+0x84), active:u16(d,o+0x86), schedule:u32(d,o+0x88), dayProb:u16(d,o+0x8C), nightProb:u16(d,o+0x8E) }; });
    const entrances=list('entrances',0x68,o=>({ name:str(d,o,32), x:u16(d,o+0x20), y:u16(d,o+0x22), orient:u16(d,o+0x24) }));
    const items=list('items',0x14,o=>({ res:res(d,o), expire:u16(d,o+8), q1:u16(d,o+10), q2:u16(d,o+12), q3:u16(d,o+14), flags:u32(d,o+16) }));
    const containers=list('containers',0xC0,o=>{ const fi=u32(d,o+0x40), ni=u32(d,o+0x44);
      return { name:str(d,o,32), x:u16(d,o+0x20), y:u16(d,o+0x22), type:u16(d,o+0x24), lock:u16(d,o+0x26), flags:u32(d,o+0x28),
        trapDetect:u16(d,o+0x2C), trapRemove:u16(d,o+0x2E), trapped:u16(d,o+0x30), trapDetected:u16(d,o+0x32), launchX:u16(d,o+0x34), launchY:u16(d,o+0x36),
        box:box(o+0x38), items:items.slice(fi,fi+ni), trapScript:res(d,o+0x48), pts:V(u32(d,o+0x50),u16(d,o+0x54)), range:u16(d,o+0x56),
        owner:str(d,o+0x58,32), key:res(d,o+0x78), breakDiff:u32(d,o+0x80), lockText:u32(d,o+0x84) }; });
    const ambients=list('ambients',0xD4,o=>{ const snd=[]; for(let k=0;k<10;k++){ const r=res(d,o+0x30+k*8); if(r) snd.push(r); }
      return { name:str(d,o,32), x:u16(d,o+0x20), y:u16(d,o+0x22), radius:u16(d,o+0x24), height:u16(d,o+0x26), pitchVar:u32(d,o+0x28), volVar:u16(d,o+0x2C), volume:u16(d,o+0x2E),
        sounds:snd, nSounds:u16(d,o+0x80), interval:u32(d,o+0x84), intervalVar:u32(d,o+0x88), schedule:u32(d,o+0x8C), flags:u32(d,o+0x90) }; });
    const variables=list('variables',0x54,o=>({ name:str(d,o,32), type:u16(d,o+0x20), value:s32(d,o+0x28) }));
    const doors=list('doors',0xC8,o=>({ name:str(d,o,32), id:res(d,o+0x20), flags:u32(d,o+0x28),
      open:V(u32(d,o+0x2C),u16(d,o+0x30)), closed:V(u32(d,o+0x34),u16(d,o+0x32)), boxOpen:box(o+0x38), boxClosed:box(o+0x40),
      impOpen:V(u32(d,o+0x48),u16(d,o+0x4C)), impClosed:V(u32(d,o+0x50),u16(d,o+0x4E)),     // search-map cells (16×12) the door blocks when open / closed
      hp:u16(d,o+0x54), ac:u16(d,o+0x56), sndOpen:res(d,o+0x58), sndClose:res(d,o+0x60), cursor:u32(d,o+0x68),
      trapDetect:u16(d,o+0x6C), trapRemove:u16(d,o+0x6E), trapped:u16(d,o+0x70), trapDetected:u16(d,o+0x72), launchX:u16(d,o+0x74), launchY:u16(d,o+0x76),
      key:res(d,o+0x78), script:res(d,o+0x80), secret:u32(d,o+0x88), lock:u32(d,o+0x8C), p1x:u16(d,o+0x90), p1y:u16(d,o+0x92), p2x:u16(d,o+0x94), p2y:u16(d,o+0x96),
      lockText:u32(d,o+0x98), travel:str(d,o+0x9C,24), speaker:u32(d,o+0xB4), dialog:res(d,o+0xB8) }));
    const animations=list('animations',0x4C,o=>({ name:str(d,o,32), x:u16(d,o+0x20), y:u16(d,o+0x22), schedule:u32(d,o+0x24), bam:res(d,o+0x28),
      seq:u16(d,o+0x30), frame:u16(d,o+0x32), flags:u32(d,o+0x34), height:s16(d,o+0x38), trans:u16(d,o+0x3A), startRange:u16(d,o+0x3C),
      loopChance:u8(d,o+0x3E), skip:u8(d,o+0x3F), palette:res(d,o+0x40) }));
    const notes=list('notes',0x34,o=>({ x:u16(d,o), y:u16(d,o+2), text:u32(d,o+4), where:u16(d,o+8), color:u16(d,o+10) }));
    const tiled=list('tiled',0x6C,o=>({ name:str(d,o,32), id:res(d,o+0x20), flags:u32(d,o+0x28) }));
    const traps=list('traps',0x1C,o=>({ pro:res(d,o), effData: u32(d,o+8)&&u16(d,o+0xC)&&u32(d,o+8)+u16(d,o+0xC)<=d.length ? d.slice(u32(d,o+8),u32(d,o+8)+u16(d,o+0xC)) : null, ticks:u16(d,o+0x10), x:u16(d,o+0x14), y:u16(d,o+0x16), z:u16(d,o+0x18), target:u8(d,o+0x1A), party:u8(d,o+0x1B) }));
    const so=u32(d,0xBC), songs= so && so+0x90<=d.length ? { day:u32(d,so), night:u32(d,so+4), win:u32(d,so+8), battle:u32(d,so+12), lose:u32(d,so+16),
      ambDay1:res(d,so+0x3C), ambDay2:res(d,so+0x44), ambDayVol:u32(d,so+0x4C), ambNight1:res(d,so+0x50), ambNight2:res(d,so+0x58), ambNightVol:u32(d,so+0x60), reverb:u32(d,so+0x64), _raw:d.slice(so,so+0x90) } : null;
    const ro=u32(d,0xC0), rest= ro && ro+0xE4<=d.length ? (()=>{ const cres=[]; for(let k=0;k<10;k++){ const r=res(d,ro+0x48+k*8); if(r) cres.push(r); }
      return { name:str(d,ro,32), cres, count:u16(d,ro+0x98), difficulty:u16(d,ro+0x9A), max:u16(d,ro+0xA4), active:u16(d,ro+0xA6), dayProb:u16(d,ro+0xA8), nightProb:u16(d,ro+0xAA), _raw:d.slice(ro,ro+0xE4) }; })() : null;
    const eo=u32(d,0xA0), es=u32(d,0x9C), explored= eo && es ? d.slice(eo,eo+es) : null;
    H._raw=d.slice(0,Math.min(d.length,0x11C));
    return { header:H, actors, regions, spawns, entrances, containers, ambients, variables, doors, animations, notes, tiled, traps, songs, rest, explored };
  }

  return { TYPES, parseKey, bifPlain, bifEntries, tisFromBif, parseTlk, parseBmp, parsePvrz, parseTis, pvrzName, parseMos, parseWed, parseAre,
    setInflate(f){ inflate=f; }, u16, u32, s16, s32, str, res };
})();
if(typeof module!=='undefined') module.exports=IEF;
