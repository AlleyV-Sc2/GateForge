"use strict";
/* ===================== DEVELOP (final colour grade of the whole map) =====================
   Levels · exposure · midtones (gamma) · contrast · warmth · saturation, applied to the
   finished map (terrain + objects). The screen previews it through an SVG filter; the
   PNG/TIS export bakes the very same maths on the CPU (identical 256-entry LUTs + the
   standard saturate matrix), so what you see is what goes into the game. */
const DEV = (()=>{
  const D0={blk:0,wht:255,exp:0,gam:100,con:0,warm:0,sat:0,on:true};
  const P=()=>{ const m=state.map; if(!m.develop) m.develop={...D0}; return m.develop; };
  const neutral=p=>p.blk===0&&p.wht===255&&!p.exp&&p.gam===100&&!p.con&&!p.warm&&!p.sat;
  function active(){ const p=state.map.develop; return !!(p && p.on!==false && !neutral(p)); }
  // per-channel LUTs (R,G,B)
  function luts(p){
    p=p||P(); const out=[new Uint8Array(256),new Uint8Array(256),new Uint8Array(256)];
    const f=Math.pow(2,p.exp/100*1.5), g=Math.max(0.05,p.gam/100), c=p.con/100, cf= c>=0 ? 1/(1-c*0.85) : 1+c, w=p.warm/100;
    const chMul=[1+w*0.14, 1+w*0.03, 1-w*0.16];
    for(let ch=0;ch<3;ch++) for(let i=0;i<256;i++){
      let x=(i-p.blk)/Math.max(1,p.wht-p.blk); x=x<0?0:x>1?1:x;
      x*=f; x=x>1?1:x; x=Math.pow(x,1/g); x=(x-0.5)*cf+0.5; x*=chMul[ch];
      out[ch][i]=Math.round((x<0?0:x>1?1:x)*255);
    }
    return out;
  }
  // saturate matrix exactly as SVG feColorMatrix type="saturate"
  function satM(s){ return [0.213+0.787*s, 0.715-0.715*s, 0.072-0.072*s, 0.213-0.213*s, 0.715+0.285*s, 0.072-0.072*s, 0.213-0.213*s, 0.715-0.715*s, 0.072+0.928*s]; }
  /* ---- SVG filter for the on-screen preview */
  let svgOk=null;
  function ensureSvg(){
    let s=document.getElementById('lhDevSvg'); if(s) return s;
    s=document.createElementNS('http://www.w3.org/2000/svg','svg'); s.id='lhDevSvg'; s.setAttribute('width','0'); s.setAttribute('height','0');
    s.style.cssText='position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    s.innerHTML='<filter id="lhDev" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%"><feComponentTransfer id="lhDevCT"><feFuncR type="table"/><feFuncG type="table"/><feFuncB type="table"/></feComponentTransfer><feColorMatrix id="lhDevCM" type="saturate" values="1"/></filter>';
    document.body.appendChild(s); return s;
  }
  let lastKey='';
  function updateSvg(){
    const p=P(), key=JSON.stringify(p); if(key===lastKey) return; lastKey=key; ensureSvg();
    const L=luts(p), f=document.querySelectorAll('#lhDevCT > *');
    for(let ch=0;ch<3;ch++) f[ch].setAttribute('tableValues', Array.from(L[ch],v=>(v/255).toFixed(4)).join(' '));
    document.getElementById('lhDevCM').setAttribute('values', String(Math.max(0,1+p.sat/100)));
  }
  function filterCss(){ updateSvg(); return 'url(#lhDev)'; }
  /* ---- CPU path (export, auto, tests) */
  function applyImageData(d, p){
    p=p||P(); const L=luts(p), s=Math.max(0,1+p.sat/100), M=satM(s), doSat=Math.abs(s-1)>1e-6, R=L[0],G=L[1],B=L[2];
    for(let i=0;i<d.length;i+=4){ let r=R[d[i]], g=G[d[i+1]], b=B[d[i+2]];
      if(doSat){ const r2=M[0]*r+M[1]*g+M[2]*b, g2=M[3]*r+M[4]*g+M[5]*b, b2=M[6]*r+M[7]*g+M[8]*b;
        r=r2<0?0:r2>255?255:Math.round(r2); g=g2<0?0:g2>255?255:Math.round(g2); b=b2<0?0:b2>255?255:Math.round(b2); }
      d[i]=r; d[i+1]=g; d[i+2]=b; }
    return d;
  }
  // bakes the grade into a canvas, strip by strip (works on export-sized canvases)
  async function bake(cv, onProgress){
    if(!active()) return; const c=cv.getContext('2d',{willReadFrequently:true}), W=cv.width, H=cv.height, S=256;
    for(let y=0;y<H;y+=S){ const h=Math.min(S,H-y), im=c.getImageData(0,0+y,W,h); applyImageData(im.data); c.putImageData(im,0,y);
      if(onProgress) onProgress(y/H); await new Promise(r=>setTimeout(r,0)); }
  }
  // small render of the whole map (terrain + objects) for statistics
  function preview(maxSide){
    const m=state.map, W=mapPxW(m), H=mapPxH(m), k=Math.max(1,Math.max(W,H)/(maxSide||640));
    const cv=document.createElement('canvas'); cv.width=Math.max(1,Math.round(W/k)); cv.height=Math.max(1,Math.round(H/k));
    const c=cv.getContext('2d',{willReadFrequently:true}); c.fillStyle=m.bgColor||'#000'; c.fillRect(0,0,cv.width,cv.height);
    if(terrainCanvas.width) c.drawImage(terrainCanvas,0,0,cv.width,cv.height);
    c.save(); c.scale(1/k,1/k);
    paintObjects(c, m.objects.filter(effVisible), 1, v=>v, v=>v, k=>state.imgCache.get(k), null);
    c.restore(); return cv;
  }
  function lumaStats(cv){
    const d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,cv.width,cv.height).data, h=new Uint32Array(256); let n=0,sum=0;
    for(let i=0;i<d.length;i+=4){ const y=Math.round(0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2]); h[y]++; n++; sum+=y; }
    const pct=q=>{ let a=0; for(let i=0;i<256;i++){ a+=h[i]; if(a>=q*n) return i; } return 255; };
    return { mean:sum/Math.max(1,n), median:pct(0.5), p005:pct(0.005), p995:pct(0.995), hist:h };
  }
  function auto(){
    const st=lumaStats(preview(640)), p=P();
    p.blk=Math.max(0,Math.min(60,st.p005)); p.wht=Math.min(255,Math.max(180,st.p995));
    if(p.wht-p.blk<40){ p.blk=0; p.wht=255; }
    return st;
  }
  /* ---- panel (inside the terrain properties, section "Map") */
  const SL=[['blk',0,128,v=>v],['wht',128,255,v=>v],['exp',-100,100,v=>(v>0?'+':'')+(v/100*1.5).toFixed(2)+' EV'],['gam',20,300,v=>(v/100).toFixed(2)],['con',-100,100,v=>v],['warm',-100,100,v=>v],['sat',-100,100,v=>v]];
  function panelHtml(){
    const p=P();
    return `<div class="tp-sub">🎞 ${t('dv_title')} <label style="margin-left:auto;font-weight:400"><input type="checkbox" id="dvOn" ${p.on!==false?'checked':''}> ${t('dv_on')}</label></div>`+
      SL.map(([k,mn,mx,fmt])=>`<label class="tp-row"><span>${t('dv_'+k)}</span><input type="range" id="dv_${k}" min="${mn}" max="${mx}" step="1" value="${p[k]}"><output id="dv_${k}V">${fmt(p[k])}</output></label>`).join('')+
      `<div class="tp-btns"><button class="mini-btn" id="dvAuto" title="${t('dv_auto_t')}">✨ ${t('dv_auto')}</button><button class="mini-btn" id="dvReset">${t('tp_reset')}</button></div>
       <div class="tp-note" id="dvInfo"></div>`;
  }
  function refresh(){ lastKey=''; markDirty(); renderMinimap(); }
  function wire(){
    const p=P();
    for(const [k,,,fmt] of SL){ const el=$('dv_'+k); if(!el) continue;
      el.oninput=e=>{ p[k]=+e.target.value; if(k==='blk'&&p.blk>p.wht-10){ p.blk=p.wht-10; } if(k==='wht'&&p.wht<p.blk+10){ p.wht=p.blk+10; } $('dv_'+k+'V').textContent=fmt(p[k]); refresh(); }; }
    const on=$('dvOn'); if(on) on.onchange=e=>{ p.on=e.target.checked; refresh(); };
    const a=$('dvAuto'); if(a) a.onclick=()=>{ const st=auto(); renderTerrProps(); refresh(); const i=$('dvInfo'); if(i) i.textContent=t('dv_stats',{m:Math.round(st.median),a:Math.round(st.mean)}); };
    const r=$('dvReset'); if(r) r.onclick=()=>{ Object.assign(p,D0); renderTerrProps(); refresh(); };
  }
  // probe once whether ctx.filter='url(#…)' works here (else the preview falls back to CSS filters)
  function supported(){
    if(svgOk!==null) return svgOk;
    try{ ensureSvg(); const c=document.createElement('canvas'); c.width=c.height=2; const x=c.getContext('2d');
      const save=state.map.develop; state.map.develop={...D0,exp:-100}; lastKey=''; updateSvg();
      const s=document.createElement('canvas'); s.width=s.height=2; const sx=s.getContext('2d'); sx.fillStyle='#808080'; sx.fillRect(0,0,2,2);
      x.filter='url(#lhDev)'; x.drawImage(s,0,0); x.filter='none'; const v=x.getImageData(0,0,1,1).data[0];
      state.map.develop=save; lastKey=''; svgOk= v<100;
    }catch(e){ svgOk=false; }
    return svgOk;
  }
  // CSS-function approximation used only when SVG filters are unavailable
  function cssApprox(){ const p=P(); const f=Math.pow(2,p.exp/100*1.5); const span=(p.wht-p.blk)/255;
    return `brightness(${(f/span).toFixed(3)}) contrast(${(1+p.con/100).toFixed(3)}) saturate(${Math.max(0,1+p.sat/100).toFixed(3)})${p.warm? ` sepia(${Math.abs(p.warm)/300})`:''}`; }
  return { D0, active, luts, applyImageData, bake, filterCss:()=>supported()?filterCss():cssApprox(), panelHtml, wire, auto, preview, lumaStats, neutral };
})();
