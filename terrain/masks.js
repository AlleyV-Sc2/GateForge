"use strict";
/* ===================== TILED MASKS (terrain layer coverage) =====================
   8-bit coverage per layer at FULL map resolution (1 mask px = 1 world px; 2 world px on
   maps over 8192 px), stored in 256×256 tiles allocated only where something is painted.
   A tile is 0 (empty), 1 (completely full) or a Uint8Array — so a filled base layer of a
   5120×3840 BG map costs nothing until you start erasing holes in it. */
const MASK_TS=256, MASK_TS2=MASK_TS*MASK_TS;
function maskScaleFor(m){ m=m||state.map; if(m.maskScale) return m.maskScale; return Math.max(mapPxW(m),mapPxH(m))>8192 ? 0.5 : 1; }
class TiledMask{
  constructor(worldW, worldH, s){
    this.s=s||1; this.W=Math.max(1,Math.ceil(worldW*this.s)); this.H=Math.max(1,Math.ceil(worldH*this.s));
    this.tw=Math.ceil(this.W/MASK_TS); this.th=Math.ceil(this.H/MASK_TS);
    this.t=new Array(this.tw*this.th).fill(0); this.ver=0;
  }
  static RAW=false; static PRE=new Map();
  static forMap(m){ m=m||state.map; return new TiledMask(mapPxW(m), mapPxH(m), maskScaleFor(m)); }
  arr(i){ let a=this.t[i]; if(a instanceof Uint8Array) return a; const n=new Uint8Array(MASK_TS2); if(a===1) n.fill(255); this.t[i]=n; return n; }
  get(x,y){ if(x<0||y<0||x>=this.W||y>=this.H) return 0; const a=this.t[(y>>8)*this.tw+(x>>8)]; return a===0?0:a===1?255:a[((y&255)<<8)|(x&255)]; }
  fill(v){ v=v|0; if(v<=0) this.t.fill(0); else if(v>=255) this.t.fill(1); else for(let i=0;i<this.t.length;i++){ const n=new Uint8Array(MASK_TS2); n.fill(v); this.t[i]=n; } this.ver++; }
  isEmpty(){ return this.t.every(a=>a===0); }
  isFull(){ return this.t.every(a=>a===1); }
  invert(){ for(let i=0;i<this.t.length;i++){ const a=this.t[i]; if(a===0) this.t[i]=1; else if(a===1) this.t[i]=0; else for(let k=0;k<MASK_TS2;k++) a[k]=255-a[k]; } this.ver++; }
  compact(){ for(let i=0;i<this.t.length;i++){ const a=this.t[i]; if(!(a instanceof Uint8Array)) continue; const v=a[0]; if(v!==0&&v!==255) continue; let same=true; for(let k=1;k<MASK_TS2;k++) if(a[k]!==v){ same=false; break; } if(same) this.t[i]= v?1:0; } }
  // tile coverage of a rect in MASK px: 'empty' | 'full' | 'mixed'
  rectState(x0,y0,x1,y1){
    const tx0=Math.max(0,x0>>8), ty0=Math.max(0,y0>>8), tx1=Math.min(this.tw-1,(x1-1)>>8), ty1=Math.min(this.th-1,(y1-1)>>8);
    let e=true,f=true;
    for(let ty=ty0;ty<=ty1;ty++) for(let tx=tx0;tx<=tx1;tx++){ const a=this.t[ty*this.tw+tx]; if(a!==0) e=false; if(a!==1) f=false; if(!e&&!f) return 'mixed'; }
    return e?'empty':f?'full':'mixed';
  }
  // undo: copies of the given tiles (0 | 1 | Uint8Array copy)
  snap(idxs){ const m=new Map(); for(const i of idxs){ const a=this.t[i]; m.set(i, a instanceof Uint8Array ? a.slice() : a); } return m; }
  snapAll(){ return this.snap(this.t.keys()); }
  swap(snap){ const back=new Map(); for(const [i,a] of snap){ const c=this.t[i]; back.set(i, c); this.t[i]=a; } this.ver++; return back; }
  // alpha samples for an output grid: world (wx0,wy0), ow×oh px, 'k' world px per output px
  sampleAlpha(wx0,wy0,ow,oh,k,out){
    const s=this.s, W=this.W, H=this.H, step=k*s;
    if(step===1 && Number.isInteger(wx0*s) && Number.isInteger(wy0*s)){            // 1:1 fast path
      const mx0=wx0*s, my0=wy0*s;
      for(let y=0;y<oh;y++){ const my=my0+y; if(my>=H){ out.fill(0,y*ow); break; }
        const ty=my>>8, ry=(my&255)<<8;
        for(let x=0;x<ow;){ const mx=mx0+x; if(mx>=W){ out.fill(0,y*ow+x,(y+1)*ow); break; }
          const tx=mx>>8, a=this.t[ty*this.tw+tx], n=Math.min(ow-x, 256-(mx&255), W-mx), o=y*ow+x;
          if(a===0) out.fill(0,o,o+n); else if(a===1) out.fill(255,o,o+n); else { const b=ry|(mx&255); for(let j=0;j<n;j++) out[o+j]=a[b+j]; }
          x+=n; } }
      return out;
    }
    if(step>1){                                                                        // minify: 2×2 supersample
      const q=step/4;
      for(let y=0;y<oh;y++){ const cy=(wy0+(y+0.5)*k)*s; const ya=Math.floor(cy-q), yb=Math.floor(cy+q);
        for(let x=0;x<ow;x++){ const cx=(wx0+(x+0.5)*k)*s; const xa=Math.floor(cx-q), xb=Math.floor(cx+q);
          out[y*ow+x]=(this.get(xa,ya)+this.get(xb,ya)+this.get(xa,yb)+this.get(xb,yb)+2)>>2; } }
      return out;
    }
    for(let y=0;y<oh;y++){ const fy=(wy0+(y+0.5)*k)*s-0.5, y0=Math.floor(fy), ay=fy-y0;           // magnify: bilinear
      for(let x=0;x<ow;x++){ const fx=(wx0+(x+0.5)*k)*s-0.5, x0=Math.floor(fx), ax=fx-x0;
        const a=this.get(x0,y0), b=this.get(x0+1,y0), c=this.get(x0,y0+1), d=this.get(x0+1,y0+1);
        out[y*ow+x]=Math.round((a+(b-a)*ax)*(1-ay)+(c+(d-c)*ax)*ay); } }
    return out;
  }
  // whole mask ↔ grey PNG (save format)
  toCanvas(){ const cv=document.createElement('canvas'); cv.width=this.W; cv.height=this.H; const c=cv.getContext('2d');
    for(let y0=0;y0<this.H;y0+=256){ const h=Math.min(256,this.H-y0), img=c.createImageData(this.W,h), a=new Uint8Array(this.W*h);
      this.sampleAlpha(0,y0/this.s,this.W,h,1/this.s,a); const d=img.data; for(let i=0;i<a.length;i++){ const v=a[i]; d[i*4]=d[i*4+1]=d[i*4+2]=v; d[i*4+3]=255; } c.putImageData(img,0,y0); }
    return cv; }
  serialize(){ if(this.isFull()) return 'full'; if(this.isEmpty()) return 'empty';
    if(TiledMask.RAW) return {raw:1, W:this.W, H:this.H, t:this.t};          // autosave: the tiles as they are (no PNG: ~¼ s per painted layer)
    const pre=TiledMask.PRE.get(this); if(pre) return pre;                   // made beforehand off the page's thread (preEncode)
    return this.toCanvas().toDataURL('image/png'); }
  // saving: the PNG of every painted mask is made by the browser in the background (toBlob), all at once,
  // instead of one after another on the page (toDataURL froze it ~¼ s per painted layer)
  static async preEncode(masks){
    TiledMask.PRE=new Map(); const jobs=[];
    for(const m of masks.filter(m=>m && !m.isFull() && !m.isEmpty())){
      const cv=m.toCanvas();                                                   // one mask per turn: the page breathes between them
      jobs.push(new Promise(ok=>cv.toBlob(b=>{ if(!b) return ok(); const r=new FileReader(); r.onload=()=>{ TiledMask.PRE.set(m, r.result); ok(); }; r.onerror=()=>ok(); r.readAsDataURL(b); }, 'image/png')));
      await new Promise(r=>setTimeout(r,0));
    }
    await Promise.all(jobs);
  }
  fromRaw(o){ if(!o || o.W!==this.W || o.H!==this.H || !Array.isArray(o.t) || o.t.length!==this.t.length){ this.fill(255); return false; }
    this.t=o.t.map(a=> a instanceof Uint8Array? new Uint8Array(a) : (a===1?1:0)); this.ver++; return true; }
  fromImage(img){ const cv=document.createElement('canvas'); cv.width=this.W; cv.height=this.H; const c=cv.getContext('2d',{willReadFrequently:true}); c.imageSmoothingEnabled=true; c.drawImage(img,0,0,this.W,this.H);
    for(let ty=0;ty<this.th;ty++) for(let tx=0;tx<this.tw;tx++){ const x0=tx*256, y0=ty*256, w=Math.min(256,this.W-x0), h=Math.min(256,this.H-y0);
      const d=c.getImageData(x0,y0,w,h).data; let any=false, all=w===256&&h===256; const a=new Uint8Array(MASK_TS2);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=(y*w+x)*4, v=Math.min(d[i],d[i+3]); a[(y<<8)|x]=v; if(v) any=true; if(v!==255) all=false; }   // grey (v18) or white×alpha (v4/v5)
      this.t[ty*this.tw+tx]= all?1 : any? a : 0; }
    this.ver++; }
  // separable box blur ×2 (≈ gaussian), radius in MASK px; returns undo snapshot
  blur(r){ r=Math.max(1,Math.round(r)); const W=this.W,H=this.H; const buf=new Float32Array(W*H);
    for(let y=0;y<H;y++) for(let x=0;x<W;x++) buf[y*W+x]=this.get(x,y);
    const tmp=new Float32Array(Math.max(W,H)), pass=(len,get,set)=>{ let acc=0; const n=2*r+1;
      for(let i=-r;i<=r;i++) acc+=get(Math.min(len-1,Math.max(0,i)));
      for(let i=0;i<len;i++){ tmp[i]=acc/n; acc+=get(Math.min(len-1,i+r+1))-get(Math.max(0,i-r)); } for(let i=0;i<len;i++) set(i,tmp[i]); };
    for(let it=0;it<2;it++){
      for(let y=0;y<H;y++) pass(W,x=>buf[y*W+x],(x,v)=>buf[y*W+x]=v);
      for(let x=0;x<W;x++) pass(H,y=>buf[y*W+x],(y,v)=>buf[y*W+x]=v);
    }
    const snap=this.snapAll();
    for(let ty=0;ty<this.th;ty++) for(let tx=0;tx<this.tw;tx++){ const a=new Uint8Array(MASK_TS2); let any=false, all=true;
      for(let y=0;y<256;y++){ const my=ty*256+y; for(let x=0;x<256;x++){ const mx=tx*256+x; const v= (mx<W&&my<H)? Math.round(buf[my*W+mx]) : 0; a[(y<<8)|x]=v; if(v) any=true; if(v!==255) all=false; } }
      this.t[ty*this.tw+tx]= all?1 : any? a : 0; }
    this.ver++; return snap; }
  // the part of the mask from world (x0, y0), worldW × worldH, as a new mask (map cut by «Recortar»)
  cropped(x0, y0, worldW, worldH, s){ const m=new TiledMask(worldW,worldH,s); const row=new Uint8Array(m.W);
    if(this.isFull()){ m.fill(255); return m; } if(this.isEmpty()) return m;
    for(let y=0;y<m.H;y++){ this.sampleAlpha(x0,y0+y/m.s,m.W,1,1/m.s,row); for(let x=0;x<m.W;x++) if(row[x]) m.arr((y>>8)*m.tw+(x>>8))[((y&255)<<8)|(x&255)]=row[x]; }
    m.compact(); m.ver++; return m; }
  // resample into a new size/scale (map resized)
  resized(worldW, worldH, s){ const m=new TiledMask(worldW,worldH,s); const row=new Uint8Array(m.W);
    for(let y=0;y<m.H;y++){ this.sampleAlpha(0,y/m.s,m.W,1,1/m.s,row); for(let x=0;x<m.W;x++) if(row[x]) m.arr((y>>8)*m.tw+(x>>8))[((y&255)<<8)|(x&255)]=row[x]; }
    m.compact(); return m; }
}
/* ---- procedural noise (value-noise fBm), shared by the mask "noise" fill and the brush grain */
const NOISE=(()=>{
  const P=new Uint8Array(512); { let s=1337; const p=[...Array(256).keys()]; for(let i=255;i>0;i--){ s=(s*1103515245+12345)>>>0; const j=s%(i+1); [p[i],p[j]]=[p[j],p[i]]; } for(let i=0;i<512;i++) P[i]=p[i&255]; }
  const fade=t=>t*t*(3-2*t);
  const h=(x,y)=>P[(P[x&255]+y)&511]/255;
  function v2(x,y){ const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi, u=fade(xf), w=fade(yf);
    const a=h(xi,yi), b=h(xi+1,yi), c=h(xi,yi+1), d=h(xi+1,yi+1); return (a+(b-a)*u)*(1-w)+(c+(d-c)*u)*w; }
  function fbm(x,y,oct){ let s=0,a=0.5,f=1,n=0; for(let i=0;i<(oct||4);i++){ s+=v2(x*f+i*17.3,y*f-i*9.1)*a; n+=a; a*=0.5; f*=2; } return s/n; }
  return {v2,fbm};
})();
if(typeof module!=='undefined') module.exports={TiledMask,NOISE};
