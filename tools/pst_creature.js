"use strict";
/* ============================================================ PLANESCAPE: TORMENT CREATURES → BG2 EE
   A source for «Criatura → BAM» (tools/creature_bam.js, CREBAM): the PST:EE creature animations
   (INI F000… with [monster_planescape]: stand=dstdhum… → DSTDHUMB.BAM …) become the same 13 BAMs
   of type 7000 «split_bams=1» (Test Your Mettle!'s system), at BG size («Escala BG», 0.67 as maps).
     · directions: PST draws 5 (S, SW, W, NW, N) for most actions and 9 for walk / run; BG wants 9
       (S, SSW, SW, WSW, W, WNW, NW, NNW, N): each in-between one repeats the one before it
       (S S SW SW W W NW NW N), as AlleyV's PoR2 Map Studio does (BG_CYCLE_DIRS);
     · G14 = «get hit» (27-35) + «die» (36-44), the two-animation file, and the dead pose (last frame
       of «die») in G15 / G14 45-53 — the same table as PoR2 Map Studio's «BAM set BG»;
     · PST's colour 0 = transparent; the shadow is the pure black colour of the palette: index 1 in the
       D… creatures (as in BG), another one in the pre-rendered C… ones (251 in the Abishai) → BG's 1;
     · PALETTE. PST's recolourable creatures («clown=1») keep 32-shade placeholder gradients at the
       end of the palette (pure red, teal, yellow, blue, pink… light → dark). BG2 recolours instead
       the WHOLE palette from the 7 colours of the CRE: indices 4-87 = 7 ranges × 12 shades (metal,
       minor, major, skin, leather, armor, hair) and 88-255 = 21 mixes × 8 shades (each pair of
       ranges, shades 3-10, for the soft edges between them) — checked on the game's CHMB1G1.BAM.
       So the converter sorts every colour of the creature into groups: PST's gradients (by their
       placeholder colour) and the fixed colours (clustered by hue), and each group goes to a BG
       range. Two ways out:
         «fixed»       false_color=0: the picture is kept (gradients painted with the chosen colours);
         «false colour» false_color=1: every pixel is «range + shade» (or a mix at the edges), so the
                       CRE colours change it in game; each range starts with the BG gradient that
                       looks most like the original (RANGES12.BMP of the BG game, when it's loaded),
                       written in the LEEME as the CRE's colours (0x2C…0x32). */
const PSTCRE=(()=>{
  const en=()=>state.lang==='en', T=(es,e)=>en()? e : es;
  // CREBAM action ← PST keys (first one found)
  const MAP={ stand:['stand'], ready:['stance'], walk:['walk'], hit:['gethit'], die:['diebackward'], atk1:['attack1'], atk2:['attack2'], atk3:['attack3'],
    conj:['spell1'], cast:['spell2','spell1'] };
  const KEYS=['stand','stance','walk','run','gethit','diebackward','getup','attack1','attack2','attack3','spell1','spell2','spell3','talk1','talk2','talk3',
    'standfidget1','standfidget2','stancefidget1','stancefidget2','stand2stance','stance2stand','misc1','misc2','misc3','misc4','misc5'];
  // BG2 colour ranges: CRE byte, palette start 4+12·i
  const RANGES=[{k:'metal',es:'Metal',en:'Metal',cre:0x2C,ref:[160,160,170]},{k:'minor',es:'Ropa menor',en:'Minor cloth',cre:0x2D,ref:[70,95,130]},
    {k:'major',es:'Ropa mayor',en:'Major cloth',cre:0x2E,ref:[135,50,45]},{k:'skin',es:'Piel',en:'Skin',cre:0x2F,ref:[205,160,130]},
    {k:'leather',es:'Cuero',en:'Leather',cre:0x30,ref:[120,85,55]},{k:'armor',es:'Armadura',en:'Armor',cre:0x31,ref:[130,130,140]},
    {k:'hair',es:'Pelo',en:'Hair',cre:0x32,ref:[100,70,45]}];
  // PST placeholder gradient (which channels are lit) → BG range (Erephine's guide: red hair/fur/leather,
  // teal minor clothing, blue major clothing, yellow skin, pink tertiary clothing)
  const PH={ R:6, GB:1, RG:3, B:2, RB:5, G:4 };
  const PHNAME={ R:['rojo','red'], GB:['turquesa','teal'], RG:['amarillo','yellow'], B:['azul','blue'], RB:['rosa','pink'], G:['verde','green'] };
  const PAIRS=[]; for(let i=0;i<7;i++) for(let j=i+1;j<7;j++) PAIRS.push([i,j]);
  const mixIndex=(i,j)=>{ if(i>j) [i,j]=[j,i]; return 88+8*PAIRS.findIndex(p=>p[0]===i&&p[1]===j); };
  const inflateZ=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

  /* ---------------------------------------------------------------- the list of PST animations */
  function parseIni(txt){
    const o={name:'', sec:{}}; let sec='';
    for(const l0 of String(txt).split(/\r?\n/)){ const l=l0.trim();
      if(!sec && !o.name && l.startsWith('//')){ o.name=l.replace(/^\/\/\s*/,'').replace(/^\[\d+\]\s*/,'').replace(/^\*_/,'').replace(/_/g,' ').trim(); continue; }
      const m=l.match(/^\[(.+)\]$/); if(m){ sec=m[1].trim().toLowerCase(); o.sec[sec]=o.sec[sec]||{}; continue; }
      const kv=l.match(/^([A-Za-z0-9_]+)\s*=\s*([^\/;]*)/); if(kv && sec) o.sec[sec][kv[1].toLowerCase()]=kv[2].trim(); }
    return o;
  }
  const iniCache=new Map(); let listGen=-1, listCache=null;
  async function ini(id){
    const k=PSTRES.gen+'|'+id; if(iniCache.has(k)) return iniCache.get(k);
    const b=await PSTRES.get(id,'INI'); const o=b? parseIni(new TextDecoder('latin1').decode(b)) : null; iniCache.set(k,o); return o;
  }
  async function list(){
    if(!PSTRES.loaded) return [];
    if(listCache && listGen===PSTRES.gen) return listCache;
    const out=[];
    for(const id of PSTRES.list('INI').filter(n=>/^F[0-9A-F]{3}$/i.test(n)).sort()){
      const o=await ini(id); const mp=o && o.sec.monster_planescape; if(!mp) continue;
      const stand=mp.stand||mp.stance||mp.walk; if(!stand || !PSTRES.has((stand+'B').toUpperCase(),'BAM')) continue;
      out.push({id:id.toUpperCase(), name:o.name||id, clown: o.sec.general && +o.sec.general.clown===1 || +mp.clown===1 || +(o.sec.monster_planescape.clown||0)===1});
    }
    listGen=PSTRES.gen; listCache=out; return out;
  }

  /* ---------------------------------------------------------------- a PST creature as a CREBAM source */
  function frameIdx(B, fi){
    const f=B.frames[fi]; if(!f || !f.w || !f.h) return null;
    const d=B.d, rle=!(f.off&0x80000000), out=new Uint8Array(f.w*f.h); let o=f.off&0x7fffffff, i=0; const n=f.w*f.h;
    while(i<n){ const v=d[o++]; let r=1; if(rle && v===B.ck) r=d[o++]+1; out.fill(v, i, Math.min(n,i+r)); i+=r; }
    return out;
  }
  const palOf=B=>{ const p=[]; for(let i=0;i<256;i++){ const o=B.po+i*4; p.push([B.d[o+2],B.d[o+1],B.d[o]]); } return p; };
  async function load(id){
    id=String(id).toUpperCase(); const o=await ini(id); if(!o) throw new Error(id+'.INI '+T('no está','not found'));
    const mp=o.sec.monster_planescape||{}, gen=o.sec.general||{}, snd=o.sec.sounds||{};
    const bams=new Map(), acts={}, missing=[];
    for(const k of KEYS){ const r=mp[k]; if(!r) continue; const res=(r+'B').toUpperCase();
      if(!bams.has(res)){ let b=await PSTRES.get(res,'BAM'); if(!b){ missing.push(res); bams.set(res,null); continue; }
        if(IEF.str(b,0,4)==='BAMC') b=await inflateZ(b.subarray(12));
        const B=IEWMP.parseBam(b); if(B.v!==1){ missing.push(res+' (V2)'); bams.set(res,null); continue; }
        B.res=res; B.pal=palOf(B); B.idx=new Map();
        B.shadow=new Set(); for(let i=1;i<256;i++) if(i!==B.ck && !B.pal[i][0] && !B.pal[i][1] && !B.pal[i][2]) B.shadow.add(i);   // pure black = shadow
        bams.set(res,B); }
      const B=bams.get(res); if(B) acts[k]={res, B}; }
    if(!Object.keys(acts).length) throw new Error(id+': '+T('sin animaciones','no animations'));
    const src={ kind:'pst', id, name:o.name||id, title:o.name||id, ini:o, gen, mp, snd, acts, bams:[...bams.values()].filter(Boolean), missing, clown: +(gen.clown||mp.clown||0)===1 };
    analyse(src);
    return src;
  }
  const idxOf=(B,fi)=>{ let v=B.idx.get(fi); if(v===undefined){ v=frameIdx(B,fi); B.idx.set(fi,v); } return v; };

  /* ---------------------------------------------------------------- palette analysis → colour groups */
  const lab=([r,g,b])=>{ const f=c=>{ c/=255; return c>0.04045? Math.pow((c+0.055)/1.055,2.4) : c/12.92; };
    const R=f(r),G=f(g),B=f(b); let x=(R*0.4124+G*0.3576+B*0.1805)/0.95047, y=R*0.2126+G*0.7152+B*0.0722, z=(R*0.0193+G*0.1192+B*0.9505)/1.08883;
    const h=t=>t>0.008856? Math.cbrt(t) : 7.787*t+16/116; x=h(x); y=h(y); z=h(z); return [116*y-16, 500*(x-y), 200*(y-z)]; };
  const d2=(p,q)=>{ const a=p[0]-q[0], b=p[1]-q[1], c=p[2]-q[2]; return 2*a*a+4*b*b+3*c*c; };
  // a block of 32 entries that is a PST placeholder gradient: pure channels, light → dark
  function phBlock(pal, b){
    const E=pal.slice(b*32,b*32+32); let mask=null;
    for(const [i,c] of E.entries()){ const v=Math.max(...c); if(v===0) return null;
      // the brightest shades may be washed towards white (75,255,255 in the Large Thug's teal): still the same gradient
      const rest=c.filter(x=>x!==v); if(rest.some(x=>x) && !(v===255 && i<12)) return null;
      const m=(c[0]===v?'R':'')+(c[1]===v?'G':'')+(c[2]===v?'B':''); if(mask===null) mask=m; else if(mask!==m) return null; }
    if(!mask || mask==='RGB') return null;
    const v0=Math.max(...E[0]), v1=Math.max(...E[31]); if(v0<200 || v1>130) return null;
    for(let i=1;i<32;i++) if(Math.max(...E[i])>Math.max(...E[i-1])) return null;
    return mask;
  }
  function analyse(src){
    // pixel counts per BAM index; placeholder blocks per BAM
    const fixed=new Map();                                         // rgb key → {c, n}
    const groups=[]; const phGroup=new Map();                      // mask → group
    for(const B of src.bams){
      const cnt=new Uint32Array(256);
      for(let fi=0;fi<B.frames.length;fi++){ const ix=idxOf(B,fi); if(ix) for(const v of ix) cnt[v]++; }
      B.cnt=cnt; B.lab=new Array(256).fill(null);                  // index → {g (group), p (shade 0..31) | null}
      for(let b=1;b<8;b++){ const m=phBlock(B.pal,b); if(!m) continue;
        let g=phGroup.get(m); if(!g){ g={id:groups.length, kind:'ph', mask:m, n:0, sw:[B.pal[b*32+4],B.pal[b*32+14],B.pal[b*32+26]]}; groups.push(g); phGroup.set(m,g); }
        for(let k=0;k<32;k++){ B.lab[b*32+k]={g:g.id, p:k}; g.n+=cnt[b*32+k]; } }
      for(let i=0;i<256;i++){ if(i===B.ck || i===0 || B.shadow.has(i) || B.lab[i] || !cnt[i]) continue;
        const c=B.pal[i], key=(c[0]<<16)|(c[1]<<8)|c[2]; const e=fixed.get(key); if(e) e.n+=cnt[i]; else fixed.set(key,{c, n:cnt[i], L:lab(c)}); }
    }
    // fixed colours → up to (7 − placeholder groups) clusters by hue (lightness counts little: a BG range is light → dark)
    const F=[...fixed.values()], K=Math.max(1, Math.min(F.length, 7-groups.length));
    const feat=e=>[e.L[0]*0.35, e.L[1], e.L[2]], dist=(p,q)=>{ const a=p[0]-q[0], b=p[1]-q[1], c=p[2]-q[2]; return a*a+b*b+c*c; };
    const cents=[]; if(F.length){ const s=[...F].sort((a,b)=>b.n-a.n); cents.push(feat(s[0]));
      while(cents.length<K){ let best=null, bd=-1; for(const e of F){ const f=feat(e); let m=Infinity; for(const c of cents) m=Math.min(m,dist(f,c)); const sc=m*Math.sqrt(e.n); if(sc>bd){ bd=sc; best=f; } } if(!best || bd<=0) break; cents.push(best); } }
    const asg=new Array(F.length).fill(0);
    for(let it=0;it<14;it++){
      F.forEach((e,i)=>{ const f=feat(e); let bi=0, bd=Infinity; cents.forEach((c,ci)=>{ const v=dist(f,c); if(v<bd){ bd=v; bi=ci; } }); asg[i]=bi; });
      cents.forEach((c,ci)=>{ let w=0; const s=[0,0,0]; F.forEach((e,i)=>{ if(asg[i]!==ci) return; const f=feat(e); w+=e.n; s[0]+=f[0]*e.n; s[1]+=f[1]*e.n; s[2]+=f[2]*e.n; }); if(w) cents[ci]=[s[0]/w,s[1]/w,s[2]/w]; });
    }
    const fx=cents.map((c,ci)=>{ const cols=F.filter((e,i)=>asg[i]===ci); const n=cols.reduce((a,e)=>a+e.n,0);
      const chroma=Math.hypot(c[1],c[2]); return {cols, n, chroma}; }).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
    const colGroup=new Map();
    for(const x of fx){ const g={id:groups.length, kind:'fixed', n:x.n, chroma:x.chroma, cols:x.cols.sort((a,b)=>b.L[0]-a.L[0]),
        sw:[...x.cols].sort((a,b)=>b.n-a.n).slice(0,3).map(e=>e.c)}; groups.push(g); for(const e of x.cols) colGroup.set((e.c[0]<<16)|(e.c[1]<<8)|e.c[2], g.id); }
    for(const B of src.bams) for(let i=0;i<256;i++){ if(B.lab[i] || i===B.ck || i===0 || B.shadow.has(i)) continue; const c=B.pal[i]; const g=colGroup.get((c[0]<<16)|(c[1]<<8)|c[2]); if(g!=null) B.lab[i]={g}; }
    // groups → BG ranges: placeholders by their colour, fixed groups in the free ranges (the greyest → metal)
    const used=new Set();
    for(const g of groups.filter(g=>g.kind==='ph')){ let r=PH[g.mask]; if(r==null || used.has(r)) r=[0,1,2,3,4,5,6].find(x=>!used.has(x)); g.range=r; used.add(r); }
    const pref=[0,4,5,3,6,1,2];
    for(const g of groups.filter(g=>g.kind==='fixed').sort((a,b)=>a.chroma-b.chroma)){
      let r=pref.find(x=>!used.has(x)); if(r==null) r=0; g.range=r; used.add(r); }
    src.groups=groups;
    autoGrads(src);
  }

  /* ---------------------------------------------------------------- BG gradients (RANGES12.BMP of the BG game) */
  let RG=null, RGgen=-1;
  async function bgGradients(){
    if(typeof IERES==='undefined' || !IERES.loaded) return null;
    if(RG && RGgen===IERES.gen) return RG;
    let G=null;
    for(const n of ['RANGES12','MPALETTE']){ try{ const b=await IERES.get(n,'BMP'); if(!b) continue; const M=IEF.parseBmp(b);
      if(M.w<12) continue; G=[]; for(let y=0;y<M.h;y++){ const row=[]; for(let x=0;x<12;x++){ if(M.rgb){ const i=(y*M.w+x)*3; row.push([M.rgb[i],M.rgb[i+1],M.rgb[i+2]]); } else row.push(M.pal[M.idx[y*M.w+x]]||[0,0,0]); } G.push(row); }
      break; }catch(e){ console.warn(n,e); } }
    RG=G; RGgen=IERES.gen; return G;
  }
  const flat=row=>row.every(c=>c[0]===row[0][0]&&c[1]===row[0][1]&&c[2]===row[0][2]);
  // a 12-shade gradient made from the colours themselves (when there is no BG table)
  function synth(cols, ref){
    if(!cols || !cols.length){ return [...Array(12).keys()].map(k=>{ const t=1.55-k*0.12; return ref.map(v=>Math.max(0,Math.min(255,Math.round(v*t)))); }); }
    const s=[...cols].sort((a,b)=>b.L[0]-a.L[0]); const out=[];
    for(let k=0;k<12;k++){ const i=Math.min(s.length-1, Math.round(k*(s.length-1)/11)); out.push(s[i].c.slice()); }
    return out;
  }
  function autoGrads(src){
    src.grad=src.grad||{}; src.gradNo=src.gradNo||{};
    for(let r=0;r<7;r++){ const gs=src.groups.filter(g=>g.range===r); const fixedCols=gs.filter(g=>g.kind==='fixed').flatMap(g=>g.cols);
      src.grad[r]=synth(fixedCols.length? fixedCols : null, RANGES[r].ref); src.gradNo[r]=null; }
    src.gradsBG=false;
  }
  // the BG gradient that looks most like each range's colours (call when the BG game is loaded)
  async function fitGrads(src){
    const G=await bgGradients(); if(!G) return false;
    const GL=G.map(row=>flat(row)? null : row.map(lab));
    for(let r=0;r<7;r++){
      const gs=src.groups.filter(g=>g.range===r); const cols=gs.filter(g=>g.kind==='fixed').flatMap(g=>g.cols);
      let best=-1, bd=Infinity;
      for(let gi=0;gi<G.length;gi++){ const L=GL[gi]; if(!L) continue; let s=0;
        if(cols.length){ for(const e of cols){ let m=Infinity; for(const q of L) m=Math.min(m,d2(e.L,q)); s+=m*e.n; } }
        else { const ref=lab(RANGES[r].ref); for(let k=4;k<=7;k++) s+=d2(L[k],ref); }
        if(s<bd){ bd=s; best=gi; } }
      if(best>=0){ src.gradNo[r]=best; src.grad[r]=G[best].map(c=>c.slice()); } }
    src.gradsBG=true; return true;
  }
  async function setGrad(src, r, no){
    const G=await bgGradients(); if(!G || no<0 || no>=G.length) return false;
    src.gradNo[r]=no; src.grad[r]=G[no].map(c=>c.slice()); return true;
  }

  /* ---------------------------------------------------------------- the BG palette (4-87 ranges, 88-255 mixes) */
  function palette(src){
    const P=new Array(256).fill(null).map(()=>[0,0,0]);
    P[0]=[0,255,0]; P[1]=[0,0,0]; P[2]=[0,0,0]; P[3]=[0,0,0];
    for(let r=0;r<7;r++) for(let k=0;k<12;k++) P[4+12*r+k]=src.grad[r][k].slice();
    PAIRS.forEach(([i,j],n)=>{ for(let k=0;k<8;k++){ const a=P[4+12*i+k+2], b=P[4+12*j+k+2]; P[88+8*n+k]=[(a[0]+b[0])>>1,(a[1]+b[1])>>1,(a[2]+b[2])>>1]; } });
    return P;
  }
  function paletteBytes(P){ const o=new Uint8Array(1024); P.forEach((c,i)=>{ o[i*4]=c[2]; o[i*4+1]=c[1]; o[i*4+2]=c[0]; o[i*4+3]=0; }); return o; }
  // nearest BG index for colour c in range r: its 12 shades, or a mix with another range (soft edges)
  function chooser(src){
    const P=palette(src), cache=new Map(), cand=[];
    for(let r=0;r<7;r++){ const L=[]; for(let k=0;k<12;k++) L.push(4+12*r+k); for(let j=0;j<7;j++) if(j!==r) for(let k=0;k<8;k++) L.push(mixIndex(r,j)+k); cand.push(L); }
    const all=[...Array(252).keys()].map(i=>i+4);
    return { P, pick(r, c){ const key=((r&7)<<24|c[0]<<16|c[1]<<8|c[2])>>>0; let v=cache.get(key); if(v!==undefined) return v;
      const L= r>=0? cand[r] : all; let bi=L[0], bd=Infinity; const q=lab(c);
      for(const i of L){ const pl=P[i]._L||(P[i]._L=lab(P[i])); const dd=d2(q,pl)*(i>=88?1.15:1); if(dd<bd){ bd=dd; bi=i; } }
      cache.set(key,bi); return bi; } };
  }

  /* ---------------------------------------------------------------- frames for CREBAM */
  const DIR5=[0,0,1,1,2,2,3,3,4];                              // = PoR2 Map Studio's BG_CYCLE_DIRS
  const cycFor=(B,d)=>{ const n=B.cycles.length; if(n>=9) return d; if(n===5) return DIR5[d]; if(n<=1) return 0; return Math.round(d*(n-1)/8); };
  // colour of PST index i of BAM B as the BG creature shows it (placeholders take their range's gradient)
  function colourOf(src, B, i){
    const l=B.lab[i]; if(l && l.p!=null){ const g=src.groups[l.g]; return src.grad[g.range][Math.round(l.p*11/31)]; }
    return B.pal[i];
  }
  const rangeOf=(src,B,i)=>{ const l=B.lab[i]; return l? src.groups[l.g].range : -1; };
  // CREBAM clips: one per PST action of the creature (9 BG directions each)
  function clips(src, si, opts){
    const out=[];
    for(const [k,a] of Object.entries(src.acts)){
      const B=a.B, c0=B.cycles[0]; if(!c0 || !c0.n) continue;
      const step= k==='walk'||k==='run' ? Math.max(1,(opts&&opts.walkStep)||1) : 1;
      const n=Math.max(1,Math.ceil(c0.n/step));
      out.push({ key:si+':'+k, name:`${k} · ${a.res}`, src, pst:k, nRot:9, fixedDir:true, n, step,
        frame:(rot,fi,which)=>frame(src, a, rot, fi*step, which) });
    }
    return out;
  }
  // a PST frame as a canvas: «obj» (no shadow), «shadow» (index 1) or «label» (BG range + 1 in red)
  function frame(src, a, d, fi, which){
    const B=a.B, cyc=B.cycles[cycFor(B,d)]||B.cycles[0]; if(!cyc || !cyc.n) return null;
    const f=cyc.list[Math.min(fi, cyc.n-1)], F=B.frames[f]; if(!F || !F.w || !F.h) return null;
    const ix=idxOf(B,f); if(!ix) return null;
    const cv=document.createElement('canvas'); cv.width=F.w; cv.height=F.h; const x=cv.getContext('2d'), im=x.createImageData(F.w,F.h), D=im.data;
    let any=false;
    for(let j=0;j<ix.length;j++){ const v=ix[j]; if(v===B.ck || v===0) continue;
      const sh=B.shadow.has(v);
      if(which==='shadow'){ if(!sh) continue; D[j*4+3]=255; any=true; continue; }
      if(sh) continue;
      if(which==='label'){ D[j*4]=rangeOf(src,B,v)+1; D[j*4+3]=255; any=true; continue; }
      const c=colourOf(src,B,v); D[j*4]=c[0]; D[j*4+1]=c[1]; D[j*4+2]=c[2]; D[j*4+3]=255; any=true; }
    if(!any) return null;
    x.putImageData(im,0,0);
    return {canvas:cv, minX:-F.cx, minY:-F.cy};
  }
  function autoAssign(src, si){
    const A={};
    for(const [k,keys] of Object.entries(MAP)){ const p=keys.find(x=>src.acts[x]); if(p) A[k]=si+':'+p; }
    return A;
  }
  // INI values for BG: move_scale follows the scale (and the frames skipped in walk)
  function general(src, s, walkStep){
    const g=src.gen, num=(v,d)=>{ const n=parseFloat(v); return isFinite(n)? n : d; };
    return { ellipse:Math.round(num(g.ellipse,16)), space:Math.round(num(g.personal_space,3)), blood:Math.round(num(g.color_blood,47)),
      move:Math.max(1,Math.round(num(g.move_scale,6)*s*(walkStep||1)*10)/10), cast:Math.round(num(g.cast_frame,4)) };
  }
  // PST [sounds] → GateForge's sound fields (WAV names: copy them from PST)
  function sounds(src){
    const S=src.snd||{}, g=k=>String(S[k]||'').split(',').map(x=>x.trim()).filter(Boolean);
    const uniq=a=>[...new Set(a.map(x=>x.toLowerCase()))];
    const o={ attack:uniq([...g('at1sound'),...g('at2sound'),...g('at3sound')]).join(','), damage:uniq(g('hitsound')).join(','), die:uniq(g('dfbsound')).join(','),
      walk_sound:uniq(g('foot1walk')).join(',') };
    return o;
  }
  // CRE colours (0x2C…0x32) the BG creature starts with
  function creColours(src){ return RANGES.map((R,r)=>({...R, no:src.gradNo[r], used:src.groups.some(g=>g.range===r)})); }

  return { list, load, clips, autoAssign, analyse, autoGrads, fitGrads, setGrad, bgGradients, palette, paletteBytes, chooser, general, sounds, creColours, cycFor,
    RANGES, MAP, PHNAME, mixIndex, parseIni };
})();
if(typeof window!=='undefined') window.PSTCRE=PSTCRE;
