"use strict";
/* ============================================================ KEYBOARD */
window.addEventListener('keydown', e=>{
  if(e.target.tagName==='INPUT') return;
  if(e.code==='Space'){ spaceDown=true; if(!dragMode) stage.dataset.mode='pan'; e.preventDefault(); return; }
  const ctrl=e.ctrlKey||e.metaKey;
  if(ctrl&&e.key.toLowerCase()==='z'){ e.preventDefault(); $('btnUndo').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='y'){ e.preventDefault(); $('btnRedo').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='c'){ e.preventDefault(); $('btnCopy').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='x'){ e.preventDefault(); $('btnCut').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='v'){ e.preventDefault(); $('btnPaste').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='s'){ e.preventDefault(); $('btnSave').click(); return; }
  if(state.mode==='paint'){
    if(e.key==='['||e.key===']'){ const f=e.key===']'?1.15:1/1.15; brush.size=Math.max(8,Math.min(420,Math.round(brush.size*f))); $('bbSize').value=brush.size; $('bbSizeV').textContent=brush.size; markDirty(); e.preventDefault(); return; }
    if(e.key==='b'||e.key==='B'){ $('bbBrush').onclick(); e.preventDefault(); return; }
    if(e.key==='e'||e.key==='E'){ $('bbEraser').onclick(); e.preventDefault(); return; }
  }
  const o=obj(state.selObj);
  if(o){
    // --- MDL16 objects: «,» «.» layers · «S» shift mode (live adjust over the terrain) ---
    if(isMdlKey(o.path)){
      const md=mdlData.get(o.path);
      if(!md){ ensureMdl(o.path).then(()=>markDirty()); }
      else if(md.frames.length){
        if(o.layer!=null && o.layer>=md.frames.length) o.layer=0;
        if(e.key==='s'||e.key==='S'){
          if(o.layer==null) o.layer=0;   // shift adjustment needs a concrete frame
          shiftAdjust=!shiftAdjust;
          toast(shiftAdjust?'🎯 Modo SHIFT — «,» y «.» ajustan el desplazamiento · «S» para salir':'🧩 Modo capas — «,» y «.» cambian de capa · «S» para ajustar shift');
          markDirty(); e.preventDefault(); return;
        }
        if(e.key==='d'||e.key==='D'){
          // DIAGNOSTICS: raw '01 32 10' signatures vs accepted frames (exposes false positives
          // rejected by _tableOK) + per-frame table. For hunting decoder edge cases.
          const info=state.files.get(o.path);
          info.file.arrayBuffer().then(buf=>{
            const dd=new Uint8Array(buf); let sig=0;
            for(let i=0;i+2<dd.length;i++) if(dd[i]===0x01&&dd[i+1]===0x32&&dd[i+2]===0x10) sig++;
            const rows=md.frames.map((f,i)=>({frame:i, at:'0x'+(f.at||0).toString(16), W:f.width, H:f.height,
              posX:f.posX, posY:f.posY, sizes:(f.sizes||[]).join('/'), obj:f.objOpaque, sil:f.silOpaque,
              sombra:f.isShadow?'SÍ':'·', anim:f.dup?'DUP':'·'}));
            console.log(`MDL16 «${info.name||o.path}» · ${dd.length} bytes · firmas 01 32 10: ${sig} · frames aceptados: ${md.frames.length}`);
            console.table(rows);
            toast(`🔎 Diagnóstico en consola (F12) · firmas ${sig} · aceptados ${md.frames.length}`);
          });
          e.preventDefault(); return;
        }
        if(e.key===','||e.key==='.'){
          const dir=(e.key==='.')?1:-1;
          if(!e.repeat) pushUndo();   // undo only once even while the key is held
          if(shiftAdjust){
            if(o.layer==null) o.layer=0;
            const W=md.frames[o.layer].width;
            const cur=(o.shift==null?md.frames[o.layer].shift:o.shift);
            o.shift=((cur+dir)%W+W)%W;
            toast(`Shift ${o.shift}/${W}`);
          } else {
            // cycle: Merged (all layers) → layer 1 → … → layer N → Merged
            const N=md.frames.length;
            const idx=(o.layer==null)?(dir>0?0:N-1):o.layer+dir;
            o.layer=(idx<0||idx>=N)?null:idx;
            let nw,nh;
            if(o.layer==null){ mdlMergedCanvas(o.path); const me=mdlData.get(o.path); nw=me.mainW||md.frames[0].width; nh=me.mainH||md.frames[0].rows.length; }  // box = main frame
            else { o.shift=md.frames[o.layer].shift; nw=md.frames[o.layer].width; nh=md.frames[o.layer].rows.length; }
            { const cx=o.x+o.w/2, cy=o.y+o.h/2; o.w=nw; o.h=nh; o.x=Math.round(cx-o.w/2); o.y=Math.round(cy-o.h/2); }
            toast(o.layer==null?`Unido (todas las capas como el juego)`:`Capa ${o.layer+1}/${N} · ${md.frames[o.layer].width}×${md.frames[o.layer].rows.length}`);
          }
          markDirty(); renderMinimap(); updateStatus(); e.preventDefault(); return;
        }
      }
    }
    const step=e.shiftKey?1:8; let mv=false; const sel=selection();
    if((e.ctrlKey||e.metaKey) && !e.altKey){                        // clipboard and select-all
      const k=e.key.toLowerCase();
      if(k==='c'){ $('btnCopy').onclick(); e.preventDefault(); return; }
      if(k==='x'){ $('btnCut').onclick();  e.preventDefault(); return; }
      if(k==='v'){ $('btnPaste').onclick(); e.preventDefault(); return; }
      if(k==='a'){ selectMany(state.map.objects.filter(o=>effVisible(o)).map(o=>o.id),false); e.preventDefault(); return; }
    }
    if(e.key==='ArrowUp'){ for(const s of sel) s.y-=step; mv=true; } else if(e.key==='ArrowDown'){ for(const s of sel) s.y+=step; mv=true; }
    else if(e.key==='ArrowLeft'){ for(const s of sel) s.x-=step; mv=true; } else if(e.key==='ArrowRight'){ for(const s of sel) s.x+=step; mv=true; }
    else if((e.key==='h'||e.key==='H') && !e.ctrlKey && !e.metaKey){ pushUndo(); for(const s of sel) s.flipH=!s.flipH; mv=true; }
    else if((e.key==='v'||e.key==='V') && !e.ctrlKey && !e.metaKey){ pushUndo(); for(const s of sel) s.flipV=!s.flipV; mv=true; }
    else if((e.key==='a'||e.key==='A') && !e.ctrlKey && !e.metaKey){ $('btnAlign').onclick(); e.preventDefault(); return; }
    else if(e.key==='Delete'||e.key==='Backspace'){ deleteSelection(); e.preventDefault(); return; }
    if(mv){ e.preventDefault(); markDirty(); renderMinimap(); updateStatus(); }
  }
});
window.addEventListener('keyup', e=>{ if(e.code==='Space'){ spaceDown=false; if(!dragMode) stage.dataset.mode=state.mode; } });

