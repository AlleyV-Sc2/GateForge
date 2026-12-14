"use strict";
/* ============================================================ THE TEMPLE OF ELEMENTAL EVIL: map files
   · art/ground/ground.mes  {id}{folder}: the ground picture of every map (night = id + 1000);
     art/ground/<folder>/YYYYXXXX.jpg = 256-px squares of the picture (hex), the whole grid is 66 × 71;
   · rules/MapList.mes {id}{Folder, x, y, Flag: OUTDOOR…}, mes/map_names.mes {id}{name};
   · maps/<map>/map.prp: u32 ground id, (4 bytes), u64 width, u64 height (in tiles);
   · maps/<map>/<n>.sec: a sector of 64 × 64 tiles, n = (y << 26) | x; lights first (i32 count,
     0x40 bytes each + 8 if flags & 0x10 or 0x2C if flags & 0x40), then 4096 tiles × 16 bytes
     (material u8, flags u32 at +4): blocked subtile = 0x200 << (u + 3v), fly-over = 0x40000 << …;
   · maps/<map>/clipping.cgf (i32 count, 260-byte names of .dag meshes) + clipping.cif (i32 count,
     per instance i32 mesh, f32 pos x y z, scale x y z, rotation): invisible 3D shapes of what stands
     in front (walls, pillars…), the game hides characters behind them;
   · maps/<map>/gmesh.gmf (i32 count, per model a 260-byte .ska name and a 260-byte .skm name) +
     gmesh.gmi (i32 count, per instance i32 model, f32 pos x y z, scale x y z, rotation): loose 3D
     scenery of the map drawn by the game on top of the picture: water of rivers and ponds, signs…;
   · .dag: vec3, f32, i32 objects, i32 data start; there i32 vertices, i32 triangles, i32 vertex start,
     i32 index start; float3 vertices (x, y, z = up), u16 indices.
   Camera (OpenTemple's WorldCamera): world inches X (tile x), Z (tile y), height h; a tile is √800 in;
   on the ground picture gx = W/2 − 20 + (ΔZ − ΔX)·√½, gy = H/2 + (ΔX + ΔZ)·0.7·√½ − 0.7142·h,
   Δ measured from the centre of tile (480, 480). Checked against the walls of the pictures. */
const TOEEF=(()=>{
  const T=Math.sqrt(800), SUB=T/3, SIDE=64, GW=66*256, GH=71*256;
  const KX=Math.SQRT1_2, KY=0.7*Math.SQRT1_2, KH=0.7142, CX=480*T+T/2, CZ=480*T+T/2;
  const latin=u8=>{ let s=''; for(let i=0;i<u8.length;i++) s+=String.fromCharCode(u8[i]); return s; };
  // {id}{text} files
  function mes(text){ const out=new Map(); const re=/\{(\d+)\}\{([^}]*)\}/g; let m; while((m=re.exec(text))) out.set(+m[1],m[2]); return out; }
  function mapList(text){
    const out=[]; for(const [id,s] of mes(text)){ const p=s.split(',').map(x=>x.trim()); if(!p[0]) continue;
      out.push({id, folder:p[0], x:+p[1]||480, y:+p[2]||480, outdoor:/Flag:\s*OUTDOOR/i.test(s), flags:p.slice(3).join(', ')}); }
    return out;
  }
  function prp(u8){ const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); return {art:v.getUint32(0,true), w:v.getUint32(8,true), h:v.getUint32(16,true)}; }
  const secName=(x,y)=>String(y*67108864+x);
  const secXY=n=>{ const v=+n; return [v%67108864, Math.floor(v/67108864)]; };
  function sector(u8){
    const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); let p=0; const n=v.getInt32(p,true), lights=[]; p+=4;
    for(let i=0;i<n;i++){
      const fl=v.getInt32(p+8,true);
      lights.push({flags:fl, type:v.getInt32(p+12,true), color:[u8[p+16],u8[p+18],u8[p+17]], tx:v.getUint32(p+24,true), ty:v.getUint32(p+28,true),
        ox:v.getFloat32(p+32,true), oy:v.getFloat32(p+36,true), z:v.getFloat32(p+40,true), range:v.getFloat32(p+56,true)});
      p+=0x40; if(fl&0x10) p+=8; else if(fl&0x40) p+=0x2C;
    }
    const mat=new Uint8Array(SIDE*SIDE), flags=new Uint32Array(SIDE*SIDE);
    for(let i=0;i<SIDE*SIDE;i++){ mat[i]=u8[p+i*16]; flags[i]=v.getUint32(p+i*16+4,true); }
    return {lights, mat, flags};
  }
  function cgf(u8){ const n=new DataView(u8.buffer,u8.byteOffset,4).getInt32(0,true), out=[];
    for(let i=0;i<n;i++){ const s=latin(u8.subarray(4+i*260,4+(i+1)*260)); out.push(s.split('\0')[0].replace(/\\/g,'/')); } return out; }
  function cif(u8){ const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength), n=v.getInt32(0,true), out=[];
    for(let i=0;i<n;i++){ const p=4+i*32; out.push({mesh:v.getInt32(p,true), px:v.getFloat32(p+4,true), py:v.getFloat32(p+8,true), pz:v.getFloat32(p+12,true),
      sx:v.getFloat32(p+16,true), sy:v.getFloat32(p+20,true), sz:v.getFloat32(p+24,true), rot:v.getFloat32(p+28,true)}); } return out; }
  function gmf(u8){ const n=new DataView(u8.buffer,u8.byteOffset,4).getInt32(0,true), out=[];
    for(let i=0;i<n;i++){ const s=latin(u8.subarray(4+i*520+260,4+(i+1)*520)); out.push(s.split('\0')[0].replace(/\\/g,'/')); } return out; }
  const gmi=cif;
  function dag(u8){ const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength), st=v.getInt32(20,true);
    const nv=v.getInt32(st,true), nt=v.getInt32(st+4,true), vs=v.getInt32(st+8,true), is=v.getInt32(st+12,true);
    const V=new Float32Array(nv*3), I=new Uint16Array(nt*3);
    for(let i=0;i<nv*3;i++) V[i]=v.getFloat32(vs+i*4,true);
    for(let i=0;i<nt*3;i++) I[i]=v.getUint16(is+i*2,true);
    return {V,I}; }
  // a clipping instance: mesh vertex → world [X, h, Z] (the game's clipping vertex shader)
  function clipWorld(x,y,z,o,out){
    const c=Math.cos(o.rot), s=Math.sin(o.rot), r1=s*x-c*y, r2=-(s*y+c*x), r3=(r2+r1)*o.sy*0.5, r4=(r1-r2)*o.sx*0.5;
    out[0]=o.px+r3-r4; out[1]=o.py+z*o.sz; out[2]=o.pz+r4+r3; return out; }
  // world → ground picture px, and back (h = 0)
  const gX=(X,Z)=>GW/2-20+KX*((Z-CZ)-(X-CX));
  const gY=(X,Z,h)=>GH/2+KY*((X-CX)+(Z-CZ))-KH*(h||0);
  function fromGround(gx,gy,out){ const a=(gx-GW/2+20)/KX, b=(gy-GH/2)/KY; out[0]=CX+(b-a)/2; out[1]=CZ+(a+b)/2; return out; }
  return { T, SUB, SIDE, GW, GH, KX, KY, KH, mes, mapList, prp, sector, secName, secXY, cgf, cif, gmf, gmi, dag, clipWorld, gX, gY, fromGround, latin };
})();
if(typeof window!=='undefined') window.TOEEF=TOEEF;
if(typeof module!=='undefined') module.exports=TOEEF;
