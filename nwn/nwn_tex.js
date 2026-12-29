"use strict";
/* ============================================================ NEVERWINTER NIGHTS · textures
   TGA (plain or RLE, true colour or grey), the game's own DDS (a 20-byte header — width, height, 3 = DXT1 /
   4 = DXT5, size, mean alpha — then the DXT mip levels), standard DDS, PLT (the recolourable textures: a grey
   value + a layer per pixel; drawn with default colours) and TXI (texture options: decal, blending…).
   Out: {w, h, rgba, alpha (has see-through pixels)}. The rows of rgba come as the game uses them: the FIRST row is
   the BOTTOM of the picture (texture coordinate v = 0), like a plain TGA and the game's DDS. Flip it to look at it.
   No DOM: also used in the tests. */
const NWNTEX=(()=>{
  const F= typeof NWNF!=='undefined'? NWNF : require('./nwn_formats.js');
  const {u16,u32,str}=F;

  function tga(d){
    const idLen=d[0], cmType=d[1], type=d[2], w=u16(d,12), h=u16(d,14), bpp=d[16], desc=d[17];
    const top=!!(desc&0x20), px=bpp>>3, out=new Uint8Array(w*h*4);
    let p=18+idLen+(cmType? u16(d,5)*((d[7]+7)>>3) : 0);
    const put=(i,o)=>{ if(px===1){ out[o]=out[o+1]=out[o+2]=d[i]; out[o+3]=255; }
      else if(px===2){ const v=u16(d,i); out[o]=((v>>10)&31)*255/31; out[o+1]=((v>>5)&31)*255/31; out[o+2]=(v&31)*255/31; out[o+3]= (v&0x8000)||bpp<16? 255 : 255; }
      else { out[o]=d[i+2]; out[o+1]=d[i+1]; out[o+2]=d[i]; out[o+3]= px===4? d[i+3] : 255; } };
    const N=w*h, idx=new Uint32Array(N);
    if(type===2||type===3){ for(let i=0;i<N;i++){ idx[i]=p; p+=px; } }
    else if(type===10||type===11){ let i=0; while(i<N && p<d.length){ const c=d[p++], n=(c&127)+1;
        if(c&128){ for(let k=0;k<n && i<N;k++) idx[i++]=p; p+=px; } else { for(let k=0;k<n && i<N;k++){ idx[i++]=p; p+=px; } } } }
    else throw new Error('TGA tipo '+type);
    for(let y=0;y<h;y++){ const sy= top? h-1-y : y; for(let x=0;x<w;x++) put(idx[sy*w+x], (y*w+x)*4); }
    let alpha=false; if(px===4) for(let i=3;i<out.length;i+=4) if(out[i]<250){ alpha=true; break; }
    return {w, h, rgba:out, alpha};
  }

  /* ---------- DXT1 / DXT5 blocks → RGBA */
  function c565(v,o){ o[0]=((v>>11)&31)*255/31|0; o[1]=((v>>5)&63)*255/63|0; o[2]=(v&31)*255/31|0; }
  function dxt(d, p, w, h, five){
    const out=new Uint8Array(w*h*4), c0=[0,0,0], c1=[0,0,0], C=[[0,0,0,255],[0,0,0,255],[0,0,0,255],[0,0,0,255]], A=new Uint8Array(8);
    for(let by=0;by<h;by+=4) for(let bx=0;bx<w;bx+=4){
      let ab=null;
      if(five){ const a0=d[p], a1=d[p+1]; A[0]=a0; A[1]=a1;
        if(a0>a1){ for(let k=1;k<7;k++) A[k+1]=((7-k)*a0+k*a1)/7|0; } else { for(let k=1;k<5;k++) A[k+1]=((5-k)*a0+k*a1)/5|0; A[6]=0; A[7]=255; }
        ab=p+2; p+=8; }
      const v0=u16(d,p), v1=u16(d,p+2); c565(v0,c0); c565(v1,c1);
      for(let k=0;k<3;k++){ C[0][k]=c0[k]; C[1][k]=c1[k]; }
      C[0][3]=C[1][3]=C[2][3]=255; C[3][3]=255;
      if(v0>v1 || five){ for(let k=0;k<3;k++){ C[2][k]=(2*c0[k]+c1[k])/3|0; C[3][k]=(c0[k]+2*c1[k])/3|0; } }
      else { for(let k=0;k<3;k++){ C[2][k]=(c0[k]+c1[k])>>1; C[3][k]=0; } C[3][3]=0; }
      const bits=u32(d,p+4); p+=8;
      let abits=0, abits2=0; if(five){ abits=d[ab]|(d[ab+1]<<8)|(d[ab+2]<<16); abits2=d[ab+3]|(d[ab+4]<<8)|(d[ab+5]<<16); }
      for(let j=0;j<4;j++) for(let i=0;i<4;i++){ const x=bx+i, y=by+j; if(x>=w||y>=h) continue;
        const k=j*4+i, c=C[(bits>>>(k*2))&3], o=(y*w+x)*4;
        out[o]=c[0]; out[o+1]=c[1]; out[o+2]=c[2];
        out[o+3]= five? A[ k<8? (abits>>(k*3))&7 : (abits2>>((k-8)*3))&7 ] : c[3]; }
    }
    return out;
  }
  // the game's DDS: width, height, 3 (DXT1) or 4 (DXT5), size of the first level, mean alpha
  function ddsNwn(d){
    const w=u32(d,0), h=u32(d,4), bpp=u32(d,8);
    if(!w || !h || w>8192 || h>8192 || (bpp!==3 && bpp!==4)) throw new Error('DDS de NWN no válido');
    const rgba=dxt(d, 20, w, h, bpp===4);
    let alpha=false; if(bpp===4) for(let i=3;i<rgba.length;i+=4) if(rgba[i]<250){ alpha=true; break; }
    return {w, h, rgba, alpha, dxt:{five:bpp===4, data:d.subarray(20)}};
  }
  function ddsStd(d){
    const h=u32(d,12), w=u32(d,16), fourcc=str(d,84,4);
    if(fourcc!=='DXT1' && fourcc!=='DXT5' && fourcc!=='DXT3') throw new Error('DDS '+fourcc);
    const rgba=dxt(d,128,w,h,fourcc!=='DXT1'); let alpha=false; if(fourcc!=='DXT1') for(let i=3;i<rgba.length;i+=4) if(rgba[i]<250){ alpha=true; break; }
    return {w,h,rgba,alpha};
  }
  function dds(d){ return str(d,0,4)==='DDS '? ddsStd(d) : ddsNwn(d); }

  // PLT: grey value + layer (skin, hair, metal 1-2, cloth 1-2, leather 1-2, tattoo 1-2) → default colours
  const PLT_COL=[[222,180,150],[110,70,40],[170,170,175],[150,130,90],[120,40,30],[60,70,110],[110,75,45],[80,55,35],[90,60,50],[60,50,70]];
  function plt(d){
    if(str(d,0,8)!=='PLT V1  ') throw new Error('PLT no válido');
    const w=u32(d,16), h=u32(d,20), out=new Uint8Array(w*h*4);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=24+(y*w+x)*2, v=d[i], L=Math.min(9,d[i+1]), c=PLT_COL[L], o=(y*w+x)*4, s=v/255*1.6;
      out[o]=Math.min(255,c[0]*s); out[o+1]=Math.min(255,c[1]*s); out[o+2]=Math.min(255,c[2]*s); out[o+3]=255; }
    return {w,h,rgba:out,alpha:false};
  }
  // TXI: options of a texture (lower-case keys)
  function txi(d){ const o={}; for(const l of F.str(d,0,d.length).split(/\r?\n/)){ const t=l.trim().split(/\s+/); if(t[0]) o[t[0].toLowerCase()]=t.slice(1).join(' '); } return o; }

  // a copy with the rows the right way up, to look at
  function flipped(t){ const o=new Uint8Array(t.rgba.length), r=t.w*4; for(let y=0;y<t.h;y++) o.set(t.rgba.subarray(y*r,y*r+r),(t.h-1-y)*r); return o; }
  // by name: the game's DDS first (better quality), then TGA, then PLT
  async function load(R, name, deep){
    const FN={dds, tga, plt};
    // where the player put it first (development, haks, module, override…), whatever its type (v12.6)
    if(R.find){ const f=await R.find(name, ['dds','tga','plt']);
      if(f){ try{ const t=FN[f.type](f.data); const x=await R.get(name,'txi'); t.txi= x? txi(x) : {}; t.kind=f.type; return t; }catch(_e){} } }
    for(const [ty,fn] of [['dds',dds],['tga',tga],['plt',plt]]){ const d=await R.get(name,ty); if(!d) continue;
      try{ const t=fn(d); const x=await R.get(name,'txi'); t.txi= x? txi(x) : {}; t.kind=ty; return t; }catch(_e){} }
    if(deep) return null;
    // no picture with that name (v15.1): the one its material names (.mtr), or the same one of a sister tileset
    // (tdm01_gold → tdt01_gold): a few models of the game ask for a texture that does not come with it
    const mt=await R.get(name,'mtr'); if(mt){ const q=/^\s*texture0\s+(\S+)/im.exec(String.fromCharCode.apply(null, mt.subarray(0,4096))); if(q && q[1].toLowerCase()!==String(name).toLowerCase()){ const t=await load(R, q[1].toLowerCase(), true); if(t) return t; } }
    const alt=sister(R, String(name).toLowerCase()); return alt? load(R, alt, true) : null;
  }
  const SIS=new WeakMap();
  function sister(R, name){
    const m=/^(t[a-z][a-z0-9]\d\d)_(.{4,})$/.exec(name); if(!m || !R.names || !R.has) return null;
    if(!SIS.has(R)){ const by=new Map(); for(const n of R.names(['dds','tga','plt'])){ const q=/^t[a-z][a-z0-9]\d\d_(.{4,})$/.exec(n); if(q){ if(!by.has(q[1])) by.set(q[1],[]); by.get(q[1]).push(n); } } SIS.set(R,by); }
    const near=n=>{ let k=0; while(k<5 && n[k]===name[k]) k++; return k; };
    return (SIS.get(R).get(m[2])||[]).filter(n=>n!==name && ['dds','tga','plt'].some(t=>R.has(n,t))).sort((a,b)=>near(b)-near(a) || (a<b? -1 : 1))[0]||null;
  }
  return { tga, dds, ddsNwn, ddsStd, plt, txi, dxt, flipped, load };
})();
if(typeof module!=='undefined') module.exports=NWNTEX;
