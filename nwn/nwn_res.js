"use strict";
/* ============================================================ NEVERWINTER NIGHTS EE · the game's resources
   The game folder as it is (nothing to export): data/nwn_retail.key + data/nwn_base.key with their BIFs, the
   campaigns (data/nwm/*.nwm) and premium modules (data/mod/*.mod), their haks (data/hk/*.hak), the loose override
   (ovr/) and the texts (lang/<language>/data/dialog.tlk). A resource is looked for as the game does:
   the open module's haks › the module › override › retail key › base key.
   Sources read in pieces: {size, read(offset, length)} — a File in the browser, a file on disk in the tests. */
function NWNResources(){
  const F= typeof NWNF!=='undefined'? NWNF : require('./nwn_formats.js');
  const S={ keys:[], bifs:new Map(), erfs:new Map(), over:new Map(), modules:[], tlk:null, tlkLang:'', loaded:false,
    mod:null, haks:[], cache:new Map() };
  const T=t=> typeof t==='number'? t : F.TYPE_ID[t];
  const fileSrc= f=>({ size:f.size, name:f.name, read:(o,n)=>f.slice(o,o+n).arrayBuffer().then(b=>new Uint8Array(b)) });
  const bytesSrc= d=>({ size:d.length, read:async(o,n)=>d.subarray(o,o+n) });

  // files: [{path:'data/nwn_base.key', src}] — paths relative to the game folder, any case
  async function load(files, opts){
    opts=opts||{};
    const by=new Map(), orig=new Map(); for(const f of files){ const p=f.path.replace(/\\/g,'/').replace(/^\.?\//,''), q=p.toLowerCase(); by.set(q, f.src); orig.set(q, p); }
    // the game folder may be one level down (a folder that holds «Neverwinter Nights/»)
    let root=''; if(!by.has('data/nwn_base.key')){ for(const p of by.keys()){ const m=/^(.*\/)data\/nwn_base\.key$/.exec(p); if(m){ root=m[1]; break; } } }
    if(!by.has(root+'data/nwn_base.key')) throw new Error('No está data/nwn_base.key: elige la carpeta de Neverwinter Nights: Enhanced Edition');
    const get=p=>by.get(root+p);
    S.keys=[]; S.bifs.clear(); S.erfs.clear(); S.over.clear(); S.modules=[]; S.cache.clear(); S.mod=null; S.haks=[];
    for(const kn of ['data/nwn_retail.key','data/nwn_base.key']){
      const src=get(kn); if(!src) continue;
      const k=F.parseKey(await src.read(0, src.size));
      const map=new Map(); for(const r of k.res) map.set(r.name+'.'+r.type, r);
      S.keys.push({name:kn, bifs:k.bifs.map(b=>({name:b.name.toLowerCase(), src:get(b.name.toLowerCase()), idx:null})), map});
    }
    for(const [p,src] of by){
      if(root && !p.startsWith(root)) continue; const q=p.slice(root.length);
      let m;
      if((m=/^data\/(nwm|mod)\/([^\/]+)\.(nwm|mod)$/.exec(q))) S.modules.push({file:orig.get(p).split('/').pop().replace(/\.(nwm|mod)$/i,''), kind:m[1], src});
      else if((m=/^data\/hk\/([^\/]+)\.hak$/.exec(q))) S.erfs.set('hak:'+m[1], {src, list:null});
      else if((m=/^ovr\/([^\/]+)\.([a-z0-9]+)$/.exec(q)) && F.TYPE_ID[m[2]]) S.over.set(m[1]+'.'+F.TYPE_ID[m[2]], src);
    }
    S.modules.sort((a,b)=>(a.kind===b.kind? 0 : a.kind==='nwm'? -1 : 1) || a.file.localeCompare(b.file,undefined,{numeric:true}));
    const lang=opts.lang||'en', tl=get('lang/'+lang+'/data/dialog.tlk') || get('lang/en/data/dialog.tlk');
    if(tl){ try{ S.tlk=F.parseTlk(await tl.read(0, tl.size)); S.tlkLang= get('lang/'+lang+'/data/dialog.tlk')? lang : 'en'; }catch(_e){ S.tlk=null; } }
    S.loaded=true;
    return { keys:S.keys.map(k=>k.map.size), modules:S.modules.length, haks:[...S.erfs.keys()].length, override:S.over.size, tlk:S.tlkLang };
  }
  async function erf(e){ if(!e.list){ e.list=await F.erfIndex(e.src); e.by=new Map(); for(const r of e.list) e.by.set(r.name+'.'+r.type, r); } return e; }
  // open a module: its resources and its haks come first from now on
  async function openModule(i){
    const m=S.modules[i]; if(!m) throw new Error('módulo '+i);
    const e=await erf({src:m.src, list:null}); S.mod={...m, erf:e}; S.cache.clear();
    const ifo=await get('module','ifo'); S.mod.ifo=ifo? F.parseGff(ifo) : null;
    const hl=(S.mod.ifo && (S.mod.ifo.Mod_HakList||[]).map(h=>String(h.Mod_Hak||'').toLowerCase())) || [];
    if(S.mod.ifo && S.mod.ifo.Mod_Hak) hl.push(String(S.mod.ifo.Mod_Hak).toLowerCase());
    S.haks=[]; for(const h of hl){ const x=S.erfs.get('hak:'+h); if(x) S.haks.push(await erf(x)); }
    return S.mod;
  }
  async function readBif(k, r){
    const b=k.bifs[r.bif]; if(!b || !b.src) return null;
    if(!b.idx) b.idx=await F.bifIndex(b.src);
    const e=b.idx.get(r.idx); return e? b.src.read(e.off, e.size) : null;
  }
  async function get(name, type){
    const t=T(type), key=String(name).toLowerCase()+'.'+t;
    if(S.cache.has(key)) return S.cache.get(key);
    let out=null;
    for(const h of S.haks){ const r=h.by.get(key); if(r){ out=await h.src.read(r.off,r.size); break; } }
    if(!out && S.mod){ const r=S.mod.erf.by.get(key); if(r) out=await S.mod.src.read(r.off,r.size); }
    if(!out && S.over.has(key)){ const s=S.over.get(key); out=await s.read(0,s.size); }
    if(!out) for(const k of S.keys){ const r=k.map.get(key); if(r){ out=await readBif(k,r); if(out) break; } }
    if(S.cache.size>400) S.cache.clear();
    S.cache.set(key,out); return out;
  }
  function has(name, type){ const t=T(type), key=String(name).toLowerCase()+'.'+t;
    if(S.haks.some(h=>h.by.has(key))) return true; if(S.mod && S.mod.erf.by.has(key)) return true; if(S.over.has(key)) return true;
    return S.keys.some(k=>k.map.has(key)); }
  const tlk=i=> S.tlk? S.tlk(i) : '';
  const name=ls=> F.locName(ls, F.LANG_ID[S.tlkLang]||0, tlk);
  async function gff(name, type){ const d=await get(name,type); return d? F.parseGff(d) : null; }
  async function twoda(name){ const d=await get(name,'2da'); return d? F.parse2da(d) : null; }
  // the areas of the open module: resref, name, tileset, size
  async function areas(){
    if(!S.mod || !S.mod.ifo) return [];
    const out=[];
    for(const a of (S.mod.ifo.Mod_Area_list||[])){ const r=String(a.Area_Name||'').toLowerCase(); const are=await gff(r,'are'); if(!are) continue;
      out.push({res:r, name:name(are.Name)||r, tileset:are.Tileset, w:are.Width, h:are.Height, flags:are.Flags}); }
    return out;
  }
  return { load, openModule, get, has, gff, twoda, areas, tlk, name, fileSrc, bytesSrc, S, get loaded(){ return S.loaded; }, get modules(){ return S.modules; }, get module(){ return S.mod; } };
}
if(typeof module!=='undefined') module.exports=NWNResources;
