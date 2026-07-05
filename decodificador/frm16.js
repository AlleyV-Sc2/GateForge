"use strict";
/* ============================================================ DECODIFICADOR FRM16 (texturas y contenido del juego) */
const FRM16 = {
  // Decodifica un .frm16 a un canvas. Detecta el tipo por la cabecera:
  //  · magic 01 32 10            → frame estilo MDL16 (RLE + shift): usa el motor MDL
  //  · magic 32 10, flags 0x0040 → RAW (RGB565 crudo, datos en offset 32)  [texturas de terreno]
  //  · magic 32 10, flags 0x0044 → comprimido (RLE en offset 40, SIN shift, con transparencia)
  decode(d){
    if(!d || d.length<16) return null;
    // frame(s) embebido(s) en MDL16: 01 32 10
    if(d[0]===0x01 && d[1]===0x32 && d[2]===0x10){
      const frames=MDL.decodeAll(d).filter(f=>f.opaque>0);
      if(!frames.length) return null;
      frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque);   // no-sombra primero
      return MDL.toCanvas(frames[0].rows,frames[0].width,0,true);   // sin shift: la tabla coloca cada fila
    }
    // FRM16 suelto: 32 10
    if(d[0]===0x32 && d[1]===0x10){
      const flags=d[12]|(d[13]<<8);
      if(flags & 0x04){                                       // comprimido (RLE + capas + tablas)
        const fr=MDL.decodeFrameComposite(d,0);
        if(fr && fr.opaque>0) return MDL.toCanvas(fr.rows,fr.width,0,true);
        return null;
      }
      // RAW (RGB565 crudo en offset 32) — texturas de terreno
      const w=d[6]|(d[7]<<8), h=d[8]|(d[9]<<8);
      if(w<1||h<1||w>8192||h>8192) return null;
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      const ctx=cv.getContext('2d'), img=ctx.createImageData(w,h), o=img.data;
      const put=(idx,v)=>{ o[idx]=((v>>11)&31)*255/31; o[idx+1]=((v>>5)&63)*255/63; o[idx+2]=(v&31)*255/31; o[idx+3]=255; };
      for(let i=0;i<w*h;i++){ const p=32+i*2; if(p+1<d.length) put(i*4, d[p]|(d[p+1]<<8)); }
      ctx.putImageData(img,0,0); return cv;
    }
    // contenedor (SEQ16 u otro envoltorio): buscar frames 01 32 10 embebidos
    const frames=MDL.decodeAll(d).filter(f=>f.opaque>0);
    if(frames.length){ frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque); return MDL.toCanvas(frames[0].rows,frames[0].width,0,false); }
    return null;
  }
};
function isFrm16Key(key){ const i=state.files.get(key); return !!(i && (i.frm16 || i.seq16 || /\.(frm16|seq16)$/i.test(i.rel||''))); }

