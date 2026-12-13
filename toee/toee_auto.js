"use strict";
/* ============================================================ ToEE ⚙️ AUTOMATIC: search map and walls from the game's own data
   · walking: every tile of a sector has 3 × 3 subtiles, each blocked, fly-over (seen but not walked:
     pits, water) or free, and a floor material (dirt, grass, water, wood, stone…);
   · walls: the clipping meshes are what the game draws in front of the characters. They are laid on
     the picture; a spot of them is a wall where it hides walkable floor behind it up to a person's
     height, and its foot (where it meets the floor) is the baseline. The strips and baselines are made
     like those of Pool of Radiance (POR2AUTO.wallPolys).
   R = {gx0, gy0}: the ground-picture px of the map's top-left corner (the map is drawn 1:1). */
const TOEEAUTO=(()=>{
  const F_=typeof TOEEF!=='undefined'? TOEEF : require('./toee_formats.js');
  const HUMAN=72;                                           // inches: a person (pc_human_male is 72 in tall)
  // ToEE floor → BG search-map material (outdoor, indoor)
  const MAT=[[0,0],[8,8],[1,1],[5,5],[6,6],[12,12],[1,1],[1,1],[2,2],[7,4],[7,4],[6,6]];
  const W=new Float64Array(2);
  // what is at world (X, Z): -1 outside the map · 0 blocked · 1 fly-over · 2 + material walkable
  function subAt(secs,X,Z){
    const tx=Math.floor(X/F_.T), ty=Math.floor(Z/F_.T); if(tx<0||ty<0) return -1;
    const S=secs.get((tx>>6)+','+(ty>>6)); if(!S) return -1;
    const i=(tx&63)+64*(ty&63), u=Math.min(2,Math.floor((X-tx*F_.T)/F_.SUB)), v=Math.min(2,Math.floor((Z-ty*F_.T)/F_.SUB)), bit=u+3*v, fl=S.flags[i];
    if(fl&(0x200<<bit)) return 0; if(fl&(0x40000<<bit)) return 1; return 2+S.mat[i];
  }
  function at(R,secs,mx,my){ F_.fromGround(R.gx0+mx, R.gy0+my, W); return subAt(secs,W[0],W[1]); }
  const walkable=c=>c>=2 && c!==2+0 && c!==2+1;            // materials 0 / 1 are «reserved blocked / fly-over»
  // search map: gw × gh cells of cw × ch map px; 3 × 3 samples per cell, the most common wins
  function srGrid(R,secs,gw,gh,cw,ch,indoor){
    const sr=new Uint8Array(gw*gh), cnt=new Int32Array(16); let walk=0;
    for(let y=0;y<gh;y++) for(let x=0;x<gw;x++){
      cnt.fill(0); let nW=0, nF=0, nB=0;
      for(let j=0;j<3;j++) for(let i=0;i<3;i++){ const c=at(R,secs,(x+(i+0.5)/3)*cw,(y+(j+0.5)/3)*ch);
        if(walkable(c)){ nW++; cnt[c-2]++; } else if(c===1) nF++; else nB++; }
      let v;
      if(nW>=5 || (nW>=nF && nW>=nB && nW>0)){ let best=0; for(let k=1;k<16;k++) if(cnt[k]>cnt[best]) best=k; v=(MAT[best]||[1,1])[indoor?1:0]; if(v===0||v===8) v=indoor?4:7; walk++; }
      else v= nF>nB ? 8 : 0;
      sr[y*gw+x]=v;
    }
    return {sr, walk};
  }
  // clipping meshes laid on the map: per CELL px, the foot (map px) of the nearest surface and its height
  function occGrid(R,secs,clips,mw,mh,CELL){
    CELL=CELL||4; const gw=Math.ceil(mw/CELL), gh=Math.ceil(mh/CELL), G=new Uint8Array(gw*gh), F=new Float32Array(gw*gh).fill(-1), H=new Float32Array(gw*gh);
    const w=[0,0,0];
    for(const C of clips){ const {V,I}=C.mesh, n=V.length/3, P=new Float32Array(n*4);
      for(let i=0;i<n;i++){ F_.clipWorld(V[i*3],V[i*3+1],V[i*3+2],C.inst,w); const X=w[0], h=w[1], Z=w[2];
        P[i*4]=F_.gX(X,Z)-R.gx0; P[i*4+1]=F_.gY(X,Z,h)-R.gy0; P[i*4+2]=F_.gY(X,Z,0)-R.gy0; P[i*4+3]=h; }
      for(let t=0;t<I.length;t+=3){ const a=I[t]*4, b=I[t+1]*4, c=I[t+2]*4;
        const x0=Math.min(P[a],P[b],P[c]), x1=Math.max(P[a],P[b],P[c]), y0=Math.min(P[a+1],P[b+1],P[c+1]), y1=Math.max(P[a+1],P[b+1],P[c+1]);
        if(x1<0||y1<0||x0>mw||y0>mh) continue;
        const den=(P[b+1]-P[c+1])*(P[a]-P[c])+(P[c]-P[b])*(P[a+1]-P[c+1]); if(Math.abs(den)<1e-6) continue;
        for(let gy=Math.max(0,Math.floor(y0/CELL)); gy<=Math.min(gh-1,Math.floor(y1/CELL)); gy++){ const py=(gy+0.5)*CELL;
          for(let gx=Math.max(0,Math.floor(x0/CELL)); gx<=Math.min(gw-1,Math.floor(x1/CELL)); gx++){ const px=(gx+0.5)*CELL;
            const l0=((P[b+1]-P[c+1])*(px-P[c])+(P[c]-P[b])*(py-P[c+1]))/den, l1=((P[c+1]-P[a+1])*(px-P[c])+(P[a]-P[c])*(py-P[c+1]))/den, l2=1-l0-l1;
            if(l0<-1e-4||l1<-1e-4||l2<-1e-4) continue;
            const foot=l0*P[a+2]+l1*P[b+2]+l2*P[c+2], k=gy*gw+gx;
            if(foot>F[k]){ F[k]=foot; H[k]=l0*P[a+3]+l1*P[b+3]+l2*P[c+3]; } } } } }
    // a spot of a mesh is a wall where walkable floor hides behind it, up to a person's height
    for(let gy=0;gy<gh;gy++) for(let gx=0;gx<gw;gx++){ const k=gy*gw+gx; if(F[k]<0) continue;
      const px=(gx+0.5)*CELL, py=(gy+0.5)*CELL, top=Math.min(H[k],HUMAN);
      for(let zp=0; zp<=top+1e-6; zp+=6) if(walkable(at(R,secs,px,py+F_.KH*zp))){ G[k]=1; break; } }
    for(let k=0;k<F.length;k++) if(!G[k]) F[k]=0;
    return {G,F,gw,gh,CELL};
  }
  return { HUMAN, MAT, subAt, at, walkable, srGrid, occGrid };
})();
if(typeof window!=='undefined') window.TOEEAUTO=TOEEAUTO;
if(typeof module!=='undefined') module.exports=TOEEAUTO;
