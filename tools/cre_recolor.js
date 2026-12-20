"use strict";
/* ============================================================ CREATURE RECOLOUR (BG1 / BG2 / IWD1 / IWD2 in EET)
   New creature animations from the game's own: pick an animation of the loaded game (by its ANIMATE.IDS name, its
   resource or the name of a creature that uses it), change its colours, keep several variations, export them.
   · The animation: its <ID>.INI (type, resref, false_color, new_palette) and every BAM of it — the files named
     resref + the suffixes of its type (G1, G1E, 1A2E, WKE…); a longer resref of another animation is left out.
   · Fixed palette (false_color=0, e.g. Elminster, the slimes, the IWD monsters): its colours are sorted into groups
     (by hue, weighted by how many pixels use them); each group can be tinted with a colour (keeping its light and
     shade), turned in hue, made more or less saturated, lighter or darker. Transparent (0, pure green) and the
     shadow (1, black) never change.
   · Recolourable (false_color=1, e.g. the half-ogre, the townsfolk): the game paints indices 4-255 with the 7 colours
     of the CRE (12-shade gradients of RANGES12.BMP and their mixes — the same table as tools/pst_creature.js); here
     the 7 gradients are chosen, and the new animation keeps them fixed (false_color=0).
   · Export, as «Criatura → BAM» / the PST converter does: a WeiDU mod that claims a free slot of the same type when
     installed (FIND_FREE_ANIMATION_SLOT, Argent77's a7#anim_slots.tph) or loose override files with a fixed ID.
     Two ways to carry the colours: «paleta» — the original BAMs + a 256-colour palette BMP named in the INI
     (new_palette, as the game's own green slime or blue Elminster), tiny; or «BAM nuevos» — every BAM copied with
     the new palette under a new resref, works for any type. */
const CRECOL=(()=>{
  const en=()=>state.lang==='en', T=(es,e)=>en()? e : es;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const inflateZ=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  // file name after the resref, by animation type (IESDP: INI file format, creature animations)
  const MON=/^[A-Z]{0,2}\d{1,2}[A-Z]{0,2}$/;
  const SUFFIX={ character:/^[1-9][A-Z][A-Z0-9]{0,2}$/, character_old:/^[1-9][A-Z][A-Z0-9]{0,2}$/,
    monster:MON, monster_old:MON, monster_layered:MON, monster_layered_spell:MON, monster_large:MON, monster_large16:MON, monster_ankheg:MON,
    monster_quadrant:/^[A-Z]?\d{1,4}E?$/, monster_multi:/^[A-Z]?\d{1,4}E?$/, multi_new:/^[A-Z]?\d{1,4}E?$/,
    monster_icewind:/^[A-Z]?[A-Z0-9]{2}E?$/ };
  // types the game itself recolours with new_palette (EET: slimes, spiders, ghouls, wyverns, dragons, Elminster)
  const PAL_OK=new Set(['character_old','monster','monster_old','monster_quadrant','multi_new','monster_multi']);
  const RANGES=[['Metal','Metal',0x2C],['Ropa menor','Minor cloth',0x2D],['Ropa mayor','Major cloth',0x2E],['Piel','Skin',0x2F],['Cuero','Leather',0x30],['Armadura','Armor',0x31],['Pelo','Hair',0x32]];
  const PAIRS=[]; for(let i=0;i<7;i++) for(let j=i+1;j<7;j++) PAIRS.push([i,j]);
  const PRESETS=[['Rojo','Red','#b02a22'],['Naranja','Orange','#d0701c'],['Dorado','Gold','#d4aa3a'],['Amarillo','Yellow','#e0d040'],['Verde','Green','#3c9a32'],
    ['Verde oscuro','Dark green','#1f5a26'],['Turquesa','Teal','#2a9a94'],['Azul','Blue','#2c5ec8'],['Azul oscuro','Dark blue','#1c2c6a'],['Morado','Purple','#7a34a8'],
    ['Rosa','Pink','#d0609a'],['Marrón','Brown','#6a4426'],['Gris','Grey','#808080'],['Negro','Black','#262626'],['Blanco','White','#e8e8e8']];

  /* ---------------------------------------------------------------- colour maths */
  const clamp=(v,a,b)=>v<a?a:v>b?b:v;
  function rgb2hsl(r,g,b){ r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2; let h=0, s=0;
    if(mx!==mn){ const d=mx-mn; s= l>0.5? d/(2-mx-mn) : d/(mx+mn);
      h= mx===r? (g-b)/d+(g<b?6:0) : mx===g? (b-r)/d+2 : (r-g)/d+4; h*=60; }
    return [h,s,l]; }
  function hsl2rgb(h,s,l){ h=((h%360)+360)%360/360; if(!s){ const v=Math.round(l*255); return [v,v,v]; }
    const q= l<0.5? l*(1+s) : l+s-l*s, p=2*l-q, f=t=>{ t=(t+1)%1; return t<1/6? p+(q-p)*6*t : t<1/2? q : t<2/3? p+(q-p)*(2/3-t)*6 : p; };
    return [Math.round(f(h+1/3)*255), Math.round(f(h)*255), Math.round(f(h-1/3)*255)]; }
  const hex2rgb=h=>{ const n=parseInt(String(h||'#808080').slice(1),16); return [n>>16&255, n>>8&255, n&255]; };
  const rgb2hex=c=>'#'+c.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');
  const lab=([r,g,b])=>{ const f=c=>{ c/=255; return c>0.04045? Math.pow((c+0.055)/1.055,2.4) : c/12.92; };
    const R=f(r),G=f(g),B=f(b); let x=(R*0.4124+G*0.3576+B*0.1805)/0.95047, y=R*0.2126+G*0.7152+B*0.0722, z=(R*0.0193+G*0.1192+B*0.9505)/1.08883;
    const h=t=>t>0.008856? Math.cbrt(t) : 7.787*t+16/116; x=h(x); y=h(y); z=h(z); return [116*y-16, 500*(x-y), 200*(y-z)]; };
  const NEUTRAL=()=>({tint:'', amt:0, hue:0, sat:0, bri:0});
  const isNeutral=t=>!t || (!(t.amt>0 && t.tint) && !t.hue && !t.sat && !t.bri);
  // one colour through one set of changes (meanL: the group's mean lightness, so a tint keeps its light and shade)
  function xf(c, t, meanL){
    if(isNeutral(t)) return c;
    let [h,s,l]=rgb2hsl(c[0],c[1],c[2]);
    if(t.amt>0 && t.tint){ const [th,ts,tl]=(()=>{ const q=hex2rgb(t.tint); return rgb2hsl(q[0],q[1],q[2]); })(), k=t.amt/100;
      const col=hsl2rgb(th, ts, clamp(l+(tl-meanL),0,1)), mix=[c[0]+(col[0]-c[0])*k, c[1]+(col[1]-c[1])*k, c[2]+(col[2]-c[2])*k];
      [h,s,l]=rgb2hsl(mix[0],mix[1],mix[2]); }
    h+=t.hue||0; s=clamp(s*(1+(t.sat||0)/100),0,1); l=clamp(l+(t.bri||0)/200,0,1);
    return hsl2rgb(h,s,l);
  }

  /* ---------------------------------------------------------------- the game: animations, names, creatures */
  const G={gen:-1, anims:[], ids:new Map(), bams:[], resAll:[], cre:new Map(), creDone:false, creBusy:false, slots:null};
  function parseIds(txt){ const m=new Map(); for(const l of String(txt).split(/\r?\n/)){ const k=l.trim().match(/^(0x[0-9a-f]+|\d+)\s+(\S+)/i); if(k) m.set(parseInt(k[1])|0, k[2]); } return m; }
  const prefixRange=(arr,p)=>{ let lo=0, hi=arr.length; while(lo<hi){ const m=(lo+hi)>>1; if(arr[m]<p) lo=m+1; else hi=m; } const out=[]; for(let i=lo;i<arr.length && arr[i].startsWith(p);i++) out.push(arr[i]); return out; };
  async function scan(){
    if(typeof IERES==='undefined' || !IERES.loaded) return [];
    if(G.gen===IERES.gen) return G.anims;
    G.gen=IERES.gen; G.anims=[]; G.cre=new Map(); G.creDone=false; TH.clear();
    const ib=await IERES.get('ANIMATE','IDS'); G.ids= ib? parseIds(new TextDecoder('latin1').decode(ib)) : new Map();
    G.bams=IERES.list('BAM').map(n=>n.toUpperCase()).sort();
    const out=[];
    for(const n of IERES.list('INI')){ if(!/^[0-9a-f]{4}$/i.test(n)) continue;
      const b=await IERES.get(n,'INI'); if(!b) continue; const txt=new TextDecoder('latin1').decode(b), o=PSTCRE.parseIni(txt);
      const gen=o.sec.general||{}, type=Object.keys(o.sec).find(k=>k!=='general' && k!=='sounds' && o.sec[k].resref!=null);
      if(!type || type==='effect' || /^0/.test(String(gen.animation_type||''))) continue;
      const tt=o.sec[type], res=String(tt.resref||'').trim().toUpperCase(); if(!res) continue;
      const idn=parseInt(n,16);
      out.push({id:n.toUpperCase(), idn, sym:G.ids.get(idn)||'', type, at:String(gen.animation_type||''), res, fc:+(tt.false_color||0)===1,
        np:String(gen.new_palette||tt.new_palette||'').trim().toUpperCase(), name:o.name||'', txt}); }
    G.resAll=[...new Set(out.map(a=>a.res))];
    for(const a of out){ a.files=filesOf(a); }
    G.anims=out.filter(a=>a.files.length).sort((x,y)=>x.idn-y.idn);
    return G.anims;
  }
  function filesOf(a){
    const longer=G.resAll.filter(r=>r!==a.res && r.startsWith(a.res)), re=SUFFIX[a.type]||/^[A-Z0-9]{0,4}$/;
    return prefixRange(G.bams, a.res).filter(n=>n.length<=8 && re.test(n.slice(a.res.length)) && !longer.some(r=>n.startsWith(r)));
  }
  // the game's creatures, read in the background: names and colours by animation
  async function scanCre(onStep){
    if(G.creDone || G.creBusy || !IERES.loaded) return; G.creBusy=true; const gen=IERES.gen;
    try{ const list=IERES.list('CRE'); let i=0;
      for(const n of list){ if(gen!==IERES.gen) return;
        const b=await IERES.get(n,'CRE'); i++;
        if(b && b.length>0x34 && /^CRE /.test(IEF.str(b,0,4))){ const dv=new DataView(b.buffer,b.byteOffset,b.byteLength), an=dv.getUint32(0x28,true)&0xFFFF;
          const nm=(IERES.str(dv.getUint32(0x08,true))||'').trim(); let e=G.cre.get(an); if(!e){ e=[]; G.cre.set(an,e); }
          e.push({res:n.toUpperCase(), name:nm, col:[...b.subarray(0x2C,0x33)]}); }
        if(i%300===0){ if(onStep) onStep(i,list.length); await new Promise(r=>setTimeout(r,0)); } }
      G.creDone=true; if(onStep) onStep(list.length,list.length);
    } finally{ G.creBusy=false; }
  }
  // free animation slots of a type: the ranges of Argent77's a7#anim_slots.tph
  function slots(){
    if(G.slots) return G.slots; const S={};
    const re=/~(\w+)~,\s*~(\d+)~,\s*~(index|size)~\s*=>\s*(0x[0-9a-f]+)/gi; let m;
    while((m=re.exec(typeof A7_ANIM_SLOTS_TPH!=='undefined'? A7_ANIM_SLOTS_TPH : ''))){ const t=m[1].toLowerCase(); (S[t]=S[t]||[])[+m[2]]=(S[t][+m[2]]||{}); S[t][+m[2]][m[3]]=parseInt(m[4],16); }
    G.slots=S; return S;
  }
  function freeIds(type, from, n, taken){
    const R=(slots()[type]||[]).filter(Boolean), used=id=>G.ids.has(id) || G.anims.some(a=>a.idn===id) || (taken&&taken.has(id)), out=[];
    const all=[]; for(const r of R) for(let i=0;i<r.size;i++) all.push(r.index+i);
    all.sort((a,b)=>Math.abs(a-from)-Math.abs(b-from)||a-b);
    for(const id of all){ if(!used(id)) out.push(id); if(out.length>=n) break; }
    return out;
  }

  /* ---------------------------------------------------------------- one animation: its BAMs, palettes, colours */
  function decode(B, fi){
    const f=B.frames[fi]; if(!f || !f.w || !f.h) return null;
    const d=B.d, rle=!(f.off&0x80000000), n=f.w*f.h, out=new Uint8Array(n); let o=f.off&0x7fffffff, i=0;
    while(i<n && o<d.length){ const v=d[o++]; let r=1; if(rle && v===B.ck) r=d[o++]+1; out.fill(v,i,Math.min(n,i+r)); i+=r; }
    return out;
  }
  const palOf=(d,po)=>{ const p=[]; for(let i=0;i<256;i++){ const o=po+i*4; p.push([d[o+2],d[o+1],d[o]]); } return p; };
  async function bmpPal(name){ const b=await IERES.get(name,'BMP'); if(!b) return null; const M=IEF.parseBmp(b); if(!M || !M.pal || !M.pal.length) return null;
    const p=M.pal.slice(0,256).map(c=>[c[0],c[1],c[2]]); while(p.length<256) p.push([0,0,0]); return p; }
  async function load(a, onStep){
    const files=[], miss=[];
    const sec=PSTCRE.parseIni(a.txt).sec, p1=sec[a.type]&&sec[a.type].palette1, p2=sec[a.type]&&sec[a.type].palette2;
    const npal= a.np? await bmpPal(a.np) : null, pal1= p1? await bmpPal(p1) : null, pal2= p2? await bmpPal(p2) : null;
    let k=0;
    for(const n of a.files){
      let b=await IERES.get(n,'BAM'); k++; if(onStep) onStep(k,a.files.length);
      if(!b){ miss.push(n); continue; }
      const bamc=IEF.str(b,0,4)==='BAMC'; if(bamc) b=await inflateZ(b.subarray(12));
      let B; try{ B=IEWMP.parseBam(b); }catch(e){ miss.push(n); continue; }
      if(B.v!==1){ miss.push(n+' (V2)'); continue; }
      const suf=n.slice(a.res.length);
      B.name=n; B.suf=suf; B.bamc=bamc; B.own=palOf(B.d,B.po);
      B.pal= (pal1 && /^G1/.test(suf))? pal1 : (pal2 && /^G2/.test(suf))? pal2 : npal || B.own;
      // indices that never change: transparent (0, the RLE colour, pure green) and the shadow (1, black)
      B.keep=new Uint8Array(256); B.keep[0]=1; B.keep[B.ck]=1;
      B.pal.forEach((c,i)=>{ if(c[0]===0 && c[1]===255 && c[2]===0) B.keep[i]=1; });
      if(B.pal[1][0]+B.pal[1][1]+B.pal[1][2]<30) B.keep[1]=1;
      const cnt=new Uint32Array(256);
      for(let fi=0;fi<B.frames.length;fi++){ const ix=decode(B,fi); if(ix) for(let j=0;j<ix.length;j++) cnt[ix[j]]++; }
      B.cnt=cnt; files.push(B);
      if(k%4===0) await new Promise(r=>setTimeout(r,0));
    }
    if(!files.length) throw new Error(T('No encuentro sus BAM','Its BAMs are not there'));
    const sig=B=>B.pal.map(c=>c.join(',')).join(';');
    const s0=sig(files[0]), samePal=files.every(B=>sig(B)===s0);
    return {a, files, miss, samePal, base:files[0].pal};
  }
  // colours used by the animation → groups by hue (k-means, as tools/pst_creature.js), biggest first
  function groups(A, K){
    const used=new Map();
    for(const B of A.files) for(let i=0;i<256;i++){ if(B.keep[i] || !B.cnt[i]) continue; const c=B.pal[i], key=(c[0]<<16)|(c[1]<<8)|c[2];
      const e=used.get(key); if(e) e.n+=B.cnt[i]; else used.set(key,{c, n:B.cnt[i], L:lab(c)}); }
    const F=[...used.values()]; K=Math.max(1,Math.min(K,F.length));
    const feat=e=>[e.L[0]*0.35, e.L[1], e.L[2]], dist=(p,q)=>{ const a=p[0]-q[0], b=p[1]-q[1], c=p[2]-q[2]; return a*a+b*b+c*c; };
    const cents=[]; if(F.length){ const s=[...F].sort((a,b)=>b.n-a.n); cents.push(feat(s[0]));
      while(cents.length<K){ let best=null, bd=-1; for(const e of F){ const f=feat(e); let m=Infinity; for(const c of cents) m=Math.min(m,dist(f,c)); const sc=m*Math.sqrt(e.n); if(sc>bd){ bd=sc; best=f; } } if(!best||bd<=0) break; cents.push(best); } }
    const asg=new Array(F.length).fill(0);
    for(let it=0;it<16;it++){
      F.forEach((e,i)=>{ const f=feat(e); let bi=0, bd=Infinity; cents.forEach((c,ci)=>{ const v=dist(f,c); if(v<bd){ bd=v; bi=ci; } }); asg[i]=bi; });
      cents.forEach((c,ci)=>{ let w=0; const s=[0,0,0]; F.forEach((e,i)=>{ if(asg[i]!==ci) return; const f=feat(e); w+=e.n; s[0]+=f[0]*e.n; s[1]+=f[1]*e.n; s[2]+=f[2]*e.n; }); if(w) cents[ci]=[s[0]/w,s[1]/w,s[2]/w]; }); }
    // groups of the same hue (a colour in light and in shadow) become one: k-means splits them by lightness
    const hueOf=c=>Math.atan2(c[2],c[1])*180/Math.PI, chr=c=>Math.hypot(c[1],c[2]);
    for(let again=true; again;){ again=false;
      for(let i=0;i<cents.length && !again;i++) for(let j=i+1;j<cents.length && !again;j++){
        const a=cents[i], b=cents[j]; if(chr(a)<14 || chr(b)<14) continue;
        let dh=Math.abs(hueOf(a)-hueOf(b)); if(dh>180) dh=360-dh; if(dh>16) continue;
        F.forEach((e,k)=>{ if(asg[k]===j) asg[k]=i; else if(asg[k]>j) asg[k]--; });
        let w=0; const s=[0,0,0]; F.forEach((e,k)=>{ if(asg[k]!==i) return; const f=feat(e); w+=e.n; s[0]+=f[0]*e.n; s[1]+=f[1]*e.n; s[2]+=f[2]*e.n; });
        cents.splice(j,1); if(w) cents[i]=[s[0]/w,s[1]/w,s[2]/w]; again=true; } }
    const tot=F.reduce((s,e)=>s+e.n,0)||1;
    const gs=cents.map((c,ci)=>{ const cols=F.filter((e,i)=>asg[i]===ci).sort((a,b)=>b.n-a.n), n=cols.reduce((s,e)=>s+e.n,0);
      let L=0; for(const e of cols) L+=rgb2hsl(e.c[0],e.c[1],e.c[2])[2]*e.n; return {cent:c, cols, n, share:n/tot, meanL: n? L/n : 0.5}; })
      .filter(g=>g.n>0).sort((a,b)=>b.n-a.n);
    const near=new Map();
    const groupOf=c=>{ const key=(c[0]<<16)|(c[1]<<8)|c[2]; let g=near.get(key); if(g!==undefined) return g;
      const f=[lab(c)[0]*0.35, lab(c)[1], lab(c)[2]]; let bi=0, bd=Infinity; gs.forEach((G2,gi)=>{ const v=dist(f,G2.cent); if(v<bd){ bd=v; bi=gi; } }); near.set(key,bi); return bi; };
    return {list:gs, groupOf};
  }

  /* ---------------------------------------------------------------- RANGES12 gradients (false colour) */
  async function gradRows(){ return (typeof PSTCRE!=='undefined')? await PSTCRE.bgGradients() : null; }
  function gradPalette(rows, grads){
    const P=new Array(256).fill(null).map(()=>[0,0,0]);
    for(let r=0;r<7;r++){ const row=rows[clamp(grads[r]|0,0,rows.length-1)]; for(let k=0;k<12;k++) P[4+12*r+k]=row[k].slice(); }
    PAIRS.forEach(([i,j],n)=>{ for(let k=0;k<8;k++){ const a=P[4+12*i+k+2], b=P[4+12*j+k+2]; P[88+8*n+k]=[(a[0]+b[0])>>1,(a[1]+b[1])>>1,(a[2]+b[2])>>1]; } });
    return P;
  }

  /* ---------------------------------------------------------------- state */
  const S={ a:null, A:null, K:6, grp:null, grads0:null, v:[], cur:0, sel:0, q:'', file:0, cyc:0, tick:0, play:true, zoom:2,
    mode:'mod', method:'auto', bamc:true, dirHandle:null, folder:'', rows:null, cre:null, busy:false };
  const V=()=>S.v[S.cur];
  function newVar(from){
    const a=S.a, n=S.v.length+1, base=from? JSON.parse(JSON.stringify(from)) : null;
    const v=base || { groups:[], all:NEUTRAL(), grads:null };
    let nm='V'+n, k=n; while(S.v.some(x=>x.name===nm)) nm='V'+(++k);
    v.name=nm;
    v.sym=((a.sym||('ANIM_'+a.id))+'_'+v.name).toUpperCase().replace(/[^A-Z0-9_]+/g,'_').slice(0,32);
    v.res=freeRes(); v.pal=freePal(); v.id=null;
    if(!base) v.groups=S.grp? S.grp.list.map(()=>NEUTRAL()) : [];
    if(a.fc && !v.grads) v.grads=defaultGrads();
    return v;
  }
  function defaultGrads(){ const c=S.cre && S.cre.col; return c? c.slice(0,7) : [30,37,57,12,23,28,2]; }
  const takenRes=()=>new Set(S.v.map(v=>v.res)), takenPal=()=>new Set(S.v.map(v=>v.pal));
  function freeRes(){ const r=S.a.res, L=r.length, used=takenRes();
    for(const c of '123456789ABCDEFGHJKLMNPQRSTUVWXYZ#'){ const n=r.slice(0,L-1)+c; if(n===r || used.has(n)) continue;
      if(!prefixRange(G.bams,n).length && !G.resAll.includes(n)) return n; }
    return r.slice(0,L-1)+'#'; }
  function freePal(){ const r=S.a.res.slice(0,5), used=takenPal();
    for(let i=1;i<100;i++){ const n=(r+'_'+(i<10?'V'+i:i)).slice(0,8); if(used.has(n)) continue; if(!IERES.has(n,'BMP')) return n; }
    return r+'_ZZ'; }
  // the palette of a BAM for a variation (null = original)
  function palFor(B, v){
    if(!v) return B.pal;
    const out=B.pal.map(c=>c.slice());
    if(S.a.fc && S.rows && v.grads){ const GP=gradPalette(S.rows, v.grads); for(let i=4;i<256;i++) if(!B.keep[i]) out[i]=xf(GP[i], v.all, 0.5); return out; }
    if(!S.grp) return out;
    for(let i=0;i<256;i++){ if(B.keep[i]) continue; const g=S.grp.groupOf(B.pal[i]), gr=S.grp.list[g];
      let c=xf(B.pal[i], v.groups[g], gr? gr.meanL : 0.5); c=xf(c, v.all, gr? gr.meanL : 0.5); out[i]=c; }
    return out;
  }
  const methodOf=()=> S.method!=='auto'? S.method : (S.A && S.A.samePal && PAL_OK.has(S.a.type)? 'pal' : 'bam');

  /* ---------------------------------------------------------------- export */
  function iniFor(v, method, id){
    const a=S.a, lines=a.txt.replace(/\r/g,'').split('\n'); let sec='', out=[], hasNp=false;
    const head=`// ${method==='bam'? v.res : a.res} ${v.sym.toLowerCase()} - GateForge: ${T('recoloreado de','recolour of')} 0x${a.id} ${a.sym||''} (${a.res})`;   // plain ASCII: the game reads it
    lines.forEach((l,i)=>{ const t=l.trim();
      if(i===0 && t.startsWith('//')){ out.push(head); return; }
      const m=t.match(/^\[(.+)\]$/); if(m){ if(sec==='general' && method==='pal' && !hasNp){ insertNp(); } sec=m[1].trim().toLowerCase(); out.push(l); return; }
      const kv=t.match(/^([A-Za-z0-9_]+)\s*=/); const k=kv? kv[1].toLowerCase() : '';
      if(k==='new_palette' || k==='palette1' || k==='palette2'){ if(method==='pal' && sec==='general' && k==='new_palette'){ out.push('new_palette='+v.pal); hasNp=true; } return; }
      if(k==='resref' && sec===a.type && method==='bam'){ out.push('resref='+v.res); return; }
      if(k==='false_color' && a.fc){ out.push('false_color=0'); return; }
      out.push(l); });
    function insertNp(){ let j=out.length; while(j>0 && !out[j-1].trim()) j--; out.splice(j,0,'new_palette='+v.pal); hasNp=true; }
    if(!lines[0].trim().startsWith('//')) out.unshift(head);
    if(method==='pal' && !hasNp){ const gi=out.findIndex(l=>/^\[general\]/i.test(l.trim())); out.splice(gi+1,0,'new_palette='+v.pal); }
    return out.join('\r\n').replace(/(\r\n)*$/,'')+'\r\n';
  }
  async function bamcOf(bytes){
    const z=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const out=new Uint8Array(12+z.length); out.set([66,65,77,67,86,49,32,32]); new DataView(out.buffer).setUint32(8,bytes.length,true); out.set(z,12); return out; }
  function bamWith(B, P){ const d=B.d.slice(); for(let i=0;i<256;i++){ if(B.keep[i]) continue; const o=B.po+i*4, c=P[i]; d[o]=c[2]; d[o+1]=c[1]; d[o+2]=c[0]; } return d; }
  function bmpWith(P){ const b=new Uint8Array(1024); P.forEach((c,i)=>{ b[i*4]=c[2]; b[i*4+1]=c[1]; b[i*4+2]=c[0]; }); return IEW.bmp(1,1,8,new Uint8Array(1),b); }
  const folderOf=v=>String(v.sym||v.name).toLowerCase().replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'').slice(0,28)||'recolor';
  const baseOf=()=> S.folder || ((S.a.sym||'anim_'+S.a.id).toLowerCase().replace(/[^a-z0-9_]+/g,'_')+'_recolor');
  async function build(){
    const a=S.a, A=S.A, method=methodOf(), files=[], top=baseOf(), taken=new Set();
    if(method==='pal' && !A.samePal) throw new Error(T('Sus BAM no comparten paleta: usa «BAM nuevos»','Its BAMs do not share one palette: use «New BAMs»'));
    for(const v of S.v){ const f=folderOf(v);
      if(S.mode==='ovr'){ if(!v.id){ v.id=freeIds(a.type, a.idn, 1, taken)[0]; } taken.add(v.id); }
      const id= S.mode==='ovr'? v.id.toString(16).toUpperCase().padStart(4,'0') : null;
      const iniName= S.mode==='mod'? 'xxxx.ini' : id+'.INI', dir= S.mode==='mod'? f+'/' : f+'/';
      files.push({name:dir+iniName, data:new TextEncoder().encode(iniFor(v, method, id))});
      if(method==='pal'){ const P=palFor(A.files[0], v); files.push({name:dir+v.pal+'.BMP', data:bmpWith(P)}); }
      else for(const B of A.files){ let d=bamWith(B, palFor(B, v)); if(S.bamc) d=await bamcOf(d); files.push({name:dir+v.res+B.suf+'.BAM', data:d}); }
    }
    if(S.mode==='mod') files.push({name:'lib/a7#anim_slots.tph', data:new TextEncoder().encode(A7_ANIM_SLOTS_TPH)});
    files.push({name:'lib/'+top+'.tph', data:new TextEncoder().encode(tph(method))});
    files.push({name:'LEEME.txt', data:new TextEncoder().encode(readme(method))});
    return {files, top, method};
  }
  function tph(method){
    const a=S.a, top=baseOf(), L=[`// ${T('Recolores de','Recolours of')} 0x${a.id} ${a.sym} (${a.res}, ${a.type}) — GateForge`,
      `// ${T('En tu .tp2','In your .tp2')}:  INCLUDE ~%MOD_FOLDER%/lib/${top}.tph~  ${T('y luego','then')}  LAM ~GF_${top}~`, ''];
    if(S.mode==='mod') L.push('INCLUDE ~%MOD_FOLDER%/lib/a7#anim_slots.tph~','');
    for(const v of S.v){ const f=folderOf(v), D=`%MOD_FOLDER%/creatures/animations/${f}`;
      L.push(`DEFINE_ACTION_MACRO ~GF_${f}~ BEGIN`);
      if(method==='pal') L.push(`  COPY ~${D}/${v.pal}.BMP~ ~override~`);
      else L.push(`  ACTION_BASH_FOR ~${D}~ ~.+\\.bam~ BEGIN`, `    COPY ~%BASH_FOR_FILESPEC%~ ~override~`, `  END`);
      if(S.mode==='mod'){
        L.push(`  LAF FIND_FREE_ANIMATION_SLOT STR_VAR type = ~${a.type}~ symbol = ~${v.sym}~ RET slot ini_file animate_entry END`,
          `  ACTION_IF (slot < 0) BEGIN`, `    FAIL ~${T('No queda ninguna ranura de animación libre','No free animation slot left')} (${a.type}) ${T('para','for')} ${v.sym}~`, `  END`,
          `  COPY ~${D}/xxxx.ini~ ~override/%ini_file%~`, `  APPEND ~ANIMATE.IDS~ ~%animate_entry%~`, `  OUTER_SET slot_${f} = slot   // ${T('número de la animación, para tus .CRE','animation number, for your .CREs')}`);
      } else { const id=v.id.toString(16).toUpperCase().padStart(4,'0');
        L.push(`  COPY ~${D}/${id}.INI~ ~override~`, `  APPEND ~ANIMATE.IDS~ ~0x${id} ${v.sym}~ UNLESS ~^0x${id}~`, `  OUTER_SET slot_${f} = 0x${id}`); }
      L.push('END','');
    }
    L.push(`DEFINE_ACTION_MACRO ~GF_${top}~ BEGIN`, ...S.v.map(v=>`  LAM ~GF_${folderOf(v)}~`), 'END', '');
    const cre=S.cre||((G.cre.get(a.idn)||[])[0]);
    if(cre) L.push(`// ${T('Ejemplo: una copia de','Example: a copy of')} ${cre.res}.CRE ${T('con la primera variación','with the first variation')}`,
      `// COPY_EXISTING ~${cre.res}.CRE~ ~override/MICRIA.CRE~ WRITE_LONG 0x28 slot_${folderOf(S.v[0])}`,'');
    return L.join('\r\n');
  }
  function readme(method){
    const a=S.a, top=baseOf();
    const how= method==='pal'
      ? T(`Paleta nueva (new_palette): se usan las BAM originales de ${a.res} y una paleta BMP de 256 colores por variación, como hace el juego con sus propias variantes (limo verde, Elminster azul).`,`New palette (new_palette): the original ${a.res} BAMs and one 256-colour BMP palette per variation, as the game does with its own variants (green slime, blue Elminster).`)
      : T(`BAM nuevos: cada BAM de ${a.res} copiada con la paleta nueva y otro nombre (recurso de la variación).`,`New BAMs: every ${a.res} BAM copied with the new palette and another name (the variation's resource).`);
    const L=[`${T('Recolores de la animación','Recolours of animation')} 0x${a.id} ${a.sym} (${a.res}, ${a.type}) — GateForge`, '', how,
      a.fc? T('Original con colores del CRE (false_color=1): los 7 colores elegidos quedan fijos en la animación nueva (false_color=0).','Original with CRE colours (false_color=1): the 7 chosen colours are fixed in the new animation (false_color=0).') : '', '',
      T('VARIACIONES','VARIATIONS')];
    for(const v of S.v){ const f=folderOf(v);
      L.push(`  ${v.sym}   ${T('carpeta','folder')} ${f}/   ${method==='pal'? T('paleta','palette')+' '+v.pal+'.BMP' : T('recurso','resource')+' '+v.res}${S.mode==='ovr'? '   ID 0x'+v.id.toString(16).toUpperCase().padStart(4,'0') : ''}`+
        (v.grads? `   ${T('colores','colours')} ${v.grads.join(',')}` : '')); }
    L.push('');
    if(S.mode==='mod') L.push(T('INSTALAR (como Test Your Mettle!)','INSTALL (as Test Your Mettle!)'),
      T(`1. Cada carpeta de variación → %MOD_FOLDER%/creatures/animations/; la carpeta lib → %MOD_FOLDER%/lib/.`,`1. Each variation folder → %MOD_FOLDER%/creatures/animations/; the lib folder → %MOD_FOLDER%/lib/.`),
      T(`2. En tu .tp2: INCLUDE ~%MOD_FOLDER%/lib/${top}.tph~ y LAM ~GF_${top}~ (o LAM ~GF_<carpeta>~ para una sola).`,`2. In your .tp2: INCLUDE ~%MOD_FOLDER%/lib/${top}.tph~ and LAM ~GF_${top}~ (or LAM ~GF_<folder>~ for one).`),
      T(`3. Al instalar busca una ranura libre del tipo ${a.type}, copia el INI como <ranura>.ini y añade el símbolo a ANIMATE.IDS.`,`3. On install it finds a free ${a.type} slot, copies the INI as <slot>.ini and adds the symbol to ANIMATE.IDS.`),
      T(`4. En tus .CRE: WRITE_LONG 0x28 slot_<carpeta>.`,`4. In your .CREs: WRITE_LONG 0x28 slot_<folder>.`));
    else L.push(T('PROBAR YA','TRY IT NOW'),
      T('1. Copia a override el contenido de cada carpeta (INI y BAM / BMP).','1. Copy each folder\'s files (INI and BAM / BMP) to override.'),
      T('2. Añade a override/ANIMATE.IDS las líneas «0xID SÍMBOLO» de arriba.','2. Add the «0xID SYMBOL» lines above to override/ANIMATE.IDS.'),
      T('3. Pon el ID en la animación (0x28) de un .CRE (NearInfinity / DLTCEP).','3. Put the ID in a .CRE animation (0x28) with NearInfinity / DLTCEP.'));
    return L.filter(x=>x!==null).join('\r\n')+'\r\n';
  }
  async function writeTree(dh, files){
    const dirs=new Map();
    const dirOf=async path=>{ if(!path) return dh; if(dirs.has(path)) return dirs.get(path); let h=dh; for(const part of path.split('/')) h=await h.getDirectoryHandle(part,{create:true}); dirs.set(path,h); return h; };
    for(const f of files){ const i=f.name.lastIndexOf('/'), d=await dirOf(i<0?'':f.name.slice(0,i)); await IESAVEUI.writeToDir(d,[{name:f.name.slice(i+1), data:f.data}]); }
  }
  async function save(toDir){
    const out=box && box.querySelector('#crOut');
    try{
      if(!S.A || !S.v.length) return null;
      if(out) out.innerHTML=`<div class="iex-hint">⏳ ${T('Creando…','Building…')}</div>`; await new Promise(r=>setTimeout(r,20));
      const r=await build();
      if(toDir){ const dh=S.dirHandle; if(dh.requestPermission && (await dh.requestPermission({mode:'readwrite'}))!=='granted') throw new Error(T('Sin permiso para escribir en la carpeta','No permission to write into the folder')); await writeTree(dh, r.files.map(f=>({name:r.top+'/'+f.name, data:f.data}))); }
      else { const z=await IEW.zip(r.files.map(f=>({name:r.top+'/'+f.name, data:f.data}))); const el=document.createElement('a'); el.href=URL.createObjectURL(z); el.download=r.top+'.zip'; document.body.appendChild(el); el.click(); el.remove(); setTimeout(()=>URL.revokeObjectURL(el.href),4000); }
      if(out) out.innerHTML=`<div class="iex-card plain"><div class="iex-lab">✅ ${T('Guardado','Saved')}${toDir? ' '+T('en','in')+' <b>'+esc(S.dirHandle.name)+'</b>':''} · ${r.files.length} ${T('archivos','files')} · ${r.method==='pal'? T('paleta nueva','new palette') : T('BAM nuevos','new BAMs')}</div>
        <div class="cb-files">${r.files.slice(0,40).map(f=>`<span class="mono">${esc(f.name)}</span>`).join(' ')}${r.files.length>40?' …':''}</div>
        <div class="iex-hint">${S.mode==='mod'? T(`En tu mod: cada carpeta va en creatures/animations/ y lib en lib/; en tu .tp2: INCLUDE ~%MOD_FOLDER%/lib/${r.top}.tph~ y LAM ~GF_${r.top}~. Instrucciones en LEEME.txt.`,`In your mod: each folder goes in creatures/animations/ and lib in lib/; in your .tp2: INCLUDE ~%MOD_FOLDER%/lib/${r.top}.tph~ and LAM ~GF_${r.top}~. Instructions in LEEME.txt.`)
          : T('Para probar: copia a override el contenido de cada carpeta y añade las líneas de ANIMATE.IDS del LEEME.txt.','To try it: copy each folder\'s files to override and add the ANIMATE.IDS lines from LEEME.txt.')}</div></div>`;
      toast('🎨 '+r.top+': '+r.files.length+' '+T('archivos','files'));
      return r;
    }catch(e){ console.error(e); if(out) out.innerHTML=`<div class="iex-hint warn">⚠ ${esc(e&&e.message||String(e))}</div>`; else toast('⚠ '+(e&&e.message||e),true); return null; }
  }

  /* ---------------------------------------------------------------- choosing an animation */
  async function choose(a, cre){
    if(S.busy) return; S.busy=true; S.a=a; S.A=null; S.cre=cre||null; S.v=[]; S.cur=0; S.sel=0; S.file=0; S.cyc=0; S.tick=0; S.folder='';
    draw();
    try{
      const st=box && box.querySelector('#crLoad');
      S.A=await load(a,(i,n)=>{ if(st) st.textContent=`${i} / ${n} BAM`; });
      S.rows= a.fc? await gradRows() : null;
      S.grp=groups(S.A, S.K);
      const pick=['1G1','G1','SD','SC','G11','G12','WK','1A1'].map(s=>S.A.files.findIndex(B=>B.suf===s)).find(i=>i>=0);
      S.file= pick!=null && pick>=0? pick : 0;
      S.v=[newVar()];
      S.grads0= a.fc? defaultGrads() : null;
      // big creatures (IWD cyclops, dragons) at 1×, the rest at 2×
      const B0=S.A.files[S.file], c0=B0.cycles[0]; let hmax=0; if(c0) for(const fi of c0.list) hmax=Math.max(hmax,(B0.frames[fi]||{}).h||0);
      S.zoom= hmax>120? 1 : 2;
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); S.a=null; }
    finally{ S.busy=false; }
    draw();
  }
  function regroup(K){ S.K=K; S.grp=groups(S.A, K); for(const v of S.v) v.groups=S.grp.list.map(()=>NEUTRAL()); S.sel=0; draw(); }

  /* ---------------------------------------------------------------- thumbnails for the list */
  // the creature standing, facing the camera, with the colours the game shows (its own palette, the variant's
  // new_palette, or — recolourable — the colours of the first creature that uses it); loaded as rows scroll into view
  const TH=new Map(); let thQ=[], thBusy=0, thGen=0;
  const STAND=['1G1','G1','SD','SC','G11','G12','G1E','WK','1A1','A1'];
  async function thumbOf(a){
    if(TH.has(a.id)) return TH.get(a.id);
    let out=null;
    try{
      const pick=STAND.map(s=>a.files.find(n=>n.slice(a.res.length)===s)).find(Boolean) || a.files.find(n=>!/E$/.test(n.slice(a.res.length))) || a.files[0];
      let b=await IERES.get(pick,'BAM'); if(b && IEF.str(b,0,4)==='BAMC') b=await inflateZ(b.subarray(12));
      const B=b && IEWMP.parseBam(b);
      if(B && B.v===1){
        let fi=-1; for(let c=0;c<B.cycles.length && fi<0;c++){ const cy=B.cycles[c]; for(let k=0;k<cy.n;k++){ const f=B.frames[cy.list[k]]; if(f && f.w>1 && f.h>1){ fi=cy.list[k]; break; } } }
        const ix= fi>=0? decode(B,fi) : null;
        if(ix){
          let P=palOf(B.d,B.po);
          if(a.np){ const np=await bmpPal(a.np); if(np) P=np; }
          if(a.fc){ const rows=await gradRows(); const cr=(G.cre.get(a.idn)||[])[0]; if(rows){ const GP=gradPalette(rows, cr? cr.col : [30,37,57,12,23,28,2]); for(let i=4;i<256;i++) P[i]=GP[i]; } }
          const f=B.frames[fi], im=new ImageData(f.w,f.h), D=im.data, shadow=P[1][0]+P[1][1]+P[1][2]<30;
          for(let j=0;j<ix.length;j++){ const v=ix[j]; if(v===0 || v===B.ck) continue; const c=P[v];
            if(v===1 && shadow){ D[j*4+3]=90; continue; } if(c[0]===0 && c[1]===255 && c[2]===0) continue;
            D[j*4]=c[0]; D[j*4+1]=c[1]; D[j*4+2]=c[2]; D[j*4+3]=255; }
          const cv=document.createElement('canvas'); cv.width=f.w; cv.height=f.h; cv.getContext('2d').putImageData(im,0,0); out=cv;
        }
      }
    }catch(e){ out=null; }
    TH.set(a.id,out); return out;
  }
  function thPump(){ while(thBusy<3 && thQ.length){ const j=thQ.shift(); thBusy++; thumbOf(j.a).then(cv=>{ thBusy--; if(j.g===thGen) j.done(cv); thPump(); }); } }
  // a thumbnail into its box: smaller ones up to 2×, big ones down to fit, crisp pixels
  function putThumb(box, cv){
    if(!box || !cv) return; const W=box.clientWidth||64, H=box.clientHeight||64, k=Math.min(2, (W-4)/cv.width, (H-4)/cv.height);
    const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(cv.width*k)); c.height=Math.max(1,Math.round(cv.height*k));
    const x=c.getContext('2d'); x.imageSmoothingEnabled=k<1; x.drawImage(cv,0,0,c.width,c.height); box.innerHTML=''; box.appendChild(c);
  }

  /* ---------------------------------------------------------------- the dialog */
  let box=null, timer=null;
  async function open(){
    let m=$('crModal');
    if(!m){ m=document.createElement('div'); m.id='crModal'; m.className='modal-bg';
      m.innerHTML=`<div class="modal cb-modal cr-modal"><button class="modal-x" id="crClose">✕</button><div class="modal-body" id="crBody"></div></div>`;
      document.body.appendChild(m);
      const close=()=>{ m.classList.remove('show'); clearInterval(timer); timer=null; };
      m.querySelector('#crClose').onclick=close; m.addEventListener('click',e=>{ if(e.target===m) close(); }); }
    box=m.querySelector('#crBody'); m.classList.add('show');
    clearInterval(timer); timer=setInterval(()=>{ if(!S.play || !m.classList.contains('show')) return; S.tick++; paint(); },1000/10);
    if(typeof IERES==='undefined' || !IERES.loaded){ drawNoGame(); return; }
    box.innerHTML=`<div class="iex-hint">⏳ ${T('Leyendo las animaciones del juego…','Reading the game\'s animations…')}</div>`;
    await scan(); draw();
    scanCre((i,n)=>{ const el=box && box.querySelector('#crCre'); if(el) el.textContent= i<n? T(`Leyendo criaturas… ${i} / ${n}`,`Reading creatures… ${i} / ${n}`) : T(`${n} criaturas leídas`,`${n} creatures read`);
      if(i>=n){ for(const a of G.anims) if(a.fc) TH.delete(a.id); drawList(); } });   // recolourable ones: now with a creature's colours
  }
  function drawNoGame(){
    box.innerHTML=`<h2 style="margin:0 0 12px"><img class="bgi inl" src="assets/icons/crerecolor.png" alt="">${T('Recolorear criatura','Recolour a creature')}</h2>
      <div class="iex-hint">${T('Crea animaciones nuevas cambiando los colores de las criaturas de BG1, BG2, IWD1 e IWD2 (EET). Primero carga el juego.','Make new animations by changing the colours of BG1, BG2, IWD1 and IWD2 creatures (EET). Load the game first.')}</div>
      <div class="iex-btns"><button class="iex-btn big" id="crPick">📁 ${T('Cargar el juego…','Load the game…')}</button></div>`;
    box.querySelector('#crPick').onclick=()=>{ $('crModal').classList.remove('show'); if(typeof GFSTART!=='undefined' && GFSTART.choose) GFSTART.choose('ie'); else IEAREA.pickFolder({noList:true}); };
  }
  function matches(){
    const q=S.q.trim().toLowerCase(); const out=[];
    for(const a of G.anims){ const cr=G.cre.get(a.idn)||[];
      if(!q){ out.push({a}); continue; }
      const hay=(`0x${a.id} ${a.sym} ${a.res} ${a.name}`).toLowerCase();
      if(hay.includes(q)){ out.push({a}); continue; }
      const c=cr.find(x=>x.name.toLowerCase().includes(q) || x.res.toLowerCase()===q); if(c) out.push({a, cre:c}); }
    return out;
  }
  function drawList(){
    const el=box && box.querySelector('#crList'); if(!el) return;
    const M=matches();
    el.innerHTML=M.map(({a,cre})=>{ const cr=G.cre.get(a.idn)||[], names=[...new Set(cr.map(x=>x.name).filter(Boolean))];
      return `<div class="cr-row${S.a===a?' on':''}" data-crid="${a.id}" data-crcre="${cre? esc(cre.res) : ''}" title="${esc((a.sym||a.name)+' · 0x'+a.id+' · '+a.res)}">
        <span class="cr-th"></span><div class="cr-rt">
        <div><b>${esc(a.sym||a.name||'—')}</b> <span class="mono">0x${a.id}</span></div>
        <div class="cr-sub"><span class="mono">${esc(a.res)}</span> · ${esc(a.type)} · ${a.fc? T('colores del CRE','CRE colours') : T('paleta fija','fixed palette')}${a.np? ' · '+esc(a.np) : ''}</div>
        ${cre? `<div class="cr-sub">👤 ${esc(cre.name)} (${esc(cre.res)})</div>` : names.length? `<div class="cr-sub">${esc(names.slice(0,3).join(', '))}${names.length>3?'…':''}</div>` : ''}</div></div>`; }).join('')
      + (!M.length? `<div class="iex-hint">${T('Nada con ese nombre','Nothing by that name')}</div>` : '');
    const cnt=box.querySelector('#crCount'); if(cnt) cnt.textContent=`${M.length} / ${G.anims.length}`;
    el.scrollTop=S.listTop||0; el.onscroll=()=>{ S.listTop=el.scrollTop; };
    // pictures as the rows come into view
    thGen++; thQ.length=0; const g=thGen;
    const io=new IntersectionObserver(ents=>{ for(const e of ents){ if(!e.isIntersecting) continue; io.unobserve(e.target);
        const row=e.target, a=G.anims.find(x=>x.id===row.dataset.crid); if(!a) continue;
        const th=row.querySelector('.cr-th'); if(TH.has(a.id)){ putThumb(th, TH.get(a.id)); continue; }
        thQ.push({g, a, done:cv=>putThumb(th,cv)}); }
      thPump(); }, {root:el, rootMargin:'120px'});
    el.querySelectorAll('.cr-row').forEach(r=>io.observe(r));
    el.querySelectorAll('[data-crid]').forEach(r=>r.onclick=()=>{ const a=G.anims.find(x=>x.id===r.dataset.crid); const c=r.dataset.crcre? (G.cre.get(a.idn)||[]).find(x=>x.res===r.dataset.crcre) : null; choose(a, c); });
  }
  function draw(){
    if(!box) return;
    const a=S.a, A=S.A, v=V();
    box.innerHTML=`<h2 style="margin:0 0 12px"><img class="bgi inl" src="assets/icons/crerecolor.png" alt="">${T('Recolorear criatura','Recolour a creature')}</h2>
    <div class="iex cr">
      <div class="cr-left">
        <input class="iex-in" id="crQ" type="search" placeholder="${T('Filtrar (opcional): Elminster, slime, MSLI…','Filter (optional): Elminster, slime, MSLI…')}" value="${esc(S.q)}" spellcheck="false">
        <div class="cr-cre"><span id="crCount"></span> · <span id="crCre">${G.creDone? T(`${[...G.cre.values()].reduce((s,x)=>s+x.length,0)} criaturas leídas`,`${[...G.cre.values()].reduce((s,x)=>s+x.length,0)} creatures read`) : T('Leyendo criaturas…','Reading creatures…')}</span></div>
        <div class="cr-list" id="crList"></div>
      </div>
      <div class="cr-mid">
        ${!a? `<div class="iex-hint">${T('Elige a la izquierda la animación (o la criatura) que quieres recolorear.','Pick on the left the animation (or creature) to recolour.')}</div>`
        : !A? `<div class="iex-hint">⏳ ${T('Leyendo','Reading')} ${esc(a.sym||a.res)}… <span id="crLoad"></span></div>`
        : `<div class="cr-title"><b>${esc(a.sym||a.name)}</b> <span class="mono">0x${a.id} · ${esc(a.res)} · ${esc(a.type)}</span>${S.cre? ` · 👤 ${esc(S.cre.name)}` : ''}</div>
          <div class="cr-views"><div class="cb-view"><div class="cr-cap">${T('Original','Original')}</div><canvas id="crOrig" width="260" height="260"></canvas></div>
            <div class="cb-view"><div class="cr-cap">${esc(v? v.sym : '')}</div><canvas id="crNew" width="260" height="260" title="${esc(T('Haz clic en un color para elegir su grupo','Click a colour to pick its group'))}"></canvas></div></div>
          <div class="cb-viewbar"><button class="iex-btn" id="crPlay">${S.play?'⏸':'▶'}</button>
            <select class="iex-in" id="crFile">${A.files.map((B,i)=>`<option value="${i}" ${i===S.file?'selected':''}>${esc(B.name)}</option>`).join('')}</select>
            <label>${T('Ciclo','Cycle')} <input class="iex-in num" type="number" id="crCyc" min="0" max="${Math.max(0,A.files[S.file].cycles.length-1)}" value="${S.cyc}"></label>
            <label>×<select class="iex-in" id="crZoom">${[1,2,3].map(z=>`<option ${z===S.zoom?'selected':''}>${z}</option>`).join('')}</select></label>
            <span class="cb-note">${A.files.length} BAM${A.miss.length? ' · '+T('faltan','missing')+' '+A.miss.length : ''}</span></div>
          <div class="iex-card plain"><div class="iex-lab">${T('Variaciones','Variations')}</div>
            <div class="cr-vars">${S.v.map((x,i)=>`<button class="iex-btn ${i===S.cur?'on':''}" data-crv="${i}">${esc(x.name)}</button>`).join('')}
              <button class="iex-btn" id="crAddV" title="${esc(T('Nueva variación (copia de la actual)','New variation (copy of the current one)'))}">＋</button>
              ${S.v.length>1? `<button class="iex-btn" id="crDelV" title="${esc(T('Quitar esta variación','Remove this variation'))}">🗑</button>` : ''}</div>
            <div class="cr-grid2">
              <label>${T('Nombre','Name')}</label><input class="iex-in mono" id="crVName" maxlength="12" value="${esc(v.name)}">
              <label>${T('Símbolo ANIMATE.IDS','ANIMATE.IDS symbol')}</label><input class="iex-in mono" id="crVSym" maxlength="32" value="${esc(v.sym)}">
              ${methodOf()==='pal'? `<label>${T('Paleta (BMP)','Palette (BMP)')}</label><input class="iex-in mono" id="crVPal" maxlength="8" value="${esc(v.pal)}">`
                : `<label>${T('Recurso de las BAM','BAM resource')}</label><input class="iex-in mono" id="crVRes" maxlength="${a.res.length}" value="${esc(v.res)}">`}
            </div></div>`}
      </div>
      <div class="cr-right">${a && A? editor() + exportCard() : ''}</div>
    </div>`;
    const q=s=>box.querySelector(s), on=(s,ev,fn)=>{ const el=q(s); if(el) el[ev]=fn; };
    let qt=0; on('#crQ','oninput',e=>{ S.q=e.target.value; S.listTop=0; clearTimeout(qt); qt=setTimeout(drawList,120); });
    drawList();
    if(!a || !A){ return; }
    on('#crPlay','onclick',()=>{ S.play=!S.play; draw(); });
    on('#crFile','onchange',e=>{ S.file=+e.target.value; S.cyc=0; S.tick=0; draw(); });
    on('#crCyc','oninput',e=>{ S.cyc=clamp(+e.target.value|0,0,A.files[S.file].cycles.length-1); S.tick=0; paint(); });
    on('#crZoom','onchange',e=>{ S.zoom=+e.target.value; paint(); });
    box.querySelectorAll('[data-crv]').forEach(b=>b.onclick=()=>{ S.cur=+b.dataset.crv; draw(); });
    on('#crAddV','onclick',()=>{ S.v.push(newVar(V())); S.cur=S.v.length-1; draw(); });
    on('#crDelV','onclick',()=>{ S.v.splice(S.cur,1); S.cur=Math.max(0,S.cur-1); draw(); });
    const upName=(id,fn)=>on(id,'onchange',e=>{ fn(e.target.value); draw(); });
    upName('#crVName',x=>{ v.name=String(x).toUpperCase().replace(/[^A-Z0-9_]+/g,'').slice(0,12)||v.name; });
    upName('#crVSym',x=>{ v.sym=String(x).toUpperCase().replace(/[^A-Z0-9_]+/g,'_').slice(0,32)||v.sym; });
    upName('#crVPal',x=>{ const n=String(x).toUpperCase().replace(/[^A-Z0-9_#]+/g,'').slice(0,8); if(n) v.pal=n; });
    upName('#crVRes',x=>{ const n=String(x).toUpperCase().replace(/[^A-Z0-9_#]+/g,'').slice(0,a.res.length); if(n.length===a.res.length) v.res=n; else toast(T(`⚠ El recurso tiene que tener ${a.res.length} letras, como ${a.res}`,`⚠ The resource needs ${a.res.length} letters, as ${a.res}`),true); });
    on('#crNew','onclick',e=>pickAt(e));
    wireEditor(); wireExport(); paint();
  }
  // the colour editor: groups (fixed palette) or the 7 CRE gradients (false colour)
  function rowCtl(t, key){
    return `<div class="cr-ctl">
      <label title="${esc(T('Teñir de este color (mantiene luces y sombras)','Tint with this colour (keeps light and shade)'))}"><input type="color" data-crk="${key}" data-crf="tint" value="${esc(t.tint||'#808080')}"><input type="range" min="0" max="100" value="${t.amt}" data-crk="${key}" data-crf="amt"><span>${T('Teñir','Tint')} ${t.amt}%</span></label>
      <label><input type="range" min="-180" max="180" value="${t.hue}" data-crk="${key}" data-crf="hue"><span>${T('Tono','Hue')} ${t.hue>0?'+':''}${t.hue}°</span></label>
      <label><input type="range" min="-100" max="100" value="${t.sat}" data-crk="${key}" data-crf="sat"><span>${T('Saturación','Saturation')} ${t.sat>0?'+':''}${t.sat}</span></label>
      <label><input type="range" min="-100" max="100" value="${t.bri}" data-crk="${key}" data-crf="bri"><span>${T('Brillo','Brightness')} ${t.bri>0?'+':''}${t.bri}</span></label></div>`;
  }
  function editor(){
    const a=S.a, v=V();
    const pre=`<div class="cr-pre">${PRESETS.map(p=>`<button class="cb-sw" style="background:${p[2]}" title="${esc(en()?p[1]:p[0])}" data-crpre="${p[2]}"></button>`).join('')}</div>`;
    if(a.fc){
      if(!S.rows) return `<div class="iex-hint warn">${T('No encuentro RANGES12.BMP en el juego: sin él no puedo mostrar los colores del CRE.','RANGES12.BMP is not in the game: without it the CRE colours cannot be shown.')}</div>`;
      return `<div class="iex-card plain"><div class="iex-lab">${T('Colores (como los 7 del CRE)','Colours (as the CRE\'s 7)')}</div>
        <div class="iex-hint">${T('Esta animación toma sus colores del CRE. Elige los 7: la animación nueva los lleva fijos.','This animation takes its colours from the CRE. Pick the 7: the new animation keeps them fixed.')}</div>
        ${RANGES.map((R,r)=>`<div class="cr-grad${S.sel===r?' on':''}" data-crsel="${r}"><span>${en()?R[1]:R[0]}</span>
          <input class="iex-in num" type="number" min="0" max="${S.rows.length-1}" value="${v.grads[r]}" data-crgrad="${r}">
          <span class="cr-strip">${S.rows[clamp(v.grads[r],0,S.rows.length-1)].map(c=>`<i style="background:${rgb2hex(c)}"></i>`).join('')}</span></div>`).join('')}
        <div class="cr-gpick">${S.rows.map((row,i)=>`<button class="cr-gsw" title="${i}" data-crgp="${i}" style="background:linear-gradient(90deg,${rgb2hex(row[2])},${rgb2hex(row[6])},${rgb2hex(row[10])})"></button>`).join('')}</div>
        </div>
        <div class="iex-card plain"><div class="iex-lab">${T('Toda la criatura','The whole creature')}</div>${rowCtl(v.all,'all')}</div>`;
    }
    const gs=S.grp.list;
    return `<div class="iex-card plain"><div class="iex-lab cr-lab">${T('Grupos de colores','Colour groups')}
        <select class="iex-in cr-k" id="crK" title="${esc(T('Cuántos grupos','How many groups'))}">${[3,4,5,6,7,8,10,12].map(k=>`<option ${k===S.K?'selected':''}>${k}</option>`).join('')}</select></div>
      <div class="iex-hint">${T('Haz clic en un grupo (o en la criatura) y cámbialo. Los colores rápidos tiñen el grupo elegido.','Click a group (or the creature) and change it. The quick colours tint the chosen group.')}</div>
      ${pre}
      ${gs.map((g,i)=>`<div class="cr-group${S.sel===i?' on':''}" data-crsel="${i}">
        <div class="cr-ghead"><span class="cr-strip">${g.cols.slice(0,14).map(e=>`<i style="background:${rgb2hex(e.c)}"></i>`).join('')}</span><span class="cr-pct">${Math.max(1,Math.round(g.share*100))}%</span>
          ${isNeutral(v.groups[i])? '' : `<span class="cr-arrow">→</span><span class="cr-strip">${g.cols.slice(0,8).map(e=>`<i style="background:${rgb2hex(xf(xf(e.c,v.groups[i],g.meanL),v.all,g.meanL))}"></i>`).join('')}</span><button class="iex-btn mini" data-crreset="${i}" title="${esc(T('Dejarlo como estaba','Leave it as it was'))}">↺</button>`}</div>
        ${S.sel===i? rowCtl(v.groups[i], i) : ''}</div>`).join('')}
      </div>
      <div class="iex-card plain"><div class="iex-lab">${T('Toda la criatura','The whole creature')}</div>${rowCtl(v.all,'all')}</div>`;
  }
  function wireEditor(){
    const v=V(), a=S.a;
    box.querySelectorAll('[data-crsel]').forEach(r=>r.onclick=e=>{ if(e.target.closest('input,button,select')) return; S.sel=+r.dataset.crsel; draw(); });
    box.querySelectorAll('[data-crk]').forEach(el=>{ const ev= el.type==='color'? 'oninput' : 'oninput';
      el[ev]=()=>{ const k=el.dataset.crk, f=el.dataset.crf, t= k==='all'? v.all : v.groups[+k];
        if(f==='tint'){ t.tint=el.value; if(!t.amt) t.amt=100; } else t[f]=+el.value;
        const lab=el.parentElement.querySelector('span'); if(lab && f!=='tint') lab.textContent= f==='amt'? `${T('Teñir','Tint')} ${t.amt}%` : f==='hue'? `${T('Tono','Hue')} ${t.hue>0?'+':''}${t.hue}°` : f==='sat'? `${T('Saturación','Saturation')} ${t.sat>0?'+':''}${t.sat}` : `${T('Brillo','Brightness')} ${t.bri>0?'+':''}${t.bri}`;
        paint(); };
      el.onchange=()=>draw(); });
    box.querySelectorAll('[data-crpre]').forEach(b=>b.onclick=()=>{ const t=v.groups[S.sel]; if(!t) return; t.tint=b.dataset.crpre; t.amt=100; draw(); });
    box.querySelectorAll('[data-crreset]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); v.groups[+b.dataset.crreset]=NEUTRAL(); draw(); });
    const k=box.querySelector('#crK'); if(k) k.onchange=()=>regroup(+k.value);
    box.querySelectorAll('[data-crgrad]').forEach(el=>el.onchange=()=>{ v.grads[+el.dataset.crgrad]=clamp(+el.value|0,0,S.rows.length-1); draw(); });
    box.querySelectorAll('[data-crgp]').forEach(b=>b.onclick=()=>{ if(!v.grads) return; v.grads[S.sel]=+b.dataset.crgp; draw(); });
  }
  function exportCard(){
    const A=S.A, m=methodOf(), canPal=A.samePal;
    return `<div class="iex-card plain"><div class="iex-lab">${T('Exportar','Export')} (${S.v.length} ${S.v.length===1? T('variación','variation') : T('variaciones','variations')})</div>
      <div class="cr-grid2">
        <label>${T('Instalación','Install')}</label><select class="iex-in" id="crMode">
          <option value="mod" ${S.mode==='mod'?'selected':''}>${T('Mod WeiDU: ranura libre al instalar (como Test Your Mettle!)','WeiDU mod: free slot on install (as Test Your Mettle!)')}</option>
          <option value="ovr" ${S.mode==='ovr'?'selected':''}>${T('Override directo: ID fijo, para probar ya','Plain override: fixed ID, to try it now')}</option></select>
        <label>${T('Colores en','Colours in')}</label><select class="iex-in" id="crMethod">
          <option value="auto" ${S.method==='auto'?'selected':''}>${T('Automático','Automatic')} (${m==='pal'? T('paleta nueva','new palette') : T('BAM nuevos','new BAMs')})</option>
          <option value="pal" ${S.method==='pal'?'selected':''} ${canPal?'':'disabled'}>${T('Paleta nueva (BAM originales + BMP, ligero)','New palette (original BAMs + BMP, light)')}</option>
          <option value="bam" ${S.method==='bam'?'selected':''}>${T('BAM nuevos (copia recoloreada, siempre funciona)','New BAMs (recoloured copy, always works)')}</option></select>
        <label>${T('Carpeta del mod','Mod folder')}</label><input class="iex-in mono" id="crFolder" value="${esc(baseOf())}" spellcheck="false">
      </div>
      ${m==='bam'? `<label class="iex-check"><input type="checkbox" id="crBamc" ${S.bamc?'checked':''}> ${T('Comprimir BAM (BAMC)','Compress BAM (BAMC)')}</label>` : ''}
      ${m==='pal' && !PAL_OK.has(S.a.type)? `<div class="iex-hint warn">${T(`El juego no usa paletas nuevas con el tipo ${S.a.type}: si no se ve bien, usa «BAM nuevos».`,`The game does not use new palettes with type ${S.a.type}: if it looks wrong, use «New BAMs».`)}</div>` : ''}
      <div class="iex-btns">${typeof window.showDirectoryPicker==='function'? `<button class="iex-btn" id="crDir">📁 ${S.dirHandle? T('Guardar en','Save in')+' «'+esc(S.dirHandle.name)+'»' : T('Elegir carpeta…','Choose folder…')}</button>` : ''}
        <button class="iex-btn big" id="crZip">⬇ ${T('Descargar ZIP','Download ZIP')}</button></div>
      <div id="crOut"></div></div>`;
  }
  function wireExport(){
    const q=s=>box.querySelector(s);
    if(q('#crMode')) q('#crMode').onchange=e=>{ S.mode=e.target.value; draw(); };
    if(q('#crMethod')) q('#crMethod').onchange=e=>{ S.method=e.target.value; draw(); };
    if(q('#crFolder')) q('#crFolder').onchange=e=>{ S.folder=String(e.target.value).toLowerCase().replace(/[^a-z0-9_]+/g,'_').slice(0,40); draw(); };
    if(q('#crBamc')) q('#crBamc').onchange=e=>{ S.bamc=e.target.checked; };
    if(q('#crZip')) q('#crZip').onclick=()=>save(false);
    if(q('#crDir')) q('#crDir').onclick=async()=>{ if(!S.dirHandle){ try{ S.dirHandle=await window.showDirectoryPicker({id:'gf-recolor', mode:'readwrite'}); }catch(_e){ return; } } save(true); };
  }

  /* ---------------------------------------------------------------- preview */
  const shown={orig:null, now:null};
  function frameAt(){
    const B=S.A.files[S.file], cyc=B.cycles[Math.min(S.cyc,B.cycles.length-1)]||B.cycles[0]; if(!cyc || !cyc.n) return null;
    const fi=cyc.list[S.tick%cyc.n]; return {B, fi, f:B.frames[fi], ix:decode(B,fi)};
  }
  function drawFrame(cv, F, P){
    const x=cv.getContext('2d'); x.clearRect(0,0,cv.width,cv.height); if(!F || !F.ix) return null;
    const {f,ix,B}=F, im=new ImageData(f.w,f.h), D=im.data;
    for(let j=0;j<ix.length;j++){ const v=ix[j]; if(v===0 || v===B.ck) continue; const c=P[v];
      if(v===1 && B.keep[1]){ D[j*4+3]=110; continue; }
      if(c[0]===0 && c[1]===255 && c[2]===0) continue;
      D[j*4]=c[0]; D[j*4+1]=c[1]; D[j*4+2]=c[2]; D[j*4+3]=255; }
    const tmp=document.createElement('canvas'); tmp.width=f.w; tmp.height=f.h; tmp.getContext('2d').putImageData(im,0,0);
    const z=S.zoom, ox=cv.width/2, oy=cv.height*0.72;
    x.imageSmoothingEnabled=false; x.drawImage(tmp, ox-f.cx*z, oy-f.cy*z, f.w*z, f.h*z);
    x.fillStyle='rgba(255,210,122,.6)'; x.fillRect(ox-2,oy-1,5,3);
    return {ox, oy, z, f, ix};
  }
  function paint(){
    if(!box || !S.A) return; const o=box.querySelector('#crOrig'), n=box.querySelector('#crNew'); if(!o || !n) return;
    const F=frameAt(); if(!F) return;
    // the original as the game shows it: a recolourable one with the CRE's colours
    const P0= S.a.fc && S.rows && S.grads0? palFor(F.B, {grads:S.grads0, all:NEUTRAL()}) : F.B.pal;
    shown.orig=drawFrame(o, F, P0); shown.now=drawFrame(n, F, palFor(F.B, V()));
  }
  // a click on the new picture picks the group of that colour
  function pickAt(e){
    const s=shown.now, F=frameAt(); if(!s || !F || S.a.fc) return;
    const r=e.target.getBoundingClientRect(), px=(e.clientX-r.left)*e.target.width/r.width, py=(e.clientY-r.top)*e.target.height/r.height;
    const fx=Math.floor((px-(s.ox-s.f.cx*s.z))/s.z), fy=Math.floor((py-(s.oy-s.f.cy*s.z))/s.z); if(fx<0||fy<0||fx>=s.f.w||fy>=s.f.h) return;
    const v=s.ix[fy*s.f.w+fx]; if(F.B.keep[v]) return;
    S.sel=S.grp.groupOf(F.B.pal[v]); draw();
  }

  return { open, scan, scanCre, load, choose, groups, xf, palFor, build, iniFor, freeIds, slots, gradPalette, methodOf, save,
    get S(){ return S; }, get G(){ return G; }, PRESETS, NEUTRAL };
})();
{ const b=document.getElementById('btnCreRecolor'); if(b) b.onclick=()=>CRECOL.open(); }
