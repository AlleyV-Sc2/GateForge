"use strict";
/* ============================================================ KEYBOARD */
window.addEventListener('keydown', e=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'||e.target.tagName==='TEXTAREA'||e.target.isContentEditable) return;
  if(e.code==='Space'){ spaceDown=true; if(!dragMode) stage.dataset.mode='pan'; e.preventDefault(); return; }
  const ctrl=e.ctrlKey||e.metaKey;
  if(ctrl&&e.key.toLowerCase()==='z'){ e.preventDefault(); $('btnUndo').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='y'){ e.preventDefault(); $('btnRedo').click(); return; }
  // game areas: Ctrl+C / Ctrl+V / Ctrl+D copy, paste and duplicate the selected record
  if(ctrl && state.mode==='area' && typeof IEAREA!=='undefined' && state.map.ie && 'cvd'.includes(e.key.toLowerCase()) && IEAREA.key(e)){ e.preventDefault(); return; }
  if(ctrl&&e.key.toLowerCase()==='c'){ e.preventDefault(); $('btnCopy').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='x'){ e.preventDefault(); $('btnCut').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='v'){ e.preventDefault(); $('btnPaste').click(); return; }
  if(ctrl&&e.key.toLowerCase()==='s'){ e.preventDefault(); $('btnSave').click(); return; }
  // K: curb brush from any mode (Shift+K: a new curb layer)
  if(!ctrl && !e.altKey && (e.key==='k'||e.key==='K') && typeof CURB!=='undefined'){ e.preventDefault(); CURB.shortcut(e.shiftKey); return; }
  if(state.mode==='paint'){ if(PAINT.key(e)){ e.preventDefault(); return; } }
  if(state.mode==='area'){ if(AREA.key(e)) e.preventDefault(); return; }       // objects are not edited in area mode
  if(ctrl && !e.altKey && e.key.toLowerCase()==='a'){ selectMany(state.map.objects.filter(o=>effVisible(o)).map(o=>o.id),false); e.preventDefault(); return; }   // also with nothing chosen
  const o=obj(state.selObj);
  if(o){
    if((e.key==='l'||e.key==='L') && !e.ctrlKey && !e.metaKey && !e.altKey){ if(OLIT.isOpen) OLIT.toggle(false); else OLIT.show(); e.preventDefault(); return; }   // light and colour
    if(ZORDER.key(e)){ e.preventDefault(); return; }            // + - in front / behind · Shift: of everything · 0 automatic
    // --- NWN2 renders: «,» «.» previous / next variation of the group · R / Shift+R turn 45° ---
    if(typeof NWN2!=='undefined' && NWN2.isObj(o) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key===','||e.key==='.'||e.key==='r'||e.key==='R')){
      if(!e.repeat) pushUndo(); const sel=selection().filter(NWN2.isObj);
      if(e.key===','||e.key==='.') NWN2.cycle(sel, e.key==='.'? 1 : -1); else NWN2.rotate(sel, e.shiftKey? -1 : 1);
      e.preventDefault(); return; }
    // --- NWN placeables: «,» «.» / R / Shift+R turn 45° · E the texture styles window ---
    if(typeof NWNP!=='undefined' && NWNP.isObj(o) && !e.ctrlKey && !e.metaKey && !e.altKey && [',','.','r','R','e','E'].includes(e.key)){
      if(e.key==='e'||e.key==='E') NWNP.styles(); else { if(!e.repeat) pushUndo(); NWNP.turn(selection().filter(NWNP.isObj), e.key===','? -1 : e.key==='.'? 1 : e.shiftKey? -1 : 1); }
      e.preventDefault(); return; }
    // --- NWN interior pieces: E the texture styles window ---
    if(typeof NWNI!=='undefined' && NWNI.isObj(o) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key==='e'||e.key==='E')){ NWNI.styles(); e.preventDefault(); return; }
    // --- NWN interior pieces: C the view of the whole map (from the corner, as in BG · straight on) ---
    if(typeof NWNI!=='undefined' && NWNI.isObj(o) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key==='c'||e.key==='C')){ if(!e.repeat) NWNI.changeView(); e.preventDefault(); return; }
    // --- NWN interior pieces: «,» «.» / R / Shift+R turn 90° · W / Shift+W the front wall (half · whole · taken away) · F / Shift+F the floor ---
    if(typeof NWNI!=='undefined' && NWNI.isObj(o) && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key===','||e.key==='.'||e.key==='r'||e.key==='R'||e.key==='w'||e.key==='W'||e.key==='f'||e.key==='F')){
      if(!e.repeat) pushUndo(); const sel=selection().filter(NWNI.isObj);
      if(e.key==='w'||e.key==='W') NWNI.wall(sel, e.shiftKey? -1 : 1);
      else if(e.key==='f'||e.key==='F') NWNI.floor(sel, e.shiftKey? -1 : 1);
      else NWNI.turn(sel, e.key===','? -1 : e.key==='.'? 1 : e.shiftKey? -1 : 1);
      e.preventDefault(); return; }
    // --- MDL16 objects: «,» «.» change the STATE (Idle, Open, Closed…) · «D» sequence table in the console ---
    if(isMdlKey(o.path) && (e.key===','||e.key==='.'||e.key==='d'||e.key==='D')){
      const md=mdlData.get(o.path);
      if(!md){ ensureMdl(o.path).then(()=>markDirty()); e.preventDefault(); return; }
      if(e.key==='d'||e.key==='D'){
        const S=mdlSprite(o.path,o.seq), chain=S? S.parts.map(p=>p.name).join(' → ') : '';
        console.log(`MDL16 «${o.path}» · estado «${S&&S.seq?S.seq.name:'?'}» · partes: ${chain}`);
        console.table((md.seqs||[]).map((q,i)=>({n:i, secuencia:q.name, fotogramas:q.frames.length, siguiente:q.shadowIdx,
          suelo:q.onGround?'sí':'', sombra:q.isShadow?'sí':'', soloEditor:q.editorOnly?'sí':'', ordenY:q.sortY, cortes:q.cuts.length, mezcla:q.blit})));
        toast('🔎 Tabla de secuencias en la consola (F12)');
        e.preventDefault(); return;
      }
      const st=mdlStates(md);
      if(st.length<2){ toast(state.lang==='en'? 'This model has only one state' : 'Este modelo solo tiene un estado'); e.preventDefault(); return; }
      const cur=MDLSEQ.pick(md.seqs, o.seq); let k=st.indexOf(cur); if(k<0) k=0;
      k=(k+(e.key==='.'?1:-1)+st.length)%st.length;
      if(!e.repeat) pushUndo();
      const name=md.seqs[st[k]].name;
      if(mdlSetSeq(o, name)) toast(`Estado: ${name}  (${k+1}/${st.length})`);
      markDirty(); renderMinimap(); updateStatus(); e.preventDefault(); return;
    }
    const step=e.shiftKey?1:8; let mv=false; const sel=selection();
    if((e.ctrlKey||e.metaKey) && !e.altKey){                        // clipboard and select-all
      const k=e.key.toLowerCase();
      if(k==='c'){ $('btnCopy').onclick(); e.preventDefault(); return; }
      if(k==='x'){ $('btnCut').onclick();  e.preventDefault(); return; }
      if(k==='v'){ $('btnPaste').onclick(); e.preventDefault(); return; }
      if(k==='a'){ selectMany(state.map.objects.filter(o=>effVisible(o)).map(o=>o.id),false); e.preventDefault(); return; }
    }
    const P2=typeof POR2!=='undefined'? POR2 : null, NI=typeof NWNI!=='undefined'? NWNI : null;
    const tile=s=>NI && NI.isObj(s) && !e.shiftKey && sel.every(NI.isObj);                       // NWN interior pieces move a whole tile
    const sx=s=>P2&&P2.isPiece(s)? P2.PW : tile(s)? NI.PITCH[0] : step, sy=s=>P2&&P2.isPiece(s)? P2.PH : tile(s)? Math.round(NI.PITCH[1]) : step;   // rooms move a whole room
    const was=new Map(P2? sel.filter(s=>P2.isPiece(s)).map(s=>[s,[s.x,s.y]]) : []), selSet=new Set(sel);
    const snap=()=>{ if(NI){ NI.objsMoved(sel); NWNP.objsMoved(sel); } if(P2){ for(const s of sel) if(P2.isPiece(s)){ P2.snapObj(s); const [fx,fy]=was.get(s); P2.pieceMoved(s,fx,fy,selSet); } P2.objsMoved(sel); } };
    const p2=s=>(P2 && (P2.isPiece(s) || P2.isObj(s))) || (typeof TOEE!=='undefined' && TOEE.isObj(s)) || (typeof NWN2!=='undefined' && NWN2.isObj(s)) || (NI && (NI.isObj(s) || NWNP.isObj(s)));   // drawn in 3D (or with its own light): not mirrored
    if(/^Arrow/.test(e.key) && sel.some(s=>tile(s) && NI.viewOf(s))){                              // seen from the corner: the next tile is along a diagonal (↑ up right, ↓ down left, ← up left, → down right)
      const [ax,ay]={ArrowUp:[1,-1], ArrowDown:[-1,1], ArrowLeft:[-1,-1], ArrowRight:[1,1]}[e.key], dx=Math.round(ax*NI.HALF[0]), dy=Math.round(ay*NI.HALF[1]);
      for(const s of sel){ s.x+=dx; s.y+=dy; } snap(); e.preventDefault(); markDirty(); renderMinimap(); updateStatus(); return; }
    if(e.key==='ArrowUp'){ for(const s of sel) s.y-=sy(s); snap(); mv=true; } else if(e.key==='ArrowDown'){ for(const s of sel) s.y+=sy(s); snap(); mv=true; }
    else if(e.key==='ArrowLeft'){ for(const s of sel) s.x-=sx(s); snap(); mv=true; } else if(e.key==='ArrowRight'){ for(const s of sel) s.x+=sx(s); snap(); mv=true; }
    else if((e.key==='h'||e.key==='H') && !e.ctrlKey && !e.metaKey){ pushUndo(); for(const s of sel) if(!p2(s)) s.flipH=!s.flipH; mv=true; }
    else if((e.key==='v'||e.key==='V') && !e.ctrlKey && !e.metaKey){ pushUndo(); for(const s of sel) if(!p2(s)) s.flipV=!s.flipV; mv=true; }
    else if((e.key==='r'||e.key==='R') && !e.ctrlKey && !e.metaKey && !e.altKey && P2 && sel.some(s=>P2.isObj(s))){   // turn Pool of Radiance objects
      if(!e.repeat) pushUndo(); P2.rotateSel(sel, e.shiftKey? 15 : -15); e.preventDefault(); return; }
    else if((e.key==='r'||e.key==='R') && !e.ctrlKey && !e.metaKey && !e.altKey && typeof TOEE!=='undefined' && sel.some(s=>TOEE.isObj(s))){   // turn ToEE objects
      if(!e.repeat) pushUndo(); TOEE.rotateSel(sel, e.shiftKey? 45 : -45); e.preventDefault(); return; }
    else if((e.key==='PageUp'||e.key==='PageDown') && P2 && sel.some(s=>P2.isObj(s))){            // raise / lower them (on a table, on a wall…)
      if(!e.repeat) pushUndo(); P2.raiseSel(sel, (e.key==='PageUp'? 1 : -1)*(e.shiftKey? 1 : 10)); e.preventDefault(); return; }
    else if((e.key==='a'||e.key==='A') && !e.ctrlKey && !e.metaKey){ $('btnAlign').onclick(); e.preventDefault(); return; }
    else if(e.key==='Delete'||e.key==='Backspace'){ deleteSelection(); e.preventDefault(); return; }
    if(mv){ e.preventDefault(); markDirty(); renderMinimap(); updateStatus(); }
  }
});
window.addEventListener('keyup', e=>{ if(e.code==='Space'){ spaceDown=false; if(!dragMode) stage.dataset.mode=state.mode; } });

