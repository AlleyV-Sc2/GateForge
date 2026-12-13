"use strict";
/* ============================================================ SAVE A GAME AREA (phase 4)
   Writes an opened (and edited) game area as loose override files into a folder the user picks:
   ARE, WED (+N), SR/HT/LM/LN BMP, and only when the picture changed: TIS (+N) with the new tiles in
   new PVRZ pages (EE) or palette tiles (classic), and the MOS minimap. New texts typed in the editor
   go to a small WeiDU snippet (SAY at the exact offset), because override files cannot add strings.
   Every ARE record starts from its original bytes (_raw), so fields the editor does not show survive.
   The writers below need no DOM (tested in node); the dialog at the end is the browser part. */
const IESAVE = (()=>{
  const U32=0xFFFFFFFF;
  const W_=()=> (typeof IEW!=='undefined' ? IEW : global.IEW);
  const F_=()=> (typeof IEF!=='undefined' ? IEF : global.IEF);
  let deflate=async u=>{ const s=new Blob([u]).stream().pipeThrough(new CompressionStream('deflate')); return new Uint8Array(await new Response(s).arrayBuffer()); };
  const unb64=s=>{ if(!s) return null; if(typeof atob==='function'){ const t=atob(s), u=new Uint8Array(t.length); for(let i=0;i<t.length;i++) u[i]=t.charCodeAt(i); return u; } return new Uint8Array(Buffer.from(s,'base64')); };
  const num=v=>{ v=Math.round(+v||0); return isFinite(v)? v : 0; };
  // a record: its original bytes (or zeros) + typed setters at fixed offsets
  function R(size, raw){
    const u=new Uint8Array(size); const r=typeof raw==='string'? unb64(raw) : raw; if(r) u.set(r.subarray(0,Math.min(size,r.length)));
    const dv=new DataView(u.buffer);
    const o={ u,
      u8:(p,v)=>{ u[p]=Math.max(0,Math.min(255,num(v))); return o; },
      u16:(p,v)=>{ dv.setUint16(p,Math.max(0,Math.min(65535,num(v))),true); return o; },
      s16:(p,v)=>{ dv.setInt16(p,Math.max(-32768,Math.min(32767,num(v))),true); return o; },
      u32:(p,v)=>{ dv.setUint32(p,(v==null? 0 : v===-1? U32 : num(v))>>>0,true); return o; },
      s32:(p,v)=>{ dv.setInt32(p,num(v)|0,true); return o; },
      // text fields are only rewritten when they changed (the bytes after the end of a name stay as they were)
      str:(p,s,n)=>{ s=String(s==null?'':s).slice(0,n); let cur=''; for(let i=0;i<n && u[p+i];i++) cur+=String.fromCharCode(u[p+i]); if(cur===s) return o;
        for(let i=0;i<n;i++) u[p+i]= i<s.length ? s.charCodeAt(i)&255 : 0; return o; },
      res:(p,s)=>{ s=String(s||'').toUpperCase().slice(0,8); let cur=''; for(let i=0;i<8 && u[p+i];i++) cur+=String.fromCharCode(u[p+i]); if(cur.toUpperCase().trim()===s) return o; return o.str(p,s,8); } };
    return o;
  }
  const bbox=p=>{ if(!p||p.length<2) return [0,0,0,0]; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<p.length;i+=2){ x0=Math.min(x0,p[i]); x1=Math.max(x1,p[i]); y0=Math.min(y0,p[i+1]); y1=Math.max(y1,p[i+1]); } return [Math.max(0,x0),Math.max(0,y0),Math.max(0,x1),Math.max(0,y1)]; };
  const STRS=['info','lockText','speaker','text'];

  /* ================================================================ ARE V1.0 */
  // ie = map.ie · area = map.area (travel, entrances, type flags, weather, script, songs) · opt.wed = WED name
  function writeAre(ie, area, opt){
    opt=opt||{}; const warn=[], says=[];
    const typeWord=[['outdoor',1],['daynight',2],['weather',4],['city',8],['forest',16],['dungeon',32],['night',64],['rest',128]].reduce((w,[k,b])=>w|(area.flags&&area.flags[k]?b:0),0);
    const verts=[]; const addV=p=>{ const first=verts.length/2; for(let i=0;i+1<(p||[]).length;i+=2) verts.push(p[i],p[i+1]); return [first,verts.length/2-first]; };
    const sayAt=[];                                                  // [recordIndexInList, list, fieldOffset, text]
    // ---- records
    const regions=[...ie.triggers.map(r=>({...r,type:0})), ...ie.infos.map(r=>({...r,type:1})),
      ...area.travel.map(t=>({...(t._ie||{cursor:30,flags:4,info:U32}), _pts0:t._ie&&t._ie.pts, box:t._ie&&t._ie.box, name:t.name, dest:t.dest, entrance:t.entrance, pts:t.pts, type:2}))];
    const items=[], conts=[];
    for(const c of ie.containers){ conts.push({c, first:items.length}); for(const it of c.items||[]) items.push(it); }
    // ---- vertices: regions, containers, door outlines and blocked cells
    const rv=regions.map(r=>addV(r.pts)), cv=conts.map(({c})=>addV(c.pts));
    const dv=ie.doors.map(d=>({o:addV(d.open), c:addV(d.closed), io:addV(d.impOpen||[]), ic:addV(d.impClosed||[])}));
    if(verts.length/2>65535) throw new Error('Demasiados puntos en los contornos ('+verts.length/2+' > 65535)');
    for(const t of ie.tiled||[]){ const r=unb64(t._raw); if(r && r.length>=0x38 && (r[0x30]|r[0x31]<<8|r[0x32]|r[0x33]<<8)) warn.push('tiled'); }
    // ---- offsets
    const SZ={act:0x110,reg:0xC4,spn:0xC8,ent:0x68,con:0xC0,itm:0x14,amb:0xD4,vr:0x54,door:0xC8,anim:0x4C,til:0x6C,note:0x34,trap:0x1C};
    const expl=unb64(ie.explored)||new Uint8Array(0);
    let p=0x11C; const off={};
    const take=(k,n)=>{ off[k]=p; p+=n; };
    take('act',ie.actors.length*SZ.act); take('reg',regions.length*SZ.reg); take('spn',ie.spawns.length*SZ.spn); take('ent',area.entr.length*SZ.ent);
    take('con',conts.length*SZ.con); take('itm',items.length*SZ.itm); take('vert',verts.length*2); take('amb',ie.ambients.length*SZ.amb);
    take('vr',ie.variables.length*SZ.vr); take('expl',expl.length); take('door',ie.doors.length*SZ.door); take('anim',ie.anims.length*SZ.anim);
    take('til',(ie.tiled||[]).length*SZ.til); take('song',0x90); take('rest',0xE4); take('note',ie.notes.length*SZ.note); take('trap',ie.traps.length*SZ.trap);
    const effs=ie.traps.map(t=>unb64(t.effData)); effs.forEach(e=>{ if(e) p+=e.length; });
    const cres=ie.actors.map(a=>unb64(a.creData)); cres.forEach(c=>{ if(c) p+=c.length; });
    const out=new Uint8Array(p), put=(at,u)=>out.set(u,at);
    // ---- header
    const H=ie.header||{}, h=R(0x11C,H._raw);
    h.str(0,'AREAV1.0',8).res(8,opt.wed||H.wed).u32(0x14,H.flags||0)
     .res(0x18,H.north).u32(0x20,H.northFlags||0).res(0x24,H.east).u32(0x2C,H.eastFlags||0).res(0x30,H.south).u32(0x38,H.southFlags||0).res(0x3C,H.west).u32(0x44,H.westFlags||0)
     .u16(0x48,(typeWord | ((H.type||0) & ~0xFF))>>>0).u16(0x4A,area.rain).u16(0x4C,area.snow).u16(0x4E,H.fog||0).u16(0x50,area.lightning).u16(0x52,H.wind||0)
     .u32(0x54,off.act).u16(0x58,ie.actors.length).u16(0x5A,regions.length).u32(0x5C,off.reg).u32(0x60,off.spn).u32(0x64,ie.spawns.length).u32(0x68,off.ent).u32(0x6C,area.entr.length)
     .u32(0x70,off.con).u16(0x74,conts.length).u16(0x76,items.length).u32(0x78,off.itm).u32(0x7C,off.vert).u16(0x80,verts.length/2).u16(0x82,ie.ambients.length).u32(0x84,off.amb)
     .u32(0x88,off.vr).u32(0x8C,ie.variables.length).res(0x94,area.script).u32(0x9C,expl.length).u32(0xA0,off.expl).u32(0xA4,ie.doors.length).u32(0xA8,off.door)
     .u32(0xAC,ie.anims.length).u32(0xB0,off.anim).u32(0xB4,(ie.tiled||[]).length).u32(0xB8,off.til).u32(0xBC,off.song).u32(0xC0,off.rest).u32(0xC4,off.note).u32(0xC8,ie.notes.length)
     .u32(0xCC,off.trap).u32(0xD0,ie.traps.length).res(0xD4,H.restDay).res(0xDC,H.restNight);
    put(0,h.u);
    const strField=(base,o,k,at,what)=>{ const v=o[k]; if(o[k+'_new']) says.push({off:base+at, text:o[k+'_new'], what:what||o.name||k}); return v==null? U32 : v; };
    // ---- actors (embedded CREs go at the end)
    let creAt=p - cres.reduce((s,c)=>s+(c?c.length:0),0);
    ie.actors.forEach((a,i)=>{ const r=R(SZ.act,a._raw), c=cres[i];
      r.str(0,a.name,32).u16(0x20,a.x).u16(0x22,a.y).u16(0x24,a.dx??a.x).u16(0x26,a.dy??a.y).u32(0x28,a.flags).u16(0x2C,a.spawned).u32(0x30,a.anim).u16(0x34,a.orient&15)
       .u32(0x38,a.removal==null?U32:a.removal).u16(0x3C,a.moveDist).u16(0x3E,a.moveDistObj).u32(0x40,a.schedule==null?U32:a.schedule).u32(0x44,a.talked)
       .res(0x48,a.dialog).res(0x50,a.scrOverride).res(0x58,a.scrGeneral).res(0x60,a.scrClass).res(0x68,a.scrRace).res(0x70,a.scrDefault).res(0x78,a.scrSpecific).res(0x80,a.cre);
      if(!a._raw) r.u8(0x2E, String(a.cre||'').toUpperCase().charCodeAt(0)||0);
      if(c){ r.u32(0x88,creAt).u32(0x8C,c.length); put(creAt,c); creAt+=c.length; } else r.u32(0x88,0).u32(0x8C,0);
      put(off.act+i*SZ.act,r.u); });
    // ---- regions
    const keepBox=(o,pts,orig)=> o && o.length===4 && (orig==null || JSON.stringify(orig)===JSON.stringify(pts)) ? o : bbox(pts);
    regions.forEach((g,i)=>{ const base=off.reg+i*SZ.reg, r=R(SZ.reg,g._raw), b=keepBox(g.box,g.pts,g._pts0), [f,n]=rv[i];
      r.str(0,g.name,32).u16(0x20,g.type).u16(0x22,b[0]).u16(0x24,b[1]).u16(0x26,b[2]).u16(0x28,b[3]).u16(0x2A,n).u32(0x2C,f).u32(0x30,g.trigger||0).u32(0x34,g.cursor??0)
       .res(0x38,g.dest).str(0x40,g.entrance,32).u32(0x60,g.flags||0).u32(0x64,strField(base,g,'info',0x64))
       .u16(0x68,g.trapDetect).u16(0x6A,g.trapRemove).u16(0x6C,g.trapped).u16(0x6E,g.trapDetected).u16(0x70,g.launchX).u16(0x72,g.launchY)
       .res(0x74,g.key).res(0x7C,g.script).u16(0x84,g.useX).u16(0x86,g.useY).res(0xBC,g.sound);
      put(base,r.u); });
    // ---- spawn points
    ie.spawns.forEach((s,i)=>{ const r=R(SZ.spn,s._raw); r.str(0,s.name,32).u16(0x20,s.x).u16(0x22,s.y);
      for(let k=0;k<10;k++) r.res(0x24+k*8,(s.cres||[])[k]||'');
      r.u16(0x74,s.count).u16(0x76,s.base).u16(0x78,s.freq).u16(0x7A,s.method).u32(0x7C,s.removal).u16(0x80,s.moveDist).u16(0x82,s.moveDistObj).u16(0x84,s.max).u16(0x86,s.active)
       .u32(0x88,s.schedule==null?U32:s.schedule).u16(0x8C,s.dayProb).u16(0x8E,s.nightProb);
      put(off.spn+i*SZ.spn,r.u); });
    // ---- entrances
    area.entr.forEach((e,i)=>{ const r=R(SZ.ent,e._raw); r.str(0,e.name,32).u16(0x20,e.x).u16(0x22,e.y).u16(0x24,(e.orient||0)&15); put(off.ent+i*SZ.ent,r.u); });
    // ---- containers + items
    conts.forEach(({c,first},i)=>{ const base=off.con+i*SZ.con, r=R(SZ.con,c._raw), b=keepBox(c.box,c.pts), [f,n]=cv[i];
      r.str(0,c.name,32).u16(0x20,c.x).u16(0x22,c.y).u16(0x24,c.type).u16(0x26,c.lock).u32(0x28,c.flags||0).u16(0x2C,c.trapDetect).u16(0x2E,c.trapRemove).u16(0x30,c.trapped).u16(0x32,c.trapDetected)
       .u16(0x34,c.launchX).u16(0x36,c.launchY).u16(0x38,b[0]).u16(0x3A,b[1]).u16(0x3C,b[2]).u16(0x3E,b[3]).u32(0x40,first).u32(0x44,(c.items||[]).length).res(0x48,c.trapScript)
       .u32(0x50,f).u16(0x54,n).u16(0x56,c.range).str(0x58,c.owner,32).res(0x78,c.key).u32(0x80,c.breakDiff).u32(0x84,strField(base,c,'lockText',0x84));
      put(base,r.u); });
    items.forEach((it,i)=>{ const r=R(SZ.itm,it._raw); r.res(0,it.res).u16(8,it.expire).u16(10,it.q1).u16(12,it.q2).u16(14,it.q3).u32(16,it.flags||0); put(off.itm+i*SZ.itm,r.u); });
    // ---- vertices
    { const v=new DataView(out.buffer); for(let i=0;i<verts.length;i++) v.setUint16(off.vert+i*2,Math.max(0,Math.min(65535,num(verts[i]))),true); }
    // ---- ambients
    ie.ambients.forEach((a,i)=>{ const r=R(SZ.amb,a._raw), S=(a.sounds||[]).slice(0,10);
      r.str(0,a.name,32).u16(0x20,a.x).u16(0x22,a.y).u16(0x24,a.radius).u16(0x26,a.height).u32(0x28,a.pitchVar).u16(0x2C,a.volVar).u16(0x2E,a.volume);
      for(let k=0;k<10;k++) r.res(0x30+k*8,S[k]||''); r.u16(0x80,S.length).u32(0x84,a.interval).u32(0x88,a.intervalVar).u32(0x8C,a.schedule==null?U32:a.schedule).u32(0x90,a.flags||0);
      put(off.amb+i*SZ.amb,r.u); });
    // ---- variables, explored, doors, animations, tiled objects
    ie.variables.forEach((v,i)=>{ const r=R(SZ.vr,v._raw); r.str(0,v.name,32).u16(0x20,v.type||0).s32(0x28,v.value); put(off.vr+i*SZ.vr,r.u); });
    put(off.expl,expl);
    ie.doors.forEach((d,i)=>{ const base=off.door+i*SZ.door, r=R(SZ.door,d._raw), V=dv[i], bo=keepBox(d.boxOpen,d.open), bc=keepBox(d.boxClosed,d.closed);
      r.str(0,d.name,32).res(0x20,d.id).u32(0x28,d.flags||0).u32(0x2C,V.o[0]).u16(0x30,V.o[1]).u16(0x32,V.c[1]).u32(0x34,V.c[0])
       .u16(0x38,bo[0]).u16(0x3A,bo[1]).u16(0x3C,bo[2]).u16(0x3E,bo[3]).u16(0x40,bc[0]).u16(0x42,bc[1]).u16(0x44,bc[2]).u16(0x46,bc[3])
       .u32(0x48,V.io[0]).u16(0x4C,V.io[1]).u16(0x4E,V.ic[1]).u32(0x50,V.ic[0]).u16(0x54,d.hp).u16(0x56,d.ac).res(0x58,d.sndOpen).res(0x60,d.sndClose).u32(0x68,d.cursor??30)
       .u16(0x6C,d.trapDetect).u16(0x6E,d.trapRemove).u16(0x70,d.trapped).u16(0x72,d.trapDetected).u16(0x74,d.launchX).u16(0x76,d.launchY).res(0x78,d.key).res(0x80,d.script)
       .u32(0x88,d.secret).u32(0x8C,d.lock).u16(0x90,d.p1x).u16(0x92,d.p1y).u16(0x94,d.p2x).u16(0x96,d.p2y).u32(0x98,strField(base,d,'lockText',0x98)).str(0x9C,d.travel,24)
       .u32(0xB4,strField(base,d,'speaker',0xB4)).res(0xB8,d.dialog);
      put(base,r.u); });
    ie.anims.forEach((a,i)=>{ const r=R(SZ.anim,a._raw);
      r.str(0,a.name,32).u16(0x20,a.x).u16(0x22,a.y).u32(0x24,a.schedule==null?U32:a.schedule).res(0x28,a.bam).u16(0x30,a.seq).u16(0x32,a.frame).u32(0x34,a.flags||0)
       .s16(0x38,a.height).u16(0x3A,a.trans).u16(0x3C,a.startRange).u8(0x3E,a.loopChance).u8(0x3F,a.skip).res(0x40,a.palette);
      put(off.anim+i*SZ.anim,r.u); });
    (ie.tiled||[]).forEach((t,i)=>put(off.til+i*SZ.til, R(SZ.til,t._raw).u));
    // ---- songs, rest encounters
    { const S=ie.songs||{}, r=R(0x90,S._raw); if(!S._raw) for(let k=0;k<5;k++) r.u32(0x14+k*4,U32);
      r.u32(0,area.songDay).u32(4,area.songNight).u32(8,S.win==null?0:S.win).u32(12,S.battle==null?0:S.battle).u32(16,S.lose==null?0:S.lose)
       .res(0x3C,S.ambDay1).res(0x44,S.ambDay2).u32(0x4C,S.ambDayVol==null?100:S.ambDayVol).res(0x50,S.ambNight1).res(0x58,S.ambNight2).u32(0x60,S.ambNightVol==null?100:S.ambNightVol).u32(0x64,S.reverb||0);
      put(off.song,r.u); }
    { const S=ie.rest, r=R(0xE4,S&&S._raw);
      if(S){ if(!S._raw) for(let k=0;k<10;k++) r.u32(0x20+k*4,U32);
        r.str(0,S.name,32); for(let k=0;k<10;k++) r.res(0x48+k*8,(S.cres||[])[k]||'');
        r.u16(0x98,S.count).u16(0x9A,S.difficulty).u16(0xA4,S.max).u16(0xA6,S.active).u16(0xA8,S.dayProb).u16(0xAA,S.nightProb); }
      put(off.rest,r.u); }
    // ---- map notes, projectile traps (+ their effects)
    ie.notes.forEach((n,i)=>{ const base=off.note+i*SZ.note, r=R(SZ.note,n._raw); r.u16(0,n.x).u16(2,n.y).u32(4,strField(base,n,'text',4,`note ${n.x},${n.y}`)).u16(8,n.text_new?1:n.where).u16(10,n.color); put(base,r.u); });
    let effAt=off.trap+ie.traps.length*SZ.trap;
    ie.traps.forEach((t,i)=>{ const r=R(SZ.trap,t._raw), e=effs[i];
      r.res(0,t.pro).u16(0x10,t.ticks).u16(0x14,t.x).u16(0x16,t.y).u16(0x18,t.z).u8(0x1A,t.target).u8(0x1B,t.party);
      if(e){ r.u32(8,effAt).u16(0xC,e.length); put(effAt,e); effAt+=e.length; } else { const raw=unb64(t._raw); if(raw && (raw[0xC]|raw[0xD]<<8)) warn.push('trapfx'); r.u32(8,0).u16(0xC,0); }
      put(off.trap+i*SZ.trap,r.u); });
    return {bytes:out, says, warn:[...new Set(warn)], counts:{actors:ie.actors.length, regions:regions.length, containers:conts.length, items:items.length, doors:ie.doors.length, vertices:verts.length/2}};
  }

  /* ================================================================ WED V1.3 (tiles, doors, walls, water) */
  // T = tile layer (w,h,prim,alt,wmask,door,doors,frames,subs) · tis = overlay-0 tileset name · walls = area walls
  // wedDoors = map.ie.wedDoors · ovMeta = map.ie.wedOverlays (movement, water cells) · subsTis = names of overlays 1-4 (night may differ)
  function writeWed(T, tis, walls, wedDoors, ovMeta, subsTis, remap){
    const nT=T.w*T.h; ovMeta=ovMeta||[]; const rm= remap || (t=>t);      // remap: tile numbers of another tileset (night) for the new tiles
    // overlays: 0 = area; 1-4 = water / lava (their own small tile maps, kept from the original WED)
    const ovs=[{w:T.w, h:T.h, tis, movement:(ovMeta[0]&&ovMeta[0].movement)||0, cells:Array.from({length:nT},(_,i)=>{
      const fr=T.frames&&T.frames[i]; const frames= fr && fr[0]===T.prim[i] ? fr : [T.prim[i]];
      return {frames:frames.map(rm), alt:T.alt[i]<0? -1 : rm(T.alt[i]), mask:T.wmask[i]}; })}];
    for(let k=1;k<5;k++){ const name=subsTis? subsTis[k-1] : (T.subs[k-1]&&T.subs[k-1].tis); const M=ovMeta[k];
      if(!name){ ovs.push({w:0,h:0,tis:'',movement:0,cells:[]}); continue; }
      if(M && M.cells && M.cells.length) ovs.push({w:M.w, h:M.h, tis:name, movement:M.movement||0, cells:M.cells.map(c=>({frames:c.frames, alt:c.alt, mask:c.mask}))});
      else ovs.push({w:1, h:1, tis:name, movement:0, cells:[{frames:[(T.subs[k-1]&&T.subs[k-1].tile)||0], alt:-1, mask:0}]}); }
    // doors: their cells (from the tile map), wall polygons
    const nD=(wedDoors||[]).length, dCells=[]; for(let d=0;d<nD;d++) dCells.push([]);
    for(let i=0;i<nT;i++){ const d=T.door[i]; if(d>=0 && d<nD) dCells[d].push(i); }
    // polygons: walls first (the secondary header counts only these), door walls after
    const polys=[], verts=[];
    const addPoly=(pts,flags,base)=>{ const first=verts.length/2; let fl=flags==null?9:flags;
      if(base){ fl|=4|1; verts.push(num(base[0]),num(base[1]),num(base[2]),num(base[3])); }
      for(let i=0;i+1<pts.length;i+=2) verts.push(num(pts[i]),num(pts[i+1]));
      const all=verts.slice(first*2), b= all.length>=2 ? bbox(all) : [65535,65535,65535,65535];   // box over every vertex (baseline included); empty: 65535 as in the game
      polys.push({first, count:verts.length/2-first, flags:fl&255, x0:b[0], x1:b[2], y0:b[1], y1:b[3], empty:pts.length<2}); };
    const wl=(walls||[]).filter(w=>w && w.pts); for(const w of wl) addPoly(w.pts,w.flags,w.base);      // even empty ones: keeps the original numbering
    const nWall=polys.length, dp=[];
    for(let d=0;d<nD;d++){ const D=wedDoors[d], o0=polys.length; for(const p of D.open||[]) if(p.pts) addPoly(p.pts,p.flags==null?0x89:p.flags,null);
      const c0=polys.length; for(const p of D.closed||[]) if(p.pts) addPoly(p.pts,p.flags==null?0x89:p.flags,null); dp.push({o0, no:c0-o0, c0, nc:polys.length-c0}); }
    if(verts.length/2>65535*16) throw new Error('WED: too many vertices');
    // wall groups (640×480): every polygon (walls and door walls) whose box (baseline included) touches each group
    const gW=Math.ceil(T.w/10), gH=Math.ceil(T.h*2/15), pil=[], groups=[], UP=0;
    for(let gy=0;gy<gH;gy++) for(let gx=0;gx<gW;gx++){ const X0=gx*640, Y0=gy*480, X1=X0+640, Y1=Y0+480, st=pil.length;
      for(let i=0;i<polys.length;i++){ const p=polys[i]; if(!p.empty && p.x0<=X1 && p.x1>=X0 && p.y0<=Y1 && p.y1>=Y0-UP) pil.push(i); } groups.push([st,pil.length-st]); }
    // sizes
    const lk=ovs.map(o=>{ const L=[], st=[]; for(const c of o.cells){ st.push(L.length); for(const f of c.frames) L.push(f); } return {L,st}; });
    const nDc=dCells.reduce((s,c)=>s+c.length,0);
    const oOv=0x20, oSec=oOv+5*0x18, oDoor=oSec+0x14; let p=oDoor+nD*0x1A;
    const oTm=ovs.map(o=>{ const at=p; p+=o.cells.length*10; return at; });
    const oDc=p; p+=nDc*2;
    const oLk=lk.map(l=>{ const at=p; p+=l.L.length*2; return at; });
    const oWg=p; p+=groups.length*4; const oPoly=p; p+=polys.length*0x12; const oPil=p; p+=pil.length*2; const oVert=p; p+=verts.length*2;
    const b=new (W_().Buf)(p);
    b.str('WED ',4).str('V1.3',4).u32(5).u32(nD).u32(oOv).u32(oSec).u32(oDoor).u32(oDc);
    ovs.forEach((o,k)=>{ b.at(oOv+k*0x18).u16(o.w).u16(o.h).str(String(o.tis||'').toUpperCase().slice(0,8),8).u16(0).u16(o.movement).u32(oTm[k]).u32(oLk[k]); });
    b.at(oSec).u32(nWall).u32(oPoly).u32(oVert).u32(oWg).u32(oPil);
    let dcAt=0; for(let d=0;d<nD;d++){ const D=wedDoors[d], P=dp[d];
      b.at(oDoor+d*0x1A).str(String(D.name||'').toUpperCase().slice(0,8),8).u16(T.doors[d] ? (T.doors[d].closedIndex?1:0) : (D.closedDefault?1:0)).u16(dcAt).u16(dCells[d].length)
       .u16(P.no).u16(P.nc).u32(oPoly+P.o0*0x12).u32(oPoly+P.c0*0x12); dcAt+=dCells[d].length; }
    ovs.forEach((o,k)=>{ b.at(oTm[k]); o.cells.forEach((c,i)=>{ b.u16(lk[k].st[i]).u16(c.frames.length).u16(c.alt<0?0xFFFF:c.alt).u8(c.mask||0).u8(0).u8(0).u8(0); }); });
    b.at(oDc); for(const c of dCells) for(const i of c) b.u16(i);
    lk.forEach((l,k)=>{ b.at(oLk[k]); for(const t of l.L) b.u16(t); });
    b.at(oWg); for(const [s,c] of groups) b.u16(s).u16(c);
    b.at(oPoly); for(const q of polys) b.u32(q.first).u32(q.count).u8(q.flags).u8(255).u16(q.x0).u16(q.x1).u16(q.y0).u16(q.y1);
    b.at(oPil); for(const i of pil) b.u16(i);
    b.at(oVert); for(let i=0;i<verts.length;i++) b.u16(Math.max(0,Math.min(65535,verts[i])));
    return b.u;
  }

  /* ================================================================ TIS: append new tiles (EE: new PVRZ pages · classic: palette tiles) */
  // DXT1 block of 16 RGBA pixels: endpoints = the two colours furthest apart; transparent pixels use the 3-colour mode
  function dxt1(px, out, o){
    let trans=false; const idx=[]; for(let i=0;i<16;i++){ if(px[i*4+3]<128) trans=true; else idx.push(i); }
    const to565=(r,g,b)=>((Math.round(r*31/255)<<11)|(Math.round(g*63/255)<<5)|Math.round(b*31/255));
    const fr565=c=>[((c>>11)&31)*255/31|0, ((c>>5)&63)*255/63|0, (c&31)*255/31|0];
    let a=0,bb=0,best=-1;
    for(let i=0;i<idx.length;i++) for(let j=i+1;j<idx.length;j++){ const p=idx[i]*4, q=idx[j]*4, d=(px[p]-px[q])**2+(px[p+1]-px[q+1])**2+(px[p+2]-px[q+2])**2; if(d>best){ best=d; a=idx[i]; bb=idx[j]; } }
    if(idx.length===1){ a=bb=idx[0]; }
    let c0= idx.length? to565(px[a*4],px[a*4+1],px[a*4+2]) : 0, c1= idx.length? to565(px[bb*4],px[bb*4+1],px[bb*4+2]) : 0;
    if(trans){ if(c0>c1){ const t=c0; c0=c1; c1=t; } }                         // c0<=c1: 3 colours + transparent
    else { if(c0<c1){ const t=c0; c0=c1; c1=t; } if(c0===c1){ if(c0>0) c1=c0-1; else c0=c1+1; } }
    const P0=fr565(c0), P1=fr565(c1), pal= trans ? [P0,P1,[(P0[0]+P1[0])>>1,(P0[1]+P1[1])>>1,(P0[2]+P1[2])>>1]] : [P0,P1,[(2*P0[0]+P1[0])/3,(2*P0[1]+P1[1])/3,(2*P0[2]+P1[2])/3],[(P0[0]+2*P1[0])/3,(P0[1]+2*P1[1])/3,(P0[2]+2*P1[2])/3]];
    let bits=0;
    for(let i=0;i<16;i++){ let k;
      if(px[i*4+3]<128) k=3;
      else { let bd=1e9; k=0; for(let j=0;j<pal.length;j++){ const d=(px[i*4]-pal[j][0])**2+(px[i*4+1]-pal[j][1])**2+(px[i*4+2]-pal[j][2])**2; if(d<bd){ bd=d; k=j; } } }
      bits|=k<<(2*i); }
    out[o]=c0&255; out[o+1]=c0>>8; out[o+2]=c1&255; out[o+3]=c1>>8; out[o+4]=bits&255; out[o+5]=(bits>>>8)&255; out[o+6]=(bits>>>16)&255; out[o+7]=(bits>>>24)&255;
  }
  async function pvrzPage(rgba, W, H){
    const pvr=new Uint8Array(52+(W/4)*(H/4)*8), v=new DataView(pvr.buffer);
    v.setUint32(0,0x03525650,true); v.setUint32(8,7,true); v.setUint32(24,H,true); v.setUint32(28,W,true); v.setUint32(32,1,true); v.setUint32(36,1,true); v.setUint32(40,1,true); v.setUint32(44,1,true);
    const blk=new Uint8Array(64); let o=52;
    for(let by=0;by<H/4;by++) for(let bx=0;bx<W/4;bx++){ for(let y=0;y<4;y++) blk.set(rgba.subarray(((by*4+y)*W+bx*4)*4,((by*4+y)*W+bx*4+4)*4),y*16); dxt1(blk,pvr,o); o+=8; }
    const z=await deflate(pvr), out=new Uint8Array(4+z.length); new DataView(out.buffer).setUint32(0,pvr.length,true); out.set(z,4); return out;
  }
  // tisBytes: the original tileset · tiles: [Uint8ClampedArray 64×64×4] in order (indices n, n+1…)
  async function tisAppend(tisBytes, tiles, tisName){
    const IEFx=F_(), T=IEFx.parseTis(tisBytes), n=T.n, add=tiles.length, len=T.pvrz?12:5120, hdr=IEFx.u32(tisBytes,16);
    const out=new Uint8Array(24+(n+add)*len), dv=new DataView(out.buffer);
    out.set(tisBytes.subarray(0,24)); dv.setUint32(8,n+add,true); dv.setUint32(12,len,true); dv.setUint32(16,24,true); dv.setUint32(20,64,true);
    out.set(tisBytes.subarray(hdr,hdr+n*len),24);
    const pvrz=[];
    if(T.pvrz){
      let maxPage=-1; for(let i=0;i<n;i++){ const t=T.tile(i); if(t.page>maxPage) maxPage=t.page; }
      for(let k=0;k<add;k+=256){ const page=maxPage+1+(k>>8); if(page>99) throw new Error('TIS: no free PVRZ page (max 99)');
        const cnt=Math.min(256,add-k), rows=Math.ceil(cnt/16), Hh=Math.max(64,1<<Math.ceil(Math.log2(rows*64))), Ww=cnt<16? Math.max(64,1<<Math.ceil(Math.log2(cnt*64))) : 1024;
        const per=Ww/64, rgba=new Uint8Array(Ww*Hh*4);
        for(let j=0;j<cnt;j++){ const t=tiles[k+j], x=(j%per)*64, y=Math.floor(j/per)*64; for(let r=0;r<64;r++) rgba.set(t.subarray(r*256,(r+1)*256),((y+r)*Ww+x)*4);
          const e=24+(n+k+j)*12; dv.setInt32(e,page,true); dv.setUint32(e+4,x,true); dv.setUint32(e+8,y,true); }
        pvrz.push({name:IEFx.pvrzName(tisName,page), page, bytes:await pvrzPage(rgba,Ww,Hh)}); }
    } else {
      const Wx=W_(); for(let j=0;j<add;j++){ const b=new Wx.Buf(5120); Wx.tisTile(b,tiles[j]); out.set(b.u,24+(n+j)*5120); }
    }
    return {tis:out, pvrz};
  }

  /* ================================================================ BMP maps */
  const resampleTo=(G,gw,gh,W,H,ch)=>{ const out=new Uint8Array(W*H*ch); for(let y=0;y<H;y++){ const sy=Math.min(gh-1,Math.floor(y*gh/H)); for(let x=0;x<W;x++){ const sx=Math.min(gw-1,Math.floor(x*gw/W)), s=(sy*gw+sx)*ch, d=(y*W+x)*ch; for(let c=0;c<ch;c++) out[d+c]=G[s+c]; } } return out; };
  function bmp24(W,H,rgb){
    const rowB=Math.ceil(W*3/4)*4, off=54, size=off+rowB*H, b=new (W_().Buf)(size);
    b.str('BM',2).u32(size).u32(0).u32(off).u32(40).i32(W).i32(H).u16(1).u16(24).u32(0).u32(rowB*H).i32(0).i32(0).u32(0).u32(0);
    for(let y=0;y<H;y++){ const r=off+(H-1-y)*rowB; for(let x=0;x<W;x++){ const s=(y*W+x)*3; b.u[r+x*3]=rgb[s+2]; b.u[r+x*3+1]=rgb[s+1]; b.u[r+x*3+2]=rgb[s]; } }
    return b.u;
  }
  function lightMap(W,H,rgb){ const set=new Set(); for(let i=0;i<W*H && set.size<=256;i++) set.add((rgb[i*3]<<16)|(rgb[i*3+1]<<8)|rgb[i*3+2]); return set.size<=256 ? W_().lightBmp(W,H,rgb) : bmp24(W,H,rgb); }
  function writeMaps(area, sizes){
    const Wx=W_(), files={}, sz=k=> sizes&&sizes[k] ? sizes[k] : [area.gw,area.gh];
    { const [w,h]=sz('SR'); files.SR=Wx.bmp(w,h,4,resampleTo(area.sr,area.gw,area.gh,w,h,1),Wx.SR_PAL); }
    { const [w,h]=sz('HT'); files.HT=Wx.bmp(w,h,4,resampleTo(area.ht,area.gw,area.gh,w,h,1),Wx.HT_PAL); }
    { const [w,h]=sz('LM'); files.LM=lightMap(w,h,resampleTo(area.lm,area.gw,area.gh,w,h,3)); }
    if(area.ln){ const [w,h]=sz('LN'); files.LN=lightMap(w,h,resampleTo(area.ln,area.gw,area.gh,w,h,3)); }
    return files;
  }
  // same picture as the original file? (search / height: palette index · light: colour)
  function sameMap(kind, bytes, orig){
    try{ const IEFx=F_(), a=IEFx.parseBmp(bytes), b=IEFx.parseBmp(orig); if(a.w!==b.w||a.h!==b.h) return false;
      if(kind==='SR'||kind==='HT'){ if(!b.idx) return false; for(let i=0;i<a.idx.length;i++) if((a.idx[i]&15)!==(b.idx[i]&15)) return false; return true; }
      const col=(B,i)=> B.idx ? (B.pal[B.idx[i]]||[0,0,0]) : [B.rgb[i*3],B.rgb[i*3+1],B.rgb[i*3+2]];
      for(let i=0;i<a.w*a.h;i++){ const x=col(a,i), y=col(b,i); if(x[0]!==y[0]||x[1]!==y[1]||x[2]!==y[2]) return false; } return true;
    }catch(e){ return false; }
  }

  /* ================================================================ WeiDU: actions in a .tph, texts in a .tra
     RES.tph defines the macro GF_RES (INCLUDE it, then LAM ~GF_RES~; LHME_RES, the old name, calls it too); the texts are @1, @2… of
     tra/<language>/RES.tra, loaded by the macro itself with WITH_TRA (so the pair works from any mod). */
  const wq=s=>{ s=String(s); return !s.includes('~') ? '~'+s+'~' : !s.includes('"') ? '"'+s+'"' : '~~~~~'+s+'~~~~~'; };
  const wc=s=>String(s==null?'':s).replace(/[\r\n]+/g,' ');
  function tra(res, says, head){
    return [`// ${res} — ${head||'textos nuevos / new texts'} · GateForge`, ...says.map((s,i)=>`@${i+1} = ${wq(s.text)}   // ${wc(s.what)}`), ''].join('\r\n');
  }
  // o.copy: folder or file copied to override first · o.title / o.notes: comment lines at the top
  function tph(res, says, o={}){
    const L=[`// ${res}${o.title?' — '+o.title:''} · GateForge`, ...(o.notes||[]).map(x=>'// '+x), '',
      `DEFINE_ACTION_MACRO ~GF_${res}~ BEGIN`];
    if(o.copy) L.push(`  COPY ~${o.copy}~ ~override~`);
    if(says.length) L.push(`  WITH_TRA ~%MOD_FOLDER%/tra/%LANGUAGE%/${res}.tra~ BEGIN`, `    COPY_EXISTING ~${res}.ARE~ ~override~`,
      ...says.map((s,i)=>`      SAY 0x${s.off.toString(16).toUpperCase()} @${i+1}   // ${wc(s.what)}`), `    BUT_ONLY`, `  END`);
    L.push('END','', `// Nombre antiguo (Lionheart Map Editor): los mods que aún llaman a ~LHME_${res}~ siguen instalando`, `DEFINE_ACTION_MACRO ~LHME_${res}~ BEGIN LAM ~GF_${res}~ END`, '');
    return L.join('\r\n');
  }

  return { writeAre, writeWed, tisAppend, pvrzPage, dxt1, writeMaps, sameMap, tph, tra, wq, setDeflate(f){ deflate=f; }, unb64 };
})();
if(typeof module!=='undefined') module.exports=IESAVE;
