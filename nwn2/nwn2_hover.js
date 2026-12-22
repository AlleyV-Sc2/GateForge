"use strict";
/* ============================================================ NWN2 · the variations of a model, at a glance (v13.3)
   Resting the pointer on a NWN2 model — in Files or on the map — shows a sheet with a picture of every variation of
   its group, numbered in the order of «,» and «.». The one marked in gold is the one the next drop brings (Files) or
   the one the object has now (map). It never catches the mouse and goes away when the pointer leaves, clicks or scrolls.
   · Pictures are read one at a time while the sheet is open (some renders are 6 000 px wide), cropped to what is drawn
     and kept small, so the second time they are there at once.
   · NWN1's loose objects (nwn/nwn_placeable.js, v13.4) use the same sheet: their 8 turns, drawn from the game. */
const NWN2HOVER=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const SIDE=144, WAIT_LIST=350, WAIT_MAP=800, GAP=6, KEEP=1500;
  const thumbs=new Map();                                       // key → canvas (cropped, at most SIDE px) or null
  let box=null, cur=null, timer=0, at=[0,0], job=0;             // cur = {g, key, obj, el}

  const P1=()=> typeof NWNP!=='undefined' && NWNP.ready? NWNP : null;
  // what the sheet shows for a key: {g, name, keys, sub, first (the one marked in the list)}
  function about(key){
    const p=P1(); if(p && p.isKey(key)){ const t=p.turns(key), s=p.parse(key); return {g:'nwnp:'+s.model+'@'+s.style, name:t.name, keys:t.keys, sub:X('8 giros','8 turns'), plc:true}; }
    const w=NWN2.ready && NWN2.where(key); if(!w) return null; const gr=NWN2.groups.get(w.g), n=gr.models.length;
    return {g:w.g, name:w.g.replace(/^PLC_[A-Za-z]+_/,'').replace(/^D0\d_/,''), keys:gr.models.map(m=>m.keys[0]), sub: n===1? X('sin variaciones','no variations') : n+' '+X('variaciones','variations')};
  }
  async function thumb(key){
    if(thumbs.has(key)) return thumbs.get(key);
    const info=state.files.get(key), p=P1(); let c=null;
    try{
      const bm= p && p.isKey(key)? await p.picture(key) : await createImageBitmap(info.file), W=bm.width, H=bm.height, k=Math.min(1,256/Math.max(W,H));
      const w=Math.max(1,Math.round(W*k)), h=Math.max(1,Math.round(H*k)), s=document.createElement('canvas'); s.width=w; s.height=h;
      const x=s.getContext('2d',{willReadFrequently:true}); x.drawImage(bm,0,0,w,h);
      const d=x.getImageData(0,0,w,h).data; let x0=w,y0=h,x1=-1,y1=-1;
      for(let j=0;j<h;j++) for(let i=0;i<w;i++) if(d[(j*w+i)*4+3]>12){ if(i<x0)x0=i; if(i>x1)x1=i; if(j<y0)y0=j; if(j>y1)y1=j; }
      if(x1<0){ x0=y0=0; x1=w-1; y1=h-1; }
      const sx=Math.max(0,(x0-1)/k), sy=Math.max(0,(y0-1)/k), sw=Math.min(W-sx,(x1-x0+3)/k), sh=Math.min(H-sy,(y1-y0+3)/k), z=Math.min(1,SIDE/Math.max(sw,sh));
      c=document.createElement('canvas'); c.width=Math.max(1,Math.round(sw*z)); c.height=Math.max(1,Math.round(sh*z));
      const q=c.getContext('2d'); q.imageSmoothingQuality='high'; q.drawImage(bm,sx,sy,sw,sh,0,0,c.width,c.height); if(bm.close) bm.close();
    }catch(e){ console.warn('NWN2 '+key,e); c=null; }
    if(thumbs.size>=KEEP) thumbs.delete(thumbs.keys().next().value);
    thumbs.set(key,c); return c;
  }

  function hide(){ clearTimeout(timer); timer=0; cur=null; job++; if(box) box.hidden=true; }
  // the variation to mark: the object's, or the one the next drop brings
  const chosen=()=>{ if(cur.a.plc) return cur.obj? (NWNP.parse(cur.obj.path)||{dir:-1}).dir : NWNP.S.last.dir;
    if(cur.obj){ const w=NWN2.where(cur.obj.path); return w && w.g===cur.g? w.mi : -1; } return (NWN2.S.last.get(cur.g)||{mi:0}).mi; };
  function mark(){ if(!box || box.hidden || !cur) return; const m=chosen(); box.querySelectorAll('.nvh-c').forEach((el,i)=>el.classList.toggle('on',i===m)); }

  async function show(t){
    const A=t.a; cur=t; const me=++job, n=A.keys.length;
    if(!box){ box=document.createElement('div'); box.id='nwn2Hover'; box.className='nvh'; document.body.appendChild(box); }
    // columns and cell size: as big as fits in the window, never over the list
    const r=t.el? t.el.getBoundingClientRect() : null, right= r? innerWidth-r.right : innerWidth, wide= r? Math.max(right, r.left)-24 : innerWidth-40, high=innerHeight-90;
    let cell=SIDE, cols=1; for(;cell>44;cell-=10){ cols=Math.min(n,Math.max(1,Math.min(7,Math.floor((wide-20)/(cell+GAP))))); if(Math.ceil(n/cols)*(cell+18+GAP)<=high) break; }
    const need=Math.max(Math.ceil(n/Math.max(1,Math.floor(high/(cell+18+GAP)))), Math.ceil(Math.sqrt(n*1.3))); cols=Math.max(1,Math.min(cols,need));
    box.innerHTML=`<div class="nvh-h"><b></b><span>${A.sub}</span></div><div class="nvh-g" style="grid-template-columns:repeat(${cols},${cell}px)">${A.keys.map((m,i)=>`<div class="nvh-c"><div class="nvh-p" style="height:${cell}px"></div><i>${i+1}</i></div>`).join('')}</div>`;
    box.querySelector('b').textContent=A.name; box.hidden=false; mark(); place(r);
    const P=box.querySelectorAll('.nvh-p');
    for(let i=0;i<n;i++){ const c=await thumb(A.keys[i]); if(me!==job) return;
      if(!c){ P[i].textContent='⚠'; continue; }
      const v=document.createElement('canvas'); v.width=c.width; v.height=c.height; v.getContext('2d').drawImage(c,0,0); P[i].appendChild(v); }
  }
  function place(r){
    const w=box.offsetWidth, h=box.offsetHeight; let x, y;
    if(r){ x= innerWidth-r.right>=r.left? r.right+10 : r.left-w-10; y=r.top+r.height/2-h/2; }
    else { x= at[0]+28+w<innerWidth-6? at[0]+28 : at[0]-28-w; y=at[1]-h/2; }
    box.style.left=Math.max(6,Math.min(innerWidth-w-6,x))+'px'; box.style.top=Math.max(6,Math.min(innerHeight-h-6,y))+'px';
  }

  function onMove(e){
    if((!NWN2.ready && !P1()) || e.pointerType==='touch') return;
    if(e.buttons){ hide(); return; }
    const row= e.target.closest && e.target.closest('.tfile');
    if(row){
      if(cur && cur.el===row) return;
      const warm= !!(box && !box.hidden); hide(); const a=about(row.dataset.key); if(!a) return;
      cur={g:a.g, a, el:row}; timer=setTimeout(()=>{ if(row.isConnected) show({g:a.g, a, el:row}); }, warm? 80 : WAIT_LIST); return; }
    if(e.target===canvasEl() && state.mode==='place'){
      if(cur && cur.obj && box && !box.hidden && Math.hypot(e.clientX-at[0],e.clientY-at[1])<14) return;   // a shaky hand
      hide(); at=[e.clientX,e.clientY]; const b=e.target.getBoundingClientRect(), px=e.clientX-b.left, py=e.clientY-b.top;
      timer=setTimeout(()=>{ if(state.mode!=='place') return; const o=hitObject(cam.x+px/cam.zoom, cam.y+py/cam.zoom); if(!o || !(NWN2.isObj(o) || (P1() && P1().isObj(o)))) return;
        const a=about(o.path); if(a && a.keys.length>1) show({g:a.g, a, obj:o}); }, WAIT_MAP); return; }
    if(cur || timer) hide();
  }
  const canvasEl=()=>$('canvas');
  addEventListener('pointermove',onMove,{passive:true});
  for(const ev of ['pointerdown','wheel','blur']) addEventListener(ev, e=>{ if(ev!=='blur' || e.target===window) hide(); },{capture:true,passive:true});
  document.documentElement.addEventListener('pointerleave',hide);
  // «,» «.» with the sheet open on the map: the mark follows; any other key closes it
  addEventListener('keydown',e=>{ if(!cur && !timer) return; if((e.key===','||e.key==='.') && cur && cur.obj){ for(const ms of [60,250,600]) setTimeout(mark,ms); return; } if(!['Shift','Control','Alt'].includes(e.key)) hide(); },true);
  return { hide, thumb, get open(){ return !!(box && !box.hidden); }, get group(){ return cur && cur.g; } };
})();
