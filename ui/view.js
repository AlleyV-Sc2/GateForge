"use strict";
/* ============================================================ VIEW (v8): zoom, grid, side panels, full screen, status bar
   · Zoom from 5 % to 400 % (it stopped at 100 %): − / + / % (click: 100 %) / fit in the status bar, the wheel,
     Ctrl++ Ctrl+- Ctrl+1 (100 %) Ctrl+0 (fit). Above 100 % the pixels show sharp (no smoothing).
   · Grid on / off (Ctrl+'), remembered. Background dark · checkerboard · light. Side panels (Tab).
   · The status bar under the editor: size, cell, selection · what the current mode does · view buttons. */
const GFVIEW=(()=>{
  const ZMIN=0.05, ZMAX=4;
  const LS={ get:(k,d)=>{ try{ const v=localStorage.getItem(k); return v==null? d : JSON.parse(v); }catch(_e){ return d; } }, set:(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(_e){} } };
  state.showGrid=LS.get('gf.grid',true);
  let panelsOn=true;
  const clampZ=z=>Math.max(ZMIN,Math.min(ZMAX,z));
  function zoomAt(z, mx, my){
    const W=cv.clientWidth||800, H=cv.clientHeight||600; if(mx==null){ mx=W/2; my=H/2; }
    const wx=s2wX(mx), wy=s2wY(my); cam.zoom=clampZ(z); cam.x=wx-mx/cam.zoom; cam.y=wy-my/cam.zoom;
    markDirty(); renderMinimap(); sync();
  }
  // snap to round steps when the zoom passes them (100 %, 50 %, 200 %…)
  const STEPS=[0.05,0.0625,0.083,0.1,0.125,0.167,0.2,0.25,0.333,0.5,0.667,0.75,1,1.5,2,3,4];
  function zoomBy(f){
    const z=cam.zoom; let n;
    if(f>1) n=STEPS.find(s=>s>z*1.01) || ZMAX; else n=[...STEPS].reverse().find(s=>s<z/1.01) || ZMIN;
    zoomAt(n);
  }
  const zoomTo=z=>zoomAt(z);
  function fit(){ if(typeof fitView==='function'){ fitView(); markDirty(); renderMinimap(); sync(); } }
  const grid=()=> state.showGrid!==false;
  function toggleGrid(){ state.showGrid=!grid(); LS.set('gf.grid',state.showGrid); markDirty(); sync(); toast(grid()? '▦ '+(state.lang==='en'?'Grid on':'Cuadrícula visible') : '▦ '+(state.lang==='en'?'Grid off':'Cuadrícula oculta')); }
  const panels=()=>panelsOn;
  function togglePanels(){ panelsOn=!panelsOn; $('body').classList.toggle('panels-off',!panelsOn); requestAnimationFrame(()=>{ resizeCanvas(); markDirty(); }); sync(); }
  function fullscreen(){ if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); else document.documentElement.requestFullscreen().catch(()=>{}); }
  let lastZ=-1;
  function sync(){
    const z=$('vcZoom'); if(z){ const p=cam.zoom*100; z.textContent=(p<10? p.toFixed(1) : Math.round(p))+'%'; }
    lastZ=cam.zoom;
    const g=$('vcGrid'); if(g) g.setAttribute('aria-pressed', grid());
    const p=$('vcPanels'); if(p) p.setAttribute('aria-pressed', !panelsOn);
    const b=$('btnBg'); if(b) b.dataset.bg=bgMode;
  }
  function loop(){ if(cam.zoom!==lastZ) sync(); requestAnimationFrame(loop); }

  // the wheel zooms up to 400 % too (ui/mouse.js stopped at 100 %): this listener runs first and does it
  cv.addEventListener('wheel', e=>{
    e.preventDefault(); e.stopImmediatePropagation();
    const r=cv.getBoundingClientRect(), f=e.deltaY<0? 1.12 : 1/1.12;
    zoomAt(cam.zoom*f, e.clientX-r.left, e.clientY-r.top);
  }, {passive:false, capture:true});
  // sharp pixels above 100 %
  if(typeof draw==='function'){ const d0=draw; draw=function(){ try{ ctx.imageSmoothingEnabled= cam.zoom<=1.01; }catch(_e){} return d0.apply(this,arguments); }; }

  function wire(){
    $('vcIn').onclick=()=>zoomBy(1.25); $('vcOut').onclick=()=>zoomBy(1/1.25);
    $('vcZoom').onclick=()=>zoomTo(1); $('vcFit').onclick=fit;
    $('vcGrid').onclick=toggleGrid; $('vcPanels').onclick=togglePanels;
    const b=$('btnBg'), old=b.onclick; b.onclick=()=>{ if(old) old(); sync(); };
    document.addEventListener('fullscreenchange', ()=>requestAnimationFrame(()=>{ resizeCanvas(); markDirty(); }));
    sync(); loop();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',wire); else wire();
  return { zoomBy, zoomTo, zoomAt, fit, grid, toggleGrid, panels, togglePanels, fullscreen, sync, ZMAX, ZMIN };
})();
