"use strict";
/* Pool of Radiance: Ruins of Myth Drannor (PoR2) — the map files the editor reads.
   Works in the browser and in Node (tests).
   · MCZ  one room piece: 1664×1280 px = 13×10 squares of 128 px; each square = a JPEG (red and
          blue swapped) + a zlib depth buffer (16-bit, 0xFFFF = nothing). Header: 130 × (jpeg len, depth len).
   · WMC  collision of a piece: triangles (3 corners, normal, d) in buckets; walls are the upright ones.
   · WMD  layout of a whole game map: columns × rows of pieces (−1 = empty).
   · INK  small 128×128 picture (RGB 565, upside down) of a piece.
   · randmap.txt / unit.nfo  the game's own random dungeon (any «unit» room fits next to any other). */
const POR2F=(()=>{
  const SUBS=130, SC=13, SR=10, SUB=128, W=1664, H=1280;
  const u32=(d,o)=>d[o]|d[o+1]<<8|d[o+2]<<16|(d[o+3]<<24>>>0);
  const dv=d=>new DataView(d.buffer,d.byteOffset,d.byteLength);
  const str=(d,o,n)=>{ let s=''; for(let i=0;i<n&&d[o+i];i++) s+=String.fromCharCode(d[o+i]); return s; };

  function mczIndex(d){
    let off=SUBS*8; const E=[];
    for(let i=0;i<SUBS;i++){ const jl=u32(d,i*8), zl=u32(d,i*8+4); E.push({jo:off,jl,zo:off+jl,zl}); off+=jl+zl; }
    if(off!==d.length) throw new Error('MCZ: size mismatch');
    return E;
  }
  // inflate one zlib stream (browser: DecompressionStream; Node: zlib)
  async function inflate(bytes){
    if(typeof DecompressionStream==='function'){
      const s=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      return new Uint8Array(await new Response(s).arrayBuffer());
    }
    return new Uint8Array(require('zlib').inflateSync(Buffer.from(bytes)));
  }
  // depth buffer of a piece → Uint16Array(1664*1280)
  async function mczDepth(d){
    const E=mczIndex(d), out=new Uint16Array(W*H);
    await Promise.all(E.map(async(e,i)=>{
      if(!e.zl) { fillSub(out,i,0xFFFF); return; }
      const z=await inflate(d.subarray(e.zo,e.zo+e.zl)), v=new Uint16Array(z.buffer,z.byteOffset,z.byteLength>>1);
      const x0=(i%SC)*SUB, y0=((i/SC)|0)*SUB;
      for(let y=0;y<SUB;y++) out.set(v.subarray(y*SUB,(y+1)*SUB), (y0+y)*W+x0);
    }));
    return out;
  }
  function fillSub(out,i,val){ const x0=(i%SC)*SUB, y0=((i/SC)|0)*SUB; for(let y=0;y<SUB;y++) out.fill(val,(y0+y)*W+x0,(y0+y)*W+x0+SUB); }
  // only the depth along the 4 edges (for the seam check): {t,b,l,r} Uint16Arrays
  async function mczEdges(d){
    const E=mczIndex(d), sub=async i=>{ const e=E[i]; if(!e.zl) return new Uint16Array(SUB*SUB).fill(0xFFFF); const z=await inflate(d.subarray(e.zo,e.zo+e.zl)); return new Uint16Array(z.buffer,z.byteOffset,z.byteLength>>1); };
    const t=new Uint16Array(W), b=new Uint16Array(W), l=new Uint16Array(H), r=new Uint16Array(H), need=new Map();
    const get=async i=>{ if(!need.has(i)) need.set(i,sub(i)); return need.get(i); };
    for(let c=0;c<SC;c++){ const T=await get(c), B=await get(117+c); t.set(T.subarray(0,SUB),c*SUB); b.set(B.subarray(127*SUB,128*SUB),c*SUB); }
    for(let q=0;q<SR;q++){ const L=await get(q*SC), R=await get(q*SC+12); for(let y=0;y<SUB;y++){ l[q*SUB+y]=L[y*SUB]; r[q*SUB+y]=R[y*SUB+127]; } }
    return {t,b,l,r};
  }
  // colour picture of a piece → canvas 1664×1280 (browser only)
  async function mczCanvas(d){
    const E=mczIndex(d), cv=document.createElement('canvas'); cv.width=W; cv.height=H;
    const x=cv.getContext('2d',{willReadFrequently:true});
    await Promise.all(E.map(async(e,i)=>{ if(!e.jl) return;
      const bmp=await createImageBitmap(new Blob([d.subarray(e.jo,e.jo+e.jl)],{type:'image/jpeg'}));
      x.drawImage(bmp,(i%SC)*SUB,((i/SC)|0)*SUB); if(bmp.close) bmp.close(); }));
    const im=x.getImageData(0,0,W,H), p=im.data;
    for(let i=0;i<p.length;i+=4){ const r=p[i]; p[i]=p[i+2]; p[i+2]=r; }       // the JPEGs keep blue where red goes
    x.putImageData(im,0,0); cv._por2=true; return cv;
  }
  // collision: {name, box:[x0,y0,z0,x1,y1,z1], cols, rows, ver, tris: Float32Array (13 per triangle), layer: Uint8Array}
  // A whole map's collision (version 2 or 3) keeps one triangle list per floor level in each bucket:
  // the ground and an upper level (a castle wall walk, a raised platform…). Rooms have one list.
  function wmc(d){
    const V=dv(d), f=o=>V.getFloat32(o,true), name=str(d,4,0x80);
    const xs=[],ys=[],zs=[]; for(let i=0;i<8;i++){ xs.push(f(0x84+i*12)); ys.push(f(0x88+i*12)); zs.push(f(0x8c+i*12)); }
    const cols=u32(d,0x22c), rows=u32(d,0x230), v0=u32(d,0x234), ver= v0>=1 && v0<=4 ? v0 : 1, seen=new Set(), T=[], Ly=[];
    // a big triangle is stored again in every bucket it crosses: keep one
    const same=new Set();
    for(let c=0;c<cols*rows;c++) for(let L=0;L<ver;L++){ const b=0x238+(c*ver+L)*8; if(b+8>d.length) break; const n=u32(d,b), o=u32(d,b+4);
      for(let k=0;k<n;k++){ const a=o+k*52; if(seen.has(a) || a+52>d.length) continue; seen.add(a);
        let key=L+':'; for(let j=0;j<9;j++) key+=f(a+j*4).toFixed(1)+','; if(same.has(key)) continue; same.add(key);
        for(let j=0;j<13;j++) T.push(f(a+j*4)); Ly.push(L); } }
    return { name, box:[Math.min(...xs),Math.min(...ys),Math.min(...zs),Math.max(...xs),Math.max(...ys),Math.max(...zs)], cols, rows, ver, tris:new Float32Array(T), layer:new Uint8Array(Ly) };
  }
  // layout of a game map: {cols, rows, names[], cells Int32Array (index into names or −1)}
  function wmd(d){
    const cols=u32(d,4), rows=u32(d,8), n=u32(d,32), names=[];
    let p=0x28; for(let i=0;i<n;i++){ names.push(str(d,p,14).toLowerCase().replace(/\.mcz$/,'')); p+=128; }
    const cells=new Int32Array(cols*rows); for(let i=0;i<cols*rows;i++) cells[i]=u32(d,p+i*4)|0;
    return {cols,rows,names,cells, at:(c,r)=>{ const i=cells[r*cols+c]; return i>=0? names[i] : null; }};
  }
  // small picture (128×128 RGBA, upright)
  function ink(d){
    const w=u32(d,52), h=u32(d,56); if(w!==128||h!==128||d.length<68+w*h*2) return null;
    const out=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const s=68+((h-1-y)*w+x)*2, v=d[s]|d[s+1]<<8, o=(y*w+x)*4;
      out[o]=((v>>11)&31)*255/31; out[o+1]=((v>>5)&63)*255/63; out[o+2]=(v&31)*255/31; out[o+3]=255; }
    return {w,h,data:out};
  }
  function randmap(text){
    const L=String(text).split(/\r?\n/), [c,r]=L[0].trim().split(/\s+/).map(Number), rows=[];
    for(let i=1;i<=r;i++) rows.push(L[i].trim().split(/\s+/).map(s=>s.toLowerCase()));
    return {cols:c, rows:r, grid:rows};
  }
  function unitNfo(text){
    const out=[]; for(const l of String(text).split(/\r?\n/)){ const m=l.match(/^\s*(unit\d+)\s+(\d+)/i); if(m) out.push({name:m[1].toLowerCase(), weight:+m[2]}); }
    return out;
  }
  return { W, H, SUB, mczIndex, mczDepth, mczEdges, mczCanvas, wmc, wmd, ink, randmap, unitNfo, inflate };
})();
if(typeof window!=='undefined') window.POR2F=POR2F;
if(typeof module!=='undefined') module.exports=POR2F;
