"use strict";
/* ============================================================ NEVERWINTER NIGHTS EE · the game's resources
   The game folder as it is (nothing to export): data/nwn_retail.key + data/nwn_base.key with their BIFs, the
   campaigns (data/nwm/*.nwm) and premium modules (data/mod/*.mod), their haks (data/hk/*.hak), the loose override
   (ovr/) and the texts (lang/<language>/data/dialog.tlk).
   The user's folder (Documents/Neverwinter Nights, v12.6, addUser): the modules made with the Aurora Toolset
   (modules/*.mod, and a module kept as a folder: modules/<name>/module.ifo — the toolset's temp0), the haks
   (hak/*.hak), override/ (sub-folders too), development/ and the custom texts (tlk/*.tlk, Mod_CustomTlk).
   A resource is looked for as the game does: development › the open module's haks › the module › the user's
   override › the game's override › retail key › base key › and last the user's other haks (so custom tilesets and
   models are found even without their module; they never replace the game's own).
   Sources read in pieces: {size, read(offset, length)} — a File in the browser, a file on disk in the tests. */
function NWNResources(){
  const F= typeof NWNF!=='undefined'? NWNF : require('./nwn_formats.js');
  const S={ keys:[], bifs:new Map(), erfs:new Map(), over:new Map(), modules:[], tlk:null, tlkLang:'', loaded:false,
    mod:null, haks:[], cache:new Map(), cacheB:new Map(), tlkC:null,
    user:{ on:false, mods:[], haks:new Map(), over:new Map(), dev:new Map(), tlk:new Map(), extra:[] } };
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
    S.keys=[]; S.bifs.clear(); S.erfs.clear(); S.over.clear(); S.modules=[]; S.cache.clear(); S.cacheB.clear(); S.mod=null; S.haks=[];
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
  // a module kept as a folder (modules/<name>/…): its files as the ERF's entries
  const dirErf=files=>({ by:new Map([...files].map(([k,src])=>[k,{src}])) });
  const readIn=(c, r)=> r.src? r.src.read(0, r.src.size) : c.src.read(r.off, r.size);

  /* ---------- the user's folder (Documents/Neverwinter Nights) */
  // files: [{path, src}] relative to the folder (its own name first or not)
  async function addUser(files){
    const U=S.user; U.mods=[]; U.haks.clear(); U.over.clear(); U.dev.clear(); U.tlk.clear(); U.extra=[];
    const dirs=new Map();
    for(const f of files){
      const p=f.path.replace(/\\/g,'/').toLowerCase(), m=/(?:^|\/)(modules|hak|override|development|tlk)\/(.+)$/.exec(p); if(!m) continue;
      const where=m[1], rest=m[2], base=rest.split('/').pop(), dot=base.lastIndexOf('.'), nm=base.slice(0,dot), ext=base.slice(dot+1), tid=F.TYPE_ID[ext];
      if(where==='modules'){
        if(!rest.includes('/') && ext==='mod') U.mods.push({file:f.path.replace(/\\/g,'/').split('/').pop().replace(/\.mod$/i,''), kind:'user', src:f.src});
        else if(rest.split('/').length===2 && tid!=null){ const d=rest.split('/')[0]; if(!dirs.has(d)) dirs.set(d,{name:f.path.replace(/\\/g,'/').split('/').slice(-2)[0], files:new Map()}); dirs.get(d).files.set(nm+'.'+tid, f.src); } }
      else if(where==='hak'){ if(ext==='hak' && !rest.includes('/')) U.haks.set(nm, {src:f.src, list:null, name:nm}); }
      else if(where==='tlk'){ if(ext==='tlk') U.tlk.set(nm, f.src); }
      else if(tid!=null) (where==='override'? U.over : U.dev).set(nm+'.'+tid, f.src);
    }
    for(const [d,v] of dirs) if(v.files.has('module.'+F.TYPE_ID.ifo)) U.mods.push({file:v.name, kind:'userdir', files:v.files});
    U.mods.sort((a,b)=>a.file.localeCompare(b.file,undefined,{numeric:true}));
    for(const h of U.haks.values()){ try{ await erf(h); U.extra.push(h); }catch(_e){} }      // read the haks' tables (small): custom content found by name
    U.on=true; S.cache.clear(); S.cacheB.clear();
    return { modules:U.mods.length, haks:U.haks.size, override:U.over.size, development:U.dev.size, tlk:U.tlk.size };
  }
  // every name of these types (ids) the game and the user's folder have
  function names(types, base){
    const want=new Set(types.map(t=>String(T(t)))), out=new Set(), add=k=>{ const i=k.lastIndexOf('.'); if(want.has(k.slice(i+1))) out.add(k.slice(0,i)); };
    for(const kf of S.keys) for(const k of kf.map.keys()) add(k);
    for(const k of S.over.keys()) add(k); for(const k of S.user.over.keys()) add(k); for(const k of S.user.dev.keys()) add(k);
    for(const h of [...(base? [] : S.haks), ...S.user.extra]) if(h.by) for(const k of h.by.keys()) add(k);
    if(S.mod && !base) for(const k of S.mod.erf.by.keys()) add(k);
    return out;
  }
  // where a resource comes from: 'game' (keys, override), 'user' (the user's folder) or 'module'
  function origin(name, type){ const key=String(name).toLowerCase()+'.'+T(type);
    if(S.user.dev.has(key) || S.user.over.has(key)) return 'user';
    if(S.over.has(key) || S.keys.some(k=>k.map.has(key))) return 'game';
    if(S.user.extra.some(h=>h.by && h.by.has(key))) return 'user';
    return S.mod && S.mod.erf.by.has(key)? 'module' : null; }
  // open a module: its resources and its haks come first from now on
  const allModules=()=>[...S.modules, ...S.user.mods];
  async function openModule(i){
    const m=allModules()[i]; if(!m) throw new Error('módulo '+i);
    const e= m.kind==='userdir'? dirErf(m.files) : await erf({src:m.src, list:null}); S.mod={...m, erf:e}; S.haks=[]; S.tlkC=null; S.cache.clear();
    const ifo=await get('module','ifo'); S.mod.ifo=ifo? F.parseGff(ifo) : null;
    const hl=(S.mod.ifo && (S.mod.ifo.Mod_HakList||[]).map(h=>String(h.Mod_Hak||'').toLowerCase())) || [];
    if(S.mod.ifo && S.mod.ifo.Mod_Hak) hl.push(String(S.mod.ifo.Mod_Hak).toLowerCase());
    S.mod.missingHaks=[];
    for(const h of hl){ const x=S.user.haks.get(h) || S.erfs.get('hak:'+h); if(x){ try{ S.haks.push(await erf(x)); }catch(_e){ S.mod.missingHaks.push(h); } } else S.mod.missingHaks.push(h); }
    const ct=S.mod.ifo && String(S.mod.ifo.Mod_CustomTlk||'').toLowerCase().replace(/\.tlk$/,'');
    if(ct && S.user.tlk.has(ct)){ const src=S.user.tlk.get(ct); try{ S.tlkC=F.parseTlk(await src.read(0,src.size)); }catch(_e){} }
    S.cache.clear();
    return S.mod;
  }
  async function readBif(k, r){
    const b=k.bifs[r.bif]; if(!b || !b.src) return null;
    if(!b.idx) b.idx=await F.bifIndex(b.src);
    const e=b.idx.get(r.idx); return e? b.src.read(e.off, e.size) : null;
  }
  // base: without the open module and its haks (the loose pieces: the same whatever module is open)
  async function get(name, type, base){
    const t=T(type), key=String(name).toLowerCase()+'.'+t, C= base? S.cacheB : S.cache, HK= base? [] : S.haks, MOD= base? null : S.mod;
    if(C.has(key)) return C.get(key);
    let out=null; const U=S.user;
    if(U.dev.has(key)){ const s=U.dev.get(key); out=await s.read(0,s.size); }
    if(!out) for(const h of HK){ const r=h.by.get(key); if(r){ out=await h.src.read(r.off,r.size); break; } }
    if(!out && MOD){ const r=MOD.erf.by.get(key); if(r) out=await readIn(MOD.erf.src? MOD.erf : MOD, r); }
    if(!out && U.over.has(key)){ const s=U.over.get(key); out=await s.read(0,s.size); }
    if(!out && S.over.has(key)){ const s=S.over.get(key); out=await s.read(0,s.size); }
    if(!out) for(const k of S.keys){ const r=k.map.get(key); if(r){ out=await readBif(k,r); if(out) break; } }
    if(!out) for(const h of U.extra){ if(HK.includes(h)) continue; const r=h.by.get(key); if(r){ out=await h.src.read(r.off,r.size); break; } }
    if(C.size>400) C.clear();
    C.set(key,out); return out;
  }
  // the first place (in the game's order) that has the resource in one of these types — a texture put in override or
  // a hak as TGA wins over the game's DDS of the same name, as the player expects: {type, data}
  async function find(name, types, base){
    const n=String(name).toLowerCase(), ks=types.map(t=>[t, n+'.'+T(t)]), U=S.user, HK= base? [] : S.haks, MOD= base? null : S.mod;
    const fromMap=async(m)=>{ for(const [t,k] of ks){ const s=m.get(k); if(s) return {type:t, data:await s.read(0,s.size)}; } return null; };
    const fromErf=async(h)=>{ for(const [t,k] of ks){ const r=h.by.get(k); if(r) return {type:t, data:await h.src.read(r.off,r.size)}; } return null; };
    let o=await fromMap(U.dev); if(o) return o;
    for(const h of HK){ o=await fromErf(h); if(o) return o; }
    if(MOD){ for(const [t,k] of ks){ const r=MOD.erf.by.get(k); if(r) return {type:t, data:await readIn(MOD.erf.src? MOD.erf : MOD, r)}; } }
    o=await fromMap(U.over); if(o) return o; o=await fromMap(S.over); if(o) return o;
    for(const [t,k] of ks) for(const kf of S.keys){ const r=kf.map.get(k); if(r){ const d=await readBif(kf,r); if(d) return {type:t, data:d}; } }
    for(const h of U.extra){ if(HK.includes(h)) continue; o=await fromErf(h); if(o) return o; }
    return null;
  }
  function has(name, type, base){ const t=T(type), key=String(name).toLowerCase()+'.'+t, U=S.user;
    if(U.dev.has(key) || (!base && S.haks.some(h=>h.by.has(key)))) return true; if(!base && S.mod && S.mod.erf.by.has(key)) return true; if(U.over.has(key) || S.over.has(key)) return true;
    return S.keys.some(k=>{ const r=k.map.get(key), b=r && k.bifs[r.bif]; return !!(b && b.src); }) || U.extra.some(h=>h.by && h.by.has(key)); }   // only if its BIF is there
  // a text by number; 0x01000000 and up: the module's own TLK (Mod_CustomTlk)
  const tlk=i=> i>=0x01000000? (S.tlkC? S.tlkC(i&0xFFFFFF) : '') : S.tlk? S.tlk(i) : '';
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
  const api={ load, addUser, names, origin, find, openModule, get, has, gff, twoda, areas, tlk, name, fileSrc, bytesSrc, S, get loaded(){ return S.loaded; }, get modules(){ return allModules(); }, get module(){ return S.mod; }, get user(){ return S.user; } };
  // the same without the open module (the loose pieces, the catalogs): the game, the user's folder, its haks by name
  api.base={ get:(n,t)=>get(n,t,true), has:(n,t)=>has(n,t,true), find:(n,ts)=>find(n,ts,true), names:ts=>names(ts,true), origin,
    gff:async(n,t)=>{ const d=await get(n,t,true); return d? F.parseGff(d) : null; }, twoda:async n=>{ const d=await get(n,'2da',true); return d? F.parse2da(d) : null; },
    tlk, name, S, isBase:true, get user(){ return S.user; }, get module(){ return null; }, get loaded(){ return S.loaded; } };
  return api;
}
if(typeof module!=='undefined') module.exports=NWNResources;
