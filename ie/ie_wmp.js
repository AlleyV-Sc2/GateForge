"use strict";
/* ============================================================ WORLD MAP (WMP V1.0) + MAP ICONS
   Reader / writer of the worldmap (layout from the IESDP, checked on the EET + BP-BGT-Worldmap files
   WORLDMAP.WMP, BGMAP.WMP and WORLDM25.WMP: written back unchanged they are byte-identical), the
   map icons (BAM V2 pages in PVRZ, as BPBGTMAP.BAM / MAPICONS.BAM) and a BAM V2 + PVRZ (DXT5) writer
   for new icons. Also the files a mod needs to add areas the way BP-BGT-Worldmap asks
   (docs/Modder's Notes: areas / links .tbl, worldmap.tra and ADD_WORLDMAP_TBL).
   No DOM here: the same code runs in the browser and in the tests.

   Map entry (0xB8): MOS · width · height · map number · name strref · start centre x/y · areas count /
     offset · links offset / count · icons BAM · flags.
   Area (0xF0): resref (current) · resref (original) · script name (32) · flags (1 visible, 2 revealed
     from a linked area, 4 can be visited, 8 visited) · icon (cycle of the icons BAM) · x · y · name and
     tooltip strrefs · loading MOS · first link + count for the north, west, south and east edges.
   Link (0xD8): destination area (index) · entrance name (32) · distance (× 4 = hours) · default entry
     (1 N, 2 E, 4 S, 8 W) · 5 random-encounter areas · encounter probability. */
const IEWMP = (()=>{
  const u16=(d,o)=>d[o]|(d[o+1]<<8), u32=(d,o)=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0, s32=(d,o)=>u32(d,o)|0;
  const str=(d,o,n)=>{ let s=''; for(let i=0;i<n;i++){ const c=d[o+i]; if(!c) break; s+=String.fromCharCode(c); } return s; };
  const SIDES=['N','W','S','E'];                    // order of the four (index, count) pairs in an area entry
  const SIDE_BIT={N:1,E:2,S:4,W:8};

  /* ---------- read */
  function parse(d){
    if(str(d,0,8)!=='WMAPV1.0') throw new Error('WMP no válido');
    const n=u32(d,8), off=u32(d,12), maps=[];
    for(let m=0;m<n;m++){
      const e=off+m*0xB8;
      const map={ mos:str(d,e,8), w:u32(d,e+8), h:u32(d,e+12), num:u32(d,e+16), name:s32(d,e+20), cx:u32(d,e+24), cy:u32(d,e+28),
        icons:str(d,e+0x30,8), flags:u32(d,e+0x38), _raw:d.slice(e,e+0xB8), areas:[], _order:null };
      const na=u32(d,e+0x20), oa=u32(d,e+0x24), ol=u32(d,e+0x28), nl=u32(d,e+0x2C);
      const links=[];
      for(let k=0;k<nl;k++){ const l=ol+k*0xD8;
        links.push({ dest:u32(d,l), entry:str(d,l+4,32), dist:u32(d,l+0x24), def:u32(d,l+0x28),
          enc:[0,1,2,3,4].map(i=>str(d,l+0x2C+i*8,8)), prob:u32(d,l+0x54), _raw:d.slice(l,l+0xD8), _i:k }); }
      for(let k=0;k<na;k++){ const a=oa+k*0xF0;
        const A={ res:str(d,a,8), orig:str(d,a+8,8), script:str(d,a+0x10,32), flags:u32(d,a+0x30), icon:u32(d,a+0x34),
          x:u32(d,a+0x38), y:u32(d,a+0x3C), name:s32(d,a+0x40), tip:s32(d,a+0x44), load:str(d,a+0x48,8),
          out:{N:[],W:[],S:[],E:[]}, _li:[], _raw:d.slice(a,a+0xF0) };
        SIDES.forEach((s,i)=>{ const st=u32(d,a+0x50+i*8), c=u32(d,a+0x54+i*8); A._li.push(st);
          for(let j=0;j<c;j++){ const L=links[st+j]; if(L) A.out[s].push(L); } });
        map.areas.push(A);
      }
      for(const L of links){ L.to=map.areas[L.dest]||null; }
      // the order in which the edges of each area were laid out in the file (kept when writing back)
      map._links=links;
      maps.push(map);
    }
    return {maps, _head:d.slice(0,16)};
  }

  /* ---------- write (fields are rewritten only when they changed, so unknown bytes survive) */
  const putStr=(b,o,s,n,old)=>{ if(old!==undefined && s===old) return; for(let i=0;i<n;i++) b[o+i]=0; for(let i=0;i<Math.min(n,s.length);i++) b[o+i]=s.charCodeAt(i)&255; };
  const put32=(b,o,v)=>{ v=v>>>0; b[o]=v&255; b[o+1]=(v>>>8)&255; b[o+2]=(v>>>16)&255; b[o+3]=(v>>>24)&255; };
  function write(W){
    const maps=W.maps; let size=16+maps.length*0xB8;
    const plan=maps.map(map=>{
      const areaIdx=new Map(map.areas.map((a,i)=>[a,i]));
      // links laid out area by area; inside an area the edges keep the order they had in the file
      const order=[], edge=[];
      for(const a of map.areas){
        const sides=SIDES.map((s,i)=>({s, i, first: a.out[s].length && a.out[s][0]._i!=null ? a.out[s][0]._i : Infinity, k:[0,3,2,1][i]}))
          .sort((p,q)=> (p.first-q.first) || (p.k-q.k));
        const ed={};
        for(const sd of sides){ ed[sd.s]={start:order.length, n:a.out[sd.s].length}; for(const L of a.out[sd.s]) order.push(L); }
        edge.push(ed);
      }
      const oa=size; size+=map.areas.length*0xF0; const ol=size; size+=order.length*0xD8;
      return {areaIdx, order, edge, oa, ol};
    });
    const out=new Uint8Array(size);
    out.set(W._head||new TextEncoder().encode('WMAPV1.0'),0); out.set([87,77,65,80,86,49,46,48],0);
    put32(out,8,maps.length); put32(out,12,16);
    maps.forEach((map,mi)=>{
      const P=plan[mi], e=16+mi*0xB8;
      if(map._raw) out.set(map._raw,e);
      const old=map._raw? parse_map_strings(map._raw) : {};
      putStr(out,e,map.mos,8,old.mos); put32(out,e+8,map.w); put32(out,e+12,map.h); put32(out,e+16,map.num); put32(out,e+20,map.name);
      put32(out,e+24,map.cx); put32(out,e+28,map.cy); put32(out,e+0x20,map.areas.length); put32(out,e+0x24,P.oa);
      put32(out,e+0x28,P.ol); put32(out,e+0x2C,P.order.length); putStr(out,e+0x30,map.icons,8,old.icons); put32(out,e+0x38,map.flags);
      map.areas.forEach((a,k)=>{
        const o=P.oa+k*0xF0; if(a._raw) out.set(a._raw,o);
        const r=a._raw? {res:str(a._raw,0,8), orig:str(a._raw,8,8), script:str(a._raw,0x10,32), load:str(a._raw,0x48,8)} : {};
        putStr(out,o,a.res,8,r.res); putStr(out,o+8,a.orig,8,r.orig); putStr(out,o+0x10,a.script,32,r.script);
        put32(out,o+0x30,a.flags); put32(out,o+0x34,a.icon); put32(out,o+0x38,a.x); put32(out,o+0x3C,a.y); put32(out,o+0x40,a.name); put32(out,o+0x44,a.tip);
        putStr(out,o+0x48,a.load,8,r.load);
        SIDES.forEach((s,i)=>{ const ed=P.edge[k][s]; put32(out,o+0x50+i*8, ed.n || !a._li || a._li[i]==null ? ed.start : a._li[i]); put32(out,o+0x54+i*8,ed.n); });   // an empty edge keeps the index the file gave it (unused by the engine)
      });
      P.order.forEach((L,k)=>{
        const o=P.ol+k*0xD8; if(L._raw) out.set(L._raw,o);
        const r=L._raw? {entry:str(L._raw,4,32), enc:[0,1,2,3,4].map(i=>str(L._raw,0x2C+i*8,8))} : {enc:[]};
        const di=P.areaIdx.get(L.to); put32(out,o, di!=null ? di : L.dest);
        putStr(out,o+4,L.entry||'',32,r.entry); put32(out,o+0x24,L.dist); put32(out,o+0x28,L.def);
        for(let i=0;i<5;i++) putStr(out,o+0x2C+i*8,(L.enc&&L.enc[i])||'',8,r.enc[i]);
        put32(out,o+0x54,L.prob);
      });
    });
    return out;
  }
  const parse_map_strings=raw=>({mos:str(raw,0,8), icons:str(raw,0x30,8)});

  /* ---------- map icons: BAM V2 (frames made of blocks of PVRZ pages «MOSnnnn») or V1 */
  function parseBam(d){
    const sig=str(d,0,8);
    if(sig==='BAM V2  '){
      const nF=u32(d,8), nC=u32(d,12), nB=u32(d,16), fo=u32(d,20), co=u32(d,24), bo=u32(d,28);
      const s16=(o)=>{ const v=u16(d,o); return v>=0x8000? v-0x10000 : v; };
      const frames=[]; for(let i=0;i<nF;i++){ const o=fo+i*12; frames.push({w:u16(d,o), h:u16(d,o+2), cx:s16(o+4), cy:s16(o+6), b0:u16(d,o+8), nb:u16(d,o+10)}); }
      const cycles=[]; for(let i=0;i<nC;i++){ const o=co+i*4; cycles.push({n:u16(d,o), start:u16(d,o+2)}); }
      const blocks=[]; for(let i=0;i<nB;i++){ const o=bo+i*0x1C; blocks.push({page:u32(d,o), sx:u32(d,o+4), sy:u32(d,o+8), w:u32(d,o+12), h:u32(d,o+16), dx:u32(d,o+20), dy:u32(d,o+24)}); }
      const pages=[...new Set(blocks.map(b=>b.page))].sort((a,b)=>a-b);
      return {v:2, frames, cycles, blocks, pages};
    }
    if(sig==='BAM V1  '){
      const nF=u16(d,8), nC=d[10], ck=d[11], fo=u32(d,12), po=u32(d,16), lo=u32(d,20);
      const s16=(o)=>{ const v=u16(d,o); return v>=0x8000? v-0x10000 : v; };
      const frames=[]; for(let i=0;i<nF;i++){ const o=fo+i*12; frames.push({w:u16(d,o), h:u16(d,o+2), cx:s16(o+4), cy:s16(o+6), off:u32(d,o+8)}); }
      const cycles=[]; for(let i=0;i<nC;i++){ const o=fo+nF*12+i*4; const n=u16(d,o), s=u16(d,o+2); cycles.push({n, start:s, list:[...Array(n).keys()].map(k=>u16(d,lo+(s+k)*2))}); }
      return {v:1, frames, cycles, d, ck, po, pages:[]};
    }
    throw new Error('BAM no válido: '+sig);
  }
  const pageName=p=>'MOS'+String(p).padStart(4,'0');
  // RGBA of one frame (pages: Map page → {w,h,rgba} from IEF.parsePvrz)
  function frameRGBA(B, fi, pages){
    const f=B.frames[fi]; if(!f || !f.w || !f.h) return null;
    const rgba=new Uint8ClampedArray(f.w*f.h*4);
    if(B.v===2){
      for(let k=0;k<f.nb;k++){ const b=B.blocks[f.b0+k], P=pages.get(b.page); if(!P) continue;
        for(let y=0;y<b.h;y++){ const sy=b.sy+y, dy=b.dy+y; if(sy>=P.h || dy>=f.h) break;
          const so=(sy*P.w+b.sx)*4, dO=(dy*f.w+b.dx)*4, n=Math.min(b.w, P.w-b.sx, f.w-b.dx)*4; rgba.set(P.rgba.subarray(so,so+n), dO); } }
    } else {
      const d=B.d, rle=!(f.off&0x80000000); let o=f.off&0x7fffffff, i=0, n=f.w*f.h;
      while(i<n){ const v=d[o++]; let r=1; if(rle && v===B.ck){ r=d[o++]+1; }
        for(let k=0;k<r && i<n;k++,i++){ if(v===B.ck && i>=0){ rgba[i*4+3]=0; continue; } const p=B.po+v*4; rgba[i*4]=d[p+2]; rgba[i*4+1]=d[p+1]; rgba[i*4+2]=d[p]; rgba[i*4+3]=255; } }
    }
    return {w:f.w, h:f.h, cx:f.cx, cy:f.cy, rgba};
  }
  // first frame of an icon cycle (what the map shows when nothing is hovered)
  function iconFrame(B, cycle){
    const c=B.cycles[cycle]; if(!c || !c.n) return -1;
    return B.v===2 ? c.start : c.list[0];
  }

  /* ---------- new icons: BAM V2 + PVRZ pages (DXT5), shelf-packed in 1024×1024 pages */
  function dxt5(px, out, o){
    let a0=0, a1=255; { let mn=255, mx=0; for(let i=0;i<16;i++){ const a=px[i*4+3]; if(a<mn) mn=a; if(a>mx) mx=a; } a0=mx; a1=mn; }
    out[o]=a0; out[o+1]=a1;
    const A=[a0,a1]; if(a0>a1){ for(let i=1;i<7;i++) A.push(((7-i)*a0+i*a1)/7|0); } else { for(let i=1;i<5;i++) A.push(((5-i)*a0+i*a1)/5|0); A.push(0,255); }
    let bits=0n; for(let i=0;i<16;i++){ const a=px[i*4+3]; let bk=0, bd=1e9; for(let k=0;k<8;k++){ const dd=Math.abs(A[k]-a); if(dd<bd){ bd=dd; bk=k; } } bits|=BigInt(bk)<<BigInt(3*i); }
    for(let i=0;i<6;i++) out[o+2+i]=Number((bits>>BigInt(8*i))&255n);
    // colour block, always the 4-colour mode (alpha lives in the alpha block)
    const idx=[]; for(let i=0;i<16;i++) if(px[i*4+3]>0) idx.push(i); if(!idx.length) for(let i=0;i<16;i++) idx.push(i);
    const to565=(r,g,b)=>((Math.round(r*31/255)<<11)|(Math.round(g*63/255)<<5)|Math.round(b*31/255));
    const fr565=c=>[((c>>11)&31)*255/31|0, ((c>>5)&63)*255/63|0, (c&31)*255/31|0];
    let ia=idx[0], ib=idx[0], best=-1;
    for(let i=0;i<idx.length;i++) for(let j=i+1;j<idx.length;j++){ const p=idx[i]*4, q=idx[j]*4, dd=(px[p]-px[q])**2+(px[p+1]-px[q+1])**2+(px[p+2]-px[q+2])**2; if(dd>best){ best=dd; ia=idx[i]; ib=idx[j]; } }
    let c0=to565(px[ia*4],px[ia*4+1],px[ia*4+2]), c1=to565(px[ib*4],px[ib*4+1],px[ib*4+2]);
    if(c0<c1){ const t=c0; c0=c1; c1=t; } if(c0===c1){ if(c0>0) c1=c0-1; else c0=1; }
    const P0=fr565(c0), P1=fr565(c1), pal=[P0,P1,[(2*P0[0]+P1[0])/3,(2*P0[1]+P1[1])/3,(2*P0[2]+P1[2])/3],[(P0[0]+2*P1[0])/3,(P0[1]+2*P1[1])/3,(P0[2]+2*P1[2])/3]];
    let cb=0; for(let i=0;i<16;i++){ let k=0, bd=1e9; for(let j=0;j<4;j++){ const dd=(px[i*4]-pal[j][0])**2+(px[i*4+1]-pal[j][1])**2+(px[i*4+2]-pal[j][2])**2; if(dd<bd){ bd=dd; k=j; } } cb|=k<<(2*i); }
    out[o+8]=c0&255; out[o+9]=c0>>8; out[o+10]=c1&255; out[o+11]=c1>>8; out[o+12]=cb&255; out[o+13]=(cb>>>8)&255; out[o+14]=(cb>>>16)&255; out[o+15]=(cb>>>24)&255;
  }
  function pvr3DXT5(rgba, W, H){
    const pvr=new Uint8Array(52+(W/4)*(H/4)*16), v=new DataView(pvr.buffer);
    v.setUint32(0,0x03525650,true); v.setUint32(8,11,true); v.setUint32(24,H,true); v.setUint32(28,W,true); v.setUint32(32,1,true); v.setUint32(36,1,true); v.setUint32(40,1,true); v.setUint32(44,1,true);
    const blk=new Uint8Array(64); let o=52;
    for(let by=0;by<H/4;by++) for(let bx=0;bx<W/4;bx++){ for(let y=0;y<4;y++) blk.set(rgba.subarray(((by*4+y)*W+bx*4)*4,((by*4+y)*W+bx*4+4)*4),y*16); dxt5(blk,pvr,o); o+=16; }
    return pvr;
  }
  // icons: [{frames:[{w,h,cx,cy,rgba}]}] (one cycle each) → {bam, pages:[{page, pvr (uncompressed PVR3)}]}
  // deflate() (async, zlib) turns a PVR3 into a .PVRZ body: see pvrz()
  function iconsBam(icons, firstPage){
    firstPage=firstPage||0;
    const PW=1024, PH=1024, pages=[], frames=[], blocks=[], cycles=[];
    let page=null, x=0, y=0, rowH=0;
    const newPage=()=>{ page={n:firstPage+pages.length, rgba:new Uint8Array(PW*PH*4), used:0}; pages.push(page); x=0; y=0; rowH=0; };
    for(const ic of icons){
      cycles.push({n:ic.frames.length, start:frames.length});
      for(const f of ic.frames){
        if(f.w>PW || f.h>PH) throw new Error('Icono demasiado grande (máx. 1024×1024)');
        const w=f.w+2, h=f.h+2;                                    // 1 px gap: DXT blocks never mix two icons
        if(!page) newPage();
        if(x+w>PW){ x=0; y+=rowH; rowH=0; }
        if(y+h>PH){ newPage(); }
        for(let r=0;r<f.h;r++) page.rgba.set(f.rgba.subarray(r*f.w*4,(r+1)*f.w*4), ((y+r)*PW+x)*4);
        frames.push({w:f.w, h:f.h, cx:f.cx, cy:f.cy, b0:blocks.length, nb:1});
        blocks.push({page:page.n, sx:x, sy:y, w:f.w, h:f.h, dx:0, dy:0});
        page.used=Math.max(page.used, y+h); x+=w; rowH=Math.max(rowH,h);
      }
    }
    // pages are trimmed to the height they use (power of two, at least 4)
    const outPages=pages.map(p=>{ const H=Math.max(4, 1<<Math.ceil(Math.log2(Math.max(4,p.used)))); return {page:p.n, w:PW, h:Math.min(PH,H), pvr:pvr3DXT5(p.rgba.subarray(0,PW*Math.min(PH,H)*4), PW, Math.min(PH,H))}; });
    const nF=frames.length, nC=cycles.length, nB=blocks.length, fo=32, co=fo+nF*12, bo=co+nC*4;
    const bam=new Uint8Array(bo+nB*0x1C), dv=new DataView(bam.buffer);
    bam.set([66,65,77,32,86,50,32,32]); dv.setUint32(8,nF,true); dv.setUint32(12,nC,true); dv.setUint32(16,nB,true); dv.setUint32(20,fo,true); dv.setUint32(24,co,true); dv.setUint32(28,bo,true);
    frames.forEach((f,i)=>{ const o=fo+i*12; dv.setUint16(o,f.w,true); dv.setUint16(o+2,f.h,true); dv.setInt16(o+4,f.cx,true); dv.setInt16(o+6,f.cy,true); dv.setUint16(o+8,f.b0,true); dv.setUint16(o+10,f.nb,true); });
    cycles.forEach((c,i)=>{ const o=co+i*4; dv.setUint16(o,c.n,true); dv.setUint16(o+2,c.start,true); });
    blocks.forEach((b,i)=>{ const o=bo+i*0x1C; [b.page,b.sx,b.sy,b.w,b.h,b.dx,b.dy].forEach((v,k)=>dv.setUint32(o+k*4,v,true)); });
    return {bam, pages:outPages};
  }
  // PVR3 → .PVRZ (uncompressed size + zlib)
  async function pvrz(pvr, deflate){ const z=await deflate(pvr), out=new Uint8Array(4+z.length); new DataView(out.buffer).setUint32(0,pvr.length,true); out.set(z,4); return out; }

  /* ---------- mod files in BP-BGT-Worldmap's convention (ADD_WORLDMAP_TBL) */
  const pad=(s,n)=>{ s=String(s); return s.length>=n? s+' ' : s+' '.repeat(n-s.length); };
  // rows: [{res, content, script, flags, icon, x, y, name ('@ref' | strref | 'N'), tip, load, comment}]
  function areasTbl(rows){
    const H=['SHORT_NAME','CONTENT','LONG_NAME','FLAGS','BAM_ANIM','X_POS','Y_POS','NAME','TOOLTIP','LOAD_IM'], Wd=[12,10,34,7,10,8,8,14,14,10];
    const line=c=>c.map((v,i)=>pad(v,Wd[i])).join('').trimEnd();
    return [line(H),''].concat(rows.map(r=>line([r.res, r.content||r.res, r.script||r.res, r.flags, r.icon, r.x, r.y, r.name, r.tip, r.load||'N'])+(r.comment?'   // '+r.comment:''))).join('\r\n')+'\r\n';
  }
  // links: [{from, side ('N','E','S','W'), to, entry, hours→dist, def, enc[5], prob, comment}]
  function linksTbl(rows){
    const H=['SRC_AREA','SRC_NWSE','TARGET_ARE','ENTRY_NAME','TRV_TIME','DEF_ENTRY','ENC1','ENC2','ENC3','ENC4','ENC5','ENC_PROB'], Wd=[10,10,12,34,10,11,10,10,10,10,10,9];
    const line=c=>c.map((v,i)=>pad(v,Wd[i])).join('').trimEnd();
    return [line(H),''].concat(rows.map(r=>line([r.from, r.side, r.to, entryCell(r.entry), r.dist, r.def, ...[0,1,2,3,4].map(i=>(r.enc&&r.enc[i])||'N'), r.prob])+(r.comment?'   // '+r.comment:''))).join('\r\n')+'\r\n';
  }
  // ADD_WORLDMAP_TBL reads «###» as a space inside an entrance name; an empty one is «N»
  const entryCell=s=>{ s=String(s||'').trim(); return s ? s.replace(/ /g,'###') : 'N'; };
  // texts: {ref: text} → worldmap.tra (@ref = ~text~)
  function tra(texts){ return Object.entries(texts).map(([k,v])=>`${k} = ~${String(v).replace(/~/g,'-')}~`).join('\r\n')+'\r\n'; }

  return { parse, write, parseBam, frameRGBA, iconFrame, pageName, iconsBam, pvrz, dxt5, pvr3DXT5, areasTbl, linksTbl, tra, entryCell, SIDES, SIDE_BIT };
})();
if(typeof module!=='undefined') module.exports=IEWMP;
