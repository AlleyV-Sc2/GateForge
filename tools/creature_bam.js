"use strict";
/* ============================================================ CREATURE → BAM (BG1/BG2 EE, EET)
   Turns the animations of a Lionheart creature (.mdl16 with rotations, or plain .png frames)
   into an Infinity Engine creature animation of type 7000 «[monster] split_bams=1» — AlleyV's
   table, the same scheme «Test Your Mettle!» (Argent77) uses for its custom creatures, checked
   against its files, the game's split monsters (MAIR, MASG, MEAE, MFIE) and NearInfinity's decoder:
     · 13 BAMs <RES>G1, G11…G15 (54 cycles each) and <RES>G2, G21…G26 (63 cycles each);
     · every action = 9 cycles in a row, one per direction S, SSW, SW, WSW, W, WNW, NW, NNW, N
       (the engine mirrors them for the east side);
         G1  9-17 ready (combat stance) · G11 0-8 walk · G12 18-26 stand (idle) · G13 27-35 hit
         G14 27-35 hit + 36-44 die (also sleep / get up) + 45-53 dead · G15 45-53 dead (twitch)
         G2 0-8 attack · G21 9-17 attack 2 · G22 18-26 attack 3 · G23 27-35 attack 4 (ranged)
         G24 36-44 attack 5 (ranged 2) · G25 45-53 spell (prepare) · G26 54-62 cast;
     · cycles nobody uses are empty, as in Test Your Mettle!; BAMs zlib-compressed (BAMC) or not;
     · palette index 0 = transparent (green), index 1 = the creature's shadow (black: the engine
       draws it as a see-through stain), colours from 2;
     · two ways to install:
         mod  — Test Your Mettle!'s system: a «7xxx.ini» template + WeiDU snippet that claims a free
                «monster» slot when the mod is installed (FIND_FREE_ANIMATION_SLOT, Argent77's
                public-domain lib/a7#anim_slots.tph, shipped with it) and appends ANIMATE.IDS;
         override — loose files with a fixed <ID>.INI, to try it at once.
     · the INI carries the sounds (attack, damage, die, battle cry, selection, fall, steps).
   Frames are drawn like the game draws the model (sequence + chained parts), reduced to BG size
   with the same «Escala BG» used for maps; a missing action borrows the closest one.
   Planescape: Torment creatures come in as sources too (tools/pst_creature.js): their 5 / 9 directions,
   their INI values and sounds, and a BG2 EE palette — fixed colours, or BG's recolourable ranges
   (false_color=1) with the CRE colours that look like PST's. */
const CREBAM = (()=>{
  const en=()=>state.lang==='en', T=(es,e)=>en()? e : es;
  const ACTS=[
    {k:'stand', es:'Quieto',               en:'Stand',             at:[['G12',18]],  from:['ready','walk']},
    {k:'ready', es:'En guardia (combate)', en:'Ready (combat)',    at:[['G1',9]],   from:['stand']},
    {k:'walk',  es:'Andar',                en:'Walk',              at:[['G11',0]],  from:['stand']},
    {k:'hit',   es:'Recibe un golpe',      en:'Hit',               at:[['G13',27],['G14',27]], from:['stand']},
    {k:'die',   es:'Muere',                en:'Die',               at:[['G14',36]], from:['hit','stand']},
    {k:'dead',  es:'Muerto (tumbado)',     en:'Dead (lying)',      at:[['G15',45],['G14',45]], from:['die:last']},
    {k:'atk1',  es:'Ataque 1',             en:'Attack 1',          at:[['G2',0]],   from:['stand']},
    {k:'atk2',  es:'Ataque 2',             en:'Attack 2',          at:[['G21',9]],  from:['atk1']},
    {k:'atk3',  es:'Ataque 3',             en:'Attack 3',          at:[['G22',18]], from:['atk2']},
    {k:'shoot1',es:'Disparo 1 (ataque 4)', en:'Ranged 1 (attack 4)', at:[['G23',27]], from:['atk1']},
    {k:'shoot2',es:'Disparo 2 (ataque 5)', en:'Ranged 2 (attack 5)', at:[['G24',36]], from:['shoot1']},
    {k:'conj',  es:'Prepara hechizo',      en:'Spell prepare',     at:[['G25',45]], from:['cast','atk1']},
    {k:'cast',  es:'Lanza hechizo',        en:'Spell cast',        at:[['G26',54]], from:['conj','atk1']}];
  // INI sounds: [key, Spanish, English]; attack also fills attack_slash / attack_backslash / attack_jab
  const SOUNDS=[['attack','Ataque','Attack'],['damage','Recibe golpe','Damage'],['die','Muerte','Die'],['battle_cry','Grito de batalla','Battle cry'],
    ['selection','Selección','Selection'],['fall','Caída','Fall'],['walk_sound','Pasos','Steps']];
  const FILES=[['G1',54],['G11',54],['G12',54],['G13',54],['G14',54],['G15',54],['G2',63],['G21',63],['G22',63],['G23',63],['G24',63],['G25',63],['G26',63]];
  const DIRS=[['S','S'],['SSO','SSW'],['SO','SW'],['OSO','WSW'],['O','W'],['ONO','WNW'],['NO','NW'],['NNO','NNW'],['N','N']];
  const PAT=[ ['dead',/(dead|corpse|lying|tumbad|cad[aá]ver)/i], ['die',/(die|death|dying|muer|morir)/i], ['walk',/(walk|run|move|andar|camin|corre)/i],
    ['ready',/(ready|guard|alert|combat ?idle|guardia)/i], ['hit',/(hit|hurt|damage|pain|flinch|golpe|da[ñn]o)/i],
    ['conj',/(conjur|prepar|channel|cast ?start|start ?cast)/i], ['cast',/(cast|spell|magic|hechiz|conjuro)/i],
    ['shoot',/(shoot|ranged|bow|throw|disparo|arco|lanza)/i], ['atk',/(attack|melee|slash|swing|strike|stab|ataq)/i],
    ['stand',/(idle|stand|quiet|parad|reposo|breath|wait)/i] ];

  // ---------- state
  const S={ srcs:[], assign:{}, res:'LH#C1', id:'7FA0', scale:null, south:0, sense:1, shadow:true, translucent:false, ee:false,
    ellipse:16, space:3, move:9, blood:47, act:'stand', dir:0, play:true, tick:0, dirHandle:null,
    mode:'mod', folder:'', symbol:'', title:'', bamc:true, snd:{fall:'fal_02b'},
    fc:false, palRev:0, walkStep:2, pstSel:'', pstList:null, moveSet:false };
  const folderOf=()=> S.folder || (S.srcs[0]? S.srcs[0].name : S.res).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,24) || 'criatura';
  const symbolOf=()=> S.symbol || ('LH_'+folderOf()).toUpperCase();
  const cache=new Map();                    // built BAM frames, by clip|rot|frame|settings
  const keyOf=()=>[S.scale,S.shadow?1:0,S.ee?1:0,fcOn()?'fc'+S.palRev:'rgb'+S.palRev,S.walkStep].join('/');
  // Planescape sources: BG false colours only when every source is PST (their frames carry palette indices)
  const pstSrc=()=>S.srcs.find(s=>s.kind==='pst')||null;
  const fcOn=()=> !!(S.fc && S.srcs.length && S.srcs.every(s=>s.kind==='pst'));
  function chooser(){ const src=pstSrc(); if(!src) return null; if(!src._ch || src._chRev!==S.palRev){ src._ch=PSTCRE.chooser(src); src._chRev=S.palRev; } return src._ch; }

  // ---------- sources → clips
  function clips(){
    const out=[];
    S.srcs.forEach((src,si)=>{
      if(src.kind==='pst'){ out.push(...PSTCRE.clips(src, si, {walkStep:S.walkStep})); return; }
      if(src.kind==='img'){ out.push({key:si+':img', name:src.name, src, nRot:1, n:src.frames.length,
        frame:(rot,fi,which)=> which==='shadow'? null : src.frames[Math.min(fi,src.frames.length-1)]}); return; }
      src.seqs.forEach((q,qi)=>{ if(q.isShadow || q.editorOnly || !q.frames.length) return;
        const nRot=Math.max(1,Math.min(q.nRot||1, Math.floor(q.frames.length/Math.max(1,q.perRot||q.frames.length))||1));
        out.push({key:si+':'+qi, name:(S.srcs.length>1? src.name+' · ' : '')+q.name, src, nRot, n:Math.max(1,Math.min(q.perRot||q.frames.length, q.frames.length)),
          frame:(rot,fi,which)=>mdlComposeFrame(src.seqs, qi, rot, fi, which)}); });
    });
    return out;
  }
  const clipBy=k=>clips().find(c=>c.key===k)||null;
  function autoAssign(){
    const ps=S.srcs.findIndex(s=>s.kind==='pst');
    if(ps>=0){ S.assign=PSTCRE.autoAssign(S.srcs[ps], ps); return; }
    const L=clips(), used=new Set(), A={};
    for(const [k,re] of PAT){
      const hits=L.filter(c=>!used.has(c.key) && re.test(c.name.split(' · ').pop()));
      if(k==='atk'){ ['atk1','atk2','atk3'].forEach((a,i)=>{ if(hits[i]){ A[a]=hits[i].key; used.add(hits[i].key); } }); continue; }
      if(k==='shoot'){ ['shoot1','shoot2'].forEach((a,i)=>{ if(hits[i]){ A[a]=hits[i].key; used.add(hits[i].key); } }); continue; }
      if(hits[0] && !A[k]){ A[k]=hits[0].key; used.add(hits[0].key); }
    }
    if(!A.stand && L.length) A.stand=(L.find(c=>!used.has(c.key))||L[0]).key;
    S.assign=A;
  }
  // what an action really uses: its own clip, else the first fallback that has one
  function resolve(k, seen){
    seen=seen||new Set(); if(seen.has(k)) return null; seen.add(k);
    const c=S.assign[k] && clipBy(S.assign[k]); if(c) return {clip:c, last:false, via:null};
    const a=ACTS.find(x=>x.k===k);
    for(const f of a.from||[]){ const [fk,mod]=f.split(':'); const r=resolve(fk, seen); if(r) return {clip:r.clip, last: mod==='last' || r.last, via: fk}; }
    return null;
  }
  // rotation of the model shown for IE direction d (0 = S … 8 = N, through the west)
  function rotFor(c, d){ if(c.fixedDir) return d; if(c.nRot<=1) return 0; const r=Math.round(S.south + S.sense*d*c.nRot/16); return ((r%c.nRot)+c.nRot)%c.nRot; }

  // ---------- one BAM frame: object + shadow, reduced to BG size, cropped; cx/cy = the creature's feet
  function scaledDraw(ctx, src, dx, dy, dw, dh){
    let cur=src, cw=src.width, ch=src.height;
    while(cw/2>=dw*1.0001 && ch/2>=dh*1.0001 && cw>2 && ch>2){
      const n=document.createElement('canvas'); n.width=Math.max(1,Math.round(cw/2)); n.height=Math.max(1,Math.round(ch/2));
      const x=n.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,cw,ch,0,0,n.width,n.height); cur=n; cw=n.width; ch=n.height; }
    ctx.imageSmoothingEnabled= !(dw===cw && dh===ch); ctx.imageSmoothingQuality='high'; ctx.drawImage(cur,0,0,cw,ch,dx,dy,dw,dh);
  }
  const BLANK={w:1,h:1,cx:0,cy:0,rgba:new Uint8ClampedArray(4),shadow:null,blank:true};
  function bamFrame(c, rot, fi){
    const s=scale(), ck=c.key+'|'+rot+'|'+fi+'|'+keyOf(); if(cache.has(ck)) return cache.get(ck);
    const fc=fcOn() && c.src && c.src.kind==='pst';
    const o=c.frame(rot,fi,'obj'), sh=S.shadow? c.frame(rot,fi,'shadow') : null, lb= fc && o ? c.frame(rot,fi,'label') : null;
    let F=BLANK;
    if(o || sh){
      const P=[o,sh].filter(Boolean); let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      for(const p of P){ x0=Math.min(x0,p.minX); y0=Math.min(y0,p.minY); x1=Math.max(x1,p.minX+p.canvas.width); y1=Math.max(y1,p.minY+p.canvas.height); }
      const X0=Math.floor(x0*s), Y0=Math.floor(y0*s), W=Math.max(1,Math.ceil(x1*s)-X0), H=Math.max(1,Math.ceil(y1*s)-Y0);
      const lay=p=>{ const cv=document.createElement('canvas'); cv.width=W; cv.height=H; const x=cv.getContext('2d',{willReadFrequently:true});
        if(p) scaledDraw(x, p.canvas, p.minX*s-X0, p.minY*s-Y0, p.canvas.width*s, p.canvas.height*s); return x.getImageData(0,0,W,H).data; };
      // the BG colour range of each pixel (nearest pixel of the PST frame: ranges must not blend)
      const layN=p=>{ const cv=document.createElement('canvas'); cv.width=W; cv.height=H; const x=cv.getContext('2d',{willReadFrequently:true});
        x.imageSmoothingEnabled=false; x.drawImage(p.canvas, p.minX*s-X0, p.minY*s-Y0, p.canvas.width*s, p.canvas.height*s); return x.getImageData(0,0,W,H).data; };
      const od=lay(o), sd=sh? lay(sh) : null, ld=lb? layN(lb) : null, cut=(S.ee && !fc)? 1 : 128;
      let bx0=W,by0=H,bx1=-1,by1=-1; const mask=new Uint8Array(W*H);
      for(let j=0;j<W*H;j++){ const a=od[j*4+3]; const solid=a>=cut; if(!solid && sd && sd[j*4+3]>=64) mask[j]=1;
        if(solid||mask[j]){ const x=j%W, y=(j/W)|0; if(x<bx0)bx0=x; if(x>bx1)bx1=x; if(y<by0)by0=y; if(y>by1)by1=y; } }
      if(bx1>=0){
        const w=bx1-bx0+1, h=by1-by0+1, rgba=new Uint8ClampedArray(w*h*4), m=new Uint8Array(w*h);
        for(let y=0;y<h;y++){ rgba.set(od.subarray(((by0+y)*W+bx0)*4, ((by0+y)*W+bx0+w)*4), y*w*4); m.set(mask.subarray((by0+y)*W+bx0,(by0+y)*W+bx0+w), y*w); }
        if(!S.ee || fc) for(let j=0;j<w*h;j++){ if(rgba[j*4+3]<128) rgba[j*4+3]=0; else rgba[j*4+3]=255; }
        F={w, h, cx:-X0-bx0, cy:-Y0-by0, rgba, shadow:S.shadow? m : null};
        if(fc){ // BG false colour: range + shade (or a mix at the edges); the preview shows the CRE's starting colours
          const ch=chooser(), idx=new Uint8Array(w*h);
          const lab=(x,y)=>{ for(let r=0;r<=2;r++) for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++){ const X=bx0+x+dx, Y=by0+y+dy; if(X<0||Y<0||X>=W||Y>=H) continue; const v=ld[(Y*W+X)*4]; if(v) return v-1; } return -1; };
          for(let j=0;j<w*h;j++){
            if(!rgba[j*4+3]){ idx[j]= m[j]&&S.shadow ? 1 : 0; continue; }
            const x=j%w, y=(j/w)|0, i=ch.pick(lab(x,y), [rgba[j*4],rgba[j*4+1],rgba[j*4+2]]), c=ch.P[i];
            idx[j]=i; rgba[j*4]=c[0]; rgba[j*4+1]=c[1]; rgba[j*4+2]=c[2]; }
          F.idx=idx; }
      }
    }
    cache.set(ck,F); return F;
  }
  // frames of one action in one direction (the «dead» pose = last frame of «die» when it borrows it)
  function actFrames(k, d){
    const r=resolve(k); if(!r) return [];
    const c=r.clip, rot=rotFor(c,d), idx= r.last ? [c.n-1] : [...Array(c.n).keys()];
    return idx.map(fi=>bamFrame(c,rot,fi));
  }
  function scale(){
    if(S.scale==null){ const m=state.map, a=m&&!m.ie&&m.area; S.scale= a&&a.scale ? +a.scale : 1; }
    return Math.max(0.05,Math.min(2,S.scale));
  }

  // ---------- files
  function build(onStep){
    const RES=S.res, out=[], warn=[];
    if(!resolve('stand')) throw new Error(T('Falta la animación «Quieto»: carga un modelo y elige su animación.','The «Stand» animation is missing: load a model and pick its animation.'));
    for(const [fn,NC] of FILES){
      onStep && onStep(RES+fn+'.BAM');
      const frames=[], index=new Map(), cycles=Array.from({length:NC},()=>[]);
      for(const a of ACTS) for(const [f,c0] of a.at){ if(f!==fn) continue;
        for(let d=0; d<9; d++){ const fr=actFrames(a.k,d); if(!fr.length) continue;
          cycles[c0+d]=fr.map(F=>{ if(!index.has(F)){ index.set(F,frames.length); frames.push(F); } return index.get(F); }); } }
      // the actions kept in another file: as in the game's own BAMs, a 1×1 empty frame for each of their frames (never an empty cycle)
      for(const x of ACTS) for(const [f,c0] of x.at){ if(FILES.find(z=>z[0]===f)[1]!==NC) continue;
        for(let d=0; d<9; d++){ if(cycles[c0+d].length) continue; const n=Math.max(1,actFrames(x.k,d).length);
          if(!index.has(BLANK)){ index.set(BLANK,frames.length); frames.push(BLANK); } cycles[c0+d]=Array(n).fill(index.get(BLANK)); } }
      const r= fcOn() ? BAMIE.write(frames,{cycles, palette:PSTCRE.paletteBytes(chooser().P)})
        : BAMIE.write(frames,{cycles, shadow:true, eeAlpha:S.ee});
      out.push({name:RES+fn+'.BAM', data:r.bytes, frames:frames.length, colors:r.colors});
    }
    if(S.mode==='mod'){
      const F=folderOf();
      out.forEach(f=>f.name=F+'/'+f.name);
      out.push({name:F+'/7xxx.ini', data:ini()});
      out.push({name:'lib/a7#anim_slots.tph', data:A7_ANIM_SLOTS_TPH});
      out.push({name:'lib/'+F+'_animacion.tph', data:tpaMod()});
      out.push({name:'LEEME_'+F+'.txt', data:readmeMod()});
    } else {
      out.push({name:S.id+'.INI', data:ini()});
      out.push({name:RES+'_animacion.tph', data:tpa()});
      out.push({name:'LEEME_'+RES+'.txt', data:readme()});
    }
    for(const a of ACTS){ const r=resolve(a.k); if(r && r.via) warn.push(`${en()?a.en:a.es}: ${T('usa','uses')} «${en()?ACTS.find(x=>x.k===r.via).en:ACTS.find(x=>x.k===r.via).es}»${r.last?T(' (último frame)',' (last frame)'):''}`); }
    return {files:out, warn};
  }
  // sound list typed by the user → «a,b» (resrefs of up to 8 characters, no .wav)
  const sndList=k=>String(S.snd[k]||'').split(/[\s,;]+/).map(x=>x.replace(/\.wav$/i,'').replace(/[^A-Za-z0-9_#\-]/g,'').slice(0,8)).filter(Boolean);
  function ini(){
    const walk=sndList('walk_sound')[0];
    const ps=pstSrc();
    const lines=[`// ${S.res} ${S.title||folderOf()} — GateForge (criatura convertida desde ${ps?'Planescape: Torment, '+ps.id:'Lionheart'})`,'',
      '[general]','animation_type=7000',`move_scale=${S.move}`,`ellipse=${S.ellipse}`,`color_blood=${S.blood}`,'color_chunks=255','sound_freq=9',`personal_space=${S.space}`,`cast_frame=${ps? PSTCRE.general(ps,scale(),S.walkStep).cast : 4}`,'light_source=0']
      .concat(walk? ['walk_sound='+walk] : []).concat(['',
      '[monster]','can_lie_down=1','detected_by_infravision=1',`false_color=${fcOn()?1:0}`,'path_smooth=1',`resref=${S.res}`,'split_bams=1']).concat(S.translucent?['translucent=1']:[]).concat(['',
      '[sounds]']);
    const atk=sndList('attack');
    for(const k of ['attack','awake','cast','conjure','damage','die','head_turn','ready','shoot','twitch','walk','attack_slash','attack_backslash','attack_jab','emerge','hide','sleep','battle_cry','selection','fall']){
      const v= /^attack_/.test(k) ? atk : (SOUNDS.some(x=>x[0]===k) ? sndList(k) : []);
      lines.push(k+'='+v.join(','), k+'_frame='+(v.length? v.map(()=>'0').join(',') : '0'));
    }
    return lines.join('\r\n')+'\r\n';
  }
  // WeiDU snippet in Test Your Mettle!'s way: a free «monster» slot is claimed when the mod installs
  function tpaMod(){
    const F=folderOf(), Y=symbolOf();
    return [`// ${S.title||F}: animación de criatura (tipo 7000 monster, split_bams=1) — GateForge`,
      `// Mismo sistema que Test Your Mettle! (Argent77): busca una ranura de animación libre al instalar.`,
      `// Rutas: la carpeta «${F}» va en %MOD_FOLDER%/creatures/animations/ y la librería en %MOD_FOLDER%/lib/`,
      `// (si ya tienes lib/a7#anim_slots.tph en tu mod, no hace falta copiarla otra vez).`,
      `// En tu .tp2:  INCLUDE ~%MOD_FOLDER%/lib/${F}_animacion.tph~  y luego  LAM ~GF_${F}~`,
      ``,
      `INCLUDE ~%MOD_FOLDER%/lib/a7#anim_slots.tph~`,
      ``,
      `DEFINE_ACTION_MACRO ~GF_${F}~ BEGIN`,
      `  ACTION_BASH_FOR ~%MOD_FOLDER%/creatures/animations/${F}~ ~.+\\.bam~ BEGIN`,
      `    COPY ~%BASH_FOR_FILESPEC%~ ~override~`,
      `  END`,
      `  LAF FIND_FREE_ANIMATION_SLOT STR_VAR type = ~monster~ symbol = ~${Y}~ RET slot ini_file animate_entry END`,
      `  ACTION_IF (slot < 0) BEGIN`,
      `    FAIL ~No queda ninguna ranura de animación libre (monster) para ${Y}~`,
      `  END`,
      `  COPY ~%MOD_FOLDER%/creatures/animations/${F}/7xxx.ini~ ~override/%ini_file%~`,
      `  APPEND ~ANIMATE.IDS~ ~%animate_entry%~`,
      `  OUTER_SET slot_${F} = slot   // número de la animación, para tus .CRE`,
      `END`,
      `// Nombre antiguo (Lionheart Map Editor): los mods que aún llaman a ~LHME_${F}~ siguen instalando`,
      `DEFINE_ACTION_MACRO ~LHME_${F}~ BEGIN LAM ~GF_${F}~ END`,
      ``,
      `// Tus criaturas:`,
      `// COPY ~%MOD_FOLDER%/creatures/micriatura.cre~ ~override~`,
      `//   WRITE_LONG 0x28 slot_${F}`,
      `// o, en otro componente: OUTER_SET slot_${F} = IDS_OF_SYMBOL(~ANIMATE~ ~${Y}~)`,''].join('\r\n');
  }
  function readmeMod(){
    const F=folderOf(), Y=symbolOf();
    return `${S.title||F} — criatura para BG2 EE y EET (tipo 7000 [monster], split_bams=1)
Escala: ${Math.round(scale()*100)} % del tamaño de ${pstSrc()?'Planescape: Torment':'Lionheart'}. Recurso de las BAM: ${S.res}.
${colourNote()}
ARCHIVOS (colócalos en tu mod como en Test Your Mettle!)
${F}/                         → %MOD_FOLDER%/creatures/animations/${F}/
   ${S.res}G1.BAM … ${S.res}G26.BAM   las 13 animaciones (tabla G)
   7xxx.ini                   plantilla del INI; al instalar se copia como <ranura>.ini
lib/a7#anim_slots.tph         → %MOD_FOLDER%/lib/  (función FIND_FREE_ANIMATION_SLOT de Argent77, dominio público)
lib/${F}_animacion.tph        lo que hace al instalar: en tu .tp2  INCLUDE ~%MOD_FOLDER%/lib/${F}_animacion.tph~  y  LAM ~GF_${F}~

QUÉ HACE AL INSTALAR
1. Copia las BAM a override.
2. Busca una ranura «monster» libre (no pisa otras animaciones de otros mods).
3. Copia 7xxx.ini como <ranura>.ini y añade «${Y}» a ANIMATE.IDS.
4. Deja el número en slot_${F}: ponlo en tus .CRE con WRITE_LONG 0x28 slot_${F}.
`.replace(/\n/g,'\r\n');
  }
  // the CRE colours of a false-colour creature (BG2: 0x2C metal … 0x32 hair), and where the PST files come from
  function colourNote(){
    const ps=pstSrc(); if(!ps) return '';
    let t=`Origen: Planescape: Torment EE, animación ${ps.id} (${ps.name}). Sonidos: nombres de WAV de PST (cópialos a tu mod).\n`;
    if(!fcOn()) return t+'Colores fijos (false_color=0): se ve como en PST; el CRE no cambia sus colores.\n';
    const C=PSTCRE.creColours(ps);
    t+='Colores elegibles (false_color=1): BG2 pinta la criatura con los 7 colores del CRE. Para que se vea como en PST:\n';
    for(const c of C) t+=`  0x${c.cre.toString(16).toUpperCase()} ${c.es.padEnd(11)} = ${c.no!=null? c.no : '(elige)'}${c.used?'':'   (sin uso)'}\n`;
    const w=C.filter(c=>c.no!=null).map(c=>`WRITE_BYTE 0x${c.cre.toString(16)} ${c.no}`).join(' ');
    if(w) t+=`  WeiDU, en tu .CRE:  ${w}\n`;
    return t;
  }
  function tpa(){
    return [`// ${S.res}: animación de criatura 0x${S.id} (GateForge)`,
      `// Copia los archivos de la criatura a override y da de alta la animación en ANIMATE.IDS.`,
      `// Cambia «MiMod/criatura» por la carpeta donde los pongas dentro de tu mod.`,
      `// En tu .tp2:  INCLUDE ~%MOD_FOLDER%/lib/${S.res}_animacion.tph~  y luego  LAM ~GF_${S.res}_animacion~`,
      ``,
      `DEFINE_ACTION_MACRO ~GF_${S.res}_animacion~ BEGIN`,
      `  COPY ~MiMod/criatura~ ~override~`,
      `  APPEND ~ANIMATE.IDS~ ~0x${S.id} ${symbolOf()}~ UNLESS ~^0x${S.id}~`,
      `END`,
      `// Nombre antiguo (Lionheart Map Editor): los mods que aún llaman a ~LHME_${S.res}_animacion~ siguen instalando`,
      `DEFINE_ACTION_MACRO ~LHME_${S.res}_animacion~ BEGIN LAM ~GF_${S.res}_animacion~ END`,
      ``,
      `// En el .CRE, animación (0x28) = 0x${S.id}. Ejemplo:`,
      `// COPY_EXISTING ~MICRIATURA.CRE~ ~override~ WRITE_LONG 0x28 0x${S.id}`,''].join('\r\n');
  }
  function readme(){
    return `${S.res} — criatura para BG1/BG2 EE y EET (animación 0x${S.id}, tipo 7000 [monster], split_bams=1)
Escala: ${Math.round(scale()*100)} % del tamaño de ${pstSrc()?'Planescape: Torment':'Lionheart'}.
${colourNote()}
ARCHIVOS
${S.res}G1.BAM … ${S.res}G15.BAM y ${S.res}G2.BAM … ${S.res}G26.BAM   las 13 animaciones (tabla G)
${S.id}.INI   datos de la animación (lo lee el juego EE)
${S.res}_animacion.tph   lo que hace WeiDU para darla de alta (va en lib/ de tu mod: INCLUDE y LAM ~GF_${S.res}_animacion~)

PROBAR RÁPIDO
1. Copia los BAM y el INI a la carpeta override del juego.
2. Añade a override/ANIMATE.IDS la línea:  0x${S.id} ${symbolOf()}
3. Con NearInfinity o DLTCEP pon en un .CRE la animación 0x${S.id}.
`.replace(/\n/g,'\r\n');
  }

  // ---------- loading
  async function addFiles(list){
    const files=[...list]; const imgs=files.filter(f=>/\.(png|bmp|gif|webp|jpe?g)$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    for(const f of files.filter(f=>/\.(mdl16|frm16)$/i.test(f.name))){
      try{ const d=new Uint8Array(await f.arrayBuffer()), all=MDL.decodeAll(d); let seqs=[]; try{ seqs=MDLSEQ.parse(d,all); }catch(_e){}
        if(!seqs.length){ toast(T('⚠ ','⚠ ')+f.name+T(': no tiene animaciones',': has no animations'),true); continue; }
        S.srcs.push({kind:'mdl', name:f.name.replace(/\.[^.]+$/,''), seqs}); }
      catch(e){ console.error(e); toast('⚠ '+f.name+': '+(e&&e.message||e),true); }
    }
    if(imgs.length){
      const frames=[];
      for(const f of imgs){ const bm=await createImageBitmap(f); const cv=document.createElement('canvas'); cv.width=bm.width; cv.height=bm.height; cv.getContext('2d').drawImage(bm,0,0);
        frames.push({canvas:cv, minX:-Math.floor(bm.width/2), minY:-bm.height}); }
      const nm=imgs.map(f=>f.name.replace(/\.[^.]+$/,'')); let pre=nm[0]; for(const n of nm) while(pre && !n.startsWith(pre)) pre=pre.slice(0,-1);
      S.srcs.push({kind:'img', name:(pre.replace(/[\s_\-\d]+$/,'')||nm[0]), frames});
    }
    cache.clear(); autoAssign(); draw();
  }

  // ---------- UI
  let box=null, timer=null;
  function open(){
    let m=$('cbModal');
    if(!m){ m=document.createElement('div'); m.id='cbModal'; m.className='modal-bg';
      m.innerHTML=`<div class="modal cb-modal"><button class="modal-x" id="cbClose">✕</button><div class="modal-body" id="cbBody"></div></div>`;
      document.body.appendChild(m);
      const close=()=>{ m.classList.remove('show'); clearInterval(timer); timer=null; };
      m.querySelector('#cbClose').onclick=close; m.addEventListener('click',e=>{ if(e.target===m) close(); }); }
    box=m.querySelector('#cbBody'); m.classList.add('show'); if(!pstSrc()) S.scale=null; scale(); draw(); pstRefresh();
    clearInterval(timer); timer=setInterval(()=>{ if(!S.play || !m.classList.contains('show')) return; S.tick++; paintView(); },1000/12);
  }
  /* ---------- Planescape: Torment (tools/pst_creature.js) */
  function pstRow(){
    if(typeof PSTCRE==='undefined') return '';
    const L=S.pstList||[];
    return `<div class="cb-pst"><b>🌀 Planescape: Torment</b>
      ${PSTRES.loaded ? (L.length? `<select class="iex-in" id="cbPstSel">${L.map(a=>`<option value="${a.id}" ${S.pstSel===a.id?'selected':''}>${esc(a.id)} · ${esc(a.name)}${a.clown?' 🎨':''}</option>`).join('')}</select>
          <button class="iex-btn" id="cbPstAdd">${T('Usar esta criatura','Use this creature')}</button>` : `<span class="cb-note">${S.pstList? T('No hay animaciones de criaturas (INI F000…)','No creature animations (INI F000…)') : '⏳'}</span>`)
        : `<button class="iex-btn" id="cbPstLoad">📁 ${T('Cargar PST (carpeta del juego o la exportada)…','Load PST (game folder or the exported one)…')}</button>`}
      ${pstSrc()? `<label class="iex-check" title="${T('PST anda con 16 frames por paso; BG, con unos 8: así la velocidad del INI cuadra con los pies','PST walks with 16 frames per step, BG with about 8: this way the INI speed matches the feet')}"><input type="checkbox" id="cbPstStep" ${S.walkStep===2?'checked':''}> ${T('Andar / correr: 1 de cada 2 frames (ritmo de BG)','Walk / run: 1 frame in 2 (BG pace)')}</label>`:''}
    </div>`;
  }
  const sw=c=>`<i class="cb-sw" style="background:rgb(${c[0]},${c[1]},${c[2]})"></i>`;
  function palCard(){
    const ps=pstSrc(); if(!ps) return '';
    const R=PSTCRE.RANGES, nm=r=>en()? R[r].en : R[r].es;
    const gName=g=> g.kind==='ph' ? T('Degradado de PST','PST gradient')+' «'+PSTCRE.PHNAME[g.mask][en()?1:0]+'»' : T('Colores fijos','Fixed colours')+' '+(ps.groups.filter(x=>x.kind==='fixed').indexOf(g)+1);
    const used=[...new Set(ps.groups.map(g=>g.range))].sort((a,b)=>a-b);
    return `<details class="iex-card plain cb-pal" open><summary>🎨 ${T('Paleta BG2 EE','BG2 EE palette')}</summary>
      <div class="iex-row"><label>${T('Colores','Colours')}</label><div class="iex-val"><select class="iex-in" id="cbFc">
        <option value="0" ${!S.fc?'selected':''}>${T('Fijos: como en PST (false_color=0)','Fixed: as in PST (false_color=0)')}</option>
        <option value="1" ${S.fc?'selected':''}>${T('Elegibles: se cambian en el CRE (false_color=1)','Selectable: changed in the CRE (false_color=1)')}</option></select></div></div>
      <table class="cb-grp"><thead><tr><th>${T('Colores de PST','PST colours')}</th><th>${T('Píxeles','Pixels')}</th><th>${T('Rango de BG','BG range')}</th></tr></thead><tbody>
      ${ps.groups.map(g=>`<tr><td>${g.sw.map(sw).join('')} ${esc(gName(g))}</td><td class="mono">${g.n}</td>
        <td><select class="iex-in" data-cbgrp="${g.id}">${R.map((x,r)=>`<option value="${r}" ${g.range===r?'selected':''}>${esc(nm(r))}</option>`).join('')}</select></td></tr>`).join('')}
      </tbody></table>
      <table class="cb-grp"><thead><tr><th>${T('Rango','Range')}</th><th>${T('Color con que empieza','Starting colour')}</th><th>${T('Nº en el CRE','CRE no.')}</th></tr></thead><tbody>
      ${used.map(r=>`<tr><td>${esc(nm(r))} <span class="mono cb-note">0x${R[r].cre.toString(16).toUpperCase()}</span></td><td>${ps.grad[r].map(sw).join('')}</td>
        <td>${ps.gradsBG? `<input class="iex-in num" type="number" min="0" max="255" data-cbgrad="${r}" value="${ps.gradNo[r]??''}">` : '<span class="cb-note">—</span>'}</td></tr>`).join('')}
      </tbody></table>
      <div class="cb-note">${S.fc ? T('BG2 pinta toda la criatura con los 7 colores del CRE: cada grupo de colores de PST va a un rango. Los números son los colores del CRE que más se parecen a PST (van en el LEEME).','BG2 paints the whole creature with the 7 CRE colours: each group of PST colours goes to one range. The numbers are the CRE colours closest to PST (they go in the README).')
        : T('Con colores fijos la criatura se ve como en PST; los degradados de PST se pintan con el color de su rango.','With fixed colours the creature looks as in PST; PST gradients are painted with their range colour.')}
        ${ps.gradsBG? '' : ' '+T('Carga el juego BG (🏰) para elegir los colores por número (RANGES12.BMP).','Load the BG game (🏰) to pick the colours by number (RANGES12.BMP).')}</div>
    </details>`;
  }
  async function pstRefresh(){ if(typeof PSTCRE==='undefined' || !PSTRES.loaded) return; S.pstList=await PSTCRE.list(); if(!S.pstSel && S.pstList[0]) S.pstSel=S.pstList[0].id; draw(); }
  async function addPst(id){
    try{
      toast('🌀 '+T('Leyendo ','Reading ')+id+'…');
      const src=await PSTCRE.load(id); if(await PSTCRE.fitGrads(src)) {}
      S.srcs=[src];                                                  // a PST creature replaces what was loaded
      const sc=(typeof PSTIMP!=='undefined'? +PSTIMP.opts().scale : 0.67)||0.67; S.scale=sc;
      const g=PSTCRE.general(src, sc, S.walkStep); Object.assign(S,{ellipse:g.ellipse, space:g.space, blood:g.blood, move:g.move, moveSet:false});
      S.title=src.name; S.folder=('pst_'+src.name).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,24);
      S.symbol=('PST_'+src.name).toUpperCase().normalize('NFD').replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,32);
      S.res=('P'+src.id).toUpperCase().slice(0,5); S.fc=!!src.clown; S.palRev++; S.pstSel=src.id;
      S.snd={...S.snd, ...PSTCRE.sounds(src)};
      cache.clear(); autoAssign(); draw();
      if(src.missing.length) toast('⚠ '+T('Faltan: ','Missing: ')+src.missing.join(', '),true);
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); }
  }
  const moveAuto=()=>{ const ps=pstSrc(); if(ps && !S.moveSet) S.move=PSTCRE.general(ps, scale(), S.walkStep).move; };
  function draw(){
    if(!box) return;
    const L=clips(), c0=resolve(S.act), nRotMax=Math.max(1,...L.map(c=>c.nRot));
    const opt=(k)=>`<option value="">${(()=>{ const r=resolve(k); return r? '↪ '+T('como','like')+' «'+(en()?ACTS.find(x=>x.k===(r.via||k)).en:ACTS.find(x=>x.k===(r.via||k)).es)+'»'+(r.last?T(' (último frame)',' (last frame)'):'') : '— '+T('ninguna','none'); })()}</option>`
      + L.map(c=>`<option value="${c.key}" ${S.assign[k]===c.key?'selected':''}>${esc(c.name)} · ${c.nRot>1? c.nRot+' '+T('dir','dir'):T('1 dir','1 dir')} · ${c.n} fr</option>`).join('');
    box.innerHTML=`<h2 style="margin:0 0 12px"><img class="bgi inl" src="assets/icons/crebam.png" alt="">${T('Criatura → BAM (BG)','Creature → BAM (BG)')}</h2>
    <div class="iex cb">
      <div class="cb-left">
        <div id="cbDrop" class="cb-drop">${T('Suelta aquí el modelo de la criatura (.mdl16) o sus imágenes (.png) — o haz clic','Drop the creature model (.mdl16) or its pictures (.png) here — or click')}<input type="file" id="cbFile" multiple accept=".mdl16,.frm16,.png,.bmp,.gif,.webp" style="display:none"></div>
        ${S.srcs.length?`<div class="cb-srcs">${S.srcs.map((s,i)=>`<span class="cb-src">${s.kind==='img'?'🖼':s.kind==='pst'?'🌀':'🧊'} ${esc(s.name)} <button class="iex-btn mini" data-cbdel="${i}" title="${T('Quitar','Remove')}">✕</button></span>`).join('')}</div>`:''}
        ${pstRow()}
        <table class="cb-acts"><thead><tr><th>${T('Acción','Action')}</th><th>${T('Archivo · ciclos','File · cycles')}</th><th>${pstSrc()? T('Animación de PST','PST animation') : T('Animación de Lionheart','Lionheart animation')}</th></tr></thead><tbody>
        ${ACTS.map(a=>`<tr data-cbact="${a.k}" class="${S.act===a.k?'on':''}"><td><b>${en()?a.en:a.es}</b></td><td class="mono">${a.at.map(([f,c])=>`${f} ${c}-${c+8}`).join(' · ')}</td>
          <td><select class="iex-in" data-cbsel="${a.k}">${opt(a.k)}</select></td></tr>`).join('')}
        </tbody></table>
        ${palCard()}
        <details class="iex-card plain cb-snd" ${S.sndOpen?'open':''}><summary>🔊 ${T('Sonidos del INI (WAV, sin .wav, separados por comas)','INI sounds (WAV names, no .wav, comma separated)')}</summary>
          <div class="cb-sndgrid">${SOUNDS.map(([k,es,e])=>`<label>${en()?e:es}</label><input class="iex-in mono" data-cbsnd="${k}" value="${esc(S.snd[k]||'')}" spellcheck="false">`).join('')}</div>
        </details>
        <div class="iex-btns">${typeof window.showDirectoryPicker==='function'?`<button class="iex-btn big" id="cbDir">📁 ${S.dirHandle? T('Guardar en','Save in')+' «'+esc(S.dirHandle.name)+'»' : T('Guardar en carpeta…','Save in folder…')}</button>`:''}<button class="iex-btn big" id="cbZip">📦 ${T('Descargar ZIP','Download ZIP')}</button></div>
        <div id="cbOut"></div>
      </div>
      <div class="cb-right">
        <div class="cb-view"><canvas id="cbView" width="440" height="260"></canvas>
          <div class="cb-viewbar"><button class="iex-btn" id="cbPlay">${S.play?'⏸':'▶'}</button><span>${esc(en()?ACTS.find(a=>a.k===S.act).en:ACTS.find(a=>a.k===S.act).es)} · ${DIRS[S.dir][en()?1:0]}${c0? ` · ${T('rotación','rotation')} ${rotFor(c0.clip,S.dir)+1}/${c0.clip.nRot}`:''}</span><span class="cb-note">${T('al lado: tu personaje de BG','next to it: your BG character')}</span></div></div>
        <div class="cb-dirs">${DIRS.map((d,i)=>`<button class="cb-dir ${S.dir===i?'on':''}" data-cbdir="${i}"><canvas width="64" height="72" data-cbthumb="${i}"></canvas><span>${d[en()?1:0]}</span></button>`).join('')}</div>
        <div class="iex-card plain">
          <div class="iex-row" ${S.srcs.length&&S.srcs.every(x=>x.kind==='pst')?'style="display:none"':''}><label>${T('Rotación que mira al sur','Rotation facing south')}</label><div class="iex-val iex-pt"><select class="iex-in" id="cbSouth">${[...Array(nRotMax).keys()].map(i=>`<option value="${i}" ${S.south===i?'selected':''}>${i+1}</option>`).join('')}</select>
            <select class="iex-in" id="cbSense"><option value="1" ${S.sense===1?'selected':''}>${T('gira hacia el oeste','turns west')}</option><option value="-1" ${S.sense===-1?'selected':''}>${T('gira hacia el este','turns east')}</option></select></div></div>
          <div class="iex-row"><label>${T('Escala (como el mapa)','Scale (as the map)')}</label><div class="iex-val iex-pt"><input type="range" id="cbScale" min="10" max="150" value="${Math.round(scale()*100)}" style="flex:1"><input class="iex-in num" id="cbScaleN" type="number" min="5" max="200" value="${Math.round(scale()*100)}" style="max-width:80px"><span>%</span></div></div>
          <div class="iex-row"><label>${T('Instalación','Install')}</label><div class="iex-val"><select class="iex-in" id="cbMode">
            <option value="mod" ${S.mode==='mod'?'selected':''}>${T('Mod WeiDU: ranura libre al instalar (como Test Your Mettle!)','WeiDU mod: free slot on install (as Test Your Mettle!)')}</option>
            <option value="ovr" ${S.mode!=='mod'?'selected':''}>${T('Override directo: ID fijo, para probar ya','Plain override: fixed ID, to try it now')}</option></select></div></div>
          <div class="iex-row"><label>${T('Recurso de las BAM (hasta 5)','BAM resource (up to 5)')}</label><div class="iex-val iex-pt"><input class="iex-in mono" id="cbRes" maxlength="5" value="${esc(S.res)}" spellcheck="false"><span class="cb-note">${esc(S.res)}G1 … ${esc(S.res)}G26</span></div></div>
          ${S.mode==='mod'? `<div class="iex-row"><label>${T('Carpeta · símbolo ANIMATE.IDS','Folder · ANIMATE.IDS symbol')}</label><div class="iex-val iex-pt"><input class="iex-in mono" id="cbFolder" value="${esc(folderOf())}" spellcheck="false"><input class="iex-in mono" id="cbSym" value="${esc(symbolOf())}" spellcheck="false"></div></div>`
            : `<div class="iex-row"><label>${T('ID de la animación','Animation ID')}</label><div class="iex-val iex-pt"><span>0x</span><input class="iex-in mono" id="cbId" maxlength="4" value="${esc(S.id)}" spellcheck="false"><span class="cb-note">${T('7F00-7FFF suele estar libre','7F00-7FFF is usually free')}</span></div></div>`}
          <div class="iex-row"><label>${T('Nombre (comentario del INI)','Name (INI comment)')}</label><div class="iex-val"><input class="iex-in" id="cbTitle" value="${esc(S.title)}" placeholder="${T('p. ej. Ogro de Lionheart','e.g. Lionheart ogre')}"></div></div>
          <div class="iex-row"><label>${T('Elipse · espacio · velocidad · sangre','Ellipse · space · speed · blood')}</label><div class="iex-val iex-pt">
            <input class="iex-in num" type="number" id="cbEll" min="4" max="96" value="${S.ellipse}" title="ellipse"><input class="iex-in num" type="number" id="cbSpace" min="1" max="20" value="${S.space}" title="personal_space"><input class="iex-in num" type="number" id="cbMove" min="1" max="30" step="0.1" value="${S.move}" title="move_scale"><input class="iex-in num" type="number" id="cbBlood" min="0" max="255" value="${S.blood}" title="color_blood"></div></div>
          <div class="iex-flags">
            <label class="iex-check"><input type="checkbox" id="cbShadow" ${S.shadow?'checked':''}> ${T('Sombra (color 1, como en BG)','Shadow (colour 1, as in BG)')}</label>
            <label class="iex-check"><input type="checkbox" id="cbTrans" ${S.translucent?'checked':''}> ${T('Translúcida (fantasmas)','Translucent (ghosts)')}</label>
            <label class="iex-check"><input type="checkbox" id="cbEE" ${S.ee?'checked':''}> ${T('Bordes suaves (alfa EE)','Soft edges (EE alpha)')}</label>
            <label class="iex-check"><input type="checkbox" id="cbBamc" ${S.bamc?'checked':''}> ${T('Comprimir BAM (BAMC)','Compress BAM (BAMC)')}</label>
          </div>
        </div>
      </div>
    </div>`;
    const q=s=>box.querySelector(s), on=(s,ev,fn)=>{ const el=q(s); if(el) el[ev]=fn; };
    on('#cbDrop','onclick',e=>{ if(e.target.id!=='cbFile') q('#cbFile').click(); });
    on('#cbFile','onchange',e=>{ if(e.target.files.length) addFiles(e.target.files); });
    const dz=q('#cbDrop'); dz.ondragover=e=>{ e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave=()=>dz.classList.remove('over');
    dz.ondrop=e=>{ e.preventDefault(); dz.classList.remove('over'); if(e.dataTransfer.files.length) addFiles(e.dataTransfer.files); };
    box.querySelectorAll('[data-cbdel]').forEach(b=>b.onclick=()=>{ S.srcs.splice(+b.dataset.cbdel,1); cache.clear(); autoAssign(); draw(); });
    box.querySelectorAll('[data-cbact]').forEach(r=>r.onclick=e=>{ if(e.target.tagName==='SELECT'||e.target.tagName==='OPTION') return; S.act=r.dataset.cbact; S.tick=0; draw(); });
    box.querySelectorAll('[data-cbsel]').forEach(sel=>sel.onchange=()=>{ const k=sel.dataset.cbsel; if(sel.value) S.assign[k]=sel.value; else delete S.assign[k]; S.act=k; S.tick=0; draw(); });
    box.querySelectorAll('[data-cbdir]').forEach(b=>b.onclick=()=>{ S.dir=+b.dataset.cbdir; S.tick=0; draw(); });
    on('#cbPlay','onclick',()=>{ S.play=!S.play; draw(); });
    on('#cbSouth','onchange',e=>{ S.south=+e.target.value; draw(); }); on('#cbSense','onchange',e=>{ S.sense=+e.target.value; draw(); });
    const setScale=v=>{ S.scale=Math.max(5,Math.min(200,+v||100))/100; cache.clear(); moveAuto(); };
    on('#cbScale','oninput',e=>{ setScale(e.target.value); q('#cbScaleN').value=Math.round(S.scale*100); paintAll(); }); on('#cbScale','onchange',()=>draw());
    on('#cbScaleN','onchange',e=>{ setScale(e.target.value); draw(); });
    on('#cbRes','onchange',e=>{ const v=String(e.target.value).toUpperCase().replace(/[^A-Z0-9_#]/g,'').slice(0,5); if(v.length) S.res=v; draw(); });
    on('#cbMode','onchange',e=>{ S.mode=e.target.value; draw(); });
    on('#cbFolder','onchange',e=>{ S.folder=String(e.target.value).toLowerCase().replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'').slice(0,24); draw(); });
    on('#cbSym','onchange',e=>{ S.symbol=String(e.target.value).toUpperCase().replace(/[^A-Z0-9_]+/g,'_').replace(/^_+|_+$/g,'').slice(0,32); draw(); });
    on('#cbTitle','onchange',e=>{ S.title=String(e.target.value).replace(/[\r\n]/g,' ').slice(0,60); });
    on('#cbBamc','onchange',e=>{ S.bamc=e.target.checked; });
    { const d=q('.cb-snd'); if(d) d.ontoggle=()=>{ S.sndOpen=d.open; }; }
    box.querySelectorAll('[data-cbsnd]').forEach(i=>i.onchange=()=>{ S.snd[i.dataset.cbsnd]=i.value.trim(); });
    on('#cbId','onchange',e=>{ const v=String(e.target.value).toUpperCase().replace(/[^0-9A-F]/g,'').slice(0,4); if(v.length===4) S.id=v; else toast(T('El ID son 4 cifras hexadecimales (p. ej. 7FA0)','The ID is 4 hex digits (e.g. 7FA0)'),true); draw(); });
    const num=(s,k,a,b)=>on(s,'onchange',e=>{ S[k]=Math.max(a,Math.min(b,Math.round(+e.target.value||0))); });
    num('#cbEll','ellipse',4,96); num('#cbSpace','space',1,20); num('#cbBlood','blood',0,255);
    on('#cbMove','onchange',e=>{ S.move=Math.max(1,Math.min(30,Math.round((+e.target.value||0)*10)/10)); S.moveSet=true; });
    on('#cbShadow','onchange',e=>{ S.shadow=e.target.checked; cache.clear(); paintAll(); }); on('#cbTrans','onchange',e=>{ S.translucent=e.target.checked; });
    on('#cbEE','onchange',e=>{ S.ee=e.target.checked; cache.clear(); paintAll(); });
    on('#cbDir','onclick',async()=>{ if(!S.dirHandle){ try{ S.dirHandle=await window.showDirectoryPicker({id:'gf-creature', mode:'readwrite'}); }catch(_e){ return; } draw(); } save(true); });
    on('#cbZip','onclick',()=>save(false));
    // Planescape
    on('#cbPstLoad','onclick',()=>{ if(typeof PSTIMP!=='undefined') PSTIMP.pickFolder(()=>pstRefresh()); });
    on('#cbPstSel','onchange',e=>{ S.pstSel=e.target.value; });
    on('#cbPstAdd','onclick',()=>{ const v=q('#cbPstSel'); if(v) addPst(v.value); });
    on('#cbPstStep','onchange',e=>{ S.walkStep=e.target.checked?2:1; moveAuto(); cache.clear(); draw(); });
    on('#cbFc','onchange',e=>{ S.fc=e.target.value==='1'; S.palRev++; cache.clear(); draw(); });
    box.querySelectorAll('[data-cbgrp]').forEach(sel=>sel.onchange=async()=>{ const ps=pstSrc(); if(!ps) return; const g=ps.groups[+sel.dataset.cbgrp]; g.range=+sel.value;
      PSTCRE.autoGrads(ps); await PSTCRE.fitGrads(ps); S.palRev++; cache.clear(); draw(); });
    box.querySelectorAll('[data-cbgrad]').forEach(inp=>inp.onchange=async()=>{ const ps=pstSrc(); if(!ps) return; if(await PSTCRE.setGrad(ps, +inp.dataset.cbgrad, Math.round(+inp.value))){ S.palRev++; cache.clear(); draw(); } });
    paintAll();
  }
  // a BAM frame as the game shows it (shadow = dark see-through)
  const pix=new Map();
  function frameCanvas(F){
    let cv=pix.get(F); if(cv) return cv;
    cv=document.createElement('canvas'); cv.width=F.w; cv.height=F.h; if(F.blank){ pix.set(F,cv); return cv; }
    const x=cv.getContext('2d'), im=x.createImageData(F.w,F.h), d=im.data; d.set(F.rgba);
    if(F.shadow) for(let j=0;j<F.w*F.h;j++) if(F.shadow[j] && !d[j*4+3]){ d[j*4]=d[j*4+1]=d[j*4+2]=0; d[j*4+3]=110; }
    x.putImageData(im,0,0); if(pix.size>3000) pix.clear(); pix.set(F,cv); return cv;
  }
  function paintAll(){ paintView(); paintThumbs(); }
  function paintThumbs(){
    if(!box) return;
    box.querySelectorAll('[data-cbthumb]').forEach(cv=>{ const d=+cv.dataset.cbthumb, x=cv.getContext('2d'); x.clearRect(0,0,cv.width,cv.height);
      const fr=actFrames(S.act,d); const F=fr[0]; if(!F || F.blank) return;
      const k=Math.min(1, (cv.width-6)/F.w, (cv.height-6)/F.h), fx=cv.width/2, fy=cv.height-6-Math.max(0,(F.h-F.cy))*k;
      x.imageSmoothingEnabled=k<1; x.drawImage(frameCanvas(F), fx-F.cx*k, fy-F.cy*k, F.w*k, F.h*k); });
  }
  function paintView(){
    const cv=box&&box.querySelector('#cbView'); if(!cv) return;
    const x=cv.getContext('2d'), W=cv.width, H=cv.height; x.clearRect(0,0,W,H);
    for(let y=0;y<H;y+=16) for(let xx=0;xx<W;xx+=16){ x.fillStyle=((xx/16+y/16)&1)?'#262b31':'#2d333a'; x.fillRect(xx,y,16,16); }
    const fr=actFrames(S.act,S.dir), ref= typeof HERO!=='undefined'? HERO.sprite(0,S.dir,null) : null;
    if(!fr.length){ x.fillStyle='#8b95a1'; x.font='14px system-ui'; x.fillText(T('Carga un modelo para ver la criatura','Load a model to see the creature'),20,H/2); return; }
    const F=fr[S.tick%fr.length];
    let top=0, bot=0; for(const f of fr){ top=Math.max(top,f.cy); bot=Math.max(bot,f.h-f.cy); } if(ref) { top=Math.max(top,ref.hy); bot=Math.max(bot,ref.h-ref.hy); }
    const z=Math.max(0.25,Math.min(3, (H-30)/Math.max(1,top+bot))), gy=Math.round(16+top*z), cx=ref? W*0.58 : W/2;
    x.strokeStyle='rgba(255,255,255,.18)'; x.beginPath(); x.moveTo(0,gy+0.5); x.lineTo(W,gy+0.5); x.stroke();
    x.imageSmoothingEnabled=false;
    if(!F.blank) x.drawImage(frameCanvas(F), cx-F.cx*z, gy-F.cy*z, F.w*z, F.h*z);
    if(ref){ HERO.draw(x,ref,Math.round(W*0.2),gy,z);
      x.font='12px ui-monospace,monospace'; x.fillStyle='#bfffcb'; x.fillText('BG',W*0.2-8,gy+16); }
    x.fillStyle='#ffd27a'; x.fillRect(cx-2,gy-1,5,3);
    x.font='12px ui-monospace,monospace'; x.fillStyle='#aab3bf'; x.fillText(`${(S.tick%fr.length)+1}/${fr.length} · ${F.w}×${F.h} px · ×${z.toFixed(2)}`,8,H-8);
  }
  async function save(toDir){
    const out=box.querySelector('#cbOut');
    try{
      out.innerHTML=`<div class="iex-hint">⏳ ${T('Creando…','Building…')}</div>`; await new Promise(r=>setTimeout(r,20));
      const r=build(n=>{}), files=r.files;
      if(S.bamc) for(const f of files) if(/\.BAM$/.test(f.name)) f.data=await bamc(f.data);
      const top= S.mode==='mod' ? folderOf() : S.res;
      if(toDir){ const dh=S.dirHandle; if(dh.requestPermission && (await dh.requestPermission({mode:'readwrite'}))!=='granted') throw new Error(T('Sin permiso para escribir en la carpeta','No permission to write into the folder'));
        await writeTree(dh, files); }
      else { const z=await IEW.zip(files.map(f=>({name:top+'/'+f.name, data:f.data}))); const a=document.createElement('a'); a.href=URL.createObjectURL(z); a.download=top+'_criatura.zip'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }
      out.innerHTML=`<div class="iex-card plain"><div class="iex-lab">✅ ${T('Guardado','Saved')}${toDir? ' '+T('en','in')+' <b>'+esc(S.dirHandle.name)+'</b>':''} · ${files.length} ${T('archivos','files')}</div>
        <div class="cb-files">${files.map(f=>`<span class="mono">${esc(f.name)}</span>`).join(' ')}</div>
        ${r.warn.length? `<div class="iex-hint">${T('Acciones que toman prestada otra:','Actions borrowing another one:')}<br>${r.warn.map(esc).join('<br>')}</div>`:''}
        <div class="iex-hint">${S.mode==='mod'
          ? T(`En tu mod: la carpeta «${folderOf()}» va en creatures/animations/, la librería y el .tph en lib/; en tu .tp2: INCLUDE del .tph y LAM ~GF_${folderOf()}~. Al instalar busca una ranura libre; en tus .CRE usa WRITE_LONG 0x28 slot_${folderOf()}.`,`In your mod: folder «${folderOf()}» goes in creatures/animations/, the library and the .tph in lib/; in your .tp2: INCLUDE the .tph and LAM ~GF_${folderOf()}~. Installing claims a free slot; in your .CREs use WRITE_LONG 0x28 slot_${folderOf()}.`)
          : T(`Para probarla: copia los archivos a override, añade «0x${S.id} ${symbolOf()}» a ANIMATE.IDS y pon la animación 0x${S.id} en un .CRE.`,`To try it: copy the files to override, add «0x${S.id} ${symbolOf()}» to ANIMATE.IDS and set animation 0x${S.id} in a .CRE.`)}</div></div>`;
      toast('🐉 '+S.res+': '+files.length+' '+T('archivos','files'));
      return files;
    }catch(e){ console.error(e); out.innerHTML=`<div class="iex-hint warn">⚠ ${esc(e&&e.message||String(e))}</div>`; }
  }
  // BAMC = «BAMC» «V1  » + uncompressed size + zlib data (as Test Your Mettle! ships its BAMs)
  async function bamc(bytes){
    const cs=new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))), z=new Uint8Array(await cs.arrayBuffer());
    const out=new Uint8Array(12+z.length); out.set([66,65,77,67,86,49,32,32]); new DataView(out.buffer).setUint32(8,bytes.length,true); out.set(z,12); return out;
  }
  // files with folders («a/b.ext») into the chosen folder
  async function writeTree(dh, files){
    const dirs=new Map();
    const dirOf=async path=>{ if(!path) return dh; if(dirs.has(path)) return dirs.get(path); let h=dh;
      for(const part of path.split('/')) h=await h.getDirectoryHandle(part,{create:true}); dirs.set(path,h); return h; };
    for(const f of files){ const i=f.name.lastIndexOf('/'), d=await dirOf(i<0?'':f.name.slice(0,i));
      await IESAVEUI.writeToDir(d, [{name:f.name.slice(i+1), data:f.data}]); }
  }
  return { open, addFiles, addPst, pstRefresh, build, resolve, rotFor, clips, ACTS, FILES, get S(){ return S; }, draw, folderOf, symbolOf, save, colourNote, ini };
})();
{ const b=document.getElementById('btnCreBam'); if(b) b.onclick=()=>CREBAM.open(); }
