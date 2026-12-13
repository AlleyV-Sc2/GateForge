"use strict";
/* ===================== BRUSH LIBRARY =====================
   Tips are 8-bit alpha images (255 = full paint). Built-in tips are generated procedurally;
   imported ones come from images (PNG/JPG/WebP: alpha channel, or inverted luminance when
   the image is opaque — dark = paint, like Photoshop) or from Photoshop .abr files
   (sampled brushes, versions 1, 2 and 6–10). Imported brushes persist in IndexedDB. */
const BRUSHLIB = (()=>{
  const tips=new Map(), presets=[];
  /* ---------- deterministic random */
  function rng(seed){ let s=seed>>>0||1; return ()=>{ s^=s<<13; s>>>=0; s^=s>>>17; s^=s<<5; s>>>=0; return s/4294967296; }; }
  function canvasTip(id,name,size,drawFn){
    const cv=document.createElement('canvas'); cv.width=cv.height=size; const c=cv.getContext('2d',{willReadFrequently:true});
    c.fillStyle='#fff'; c.strokeStyle='#fff'; drawFn(c,size);
    const d=c.getImageData(0,0,size,size).data, a=new Uint8Array(size*size); for(let i=0;i<a.length;i++) a[i]=d[i*4+3];
    return addTip({id,name,w:size,h:size,data:a,builtin:true});
  }
  function fieldTip(id,name,size,f){ const a=new Uint8Array(size*size);
    for(let y=0;y<size;y++) for(let x=0;x<size;x++){ const u=(x+0.5)/size*2-1, v=(y+0.5)/size*2-1; a[y*size+x]=Math.max(0,Math.min(255,Math.round(f(u,v)*255))); }
    return addTip({id,name,w:size,h:size,data:a,builtin:true}); }
  function addTip(T){ T.mips=buildMips(T); tips.set(T.id,T); return T; }
  function buildMips(T){ const m=[{w:T.w,h:T.h,d:T.data}]; let w=T.w,h=T.h,d=T.data;
    while(w>4&&h>4){ const nw=w>>1, nh=h>>1, nd=new Uint8Array(nw*nh);
      for(let y=0;y<nh;y++) for(let x=0;x<nw;x++){ const i=(y*2)*w+x*2; nd[y*nw+x]=(d[i]+d[i+1]+d[i+w]+d[i+w+1]+2)>>2; }
      m.push({w:nw,h:nh,d:nd}); w=nw; h=nh; d=nd; }
    return m; }
  /* ---------- built-in tips */
  function builtins(){
    tips.set('round',{id:'round',name:'Round',kind:'round',builtin:true});
    tips.set('square',{id:'square',name:'Square',kind:'square',builtin:true});
    canvasTip('splat','Splatter',128,(c,S)=>{ const r=rng(7); for(let i=0;i<46;i++){ const a=r()*6.283, d=Math.pow(r(),0.7)*S*0.45, rad=S*(0.012+r()*r()*0.07); c.globalAlpha=0.6+r()*0.4; c.beginPath(); c.arc(S/2+Math.cos(a)*d,S/2+Math.sin(a)*d,rad,0,6.283); c.fill(); } });
    canvasTip('grass','Grass',128,(c,S)=>{ const r=rng(11); c.lineCap='round'; for(let i=0;i<34;i++){ const x=S*0.15+r()*S*0.7, h=S*(0.25+r()*0.6), lean=(r()-0.5)*S*0.35; c.globalAlpha=0.55+r()*0.45; c.lineWidth=1.2+r()*2.6;
      c.beginPath(); c.moveTo(x,S*0.95); c.quadraticCurveTo(x+lean*0.3,S*0.95-h*0.6,x+lean,S*0.95-h); c.stroke(); } });
    canvasTip('gravel','Gravel',128,(c,S)=>{ const r=rng(23); for(let i=0;i<60;i++){ const a=r()*6.283, d=Math.sqrt(r())*S*0.44, rx=S*(0.015+r()*0.045), ry=rx*(0.5+r()*0.5); c.globalAlpha=0.5+r()*0.5;
      c.beginPath(); c.ellipse(S/2+Math.cos(a)*d,S/2+Math.sin(a)*d,rx,ry,r()*3.14,0,6.283); c.fill(); } });
    canvasTip('leaves','Leaves',128,(c,S)=>{ const r=rng(31); for(let i=0;i<26;i++){ const a=r()*6.283, d=Math.sqrt(r())*S*0.4, rx=S*(0.03+r()*0.05); c.globalAlpha=0.5+r()*0.5;
      c.beginPath(); c.ellipse(S/2+Math.cos(a)*d,S/2+Math.sin(a)*d,rx,rx*0.42,r()*3.14,0,6.283); c.fill(); } });
    canvasTip('bristle','Dry brush',128,(c,S)=>{ const r=rng(41); for(let i=0;i<40;i++){ const y=S*0.1+r()*S*0.8; c.globalAlpha=0.3+r()*0.7; c.fillRect(S*(0.05+r()*0.15),y,S*(0.6+r()*0.3),1+r()*2.2); } });
    fieldTip('cloud','Cloud',128,(u,v)=>{ const d=Math.hypot(u,v); if(d>=1) return 0; const n=NOISE.fbm(u*2.2+5,v*2.2+5,5); return Math.max(0,(n-0.32)*2.2)*Math.pow(1-d,0.7); });
    fieldTip('rough','Rough edge',128,(u,v)=>{ const d=Math.hypot(u,v), ang=Math.atan2(v,u); const rr=0.82+0.16*(NOISE.fbm(Math.cos(ang)*2+9,Math.sin(ang)*2+9,4)-0.5)*2.4; const e=(rr-d)*40; return e<0?0:e>1?1:e; });
    fieldTip('noise','Noise',128,(u,v)=>{ const d=Math.hypot(u,v); if(d>=1) return 0; return Math.max(0,Math.min(1,(NOISE.v2(u*20+3,v*20+3)-0.35)*2.5))*(1-d*d); });
    fieldTip('crack','Cracks',128,(u,v)=>{ const d=Math.hypot(u,v); if(d>=1) return 0; const n=Math.abs(NOISE.fbm(u*3+11,v*3+11,4)-0.5); return Math.max(0,1-n*14)*(1-d); });
  }
  const P=(id,es,en,tip,o)=>presets.push({id,name:{es,en},tip,builtin:true,hardness:0.8,spacing:0.12,flow:1,scatter:0,jSize:0,jAngle:0,jFlow:0,angle:0,roundness:1,followDir:false,grain:0,grainScale:1,...o});
  function builtinPresets(){
    P('p-hard','Redondo duro','Hard round','round',{hardness:0.92,spacing:0.08});
    P('p-soft','Redondo suave','Soft round','round',{hardness:0.05,spacing:0.08});
    P('p-air','Aerógrafo','Airbrush','round',{hardness:0,spacing:0.05,flow:0.08});
    P('p-square','Cuadrado','Square','square',{hardness:0.9,spacing:0.08});
    P('p-chalk','Tiza / grano','Chalk / grain','round',{hardness:0.55,spacing:0.06,grain:0.75,grainScale:0.6});
    P('p-rough','Borde roto','Rough edge','rough',{spacing:0.12,jAngle:1});
    P('p-cloud','Nube (manchas)','Cloud (patches)','cloud',{spacing:0.22,jAngle:1,jSize:0.25,flow:0.6});
    P('p-splat','Salpicadura','Splatter','splat',{spacing:0.35,jAngle:1,jSize:0.5,scatter:0.9});
    P('p-grass','Hierba','Grass','grass',{spacing:0.28,jSize:0.35,jAngle:0.08,scatter:0.35});
    P('p-gravel','Grava','Gravel','gravel',{spacing:0.3,jAngle:1,jSize:0.3,scatter:0.4});
    P('p-leaves','Hojas','Leaves','leaves',{spacing:0.3,jAngle:1,jSize:0.4,scatter:0.6});
    P('p-noise','Ruido fino','Fine noise','noise',{spacing:0.18,jAngle:1});
    P('p-crack','Grietas','Cracks','crack',{spacing:0.4,jAngle:1,jSize:0.3});
    P('p-dry','Pincel seco','Dry brush','bristle',{spacing:0.04,followDir:true,flow:0.7});
  }
  /* ---------- image import (PNG/JPG/WebP/GIF) */
  async function tipFromImageFile(file){
    const bmp=await createImageBitmap(file);
    let w=bmp.width, h=bmp.height; const MAXD=512; const sc=Math.min(1,MAXD/Math.max(w,h)); w=Math.max(1,Math.round(w*sc)); h=Math.max(1,Math.round(h*sc));
    const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const c=cv.getContext('2d',{willReadFrequently:true}); c.drawImage(bmp,0,0,w,h);
    const d=c.getImageData(0,0,w,h).data; let hasAlpha=false; for(let i=3;i<d.length;i+=4) if(d[i]<250){ hasAlpha=true; break; }
    // with alpha: dark artwork → alpha × darkness (Photoshop-like); light/white artwork → the alpha alone
    let lw=0, lt=0; if(hasAlpha) for(let i=0;i<d.length;i+=4){ const al=d[i+3]; lw+=al; lt+=al*(0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2]); }
    const lightArt = hasAlpha && lw>0 && lt/lw>160;
    const a=new Uint8Array(w*h);
    for(let i=0;i<a.length;i++){ const r=d[i*4],g=d[i*4+1],b=d[i*4+2],al=d[i*4+3]; const lum=0.2126*r+0.7152*g+0.0722*b;
      a[i]= !hasAlpha ? Math.round(255-lum) : lightArt ? al : Math.round(al*(255-lum)/255); }
    return trimSquare(a,w,h);
  }
  // crop to content and pad to a square (dab fitting uses the larger side)
  function trimSquare(a,w,h){
    let x0=w,y0=h,x1=-1,y1=-1; for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(a[y*w+x]>4){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
    if(x1<0) return null;
    const cw=x1-x0+1, ch=y1-y0+1, S=Math.max(cw,ch)+2, o=new Uint8Array(S*S), ox=((S-cw)>>1), oy=((S-ch)>>1);
    for(let y=0;y<ch;y++) for(let x=0;x<cw;x++) o[(y+oy)*S+x+ox]=a[(y+y0)*w+x+x0];
    return {w:S,h:S,data:o};
  }
  /* ---------- Photoshop .abr (sampled brushes) — big-endian */
  function parseABR(buf){
    const d=new DataView(buf), u8=new Uint8Array(buf); let p=0;
    const u16=()=>{ const v=d.getUint16(p); p+=2; return v; }, u32=()=>{ const v=d.getUint32(p); p+=4; return v; }, i32=()=>{ const v=d.getInt32(p); p+=4; return v; }, u8r=()=>u8[p++];
    const ver=u16(), out=[];
    const readData=(w,h,depth,compressed,end)=>{
      if(w<=0||h<=0||w>5000||h>5000) return null;
      const bpp=depth>>3||1, n=w*h*bpp, raw=new Uint8Array(n);
      if(!compressed){ raw.set(u8.subarray(p,p+n)); p+=n; }
      else { const lens=[]; for(let i=0;i<h*bpp;i++) lens.push(u16()); let o=0;           // PackBits per scanline
        for(let r=0;r<h*bpp;r++){ let j=0; while(j<lens[r] && p<end){ let c=u8r(); j++; if(c>=128) c-=256;
          if(c<0){ if(c===-128) continue; const n2=-c+1, v=u8r(); j++; for(let k=0;k<n2&&o<raw.length;k++) raw[o++]=v; }
          else { for(let k=0;k<c+1&&o<raw.length;k++,j++) raw[o++]=u8r(); } } } }
      const a=new Uint8Array(w*h); if(bpp===1) a.set(raw.subarray(0,w*h)); else for(let i=0;i<w*h;i++) a[i]=raw[i*bpp];  // 16-bit: high byte
      return {w,h,data:a};
    };
    if(ver===1||ver===2){
      const count=u16();
      for(let i=0;i<count && p<u8.length;i++){
        const type=u16(), size=u32(), next=p+size;
        if(type===2){ u32(); const spacing=u16(); let name='';
          if(ver===2){ const n=u32(); for(let k=0;k<n;k++){ const c=u16(); if(c) name+=String.fromCharCode(c); } }
          u8r(); p+=8; const top=i32(), left=i32(), bottom=i32(), right=i32(), depth=u16(), comp=u8r();
          const r=readData(right-left,bottom-top,depth,comp,next); if(r) out.push({...r,name:name||('ABR '+(out.length+1)),spacing:spacing/100}); }
        p=next;
      }
      return out;
    }
    if(ver>=6&&ver<=10){
      const sub=u16();
      while(p+12<=u8.length){                                       // walk 8BIM sections → 'samp'
        const sig=String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]); p+=4;
        if(sig!=='8BIM') break;
        const key=String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]); p+=4; const len=u32(), end=p+len;
        if(key==='samp'){
          while(p<end){ const bsize=u32(); let bend=bsize; while(bend%4) bend++; const next=p+bend;
            p+= sub===1 ? 47 : 301;
            const top=i32(), left=i32(), bottom=i32(), right=i32(), depth=u16(), comp=u8r();
            const r=readData(right-left,bottom-top,depth,comp,next); if(r) out.push({...r,name:'ABR '+(out.length+1),spacing:0.25});
            p=next; }
        }
        p=end;
      }
      return out;
    }
    throw new Error('ABR v'+ver+' not supported');
  }
  /* ---------- persistence (IndexedDB) */
  const DB='gateforge', OLD_DB='lhme', STORE='brushes';     // OLD_DB: brushes imported under the old name (Lionheart Map Editor)
  let _db=null;
  // the brushes of the old database come over once, when GateForge's is first made
  function oldBrushes(){ return new Promise(res=>{ let r; try{ r=indexedDB.open(OLD_DB); }catch(_e){ return res([]); }
    r.onupgradeneeded=e=>{ try{ e.target.transaction.abort(); }catch(_e){} };          // there was none: don't make it
    r.onerror=()=>res([]);
    r.onsuccess=()=>{ const d=r.result; if(!d.objectStoreNames.contains(STORE)){ d.close(); return res([]); }
      const q=d.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess=()=>{ d.close(); res(q.result||[]); }; q.onerror=()=>{ d.close(); res([]); }; }; }); }
  function db(){ if(_db) return _db; _db=new Promise((res,rej)=>{ if(!window.indexedDB) return rej(new Error('no idb')); let fresh=false; const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>{ fresh=true; r.result.createObjectStore(STORE,{keyPath:'id'}); };
    r.onsuccess=async()=>{ const d=r.result; if(fresh){ const old=await oldBrushes();
        if(old.length) await new Promise(ok=>{ const tx=d.transaction(STORE,'readwrite'); for(const o of old) tx.objectStore(STORE).put(o); tx.oncomplete=ok; tx.onerror=ok; }); }
      res(d); };
    r.onerror=()=>rej(r.error); }); _db.catch(()=>{ _db=null; }); return _db; }
  async function idbAll(){ try{ const d=await db(); return await new Promise((res,rej)=>{ const q=d.transaction(STORE).objectStore(STORE).getAll(); q.onsuccess=()=>res(q.result||[]); q.onerror=()=>rej(q.error); }); }catch(e){ return []; } }
  async function idbPut(o){ try{ const d=await db(); await new Promise((res,rej)=>{ const tx=d.transaction(STORE,'readwrite'); tx.objectStore(STORE).put(o); tx.oncomplete=res; tx.onerror=()=>rej(tx.error); }); }catch(e){} }
  async function idbDel(id){ try{ const d=await db(); await new Promise((res)=>{ const tx=d.transaction(STORE,'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete=res; tx.onerror=res; }); }catch(e){} }
  function registerImported(rec){
    addTip({id:rec.id,name:rec.name,w:rec.w,h:rec.h,data:rec.data instanceof Uint8Array?rec.data:new Uint8Array(rec.data),builtin:false});
    presets.push({id:'p-'+rec.id,name:{es:rec.name,en:rec.name},tip:rec.id,builtin:false,hardness:1,spacing:rec.spacing||0.25,flow:1,scatter:0,jSize:0,jAngle:0,jFlow:0,angle:0,roundness:1,followDir:false,grain:0,grainScale:1});
  }
  async function importFiles(files){
    let n=0, fail=0;
    for(const f of files){
      try{
        const base=f.name.replace(/\.[^.]+$/,'');
        let list=[];
        if(/\.abr$/i.test(f.name)){ const arr=parseABR(await f.arrayBuffer()); arr.forEach((b,i)=>{ const tq=trimSquare(b.data,b.w,b.h); if(tq) list.push({...tq,name:arr.length>1?`${base} ${i+1}`:base,spacing:b.spacing}); }); }
        else { const tq=await tipFromImageFile(f); if(tq) list.push({...tq,name:base,spacing:0.25}); }
        for(const b of list){ const rec={id:'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),name:b.name,w:b.w,h:b.h,data:b.data,spacing:Math.max(0.02,Math.min(2,b.spacing||0.25))};
          registerImported(rec); await idbPut(rec); n++; }
        if(!list.length) fail++;
      }catch(e){ console.warn('brush import',f.name,e); fail++; }
    }
    return {n,fail};
  }
  async function removeImported(presetId){
    const i=presets.findIndex(p=>p.id===presetId); if(i<0||presets[i].builtin) return;
    const tipId=presets[i].tip; presets.splice(i,1); tips.delete(tipId); await idbDel(tipId);
  }
  async function init(){ builtins(); builtinPresets(); for(const r of await idbAll()) registerImported(r); }
  // thumbnail of a tip (white on dark)
  function thumb(canvas, tipId, hardness){
    const c=canvas.getContext('2d',{willReadFrequently:true}), W=canvas.width, H=canvas.height; c.fillStyle='#0e1115'; c.fillRect(0,0,W,H);
    const T=tips.get(tipId); const im=c.getImageData(0,0,W,H), d=im.data, S=Math.min(W,H)*0.84, ox=(W-S)/2, oy=(H-S)/2;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++){ const u=(x+0.5-ox)/S*2-1, v=(y+0.5-oy)/S*2-1; let a=0;
      if(!T||T.kind==='round'||T.kind==='square'){ const dd= T&&T.kind==='square'? Math.max(Math.abs(u),Math.abs(v)) : Math.hypot(u,v); const h=hardness??0.8; a= dd>=1?0: dd<=h?1 : 1-((dd-h)/(1-h))**2*(3-2*(dd-h)/(1-h)); }
      else { const tx=Math.floor((u*0.5+0.5)*T.w), ty=Math.floor((v*0.5+0.5)*T.h); a= (tx>=0&&ty>=0&&tx<T.w&&ty<T.h)? T.data[ty*T.w+tx]/255 : 0; }
      const i=(y*W+x)*4; d[i]=d[i]+(232-d[i])*a; d[i+1]=d[i+1]+(220-d[i+1])*a; d[i+2]=d[i+2]+(200-d[i+2])*a; }
    c.putImageData(im,0,0);
  }
  return { tips, presets, init, importFiles, removeImported, parseABR, thumb, trimSquare };
})();
