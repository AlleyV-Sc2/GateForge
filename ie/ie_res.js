"use strict";
/* ============================================================ INFINITY ENGINE RESOURCES
   One index of every game resource, whatever the folder looks like:
   · the game folder (BG1 EE / BG2 EE / EET / IWD EE): chitin.key + data/*.bif + override + lang/<xx>/dialog.tlk;
   · an exported folder (NearInfinity / DLTCEP export, BG-Database): loose files in any sub-folders.
   Priority, as in the engine: override > loose files > BIF. Nothing is read until it is asked for.
   IERES = the game the areas are made for (BG / EET); PSTRES = Planescape: Torment EE, loaded on its own
   (its areas are opened as new maps, scaled to BG: pst/pst.js). Same reader, two separate indexes. */
function IEResources(){ return (()=>{
  let idx=new Map(), bifFiles=[], tlk=null, names=new Map(), info={kind:'', files:0, bifs:0, lang:''}, gen=0;
  const bifCache=new Map();                                   // compressed BIFs (rare in EE): inflated once, 2 kept
  const relOf=f=>(f.webkitRelativePath||f.relPath||f.name).replace(/\\/g,'/');
  const keyOf=(name,type)=>(name+'.'+type).toUpperCase();
  const LANG_PREF=['es_ES','es_es','en_US','en_us'];

  async function open(fileList){
    const files=[...fileList]; gen++; idx=new Map(); bifFiles=[]; tlk=null; names=new Map(); bifCache.clear(); let lang='';
    const byRel=new Map(); for(const f of files) byRel.set(relOf(f).toLowerCase(), f);
    const keyF=files.find(f=>f.name.toLowerCase()==='chitin.key');
    let root='';
    if(keyF){
      const r=relOf(keyF); root=r.slice(0, r.length-keyF.name.length);
      const K=IEF.parseKey(new Uint8Array(await keyF.arrayBuffer()));
      bifFiles=K.bifs.map(b=>{ const want=(root+b.name).toLowerCase(), alt=(root+b.name.replace(/^data\//i,'')).toLowerCase();
        let f=byRel.get(want)||byRel.get(alt); if(!f){ const base=b.name.split('/').pop().toLowerCase(); f=files.find(x=>x.name.toLowerCase()===base); }
        return {name:b.name, file:f||null, entries:null}; });
      for(const r of K.res) idx.set(keyOf(r.name,r.type), {bif:r.bif, file:r.file, tile:r.tile, type:r.type, name:r.name});
    }
    // loose files: override wins over everything, the rest only over the BIFs
    const later=[];
    for(const f of files){
      const m=/^(.+)\.([A-Za-z0-9]{2,4})$/.exec(f.name); if(!m || m[1].length>8) continue;
      const type=m[2].toUpperCase(); if(type==='KEY'||type==='BIF'||type==='TLK') continue;
      if(/(^|\/)override\//.test(relOf(f).toLowerCase())){ later.push([f,m[1],type]); continue; }
      const k=keyOf(m[1],type), e=idx.get(k); if(!e || e.bif!=null) idx.set(k,{f,type,name:m[1].toUpperCase()});
    }
    for(const [f,n,type] of later) idx.set(keyOf(n,type),{f,type,name:n.toUpperCase(),override:true});
    // texts
    const tlks=files.filter(f=>f.name.toLowerCase()==='dialog.tlk');
    let tf=null; for(const l of LANG_PREF){ tf=tlks.find(f=>relOf(f).toLowerCase().includes('/'+l.toLowerCase()+'/')); if(tf) break; }
    tf=tf||tlks[0]||null;
    if(tf){ try{ tlk=IEF.parseTlk(new Uint8Array(await tf.arrayBuffer())); const m=/lang\/([^/]+)\//i.exec(relOf(tf)); lang=m?m[1]:''; }catch(e){ tlk=null; } }
    // BG-Database keeps the texts zipped (dialog.zip → dialog.tlk)
    if(!tlk){ const z=files.find(f=>f.name.toLowerCase()==='dialog.zip');
      if(z){ try{ const t=await unzipOne(new Uint8Array(await z.arrayBuffer()), 'dialog.tlk'); if(t){ tlk=IEF.parseTlk(t); lang='zip'; } }catch(e){ console.warn('dialog.zip',e); tlk=null; } } }
    // area names: exported index (BG-Database _INDICE/areas.tsv) or the worldmaps
    const tsv=files.find(f=>/(^|\/)areas\.tsv$/i.test(relOf(f)));
    if(tsv){ const lines=(await tsv.text()).split(/\r?\n/); for(const ln of lines.slice(1)){ const c=ln.split('\t'); if(c[0] && c[1]) names.set(c[0].toUpperCase(), c[1]); } }
    if(tlk) for(const k of [...idx.keys()].filter(k=>k.endsWith('.WMP'))){ try{ wmpNames(await get(k.slice(0,-4),'WMP')); }catch(e){} }
    info={kind: keyF?'game':'folder', files:idx.size, bifs:bifFiles.filter(b=>b.file).length, bifsMissing:bifFiles.filter(b=>!b.file).length, lang, tlk:!!tlk};
    return info;
  }
  // one file out of a .zip (stored or deflate), found through the central directory
  async function unzipOne(z, want){
    const u16=(o)=>z[o]|(z[o+1]<<8), u32=(o)=>(z[o]|(z[o+1]<<8)|(z[o+2]<<16)|(z[o+3]<<24))>>>0;
    let e=-1; for(let i=z.length-22;i>=Math.max(0,z.length-65557);i--) if(u32(i)===0x06054b50){ e=i; break; }
    if(e<0) return null;
    let p=u32(e+16); const n=u16(e+10);
    for(let k=0;k<n;k++){ if(u32(p)!==0x02014b50) return null;
      const method=u16(p+10), csize=u32(p+20), nl=u16(p+28), xl=u16(p+30), cl=u16(p+32), lo=u32(p+42);
      const name=new TextDecoder().decode(z.subarray(p+46,p+46+nl));
      if(name.split('/').pop().toLowerCase()===want){ const data=lo+30+u16(lo+26)+u16(lo+28), raw=z.subarray(data,data+csize);
        if(method===0) return raw.slice();
        if(method===8){ const ds=new DecompressionStream('deflate-raw'); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer()); }
        return null; }
      p+=46+nl+xl+cl; }
    return null;
  }
  function wmpNames(d){
    if(!d || IEF.str(d,0,8)!=='WMAPV1.0') return;
    const n=IEF.u32(d,8), o=IEF.u32(d,12);
    for(let i=0;i<n;i++){ const e=o+i*0xB8, na=IEF.u32(d,e+0x20), oa=IEF.u32(d,e+0x24);
      for(let k=0;k<na;k++){ const a=oa+k*0xF0, res=IEF.res(d,a+8)||IEF.res(d,a), s=IEF.u32(d,a+0x40), t=tlk.get(s);
        if(res && t && !names.has(res)) names.set(res,t); } }
  }

  async function bifData(b){
    if(!b.file) throw new Error('falta '+b.name);
    if(!b.head){ const h=new Uint8Array(await b.file.slice(0,8).arrayBuffer()); b.head=IEF.str(h,0,8); }
    if(b.head==='BIFFV1  '){
      if(!b.entries){ const h=new Uint8Array(await b.file.slice(0,20).arrayBuffer()); const nF=IEF.u32(h,8), nT=IEF.u32(h,12), o=IEF.u32(h,16);
        const t=new Uint8Array(await b.file.slice(0,o+nF*16+nT*20).arrayBuffer()); b.entries=IEF.bifEntries(t); }
      return {read:(off,len)=>b.file.slice(off,off+len).arrayBuffer().then(x=>new Uint8Array(x)), entries:b.entries};
    }
    let p=bifCache.get(b.name);
    if(!p){ p=IEF.bifPlain(new Uint8Array(await b.file.arrayBuffer())); bifCache.set(b.name,p); while(bifCache.size>2) bifCache.delete(bifCache.keys().next().value); }
    const d=await p; if(!b.entries) b.entries=IEF.bifEntries(d);
    return {read:async(off,len)=>d.subarray(off,off+len), entries:b.entries};
  }
  // → Uint8Array or null
  async function get(name,type){
    const e=idx.get(keyOf(name,type)); if(!e) return null;
    if(e.f) return new Uint8Array(await e.f.arrayBuffer());
    const b=bifFiles[e.bif]; if(!b) return null;
    const B=await bifData(b);
    if(type==='TIS'){ const t=B.entries.tiles.get(e.tile); if(!t) return null; const raw=await B.read(t.off,t.n*t.tsize);
      return IEF.tisFromBif(raw,{off:0,n:t.n,tsize:t.tsize}); }
    const f=B.entries.files.get(e.file); if(!f) return null;
    return await B.read(f.off,f.size);
  }
  const has=(name,type)=>idx.has(keyOf(name,type));
  function list(type){ const out=[]; const T='.'+type.toUpperCase(); for(const [k,e] of idx) if(k.endsWith(T)) out.push(e.name||k.slice(0,-T.length)); return out.sort(); }
  const areaName=res=>names.get(String(res).toUpperCase())||'';
  const str=i=>tlk? tlk.get(i) : '';
  return { open, get, has, list, areaName, str, get info(){ return info; }, get gen(){ return gen; }, get loaded(){ return idx.size>0; }, get hasTlk(){ return !!tlk; } };
})(); }
const IERES = IEResources();
const PSTRES = IEResources();
if(typeof module!=='undefined'){ module.exports=IERES; module.exports.PSTRES=PSTRES; module.exports.IEResources=IEResources; }
