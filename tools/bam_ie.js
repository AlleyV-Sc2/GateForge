"use strict";
/* ============================================================ MDL16 → BAM (Infinity Engine)
   BAM V1 format replicated from DLTCEP's code (bam.cpp):
   · Header 24B: 'BAM V1  ' + u16 frames + u8 cycles + u8 transparentIndex + u32 framesOfs + u32 paletteOfs + u32 fltOfs
   · FrameEntry 12B: u16 w, u16 h, s16 cx, s16 cy, u32 dataOfs — bit31=1 → RAW, bit31=0 → RLE
   · RLE: [transparentIndex][count-1], runs capped at 256 (DLTCEP's RLECompression)
   · Cycle 4B: u16 frameCount + u16 first index into the FLT (u16 per entry)
   · Palette 256×4 on disk as B,G,R,A (RGB(GetBValue..) in bam.cpp:437 confirms the swap).
     Index 0 = transparent (green 0,255,0). In EE mode the 4th byte carries real alpha. */
const BAMIE = {
  // --- RGBA quantization → 256 palette (index 0 reserved for transparency) ---
  // eeAlpha: keeps per-color alpha (EE honors it; DLTCEP ignores it). Otherwise: threshold 128.
  // R = palette slots kept before the colours: 1 (index 0 transparent) or 2 (creatures: index 1 is
  // the engine's shadow colour, drawn as a see-through dark stain; real BG creature BAMs keep it black)
  quantize(frames, eeAlpha, R){
    R=R||1;
    const counts=new Map();                        // u32 key r<<24|g<<16|b<<8|a
    for(const f of frames){ const p=f.rgba;
      for(let i=0;i<p.length;i+=4){
        let a=p[i+3];
        if(!eeAlpha) a = a>=128 ? 255 : 0;
        if(a===0) continue;                        // transparent → index 0
        const k=((p[i]<<24)|(p[i+1]<<16)|(p[i+2]<<8)|a)>>>0;
        counts.set(k,(counts.get(k)||0)+1);
      }
    }
    let entries=[...counts.entries()].map(([k,n])=>({r:(k>>>24)&255,g:(k>>>16)&255,b:(k>>>8)&255,a:k&255,n,k}));
    const colorIdx=new Map();                      // exact key → palette index
    let pal=[];
    const MAXC=256-R;
    if(entries.length<=MAXC){
      entries.sort((x,y)=>y.n-x.n);
      pal=entries.map(e=>({r:e.r,g:e.g,b:e.b,a:e.a}));
      entries.forEach((e,i)=>colorIdx.set(e.k,i+R));
    }else{
      // median cut in RGBA: always split the box with most pixels along its widest channel
      const boxes=[entries];
      const range=(box,ch)=>{ let lo=255,hi=0; for(const e of box){ const v=e[ch]; if(v<lo)lo=v; if(v>hi)hi=v; } return hi-lo; };
      while(boxes.length<MAXC){
        let bi=-1,best=-1;
        for(let i=0;i<boxes.length;i++){ if(boxes[i].length<2) continue;
          let n=0; for(const e of boxes[i]) n+=e.n; if(n>best){best=n;bi=i;} }
        if(bi<0) break;
        const box=boxes[bi];
        let ch='r',w=-1; for(const c of ['r','g','b','a']){ const rr=range(box,c); if(rr>w){w=rr;ch=c;} }
        box.sort((x,y)=>x[ch]-y[ch]);
        let tot=0; for(const e of box) tot+=e.n;
        let acc=0,cut=1;
        for(let i=0;i<box.length-1;i++){ acc+=box[i].n; if(acc*2>=tot){ cut=i+1; break; } }
        boxes.splice(bi,1,box.slice(0,cut),box.slice(cut));
      }
      boxes.forEach((box,i)=>{
        let r=0,g=0,b=0,a=0,n=0;
        for(const e of box){ r+=e.r*e.n; g+=e.g*e.n; b+=e.b*e.n; a+=e.a*e.n; n+=e.n; }
        pal.push({r:Math.round(r/n),g:Math.round(g/n),b:Math.round(b/n),a:Math.round(a/n)});
        for(const e of box) colorIdx.set(e.k,i+R);
      });
    }
    const palette=new Uint8Array(1024);            // disk: B,G,R,A · [0]=transparent green α0
    palette[0]=0x00; palette[1]=0xFF; palette[2]=0x00; palette[3]=0x00;
    pal.forEach((c,i)=>{ const o=(i+R)*4; palette[o]=c.b; palette[o+1]=c.g; palette[o+2]=c.r; palette[o+3]=eeAlpha?c.a:0; });
    const mapFrame=f=>{ const p=f.rgba, out=new Uint8Array(f.w*f.h), sh=R>1? f.shadow : null;
      for(let i=0,j=0;i<p.length;i+=4,j++){
        let a=p[i+3]; if(!eeAlpha) a=a>=128?255:0;
        if(a===0){ out[j]= sh && sh[j] ? 1 : 0; continue; }
        out[j]=colorIdx.get(((p[i]<<24)|(p[i+1]<<16)|(p[i+2]<<8)|a)>>>0);
      }
      return out; };
    return {palette, mapFrame, colors:pal.length+R};
  },
  // --- RLE identical to INF_BAM_FRAMEDATA::RLECompression (transparent runs capped at 256) ---
  rle(idx, transIdx=0){
    const out=[]; let i=0;
    while(i<idx.length){
      if(idx[i]===transIdx){
        let n=0; while(i<idx.length && idx[i]===transIdx && n<256){ n++; i++; }
        out.push(transIdx, n-1);
      } else out.push(idx[i++]);
    }
    return new Uint8Array(out);
  },
  // --- BAM V1 assembly (order: header · frames · cycles · palette · FLT · data) ---
  // opts.cycles = [[frame index, …], …] (default: one cycle with every frame);
  // opts.shadow = keep palette index 1 for the creature shadow (frames carry a .shadow mask)
  // opts.palette = a fixed palette (1024 bytes B,G,R,A) for frames that already carry .idx (BG false-colour
  // creatures: tools/pst_creature.js) — no quantization then
  write(frames, opts){
    opts=opts||{};
    const q= opts.palette ? {palette:opts.palette, mapFrame:f=> f.idx || new Uint8Array(f.w*f.h), colors:256}
      : this.quantize(frames, !!opts.eeAlpha, opts.shadow?2:1);
    const N=frames.length, cyc=opts.cycles||[frames.map((_,i)=>i)], NC=cyc.length, FL=cyc.reduce((n,c)=>n+c.length,0);
    if(NC>255) throw new Error('BAM: más de 255 ciclos');
    const packed=frames.map(f=>{
      const idx=q.mapFrame(f);
      const r=this.rle(idx,0);
      return r.length<idx.length ? {data:r, rle:true} : {data:idx, rle:false};
    });
    const HDR=24, FRAMES=N*12, CYCLES=NC*4, PAL=1024, FLT=FL*2;
    let size=HDR+FRAMES+CYCLES+PAL+FLT; const ofsData=[];
    for(const p of packed){ ofsData.push(size); size+=p.data.length; }
    const buf=new Uint8Array(size); const dv=new DataView(buf.buffer);
    const S='BAM V1  '; for(let i=0;i<8;i++) buf[i]=S.charCodeAt(i);
    dv.setUint16(8,N,true); buf[10]=NC; buf[11]=0;                    // cycles · transparent index 0
    dv.setUint32(12,HDR,true);                                        // frame entries offset
    dv.setUint32(16,HDR+FRAMES+CYCLES,true);                          // palette offset
    dv.setUint32(20,HDR+FRAMES+CYCLES+PAL,true);                      // FLT offset
    frames.forEach((f,i)=>{ const o=HDR+i*12;
      dv.setUint16(o,f.w,true); dv.setUint16(o+2,f.h,true);
      const cl=v=>Math.max(-32768,Math.min(32767,Math.round(v)));
      dv.setInt16(o+4,cl(f.cx),true); dv.setInt16(o+6,cl(f.cy),true);
      dv.setUint32(o+8,(ofsData[i] | (packed[i].rle?0:0x80000000))>>>0,true);
    });
    const oc=HDR+FRAMES, of=HDR+FRAMES+CYCLES+PAL; let k=0;
    cyc.forEach((c,ci)=>{ dv.setUint16(oc+ci*4,c.length,true); dv.setUint16(oc+ci*4+2,k,true); for(const fi of c) dv.setUint16(of+(k++)*2,fi,true); });
    buf.set(q.palette, HDR+FRAMES+CYCLES);
    packed.forEach((p,i)=>buf.set(p.data, ofsData[i]));
    return {bytes:buf, colors:q.colors, rleFrames:packed.filter(p=>p.rle).length};
  }
};

// ============================== frame construction from an MDL16 ==============================
// The animation of the model's default state, each frame drawn like the game draws it: the state
// plus every part chained to it (and its shadow when «mergeShadows»), in their real places.
// All frames share one anchor: the entity position (hotspot) → coherent cx/cy in the BAM.
function bamBuildFrames(d, mergeShadows){
  const C=mdlComposeBytes(d, null, {shadows:!!mergeShadows});
  if(!C || !C.frames.length) return null;
  const out=C.frames.map(f=>({w:f.w, h:f.h, originX:f.minX, originY:f.minY, canvas:f.canvas}));
  const anchor={x:0, y:0};                                            // hotspot
  return {frames:out, anchor, auto:{...anchor}, seq:C.seq, parts:C.parts};
}

// ============================== user interface ==============================
// A browser of the loaded Data folder (folders on the left, the models with their picture and how
// many pictures each animation has in the middle), the chosen model playing on the right with all
// its pictures in a strip, and then «Generate .BAM». A single file can still be dropped in.
const BAMUI=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const S={ key:null, name:'objeto', bytes:null, seqs:[], seq:null, fuse:true, ee:true, built:null, cur:0, play:true, tick:0,
    node:null, q:'', onlyAnim:true, counts:new Map(), gen:0, timer:null, fps:10 };
  const isModelInfo=i=> i && (i.mdl||i.frm16||i.seq16||/\.(mdl16|frm16|seq16)$/i.test(i.name||''));
  const modelFiles=node=> node.files.filter(fl=>isModelInfo(state.files.get(fl.key)));
  const countIn=node=>{ let n=modelFiles(node).length; for(const d of node.dirs.values()) n+=countIn(d); return n; };
  // pictures of the animation a model shows by default (what «Generate» exports unless another is chosen)
  async function countOf(key){
    if(S.counts.has(key)) return S.counts.get(key);
    let r={n:0, states:0};
    try{
      if(isMdlKey(key)){ const e=await ensureMdl(key);
        if(e && e.seqs && e.seqs.length){ const st=e.seqs.filter(q=>!q.isShadow && !q.editorOnly && q.frames.length); const i=MDLSEQ.pick(e.seqs,null);
          r={n: i>=0 ? seqRot0(e.seqs[i]).length : 0, states: st.length, max: Math.max(0,...st.map(q=>seqRot0(q).length))}; }
        else if(e) r={n:e.frames.filter(f=>!f.isShadow).length, states:1}; }
      else { const d=new Uint8Array(await state.files.get(key).file.arrayBuffer()); r={n:MDL.decodeAll(d).filter(f=>f.opaque>0 && !f.isShadow).length, states:1}; }
    }catch(_e){ r={n:0,states:0,bad:true}; }
    r.max=Math.max(r.max||0, r.n); S.counts.set(key,r); return r;
  }
  const animated=r=> r && (r.max||r.n)>1;
  const nModels=n=> n===1 ? T('1 modelo','1 model') : `${n} ${T('modelos','models')}`;

  // ---------- modal
  function open(key){
    let m=$('bamModal');
    if(!m){ m=document.createElement('div'); m.id='bamModal'; m.className='modal-bg';
      m.innerHTML=`<div class="modal bam-modal"><button class="modal-x" id="bamClose">✕</button><div class="bam-wrap" id="bamBody"></div></div>`;
      document.body.appendChild(m);
      const close=()=>{ m.classList.remove('show'); clearInterval(S.timer); S.timer=null; S.gen++; };
      m.querySelector('#bamClose').onclick=close; m.addEventListener('click',e=>{ if(e.target===m) close(); }); }
    m.classList.add('show');
    const pick= key && state.files.has(key);
    if(pick){ S.q=''; S.node=nodeOf(key)||S.node; S.key=key; }       // open on the model's own folder
    layout();
    if(pick){ fillTree(); fillGrid(); select(key); }
    else { fillTree(); fillGrid(); if(S.built) showModel(); }
    clearInterval(S.timer); S.timer=setInterval(()=>{ if(!S.play||!S.built||!m.classList.contains('show')) return; S.tick++; S.cur=S.tick%S.built.frames.length; paint(); markStrip(); }, 1000/Math.max(2,Math.min(30,S.fps)));
  }
  function nodeOf(key){ if(!state.tree) return null; const parts=key.split('\\'); let n=state.tree; for(let i=1;i<parts.length-1;i++){ n=n.dirs.get(parts[i]); if(!n) return null; } return n; }
  function layout(){
    const b=$('bamBody'), has=state.tree && countIn(state.tree)>0;
    b.innerHTML=`
      <div class="bam-head"><b><img class="bgi inl" src="assets/icons/bam.png" alt="">MDL16 → BAM (Infinity Engine)</b>
        <label class="bam-chk"><input type="checkbox" id="bamOnlyAnim" ${S.onlyAnim?'checked':''}> ${T('Solo animados','Animated only')}</label>
        <input id="bamSearch" placeholder="${T('Buscar modelo…','Search model…')}" value="${esc(S.q)}" ${has?'':'disabled'}></div>
      <div class="bam-cols">
        <div class="bam-tree" id="bamTree"></div>
        <div class="bam-gridwrap"><div class="bam-where" id="bamWhere"></div><div class="bam-grid" id="bamGrid"></div></div>
        <div class="bam-side" id="bamSide"></div>
      </div>`;
    $('bamOnlyAnim').onchange=e=>{ S.onlyAnim=e.target.checked; fillGrid(); };
    $('bamSearch').oninput=e=>{ S.q=e.target.value; fillGrid(); };
    showModel();
  }
  // ---------- folders
  function fillTree(){
    const host=$('bamTree'); if(!host) return; host.innerHTML='';
    if(!state.tree || countIn(state.tree)===0){
      host.innerHTML=`<div class="bam-empty">${T('Carga la carpeta Data de Lionheart para ver aquí todos sus modelos.','Load the Lionheart Data folder to see all its models here.')}<br><br>
        <button class="iex-btn" id="bamLoadData">📂 ${T('Cargar carpeta Data','Load Data folder')}</button><br><br>${T('O suelta un .mdl16 suelto a la derecha.','Or drop a single .mdl16 on the right.')}</div>`;
      $('bamLoadData').onclick=()=>{ const fi=$('folderInput'); const once=()=>{ fi.removeEventListener('change',once); setTimeout(()=>{ if($('bamModal').classList.contains('show')){ S.node=state.tree; layout(); fillTree(); fillGrid(); } },300); }; fi.addEventListener('change',once); fi.click(); };
      return;
    }
    if(!S.node) S.node=state.tree;
    const row=(node,depth)=>{
      const n=countIn(node); if(!n) return;
      const kids=[...node.dirs.values()].filter(d=>countIn(d)>0).sort((a,b)=>a.name.localeCompare(b.name));
      const r=document.createElement('div'); r.className='bam-tf'+(S.node===node?' on':''); r.style.paddingLeft=(8+depth*14)+'px';
      r.innerHTML=`<span>📁 ${esc(depth?node.name:'Data')}</span><span class="vbadge">${n}</span>`;
      r.onclick=()=>{ S.node=node; S.q=''; const si=$('bamSearch'); if(si) si.value=''; fillTree(); fillGrid(); };
      host.appendChild(r);
      const openIt= depth===0 || isAncestor(node,S.node);
      if(openIt) for(const k of kids) row(k,depth+1);
    };
    row(state.tree,0);
  }
  function isAncestor(a,b){ if(!b) return false; const pa=a.path||'', pb=b.path||''; return pb===pa || pb.startsWith(pa+'\\'); }
  // ---------- models of the folder (or of the search)
  function fillGrid(){
    const grid=$('bamGrid'), where=$('bamWhere'); if(!grid) return; grid.innerHTML=''; const gen=++S.gen;
    if(!state.tree || countIn(state.tree)===0){ where.textContent=''; return; }
    let list;
    const q=S.q.trim().toLowerCase();
    if(q){ list=[]; const walk=n=>{ for(const fl of modelFiles(n)) if(fl.name.toLowerCase().includes(q)) list.push(fl); for(const d of n.dirs.values()) walk(d); }; walk(state.tree); }
    else list=modelFiles(S.node||state.tree);
    list.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    const cap=400, shown=list.slice(0,cap);
    const cards=new Map();
    // the folder's subfolders first, as in a file explorer
    if(!q) for(const d of [...(S.node||state.tree).dirs.values()].filter(d=>countIn(d)>0).sort((a,b)=>a.name.localeCompare(b.name))){
      const c=document.createElement('div'); c.className='bam-card bam-fold';
      c.innerHTML=`<div class="bam-ficon">📁</div><div class="bam-cn" title="${esc(d.name)}">${esc(d.name)}</div><div class="bam-cb">${nModels(countIn(d))}</div>`;
      c.onclick=()=>{ S.node=d; fillTree(); fillGrid(); }; grid.appendChild(c); }
    for(const fl of shown){
      const c=document.createElement('div'); c.className='bam-card'+(fl.key===S.key?' on':''); c.dataset.key=fl.key;
      const cv=document.createElement('canvas'); cv.width=108; cv.height=88; cv.className='thumb'; cv.dataset.key=fl.key; drawThumb(cv,fl.key);
      const nm=document.createElement('div'); nm.className='bam-cn'; nm.textContent=fl.name.replace(/\.(mdl16|frm16|seq16)$/i,''); nm.title=fl.name;
      const bd=document.createElement('div'); bd.className='bam-cb'; bd.textContent='…';
      c.append(cv,nm,bd); c.onclick=()=>select(fl.key); grid.appendChild(c); cards.set(fl.key,{c,bd});
      const r=S.counts.get(fl.key); if(r) badge(cards.get(fl.key),r);
    }
    const total=list.length;
    const upd=()=>{ if(gen!==S.gen) return; const vis=[...cards.values()].filter(x=>x.c.style.display!=='none').length, pend=shown.filter(fl=>!S.counts.has(fl.key)).length;
      where.innerHTML=(q? `🔎 «${esc(S.q)}»` : `📁 ${esc((S.node&&S.node!==state.tree)?S.node.path.replace(/\\/g,' / '):'Data')}`)
        + ` · ${nModels(vis)}${S.onlyAnim? ' '+(vis===1?T('animado','animated'):T('animados','animated')) : ''}${pend? ` · ${T('contando imágenes…','counting pictures…')} ${shown.length-pend}/${shown.length}`:''}${total>cap? ` · ${T('mostrando','showing')} ${cap} ${T('de','of')} ${total}`:''}`;
      if(!pend && !vis && !grid.querySelector('.bam-fold')) where.innerHTML+=`<div class="bam-empty">${S.onlyAnim? T('Aquí no hay modelos animados. Abre otra carpeta o desmarca «Solo animados».','No animated models here. Open another folder or untick «Animated only».') : T('Aquí no hay modelos.','No models here.')}</div>`; };
    for(const {c,bd} of cards.values()){ const r=S.counts.get(c.dataset.key); if(r) badge({c,bd},r); }
    upd();
    // count the pictures of every model shown, a few at a time
    const todo=shown.filter(fl=>!S.counts.has(fl.key)).map(fl=>fl.key); let k=0;
    const worker=async()=>{ while(k<todo.length && gen===S.gen){ const key=todo[k++]; const r=await countOf(key); if(gen!==S.gen) return; const x=cards.get(key); if(x) badge(x,r); upd(); } };
    for(let w=0;w<3;w++) worker();
  }
  function badge(x,r){
    x.bd.textContent= r.bad? '⚠' : (r.max>1? `▶ ${r.n>1?r.n:r.max} ${T('imágenes','pictures')}` : (r.n? `1 ${T('imagen','picture')}` : '—'));
    if(r.states>1) x.bd.textContent+=` · ${r.states} ${T('anim.','anim.')}`;
    x.bd.classList.toggle('anim', animated(r));
    x.c.style.display= S.onlyAnim && !animated(r) && x.c.dataset.key!==S.key ? 'none' : '';
  }
  // ---------- chosen model
  async function select(key){
    const info=state.files.get(key); if(!info) return;
    S.key=key; document.querySelectorAll('.bam-card').forEach(c=>c.classList.toggle('on',c.dataset.key===key));
    await loadBytes(new Uint8Array(await info.file.arrayBuffer()), info.name);
  }
  async function loadFile(file){ S.key=null; document.querySelectorAll('.bam-card.on').forEach(c=>c.classList.remove('on')); await loadBytes(new Uint8Array(await file.arrayBuffer()), file.name||'objeto'); }
  async function loadBytes(d, name){
    S.bytes=d; S.name=String(name).replace(/\.[^.]+$/,'');
    let seqs=[]; try{ seqs=MDLSEQ.parse(d, MDL.decodeAll(d)); }catch(_e){ seqs=[]; }
    S.seqs=seqs; const i=seqs.length? MDLSEQ.pick(seqs,null) : -1; S.seq= i>=0 ? seqs[i].name : null;
    S.res=S.name.toLowerCase().replace(/[^a-z0-9_#\-]/g,'').slice(0,8)||'anim';
    build(); showModel();
  }
  function build(){
    S.built=null; if(!S.bytes) return;
    const C=mdlComposeBytes(S.bytes, S.seq, {shadows:S.fuse});
    if(!C || !C.frames.length){ toast(T('Ese modelo no tiene imágenes','That model has no pictures'),true); return; }
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
    for(const f of C.frames){ x0=Math.min(x0,f.minX); y0=Math.min(y0,f.minY); x1=Math.max(x1,f.minX+f.w); y1=Math.max(y1,f.minY+f.h); }
    const q=S.seqs.find(z=>z.name===C.seq); S.fps= q && q.fps>0 && q.fps<60 ? q.fps : 10;
    S.built={ frames:C.frames.map(f=>({w:f.w,h:f.h,originX:f.minX,originY:f.minY,canvas:f.canvas})), seq:C.seq, parts:C.parts, U:{x0,y0,x1,y1}, anchor:{x:0,y:0} };
    S.cur=0; S.tick=0;
    if(S.timer){ clearInterval(S.timer); S.timer=setInterval(()=>{ const m=$('bamModal'); if(!S.play||!S.built||!m||!m.classList.contains('show')) return; S.tick++; S.cur=S.tick%S.built.frames.length; paint(); markStrip(); }, 1000/Math.max(2,Math.min(30,S.fps))); }
  }
  const states=()=>S.seqs.filter(q=>!q.isShadow && !q.editorOnly && q.frames.length);
  function showModel(){
    const side=$('bamSide'); if(!side) return;
    const B=S.built;
    side.innerHTML=`
      <div id="bamDrop" class="cb-drop bam-drop">${T('Suelta aquí un .mdl16 / .frm16 suelto — o haz clic','Drop a single .mdl16 / .frm16 here — or click')}<input type="file" id="bamFile" accept=".mdl16,.frm16,.seq16" style="display:none"></div>
      ${B? `<div class="bam-title"><b>${esc(S.name)}</b><span class="bam-count">${B.frames.length} ${B.frames.length===1?T('imagen','picture'):T('imágenes','pictures')}</span></div>
      ${states().length>1? `<div class="iex-row"><label>${T('Animación','Animation')}</label><div class="iex-val"><select class="iex-in" id="bamSeq">${states().map(q=>`<option value="${esc(q.name)}" ${q.name===B.seq?'selected':''}>${esc(q.name)} · ${seqRot0(q).length} ${T('imágenes','pictures')}${q.nRot>1?` · ${q.nRot} ${T('direcciones','directions')}`:''}</option>`).join('')}</select></div></div>`
        : `<div class="bam-sub">${T('Animación','Animation')}: «${esc(B.seq||'—')}»${B.parts&&B.parts.length>1?` · ${T('partes','parts')}: ${esc(B.parts.join(' + '))}`:''}</div>`}
      ${(()=>{ const q=S.seqs.find(z=>z.name===B.seq); return q && q.nRot>1 ? `<div class="iex-hint">${T(`Esta animación tiene ${q.nRot} direcciones: aquí sale solo la primera. Para criaturas usa 🐉 «Criatura → BAM (BG)».`,`This animation has ${q.nRot} directions: only the first one is used here. For creatures use 🐉 «Creature → BAM (BG)».`)}</div>` : ''; })()}
      <div class="bam-view"><canvas id="bamPrev" width="440" height="300"></canvas>
        <div class="bam-viewbar"><button class="iex-btn" id="bamPlay">${S.play?'⏸':'▶'}</button><button class="iex-btn" id="bamL">◀</button><span id="bamFr"></span><button class="iex-btn" id="bamR">▶</button><span class="cb-note">${T('clic en la vista = ancla','click the view = anchor')}</span></div></div>
      <div class="bam-strip" id="bamStrip">${B.frames.slice(0,240).map((f,i)=>`<canvas width="52" height="52" data-bamfr="${i}" title="${i+1}"></canvas>`).join('')}${B.frames.length>240?`<span class="cb-note">+${B.frames.length-240}</span>`:''}</div>
      <div class="iex-card plain">
        <div class="iex-flags">
          <label class="iex-check"><input type="checkbox" id="bamFuse" ${S.fuse?'checked':''}> ${T('Fusionar sombra en cada imagen','Merge the shadow into each picture')}</label>
          <label class="iex-check"><input type="checkbox" id="bamEE" ${S.ee?'checked':''}> ${T('Alfa en paleta (EE)','Palette alpha (EE)')}</label></div>
        <div class="iex-row"><label>${T('Ancla (0,0 del juego)','Anchor (game 0,0)')}</label><div class="iex-val iex-pt"><span>X</span><input class="iex-in num" type="number" id="bamCX" value="${B.anchor.x}"><span>Y</span><input class="iex-in num" type="number" id="bamCY" value="${B.anchor.y}"><button class="iex-btn" id="bamAuto">auto</button></div></div>
        <div class="iex-row"><label>${T('Recurso (máx. 8)','Resource (max 8)')}</label><div class="iex-val iex-pt"><input class="iex-in mono" id="bamRes" maxlength="8" value="${esc(S.res)}" spellcheck="false"><span class="cb-note">.bam</span></div></div>
      </div>
      <div class="iex-btns"><button class="iex-btn big" id="bamGo">💾 ${T('Generar .BAM','Generate .BAM')}</button></div>
      <div id="bamOut" class="iex-hint"></div>`
      : `<div class="bam-empty">${state.tree&&countIn(state.tree)? T('Elige un modelo de la lista para verlo aquí.','Pick a model from the list to see it here.') : ''}</div>`}`;
    const dz=$('bamDrop'), fi=$('bamFile');
    dz.onclick=e=>{ if(e.target!==fi) fi.click(); }; fi.onchange=e=>{ if(e.target.files[0]) loadFile(e.target.files[0]); };
    dz.ondragover=e=>{ e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave=()=>dz.classList.remove('over');
    dz.ondrop=e=>{ e.preventDefault(); dz.classList.remove('over'); if(e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); };
    if(!B) return;
    const sq=$('bamSeq'); if(sq) sq.onchange=e=>{ S.seq=e.target.value; build(); showModel(); };
    $('bamPlay').onclick=()=>{ S.play=!S.play; $('bamPlay').textContent=S.play?'⏸':'▶'; };
    const step=dl=>{ S.play=false; $('bamPlay').textContent='▶'; S.cur=(S.cur+dl+B.frames.length)%B.frames.length; S.tick=S.cur; paint(); markStrip(); };
    $('bamL').onclick=()=>step(-1); $('bamR').onclick=()=>step(1);
    $('bamFuse').onchange=e=>{ S.fuse=e.target.checked; const a=S.built.anchor; build(); S.built.anchor=a; showModel(); };
    $('bamEE').onchange=e=>{ S.ee=e.target.checked; };
    $('bamAuto').onclick=()=>{ S.built.anchor={x:0,y:0}; showModel(); };
    $('bamCX').onchange=e=>{ S.built.anchor.x=+e.target.value|0; paint(); };
    $('bamCY').onchange=e=>{ S.built.anchor.y=+e.target.value|0; paint(); };
    $('bamRes').onchange=e=>{ S.res=String(e.target.value).toLowerCase().replace(/[^a-z0-9_#\-]/g,'').slice(0,8)||'anim'; e.target.value=S.res; };
    $('bamPrev').onclick=e=>{ const pv=$('bamPrev'), r=pv.getBoundingClientRect(), k=pv.width/r.width, V=view();
      S.built.anchor={x:Math.round(((e.clientX-r.left)*k - V.ox)/V.z + B.U.x0), y:Math.round(((e.clientY-r.top)*k - V.oy)/V.z + B.U.y0)}; showModel(); };
    $('bamStrip').querySelectorAll('[data-bamfr]').forEach(cv=>{ const f=B.frames[+cv.dataset.bamfr], x=cv.getContext('2d'), k=Math.min(1,(cv.width-4)/f.w,(cv.height-4)/f.h);
      x.imageSmoothingEnabled=k<1; x.drawImage(f.canvas,(cv.width-f.w*k)/2,(cv.height-f.h*k)/2,f.w*k,f.h*k);
      cv.onclick=()=>{ S.play=false; $('bamPlay').textContent='▶'; S.cur=+cv.dataset.bamfr; S.tick=S.cur; paint(); markStrip(); }; });
    $('bamGo').onclick=generate;
    paint(); markStrip();
  }
  // all pictures share the view (union of their boxes), so the animation does not jump
  function view(){ const pv=$('bamPrev'), U=S.built.U, W=Math.max(1,U.x1-U.x0), H=Math.max(1,U.y1-U.y0);
    let z=Math.min((pv.width-20)/W,(pv.height-20)/H); z= z>=1 ? Math.min(4,Math.floor(z)) : z;
    return {z, ox:Math.round((pv.width-W*z)/2), oy:Math.round((pv.height-H*z)/2)}; }
  function paint(){
    const pv=$('bamPrev'); if(!pv||!S.built) return; const B=S.built, f=B.frames[S.cur], x=pv.getContext('2d'), V=view();
    x.clearRect(0,0,pv.width,pv.height);
    for(let y=0;y<pv.height;y+=12) for(let xx=0;xx<pv.width;xx+=12){ x.fillStyle=((xx/12+y/12)&1)?'#262b31':'#2d333a'; x.fillRect(xx,y,12,12); }
    x.imageSmoothingEnabled=V.z<1;
    x.drawImage(f.canvas, V.ox+(f.originX-B.U.x0)*V.z, V.oy+(f.originY-B.U.y0)*V.z, f.w*V.z, f.h*V.z);
    const ax=V.ox+(B.anchor.x-B.U.x0)*V.z, ay=V.oy+(B.anchor.y-B.U.y0)*V.z;
    x.strokeStyle='#ff5252'; x.lineWidth=2; x.beginPath(); x.moveTo(ax-9,ay); x.lineTo(ax+9,ay); x.moveTo(ax,ay-9); x.lineTo(ax,ay+9); x.stroke();
    const fr=$('bamFr'); if(fr) fr.textContent=`${S.cur+1}/${B.frames.length} · ${f.w}×${f.h}${V.z!==1?` · ×${+V.z.toFixed(2)}`:''}`;
  }
  function markStrip(){ const st=$('bamStrip'); if(!st) return; st.querySelectorAll('[data-bamfr]').forEach(cv=>cv.classList.toggle('on', +cv.dataset.bamfr===S.cur)); }
  function generate(){
    const B=S.built; if(!B) return;
    const frames=B.frames.map(f=>{ const c=f.canvas.getContext('2d').getImageData(0,0,f.w,f.h); return {w:f.w,h:f.h,rgba:c.data, cx:B.anchor.x-f.originX, cy:B.anchor.y-f.originY}; });
    const res=BAMIE.write(frames,{eeAlpha:S.ee});
    const name=(S.res||'anim').toLowerCase().slice(0,8);
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([res.bytes],{type:'application/octet-stream'}));
    a.download=name+'.bam'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    $('bamOut').textContent=`✅ ${name}.bam · ${frames.length} ${T('imágenes','pictures')} · ${res.colors} ${T('colores','colours')} · ${res.bytes.length} bytes`;
    toast(`💾 ${name}.bam`);
    return res;
  }
  return { open, select, loadFile, generate, get S(){ return S; } };
})();
// kept for the content viewer's «🎞️→BAM» and older code
function showBamTool(key){ BAMUI.open(key); }
function bamLoad(file){ return BAMUI.loadFile(file); }
$('btnBamTool').onclick=()=>BAMUI.open();
