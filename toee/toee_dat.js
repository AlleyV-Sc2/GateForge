"use strict";
/* ============================================================ TROIKA .DAT ARCHIVES (The Temple of Elemental Evil)
   Read straight from the game folder, nothing extracted by hand (after OpenTemple's TroikaArchive):
   · footer = last 12 bytes: «1TAD» signature, ?, size of the file table (u32);
   · file table at (end − size): u32 count, then per entry: u32 name length, name (nul-padded),
     u32 (old pointer), u32 attributes (2 = zlib-compressed, 0x400 = folder), u32 original size,
     u32 size in the archive, u32 offset, i32 parent, i32 first child, i32 next sibling;
     a name is one path segment, the full path follows the parents;
   · the game looks in modules\ToEE.dat first, then ToEE4 … ToEE1, then tig.dat: the first one wins.
   Works in the browser (File / Blob) and in Node (fs.openAsBlob) for the tests. */
const TOEEDAT=(()=>{
  const NODE=typeof window==='undefined';
  const ORDER=['modules/toee.dat','toee4.dat','toee3.dat','toee2.dat','toee1.dat','tig.dat'];
  async function bytes(file,a,b){ return new Uint8Array(await file.slice(a,b).arrayBuffer()); }
  // the file table of one archive → {name, file, entries:[{path, attr, orig, disk, off}]} (folders left out)
  async function open(file,name){
    const L=file.size, foot=await bytes(file,L-12,L), fv=new DataView(foot.buffer,foot.byteOffset,12);
    const sig=String.fromCharCode(foot[0],foot[1],foot[2],foot[3]);
    if(sig!=='1TAD' && sig!==' TAD') throw new Error(`${name}: no es un .dat de Troika`);
    const size=fv.getUint32(8,true); if(!(size>4 && size<=L)) throw new Error(`${name}: tabla de archivos rota`);
    const t=await bytes(file,L-size,L), v=new DataView(t.buffer,t.byteOffset,t.byteLength), n=v.getUint32(0,true);
    const names=new Array(n), parent=new Int32Array(n), E=[]; let p=4;
    for(let i=0;i<n;i++){
      const nl=v.getInt32(p,true); p+=4; let s=''; for(let k=0;k<nl;k++){ const c=t[p+k]; if(!c) break; s+=String.fromCharCode(c); } p+=nl;
      const attr=v.getUint32(p+4,true), orig=v.getUint32(p+8,true), disk=v.getUint32(p+12,true), off=v.getUint32(p+16,true);
      parent[i]=v.getInt32(p+20,true); p+=32; names[i]=s;
      if(!(attr&0x400)) E.push({i, attr, orig, disk, off});
    }
    const full=new Array(n);
    const fp=i=>{ if(full[i]!=null) return full[i]; const q=parent[i]; return full[i]= q<0||q>=n? names[i] : fp(q)+'/'+names[i]; };
    for(const e of E){ e.path=fp(e.i); delete e.i; }
    return {name, file, entries:E};
  }
  async function inflate(u8){
    if(NODE) return new Uint8Array(require('zlib').inflateSync(u8));
    const s=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  // one file of an archive (inflated when stored compressed)
  async function read(arc,e){ const raw=await bytes(arc.file,e.off,e.off+e.disk); return (e.attr&2)? inflate(raw) : raw; }
  // files: Map(lower-case path inside the game folder → File); → {arcs, idx: Map(lower-case path → {arc, e})}
  async function index(files){
    const arcs=[], idx=new Map();
    for(const n of ORDER){ const f=files.get(n); if(f) arcs.push(await open(f,n)); }
    for(const a of arcs) for(const e of a.entries){ const k=e.path.toLowerCase(); if(!idx.has(k)) idx.set(k,{arc:a,e}); }
    return {arcs, idx};
  }
  return { ORDER, open, read, inflate, index };
})();
if(typeof window!=='undefined') window.TOEEDAT=TOEEDAT;
if(typeof module!=='undefined') module.exports=TOEEDAT;
