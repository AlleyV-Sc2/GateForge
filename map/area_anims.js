"use strict";
/* GateForge — animated objects of a NEW area become real area animations (export).
   A model part whose sequence has several frames (fire, torch light, water, smoke…) leaves the
   baked picture and is written as one BAM V1 per model part (same scale and mirroring) plus one
   ARE animation entry per object. Lionheart plays each sequence at its own speed; the BAM plays at
   the engine's 15 frames a second, so frames are repeated or skipped to keep the speed.
   Phases: every BAM holds the same loop started at up to 4 different frames (one cycle each); each
   object picks one, so copies of a torch don't flicker in step (parts of one object share it).
   Position = bottom centre of the part (BG convention, as in the game's own areas); height = from
   there down to the object's base line (what the engine uses for wall covering).
   «Blend amplify light» parts (glows) use the engine's «black is transparent» blending.
   Shadows stay in the picture (still frame). */
const ARANIM=(()=>{
  const FPS=15, PHASES=4;
  const LETTERS='ABCDEFGIJKMOPQRTUVWXYZ';          // no H, L, N, S: RES+HT / LM / LN / SR / N… are the area's files
  // a sequence that plays: 2+ frames with something drawn and a speed (fps 0 = still variants, not a loop)
  const animFrames=q=>{ if(!(q.fps>0)) return null; const r=seqRot0(q); return r.filter(f=>f.opaque>0).length>=2 ? r : null; };
  const baseName=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  const ascii=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\x20-\x7e]/g,'_');

  // groups = one per model part that animates: {key, path, name, part, main, n, fps, auto, amp, ground, items:[{o,p,S}]}
  function scan(m){
    m=m||state.map; const G=new Map();
    for(const o of m.objects){
      if(!effVisible(o) || !isMdlKey(o.path) || !mdlData.get(o.path) || mdlBroken.has(o.path)) continue;
      let S=null; try{ S=mdlObjImage(o); }catch(_e){ S=null; }
      if(!S || !S.isSprite) continue;
      for(const p of S.parts){
        if(p.shadow || !p.q) continue;
        const fr=animFrames(p.q); if(!fr) continue;
        const key=o.path+'|'+p.q.name; let g=G.get(key);
        if(!g){ g={ key, path:o.path, name:baseName(o.path), part:p.q.name, main:!!p.main, n:fr.length, fps:p.q.fps,
            auto:!!p.q.autoAnimate, amp:p.mode==='amplify', ground:!!p.ground, items:[],
            light: typeof ARLIGHT!=='undefined' && (ARLIGHT.isLightName(p.q.name) || ARLIGHT.isLightName(baseName(o.path))) }; G.set(key,g); }
        g.items.push({o,p,S});
      }
    }
    return [...G.values()].sort((a,b)=>a.name.localeCompare(b.name) || a.part.localeCompare(b.part));
  }
  const missing=m=>{ m=m||state.map; return [...new Set(m.objects.filter(o=>isMdlKey(o.path) && !mdlData.get(o.path) && !mdlBroken.has(o.path)).map(o=>o.path))]; };
  async function loadAll(m){ await Promise.all(missing(m).map(p=>Promise.resolve(ensureMdl(p)).catch(()=>null))); }
  // marked by hand, else on when Lionheart plays it by itself
  const isOn=(a,g)=> a.animSel && a.animSel[g.key]!=null ? !!a.animSel[g.key] : g.auto;

  // big reductions in halving steps (same as the picture), so the frames match the background
  function scaledDraw(ctx, src, dx, dy, dw, dh){
    let cur=src, cw=src.width, ch=src.height;
    while(cw/2>=dw*1.0001 && ch/2>=dh*1.0001 && cw>2 && ch>2){
      const n=document.createElement('canvas'); n.width=Math.max(1,Math.round(cw/2)); n.height=Math.max(1,Math.round(ch/2));
      const x=n.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,cw,ch,0,0,n.width,n.height); cur=n; cw=n.width; ch=n.height; }
    ctx.imageSmoothingEnabled= !(dw===cw && dh===ch); ctx.imageSmoothingQuality='high'; ctx.drawImage(cur,0,0,cw,ch,dx,dy,dw,dh);
  }
  // where frame f of a part lands, in map pixels from the object's box corner (scale + mirroring)
  function frameRect(f, S, o){
    const sx=o.w/S.mw, sy=o.h/S.mh, W=f.width, H=f.height;
    let lx=(f.posX||0)-(S.main.posX||0), ly=(f.posY||0)-(S.main.posY||0);
    if(o.flipH) lx=S.mw-(lx+W);
    if(o.flipV) ly=S.mh-(ly+H);
    return {x:lx*sx, y:ly*sy, w:W*sx, h:H*sy};
  }
  const BLANK={w:1,h:1,cx:0,cy:0,rgba:new Uint8ClampedArray(4)};
  function hashOf(F){ let h=2166136261^F.w^(F.h<<12)^(F.cx<<20)^(F.cy<<6); const d=F.rgba; for(let i=0;i<d.length;i+=3) h=Math.imul(h^d[i],16777619); return h>>>0; }
  // one BAM for one model part at one scale / mirroring; null when it draws nothing
  function makeBam(g, it, s){
    const {o,S}=it, e=mdlData.get(o.path), fr=animFrames(it.p.q);
    const rects=fr.map(f=>f.opaque>0 && f.width && f.height? frameRect(f,S,o) : null);
    let x0=1e9, x1=-1e9, y1=-1e9;
    for(const r of rects) if(r){ x0=Math.min(x0,r.x); x1=Math.max(x1,r.x+r.w); y1=Math.max(y1,r.y+r.h); }
    if(y1<-1e8) return null;
    const ax=Math.round((x0+x1)/2*s), ay=Math.round(y1*s);   // anchor = bottom centre (BG pixels, from the box corner)
    const uniq=new Map(), frames=[], map=[];
    fr.forEach((f,i)=>{
      const r=rects[i]; let F=BLANK;
      if(r){
        const X0=Math.floor(r.x*s), Y0=Math.floor(r.y*s), W=Math.max(1,Math.ceil((r.x+r.w)*s)-X0), H=Math.max(1,Math.ceil((r.y+r.h)*s)-Y0);
        const cv=document.createElement('canvas'); cv.width=W; cv.height=H; const c=cv.getContext('2d',{willReadFrequently:true});
        let src=MDL.toCanvas(mdlRows(e,f), f.width, 0, false, false);
        if(o.flipH||o.flipV){ const t=document.createElement('canvas'); t.width=src.width; t.height=src.height;
          drawSubFlipped(t.getContext('2d'),src,0,0,src.width,src.height,0,0,src.width,src.height,o.flipH,o.flipV); src=t; }
        if(o.fx) src=OLIT.bake(src,o.fx);                       // its brightness, colour…
        scaledDraw(c, src, r.x*s-X0, r.y*s-Y0, r.w*s, r.h*s);
        const d=c.getImageData(0,0,W,H).data;
        const lz= !g.amp && typeof LUZ!=='undefined' && !ARLIGHT.isLightName(it.p.name) && !ARLIGHT.isLightName(o.path.split(/[\\/]/).pop())? LUZ.shade(o.x+r.x,o.y+r.y,r.w,r.h) : null;      // a banner waves in the light of its place; a flame has its own
        if(lz) for(let j=0;j<d.length;j+=4){ d[j]*=lz[0]; d[j+1]*=lz[1]; d[j+2]*=lz[2]; }
        if(g.amp) for(let j=0;j<d.length;j+=4){ const al=d[j+3]/255; d[j]=Math.round(d[j]*al); d[j+1]=Math.round(d[j+1]*al); d[j+2]=Math.round(d[j+2]*al); d[j+3]=(d[j]|d[j+1]|d[j+2])? 255 : 0; }
        else for(let j=3;j<d.length;j+=4) if(d[j]<4) d[j]=0;
        let bx0=W,by0=H,bx1=-1,by1=-1;
        for(let y=0;y<H;y++) for(let x=0;x<W;x++) if(d[(y*W+x)*4+3]){ if(x<bx0)bx0=x; if(x>bx1)bx1=x; if(y<by0)by0=y; if(y>by1)by1=y; }
        if(bx1>=0){ const w=bx1-bx0+1, h=by1-by0+1, rgba=new Uint8ClampedArray(w*h*4);
          for(let y=0;y<h;y++) rgba.set(d.subarray(((by0+y)*W+bx0)*4, ((by0+y)*W+bx0+w)*4), y*w*4);
          F={w, h, cx:ax-(X0+bx0), cy:ay-(Y0+by0), rgba}; }
      }
      const k0=hashOf(F); let k=uniq.get(k0);
      if(k==null){ k=frames.length; frames.push(F); uniq.set(k0,k); }
      map.push(k);
    });
    if(frames.every(F=>F===BLANK)) return null;
    // Lionheart speed → 15 frames a second
    const N=map.length, N15=Math.max(1, Math.round(N*FPS/g.fps)), L=[];
    for(let k=0;k<N15;k++) L.push(map[Math.min(N-1, Math.floor(k*N/N15))]);
    const P=Math.max(1, Math.min(PHASES, N15)), cycles=[];
    for(let ph=0;ph<P;ph++){ const sh=Math.round(ph*N15/P); cycles.push(L.slice(sh).concat(L.slice(0,sh))); }
    const r=BAMIE.write(frames, {cycles, eeAlpha:true});
    return {bytes:r.bytes, ax, ay, P, frames:frames.length, loop:N15};
  }
  // ARE entry name (32 chars): model + part, «Idle» dropped from the part; when too long the part's
  // first words become initials («SLantern 01 A L Flicker Ground»), then the model is cut
  function nameOf(g){
    const m=ascii(g.name).trim(); if(g.main) return m.slice(0,32);
    const w=(ascii(g.part).replace(/^idle\s+/i,'').trim()||ascii(g.part)).split(/\s+/);
    for(let i=0; i<w.length-1 && (m+' '+w.join(' ')).length>32; i++) w[i]=w[i][0];
    const pt=w.join(' '), full=m+' '+pt;
    return full.length<=32 ? full : (m.slice(0,Math.max(4,31-pt.length)).trim()+' '+pt).slice(0,32);
  }
  const phaseOf=(o,P)=>{ let h=0; for(const ch of String(o.id)) h=(h*31+ch.charCodeAt(0))>>>0; return h%P; };

  // → {bams:[{name, data}], anims:[ARE entries], skip(o,part), count}
  async function build(m, a, d, RES, onProg){
    const out={bams:[], anims:[], skip:null, groups:0};
    if(a.animOn===false) return out;
    await loadAll(m);
    const groups=scan(m).filter(g=>isOn(a,g)); if(!groups.length) return out;
    const V=new Map(), parts=new Map(), s=d.s, total=groups.reduce((n,g)=>n+g.items.length,0);
    let done=0, nb=0;
    for(const g of groups){
      for(const it of g.items){
        const {o,p,S}=it, vk=g.key+'|'+(o.flipH?1:0)+(o.flipV?1:0)+'|'+(o.w/S.mw).toFixed(4)+'|'+(o.h/S.mh).toFixed(4)+(o.fx? '|'+OLIT.keyOf(o.fx) : '');
        let v=V.get(vk);
        if(v===undefined){
          v=null;
          if(nb<LETTERS.length*36){ try{ v=makeBam(g,it,s); }catch(err){ console.warn('animación', g.key, err); v=null; } }
          if(v){ v.res=(RES+LETTERS[Math.floor(nb/36)]+(nb%36).toString(36)).toUpperCase(); nb++; out.bams.push({name:v.res+'.BAM', data:v.bytes}); }
          V.set(vk,v);
          if(onProg) onProg(++done/total); await new Promise(r=>setTimeout(r,0));
        } else done++;
        if(!v) continue;                                            // nothing to play: the part stays in the picture
        const x=Math.round(o.x*s)+v.ax, y=Math.round(o.y*s)+v.ay;
        // base line = entity position + model sort + the part's own sort (from the box: follows moves)
        const P=mdlEntityPos(o,S), e=mdlData.get(o.path), cut=p.strips&&p.strips.length? p.strips[0].dy-p.dy : 0;
        const base= P ? P.y+(e&&e.sortY||0)+(p.q.sortY||0)+cut : (o.sortY!=null? o.sortY : o.y+o.h)+p.dy;
        // light parts (torch flames, flicker glows) stay lit at night: no «non-self-illuminated» flag
        out.anims.push({ name:nameOf(g), x, y, bam:v.res, seq:phaseOf(o,v.P), frame:0,
          flags: 0x1 | 0x1000 | (g.amp? 0x2 : g.light? 0 : 0x4) | (g.ground? 0x100 : 0), height:Math.round(base*s)-y, schedule:0xffffffff });
        let set=parts.get(o); if(!set){ set=new Set(); parts.set(o,set); } set.add(p.q);
      }
      out.groups++;
    }
    out.skip=(o,p)=>{ const set=parts.get(o); return !!set && !!p.q && set.has(p.q); };
    return out;
  }
  return { scan, missing, loadAll, isOn, build, nameOf, FPS };
})();
if(typeof window!=='undefined') window.ARANIM=ARANIM;
