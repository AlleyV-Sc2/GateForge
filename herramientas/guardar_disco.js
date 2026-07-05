"use strict";
// ============ GUARDADO A DISCO (File System Access API + fallback descarga) ============
const Disk = {
  dirHandle:null,
  supported(){ return 'showSaveFilePicker' in window || 'showDirectoryPicker' in window; },
  async pickDir(){
    if(!('showDirectoryPicker' in window)) return null;
    try{ this.dirHandle=await window.showDirectoryPicker({mode:'readwrite'}); return this.dirHandle; }
    catch(e){ return null; }
  },
  // Guarda un blob en una ruta relativa (crea subcarpetas) dentro del dir elegido,
  // o cae a descarga si no hay API/dir.
  async saveBlob(blob, relPath){
    if(this.dirHandle){
      const parts=relPath.split('/').filter(Boolean);
      const name=parts.pop();
      let dir=this.dirHandle;
      for(const p of parts){ dir=await dir.getDirectoryHandle(p,{create:true}); }
      const fh=await dir.getFileHandle(name,{create:true});
      const w=await fh.createWritable(); await w.write(blob); await w.close();
      return true;
    }
    // fallback: descarga directa
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=relPath.split('/').pop(); a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    return false;
  },
  // Guarda un canvas como PNG a disco/descarga
  async saveCanvas(canvas, relPath){
    const blob=await new Promise(res=>canvas.toBlob(res,'image/png'));
    return this.saveBlob(blob, relPath);
  }
};

// --- Guardado en disco (File System Access API, con fallback a descarga) ---
async function saveBlobToDisk(blob, suggestedName){
  if(window.showSaveFilePicker){
    try{
      const ext=suggestedName.split('.').pop();
      const handle=await window.showSaveFilePicker({suggestedName, types:[{description:'Imagen',accept:{['image/'+(ext==='png'?'png':'*')]:['.'+ext]}}]});
      const w=await handle.createWritable(); await w.write(blob); await w.close();
      return true;
    }catch(e){ if(e.name==='AbortError') return false; }
  }
  // fallback: descarga normal
  const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=suggestedName; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  return true;
}
// Guardar varios archivos en una CARPETA elegida (o ZIP de fallback)
async function saveManyToDisk(items, zipName){ // items: [{path, blob}]
  if(window.showDirectoryPicker){
    try{
      const dir=await window.showDirectoryPicker();
      for(const it of items){
        const parts=it.path.split('/').filter(Boolean);
        let cur=dir;
        for(let i=0;i<parts.length-1;i++) cur=await cur.getDirectoryHandle(parts[i],{create:true});
        const fh=await cur.getFileHandle(parts[parts.length-1],{create:true});
        const w=await fh.createWritable(); await w.write(it.blob); await w.close();
      }
      return 'folder';
    }catch(e){ if(e.name==='AbortError') return 'cancel'; }
  }
  // fallback ZIP
  const zip=new JSZip(); for(const it of items) zip.file(it.path,it.blob);
  const blob=await zip.generateAsync({type:'blob'});
  const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=zipName; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
  return 'zip';
}
// Recolorea un canvas: hue (-180..180), sat (0..2), light (-100..100), tinte rgb opcional
function recolorCanvas(srcCanvas, {hue=0,sat=1,light=0,tintR=null,tintG=null,tintB=null,tintAmt=0}={}){
  const W=srcCanvas.width,H=srcCanvas.height;
  const out=document.createElement('canvas'); out.width=W; out.height=H;
  const ctx=out.getContext('2d'); ctx.drawImage(srcCanvas,0,0);
  const img=ctx.getImageData(0,0,W,H), d=img.data;
  for(let i=0;i<d.length;i+=4){
    if(d[i+3]===0) continue;
    let r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255;
    // RGB→HSL
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b); let h,s,l=(mx+mn)/2;
    if(mx===mn){h=0;s=0;}else{const dd=mx-mn; s=l>0.5?dd/(2-mx-mn):dd/(mx+mn);
      if(mx===r)h=(g-b)/dd+(g<b?6:0); else if(mx===g)h=(b-r)/dd+2; else h=(r-g)/dd+4; h/=6;}
    h=(h*360+hue+360)%360/360; s=Math.max(0,Math.min(1,s*sat)); l=Math.max(0,Math.min(1,l+light/100));
    // HSL→RGB
    const hue2rgb=(p,q,t)=>{ if(t<0)t+=1; if(t>1)t-=1; if(t<1/6)return p+(q-p)*6*t; if(t<1/2)return q; if(t<2/3)return p+(q-p)*(2/3-t)*6; return p; };
    let R,G,B; if(s===0){R=G=B=l;}else{const q=l<0.5?l*(1+s):l+s-l*s,p=2*l-q; R=hue2rgb(p,q,h+1/3);G=hue2rgb(p,q,h);B=hue2rgb(p,q,h-1/3);}
    R*=255;G*=255;B*=255;
    if(tintR!==null&&tintAmt>0){ R=R*(1-tintAmt)+tintR*tintAmt; G=G*(1-tintAmt)+tintG*tintAmt; B=B*(1-tintAmt)+tintB*tintAmt; }
    d[i]=R|0; d[i+1]=G|0; d[i+2]=B|0;
  }
  ctx.putImageData(img,0,0);
  return out;
}

// --- Override storage (IndexedDB) ---
let _odb=null;
function odbInit(){
  return new Promise((res,rej)=>{
    const rq=indexedDB.open('LionheartOverride',1);
    rq.onerror=()=>rej(rq.error);
    rq.onsuccess=()=>{_odb=rq.result;res();};
    rq.onupgradeneeded=e=>{ const db=e.target.result; if(!db.objectStoreNames.contains('files')) db.createObjectStore('files',{keyPath:'path'}); };
  });
}
odbInit();
async function odbSave(path,blob,meta){
  const buf=await blob.arrayBuffer();
  const tx=_odb.transaction('files','readwrite');
  tx.objectStore('files').put({path,data:buf,...meta});
  return new Promise(r=>tx.oncomplete=r);
}

// --- Modal genérico para herramientas ---
function mdlModal(title,bodyHtml){
  let m=$('mdlToolModal');
  if(!m){
    m=document.createElement('div'); m.id='mdlToolModal'; m.className='modal-bg';
    m.innerHTML=`<div class="modal" style="width:min(880px,96vw)">
      <button class="modal-x" onclick="document.getElementById('mdlToolModal').classList.remove('show')">✕</button>
      <div class="modal-body" id="mdlToolBody"></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener('click',e=>{ if(e.target===m) m.classList.remove('show'); });
  }
  $('mdlToolBody').innerHTML=`<h2 style="margin-bottom:14px">${title}</h2>`+bodyHtml;
  m.classList.add('show');
  return $('mdlToolBody');
}

