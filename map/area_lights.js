"use strict";
/* GateForge — automatic lights for a NEW area.
   · Light sources = objects whose model or parts say they give light (torch, lantern, lamp,
     candle, brazier, fire, «Lite», «Light Flicker», glow… also in Spanish) and parts drawn with
     «blend amplify light». Each light sits on its glowing part (or the top of the object), takes
     its colour from that part's pixels (warm firelight otherwise) and reaches a BG-sized radius.
   · Light map (LM): what tints the characters. Ambient = how bright the picture is around each
     cell (dark crypt → dim, sunny grass → full), plus the light of every source.
   · Night: the night picture keeps pools of light around each source (the day picture, warmed),
     and the night light map (LN) keeps them too. */
const ARLIGHT=(()=>{
  const WORD=/torch|lantern|lamp|candle|brazier|campfire|bonfire|sconce|chandelier|antorcha|farol|lampara|brasero|hoguera|candelabr/i;
  const SHORT=/(^|[^a-z])(lites?|lights?|fires?|flames?|glows?|fuego|llamas?|luz|luces|velas?)([^a-z]|$)/i;
  const NOT=/lightning|lighthouse|highlight|daylight|moonlight|flight|slight|night/i;
  const isLightName=s=>{ s=String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,''); return !NOT.test(s) && (WORD.test(s) || SHORT.test(s)); };
  const baseName=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  // reach in BG pixels by kind
  const reachOf=s=>/campfire|bonfire|hoguera|fire ?pit|brazier|brasero/i.test(s)? 170 : /candle|vela/i.test(s)? 70 : /lantern|lamp|farol|lampara|chandelier/i.test(s)? 120 : 130;
  const WARM=[255,176,96];

  // average colour of a part's pixels, brightest channel → 255 (null when nothing drawn)
  function partColour(p){
    try{
      const cv=p.cv; if(!cv || !cv.width) return null;
      const k=Math.max(1, Math.ceil(Math.max(cv.width,cv.height)/48)), w=Math.max(1,Math.round(cv.width/k)), h=Math.max(1,Math.round(cv.height/k));
      const t=document.createElement('canvas'); t.width=w; t.height=h; const x=t.getContext('2d',{willReadFrequently:true}); x.drawImage(cv,0,0,w,h);
      const d=x.getImageData(0,0,w,h).data; let r=0,g=0,b=0,n=0;
      for(let i=0;i<d.length;i+=4){ const a=d[i+3]/255, l=(d[i]+d[i+1]+d[i+2])/765*a; r+=d[i]*l; g+=d[i+1]*l; b+=d[i+2]*l; n+=l; }
      if(n<0.5) return null;
      r/=n; g/=n; b/=n; const m=Math.max(r,g,b,1);
      const c=[r/m*255, g/m*255, b/m*255].map(v=>Math.round(v*0.7+255*0.3));   // keep it light: towards white
      return c;
    }catch(_e){ return null; }
  }
  // part rect in map pixels (same placement as the map drawing)
  function partRect(o, S, p){
    const sx=o.w/S.mw, sy=o.h/S.mh, W=p.cv.width, H=p.cv.height;
    let lx=p.x, ly=p.y; if(o.flipH) lx=S.mw-(lx+W); if(o.flipV) ly=S.mh-(ly+H);
    return {x:o.x+lx*sx, y:o.y+ly*sy, w:W*sx, h:H*sy};
  }

  // → [{x, y, r (map px), c:[r,g,b], name, o}]
  // raw: without asking the light of the map (map/lighting.js), which asks this for the lamps of the other games
  function detect(m, s, raw){
    if(!raw && typeof LUZ!=='undefined' && (!m || m===state.map)){ const S=LUZ.sources(); if(S) return S.map(q=>({...q, r:q.r/(s||1)})); }
    m=m||state.map; s=s||1; const out=[];
    for(const o of m.objects){
      if(!effVisible(o) || o.edOnly || o.cat==='ed' || !isMdlKey(o.path) || !mdlData.get(o.path)) continue;
      let S=null; try{ S=mdlObjImage(o); }catch(_e){ S=null; }
      if(!S || !S.isSprite) continue;
      const nm=baseName(o.path), whole=isLightName(nm) || isLightName(o.path.split(/[\\/]/).slice(-2,-1)[0]||'');
      const lp=S.parts.filter(p=>!p.shadow && (p.mode==='amplify' || isLightName(p.name)));
      if(!whole && !lp.length) continue;
      const kind=nm+' '+lp.map(p=>p.name).join(' '), reach=reachOf(kind)/s;
      if(lp.length) for(const p of lp){ const R=partRect(o,S,p);
        out.push({x:R.x+R.w/2, y:R.y+R.h/2, r:reach, c:partColour(p)||WARM, name:nm+(p.main?'':' · '+p.name), o}); }
      else out.push({x:o.x+o.w/2, y:o.y+o.h*0.25, r:reach, c:WARM, name:nm, o});
    }
    // lights of one object closer than a third of their reach → one
    const keep=[];
    for(const L of out){ const k=keep.find(K=>K.o===L.o && Math.hypot(K.x-L.x,K.y-L.y)<L.r/3); if(k){ k.x=(k.x+L.x)/2; k.y=(k.y+L.y)/2; } else keep.push(L); }
    return keep;
  }
  const fall=(d,r)=>{ if(d>=r) return 0; const q=1-(d/r)*(d/r); return q*q; };

  // light added per grid cell (RGB, 0..255+), strength 0..1
  function lightGrid(lights, gw, gh, cw, ch, k){
    const g=new Float32Array(gw*gh*3);
    for(const L of lights){
      const x0=Math.max(0,Math.floor((L.x-L.r)/cw)), x1=Math.min(gw-1,Math.floor((L.x+L.r)/cw)), y0=Math.max(0,Math.floor((L.y-L.r)/ch)), y1=Math.min(gh-1,Math.floor((L.y+L.r)/ch));
      for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){ const f=fall(Math.hypot((x+0.5)*cw-L.x, ((y+0.5)*ch-L.y)*1.3), L.r)*k; if(!f) continue;   // ×1.3: BG's squashed perspective
        const i=(y*gw+x)*3; g[i]+=L.c[0]*f; g[i+1]+=L.c[1]*f; g[i+2]+=L.c[2]*f; }
    }
    return g;
  }
  // picture → average colour per grid cell (halving steps, then the grid size)
  function cellAverages(pic, gw, gh, Ww, Hw){
    let cur=pic, cw=pic.width, chh=pic.height; const tw=gw, th=gh;
    while(cw/2>=tw && chh/2>=th && cw>2 && chh>2){ const n=document.createElement('canvas'); n.width=Math.max(tw,Math.round(cw/2)); n.height=Math.max(th,Math.round(chh/2));
      const x=n.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,cw,chh,0,0,n.width,n.height); cur=n; cw=n.width; chh=n.height; }
    const t=document.createElement('canvas'); t.width=tw; t.height=th; const x=t.getContext('2d',{willReadFrequently:true});
    x.fillStyle='#000'; x.fillRect(0,0,tw,th); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high';
    x.drawImage(cur,0,0,cw,chh,0,0,tw*(pic.width/Ww),th*(pic.height/Hw));     // grid covers Ww×Hw map px (padded)
    return x.getImageData(0,0,tw,th).data;
  }
  // light map: ambient from the picture + the sources → Uint8Array(gw*gh*3)
  async function autoLM(m, a, d, lights){
    const pic=await renderMapFull(); if(!pic) return null;
    const gw=a.gw, gh=a.gh, avg=cellAverages(pic, gw, gh, gw*d.cw, gh*d.ch), add=lightGrid(lights, gw, gh, d.cw, d.ch, 0.9), lm=new Uint8Array(gw*gh*3);
    for(let i=0;i<gw*gh;i++){
      const r=avg[i*4]/255, g=avg[i*4+1]/255, b=avg[i*4+2]/255, Y=0.299*r+0.587*g+0.114*b;
      const amb=Math.max(0.25, Math.min(1, 0.25+1.6*Y))*255;
      const m3=Math.max(r,g,b,1e-3), tint=[r/m3,g/m3,b/m3];                  // a hint of the place's colour
      for(let c=0;c<3;c++) lm[i*3+c]=Math.max(0,Math.min(255, Math.round(amb*(0.85+0.15*tint[c]) + add[i*3+c])));
    }
    return lm;
  }
  // night light map: the day map darkened + the sources at full strength
  function nightLM(lm, lights, a, d, dark){
    const gw=a.gw, gh=a.gh, f=1-dark/130, add=lights&&lights.length? lightGrid(lights, gw, gh, d.cw, d.ch, 1) : null, ln=new Uint8Array(lm.length);
    for(let i=0;i<gw*gh;i++){ const base=[lm[i*3]*f*0.8, lm[i*3+1]*f*0.85, Math.min(255,lm[i*3+2]*f*1.05)];
      for(let c=0;c<3;c++) ln[i*3+c]=Math.max(0,Math.min(255, Math.round(add? Math.max(base[c], add[i*3+c]) : base[c]))); }
    return ln;
  }
  // night picture (canvas N, already darkened) gets pools of the day picture D around each source
  function lightNight(N, D, lights, s){
    if(!lights.length) return 0;
    const W=N.width, H=N.height, nx=N.getContext('2d',{willReadFrequently:true}), dx=D.getContext('2d',{willReadFrequently:true});
    const L=lights.map(l=>({x:l.x*s, y:l.y*s, r:l.r*s*1.15, c:l.c}));
    for(let y0=0;y0<H;y0+=256){
      const h=Math.min(256,H-y0), act=L.filter(l=>l.y+l.r>=y0 && l.y-l.r<y0+h); if(!act.length) continue;
      const nd=nx.getImageData(0,y0,W,h), dd=dx.getImageData(0,y0,W,h).data, n=nd.data;
      const w=new Float32Array(W*h), cr=new Float32Array(W*h), cg=new Float32Array(W*h), cb=new Float32Array(W*h);
      for(const l of act){
        const xa=Math.max(0,Math.floor(l.x-l.r)), xb=Math.min(W-1,Math.ceil(l.x+l.r)), ya=Math.max(y0,Math.floor(l.y-l.r)), yb=Math.min(y0+h-1,Math.ceil(l.y+l.r));
        for(let y=ya;y<=yb;y++) for(let x=xa;x<=xb;x++){ const f=fall(Math.hypot(x-l.x,(y-l.y)*1.3), l.r); if(!f) continue; const j=(y-y0)*W+x; w[j]+=f; cr[j]+=l.c[0]*f; cg[j]+=l.c[1]*f; cb[j]+=l.c[2]*f; }
      }
      for(let j=0;j<W*h;j++){ const f=w[j]; if(!f) continue; const k=Math.min(1,f), q=j*4, R=cr[j]/f/255, G=cg[j]/f/255, B=cb[j]/f/255;
        n[q]  =n[q]  *(1-k)+dd[q]  *k*(0.7+0.3*R);
        n[q+1]=n[q+1]*(1-k)+dd[q+1]*k*(0.7+0.3*G);
        n[q+2]=n[q+2]*(1-k)+dd[q+2]*k*(0.7+0.3*B); }
      nx.putImageData(nd,0,y0);
    }
    return L.length;
  }
  return { isLightName, detect, lightGrid, autoLM, nightLM, lightNight, WARM };
})();
if(typeof window!=='undefined') window.ARLIGHT=ARLIGHT;
