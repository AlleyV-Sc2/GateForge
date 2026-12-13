"use strict";
/* ============================================================ FRM16 DECODER (textures and game content) */
const FRM16 = {
  // Decodes a .frm16 to a canvas. Detects the type from the header:
  //  · magic 01 32 10            → MDL16-style frame (RLE + shift): uses the MDL engine
  //  · magic 32 10, flags 0x0040 → RAW (raw RGB565, data at offset 32)  [terrain textures]
  //  · magic 32 10, flags 0x0044 → compressed (RLE at offset 40, NO shift, with transparency)
  decode(d){
    if(!d || d.length<16) return null;
    // frame(s) embedded in an MDL16: 01 32 10
    if(d[0]===0x01 && d[1]===0x32 && d[2]===0x10){
      const frames=MDL.decodeAll(d).filter(f=>f.opaque>0);
      if(!frames.length) return null;
      frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque);   // non-shadow first
      return MDL.toCanvas(frames[0].rows,frames[0].width,0,true);   // no shift: the table places each row
    }
    // standalone FRM16: 32 10
    if(d[0]===0x32 && d[1]===0x10){
      const flags=d[12]|(d[13]<<8);
      if(flags & 0x04){                                       // compressed (RLE + layers + tables)
        const fr=MDL.decodeFrameComposite(d,0);
        if(fr && fr.opaque>0) return MDL.toCanvas(fr.rows,fr.width,0,true);
        return null;
      }
      // RAW (raw RGB565) — terrain textures. Pixels start right after the 36-byte header
      // (5 buffer sizes end at 0x24; reading from 32 shifted the image 2 px and put 2 black px per tile)
      const w=d[6]|(d[7]<<8), h=d[8]|(d[9]<<8);
      if(w<1||h<1||w>8192||h>8192) return null;
      const u32=o=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0;
      let st=36; if(u32(16)===w*h*2+4 && u32(36)===u32(16)) st=40;
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      const ctx=cv.getContext('2d'), img=ctx.createImageData(w,h), o=img.data;
      const put=(idx,v)=>{ o[idx]=((v>>11)&31)*255/31; o[idx+1]=((v>>5)&63)*255/63; o[idx+2]=(v&31)*255/31; o[idx+3]=255; };
      for(let i=0;i<w*h;i++){ const p=st+i*2; if(p+1<d.length) put(i*4, d[p]|(d[p+1]<<8)); }
      ctx.putImageData(img,0,0); return cv;
    }
    // container (SEQ16 or other wrapper): look for embedded 01 32 10 frames
    const frames=MDL.decodeAll(d).filter(f=>f.opaque>0);
    if(frames.length){ frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque); return MDL.toCanvas(frames[0].rows,frames[0].width,0,false); }
    return null;
  }
};
function isFrm16Key(key){ const i=state.files.get(key); return !!(i && (i.frm16 || i.seq16 || /\.(frm16|seq16)$/i.test(i.rel||''))); }

