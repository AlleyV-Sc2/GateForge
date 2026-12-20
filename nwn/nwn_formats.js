"use strict";
/* ============================================================ NEVERWINTER NIGHTS (EE) FILE FORMATS
   BioWare's Aurora engine: KEY + BIF (game archives), ERF (modules .mod/.nwm, haks), GFF (areas ARE, instances
   GIT, module IFO…), 2DA tables, SET (tilesets, INI text), TLK (texts). No DOM: the same code runs in the browser
   and in the tests. Big archives are read in pieces: a «source» is {size, read(offset, length) → Promise<Uint8Array>}. */
const NWNF=(()=>{
  const u16=(d,o)=>d[o]|(d[o+1]<<8), s16=(d,o)=>{ const v=u16(d,o); return v>=0x8000? v-0x10000 : v; };
  const u32=(d,o)=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0, s32=(d,o)=>u32(d,o)|0;
  const f32=(()=>{ const b=new ArrayBuffer(4), f=new Float32Array(b), u=new Uint8Array(b); return (d,o)=>{ u[0]=d[o]; u[1]=d[o+1]; u[2]=d[o+2]; u[3]=d[o+3]; return f[0]; }; })();
  const str=(d,o,n)=>{ let s=''; for(let i=0;i<n;i++){ const c=d[o+i]; if(!c) break; s+=String.fromCharCode(c); } return s; };
  const utf8=(()=>{ const td= typeof TextDecoder!=='undefined'? new TextDecoder('windows-1252') : null; return (d,o,n)=> td? td.decode(d.subarray(o,o+n)) : str(d,o,n); })();
  const sig=(d,n)=>str(d,0,n||8);

  /* ---------- resource types (Aurora) */
  const TYPES={1:'bmp',3:'tga',4:'wav',6:'plt',7:'ini',10:'txt',2002:'mdl',2009:'nss',2010:'ncs',2012:'are',2013:'set',2014:'ifo',2015:'bic',
    2016:'wok',2017:'2da',2018:'tlk',2022:'txi',2023:'git',2025:'uti',2027:'utc',2029:'dlg',2030:'itp',2032:'utt',2033:'dds',2035:'uts',
    2036:'ltr',2037:'gff',2038:'fac',2040:'ute',2042:'utd',2044:'utp',2045:'dft',2046:'gic',2047:'gui',2051:'utm',2052:'dwk',2053:'pwk',
    2056:'jrl',2058:'utw',2060:'ssf',2061:'hak',2062:'nwm',2064:'ndb',2065:'ptm',2066:'ptt',2072:'mtr',2073:'ktx',2079:'gif',2080:'png',2081:'jpg',
    9997:'erf',9998:'bif',9999:'key'};
  const TYPE_ID={}; for(const k in TYPES) TYPE_ID[TYPES[k]]=+k;

  /* ---------- KEY V1: the list of every resource of the game and which BIF holds it */
  function parseKey(d){
    if(sig(d)!=='KEY V1  ') throw new Error('KEY no válido');
    const nBif=u32(d,8), nRes=u32(d,12), oBif=u32(d,16), oRes=u32(d,20), bifs=[], res=[];
    for(let i=0;i<nBif;i++){ const o=oBif+i*12; bifs.push({size:u32(d,o), name:str(d,u32(d,o+4),u16(d,o+8)).replace(/\\/g,'/'), drives:u16(d,o+10)}); }
    for(let i=0;i<nRes;i++){ const o=oRes+i*22, id=u32(d,o+18);
      res.push({name:str(d,o,16).toLowerCase(), type:u16(d,o+16), bif:id>>>20, idx:id&0xFFFFF}); }
    return {bifs, res};
  }
  /* ---------- BIFF V1: only its table is read; each resource is read when it is needed */
  async function bifIndex(src){
    const h=await src.read(0,20); if(sig(h)!=='BIFFV1  ') throw new Error('BIF no válido');
    const n=u32(h,8), off=u32(h,16), t=await src.read(off, n*16), out=new Map();
    for(let i=0;i<n;i++){ const o=i*16; out.set(u32(t,o)&0xFFFFF, {off:u32(t,o+4), size:u32(t,o+8), type:u32(t,o+12)}); }
    return out;
  }
  /* ---------- ERF / MOD / NWM / HAK: resource list */
  async function erfIndex(src){
    const h=await src.read(0,160), s=sig(h);
    if(!/^(ERF |MOD |HAK |SAV |NWM )V1\.[01]$/.test(s)) throw new Error('ERF no válido: '+s);
    const v11=s.endsWith('1.1'), n=u32(h,16), oKey=u32(h,24), oRes=u32(h,28), kl=v11? 40 : 24, nl=v11? 32 : 16;
    const k=await src.read(oKey, n*kl), r=await src.read(oRes, n*8), out=[];
    for(let i=0;i<n;i++){ const o=i*kl; out.push({name:str(k,o,nl).toLowerCase(), type:u16(k,o+nl+4), off:u32(r,i*8), size:u32(r,i*8+4)}); }
    return out;
  }

  /* ---------- GFF V3.2: generic tree of structs, lists and fields → plain JS objects */
  function parseGff(d){
    const t=str(d,0,4).trim(), ver=str(d,4,4); if(ver!=='V3.2') throw new Error('GFF no válido: '+t+ver);
    const [oS,nS,oF,nF,oL,nL,oD,,oFI,,oLI]=[...Array(11)].map((_,i)=>u32(d,8+i*4));
    const label=i=>str(d,oL+i*16,16);
    const field=fi=>{
      const o=oF+fi*12, type=u32(d,o), lab=label(u32(d,o+4)), v=o+8, dd=oD+u32(d,v);
      switch(type){
        case 0: return [lab,d[v]]; case 1: return [lab,(d[v]<<24)>>24]; case 2: return [lab,u16(d,v)]; case 3: return [lab,s16(d,v)];
        case 4: return [lab,u32(d,v)]; case 5: return [lab,s32(d,v)]; case 8: return [lab,f32(d,v)];
        case 6: return [lab, u32(d,dd)+u32(d,dd+4)*4294967296]; case 7: return [lab, u32(d,dd)+s32(d,dd+4)*4294967296];
        case 9: { const b=new DataView(d.buffer,d.byteOffset+dd,8); return [lab,b.getFloat64(0,true)]; }
        case 10: return [lab, utf8(d,dd+4,u32(d,dd))];
        case 11: return [lab, str(d,dd+1,d[dd]).toLowerCase()];
        case 12: { const sr=u32(d,dd+4), n=u32(d,dd+8), strings={}; let p=dd+12;
          for(let i=0;i<n;i++){ const id=u32(d,p), len=u32(d,p+4); strings[id]=utf8(d,p+8,len); p+=8+len; }
          return [lab, {strref: sr===0xFFFFFFFF? -1 : sr, strings}]; }
        case 13: return [lab, d.slice(dd+4, dd+4+u32(d,dd))];
        case 14: return [lab, struct(u32(d,v))];
        case 15: { const lo=oLI+u32(d,v), n=u32(d,lo), a=[]; for(let i=0;i<n;i++) a.push(struct(u32(d,lo+4+i*4))); return [lab,a]; }
        case 16: return [lab, [0,1,2,3].map(i=>f32(d,dd+i*4))]; case 17: return [lab, [0,1,2].map(i=>f32(d,dd+i*4))];
        default: return [lab,null];
      }
    };
    const struct=si=>{
      const o=oS+si*12, type=u32(d,o), dv=u32(d,o+4), n=u32(d,o+8), obj={__type:type};
      if(n===1){ const [k,v]=field(dv); obj[k]=v; }
      else for(let i=0;i<n;i++){ const [k,v]=field(u32(d,oFI+dv+i*4)); obj[k]=v; }
      return obj;
    };
    const root=struct(0); root.__file=t; return root;
  }
  // a localized name: the text in the language asked for (0 = English, 2 = Spanish…), else any, else the TLK
  // a localised name: the text written in the file for this language (0 English, 1 French, 2 German, 3 Italian,
  // 4 Spanish, 5 Polish), else the game's text (dialog.tlk of that language), else any text in the file
  function locName(ls, lang, tlk){
    if(!ls) return ''; const s=ls.strings||{};
    for(const k of [lang*2, lang*2+1]) if(s[k]) return s[k];
    const t= tlk && ls.strref>=0 ? tlk(ls.strref) : ''; if(t) return t;
    for(const k of [0,1]) if(s[k]) return s[k];
    return Object.values(s)[0] || '';
  }
  const LANG_ID={en:0, fr:1, de:2, it:3, es:4, pl:5};

  /* ---------- 2DA V2.0 (text): rows of named columns */
  function parse2da(d){
    const txt= typeof d==='string'? d : str(d,0,d.length), lines=txt.split(/\r?\n/);
    if(!/^2DA\s+V2\.0/.test(lines[0])) throw new Error('2DA no válido');
    const tok=l=>{ const out=[]; const re=/"([^"]*)"|(\S+)/g; let m; while((m=re.exec(l))) out.push(m[1]!==undefined? m[1] : m[2]); return out; };
    let i=1; while(i<lines.length && !lines[i].trim()) i++;
    const cols=tok(lines[i++]).map(c=>c.toLowerCase()), rows=[];
    for(;i<lines.length;i++){ const tt=tok(lines[i]); if(!tt.length) continue; const row={}; cols.forEach((c,j)=>{ const v=tt[j+1]; row[c]= (v===undefined||v==='****')? null : v; }); rows[+tt[0]]=row; }
    return {cols, rows};
  }
  /* ---------- INI text (SET files): sections of key=value */
  function parseIni(d){
    const txt= typeof d==='string'? d : str(d,0,d.length), out={}; let cur=null;
    for(const raw of txt.split(/\r?\n/)){ const l=raw.trim(); if(!l || l[0]===';') continue;
      const m=/^\[(.+)\]$/.exec(l); if(m){ cur=out[m[1].toLowerCase()]={}; continue; }
      const e=l.indexOf('='); if(cur && e>0) cur[l.slice(0,e).trim().toLowerCase()]=l.slice(e+1).trim(); }
    return out;
  }
  // a tileset: its tiles (model, walkmesh…), height of a height step, grass, interior…
  function parseSet(d){
    const I=parseIni(d), g=I.general||{}, tiles=[], n=+((I.tiles||{}).count||0);
    for(let i=0;i<n;i++){ const t=I['tile'+i]||{}; tiles.push({model:(t.model||'').toLowerCase(), walk:(t.walkmesh||'').toLowerCase(), doors:+(t.doors||0), sounds:+(t.sounds||0),
      tl:t.topleft, tr:t.topright, bl:t.bottomleft, br:t.bottomright, map2d:(t.imagemap2d||'').toLowerCase(), path:t.pathnode}); }
    const gr=I.grass||{};
    return { name:g.name||'', displayName:g.displayname, interior:+(g.interior||0)===1, transition:+(g.transition||5), envmap:(g.envmap||'').toLowerCase(),
      tiles, grass:{on:+(gr.grass||0)===1, texture:(gr.grasstexture||'').toLowerCase(), density:+(gr.density||0), height:+(gr.height||0),
        ambient:[+(gr.ambientred||0),+(gr.ambientgreen||0),+(gr.ambientblue||0)], diffuse:[+(gr.diffusered||0),+(gr.diffusegreen||0),+(gr.diffuseblue||0)]}, ini:I };
  }
  /* ---------- TLK V3.0: texts by number */
  function parseTlk(d){
    if(sig(d)!=='TLK V3.0') throw new Error('TLK no válido');
    const n=u32(d,12), oStr=u32(d,16);
    return i=>{ if(i<0||i>=n) return ''; const o=20+i*40, fl=u32(d,o); if(!(fl&1)) return ''; return utf8(d, oStr+u32(d,o+28), u32(d,o+32)); };
  }

  return { u16, s16, u32, s32, f32, str, sig, TYPES, TYPE_ID, parseKey, bifIndex, erfIndex, parseGff, locName, LANG_ID, parse2da, parseIni, parseSet, parseTlk };
})();
if(typeof module!=='undefined') module.exports=NWNF;
