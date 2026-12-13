"use strict";
/* ============================================================ MDL16 SEQUENCES (CRotationSequence)
   An environment .mdl16 is a serialized CModel: the entity graph, then the model's sequence
   list — one CRotationSequence per state ("Idle", "Closed", "Open", "Opening", …) and one per
   shadow ("Idle Shadow", …) — each followed by its CStandAloneFrames. The engine draws ONE
   sequence per entity (the .zax "Cur Sequence") plus the shadow sequence that one links to;
   merging every frame of the file stacks all states/animation frames on top of each other.
   Layout read from Lionheart.exe's property registration (CSequence / CRotationSequence) and
   checked byte by byte on real files (an environment sprite with 6 states, inventory icons):
     01, u32 len, name, u8
     f32 27.0, f32 767.0, u32, u32 frameCount, f32 fps, u32 len, blit type ("Transparent Mask")
     i32 X Offset, i32 Y Offset, u8×5 load flags (Center Hot Spot, Blended With Black,
       Crop Color 0, Use 8 Bit Alpha, Do Dither)
     u32 Num Rotations, i32 Editor Display Offset, u32 frames per rotation,
     u8×6 Render On Ground, Is Shadow, Auto-Animate, Sync Auto Animation, Editor Only, Always Visible,
     i32 shadow sequence index (-1 = none), f32 Rotational Offset, f32 Rotational Range,
     i32 Sorting Y Offset, u32 Cutting Lines count (+items), u32 Triggers count (+items),
     then the frames (each "01" + CStandAloneFrame), 8 zero bytes after the last one. */
const MDLSEQ = (()=>{
  const u32=(d,o)=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0;
  const i32=(d,o)=>u32(d,o)|0;
  const f32=(()=>{ const b=new DataView(new ArrayBuffer(4)); return (d,o)=>{ b.setUint8(0,d[o]); b.setUint8(1,d[o+1]); b.setUint8(2,d[o+2]); b.setUint8(3,d[o+3]); return b.getFloat32(0,true); }; })();
  const str=(d,o,n)=>{ let s=''; for(let i=0;i<n;i++){ const c=d[o+i]; if(c<32||c>126) return null; s+=String.fromCharCode(c); } return s; };
  // a sequence header starts with the class tag 27.0 (00 00 D8 41) right after "01 len name u8"
  function headerAt(d,k){
    // k = offset of the f32 27.0; the name sits just before it
    for(let n=1;n<=64;n++){
      for(const pad of [1,0]){
        const st=k-pad-n-5; if(st<0) continue;
        if(d[st]!==1 || u32(d,st+1)!==n) continue;
        const name=str(d,st+5,n); if(!name) continue;
        return {start:st, name};
      }
    }
    return null;
  }
  function parse(d, frames){
    const out=[];
    for(let k=6;k+40<d.length;k++){
      if(d[k]!==0x00||d[k+1]!==0x00||d[k+2]!==0xD8||d[k+3]!==0x41) continue;
      const nFrames=u32(d,k+12), fps=f32(d,k+16), bl=u32(d,k+20);
      if(nFrames<1||nFrames>4096||!(fps>=0&&fps<1000)||bl<1||bl>40) continue;
      const blit=str(d,k+24,bl); if(!blit) continue;
      const h=headerAt(d,k); if(!h) continue;
      let p=k+24+bl;
      const xOff=i32(d,p), yOff=i32(d,p+4); p+=8;
      const lf=[...d.subarray(p,p+5)]; p+=5;                    // load flags
      const nRot=u32(d,p), edOff=i32(d,p+4), perRot=u32(d,p+8); p+=12;
      if(nRot<1||nRot>256||perRot<1||perRot>4096) continue;
      const b=[...d.subarray(p,p+6)]; p+=6;
      if(b.some(v=>v>1)) continue;
      const shadowIdx=i32(d,p); p+=4;
      const rotOff=f32(d,p), rotRange=f32(d,p+4); p+=8;
      const sortY=i32(d,p); p+=4;
      const nCuts=u32(d,p); p+=4;
      const s={ name:h.name, start:h.start, blit, fps, nFrames, xOff, yOff, nRot, perRot, edOff,
        onGround:!!b[0], isShadow:!!b[1], autoAnimate:!!b[2], editorOnly:!!b[4], alwaysVisible:!!b[5],
        blackBlended:lf[1]===1, alpha8:lf[3]===1,
        shadowIdx, rotOff, rotRange, sortY, cuts:[], frames:[] };
      s.mode=blitMode(s);
      if(nCuts>0 && nCuts<64) s.cuts=readCuts(d,p,nCuts);
      out.push(s); k=p;
    }
    // frames belong to the sequence whose header precedes them
    if(frames && out.length){
      const fr=[...frames].sort((a,b)=>a.at-b.at);
      for(let i=0;i<out.length;i++){
        const a=out[i].start, z= i+1<out.length ? out[i+1].start : Infinity;
        out[i].frames=fr.filter(f=>f.at>a && f.at<z);
      }
    }
    return out;
  }
  // Cutting lines: n × CVerticalCut, 20 bytes each (pinned on real game models):
  //   f32 27.0 (class tag), f32 36.0, u32 0, i32 Cut Offset (x from the hotspot), i32 Strip Sorting Y Offset
  function readCuts(d,p,n){
    const cuts=[];
    for(let i=0;i<n;i++){
      const o=p+i*20;
      if(!(d[o]===0x00&&d[o+1]===0x00&&d[o+2]===0xD8&&d[o+3]===0x41)) return [];
      cuts.push({x:i32(d,o+12), sy:i32(d,o+16)});
    }
    return cuts.every(c=>Math.abs(c.x)<16384 && Math.abs(c.sy)<16384) ? cuts : [];
  }
  // How the engine blits a sequence in 16-bit colour (Lionheart.exe):
  //  · "Blend Black Bias" and "Blend Test Light" are two instances of the SAME blender class
  //    (constructor 0x4c44a0, vtable 0x6c32e4). Its 16-bit path copies the object pixels and
  //    blends the silhouette pixels with plain straight alpha (dst + (src-dst)·a, 0x4dda90):
  //    i.e. a normal draw. Shadows darken only because their frames are black + alpha.
  //    So shadow-flagged sequences with colour (street patterns) and Black Bias smoke are
  //    drawn as they are stored — v20 darkened them and made things worse.
  //  · "Blend Amplify Light": 16-bit tables built at 0x4bf970 → dst = min(31, dst·(1+src/31)),
  //    per channel — brightens what is below, adds nothing over black (glows, glints).
  function blitMode(s){
    return String(s.blit||'').toLowerCase()==='blend amplify light' ? 'amplify' : 'normal';
  }
  // the sequence an entity shows: the .zax "Cur Sequence", else "Idle", else the first state.
  // A model made only of shadow sequences (a decal) shows its shadow sequence.
  function pick(seqs, want){
    if(!seqs||!seqs.length) return -1;
    const norm=s=>String(s||'').trim().toLowerCase();
    const ok=i=>!seqs[i].isShadow && seqs[i].frames.length;
    const any=i=>seqs[i].frames.length>0;
    const find=(n,f)=>seqs.findIndex((s,i)=>norm(s.name)===n && f(i));
    // the map asks for a sequence by name: that one, even a shadow (maps place a tree's shadow as
    // its own entity with "Idle Shadow" — drawing "Idle" there duplicated the tree)
    let i= want ? find(norm(want),any) : -1;
    if(i<0) i=find('idle',ok);
    if(i<0) i=seqs.findIndex((s,j)=>ok(j) && !s.editorOnly);
    if(i<0) i=seqs.findIndex((s,j)=>ok(j));
    if(i<0) i=find('idle',any);
    if(i<0) i=seqs.findIndex((s,j)=>any(j));
    return i;
  }
  // The MODEL's own sort position ("Debug/Sorting Y", CModel+0x44): an int, pixels below the
  // entity position. Every object sorts at Position Y + this + its sequence/strip offset.
  // (Over the game's models it sits at the middle of the model's footprint polygon.)
  // Read backwards from the footprint marker: [i32 sortY][4 sound strings][6 floats][default
  // sequence name]"POLY2D" — found in all 4 835 models of the game; 0 when absent.
  function modelSortY(d, seqs){
    const end= seqs && seqs.length ? seqs[0].start : d.length;
    let k=-1; const M=[0x50,0x4F,0x4C,0x59,0x32,0x44,0x00];
    for(let i=Math.min(end, d.length)-7; i>=0; i--){ let ok=true; for(let j=0;j<7;j++) if(d[i+j]!==M[j]){ ok=false; break; } if(ok){ k=i; break; } }
    if(k<0) return 0;
    const back=p=>{ for(let n=0;n<300;n++){ const q=p-n-4; if(q<0) return -1; if(u32(d,q)===n){ let pr=true; for(let t=q+4;t<p;t++){ const c=d[t]; if(c<32||c>126){ pr=false; break; } } if(pr) return q; } } return -1; };
    let p=back(k); if(p<0) return 0;
    p-=24;
    for(let j=0;j<4;j++){ p=back(p); if(p<0) return 0; }
    const v=i32(d,p-4);
    return Math.abs(v)<8192 ? v : 0;
  }
  // The model's FOOTPRINT ("POLY2D"): what the entity occupies on the ground, in pixels from the
  // entity position (y down). Right after the marker: u8 7, u32 n, n × (f32 x, f32 y), closed
  // (last point = first). In all 4 835 models of the game; 3 169 have one (trees, barrels,
  // fences…), 1 666 have none (buildings: their maps block them with polygons of their own).
  // → [x0,y0,x1,y1,…] without the closing point, or null.
  function footprint(d, seqs){
    const end= seqs && seqs.length ? seqs[0].start : d.length;
    const M=[0x50,0x4F,0x4C,0x59,0x32,0x44,0x00];
    let k=-1;
    for(let i=Math.min(end, d.length)-7; i>=0; i--){ let ok=true; for(let j=0;j<7;j++) if(d[i+j]!==M[j]){ ok=false; break; } if(ok){ k=i; break; } }
    if(k<0 || k+12>d.length) return null;
    const n=u32(d,k+8); if(n<3 || n>4096 || k+12+n*8>d.length) return null;
    const dv=new DataView(d.buffer, d.byteOffset, d.byteLength), pts=[];
    for(let i=0;i<n;i++){ const x=dv.getFloat32(k+12+i*8,true), y=dv.getFloat32(k+16+i*8,true);
      if(!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x)>32768 || Math.abs(y)>32768) return null; pts.push(x,y); }
    if(pts.length>=8 && pts[0]===pts[pts.length-2] && pts[1]===pts[pts.length-1]) pts.length-=2;
    return pts.length>=6 ? pts : null;
  }
  return { parse, pick, blitMode, modelSortY, footprint };
})();
if(typeof module!=='undefined') module.exports={MDLSEQ};
