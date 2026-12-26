"use strict";
/* ============================================================ 🎲 RANDOM DUNGEONS WITH LIONHEART'S PIECES (v13.5, rebuilt in v14)
   Everything here copies how the 200 original .zax maps are made:
     · Walls are kits: each straight wall and each corner exists turned to 8 directions and they are always joined at the same
       distances. Those distances were measured on the original maps, so any outline made of 45° steps closes exactly.
     · Decoration is not placed piece by piece: the originals repeat small scenes (a table with its rug, chairs and candles; coffins
       with their tombstones; a goblin camp with its fire). The whole scenes, with the side of the wall they lean on, are in
       lh_dungeon_data.js, and doors and stairs with the exact gap they need.
   Steps: plan (rooms, corridors, doors on a grid) → walls (or rocks, in caves) → doors and stairs → lights → scenes → ground.
   Units: «plan» = 1 is one brick wall; axis x runs along vA on the screen, axis y along vG. Directions 0..7 go clockwise in 45°
   steps from +x; a wall is walked with its floor on the right. The result is a normal Lionheart map: everything can be edited. */
const LHDUN=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const C45=Math.SQRT1_2, DIR=[[1,0],[C45,C45],[0,1],[-C45,C45],[-1,0],[-C45,-C45],[0,-1],[C45,-C45]];
  const mod8=k=>((k%8)+8)%8, rot=(k,[x,y])=>{ const [c,s]=DIR[mod8(k)]; return [c*x-s*y, s*x+c*y]; }, turn=(a,b)=>((b-a+12)%8)-4;
  const O='Outpost/Dwarf Region/', V='Crypt Of Vika/', X='Outpost/Transformed Region/', D='Druid Grove/', M='Mountain/Inside/', SH='Shrine Level/', K='Rethgorad/Stockade/Walls/', H='Heart of Fire/';
  const P1=[[162.5,-9.6],[13.8,114]], P2=[[136,-55],[75.5,92.5]], TF='Special Effects/Torch Fire', BF='Special Effects/Big Fire';
  const nums=(p,L,s)=>L.map(n=>p+n+(s||''));
  /* C: corner by turn (+ = the floor's own corner, − = rock into the floor) → m piece, k its direction from the one we come with, v where the
     two walls meet seen from the piece, a/b length of the wall before/after that the piece covers. one: only the floor side is drawn, so
     between two rooms there must be rock; the others can share a wall. flex: straight pieces may overlap. o: where the wall really stands, in pixels from its
     position in the file (the same in its 8 directions). rim: walls seen from behind are only a rim, this
     many pixels up: the floor ends there. hide: how much floor the walls
     nearest to the viewer cover. tones: ground selector values the originals use most. */
  const STYLES={
    brick:{ es:'Alcantarillas de ladrillo', en:'Brick sewers', P:P1, L:'AHGFEDCB', one:true, flex:true, u:0.995, S:[[O+'Brick Walls/Wall 01 ',1]], o:[0.5,7.2], c0:[0,0], hide:1.05,
      C:{'1':[{m:O+'Brick Wall 45 inner/45 Inner ',k:0,v:[.041,.027],a:.1625,b:.263}], '-1':[{m:O+'Brick Wall 45 outer/45 Outer ',k:0,v:[.06,.147],a:.2735,b:.3635}]},
      cut:[1.004,1.71], cols:[1.538,1.538,2.6,3,3.5], rows:[2.6,3,3.4], narrow:1.538, corr:['door','arch'],
      tex:['14 Black','14 Black',...nums('Outpost/',['01','02','03','04','05','06','05','04','03','02','01','07','08','09','10','11'],' Dungeon Floor')], bl:.75, tones:[170,152,137,168], hall:[123,152], amp:16, soft:1, xtra:'sv', more:1.35,
      torch:{0:{m:O+'Brick Walls/Wall light A',s:'Light',f:[TF,9,-44,60]},7:{m:O+'Brick Walls/Wall light B',s:'Light',f:[TF,24,-48,60]},1:{m:O+'Brick Walls/Wall light H',s:'Light',f:[TF,-7,-49,60]},2:{m:O+'Brick Walls/Wall light G',s:'Light',f:[TF,-13,-60,60]}}, every:3.4,
      pool:'curb', hatch:[nums(O+'Stairs/',['Down 01 A','Down 02 A','Down 03 A']),150,112,0,-5], tags:'svcrsx' },
    crypt:{ es:'Criptas', en:'Crypts', P:P2, L:'ABCDEFGH', u:.997, S:[[V+'Walls/Straight Wall/StraightWall ',1]], o:[10.2,61.6], c0:[.031,0], hide:1.25,
      C:{'2':[{m:V+'Walls/InrOutrCrnr/InrOutrCrnr ',k:4,v:[-.235,-.005],a:1,b:1}], '-2':[{m:V+'Walls/InrOutrCrnr/InrOutrCrnr ',k:-2,v:[-.235,-.005],a:1,b:1}], '1':[{m:V+'Walls/FortyFiveCrnr/FrtyFveCrnr ',k:4,v:[-.159,.165],a:1,b:1}], '-1':[{m:V+'Walls/FortyFiveCrnr/FrtyFveCrnr ',k:-1,v:[-.159,.165],a:1,b:1}]},
      cut:[2], cols:[3,3,4], rows:[3,3,4], open:1.994,
      tex:['14 Black','14 Black',...nums('VykaCrypt/',['Brown Dirt','Dark StoneGrnd','Floor1Sparse','Floor1','Floor1','MossyStoneGrnd','Floor1 darker'])], bl:.9, tones:[182,201,152,182,240,210], hall:[201,182], amp:9,
      torch:{0:{m:V+'Walls/Straight Wall/StrtWallTorch A',s:'Idle',f:[TF,54,33,64]},1:{m:V+'Walls/Straight Wall/StrtWallTorch B',s:'Idle',f:[TF,10,43,64]},2:{m:V+'Walls/Straight Wall/StrtWallTorch C',s:'Idle Torch',f:[TF,-31,27,64]},7:{m:V+'Walls/Straight Wall/StrtWallTorch H',s:'Idle Torch',f:[TF,76,4,64]}}, every:3, pillar:{m:V+'Misc/VaseLamp/Vase',l:'2',r:.24,f:[BF,12,-51,81]},
      hatch:[nums(O+'Stairs/',['Down 01 A','Down 02 A','Down 03 A']),150,112,0,-5], tags:'btr' },
    fort:{ es:'Fortaleza de hierro', en:'Iron fortress', P:P1, L:'AHGFEDCB', one:true, flex:true, u:.601, S:[[X+'Walls/Wall 02/Wall 02 ',4],[X+'Walls/Wall 03/Wall 03 ',3],[X+'Walls/Wall 01/Wall 01 ',2]], o:[-0.2,8], c0:[0,0], hide:1.6,
      C:{'1':[{m:X+'Walls/Wall 45 Inner/Wall 45 inner ',k:1,v:[.0119,-.0173],a:.1334,b:.1155}], '-1':[{m:X+'Walls/Wall 45 Outer/Wall 45 outer ',k:0,v:[.0239,.0436],a:.1901,b:.201}]},
      cut:[.62,1.05,1.47], cols:[1.52,1.52,2.6,3.2,3.6], rows:[2.6,3.2,3.6], narrow:1.52, corr:['door'],
      tex:['14 Black','14 Black',...nums('Outpost/',['06','05','04','03','02','01','07','08','09','10','11'],' Dungeon Floor')], bl:.75, tones:[137,130,65,113,56], hall:[95,137], amp:12, soft:1, xtra:'svx', more:1.35,
      lit:{0:['Light',[TF,9,-33,108]],7:['Light',[TF,12,-33,108]],1:['Light',[TF,6,-33,108]],2:['Light',[TF,3,-36,108]]}, every:2.8,
      pillar:{m:X+'Columns/Column 01 ',l:'ABCDEFGH',r:.24}, hatch:[nums(O+'Stairs/',['Down 01 A','Down 02 A']),150,112,0,-5], tags:'xsvcxr' },
    inq:{ es:'Prisión de la Inquisición', en:'Inquisition prison', P:P2, L:'ABCDEFGH', u:1.322, S:[[K+'Wall1/WallOne ',1]], o:[4.5,70.9], c0:[0,0], hide:1.5, thin:true,
      C:{'1':[{a:0,b:0}],'-1':[{a:0,b:0}],'2':[{a:0,b:0}],'-2':[{a:0,b:0}]}, cut:[.935,1.87], cols:[2,2,3], rows:[2,2,3], open:1.322, post:true, bars:[K+'WallBars/WallBars ','HABCDEFG'],
      tex:['14 Black','14 Black',...nums('Rethgorad/Stockade/',['CrackyStoneMUD','CrackyStoneOne','CrackyStoneSprse','CrackyStoneTwo','DruidMud1NEW'])], bl:.9, tones:[113,118,114,149,96], hall:[113,118], cell:[88,78], amp:9,
      stand:{m:H+'Misc Pieces/Torch A',s:'Idle',f:[TF,9,-54,84],depth:.42,dirs:[0,1,2,7]}, every:4.6, xtra:'s', hatch:[nums(O+'Stairs/',['Down 01 A','Down 02 A','Down 03 A']),150,112,0,-5], tags:'xtvb' },
    shrine:{ es:'Santuario', en:'Shrine', P:P1, L:'AHGFEDCB', u:1.352, S:[[SH+'Walls/WallPLANE1/WallPLANE1 ',3],[SH+'Walls/WallPLANE2/WallPLANE2 ',2],[SH+'Walls/WallPLANE3/WallPLANE3 ',2]], o:[39.6,8.9], c0:[-.057,.2645], hide:1.1, thin:true, plain:'Idle Wall',
      C:{'1':[{m:SH+'Walls/WallPLANE45/WallPLANE45 ',k:0,v:[-.051,.2625],a:.68,b:.653}], '-1':[{m:SH+'Walls/WallPLANE45/WallPLANE45 ',k:3,v:[-.051,.2625],a:.653,b:.68}], '2':[{m:SH+'Walls/WallPLANE90/WallPLANE90 ',k:0,v:[.26,.266],a:.686,b:.644}], '-2':[{m:SH+'Walls/WallPLANE90/WallPLANE90 ',k:2,v:[.26,.266],a:.644,b:.686}]},
      cut:[.943,1.899], cols:[2,2,3], rows:[2,2,3], open:1.352,
      tex:['14 Black','14 Black',...nums('Shrine/',['hex6','hex5','hex45','hex4','hex3','hex1','hex15','hex2','hex2','Tex6','Tex5','Tex4'])], bl:.5, tones:[124,53,100,76,45,61], hall:[124,100], amp:9,
      lit:{0:['idle Light',null]}, stand:{m:SH+'Objects/Torch/Torch',s:'idle',f:[BF,0,-57,63],depth:.45,dirs:[0,1,2,6,7]}, every:5.4, pillar:{m:SH+'Walls/POSTalone/POSTalone ',l:'A',r:.2,x:-33,y:-44}, hang:{0:[['B',0,0],['B2',-64,157]],1:[['A',0,0],['A2',112,145]],7:[['C',0,0],['C2',-203,79]]}, hatch:[nums(O+'Stairs/',['Down 01 A','Down 02 A','Down 03 A']),150,112,0,-5], tags:'vmsl' },
    temple:{ es:'Templo del desierto', en:'Desert temple', P:P1, L:'AHGFEDCB', flex:true, u:.767, S:[[M+'Walls/Wall 01 ',3],[M+'Walls/Wall 02 ',1],[M+'Walls/Wall 03 ',2],[M+'Walls/Wall 04 ',4],[M+'Walls/Wall 05 ',2],[M+'Walls/Wall 06 ',2]], o:[-0.1,11.9], c0:[0,0], hide:1.35,
      C:{'1':[{a:-.06,b:-.06}],'-1':[{a:-.06,b:-.06}],'2':[{a:-.169,b:.169}],'-2':[{a:-.169,b:.169}]}, cut:[.55,1.085], cols:[3,4,4,5], rows:[3,4,4], open:1.534,
      tex:[...nums('Mountain/',['Red Brick 01','Red Brick 02','Red Brick 03','Red Brick 04','Red Brick 05','Red Brick 06','Sand 01','Sand 09','Sand 08','Sand 07','Sand 06','Sand 05','Sand 04']),'14 Black'], black:255, bl:.9, tones:[213,37,2,121,213,75,148], hall:[213,213,2], amp:7,
      torch:{0:{m:M+'Torches/Wall Torch 01 A',s:'Idle',f:[BF,15,-19,59]},7:{m:M+'Torches/Wall Torch 01 B',s:'Idle',f:[BF,42,-31,59]},1:{m:M+'Torches/Wall Torch 01 H',s:'Idle',f:[BF,-17,-37,48]},2:{m:M+'Torches/Wall Torch 01 G',s:'Idle',f:[BF,-32,-47,59]},6:{m:M+'Torches/Wall Torch 01 C',s:'Idle',f:[BF,52,-56,59]}}, litSeq:'Light Flicker', every:3.2,
      pillar:{m:M+'Extras/Post 01 ',l:'BD',r:.22}, pool:'pit', hatch:[nums(M+'Stairs down ',['A','B','C','G','H']),108,100,2,-10], tags:'tsvm' },
    druid:{ es:'Refugio de los druidas', en:'Druid refuge', P:P2, L:'HABCDEFG', one:true, flex:true, rim:74, u:.993, S:[[D+'Walls/StrateWall/StrateWall ',1]], o:[-2.1,73.7], c0:[0,0], hide:1.35,
      C:{'1':[{m:D+'Walls/Innr45Big/Innr45Big ',k:1,v:[-.1676,-.0029],a:.3773,b:.3886},{m:D+'Walls/Innr45Small/Innr45Small ',k:1,v:[.0216,-.0039],a:.2189,b:.218}], '-1':[{m:D+'Walls/Outr45Small/Outr45Small ',k:-1,v:[.0764,.0078],a:.097,b:.1612}], '-2':[{m:D+'Walls/Outer90Small/Outer90Small ',k:0,v:[0,.2068],a:.4297,b:.4366},{m:D+'Walls/Outer90Big/Outer90Big ',k:-2,v:[-.0843,.0108],a:.2886,b:.3161}]},
      cut:[1.25,1.95], cols:[2.6,3,3.6], rows:[2.6,3,3.6],
      tex:['14 Black','14 Black',...nums(D,['DruidMud1NEW','DruidMud1NEW','DruidGroundSparse','DruidBrick1','DruidBrick1DRK'])], bl:.8, tones:[175,208,245,160], hall:[175,190], amp:16,
      torch:{0:{m:D+'Lite Shine/StrateWallShine/StratShine H',s:'Idle'},1:{m:D+'Lite Shine/StrateWallShine/StratShine A',s:'Idle'},2:{m:D+'Lite Shine/StrateWallShine/StratShine B',s:'Idle'},7:{m:D+'Lite Shine/StrateWallShine/StratShine G',s:'Idle'}}, every:2.2,
      pool:'column', hatch:[[D+'WellHoles/WellOne'],104,74,22,62], tags:'lrs' },
    cave:{ es:'Cuevas', en:'Caves', P:P2, organic:true, hide:.7, cols:[2,2.5,3], rows:[2,2.5,3],
      rock:[...nums(D+'Cave Walls/CavePieceTwo/CP1 ',[...'ABCDEFGHGH']),...nums(D+'Cave Walls/CavePieceThree/CP1 ',[...'ABCDEFGH']),...nums(D+'Cave Walls/CavePieceOne/CP1 ',[...'EFGH'])], stalag:[...nums(D+'Cave Walls/Stalagmites/Stalag2 ',[...'BCDEFGH']),...nums(D+'Cave Walls/Stalagmites/Stalag1 ',[...'BFG']),...nums(D+'Cave Walls/Stalagmites/Stalag3 ',[...'ABC'])], step:80, down:95, gate:[D+'Cave Walls/CaveArches/Carch1',D+'Cave Walls/CaveArches/Carch2'],
      tex:['14 Black','14 Black','Sewage Water Static',H+'Heart Water 01',...nums(D,['DruidMud1NEW','CrackedMUDSp2','CrackedMUDSp1','CrackedMUD','CrackedMUDDRK','RokGroundOne']),'14 Black'], bl:.75, tones:[136,146,175,160,186], hall:[166,146], amp:20, clamp:[102,226], lake:[60,72], tags:'rtcm' },
    goblin:{ es:'Guarida de goblins', en:'Goblin lair', P:P1, organic:true, hide:.9, cols:[2,2.4,3], rows:[2.2,2.6,3],
      rock:[...nums(H+'Walls/Wall color 01 ',[...'ABCDEFGH']),...nums(H+'Walls/Wall color 03 ',[...'ABCDEF']),...nums(H+'Walls/Wall color 02 ',[...'ABDH']),...nums(H+'Walls/Wall 01 ',[...'EGH'])], stalag:[...nums(H+'Stalagmites/Stag Group 02 ',[...'ABCDE']),...nums(H+'Stalagmites/Stag Group 01 ',[...'BCDE']),...nums(H+'Stalagmites/Stag 03 ',[...'CDE'])], step:82, down:140, gate:[H+'Entrances/Entrance 01 A',H+'Entrances/Entrance 01 E'],
      tex:['14 Black','14 Black',H+'01 Heart of Fire',H+'01a Heart of Fire',H+'02 Heart of Fire',H+'03 Heart of Fire',H+'04 Heart of Fire',D+'CrackedMUD',D+'CrackedMUDDRK',H+'Heart Water 01',H+'Heart Water 02',H+'Heart Water 03',H+'Heart Water 04'], bl:.9, tones:[73,118,131,73,54], hall:[73,95], amp:22, clamp:[44,165], lake:[197,186], tags:'cwtr' },
  };
  for(const k in STYLES){ const s=STYLES[k], [a,b]=s.P, d=a[0]*b[1]-a[1]*b[0], [x,y]=s.o||[0,0]; s.sh=[(x*b[1]-y*b[0])/d,(a[0]*y-a[1]*x)/d]; }                 // the same shift on the plan
  const SIZES={s:[3000,2200],m:[4700,3400],l:[6400,4700],xl:[8000,6000]};                       // drawing size aimed at, in Lionheart pixels
  const rng=seed=>{ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; };
  const tools=rnd=>({ rnd, ri:(a,b)=>a+Math.floor(rnd()*(b-a+1)), pick:a=>a[Math.floor(rnd()*a.length)], shuffle:a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; },
    weigh:(L,w)=>{ let s=0; const W=L.map(e=>{ const v=Math.max(0,w(e)); s+=v; return v; }); if(!s) return null; let r=rnd()*s; for(let i=0;i<L.length;i++){ r-=W[i]; if(r<0) return L[i]; } return L[L.length-1]; } });
  const N4=[[1,0],[0,1],[-1,0],[0,-1]];

  /* ============================================================ 1. PLAN: rooms and corridors on a grid whose columns and rows have different widths */
  function layout(st,o,R){
    const {rnd,ri,pick,shuffle}=R, [TW,TH]=SIZES[o.size]||SIZES.m, [vA,vG]=st.P, det=vA[0]*vG[1]-vA[1]*vG[0], un=(x,y)=>[(x*vG[1]-y*vG[0])/det,(vA[0]*y-vA[1]*x)/det], scr=(x,y)=>[x*vA[0]+y*vG[0], x*vA[1]+y*vG[1]];
    const cs=[un(0,0),un(TW,0),un(0,TH),un(TW,TH)], x0=Math.min(...cs.map(c=>c[0])), x1=Math.max(...cs.map(c=>c[0])), y0=Math.min(...cs.map(c=>c[1])), y1=Math.max(...cs.map(c=>c[1])), q=st.flex&&st.one||st.organic? 1 : st.u;
    const XS=[x0], YS=[y0]; while(XS[XS.length-1]<x1) XS.push(XS[XS.length-1]+pick(st.cols)*q); while(YS[YS.length-1]<y1) YS.push(YS[YS.length-1]+pick(st.rows)*q);
    const W=XS.length-1, Hh=YS.length-1, reg=new Int16Array(W*Hh).fill(-1), can=new Uint8Array(W*Hh), regs=[], links=[], sep=!!(st.one||st.organic); let room=0;
    for(let j=0;j<Hh;j++) for(let i=0;i<W;i++) if([[XS[i],YS[j]],[XS[i+1],YS[j]],[XS[i],YS[j+1]],[XS[i+1],YS[j+1]]].every(p=>{ const [x,y]=scr(...p); return x>=-40&&y>=-40&&x<=TW+40&&y<=TH+40; })){ can[j*W+i]=1; room++; }
    const at=(x,y)=>x<0||y<0||x>=W||y>=Hh? -1 : reg[y*W+x], free=(x,y)=>x>=0&&y>=0&&x<W&&y<Hh&&can[y*W+x]&&reg[y*W+x]<0;
    const alone=(x,y,ok)=>{ for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++){ const r=at(x+a,y+b); if(r>=0&&!ok.includes(r)) return false; } return true; };       // nobody else around
    const add=(type,cells,extra)=>{ const id=regs.length; regs.push({id,type,cells,...extra}); for(const [x,y] of cells) reg[y*W+x]=id; return id; };
    const link=(a,b,c)=>links.push({a,b,c});                                                       // c = [cell of a, cell of b]
    /* room shapes: rectangle, L, T, cross, ring around a block of rock */
    const shape=()=>{ const maze=o.shape==='maze', big=o.shape==='rooms', cx=o.complex, S=(lo,hi)=>ri(lo,hi); let w,h; if(maze){ w=S(1,2); h=S(1,2); } else if(big){ w=S(2,4); h=S(2,3); } else { w=S(1,3); h=S(1,3); if(w*h<2&&rnd()<.6) w=2; if(sep&&w*h<4&&rnd()<.6){ w=Math.max(w,2); h=Math.max(h,2); } }
      const L=[]; for(let y=0;y<h;y++) for(let x=0;x<w;x++) L.push([x,y]); const cut=f=>L.filter(([x,y])=>!f(x,y)); let kind='rect', c=L, p=cx==='simple'? 0.1 : cx==='complex'? 0.6 : 0.35;
      if(rnd()<p){ const fx=rnd()<.5, fy=rnd()<.5, X=x=>fx? w-1-x : x, Y=y=>fy? h-1-y : y, r=rnd();
        if(w>=3&&h>=3&&r<.3){ kind='ring'; c=cut((x,y)=>x>0&&y>0&&x<w-1&&y<h-1); }
        else if(w>=3&&h>=3&&r<.55){ kind='cross'; c=cut((x,y)=>(x===0||x===w-1)&&(y===0||y===h-1)); }
        else if(w>=3&&h>=2&&r<.75){ kind='tee'; c=cut((x,y)=>(x===0||x===w-1)&&Y(y)>0); }
        else if(w>=2&&h>=2){ kind='ell'; const a=ri(1,w-1), b=ri(1,h-1); c=cut((x,y)=>X(x)>=a&&Y(y)>=b); } }
      return {cells:c,kind,oct:kind==='cross'||rnd()<(cx==='simple'? .15 : .38)}; };
    // first room: somewhere along the lower side of the drawing
    { let best=null; for(let t=0;t<200;t++){ const s=shape(); if(s.cells.length<2||s.kind==='ring') continue; const x=ri(0,W-1), y=ri(0,Hh-1); if(!s.cells.every(([a,b])=>free(x+a,y+b))) continue; const p=scr(XS[x],YS[y]), v=p[1]-Math.abs(p[0]-TW/2)*.35+rnd()*300; if(!best||v>best.v) best={v,x,y,s}; }
      const s=best? best.s : {cells:[[0,0]],kind:'rect'}, i=best? 0 : can.indexOf(1), bx=best? best.x : i%W, by=best? best.y : (i/W)|0; add('room',s.cells.map(([a,b])=>[a+bx,b+by]),{kind:s.kind,oct:s.oct}); }
    const deg=()=>{ const d=regs.map(()=>0); for(const l of links){ d[l.a]++; d[l.b]++; } return d; };
    const want=(sep? (o.shape==='maze'? .5 : .52) : .74)*room, used=()=>regs.reduce((s,r)=>s+r.cells.length,0);
    for(let t=0;t<2600 && used()<want;t++){
      const d=deg(), L=regs.filter(r=>r.type!=='cell' && d[r.id]<(r.type==='hall'? 4 : 5)); const base=R.weigh(L,r=>(r.type==='hall'? .7 : 1)/(1+d[r.id]*.7)*(1+r.id/regs.length)); if(!base) break;
      const [bx,by]=pick(base.cells), k0=ri(0,3); let k=k0; if(!free(bx+N4[k][0],by+N4[k][1])) continue;
      const maze=o.shape==='maze', len= !sep && rnd()<(o.shape==='rooms'? .6 : maze? .3 : .5)? 0 : sep? (maze? ri(1,4) : pick([1,1,2,2,3])) : (maze? ri(2,5) : pick([1,2,2,3]));
      let x=bx, y=by, good=true; const path=[]; for(let i=0;i<len&&good;i++){ if(i&&rnd()<(o.complex==='simple'? .12 : .34)) k=(k+(rnd()<.5?1:3))%4; if((k+2)%4===k0&&i){ good=false; break; } x+=N4[k][0]; y+=N4[k][1]; if(!free(x,y)||path.some(p=>p[0]===x&&p[1]===y)||(sep&&!alone(x,y,i? [] : [base.id]))) good=false; else path.push([x,y]); }
      if(!good) continue; const tx=x+N4[k][0], ty=y+N4[k][1]; if(!free(tx,ty)) continue;
      const s=shape(), cand=shuffle(s.cells.slice()); let put=null;
      for(const [a,b] of cand){ const C=s.cells.map(([p,q])=>[p-a+tx,q-b+ty]); if(!C.every(([p,q])=>free(p,q)&&!path.some(z=>z[0]===p&&z[1]===q))) continue;
        if(sep){ if(!C.every(([p,q])=>alone(p,q,len? [] : [base.id]))) continue; const e=path.slice(0,-1), z=path[path.length-1]; if(C.some(([p,q])=>e.some(w=>Math.abs(w[0]-p)<=1&&Math.abs(w[1]-q)<=1))) continue; if(C.filter(([p,q])=>Math.abs(z[0]-p)+Math.abs(z[1]-q)===1).length>1) continue; }
        put=C; break; }
      if(!put) continue;
      let from=base.id, fc=[bx,by]; if(path.length){ const h=add('hall',path,{}); link(from,h,[fc,path[0]]); from=h; fc=path[path.length-1]; }
      const r=add('room',put,{kind:s.kind,oct:s.oct}); link(from,r,[fc,[tx,ty]]);
    }
    /* ways round: a dungeon where you must always go back the same way is a poor one */
    const far=(a,b)=>{ const D=regs.map(()=>99); D[a]=0; const q=[a]; for(let i=0;i<q.length;i++) for(const l of links){ const n=l.a===q[i]? l.b : l.b===q[i]? l.a : -1; if(n>=0&&D[n]===99){ D[n]=D[q[i]]+1; q.push(n); } } return b==null? D : D[b]; };
    const loops={simple:0.02,normal:.16,complex:.34}[o.complex]??.16; let more=Math.round(regs.filter(r=>r.type==='room').length*loops);
    if(sep){ for(let t=0;t<500&&more>0;t++){ const a=pick(regs), [bx,by]=pick(a.cells), k=ri(0,3), sx=bx+N4[k][0], sy=by+N4[k][1]; if(!free(sx,sy)||!alone(sx,sy,[a.id])) { continue; }
        const F=new Map([[sy*W+sx,-1]]), q=[[sx,sy,1]]; let end=null; for(let i=0;i<q.length&&!end;i++){ const [x,y,n]=q[i]; if(n>7) break; for(const [dx,dy] of N4){ const X=x+dx,Y=y+dy, r=at(X,Y); if(r>=0){ if(r!==a.id && alone(x,y,n===1? [a.id,r] : [r]) && N4.filter(v=>at(x+v[0],y+v[1])===r).length===1 && far(a.id,r)>=4){ end=[x,y,r,X,Y]; break; } continue; } if(!free(X,Y)||F.has(Y*W+X)) continue; if(!alone(X,Y,[])){ let ok=null; for(const [p,z] of N4){ const v=at(X+p,Y+z); if(v>=0&&v!==a.id) ok=v; } if(ok==null||!alone(X,Y,[ok])) continue; } F.set(Y*W+X,y*W+x); q.push([X,Y,n+1]); } }
        if(!end) continue; const P=[]; let c=end[1]*W+end[0]; while(c>=0){ P.unshift([c%W,(c/W)|0]); c=F.get(c); } if(P.some((p,i)=>P.some((z,j)=>j>i+1&&Math.abs(p[0]-z[0])<=1&&Math.abs(p[1]-z[1])<=1&&j!==i+2))) continue; if(P.slice(1).some(p=>N4.some(v=>at(p[0]+v[0],p[1]+v[1])===a.id))) continue;
        const h=add('hall',P,{}); link(a.id,h,[[bx,by],P[0]]); link(h,end[2],[P[P.length-1],[end[3],end[4]]]); more--; } }
    else { const C=[]; for(let y=0;y<Hh;y++) for(let x=0;x<W;x++){ const a=at(x,y); if(a<0) continue; for(const [dx,dy] of [[1,0],[0,1]]){ const b=at(x+dx,y+dy); if(b>=0&&b!==a) C.push([a,b,[x,y],[x+dx,y+dy]]); } }
      for(const [a,b,p,q] of shuffle(C)){ if(more<=0) break; if(far(a,b)>=3){ link(a,b,[p,q]); more--; } } }
    /* rows of cells with bars (Inquisition) */
    if(st.bars){ let n=Math.round(regs.length*(o.complex==='simple'? .12 : .3)); for(const r of shuffle(regs.filter(r=>r.cells.length>=2))){ if(n<=0) break; const k=pick([3,3,2,0]), L=r.cells.filter(([x,y])=>free(x+N4[k][0],y+N4[k][1])).slice(0,4); if(L.length<2) continue; for(const [x,y] of L){ const c=[x+N4[k][0],y+N4[k][1]]; if(!free(...c)) continue; const id=add('cell',[c],{of:r.id}); link(r.id,id,[[x,y],c]); } n--; } }
    // two floors touching only by a corner can't be walled with one-sided pieces
    if(st.one) for(let again=true;again;){ again=false; for(let y=0;y+1<Hh;y++) for(let x=0;x+1<W;x++){ const a=at(x,y),b=at(x+1,y),c=at(x,y+1),d=at(x+1,y+1); if(a>=0&&d>=0&&b<0&&c<0){ reg[y*W+x+1]=a; regs[a].cells.push([x+1,y]); again=true; } else if(b>=0&&c>=0&&a<0&&d<0){ reg[y*W+x]=b; regs[b].cells.push([x,y]); again=true; } } }
    // way in: the room lowest on the screen · way out: the farthest one walking · the big one before it: where the owner of the place lives
    const mid=r=>{ let a=0,b=0,n=0; for(const [x,y] of r.cells){ const s=(XS[x+1]-XS[x])*(YS[y+1]-YS[y]); a+=(XS[x]+XS[x+1])/2*s; b+=(YS[y]+YS[y+1])/2*s; n+=s; } return [a/n,b/n,n]; }; for(const r of regs) [r.cx,r.cy,r.area]=mid(r);
    const rooms=regs.filter(r=>r.type==='room'), sy=r=>scr(r.cx,r.cy)[1]; const from=rooms.slice().sort((a,b)=>sy(b)-sy(a))[0], D=far(from.id), last=rooms.slice().sort((a,b)=>D[b.id]-D[a.id]||b.area-a.area);
    const to=last[0], boss=rooms.filter(r=>r!==from&&r!==to&&D[r.id]>=D[to.id]*.55).sort((a,b)=>b.area-a.area)[0]||to; from.role='in'; if(to!==from) to.role='out'; if(boss!==from) boss.role= boss===to? 'out' : 'boss';
    const dd=deg(); for(const r of rooms) if(!r.role && dd[r.id]===1 && r.cells.length<=3 && rnd()<.5) r.role='treasure';
    /* if the way in or out does not fit in the room chosen, the next best one takes its place */
    const inn=[from,...rooms.filter(r=>r!==from&&r!==to&&r!==boss).sort((a,b)=>sy(b)-sy(a)).slice(0,4)], outs=[to,...last.filter(r=>r!==from&&r!==to&&r!==boss&&D[r.id]>=D[to.id]*.5).slice(0,6)], P={W,H:Hh,XS,YS,reg,regs,links,rooms,from,to,boss,at,scr,un,depth:D,inn,outs};
    P.pick=(name,f)=>{ if(name==='out'&&P.to===P.from) return null; const L=name==='in'? inn : outs.filter(r=>r!==P.from), k=name==='in'? 'from' : 'to'; let res=null; for(const r of L){ if(r!==P[k]&&(r===P.from||r===P.to)) continue; res=f(r); if(res){ if(r!==P[k]){ if(P[k].role===name) P[k].role=null; if(P.boss===P[k]) P.boss=r; P[k]=r; r.role=name; } return res; } } return null; }; return P;
  }

  /* ============================================================ 2. WALLS: every edge of the grid with a different thing at each side */
  function walls(st,P,o,R){
    const {rnd,pick}=R, {W,H:Hh,XS,YS,at}=P, two=!st.one, wall=(a,b)=>two? a!==b : (a<0)!==(b<0);
    const hE=(i,j)=>i>=0&&i<W&&j>=0&&j<=Hh&&wall(at(i,j-1),at(i,j)), vE=(i,j)=>j>=0&&j<Hh&&i>=0&&i<=W&&wall(at(i-1,j),at(i,j));
    const inc=(i,j)=>{ const L=[]; if(hE(i,j)) L.push(0); if(vE(i,j)) L.push(2); if(hE(i-1,j)) L.push(4); if(vE(i,j-1)) L.push(6); return L; }, key=(i,j)=>j*(W+1)+i, joint=L=>L.length!==0&&!(L.length===2&&(L[0]+4)%8===L[1]);
    const runs=[], ends=new Map(), pieces=[], posts=new Map(); const pushEnd=(v,s,r,e)=>{ if(!ends.has(v)) ends.set(v,[]); ends.get(v).push({s,r,e}); };
    for(let j=0;j<=Hh;j++) for(let i=0;i<=W;i++){ const L=inc(i,j); if(!joint(L)) continue;
      for(const s of [0,2]) if(L.includes(s)){ let x=i,y=j; do{ if(s===0) x++; else y++; }while(!joint(inc(x,y))); let d,Rr,Lr; const A=[XS[i],YS[j]], B=[XS[x],YS[y]];
        if(s===0){ const up=at(i,j-1), dn=at(i,j); if(dn>=0){ d=0; Rr=dn; Lr=up; } else { d=4; Rr=up; Lr=-1; } } else { const l=at(i-1,j), r=at(i,j); if(l>=0){ d=2; Rr=l; Lr=r; } else { d=6; Rr=r; Lr=-1; } }
        const fw=d===s, r={d,R:Rr,L:Lr,A:fw? A : B,B:fw? B : A,len:Math.abs(B[0]-A[0])+Math.abs(B[1]-A[1]),t:[0,0],holes:[],va:fw? key(i,j) : key(x,y),vb:fw? key(x,y) : key(i,j)}; runs.push(r); pushEnd(key(i,j),s,r,fw?0:1); pushEnd(key(x,y),(s+4)%8,r,fw?1:0); } }
    const lt=k=>st.L[mod8(k)], put=(c,k,p,kind)=>{ if(!c.m) return; const r=rot(k,c.v); pieces.push({m:c.m+lt(k),s:LHDUND.seq[c.m]||'Idle',p:[p[0]-r[0]-st.sh[0],p[1]-r[1]-st.sh[1]],kind}); }, chop=new Map();
    for(const [v,E] of ends){ const i=v%(W+1), j=(v/(W+1))|0, V0=[XS[i],YS[j]];
      if(E.length!==2){ if(st.post) posts.set(v,V0); continue; }
      let [a,b]=E; if(!(a.e===1&&b.e===0) && (b.e===1&&a.e===0 || b.e===1&&a.e!==1)) [a,b]=[b,a];          // we come along a and leave along b
      const din=(a.s+4)%8, dout=b.s, t=turn(din,dout), sg=t>0?1:-1, rm=[a.r.R,a.r.L].filter(q=>q>=0).map(q=>P.regs[q]);
      const big=c=>a.r.len>=c*2+st.u*1.2 && b.r.len>=c*2+st.u*1.2; let c=0; const oct=rm.some(q=>q.oct), cuts=st.cut.filter(big); if(cuts.length && rnd()<(oct? .92 : two? .1 : t>0? .3 : .2)) c=oct? cuts[cuts.length-1] : pick(cuts);
      if(!c && st.C[t]){ const def=pick(st.C[t]); put(def,din+def.k,V0,'corner'); a.r.t[a.e]=def.a; b.r.t[b.e]=def.b; if(st.post&&rnd()<.3) posts.set(v,V0); continue; }
      const d1=pick(st.C[sg]), d2= c? pick(st.C[sg]) : d1; if(!c) c=(d1.a+d1.b)/Math.SQRT2;
      const m=mod8(din+sg), u=DIR[din], w=DIR[dout], p1=[V0[0]-u[0]*c,V0[1]-u[1]*c], p2=[V0[0]+w[0]*c,V0[1]+w[1]*c]; put(d1,din+d1.k,p1,'corner'); put(d2,m+d2.k,p2,'corner'); a.r.t[a.e]=c+d1.a; b.r.t[b.e]=c+d2.b; chop.set(v,c);
      const fw=a.e===1; runs.push({d:fw||b.e===0? m : mod8(m+4),R:a.r.R,L:a.r.L,A:fw||b.e===0? p1 : p2,B:fw||b.e===0? p2 : p1,len:c*Math.SQRT2,t:fw||b.e===0? [d1.b,d2.a] : [d2.a,d1.b],holes:[],diag:true}); }
    /* outline of the floor: closed loops with the floor on the right, corners cut like the walls */
    const next=new Map(), push=(a,b,d)=>{ if(!next.has(a)) next.set(a,[]); next.get(a).push([b,d]); }; for(let j=0;j<=Hh;j++) for(let i=0;i<=W;i++){ if(i<W){ const u=at(i,j-1)>=0, n=at(i,j)>=0; if(u!==n) n? push(key(i,j),key(i+1,j),0) : push(key(i+1,j),key(i,j),4); } if(j<Hh){ const l=at(i-1,j)>=0, r=at(i,j)>=0; if(l!==r) l? push(key(i,j),key(i,j+1),2) : push(key(i,j+1),key(i,j),6); } }
    const loops=[]; for(const s of next.keys()) while(next.get(s).length){ const L=[]; let v=s, [w,d]=next.get(s).shift(); L.push([v,d]); v=w; while(v!==s){ const c=next.get(v), g=c.map(e=>turn(d,e[1])), k=g.indexOf(Math.max(...g)); [w,d]=c.splice(k,1)[0]; L.push([v,d]); v=w; }
      const Q=[]; L.forEach(([v,d],i)=>{ const din=L[(i+L.length-1)%L.length][1]; if(din===d) return; const V0=[XS[v%(W+1)],YS[(v/(W+1))|0]], c=chop.get(v)||0; if(!c) Q.push(V0); else Q.push([V0[0]-DIR[din][0]*c,V0[1]-DIR[din][1]*c],[V0[0]+DIR[d][0]*c,V0[1]+DIR[d][1]*c]); }); loops.push(Q); }
    return {runs,pieces,posts,loops};
  }
  /* straight pieces of one stretch, leaving the holes */
  function fill(st,r,R,out){
    const {rnd}=R, u=st.u, H=r.holes.slice().sort((a,b)=>a[0]-b[0]), lt=(k,L)=>(L||st.L)[mod8(k)]; let s0=r.t[0]; const parts=[]; for(const [a,b] of H){ parts.push([s0,a]); s0=b; } parts.push([s0,r.len-r.t[1]]);
    const put=(s,plain)=>{ const b=r.bars&&st.bars, nm=b? st.bars[0] : (plain&&st.S.length>1&&!st.flex? st.S[st.S.length-1] : R.weigh(st.S,e=>e[1]))[0], c=rot(r.d,st.c0).map((v,i)=>v+st.sh[i]), d=DIR[r.d], v= !b&&/WallPLANE2/.test(nm)&&rnd()<.5? 4 : 0;
      if(v){ const c4=rot(r.d+4,st.c0).map((v,i)=>v+st.sh[i]); out.push({m:nm+lt(r.d+4),s:'Idle',p:[r.A[0]+d[0]*s-c4[0],r.A[1]+d[1]*s-c4[1]],kind:'wall',r,at:s,nm}); return; }
      out.push({m:nm+(b? lt(r.d,st.bars[1]) : lt(r.d)),s:LHDUND.seq[nm]||st.plain||'Idle',p:[r.A[0]+d[0]*s-c[0],r.A[1]+d[1]*s-c[1]],kind:'wall',r,at:s,nm:b? null : nm}); };
    for(const [a,b] of parts){ const l=b-a; if(l<.2*u) continue; if(st.flex){ const m=Math.max(1,Math.ceil(l/u-.08)), q=l/m; for(let i=0;i<m;i++) put(a+q*(i+.5)); }
      else { const m=Math.floor(l/u+.1); for(let i=0;i<m;i++) put(a+u*(i+.5)); const rest=l-m*u; if(rest>.1*u) put(m? b-u/2 : (a+b)/2,true); } }
  }

  /* ============================================================ 3. DOORS, ARCHES AND STAIRS */
  const objs=(L,x,y,cat,fire)=>{ const A=[]; for(let i=0;i<L.length;i+=5){ const m=LHDUND.m[L[i]], fx=/^Special/.test(m); if(!fx||fire) A.push({m,s:LHDUND.q[L[i+1]],x:x+L[i+2],y:y+L[i+3],h:L[i+4],cat:fx? 'fx' : cat,coll:fx? 0 : 1}); } return A; };
  function doors(st,key,P,Wl,o,R,out,keep){
    const {rnd,pick,shuffle}=R, MO=LHDUND.mod.filter(m=>m[0]===key), two=!st.one, scr=P.scr, doorsOn=o.doors!==false; const notes=[];
    // where a gap of width w fits in a wall: nothing thinner than a whole piece may be left at its sides
    const spots=(r,w)=>{ const a=r.t[0], b=r.len-r.t[1], l=b-a, S=[]; if(l<w-.12) return S; const rest=l-w; if(rest<.5){ S.push(a+rest/2); return S; }
      const ok=v=>v<.22||v>.88*st.u; if(st.flex){ for(let s=a;s<=b-w+.001;s+=.2) if(ok(s-a)&&ok(b-w-s)) S.push(s); } else for(let k=0;a+k*st.u+w<=b+.12;k++){ const s=a+k*st.u, e=b-w-s; if(e<.3||e>.3*st.u) S.push(s); } return S; };
    const open=(r,s,w,mod,kind)=>{ r.holes.push([s,s+w]); const c=s+w/2, u=DIR[r.d], p=[r.A[0]+u[0]*c,r.A[1]+u[1]*c], q=scr(...p); if(mod) out.push(...objs(mod[4],q[0],q[1],'door',o.fire!==false)); if(st.post){ for(const e of [s,s+w]){ const v=[r.A[0]+u[0]*e,r.A[1]+u[1]*e]; Wl.posts.set('d'+Math.round(v[0]*50)+','+Math.round(v[1]*50),v); } }
      keep.push(quad(p,r.d,-w/2-.15,-1.35,w/2+.15,1.35)); notes.push({p,kind,d:r.d,w}); return p; };
    if(two) for(const l of P.links){ const a=P.regs[l.a], b=P.regs[l.b], cell=a.type==='cell'||b.type==='cell', C=Wl.runs.filter(r=>!r.diag&&((r.R===l.a&&r.L===l.b)||(r.R===l.b&&r.L===l.a))); if(cell) for(const r of C) r.bars=true;
      const near=r=>{ const m=[(P.XS[l.c[0][0]]+P.XS[l.c[0][0]+1]+P.XS[l.c[1][0]]+P.XS[l.c[1][0]+1])/4,(P.YS[l.c[0][1]]+P.YS[l.c[0][1]+1]+P.YS[l.c[1][1]]+P.YS[l.c[1][1]+1])/4]; return s=>{ const u=DIR[r.d]; return Math.hypot(r.A[0]+u[0]*s-m[0],r.A[1]+u[1]*s-m[1]); }; };
      const secret=[a,b].some(q=>q.role==='treasure')&&rnd()<.6, hall=a.type==='hall'||b.type==='hall'; let done=false;
      if(doorsOn) for(const r of shuffle(C.slice())){ let L=MO.filter(m=>m[2]===r.d%4&&['door','arch','secret','open'].includes(m[1])); if(!L.length) continue; const kinds= secret&&L.some(m=>m[1]==='secret')? ['secret'] : cell? ['door'] : hall&&rnd()<.35? ['arch','open'] : ['door','arch']; L=L.filter(m=>kinds.includes(m[1])); shuffle(L);
        for(const m of L){ const S=spots(r,m[3]); if(!S.length) continue; const f=near(r); S.sort((x,y)=>f(x+m[3]/2)-f(y+m[3]/2)); open(r,S[0],m[3],m,m[1]); done=true; break; } if(done) break; }
      if(!done){ const L=C.map(r=>({r,free:r.len-r.t[0]-r.t[1]})).sort((x,y)=>y.free-x.free); if(!L.length) continue; const r=L[0].r, w=Math.min(st.open||st.u,L[0].free), S=w<L[0].free? spots(r,w) : [r.t[0]], f=near(r); S.sort((x,y)=>f(x+w/2)-f(y+w/2)); open(r,S.length? S[0] : r.t[0],w,null,'gap'); done=true; } }
    else if(st.narrow&&doorsOn) for(const l of P.links){ const h=[P.regs[l.a],P.regs[l.b]].find(r=>r.type==='hall'), i=h? (P.regs[l.a]===h? 0 : 1) : 0, c=l.c[i], q=l.c[1-i]; if(!h||c[0]!==q[0]) continue; const w=P.XS[c[0]+1]-P.XS[c[0]]; if(Math.abs(w-st.narrow)>.02||rnd()<.12) continue;
      const kind=pick(st.corr), L=MO.filter(m=>m[2]===0&&m[1]===(kind==='door'&&MO.some(m=>m[1]==='door')? 'door' : kind==='door'? 'exit' : kind)); if(!L.length) continue; const m=L[0], down=q[1]>c[1], y=down? P.YS[c[1]+1]-.62 : P.YS[c[1]]+.62, p=[(P.XS[c[0]]+P.XS[c[0]+1])/2,y], z=scr(...p); if(P.links.some(k=>k!==l&&k.done&&k.done[0]===c[0]&&Math.abs(k.done[1]-y)<2.6)) continue; l.done=[c[0],y];
      out.push(...objs(m[4],z[0],z[1],'door',o.fire!==false)); keep.push(quad(p,0,-.9,-1.1,.9,1.1)); notes.push({p,kind:kind==='door'? 'door' : 'arch',d:0,w:m[3]}); }
    // the way in and the way out
    const way=(reg,name,first)=>{ const L=MO.filter(m=>['exit','up','door'].includes(m[1])&&m[2]%4!==2), rk=m=>m[1]==='door'? 2 : (m[1]==='up')===first? 0 : 1; shuffle(L); L.sort((a,b)=>rk(a)-rk(b));
      for(const m of L){ const C=Wl.runs.filter(r=>r.L<0&&r.d===(m[2]===3? 7 : m[2])&&!r.holes.length).map(r=>{ const u=DIR[r.d], n=rot(r.d,[0,1]), on=a=>cellAt(P,r.A[0]+u[0]*a+n[0]*.4,r.A[1]+u[1]*a+n[1]*.4)===reg.id; return {r,S:spots(r,m[3]).filter(s=>on(s+.1)&&on(s+m[3]-.1))}; }).filter(e=>e.S.length); if(!C.length) continue; const e=pick(C), s=e.S[Math.floor(e.S.length/2)], p=open(e.r,s,m[3],m,'exit'), n=rot(e.r.d,[0,1]); return {name,p,stand:[p[0]+n[0]*1.25,p[1]+n[1]*1.25],d:e.r.d,w:m[3]}; }
      return null; };
    const none=(r,name)=>({name,p:null,stand:[r.cx,r.cy],hatch:!!st.hatch}), W1=P.pick('in',r=>way(r,'in',true))||none(P.from,'in'), down=st.hatch&&rnd()<.4&&P.to.area>14;
    const W2=P.to===P.from? null : (down? null : P.pick('out',r=>way(r,'out',false)))||none(P.to,'out');
    return {notes,ways:[W1,W2].filter(Boolean)};
  }

  /* ---------- little geometry */
  const cellAt=(P,x,y)=>{ let i=0,j=0; while(i<P.W-1&&P.XS[i+1]<=x) i++; while(j<P.H-1&&P.YS[j+1]<=y) j++; return P.at(i,j); };
  const quad=(p,d,x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(q=>{ const r=rot(d,q); return [p[0]+r[0],p[1]+r[1]]; });
  const hits=(A,B)=>{ for(const Q of [A,B]) for(let i=0;i<Q.length;i++){ const a=Q[i],b=Q[(i+1)%Q.length],nx=b[1]-a[1],ny=a[0]-b[0]; let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9; for(const p of A){ const v=p[0]*nx+p[1]*ny; if(v<a0)a0=v; if(v>a1)a1=v; } for(const p of B){ const v=p[0]*nx+p[1]*ny; if(v<b0)b0=v; if(v>b1)b1=v; } if(a1<=b0||b1<=a0) return false; } return true; };
  const inside=(loops,x,y)=>{ let k=false; for(const L of loops) for(let i=0,j=L.length-1;i<L.length;j=i++){ const a=L[i],b=L[j]; if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) k=!k; } return k; };
  const segDist=(a,b,x,y)=>{ const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l<1e-9? 0 : Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l)); return Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y); };

  /* ============================================================ 4. CAVES: the same plan, melted; the rocks go round it */
  function cave(st,P,R,out){
    const {rnd,pick}=R, q=24, scr=P.scr, un=P.un; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; const cells=[]; for(const r of P.regs) for(const [i,j] of r.cells){ const c=[[P.XS[i],P.YS[j]],[P.XS[i+1],P.YS[j]],[P.XS[i+1],P.YS[j+1]],[P.XS[i],P.YS[j+1]]].map(p=>scr(...p)); cells.push({r,c}); for(const [x,y] of c){ x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); } }
    x0-=520; y0-=640; x1+=520; y1+=520; const w=Math.ceil((x1-x0)/q), h=Math.ceil((y1-y0)/q), f=new Float32Array(w*h), at=(x,y)=>[Math.floor((x-x0)/q),Math.floor((y-y0)/q)];
    for(const {c} of cells){ const a=Math.min(...c.map(p=>p[0])),b=Math.max(...c.map(p=>p[0])),e=Math.min(...c.map(p=>p[1])),g=Math.max(...c.map(p=>p[1])); const [i0,j0]=at(a,e),[i1,j1]=at(b,g); for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) if(inside([c],x0+(i+.5)*q,y0+(j+.5)*q)) f[j*w+i]=1; }
    const blur=(a,r)=>{ const t=new Float32Array(a.length); for(let j=0;j<h;j++){ let s=0; for(let i=-r;i<w;i++){ if(i+r<w) s+=a[j*w+i+r]; if(i-r-1>=0) s-=a[j*w+i-r-1]; if(i>=0) t[j*w+i]=s/(2*r+1); } } const u=new Float32Array(a.length); for(let i=0;i<w;i++){ let s=0; for(let j=-r;j<h;j++){ if(j+r<h) s+=t[(j+r)*w+i]; if(j-r-1>=0) s-=t[(j-r-1)*w+i]; if(j>=0) u[j*w+i]=s/(2*r+1); } } return u; };
    let g=blur(blur(f,2),2); const N=noise(rnd), n1=(i,j)=>N(i/7,j/6)*.27+N(i/3+90,j/3+40)*.12; for(let j=0;j<h;j++) for(let i=0;i<w;i++) g[j*w+i]=g[j*w+i]+(g[j*w+i]>.02? n1(i,j) : 0);
    // never close a corridor: a trail along the middle of every link
    const dot=(x,y,r)=>{ const [ci,cj]=at(x,y), k=Math.ceil(r/q); for(let j=cj-k;j<=cj+k;j++) for(let i=ci-k;i<=ci+k;i++) if(i>0&&j>0&&i<w-1&&j<h-1){ const d=Math.hypot((i-ci),(j-cj)*1.3)*q; if(d<=r) g[j*w+i]=Math.max(g[j*w+i],.5+.4*(1-d/r)+.05); } };
    const cen=([i,j])=>scr((P.XS[i]+P.XS[i+1])/2,(P.YS[j]+P.YS[j+1])/2), trail=(a,b)=>{ const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/20); for(let i=0;i<=n;i++) dot(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,78); };
    for(const l of P.links) trail(cen(l.c[0]),cen(l.c[1])); for(const r of P.regs) for(const a of r.cells) for(const b of r.cells) if(a!==b&&Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])===1) trail(cen(a),cen(b));
    // the ways in and out: a passage going up from the top edge of the room, under an arch
    const ways=[]; const gate=(reg,name)=>{ for(const c of reg.cells.slice().sort((a,b)=>a[1]-b[1])){ if(P.at(c[0],c[1]-1)>=0) continue; for(const sh of [0,-70,70]){ const bx=cen(c); bx[0]+=sh; let [i,j]=at(...bx), n=0; if(g[j*w+i]<=.5) continue; while(j>2&&g[j*w+i]>.5&&n++<60) j--; const y=y0+(j+1)*q, x=x0+(i+.5)*q; let clear=j>12; for(let k=4;k<=11&&clear;k++) for(let e=-4;e<=4;e++) if(g[(j-k)*w+i+e]>.45) clear=false; if(!clear||cellAt(P,...un(x,y+95))!==reg.id) continue; for(let v=40;v>-205;v-=16) dot(x,y+v,66); return {name,arch:[x,y-30],p:[x,y-170],s:[x,y+95]}; } } return null; };
    ways.push(P.pick('in',r=>gate(r,'in'))||{name:'in',p:null,s:scr(P.from.cx,P.from.cy)}); if(P.to!==P.from) ways.push(P.pick('out',r=>gate(r,'out'))||{name:'out',p:null,s:scr(P.to.cx,P.to.cy)});
    for(let i=0;i<w;i++){ g[i]=0; g[(h-1)*w+i]=0; } for(let j=0;j<h;j++){ g[j*w]=0; g[j*w+w-1]=0; }
    // only what can be walked to from the way in
    const seed=at(...ways[0].s), ok=new Uint8Array(w*h), Q=[]; { let [i,j]=seed; if(g[j*w+i]<=.5){ [i,j]=at(...cen(P.from.cells[0])); } Q.push(j*w+i); ok[j*w+i]=1; } for(let k=0;k<Q.length;k++){ const c=Q[k]; for(const d of [1,-1,w,-w]){ const e=c+d; if(e>=0&&e<w*h&&!ok[e]&&g[e]>.5){ ok[e]=1; Q.push(e); } } } for(let i=0;i<w*h;i++) if(!ok[i]&&g[i]>.5) g[i]=.3;
    // contours (marching squares), floor on the right
    const val=(i,j)=>g[j*w+i]-.5||-1e-6, S=new Map(); for(let j=0;j+1<h;j++) for(let i=0;i+1<w;i++){ const a=val(i,j),b=val(i+1,j),c=val(i+1,j+1),d=val(i,j+1), k=(a>0?1:0)|(b>0?2:0)|(c>0?4:0)|(d>0?8:0); if(!k||k===15) continue; const X=x0+(i+.5)*q,Y=y0+(j+.5)*q, n=j*w+i, T0=[2*n,X+q*a/(a-b),Y], R0=[2*(n+1)+1,X+q,Y+q*b/(b-c)], B0=[2*(n+w),X+q*d/(d-c),Y+q], L0=[2*n+1,X,Y+q*a/(a-d)];
      const E={1:[[T0,L0]],2:[[R0,T0]],3:[[R0,L0]],4:[[B0,R0]],5:[[T0,R0],[B0,L0]],6:[[B0,T0]],7:[[B0,L0]],8:[[L0,B0]],9:[[T0,B0]],10:[[R0,B0],[L0,T0]],11:[[R0,B0]],12:[[L0,R0]],13:[[T0,R0]],14:[[L0,T0]]}[k]; for(const [p,z] of E) S.set(p[0],[p.slice(1),z[0]]); }
    const loops=[]; while(S.size){ let k=S.keys().next().value; const L=[]; while(S.has(k)){ const [p,z]=S.get(k); S.delete(k); L.push(p); k=z; } if(L.length>7) loops.push(L.map((p,i)=>{ const a=L[(i+L.length-1)%L.length],b=L[(i+1)%L.length]; return [(a[0]+2*p[0]+b[0])/4,(a[1]+2*p[1]+b[1])/4]; })); }
    const floor=(x,y)=>{ const [i,j]=at(x,y); return i>=0&&j>=0&&i<w&&j<h&&g[j*w+i]>.5; }, edge=[];
    for(const L of loops){ let acc=0, want=0; for(let i=0;i<L.length;i++){ const a=L[i], b=L[(i+1)%L.length], l=Math.hypot(b[0]-a[0],b[1]-a[1]); const A=L[(i+L.length-3)%L.length], B=L[(i+4)%L.length], tx=B[0]-A[0], ty=B[1]-A[1], n=Math.hypot(tx,ty)||1; edge.push({p:a,t:[tx/n,ty/n],l}); acc+=l; if(acc<want) continue; acc=0; want=st.step*(.8+rnd()*.42);
        const nx=ty/n, ny=-tx/n;                                                                     // towards the rock (the floor is on the right)
        const gap=ways.some(W=>W.p&&Math.abs(a[0]-W.arch[0])<70&&a[1]<W.arch[1]-70&&nx*nx<.6); const off=ny<0? 45+ny*22 : 45+ny*(st.down-45); let done=false; for(const z of [off,off*.6,off*1.35]){ const x=a[0]+nx*z+(rnd()-.5)*16, y=a[1]+ny*z+(rnd()-.5)*12; if(floor(x,y)||(ny<.3&&floor(x,y-20))) continue; out.push({m:pick(st.rock),s:'Idle',x,y,h:0,cat:'wall',coll:1}); done=true; break; }
        if(done&&!gap&&ny<.55&&rnd()<.62){ const z=off+62+rnd()*34, x=a[0]+nx*z+(rnd()-.5)*40, y=a[1]+ny*z-10; if(![[0,0],[50,0],[-50,0],[0,60],[0,-40]].some(d=>floor(x+d[0],y+d[1]))) out.push({m:pick(st.rock),s:'Idle',x,y,h:0,cat:'wall',coll:1}); } } }
    for(const W of ways) if(W.p){ out.push({m:pick(st.gate),s:'Idle',x:W.arch[0],y:W.arch[1],h:0,cat:'door',coll:0}); }
    return {loops,floor,edge,ways};
  }
  function noise(rnd){ const nv=new Map(), at=(i,j)=>{ const k=i+','+j; if(!nv.has(k)) nv.set(k,rnd()*2-1); return nv.get(k); }, sm=t=>t*t*(3-2*t); return (x,y)=>{ const i=Math.floor(x), j=Math.floor(y), u=sm(x-i), v=sm(y-j); return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v; }; }

  /* ============================================================ 5. SCENES */
  /* goods, furniture and torture tools are kept in pixels: here their box is measured in the plan of the style, free and against each wall */
  function extras(st,un){
    if(st._x) return st._x; const L=[], z=un(0,0), v=(x,y)=>{ const p=un(x,y); return [p[0]-z[0],p[1]-z[1]]; }, D=[-1,0,1,2,6,7], o=[st.P[0],st.P[1]], px=([x,y])=>[o[0][0]*x+o[1][0]*y,o[0][1]*x+o[1][1]*y];
    const box=(H,d,s)=>{ let b=[1e9,1e9,-1e9,-1e9]; for(let i=0;i<H.length;i+=2){ const p=rot(-d,v(H[i],H[i+1])); b=[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])]; } return b; };
    for(const [t,H,S,f] of LHDUND.x||[]){ if(!st.xtra.includes(t)) continue; for(const d of D){ if(d>=0&&t!=='s') continue; const k=Math.max(0,d), b=box(H,k), m= d<0? [-(b[0]+b[2])/2,-(b[1]+b[3])/2] : [-(b[0]+b[2])/2,.22-b[1]]; if(d>=0&&(b[3]-b[1]>1.5||b[2]-b[0]>3)) continue;
        const mv=q=>q.map((n,i)=>n+m[i%2]), g=px(rot(k,m)), F=f.slice(); for(let i=0;i<F.length;i+=6){ F[i+2]+=g[0]; F[i+3]+=g[1]; } L.push([d,mv(b),S? mv(box(S,k)) : 0,t+(f.some((n,i)=>i%6===0&&/Torch|HotCoal|Candle|Candel/.test(LHDUND.m[n]))?'l':''),0,F,t]); } }
    return st._x=L;
  }
  function decorate(st,key,o,R,C){
    const {rnd,ri,pick,shuffle,weigh}=R, {P,loops,segs,scr,un,taken,out,lights,start,runs,edge}=C, amount=({none:0,few:.45,normal:1,lots:1.7}[o.decor]??1)*(st.more||1), G=[...(LHDUND.g[key]||[]),...(st.xtra? extras(st,un) : [])], clan=key==='goblin'? (rnd()<.5?'R':'B') : '', uses=new Map(), low=d=>d>=3&&d<=5;
    const ok=(x,y)=>inside(loops,x,y), rgn=(x,y)=>cellAt(P,x,y);
    const wallAt=(x,y,f)=>{ let b=1e9; for(const s of segs) if(!f||f(s)) b=Math.min(b,segDist(s.a,s.b,x,y)); return b; };
    /* the party must still be able to walk everywhere: coarse map of the floor, a scene that cuts it is not placed */
    const q=26, bx=C.box, w=Math.ceil((bx[2]-bx[0])/q), h=Math.ceil((bx[3]-bx[1])/q), walk=new Uint8Array(w*h), cell=(x,y)=>[Math.floor((x-bx[0])/q),Math.floor((y-bx[1])/q)];
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){ const X=bx[0]+(i+.5)*q, Y=bx[1]+(j+.5)*q; if(st.organic){ if(C.floor(X,Y)&&C.floor(X-q,Y)&&C.floor(X+q,Y)&&C.floor(X,Y-q)&&C.floor(X,Y+q)) walk[j*w+i]=1; } else { const p=un(X,Y); if(ok(...p)) walk[j*w+i]=1; } }
    if(!st.organic) for(const s of segs){ const a=scr(...s.a), b=scr(...s.b), n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/12), hol=s.r? s.r.holes : []; for(let k=0;k<=n;k++){ const t=k/n*s.len; if(hol.some(e=>t>e[0]+.12&&t<e[1]-.12)) continue; const [i,j]=cell(a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n); for(const [e,f] of [[0,0],[1,0],[0,1],[-1,0],[0,-1]]) if(i+e>=0&&j+f>=0&&i+e<w&&j+f<h) walk[(j+f)*w+i+e]=0; } }
    const goals=[]; const nearest=(x,y)=>{ const [ci,cj]=cell(x,y); for(let r=0;r<14;r++) for(let j=cj-r;j<=cj+r;j++) for(let i=ci-r;i<=ci+r;i++) if(i>=0&&j>=0&&i<w&&j<h&&walk[j*w+i]) return j*w+i; return -1; };
    const S0=nearest(...start), seen=new Uint8Array(w*h), stack=new Int32Array(w*h); const flood=()=>{ seen.fill(0); let n=0; if(!walk[S0]) return 0; stack[n++]=S0; seen[S0]=1; let c=0; while(n){ const v=stack[--n]; c++; const i=v%w; if(i+1<w&&walk[v+1]&&!seen[v+1]){ seen[v+1]=1; stack[n++]=v+1; } if(i&&walk[v-1]&&!seen[v-1]){ seen[v-1]=1; stack[n++]=v-1; } if(v+w<w*h&&walk[v+w]&&!seen[v+w]){ seen[v+w]=1; stack[n++]=v+w; } if(v-w>=0&&walk[v-w]&&!seen[v-w]){ seen[v-w]=1; stack[n++]=v-w; } } return c; };
    let area=flood(), all=0; for(const r of P.regs) for(const c of r.cells){ all++; const s=scr((P.XS[c[0]]+P.XS[c[0]+1])/2,(P.YS[c[1]]+P.YS[c[1]+1])/2), g=nearest(...s); if(g>=0&&seen[g]) goals.push(g); } C.stats.cells=all; C.stats.reached=goals.length; C.stats.end=()=>{ flood(); return goals.filter(g=>seen[g]||!walk[g]).length; };
    const block=B=>{ if(!B) return true; const Q=B.map(p=>scr(...p)), m=[Q.reduce((s,p)=>s+p[0],0)/Q.length,Q.reduce((s,p)=>s+p[1],0)/Q.length], E=Q.map(p=>{ const dx=p[0]-m[0],dy=p[1]-m[1],l=Math.hypot(dx,dy)||1; return [p[0]+dx/l*20,p[1]+dy/l*16]; }), [i0,j0]=cell(Math.min(...E.map(p=>p[0])),Math.min(...E.map(p=>p[1]))), [i1,j1]=cell(Math.max(...E.map(p=>p[0])),Math.max(...E.map(p=>p[1]))), un1=[]; for(let j=Math.max(0,j0);j<=Math.min(h-1,j1);j++) for(let i=Math.max(0,i0);i<=Math.min(w-1,i1);i++) if(walk[j*w+i]&&inside([E],bx[0]+(i+.5)*q,bx[1]+(j+.5)*q)){ walk[j*w+i]=0; un1.push(j*w+i); }
      if(!un1.length) return true; const n=flood(), lost=area-un1.length-n; if(n&&lost<=22&&goals.every(g=>seen[g]||!walk[g]||un1.includes(g))&&goals.filter(g=>!walk[g]&&un1.includes(g)).every(g=>{ const i=g%w, j=(g/w)|0; return nearest(bx[0]+i*q,bx[1]+j*q)>=0; })){ area=n; return true; } for(const v of un1) walk[v]=1; return false; };
    let onDrop=null; const FL=o.fire!==false, drop=(e,p)=>{ const s=scr(...p), f=e[5]; for(let i=0;i<f.length;i+=6){ const m=LHDUND.m[f[i]], fx=/^Special/.test(m); if(fx&&!FL) continue; const x=s[0]+f[i+2], y=s[1]+f[i+3]; out.push({m,s:LHDUND.q[f[i+1]],x,y,h:f[i+4],cat:fx? 'fx' : 'deco',coll:f[i+5]}); if(fx&&/Fire|fire/.test(m)) lights.push([x,y+20,/Big|fire/.test(m)? 1.1 : .8]); } uses.set(e,(uses.get(e)||0)+1); if(onDrop) onDrop(e); };
    const grow=(b,g)=>[b[0]-g,b[1]-g,b[2]+g,b[3]+g];
    const place=(e,p,d,reg)=>{ const B=quad(p,Math.max(0,d),...e[1]), g=grow(e[1],.16), Z=quad(p,Math.max(0,d),g[0],d<0? g[1] : e[1][1],g[2],g[3]); if(taken.some(t=>hits(t,Z))) return false;
      const T0=[...B,[(B[0][0]+B[1][0])/2,(B[0][1]+B[1][1])/2],[(B[2][0]+B[3][0])/2,(B[2][1]+B[3][1])/2],[(B[1][0]+B[2][0])/2,(B[1][1]+B[2][1])/2],[(B[0][0]+B[3][0])/2,(B[0][1]+B[3][1])/2]], n=d>=0? rot(d,[0,1]) : [0,0];
      for(const [x,y] of T0){ const X=x+n[0]*.3, Y=y+n[1]*.3; if(!ok(X,Y)||(!st.organic&&rgn(X,Y)!==reg.id)) return false; }
      if(d<0){ if(T0.some(([x,y])=>wallAt(x,y)<.3)) return false; if([B[2],B[3],T0[5]].some(([x,y])=>wallAt(x,y,s=>low(s.d))<st.hide*.8)) return false; }
      else { const F=quad(p,d,e[1][0]+.02,Math.max(e[1][1],.3),e[1][2]-.02,e[1][3]); if(F.some(([x,y])=>wallAt(x,y,s=>s.d%4!==d%4)<.12)||(!low(d)&&[F[2],F[3]].some(([x,y])=>wallAt(x,y,s=>low(s.d))<st.hide*.55))) return false; }
      if(e[2]&&!block(quad(p,Math.max(0,d),...e[2]))) return false; taken.push(B); drop(e,p); return true; };
    const fits=e=>!clan||!/[RB]/.test(e[3])||e[3].includes(clan), wallG=d=>G.filter(e=>e[0]===d&&!e[4]&&fits(e)), freeG=G.filter(e=>e[0]<0&&!e[4]&&fits(e)), land=shuffle(G.filter(e=>e[4]));
    /* lakes in the caves, and the stairs going down when the way out has no door */
    if(st.lake&&o.extras!==false) for(const r of shuffle(P.rooms.filter(r=>r.role!=='in'&&r.role!=='out'&&r.cells.length>=2)).slice(0,Math.max(1,Math.round(P.rooms.length*.35)))) for(let t=0;t<14;t++){ const [i,j]=pick(r.cells), c=t<5? scr(r.cx,r.cy) : scr((P.XS[i]+P.XS[i+1])/2,(P.YS[j]+P.YS[j+1])/2), z=(150+rnd()*110+r.cells.length*10)*(1-t*.045), x=c[0]+(rnd()-.5)*t*24, y=c[1]+(rnd()-.5)*t*18, L=[]; for(let k=0;k<16;k++){ const a=k/16*Math.PI*2; L.push(un(x+Math.cos(a)*z,y+Math.sin(a)*z*.74)); } if(L.filter(p=>ok(...p)).length<12||taken.some(t=>hits(t,L))||!block(L)) continue; C.lakes.push([x,y,z*.86,pick(st.lake)]); taken.push(L); r.pool=true; break; }
    for(const W of C.ways) if(W.hatch){ const [L,hw,hh,ox,oy]=st.hatch; let put=false; for(const r of [W.reg,...(W.name==='in'? P.inn : P.outs).filter(r=>r!==P.from&&r!==P.to)]){ if(put) break; for(let t=0;t<90;t++){ const [i,j]=pick(r.cells), c= t<4? scr(r.cx,r.cy) : scr(P.XS[i]+rnd()*(P.XS[i+1]-P.XS[i]),P.YS[j]+rnd()*(P.YS[j+1]-P.YS[j])), B=[[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(v=>un(c[0]+v[0],c[1]+v[1])); if(taken.some(t=>hits(t,B))||[...B,un(c[0],c[1]-hh),un(c[0],c[1]+hh),un(c[0]-hw,c[1]),un(c[0]+hw,c[1])].some(p=>!ok(...p)||rgn(...p)!==r.id||wallAt(...p)<.22)||wallAt(...un(c[0],c[1]+hh),s=>low(s.d))<st.hide*.7) continue; if(!block(B)) continue;
        taken.push(B); out.push({m:pick(L),s:'Idle',x:c[0]-ox,y:c[1]-oy,h:0,cat:'door',coll:1}); W.exit=c; W.s=[c[0],c[1]+hh+60]; W.w=1.2; put=true; if(r!==W.reg){ const k=W.name==='in'? 'from' : 'to'; if(P[k].role===W.name) P[k].role=null; P[k]=r; r.role=W.name; } break; } } }
    /* wall torches first, evenly spaced, like in the originals */
    const light=(f,x,y)=>{ if(f){ if(FL) out.push({m:f[0],s:'Idle',x:x+f[1],y:y+f[2],h:f[3],cat:'fx',coll:0}); lights.push([x+f[1],y+f[2]+20,f[0]===BF? 1.1 : .85]); } else lights.push([x,y+30,.7]); };
    if(!st.organic&&o.lights!==false) for(const r of runs){ const both=!st.one&&r.L>=0? [r.d,mod8(r.d+4)] : [r.d]; for(const d of both){ const Tt=st.torch&&st.torch[d], Lt=st.lit&&st.lit[d], St=st.stand&&st.stand.dirs.includes(d)&&st.stand; if(!Tt&&!Lt&&!St||r.bars) continue; const L=C.pieces.filter(p=>p.r===r&&p.nm&&!p.lit); if(!L.length) continue; const len=r.len-r.t[0]-r.t[1]; let n=Math.max(rnd()<Math.min(1,len/st.every*1.1)? 1 : 0,Math.round(len/st.every)); if(d!==0&&n>1&&rnd()<.4) n--;
      for(let k=0;k<n;k++){ const c=r.t[0]+len*(k+.5)/n, w=L.filter(p=>!p.lit).sort((a,b)=>Math.abs(a.at-c)-Math.abs(b.at-c))[0]; if(!w||Math.abs(w.at-c)>st.every/2) continue; const u=DIR[r.d], base=[r.A[0]+u[0]*w.at,r.A[1]+u[1]*w.at]; if(C.dark.some(t=>Math.hypot(t[0]-base[0],t[1]-base[1])<1.9)) continue;
        if(Tt){ const s=scr(...w.p); out.push({m:Tt.m,s:Tt.s,x:s[0],y:s[1],h:0,cat:'light',coll:/Wall Torch/.test(Tt.m)?1:0}); light(Tt.f,...s); w.lit=1; if(st.litSeq&&FL&&'AHB'.includes(w.m.slice(-1))&&!/Wall 0[126]/.test(w.nm)) w.s=st.litSeq; if(/Wall Torch/.test(Tt.m)) taken.push(quad(base,d,-.3,.1,.3,.62)); }
        else if(Lt&&(st.stand? /PLANE[13]/.test(w.nm)&&rnd()<.7 : true)){ if(w.m.slice(-1)!==st.L[d]) continue; w.s=Lt[0]; w.lit=1; light(Lt[1],...scr(...w.p)); }
        else if(St){ const pos=(()=>{ const n=rot(d,[0,St.depth]), t=[base[0]+n[0],base[1]+n[1]]; return t; })(); const Z=quad(base,d,-.2,.1,.2,.7); if(taken.some(t=>hits(t,Z))) continue; if(!block(quad(pos,0,-.1,-.1,.1,.1))) continue; taken.push(Z); const s=scr(...pos); out.push({m:St.m,s:St.s,x:s[0],y:s[1],h:0,cat:'light',coll:1}); light(St.f,...s); w.lit=1; } } } }
    if(st.hang&&amount) for(const r of runs) for(const d of !st.one&&r.L>=0? [r.d,mod8(r.d+4)] : [r.d]){ const L=st.hang[d]; if(!L) continue; for(const w of C.pieces) if(w.r===r&&w.nm&&!w.lit&&rnd()<.3*amount){ const u=DIR[r.d], a=w.at+.3*(d===r.d?1:-1), s=scr(r.A[0]+u[0]*a-st.sh[0],r.A[1]+u[1]*a-st.sh[1]); const e=pick(L); out.push({m:SH+'Objects/Tapestri/Tapestri '+e[0],s:'Idle',x:s[0]+e[1],y:s[1]+4,h:e[2],cat:'deco',coll:0}); w.lit=2; } }
    /* pillars, pools and pits */
    const spec=(m,x,y,coll,cat)=>out.push({m,s:LHDUND.seq[m.slice(0,-1)]||'Idle',x,y,h:0,cat:cat||'deco',coll:coll??1});
    const column=p=>{ let c=0; if(st.post){ for(const k of [0,2,4,6]){ const v=rot(k,[-.1445,-.1955]), s=scr(p[0]+v[0]-st.sh[0],p[1]+v[1]-st.sh[1]); spec(K+'Wall90/Crnr90 '+st.L[k],...s,1,'wall'); } c=.24; } else if(st.pool==='column'){ let v=[0,0]; const L=[]; for(let k=0;k<8;k++){ L.push(v); const n=rot(k,[-.144*.98,-.243*.98]); v=[v[0]+n[0],v[1]+n[1]]; } const m=[L.reduce((s,q)=>s+q[0],0)/8,L.reduce((s,q)=>s+q[1],0)/8]; L.forEach((q,k)=>{ const s=scr(p[0]+q[0]-m[0]-st.sh[0],p[1]+q[1]-m[1]-st.sh[1]); spec(D+'Walls/Outr45Small/Outr45Small '+st.L[k],...s,1,'wall'); }); c=.34; } else if(st.pillar){ const s=scr(...p), q=st.pillar; spec(q.m+pick([...q.l]),s[0]+(q.x||0),s[1]+(q.y||0)); if(q.f) light(q.f,...s); c=q.r; } return c; };
    if(o.extras!==false && (st.post||st.pillar||st.pool==='column')) for(const r of P.rooms){ if(r.cells.length<4) continue; const I=[]; for(const [i,j] of r.cells) if([[1,0],[0,1],[1,1]].every(([a,b])=>P.at(i+a,j+b)===r.id)) I.push([P.XS[i+1],P.YS[j+1]]); if(!I.length||rnd()>(I.length>1? .75 : .4)) continue; let L=I; if(I.length===1&&r.cells.length>=4&&rnd()<.75){ const dx=.85, dy=.75; L=[[-dx,-dy],[dx,-dy],[-dx,dy],[dx,dy]].map(v=>[I[0][0]+v[0],I[0][1]+v[1]]); }
      for(const p of L){ const Z=quad(p,0,-.3,-.3,.3,.3); if(taken.some(t=>hits(t,Z))||wallAt(...p)<.8) continue; if(!block(quad(p,0,-.18,-.18,.18,.18))) continue; column(p); taken.push(Z); r.pillars=true; } }
    if(o.extras!==false && (st.pool==='curb'||st.pool==='pit')) for(const r of shuffle(P.rooms.filter(r=>r.role!=='in'&&r.cells.length>=2)).slice(0,Math.max(1,Math.round(P.rooms.length*.3)))){ for(let t=0;t<30;t++){ const [i,j]=pick(r.cells), p= t<8? [r.cx,r.cy] : [P.XS[i]+rnd()*(P.XS[i+1]-P.XS[i]),P.YS[j]+rnd()*(P.YS[j+1]-P.YS[j])]; const wd= st.pool==='curb'? 1.74 : 1.2+.4*ri(1,t<14? 4 : 2), hg= st.pool==='curb'? 1.74 : 1.2+.4*ri(0,2);
        const Z=quad(p,0,-wd-.1,-hg-.1,wd+.1,hg+.1), pts=[...Z,[p[0],p[1]-hg],[p[0],p[1]+hg],[p[0]-wd,p[1]],[p[0]+wd,p[1]]]; if(taken.some(t=>hits(t,Z))||pts.some(z=>!ok(...z)||rgn(...z)!==r.id||wallAt(...z)<(st.pool==='curb'? .3 : .42))||wallAt(p[0],p[1]+hg,s=>low(s.d))<.9) continue; if(!block(quad(p,0,-wd+.2,-hg+.2,wd-.2,hg-.2))) continue;
        taken.push(Z); if(st.pool==='curb'){ let v=[0,0]; const L=[]; for(let k=0;k<8;k++){ L.push(v); const n=rot(k,[-.961,-.004]); v=[v[0]+n[0],v[1]+n[1]]; } const m=[L.reduce((s,q)=>s+q[0],0)/8,L.reduce((s,q)=>s+q[1],0)/8]; L.forEach((q,k)=>{ const s=scr(p[0]+q[0]-m[0],p[1]+q[1]-m[1]); spec(O+'Sewer Walls/SGrnd 45 01 '+st.L[k],...s,0); }); C.water.push({p:[p[0]-.02,p[1]+.02],r:1.6}); }
        else { const nx=Math.round((wd-1.2)/.4)+1, ny=Math.round((hg-1.2)/.4)+1; let v=[0,0], k=0; const L=[]; for(let s=0;s<4;s++){ const n=s%2? ny : nx; for(let a=0;a<n;a++){ L.push([M+'Pits/Stairs '+st.L[k],v]); if(a<n-1){ const z=rot(k,[.802,0]); v=[v[0]+z[0],v[1]+z[1]]; } } let z=rot(k,[.73,.133]); v=[v[0]+z[0],v[1]+z[1]]; L.push([M+'Pits/Stairs 45 in '+st.L[k],v]); z=rot(k,[.448,.317]); v=[v[0]+z[0],v[1]+z[1]]; k++; const b=rot(k,[-.072,.133]); v=[v[0]+b[0],v[1]+b[1]]; L.push([M+'Pits/Stairs 45 in '+st.L[k],v]); z=rot(k,[.448,.317]); v=[v[0]+z[0],v[1]+z[1]]; k=(k+1)%8; }
          const xs=L.map(e=>e[1][0]), ys=L.map(e=>e[1][1]), m=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2]; const ring=[]; for(const [n,q0] of L){ const s=scr(p[0]+q0[0]-m[0],p[1]+q0[1]-m[1]); spec(n,...s,0); ring.push([p[0]+(q0[0]-m[0])*.95,p[1]+(q0[1]-m[1])*.95+.03]); } C.pits.push(ring); }
        r.pool=true; break; } }
    if(!amount) return clan;
    /* what each room is for decides which scenes it gets */
    const tags=[...st.tags]; let deck=[]; const deal=()=>{ if(!deck.length) deck=shuffle(tags.slice()); return deck.pop()+(rnd()<.35? pick(tags).replace('s','') : ''); }; let chests=Math.max(2,Math.round(P.rooms.length/3)); const isT=e=>e[3].includes('t');
    const kinds=new Map(), used=new Map(), kindOf=e=>{ let k=kinds.get(e); if(!k){ k=[]; for(let i=0;i<e[5].length;i+=6){ const m=LHDUND.m[e[5][i]]; if(/^Special|Torch|Brick|Rock|Bones|Hay|Dirt|Candle|ribbon|Coffin/.test(m)) continue; const b=m.split('/').pop().replace(/[ \d]*[A-H]?$/,''); if(!k.includes(b)) k.push(b); } kinds.set(e,k); } return k; };
    const hay=new Map(), isHay=e=>{ let h=hay.get(e); if(h===undefined){ h=true; for(let i=0;i<e[5].length;i+=6) if(!/Hay|Ground Rocks/.test(LHDUND.m[e[5][i]])) h=false; hay.set(e,h); } return h; };
    const score=(e,r)=>{ let v=1; for(const k of kindOf(e)) v/=1+(used.get(k)||0)*.45; const hit=r.tags&&[...r.tags].some(t=>e[3].includes(t)); if(hit) v*=5; if(isT(e)) v*= r.role==='treasure'? 9 : r.role==='boss'||r.role==='out'? 3 : chests>0? .5 : 0; const n=uses.get(e)||0; if(n>=(e[6]&&e[6]!=='s'? 1+(P.rooms.length>16) : e[5].length<=6? (/[tm]/.test(e[3])? 3 : 9) : 3)) return 0; v/=(1+n*3); if(e[5].length<=6) v*=.55; if(st.xtra&&isHay(e)) v*=.3; if(e[6]) v*= r.tags&&r.tags.includes(e[6])? (e[6]==='s'? .7 : 1) : e[6]==='s'? .05 : .02; return v; };
    onDrop=e=>{ for(const k of kindOf(e)) used.set(k,(used.get(k)||0)+1); };
    for(const r of P.regs) r.tags= r.type==='hall'? 'rl' : r.type==='cell'? 'xrs' : r.role==='treasure'? 't' : r.role==='boss'? tags[0]+'ml' : deal();
    if(land.length) for(const r of [P.boss,P.to,...shuffle(P.rooms.slice()).slice(0,o.complex==='simple'?0:2)]) if(r&&r.role!=='in'&&!r.land&&land.length&&!r.pool){ const e=land[0]; for(let t=0;t<26;t++){ const a=t? 1.6 : 0, p=[r.cx+(rnd()-.5)*a*2,r.cy+(rnd()-.5)*a*2]; if(place(e,p,-1,r)){ r.land=true; land.shift(); break; } } }
    if(!st.organic) for(const r of shuffle(runs.slice())) for(const [d,id] of st.one||r.L<0? [[r.d,r.R]] : [[r.d,r.R],[mod8(r.d+4),r.L]]){ if(id<0) continue; const L=wallG(d); if(!L.length) continue; const len=r.len-r.t[0]-r.t[1], n=Math.round(len/2.3*amount*(low(d)? (st.rim? 0 : .4) : 1)+rnd()*.7-.2), u=DIR[r.d], nn=rot(d,[0,.4]); let made=0;
        for(let t=0;t<n*7&&made<n;t++){ const s=r.t[0]*.5+rnd()*(r.len-(r.t[0]+r.t[1])*.5), p=[r.A[0]+u[0]*s,r.A[1]+u[1]*s], k=rgn(p[0]+nn[0],p[1]+nn[1]); if(k<0) continue; const reg=P.regs[k]; if(reg.type==='hall'&&rnd()<.55){ made+=.5; continue; } const e=weigh(L,e=>score(e,reg)); if(!e) continue; if(r.holes.some(z=>s+e[1][2]>z[0]-.25&&s+e[1][0]<z[1]+.25)) continue; if(place(e,p,d,reg)){ made++; if(isT(e)) chests--; } } }
    else { const E=edge.filter((_,i)=>i%3===0), n=Math.round(edge.reduce((s,e)=>s+e.l,0)/360*amount); let made=0; for(let t=0;t<n*8&&made<n;t++){ const e0=pick(E), ang=Math.atan2(...(()=>{ const a=un(...e0.p), b=un(e0.p[0]+e0.t[0]*50,e0.p[1]+e0.t[1]*50); return [b[1]-a[1],b[0]-a[0]]; })()), d=mod8(Math.round(ang/(Math.PI/4))); if(low(d)&&rnd()<.6) continue; const p=un(...e0.p), reg=P.regs[Math.max(0,rgn(...p))], L=[...wallG(d),...wallG(mod8(d+1)),...wallG(mod8(d+7))]; if(!L.length) continue; const e=weigh(L,e=>score(e,reg)); if(e&&place(e,p,d,reg)){ made++; if(isT(e)) chests--; } }
      if(st.stalag) for(let t=0,k=0;t<n*6&&k<n*1.3;t++){ const e0=pick(edge), nx=-e0.t[1], ny=e0.t[0], z=18+rnd()*46, x=e0.p[0]+nx*z, y=e0.p[1]+ny*z; if(ny<-.35&&rnd()<.75) continue; const p=un(x,y), Z=quad(p,0,-.3,-.25,.3,.25); if(!C.floor(x,y)||taken.some(t=>hits(t,Z))||!block(quad(p,0,-.18,-.14,.18,.14))) continue; taken.push(Z); out.push({m:pick(st.stalag),s:'Idle',x,y,h:0,cat:'deco',coll:1}); k++; } }
    for(const r of P.regs){ if(r.type==='hall'&&!st.organic&&rnd()<.6) continue; const n=Math.round(r.area/(st.organic? 7.5 : 8.5)*amount*(r.type==='cell'? .8 : r.role==='in'? .6 : 1)*(r.type==='hall'? .4 : 1)+rnd()*.8-.2); let made=0;
      for(let t=0;t<n*12&&made<n;t++){ const e=weigh(freeG,e=>score(e,r)); if(!e) break; const [i,j]=pick(r.cells), p= t===0&&!r.pillars&&!r.land? [r.cx,r.cy] : [P.XS[i]+rnd()*(P.XS[i+1]-P.XS[i]),P.YS[j]+rnd()*(P.YS[j+1]-P.YS[j])]; if(place(e,p,-1,r)){ made++; if(isT(e)) chests--; } } }
    return clan;
  }

  /* ============================================================ 6. everything together */
  function build(o){
    o={...DEF,...o}; const st=STYLES[o.style]||STYLES.brick, key=STYLES[o.style]? o.style : 'brick', R=k=>tools(rng((o.seed*2654435761+k*7919)>>>0)), P=layout(st,o,R(1)), scr=P.scr, un=P.un, W=[], out=[], taken=[], lights=[], water=[], pits=[];
    let loops, segs=[], runs=[], cv=null, ways, notes=[], edge=null, sl;
    if(st.organic){ cv=cave(st,P,R(2),out); sl=cv.loops; loops=sl.map(L=>L.map(p=>un(...p))); edge=cv.edge; for(const L of loops) for(let i=0;i<L.length;i+=2){ const a=L[i], b=L[(i+2)%L.length], d=mod8(Math.round(Math.atan2(b[1]-a[1],b[0]-a[0])/(Math.PI/4))); segs.push({a,b,d}); } ways=cv.ways.map(w=>({name:w.name,exit:w.p,s:w.s,w:1.2})); for(const w of cv.ways) if(w.p){ const p=un(w.arch[0],w.arch[1]); taken.push(quad(p,0,-.75,-1.4,.75,1.6)); } }
    else { const Rw=R(2), Wl=walls(st,P,o,Rw), dn=doors(st,key,P,Wl,o,R(3),out,taken); runs=Wl.runs; W.push(...Wl.pieces); for(const r of runs) fill(st,r,Rw,W); loops=Wl.loops; sl=loops.map(L=>L.map(p=>scr(...p))); notes=dn.notes;
      if(st.post) for(const v of Wl.posts.values()) for(const k of [0,2,4,6]){ const c=rot(k,[-.1445,-.1955]); W.push({m:K+'Wall90/Crnr90 '+st.L[k],s:'Idle',p:[v[0]+c[0]-st.sh[0],v[1]+c[1]-st.sh[1]],kind:'post'}); }
      segs=runs.map(r=>({a:r.A,b:r.B,d:r.d,r,len:r.len})); if(!st.one) for(const r of runs) if(r.L>=0) segs.push({a:r.B,b:r.A,d:mod8(r.d+4),r:{holes:r.holes.map(([x,y])=>[r.len-y,r.len-x])},len:r.len});
      ways=dn.ways.map(w=>({name:w.name,exit:w.p&&scr(...w.p),s:scr(...w.stand),d:w.d,w:w.w,hatch:w.hatch,reg:w.name==='in'? P.from : P.to})); }
    // size of the drawing
    const xs=[], ys=[]; for(const L of sl) for(const p of L){ xs.push(p[0]); ys.push(p[1]); } const x0=Math.min(...xs)-300, y0=Math.min(...ys)-(out.some(b=>/NLS/.test(b.m))? 500 : 380), w=Math.ceil((Math.max(...xs)+300-x0)/64)*64, h=Math.ceil((Math.max(...ys)+(st.organic? 300 : 190)-y0)/64)*64;
    const lakes=[], stats={}, start=ways[0].s, clan=decorate(st,key,o,R(4),{P,loops,segs,scr,un,taken,out,lights,start,runs,edge,pieces:W,water,pits,floor:cv&&cv.floor,box:[x0,y0,x0+w,y0+h],ways,lakes,stats,dark:notes.filter(n=>n.kind!=='gap').map(n=>n.p)});
    const all=[...W.map(p=>{ const s=scr(...p.p); return {m:p.m,s:p.s,x:s[0],y:s[1],h:0,cat:'wall',coll:1}; }),...out]; for(const b of all){ b.x-=x0; b.y-=y0; }
    /* ground: one selector value every 64 px, in soft patches, a different one for each room; outside, black with a clean edge */
    const G=R(5), N=noise(G.rnd), cols=Math.floor(w/64)+1, rows=Math.floor(h/64)+1, black=st.black??0, hx=v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0'), rows1=[], rowsL=[], tone=P.regs.map(r=>r.type==='hall'? G.pick(st.hall) : r.type==='cell'? G.pick(st.cell||st.hall) : G.pick(st.tones)); if(st.organic) tone.fill(0); const calm=G.pick(st.tones);
    for(const L of lakes){ L[0]-=x0; L[1]-=y0; }
    const rgn=(x,y)=>cellAt(P,x,y);
    for(let r=0;r<rows;r++){ let a='', b=''; for(let c=0;c<cols;c++){ const X=c*64, Y=r*64, p=un(X+x0,Y+y0); let v=black, near=st.organic? cv.floor(X+x0,Y+y0) : inside(loops,...p), id=-1;
        if(st.organic){ if(!near) near=[[60,0],[-60,0],[0,60],[0,-60],[45,45],[-45,45],[45,-45],[-45,-45]].some(d=>cv.floor(X+x0+d[0],Y+y0+d[1])); if(near){ v=calm+N(c/5,r/4)*st.amp*2.2+N(c/2.2+50,r/2+30)*st.amp*.8; v=Math.max(st.clamp[0],Math.min(st.clamp[1],v)); for(const L of lakes){ const d=Math.hypot(X-L[0],(Y-L[1])*1.35)+N(c/2+9,r/2+70)*60; if(d<L[2]+90){ const t=Math.max(0,Math.min(1,(L[2]+90-d)/90)); v=v*(1-t)+L[3]*t; } } } }
        else { const wob=st.one? [N(c/2.3+200,r/2.3)*.75,N(c/2.3,r/2.3+200)*.75] : [0,0]; id=near? rgn(p[0]+wob[0],p[1]+wob[1]) : -1; if(near&&id<0) id=rgn(...p); if(id<0) for(const d of [[70,0],[-70,0],[0,70],[0,-70],[50,50],[-50,50],[50,-50],[-50,-50]]){ const q=un(X+x0+d[0],Y+y0+d[1]); if(inside(loops,...q)){ id=rgn(...q); if(id>=0) break; } } if(id>=0){ const n=N(c/4,r/4)*1.5, z=Math.sign(n)*Math.max(0,Math.abs(n)-.25); let tn=tone[id]; if(st.soft){ let s=tn*2, k=2; for(let a=0;a<16;a++){ const g=a*Math.PI/8, l=a%2? 95 : 185, q=un(X+x0+Math.cos(g)*l,Y+y0+Math.sin(g)*l*.8); if(!inside(loops,...q)) continue; const i=rgn(...q); if(i>=0){ s+=tone[i]; k++; } } tn=s/k; } v=tn+z*st.amp; const N0=st.tex.length, sl0=256/N0; v=Math.max(st.black!=null? 0 : sl0*2+1,Math.min(st.black!=null? sl0*(N0-1)-2 : 255,v)); } }
        a+=hx(v); let l=0; if(o.fire!==false&&o.lights!==false&&v!==black) for(const L of lights){ const d=Math.hypot(X+x0-L[0],(Y+y0-L[1])*1.35)/(270*L[2]); if(d<1) l+=(1-d)*(1-d)*L[2]; } l=Math.min(1.25,l); b+=hx(128+l*14)+hx(128+l*52)+hx(128+l*84); } rows1.push(['Elevations Row '+r,a]); rowsL.push(['Light Overlay Row '+r,b]); }
    const root={type:'CLayerSaveData', f:[['Width',''+w],['Height',''+h],['Plasma Ground',{type:'CPlasmaTileMap', f:[...st.tex.map((t,i)=>['Texture '+i,t]),['Blending',''+st.bl],...rows1,...rowsL]}]]};
    /* polygons: water and floor of the pits, and one black sheet over everything that is not floor (its edges are joined to the frame, so it is a single polygon) */
    const poly=(pts,type,tx,an)=>({type:'CRenderablePolygon',f:[['Polygon',pts.map(p=>(p[0]-x0).toFixed(1)+','+(p[1]-y0).toFixed(1)).join(',')],['Render Type',type],['Static Texture',tx||'14 Black'],['Animated Texture',an||'!None'],['On Ground','1'],['Visible','1']]}), polys=[];
    for(const e of water){ const L=[]; for(let k=0;k<28;k++){ const a=k/28*Math.PI*2; L.push(scr(e.p[0]+Math.cos(a)*e.r,e.p[1]+Math.sin(a)*e.r)); } polys.push(poly(L,'Textured','Sewage Water Static')); }
    for(const L of pits) polys.push(poly(L.map(p=>scr(...p)),'Textured',G.pick(['Mountain/Red Brick 01','Mountain/Red Brick 03','Mountain/Sand 04'])));
    { const F=[[x0-8,y0-8],[x0+w+8,y0-8],[x0+w+8,y0+h+8],[x0-8,y0+h+8],[x0-8,y0-8]], L=[...F]; for(const q of sl) L.push(...q,q[0],F[0]); polys.push(poly(L,'Black')); if(st.rim){ const up=p=>[p[0],p[1]-st.rim], U=[...F]; for(const q of sl) U.push(...q.map(up),up(q[0]),F[0]); polys.push(poly(U,'Black')); } }
    return {w,h,objs:all,root,polys,plan:P,loops:sl.map(L=>L.map(p=>[p[0]-x0,p[1]-y0])),segs:segs.filter(s=>s.r).map(s=>({a:scr(...s.a).map((v,i)=>v-(i?y0:x0)),b:scr(...s.b).map((v,i)=>v-(i?y0:x0)),holes:s.r.holes,len:s.len,in:s.r.L>=0||s.r.L===undefined,bars:!!s.r.bars})),notes:notes.map(n=>{ const s=scr(...n.p); return {kind:n.kind,x:s[0]-x0,y:s[1]-y0}; }),
      ways:ways.map(v=>({name:v.name,exit:v.exit&&[v.exit[0]-x0,v.exit[1]-y0],s:[v.s[0]-x0,v.s[1]-y0],d:v.d,w:v.w})),style:st,key,clan,lakes,off:[x0,y0],o,stats:{cells:stats.cells,reached:stats.reached,end:stats.end()}};
  }
  const CATS={wall:['Paredes','Walls'],door:['Puertas, arcos y escaleras','Doors, arches and stairs'],light:['Antorchas','Torches'],deco:['Decoración','Decoration'],fx:['Fuego','Fire']};
  function make(o){
    if(!state.files.size || ![...state.files.keys()].some(k=>/\.mdl16$/i.test(k))){ toast(T('⚠ Carga antes la carpeta Data de Lionheart','⚠ Load Lionheart\'s Data folder first'),true); return null; }
    const B=build(o), name=T(B.style.es,B.style.en)+' · '+o.seed, R=zaxRepStart(name), map=newMap(Math.ceil(B.w/TILE),Math.ceil(B.h/TILE)); const [In,Out]=B.ways, r1=v=>Math.round(v);
    map.pxW=B.w; map.pxH=B.h; map.source={name, path:name, kind:'zax'}; map.lhSpawns=[{name:'Start Here',x:r1(In.s[0]),y:r1(In.s[1])}]; if(Out) map.lhSpawns.push({name:'From Exit',x:r1(Out.s[0]),y:r1(Out.s[1])}); map.lhDungeon={...B.o,rooms:B.plan.rooms.length};
    map.lhPolys=[In,Out].filter(v=>v&&v.exit).map((v,i)=>{ const [x,y]=v.exit, q=v.w>2? 120 : 78; return {name:i||v.name==='out'? 'transition poly to next level' : 'transition poly to entrance', coll:false, vis:true, pts:[x-q,y-34,x+q,y-46,x+q+4,y+34,x-q+4,y+46].map(r1)}; });
    const gid={}; for(const k in CATS) if(B.objs.some(b=>b.cat===k)){ gid[k]=map.nextGroupId++; map.groups.push({id:gid[k],name:T(...CATS[k]),collapsed:true,visible:true}); }
    let miss=0;
    B.objs.forEach((b,i)=>{ const fx=/^Special Effects/.test(b.m), path=resolveKey(zaxModelKey(fx? b.m : 'Environments/'+b.m)); if(!state.files.has(path)){ miss++; return; }
      map.objects.push({id:map.nextId++, path, x:Math.round(b.x)-64, y:Math.round(b.y-b.h)-64, w:128, h:128, ax:b.x, ay:b.y, anchored:false, visible:true, groupId:gid[b.cat], flipH:false, flipV:false, cat:fx? 'fx' : 'env', seq:b.s, rh:b.h, zi:i, sortY:b.y, ground:false, coll:!!b.coll, door:b.cat==='door'&&b.s==='Closed'}); });
    R.w=B.w; R.h=B.h; R.objects=map.objects.length; R.polys=B.polys.length;
    const G=LHG.fromZax(B.root,{texKey:n=>resolveKey(zaxTexKey(n)), name:t('z_o_ground').split(' (')[0]});
    if(G){ G.id=map.nextTerrId++; G._rendered=null; for(const p of B.polys){ const q=LHG.polyFromPart(p,n=>resolveKey(zaxTexKey(n)),zaxAnimKey); if(q) G.polys.push(q); } map.terrainLayers.push(G); map.activeTerr=G.id; }
    for(const L of state.map.terrainLayers) if(L.kind==='lhground') TV.dropLayer(L);
    state.map=map; state.undo.length=0; state.redo.length=0; deselect(); $('empty').style.display='none';
    if(G) renderTerrLayer(G); compositeTerrain(); renderTerrList(); fitView(); renderObjList(); markDirty(); renderMinimap(); updateStatus();
    return anchorZaxObjects().then(()=>{ if(state.map!==map) return map; R.done=true;
      toast(miss? T(`⚠ Mazmorra creada, pero faltan ${miss} piezas en la carpeta Data`,`⚠ Dungeon made, but ${miss} pieces are missing from the Data folder`) : T(`🎲 Mazmorra lista · ${B.plan.rooms.length} salas · semilla ${o.seed}`,`🎲 Dungeon ready · ${B.plan.rooms.length} rooms · seed ${o.seed}`), !!miss); return map; });
  }

  /* ============================================================ window */
  const DEF={style:'brick', size:'m', shape:'mix', complex:'normal', decor:'normal', doors:true, extras:true, lights:true, fire:true, seed:1};
  function opts(){ let s={}; try{ s=JSON.parse(localStorage.getItem('gf.lhdun')||'{}')||{}; }catch(_e){} const o={...DEF,...s}; if(!STYLES[o.style]) o.style=DEF.style; if(!SIZES[o.size]) o.size=DEF.size; if(!['rooms','mix','maze'].includes(o.shape)) o.shape=DEF.shape; return o; }
  /* a small picture of each style, drawn with the user's own pieces */
  const pics=new Map();
  async function picture(key,cv){
    if(!pics.has(key)){ const st=STYLES[key], c=document.createElement('canvas'); c.width=300; c.height=168; const x=c.getContext('2d'), B=[], R=tools(rng(11)), scr=(a,b)=>[a*st.P[0][0]+b*st.P[1][0],a*st.P[0][1]+b*st.P[1][1]];
      if(st.organic){ for(let i=0;i<9;i++) B.push([st.rock[(i*5)%st.rock.length],'Idle',-300+i*74,(i%2)*14-34,0]); for(let i=0;i<3;i++) B.push([st.stalag[i*2],'Idle',-210+i*190,16,0]); }
      else { const W=[]; fill(st,{d:0,A:[-2,0],B:[2,0],len:4*(st.flex?1:st.u),t:[0,0],holes:[]},R,W); for(const p of W){ const s=scr(...p.p); B.push([p.m,p.s,s[0],s[1],0]); } const t=st.torch&&st.torch[0], w=W[Math.floor(W.length/2)-(W.length>3?1:0)]; if(t&&w){ const s=scr(...w.p); B.push([t.m,t.s,s[0],s[1],0]); if(t.f) B.push([t.f[0],'Idle',s[0]+t.f[1],s[1]+t.f[2],t.f[3]]); } }
      const G=(LHDUND.g[key]||[]).filter(e=>e[0]===(st.organic?-1:0)&&!e[4]&&e[5].length>=(st.organic?18:12)&&e[1][2]-e[1][0]<2.4).sort((a,b)=>b[5].length-a[5].length)[key==='shrine'? 3 : 0]; if(G) for(let i=0;i<G[5].length;i+=6){ const f=G[5]; B.push([LHDUND.m[f[i]],LHDUND.q[f[i+1]],f[i+2]+40,f[i+3]+(st.organic? 74 : 0),f[i+4]]); }
      const L=[]; for(const [m,s,X,Y,h] of B){ const k=resolveKey(zaxModelKey(/^Special/.test(m)? m : 'Environments/'+m)); if(!state.files.has(k)) continue; try{ await ensureMdl(k); }catch(_e){ continue; } const e=mdlSprite(k,s), q=mdlMergedCanvas(k,s); if(!e||!q) continue; const g=e.seq&&e.seq.onGround; L.push([q,X+(e.main.posX||0)-(q._ax||0),Y-h+(e.main.posY||0)-(q._ay||0),g? -1e6+Y : Y+((mdlData.get(k)||{}).sortY||0)+(e.seq&&e.seq.sortY||0)]); }
      x.fillStyle='#14171c'; x.fillRect(0,0,300,168); x.translate(150,st.organic? 104 : 112); x.scale(.52,.52); x.filter='brightness(1.7)'; for(const q of L.sort((a,b)=>a[3]-b[3])) x.drawImage(q[0],q[1],q[2]); pics.set(key,c); }
    cv.getContext('2d').drawImage(pics.get(key),0,0,cv.width,cv.height);
  }
  const COL={in:'#4f8a5a',out:'#a5583e',boss:'#8a4a78',treasure:'#a8893c',hall:'#2f3338',cell:'#4a4038',room:'#4b5058'};
  function preview(c,B){
    const x=c.getContext('2d'), sc=Math.min((c.width-24)/B.w,(c.height-16)/B.h), P=B.plan, [x0,y0]=B.off; x.setTransform(1,0,0,1,0,0); x.fillStyle='#0b0d10'; x.fillRect(0,0,c.width,c.height); x.translate((c.width-B.w*sc)/2,(c.height-B.h*sc)/2); x.scale(sc,sc);
    const path=()=>{ x.beginPath(); for(const L of B.loops){ L.forEach((p,i)=>i? x.lineTo(p[0],p[1]) : x.moveTo(p[0],p[1])); x.closePath(); } };
    x.save(); path(); x.clip('evenodd'); for(const r of P.regs){ x.fillStyle=COL[r.role]||COL[r.type]; for(const [i,j] of r.cells){ x.beginPath(); [[i,j],[i+1,j],[i+1,j+1],[i,j+1]].forEach(([a,b],k)=>{ const s=P.scr(P.XS[a],P.YS[b]); k? x.lineTo(s[0]-x0,s[1]-y0) : x.moveTo(s[0]-x0,s[1]-y0); }); x.closePath(); x.fill(); x.lineWidth=2; x.strokeStyle=x.fillStyle; x.stroke(); } if(B.style.organic&&r.type==='hall') continue; }
    if(B.style.organic){ x.fillStyle='#4b5058'; x.globalCompositeOperation='destination-over'; x.fillRect(0,0,B.w,B.h); x.globalCompositeOperation='source-over'; for(const l of B.lakes){ x.fillStyle='#2f5a66'; x.beginPath(); x.ellipse(l[0],l[1],l[2],l[2]*.72,0,0,7); x.fill(); } }
    x.restore(); x.strokeStyle='#d0ab63'; x.lineWidth=2/sc; path(); x.stroke();
    x.lineWidth=1.6/sc; for(const s of B.segs) if(s.in){ x.strokeStyle=s.bars? '#8f98a1' : '#d0ab63'; let a=0; const at=t=>[s.a[0]+(s.b[0]-s.a[0])*t/s.len,s.a[1]+(s.b[1]-s.a[1])*t/s.len]; x.beginPath(); for(const h of [...s.holes,[s.len,s.len]]){ x.moveTo(...at(a)); x.lineTo(...at(h[0])); a=h[1]; } x.stroke(); }
    x.fillStyle='#e9d8a8'; const n=3.2/sc; for(const b of B.objs) if(b.cat==='deco'&&b.coll){ x.globalAlpha=.35; x.fillRect(b.x-n/3,b.y-n/3,n*.7,n*.7); } x.globalAlpha=1;
    for(const d of B.notes) if(d.kind!=='gap'){ x.fillStyle= d.kind==='secret'? '#b98be0' : d.kind==='exit'? '#ffffff' : '#e0a94e'; x.fillRect(d.x-n,d.y-n,n*2,n*2); }
    B.ways.forEach((w,i)=>{ x.fillStyle=i? '#ff8b61' : '#7be08c'; x.beginPath(); x.arc(w.s[0],w.s[1],6/sc,0,7); x.fill(); });
    x.setTransform(1,0,0,1,0,0);
  }
  function dialog(){
    const o=opts(); o.seed=1+Math.floor(Math.random()*999999); const has=state.files.size&&[...state.files.keys()].some(k=>/\.mdl16$/i.test(k));
    const row=(k,lbl,L)=>`<div class="lhd-row"><span>${lbl}</span><div>${L.map(([v,l,tip])=>`<button class="iex-btn lhd-o ${o[k]===v?'on':''}" data-k="${k}" data-v="${v}"${tip?` title="${tip}"`:''}>${l}</button>`).join('')}</div></div>`;
    const chk=(k,l,tip)=>`<label class="lhd-c" title="${tip}"><input type="checkbox" data-c="${k}" ${o[k]!==false?'checked':''}> ${l}</label>`;
    const box=mdlModal('🎲 '+T('Mazmorra aleatoria (Lionheart)','Random dungeon (Lionheart)'),
      `<div class="lhd"><div class="lhd-styles">${Object.entries(STYLES).map(([k,s])=>`<button class="lhd-s ${o.style===k?'on':''}" data-s="${k}"><canvas width="300" height="168"></canvas><span>${T(s.es,s.en)}</span></button>`).join('')}</div>
      <div class="lhd-main"><div class="lhd-opts">`
      +row('size',T('Tamaño','Size'),[['s',T('Pequeña','Small')],['m',T('Mediana','Medium')],['l',T('Grande','Large')],['xl',T('Enorme','Huge')]])
      +row('shape',T('Trazado','Layout'),[['rooms',T('Salas grandes','Big rooms')],['mix',T('Mezcla','Mixed')],['maze',T('Laberinto','Maze')]])
      +row('complex',T('Complejidad','Complexity'),[['simple',T('Sencilla','Simple'),T('Salas rectangulares y un solo camino','Rectangular rooms and a single way')],['normal','Normal',T('Salas de varias formas y algún atajo','Rooms of several shapes and some shortcuts')],['complex',T('Compleja','Complex'),T('Salas en L, T, cruz y anillo, y muchos caminos que se cruzan','L, T, cross and ring rooms, and many ways that meet')]])
      +row('decor',T('Decoración','Decoration'),[['none',T('Ninguna','None')],['few',T('Poca','Little')],['normal','Normal'],['lots',T('Mucha','A lot')]])
      +`<div class="lhd-row"><span>${T('Incluir','Include')}</span><div>${chk('doors',T('Puertas','Doors'),T('Puertas, arcos y puertas secretas entre salas','Doors, arches and secret doors between rooms'))}${chk('extras',T('Columnas, pozas y agua','Pillars, pools and water'),T('Columnas, pozas, fosos con escalones y lagos, según el estilo','Pillars, pools, stepped pits and lakes, depending on the style'))}${chk('lights',T('Antorchas','Torches'),T('Antorchas en las paredes','Torches on the walls'))}${chk('fire',T('Fuego y resplandor','Fire and glow'),T('Llamas animadas y luz cálida en el suelo','Animated flames and warm light on the floor'))}</div></div>
      <div class="lhd-row"><span>${T('Semilla','Seed')}</span><div><input id="lhdSeed" type="number" min="1" max="999999" value="${o.seed}"> <button class="iex-btn" id="lhdDice" title="${T('Otra mazmorra','Another dungeon')}">🎲 ${T('Otra','Another')}</button></div></div>
      <small class="lhd-n">${T('Con el mismo número y las mismas opciones sale siempre la misma mazmorra.','The same number and options always give the same dungeon.')}</small>
      </div><div class="lhd-pv"><canvas id="lhdPrev" width="1040" height="660"></canvas><div class="lhd-k" id="lhdKey"></div></div></div>
      <div class="lhd-end"><small>${T('Sustituye al mapa abierto: guárdalo antes si lo necesitas.','It replaces the open map: save it first if you need it.')}</small><button class="iex-btn big" id="lhdGo">🎲 ${T('Crear mazmorra','Make dungeon')}</button></div></div>`);
    const S=box.querySelector('#lhdSeed'), val=()=>({...o, seed:Math.max(1,Math.min(999999,Math.round(+S.value)||1))}), save=()=>{ try{ const {seed,...s}=o; localStorage.setItem('gf.lhdun',JSON.stringify(s)); }catch(_e){} };
    const dot=(c,l)=>`<span><i style="background:${c}"></i>${l}</span>`; let tm=0;
    const prev=()=>{ clearTimeout(tm); tm=setTimeout(()=>{ if(!box.isConnected) return; const B=build(val()); preview(box.querySelector('#lhdPrev'),B); const d=B.notes.filter(n=>n.kind==='door'||n.kind==='secret'||n.kind==='arch').length;
      box.querySelector('#lhdKey').innerHTML=dot(COL.in,T('Entrada','Way in'))+dot(COL.out,T('Salida','Way out'))+(B.plan.rooms.some(r=>r.role==='boss')? dot(COL.boss,T('Sala principal','Main room')) : '')+(B.plan.rooms.some(r=>r.role==='treasure')? dot(COL.treasure,T('Tesoro','Treasure')) : '')+`<b>${B.plan.rooms.length} ${T('salas','rooms')}${d? ` · ${d} ${T('puertas y arcos','doors and arches')}` : ''} · ${B.objs.length} ${T('piezas','pieces')} · ${B.w}×${B.h} px</b>`; },30); };
    box.querySelectorAll('.lhd-o').forEach(b=>b.onclick=()=>{ o[b.dataset.k]=b.dataset.v; box.querySelectorAll(`.lhd-o[data-k="${b.dataset.k}"]`).forEach(q=>q.classList.toggle('on',q===b)); save(); prev(); });
    box.querySelectorAll('[data-c]').forEach(b=>b.onchange=()=>{ o[b.dataset.c]=b.checked; save(); prev(); });
    box.querySelectorAll('.lhd-s').forEach(b=>b.onclick=()=>{ o.style=b.dataset.s; box.querySelectorAll('.lhd-s').forEach(q=>q.classList.toggle('on',q===b)); save(); prev(); });
    S.oninput=prev; box.querySelector('#lhdDice').onclick=()=>{ S.value=1+Math.floor(Math.random()*999999); prev(); };
    box.querySelector('#lhdGo').onclick=()=>{ $('mdlToolModal').classList.remove('show'); make(val()); };
    prev(); if(has) (async()=>{ for(const b of box.querySelectorAll('.lhd-s')){ if(!box.isConnected) return; try{ await picture(b.dataset.s,b.querySelector('canvas')); }catch(e){ console.warn('[lhdun]',e); } } })();
  }
  return {dialog, make, build, STYLES, layout, preview};
})();
if(typeof window!=='undefined') window.LHDUN=LHDUN;
