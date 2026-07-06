"use strict";
/* ============================================================ IMPORT .zax (original Lionheart maps) */
const zaxTexKey   = p => 'Cache\\Textures\\' + p.replace(/\//g,'\\') + '.png';
const zaxModelKey = p => 'Cache\\Models\\'   + p.replace(/\//g,'\\') + '.png';
function resolveKey(key){
  if(state.files.has(key)) return key;
  const target=norm(key);
  for(const k of state.files.keys()) if(norm(k)===target) return k;
  return key;                                   // keep path even if Cache not loaded
}
$('btnZax').onclick=()=>{
  if(!state.files.size){ toast(t('z_nocache'), true); }
  $('zaxInput').click();
};
$('zaxInput').addEventListener('change', e=>{
  const f=e.target.files[0]; if(!f) return;
  const rd=new FileReader(); rd.onload=()=>importZax(rd.result); rd.readAsText(f); e.target.value='';
});

function importZax(text){
  const lines=text.split(/\r?\n/);
  let W=0,H=0; const palette={}; const models=[]; const elev=[];
  let curPath=null,curX=null,curY=null;
  const flush=()=>{ if(curPath!=null && curX!=null && curY!=null) models.push({path:curPath,x:curX,y:curY}); curPath=null;curX=null;curY=null; };
  for(const raw of lines){
    const s=raw.trim(); let m;
    if(!W && (m=s.match(/^Width=(\d+)/))) W=+m[1];
    else if(!H && (m=s.match(/^Height=(\d+)/))) H=+m[1];
    else if((m=s.match(/^Model=(.+)$/))){ flush(); curPath=m[1]; }
    else if((m=s.match(/^Position X=(-?\d+)/))){ curX=+m[1]; }
    else if((m=s.match(/^Position Y=(-?\d+)/))){ curY=+m[1]; flush(); }
    else if((m=s.match(/^Texture (\d+)=(.+)$/))){ palette[+m[1]]=m[2]; }
    else if((m=s.match(/^Elevations Row (\d+)=(.*)$/))){ elev[+m[1]]=m[2]; }
  }
  flush();
  if(!W||!H){ toast(t('z_bad'), true); return; }
  toast(t('z_loading'));

  // only environment props make up the visual map (skip Editor markers, Characters, FX)
  const envs=models.filter(o=>/^Environments\//i.test(o.path));

  // texture palette -> resolved Cache keys
  const palKeys={}; const nTex=Object.keys(palette).length;
  for(const i in palette) palKeys[i]=resolveKey(zaxTexKey(palette[i]));

  // elevation heightmap (vertices) -> bytes
  const evGrid=elev.filter(r=>r!=null).map(r=>{ const a=[]; for(let j=0;j+1<r.length;j+=2) a.push(parseInt(r.substr(j,2),16)||0); return a; });
  const vR=evGrid.length, vC=evGrid[0]?evGrid[0].length:0;
  const sampleElev=(px,py)=>{ if(!vR||!vC) return 0;
    let vc=Math.max(0,Math.min(vC-1,Math.round(px/64))), vr=Math.max(0,Math.min(vR-1,Math.round(py/64)));
    return evGrid[vr][vc]; };

  // build a new map sized to fit the original
  const gw=Math.ceil(W/TILE), gh=Math.ceil(H/TILE);
  const map=newMap(gw,gh);

  // terrain fill (approx): elevation 0 => void texture (idx0), ground => height band over textures 1..n
  for(let r=0;r<gh;r++) for(let c=0;c<gw;c++){
    const e=sampleElev(c*TILE+TILE/2, r*TILE+TILE/2);
    let ti;
    if(e<=0 || nTex<=1) ti=0;
    else ti = 1 + Math.floor((e-1)/255*(nTex-1));
    ti=Math.max(0, Math.min(nTex-1, ti));
    map.terrain[r][c] = palKeys[ti] ?? null;
  }

  // place models in file order (= render/layer order); anchor = sprite center
  let id=1;
  for(const md of envs){
    const key=resolveKey(zaxModelKey(md.path));
    map.objects.push({ id:id++, path:key, ax:md.x, ay:md.y, w:128, h:128, x:md.x-64, y:md.y-64 });
  }
  map.nextId=id;

  state.map=map; state.undo.length=0; state.redo.length=0; deselect();
  state.paintTexture = palKeys[1] ?? palKeys[0] ?? null;
  map.terrainLayers=[]; map.nextTerrId=1; gridToLayers(map, map.terrain, k=>k);
  map.activeTerr = map.terrainLayers.length ? map.terrainLayers[map.terrainLayers.length-1].id : null;
  rebuildAllTerr(); renderTerrList();
  $('empty').style.display='none';
  fitView();
  renderObjList(); markDirty(); renderMinimap();

  if(!state.files.size) toast(t('z_models_only',{n:envs.length}), true);
  else { toast(t('z_loaded',{n:envs.length, t:nTex})); loadZaxSizes(); }
}

// load each model image to get its true size, then re-center on its anchor
async function loadZaxSizes(){
  const keys=[...new Set(state.map.objects.filter(o=>o.ax!=null).map(o=>o.path))];
  for(const key of keys){
    await ensureLoaded([key]);
    const img=state.imgCache.get(key); if(!img) continue;
    const w=img.naturalWidth, h=img.naturalHeight;
    for(const o of state.map.objects){
      if(o.path===key && o.ax!=null){ o.w=w; o.h=h; o.x=Math.round(o.ax-w/2); o.y=Math.round(o.ay-h/2); }
    }
    markDirty();
  }
  renderObjList(); renderMinimap();
}

// frame the whole map in view
function fitView(){
  const m=state.map, mapW=m.gridW*TILE, mapH=m.gridH*TILE;
  const W=cv.clientWidth||800, H=cv.clientHeight||600;
  cam.zoom=Math.max(0.05, Math.min(1, Math.min(W/mapW, H/mapH)*0.95));
  cam.x = -(W/cam.zoom - mapW)/2;
  cam.y = -(H/cam.zoom - mapH)/2;
}

