"use strict";
/* ============================================================ MY FOLDER (custom dependency)
   A folder of the user's own, kept outside GateForge (so nothing is lost when GateForge is updated),
   chosen in Dependencias like the games and remembered the same way. Inside it:
     Texturas/ (Textures/)   pictures to paint the ground with (PNG, JPG, WebP…)
     Objetos/  (Objects/)    pictures to place on the map (PNG with transparency)
     Música/   (Music/)      the start screen's music (OGG, MP3, WAV…), in name order, looped
   Sub-folders inside those are kept (they show as folders in Files). Pictures anywhere else in the folder
   count as objects. In Files they are under «★ Mi carpeta · <name>»: textures in Terrain mode, objects in
   Objects / Area mode, like Lionheart's. Saved maps keep their paths («Custom\…»), and opening one loads
   the folder again. «Crear las carpetas» makes the three folders (and a LEEME.txt) in an empty folder. */
const MYDEP=(()=>{
  const IMG=/\.(png|jpe?g|webp|gif|bmp)$/i, AUD=/\.(ogg|mp3|wav|flac|m4a|opus|weba)$/i;
  const TEXD=/^(texturas?|textures?|terreno|suelos?|grounds?)$/i, MUSD=/^(m[uú]sica|musica|music)$/i;
  const en=()=> typeof state!=='undefined' && state.lang==='en';
  const T=(es,e)=> en()? e : es;
  let ready=false, counts={tex:0, obj:0, mus:0}, music=[], root='';
  const keep=p=> IMG.test(p) || AUD.test(p);
  const label=()=> '★ '+T('Mi carpeta','My folder')+(root? ' · '+root : '');
  function load(files){
    if(typeof state==='undefined') return;
    for(const [k,v] of [...state.files]) if(v.cus){ state.files.delete(k); state.imgCache.delete(k); }
    for(const m of music) try{ URL.revokeObjectURL(m.src); }catch(_e){}
    const cnt={tex:0,obj:0,mus:0}, mus=[]; music=[]; root='';
    for(const f of files||[]){
      const rel=(f.webkitRelativePath||f.name).replace(/\\/g,'/'), parts=rel.split('/');
      if(parts.length>1 && !root) root=parts[0];
      const inner=parts.length>1? parts.slice(1) : parts, dirs=inner.slice(0,-1);
      if(AUD.test(f.name)){ if(dirs.some(d=>MUSD.test(d))){ mus.push({name:inner.join('/'), file:f}); cnt.mus++; } continue; }
      if(!IMG.test(f.name) || dirs.some(d=>MUSD.test(d))) continue;
      const isTex=dirs.some(d=>TEXD.test(d)), sub=inner.join('\\');
      // the key says what it is: …\Textures\… → Terrain mode (like Lionheart's textures); objects are flagged
      const key='Custom\\'+(isTex? 'Textures' : 'Objects')+'\\'+sub;
      state.files.set(key,{file:f, kind:isTex?'tex':'obj', name:f.name.replace(/\.[^.]+$/,''), rel:key, cus:true, cusObj:!isTex, treePath:'Custom\\'+label()+'\\'+sub});
      cnt[isTex?'tex':'obj']++;
    }
    mus.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));
    music=mus.map(m=>({name:m.name, src:URL.createObjectURL(m.file)}));
    counts=cnt; ready=true;
    // the folder renames itself in Files with the language: relabel when it changes
    if(typeof buildTree==='function'){ buildTree(); renderTree($('search')? $('search').value : ''); }
    const em=$('empty'); if(em && (cnt.tex||cnt.obj)) em.style.display='none';
    if(typeof MENUMUSIC!=='undefined') MENUMUSIC.refresh();
    if(typeof markDirty==='function'){ markDirty(); }
    return cnt;
  }
  function relabel(){ if(!ready) return; for(const v of state.files.values()) if(v.cus) v.treePath='Custom\\'+label()+'\\'+v.rel.split('\\').slice(2).join('\\'); if(typeof buildTree==='function'){ buildTree(); renderTree($('search')? $('search').value : ''); } }
  // the three folders (and a note) in the chosen folder: needs write permission, asked on the click
  async function makeDirs(h){
    if(!h || !h.getDirectoryHandle) return false;
    try{ if((await h.queryPermission({mode:'readwrite'}))!=='granted' && (await h.requestPermission({mode:'readwrite'}))!=='granted') return false; }catch(_e){ return false; }
    const N= en()? ['Textures','Objects','Music'] : ['Texturas','Objetos','Música'];
    for(const n of N) await h.getDirectoryHandle(n,{create:true});
    try{ const fh=await h.getFileHandle(en()? 'README.txt' : 'LEEME.txt',{create:true}), w=await fh.createWritable();
      await w.write(en()
        ? 'GateForge · my folder\r\n\r\nTextures/  pictures to paint the ground with (PNG, JPG, WebP)\r\nObjects/   pictures to place on the map (PNG with transparency)\r\nMusic/     the start screen\'s music (OGG, MP3, WAV), played in name order\r\n\r\nSub-folders are kept. This folder is yours: updating GateForge does not touch it.\r\n'
        : 'GateForge · mi carpeta\r\n\r\nTexturas/  imágenes para pintar el terreno (PNG, JPG, WebP)\r\nObjetos/   imágenes para colocar en el mapa (PNG con transparencia)\r\nMúsica/    la música de la pantalla de inicio (OGG, MP3, WAV), por orden de nombre\r\n\r\nLas subcarpetas se mantienen. Esta carpeta es tuya: al actualizar GateForge no se toca.\r\n');
      await w.close(); }catch(_e){}
    return true;
  }
  return { load, keep, makeDirs, relabel, get ready(){ return ready; }, get counts(){ return {...counts}; }, get music(){ return music.slice(); }, get root(){ return root; } };
})();
if(typeof window!=='undefined') window.MYDEP=MYDEP;
