"use strict";
/* ============================================================ BG CHARACTER (v13.2)
   The person used to judge the scale and to walk the map: BG's human male fighter in plate, from the BAMs of the game
   that is loaded (CHMF4G1 stance, CHMF4G12 standing, CHMF4G11 walking). His place on the map is the BAM's own
   centre point, between his feet: the shadow falls below it (the old picture was put by its last row, the tip of the
   shadow, 13 px too high). Without the game: the built-in picture (a frame of CHMB1G1), with that frame's own centre.
   · Palette: 4-87 the seven colours (12 shades each), 88-255 their mixes; the shades from the game's RANGES12.BMP.
   · Directions: cycles 0-8 = south … west … north; the eastern ones are mirrored, as the engine does. */
const HERO=(()=>{
  const RES=['CHMF4','CHMF3','CHMF2','CHMF1','CHMB1'];
  // the six of the party: metal, minor, major, skin, leather, armour, hair (rows of RANGES12.BMP)
  const LOOK=[[30,57,66,12,23,30,0],[27,39,47,8,21,27,3],[30,46,41,10,22,28,2],[26,60,57,12,24,24,6],[30,50,37,9,23,29,1],[28,41,63,14,20,26,5]];
  let gen=-1, busy=null, H=null, asked=false;                   // H = {stand:B, walk:B|null, pals:[…]}
  const cvs=new Map();
  const u16=(d,o)=>d[o]|d[o+1]<<8, i16=(d,o)=>u16(d,o)<<16>>16, u32=(d,o)=>(u16(d,o)|u16(d,o+2)<<16)>>>0;
  async function bam(name){
    let d=await IERES.get(name,'BAM'); if(!d) return null;
    const sig=o=>String.fromCharCode(d[o],d[o+1],d[o+2],d[o+3]);
    if(sig(0)==='BAMC') d=new Uint8Array(await new Response(new Blob([d.subarray(12)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    if(sig(0)!=='BAM ' || sig(4)!=='V1  ') return null;
    const nf=u16(d,8), nc=d[10], tr=d[11], fo=u32(d,12), lo=u32(d,20), frames=[], cycles=[];
    for(let i=0;i<nf;i++){ const o=fo+i*12, q=u32(d,o+8); frames.push({w:u16(d,o), h:u16(d,o+2), cx:i16(d,o+4), cy:i16(d,o+6), at:q&0x7fffffff, rle:!(q>>>31)}); }
    for(let c=0;c<nc;c++){ const o=fo+nf*12+c*4, n=u16(d,o), s=u16(d,o+2), L=[]; for(let k=0;k<n;k++) L.push(u16(d,lo+(s+k)*2)); cycles.push(L.filter(k=>k<nf)); }
    return {name, d, tr, frames, cycles};
  }
  // the 9 cycles from 'first' really drawn (the split files keep 1×1 blanks for what is in the others)
  const has=(B,first)=> !!B && B.cycles.length>=first+9 && B.cycles.slice(first,first+9).every(L=>L.length && L.some(k=>B.frames[k].w>4 && B.frames[k].h>20));
  async function load(){
    const g=IERES.gen; let h=null;
    for(const r of RES){
      const g1=await bam(r+'G1'), g12=await bam(r+'G12'), g11=await bam(r+'G11');
      const st=has(g12,18)? {B:g12,c:18} : has(g1,18)? {B:g1,c:18} : has(g1,9)? {B:g1,c:9} : null; if(!st) continue;
      const wk=has(g11,0)? {B:g11,c:0} : has(g1,0)? {B:g1,c:0} : null;
      const x={res:r, stand:st, walk:wk}; if(!h || (!h.walk && wk)) h=x; if(h.walk) break; }
    if(h){ let G=null; try{ G= typeof PSTCRE!=='undefined'? await PSTCRE.bgGradients() : null; }catch(_e){}
      h.pals=LOOK.map(L=> G? PSTCRE.palette({grad:L.map(n=>G[Math.min(n,G.length-1)])}) : null); }
    gen=g; H=h; cvs.clear(); if(typeof AREA!=='undefined') AREA.heroReady(); markDirty();
  }
  const loaded=()=> typeof IERES!=='undefined' && IERES.loaded;
  function check(){ if(loaded() && gen!==IERES.gen && !busy) busy=load().catch(e=>{ console.warn('hero',e); gen=IERES.gen; H=null; }).finally(()=>{ busy=null; }); return busy; }
  // asked for by a click (scale figure, walk test): load the remembered BG game once
  async function want(){ if(!loaded() && !asked && typeof GFSTART!=='undefined'){ asked=true; try{ await GFSTART.use('ie'); }catch(_e){} } await check(); }
  function pic(B, k, who){
    const ck=B.name+'|'+k+'|'+who; let c=cvs.get(ck); if(c) return c;
    const f=B.frames[k], d=B.d, n=f.w*f.h, P=H.pals[who], po=u32(d,16); c=document.createElement('canvas'); c.width=Math.max(1,f.w); c.height=Math.max(1,f.h);
    const im=new ImageData(c.width,c.height), o=im.data; let p=f.at, i=0;
    const put=v=>{ if(v===B.tr) return; const j=i*4; if(v===1){ o[j+3]=128; return; }                       // the shadow: half see-through
      const q=P && P[v]; if(q){ o[j]=q[0]; o[j+1]=q[1]; o[j+2]=q[2]; } else { o[j]=d[po+v*4+2]; o[j+1]=d[po+v*4+1]; o[j+2]=d[po+v*4]; } o[j+3]=255; };
    while(i<n && p<d.length){ const v=d[p++]; if(f.rle && v===B.tr) i+=d[p++]+1; else { put(v); i++; } }
    c.getContext('2d').putImageData(im,0,0); cvs.set(ck,c); return c;
  }
  const OLD={img:null, src:null};
  function oldPic(){                                             // the user's own picture (stands on its last row) or the built-in one
    let own=null; try{ own=localStorage.getItem('gf.refImg'); }catch(_e){}
    const src=own||(typeof REF_CHAR_DEFAULT!=='undefined'? REF_CHAR_DEFAULT : null); if(!src) return null;
    if(OLD.src!==src){ OLD.src=src; OLD.img=new Image(); OLD.img.onload=()=>markDirty(); OLD.img.src=src; }
    const im=OLD.img; if(!im.complete || !im.naturalWidth) return null;
    const w=im.naturalWidth, h=im.naturalHeight; return own? {img:im,w,h,hx:w/2,hy:h,own:true} : {img:im,w,h,hx:17,hy:50};
  }
  // {img, w, h, hx, hy (the feet inside the picture), flip}: who 0-5, dir 0-15 (0 south, 4 west, 8 north, 12 east), step = walking frame or null
  function sprite(who, dir, step){
    check(); const own=oldPic(); if((own && own.own) || !H){ return own && {...own, flip: dir>8, hx: dir>8? own.w-own.hx : own.hx}; }
    const S= step!=null && H.walk? H.walk : H.stand, flip=dir>8, c=S.c+(flip? 16-dir : dir), L=S.B.cycles[c]; let k=L[step!=null && H.walk? Math.floor(step)%L.length : 0];
    if(S.B.frames[k].w<5) k=L.find(q=>S.B.frames[q].w>4)??k;
    const f=S.B.frames[k]; return {img:pic(S.B,k,(who||0)%6), w:f.w, h:f.h, hx: flip? f.w-f.cx : f.cx, hy:f.cy, flip, bg:true};
  }
  // drawn with its feet at (X,Y), z = screen px per BG px
  function draw(c, s, X, Y, z){ c.save(); c.imageSmoothingEnabled=z<1; c.translate(X-s.hx*z, Y-s.hy*z); if(s.flip){ c.translate(s.w*z,0); c.scale(-1,1); } c.drawImage(s.img,0,0,s.w*z,s.h*z); c.restore(); }
  // the selection circle of BG under the feet
  function ring(c, X, Y, z){ c.save(); c.beginPath(); c.ellipse(X,Y,Math.max(4,15*z),Math.max(3,11.25*z),0,0,7); c.strokeStyle='#00e000'; c.lineWidth=Math.max(1,1.2*Math.min(2,z)); c.stroke(); c.restore(); }
  return { sprite, draw, ring, want, check, get ready(){ return !!H; }, get walks(){ return !!(H&&H.walk); }, get res(){ return H&&H.res; }, get busy(){ return busy; } };
})();
