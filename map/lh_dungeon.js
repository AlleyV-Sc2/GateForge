"use strict";
/* ============================================================ 🎲 RANDOM DUNGEONS WITH LIONHEART'S PIECES (v13.5)
   Lionheart's walls are a kit: every straight wall and every corner exists turned to 8 directions, and in the original
   maps they are joined always at the same distances. Those distances were measured on all 200 .zax maps (turning the 8
   directions onto one, hundreds of joints fall on the same point within 0.03 of a wall's length). With them any closed
   outline made of 45° steps can be walled exactly, so a dungeon is:
     plan (rooms + corridors on a grid) → outline of the floor → corners cut at random → wall pieces → floor, torches
     and decoration placed the way the original maps do.
   Units: «plan» = 1 is one straight wall; axis x runs along vA on the screen and axis y along vG. Directions 0..7 go
   clockwise in 45° steps from +x; the outline is walked with the floor on the right.
   The result is a normal Lionheart map (loose objects + its ground): everything can be moved, deleted, exported. */
const LHDUN=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const C45=Math.SQRT1_2, DIR=[[1,0],[C45,C45],[0,1],[-C45,C45],[-1,0],[-C45,-C45],[0,-1],[C45,-C45]];
  const rot=(k,[x,y])=>{ const [c,s]=DIR[((k%8)+8)%8]; return [c*x-s*y, s*x+c*y]; };
  /* corner: t = turn in 45° steps (+ = the floor's own corner, − = a corner of rock into the floor) · k = direction of
     the piece from the direction we come with · v = where the two walls meet, seen from the piece's position · a, b =
     how much of the wall before / after the corner the piece already covers */
  const O='Outpost/Dwarf Region/', V='Crypt Of Vika/';
  const THEMES={
    brick:{ es:'Alcantarillas y mazmorra de ladrillo', en:'Brick sewers and dungeon', order:'AHGFEDCB', vA:[162.5,-9.6], vG:[13.8,114], unit:0.995,
      wall:O+'Brick Walls/Wall 01 ', c0:[0,0],
      corner:{ '1':{m:O+'Brick Wall 45 inner/45 Inner ', k:0, v:[0.041,0.027], a:0.1625, b:0.263}, '-1':{m:O+'Brick Wall 45 outer/45 Outer ', k:0, v:[0.06,0.147], a:0.2735, b:0.3635} },
      square:{in:0.301, out:0.4504}, cut:{in:[1.004,1.71], out:[1.154]},
      tex:['14 Black','14 Black',...['01','02','03','04','05','06','05','04','03','02','01','07','08','09','10','11'].map(n=>'Outpost/'+n+' Dungeon Floor')], blending:0.75, sel:[170,48,28],
      torch:{0:[O+'Brick Walls/Wall light A','Light'],1:[O+'Brick Walls/Wall light H','Light'],7:[O+'Brick Walls/Wall light B','Light']},
      onWall:{0:[[O+'Misc Pieces/Hanging Skel 01 A',-60,0],[O+'Misc Pieces/Cuffs 01 A',-70,24],[O+'Misc Pieces/Hanging Skel 01 A',54,-3]], 7:[[O+'Misc Pieces/Hanging Skel 02 A',27,-18],[O+'Misc Pieces/Hanging Skel 02 A',-4,13],[O+'Misc Pieces/Cuffs 02 A',46,-32]], 1:[[O+'Misc Pieces/Cuffs 03 A',4,18]]},
      chest:{0:['Outpost/Generic/Chests/Chest 01 A','Closed',7,20], 1:['Outpost/Generic/Chests/Chest 01 C','Closed',-6,34]},
      big:[], small:['Broken Walls/Bricks 02 A','Broken Walls/Bricks 02 B','Broken Walls/Bricks 02 C','Broken Walls/Bricks 01 B','Broken Walls/Bricks 01 C','Misc Pieces/Ground Rocks 02 A','Misc Pieces/Ground Rocks 02 B','Misc Pieces/Ground Rocks 02 C','Misc Pieces/Bones 01 A','Misc Pieces/Bones 01 B','Misc Pieces/Bones 01 C','Misc Pieces/Bones 02 A','Misc Pieces/Bones 02 B','Misc Pieces/Bones 02 C'].map(n=>[O+n,'Idle']) },
    crypt:{ es:'Criptas', en:'Crypts', order:'ABCDEFGH', vA:[136,-55], vG:[75.5,92.5], unit:0.997,
      wall:V+'Walls/Straight Wall/StraightWall ', c0:[0.031,0],
      corner:{ '2':{m:V+'Walls/InrOutrCrnr/InrOutrCrnr ', k:4, v:[-0.235,-0.005], a:1, b:1}, '-2':{m:V+'Walls/InrOutrCrnr/InrOutrCrnr ', k:-2, v:[-0.235,-0.005], a:1, b:1},
               '1':{m:V+'Walls/FortyFiveCrnr/FrtyFveCrnr ', k:4, v:[-0.159,0.165], a:1, b:1}, '-1':{m:V+'Walls/FortyFiveCrnr/FrtyFveCrnr ', k:-1, v:[-0.159,0.165], a:1, b:1} },
      square:null, cut:{in:[2], out:[2]},
      tex:['14 Black','14 Black','VykaCrypt/Brown Dirt','VykaCrypt/Dark StoneGrnd','VykaCrypt/Floor1Sparse','VykaCrypt/Floor1','VykaCrypt/Floor1','VykaCrypt/MossyStoneGrnd','VykaCrypt/Floor1 darker'], blending:0.9, sel:[165,60,0],
      torch:{0:[V+'Walls/Straight Wall/StrtWallTorch A','Idle'],1:[V+'Walls/Straight Wall/StrtWallTorch B','Idle'],2:[V+'Walls/Straight Wall/StrtWallTorch C','Idle Torch'],7:[V+'Walls/Straight Wall/StrtWallTorch H','Idle Torch']},
      onWall:{}, chest:{2:[V+'Chests/Chest2','Closed',-72,53]},
      big:[...'ABCDEFGH'].map(l=>[V+'Misc/Coffins/Opening Coffins/Coff '+l,'Closed']),
      small:[[V+'Misc/VaseLamp/Vase2','Idle'],[V+'Misc/VaseLamp/Vase2','Idle'],[V+'Misc/VaseLamp/Vase1','Idle'],[V+'Misc/Dirt/DirtPile3','Idle'],[V+'Misc/Dirt/DirtPile4','Idle'],[V+'Misc/Dirt/DirtPile2','Idle'],[O+'Misc Pieces/Bones 01 B','Idle'],[O+'Misc Pieces/Bones 01 C','Idle']] },
  };
  const CELL=3;                                                       // a corridor is 3 walls wide
  const SIZES={s:[8,6,5], m:[12,9,8], l:[15,12,13]};                     // cells across, cells down, rooms wanted
  const rng=seed=>{ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; };

  /* ---------- 1. plan: rooms that don't touch, all joined, some extra ways round */
  function plan(o,rnd){
    const [W,H,want]=SIZES[o.size]||SIZES.m, g=new Uint8Array(W*H), ri=(a,b)=>a+Math.floor(rnd()*(b-a+1)), maze=o.shape==='maze';
    const rooms=[];
    for(let i=0;i<400 && rooms.length<want+(maze?2:0);i++){
      const small= maze || rnd()<0.2, w= small? ri(1,2) : ri(2,3), h= small? ri(1,2) : ri(2,3); if(w>W||h>H) continue;
      const x=ri(0,W-w), y=ri(0,H-h);
      if(rooms.some(r=>x<r.x+r.w+1 && r.x<x+w+1 && y<r.y+r.h+1 && r.y<y+h+1)) continue;
      rooms.push({x,y,w,h, cx:x+(w>>1), cy:y+(h>>1)}); for(let j=y;j<y+h;j++) for(let k=x;k<x+w;k++) g[j*W+k]=1;
    }
    // corridor: the cheapest way, that keeps away from other rooms and corridors (rock between them) and turns little
    const way=(a,b)=>{ const N=W*H*4, D=new Float64Array(N).fill(1e9), F=new Int32Array(N).fill(-1), S=a.cy*W+a.cx, E=b.cy*W+b.cx, V=[[1,0],[0,1],[-1,0],[0,-1]], open=[]; const own=(r,x,y)=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;
      for(let k=0;k<4;k++){ D[S*4+k]=0; open.push(S*4+k); }
      const cost=(x,y)=>{ if(g[y*W+x]) return own(a,x,y)||own(b,x,y)? 0.6 : 0.8; let n=0; for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X=x+dx,Y=y+dy; if(X>=0&&Y>=0&&X<W&&Y<H&&g[Y*W+X]&&!own(a,X,Y)&&!own(b,X,Y)) n++; } let m=0; for(const [dx,dy] of V){ const X=x+dx,Y=y+dy; if(own(a,X,Y)||own(b,X,Y)) m++; } return 1+n*0.9+Math.max(0,m-1)*2+(m===1?0.7:0); };
      let end=-1; while(open.length){ let bi=0; for(let i=1;i<open.length;i++) if(D[open[i]]<D[open[bi]]) bi=i; const u=open[bi]; open[bi]=open[open.length-1]; open.pop(); const c=u>>2, dir=u&3, x=c%W, y=(c/W)|0; if(c===E){ end=u; break; }
        for(let k=0;k<4;k++){ if(((k+2)&3)===dir && c!==S) continue; const X=x+V[k][0],Y=y+V[k][1]; if(X<0||Y<0||X>=W||Y>=H) continue; const v=(Y*W+X)*4+k, d=D[u]+cost(X,Y)+(k!==dir&&c!==S?0.45:0); if(d<D[v]-1e-9){ if(!open.includes(v)) open.push(v); D[v]=d; F[v]=u; } } }
      for(let u=end;u>=0;u=F[u]) g[u>>2]=1; };
    const dist=(a,b)=>Math.abs(a.cx-b.cx)+Math.abs(a.cy-b.cy), inn=[rooms[0]], out=rooms.slice(1), links=[];
    while(out.length){ let best=null; for(const a of inn) for(const b of out){ const d=dist(a,b)+rnd()*0.5; if(!best||d<best[0]) best=[d,a,b]; }
      way(best[1],best[2]); links.push([best[1],best[2]]); inn.push(best[2]); out.splice(out.indexOf(best[2]),1); }
    for(const a of rooms) if(rnd()<(maze?0.5:0.2)){ const c=rooms.filter(b=>b!==a && !links.some(l=>l.includes(a)&&l.includes(b))).sort((p,q)=>dist(a,p)-dist(a,q))[0]; if(c){ way(a,c); links.push([a,c]); } }
    // two rooms touching only by a corner can't be walled: open one of the other two cells
    for(let again=true;again;){ again=false; for(let y=0;y+1<H;y++) for(let x=0;x+1<W;x++){ const i=y*W+x, a=g[i],b=g[i+1],c=g[i+W],d=g[i+W+1]; if(a&&d&&!b&&!c){ g[rnd()<0.5?i+1:i+W]=1; again=true; } else if(b&&c&&!a&&!d){ g[rnd()<0.5?i:i+W+1]=1; again=true; } } }
    // the way in: the room lowest on the screen; the goal: the farthest one walking
    const from=rooms.slice().sort((a,b)=>(b.cy-a.cy)||(a.cx-b.cx))[0], D=new Int32Array(W*H).fill(-1), q=[from.cy*W+from.cx]; D[q[0]]=0;
    for(let k=0;k<q.length;k++){ const i=q[k], x=i%W, y=(i/W)|0; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=W||Y>=H) continue; const j=Y*W+X; if(g[j]&&D[j]<0){ D[j]=D[i]+1; q.push(j); } } }
    const goal=rooms.slice().sort((a,b)=>D[b.cy*W+b.cx]-D[a.cy*W+a.cx])[0];
    return {W,H,g,rooms,from,goal,reached:q.length};
  }
  /* ---------- 2. outlines (floor on the right), corners cut, squares turned into two 45° corners where the kit has no 90° */
  function outlines(P,th,rnd){
    const {W,H,g}=P, at=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&g[y*W+x], next=new Map(), key=(x,y)=>x+','+y;
    for(let y=0;y<H;y++) for(let x=0;x<W;x++) if(at(x,y)){
      if(!at(x,y-1)) next.set(key(x,y),[x+1,y,0]); if(!at(x+1,y)) next.set(key(x+1,y),[x+1,y+1,2]);
      if(!at(x,y+1)) next.set(key(x+1,y+1),[x,y+1,4]); if(!at(x-1,y)) next.set(key(x,y+1),[x,y,6]); }
    const loops=[];
    while(next.size){
      const start=next.keys().next().value; let k=start; const pts=[]; do{ const [x,y,d]=next.get(k); next.delete(k); pts.push([k.split(',').map(Number),d]); k=key(x,y); }while(k!==start);
      let L=pts.filter((p,i)=>pts[(i+pts.length-1)%pts.length][1]!==p[1]).map(p=>({p:[p[0][0]*CELL,p[0][1]*CELL], d:p[1]}));      // d = direction leaving the corner
      const n=L.length, len=L.map((v,i)=>{ const w=L[(i+1)%n]; return Math.abs(w.p[0]-v.p[0])+Math.abs(w.p[1]-v.p[1]); }), R=[];
      L.forEach((v,i)=>{ const din=L[(i+n-1)%n].d, t=((v.d-din+12)%8)-4, inn=t>0; let c=0;
        if(len[i]>=2*CELL && len[(i+n-1)%n]>=2*CELL && rnd()<(inn?0.55:0.35)){ const cs=th.cut[inn?'in':'out']; c=cs[Math.floor(rnd()*cs.length)]; }
        else if(th.square) c=th.square[inn?'in':'out'];
        if(!c){ R.push({p:v.p, din, d:v.d}); return; }
        const m=(din+(inn?1:7))%8; R.push({p:[v.p[0]-DIR[din][0]*c, v.p[1]-DIR[din][1]*c], din, d:m}, {p:[v.p[0]+DIR[v.d][0]*c, v.p[1]+DIR[v.d][1]*c], din:m, d:v.d}); });
      loops.push(R);
    }
    return loops;
  }
  /* ---------- 3. walls */
  function walls(loops,th){
    const out=[], lt=k=>th.order[((k%8)+8)%8];
    for(const L of loops){ const n=L.length;
      L.forEach((v,i)=>{ const t=((v.d-v.din+12)%8)-4, c=th.corner[t]; v.c=c; const k=v.din+c.k, r=rot(k,c.v); out.push({m:c.m+lt(k), seq:'Idle', p:[v.p[0]-r[0],v.p[1]-r[1]], kind:'corner'}); });
      L.forEach((v,i)=>{ const w=L[(i+1)%n], u=DIR[v.d], len=Math.hypot(w.p[0]-v.p[0],w.p[1]-v.p[1]), a=v.c.b, r=len-a-w.c.a; if(r<0.06) return;
        const m=Math.max(1,Math.ceil(r/th.unit-0.08)), st=r/m, o=rot(v.d,th.c0);
        for(let j=0;j<m;j++){ const s=a+st*(j+0.5); out.push({m:th.wall+lt(v.d), seq:'Idle', p:[v.p[0]+u[0]*s-o[0], v.p[1]+u[1]*s-o[1]], kind:'wall', d:v.d}); } });
    }
    return out;
  }
  const inside=(loops,x,y)=>{ let k=false; for(const L of loops) for(let i=0,j=L.length-1;i<L.length;j=i++){ const a=L[i].p,b=L[j].p; if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) k=!k; } return k; };
  const edgeDist=(loops,x,y,f)=>{ let best=1e9; for(const L of loops) for(let i=0;i<L.length;i++){ if(f&&!f(L[i].d)) continue; const a=L[i].p,b=L[(i+1)%L.length].p,dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy))); best=Math.min(best,Math.hypot(a[0]+dx*t-x,a[1]+dy*t-y)); } return best; };
  /* ---------- 4. torches and decoration */
  function decorate(P,loops,W,th,o,rnd){
    const out=[], scr=p=>[p[0]*th.vA[0]+p[1]*th.vG[0], p[0]*th.vA[1]+p[1]*th.vG[1]], add=(m,seq,p,dx,dy)=>{ const s=scr(p); out.push({m,seq,s:[s[0]+(dx||0),s[1]+(dy||0)]}); }, pick=a=>a[Math.floor(rnd()*a.length)];
    const far=(p,L,d)=>L.every(q=>Math.hypot(p[0]-q[0],p[1]-q[1])>=d), lit=[], used=[], taken=[], amount={none:0,few:0.5,normal:1,lots:1.8}[o.decor]??1;
    const ws=W.filter(w=>w.kind==='wall'); for(let i=ws.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [ws[i],ws[j]]=[ws[j],ws[i]]; }
    for(const w of ws) if(th.torch[w.d] && far(w.p,lit,3.4)){ add(...th.torch[w.d],w.p); lit.push(w.p); used.push(w); }
    if(!amount) return out;
    const goal=[(P.goal.x+P.goal.w/2)*CELL,(P.goal.y+P.goal.h/2)*CELL];
    let chests=Math.max(1,Math.round(P.rooms.length/4*amount));
    for(const w of ws.filter(w=>th.chest[w.d]&&!used.includes(w)).sort((a,b)=>Math.hypot(a.p[0]-goal[0],a.p[1]-goal[1])-Math.hypot(b.p[0]-goal[0],b.p[1]-goal[1])))
      if(chests && far(w.p,taken,7)){ const c=th.chest[w.d]; add(c[0],c[1],w.p,c[2],c[3]); used.push(w); taken.push(w.p); chests--; }
    for(const w of ws) if(th.onWall[w.d] && !used.includes(w) && rnd()<0.28*amount){ const c=pick(th.onWall[w.d]); add(c[0],'Idle',w.p,c[1],c[2]); }
    const low=d=>d>=3&&d<=6;                                            // walls that hide the floor behind them
    const free=(p,r,big)=>inside(loops,p[0],p[1]) && edgeDist(loops,p[0],p[1])>=r && edgeDist(loops,p[0],p[1],low)>=(big?1.5:0.9) && far(p,taken,big?1.7:1.1);
    for(const R of P.rooms){ const area=R.w*R.h, spot=()=>[(R.x+rnd()*R.w)*CELL,(R.y+rnd()*R.h)*CELL], mid=[(R.x+R.w/2)*CELL,(R.y+R.h/2)*CELL];
      if(th.big.length && area>1 && R!==P.from){ const kind=pick(th.big); let n=Math.round((1+rnd()*area*0.9)*amount); for(let i=0;i<60&&n>0;i++){ const p=spot(); if(free(p,0.85,true)){ add(...(rnd()<0.7?kind:pick(th.big)),p); taken.push(p); n--; } } }
      let n=Math.round((0.5+rnd()*area*0.9)*amount); for(let i=0;i<40&&n>0;i++){ const p=spot(); if(R===P.from && Math.hypot(p[0]-mid[0],p[1]-mid[1])<1.3) continue; if(free(p,0.55,false)){ add(...pick(th.small),p); taken.push(p); n--; } } }
    return out;
  }
  /* ---------- 5. everything on the screen: positions, size, ground */
  function build(o){
    const th=THEMES[o.theme]||THEMES.brick, rnd=rng(o.seed), P=plan(o,rnd), loops=outlines(P,th,rnd), W=walls(loops,th), D=decorate(P,loops,W,th,o,rnd);
    const scr=p=>[p[0]*th.vA[0]+p[1]*th.vG[0], p[0]*th.vA[1]+p[1]*th.vG[1]], objs=[...W.map(w=>({m:w.m,seq:w.seq,s:scr(w.p),wall:true})), ...D];
    const xs=W.map(w=>scr(w.p)[0]), ys=W.map(w=>scr(w.p)[1]), x0=Math.min(...xs)-260, y0=Math.min(...ys)-330, w=Math.ceil((Math.max(...xs)+260-x0)/64)*64, h=Math.ceil((Math.max(...ys)+190-y0)/64)*64;
    for(const b of objs){ b.x=b.s[0]-x0; b.y=b.s[1]-y0; }
    const det=th.vA[0]*th.vG[1]-th.vA[1]*th.vG[0], un=(X,Y)=>[((X+x0)*th.vG[1]-(Y+y0)*th.vG[0])/det, (th.vA[0]*(Y+y0)-th.vA[1]*(X+x0))/det];
    // ground: one texture selector every 64 px, in soft patches; 0 = black
    const cols=Math.floor(w/64)+1, rows=Math.floor(h/64)+1, hx=v=>v.toString(16).padStart(2,'0'), sel=[], [base,amp,calm]=th.sel, step=4;
    const nv=new Map(), at=(i,j)=>{ const k=i+','+j; if(!nv.has(k)) nv.set(k,rnd()*2-1); return nv.get(k); }, sm=t=>t*t*(3-2*t);
    const noise=(c,r)=>{ const i=Math.floor(c/step), j=Math.floor(r/step), u=sm(c/step-i), v=sm(r/step-j); return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v; };
    const side=d=>d>=2&&d<=6;                                          // the walls whose back shows black rock: the floor stops a little before them
    for(let r=0;r<rows;r++){ let q=''; for(let c=0;c<cols;c++){ const p=un(c*64,r*64), inn=inside(loops,...p);
      let v=0; if(inn? edgeDist(loops,...p,d=>d>=3&&d<=5)>=0.17 && edgeDist(loops,...p,d=>d===2||d===6)>=0.09 : edgeDist(loops,...p)<0.14 && edgeDist(loops,...p,side)>0.6){ let n=noise(c,r)*1.5*amp; n=Math.sign(n)*Math.max(0,Math.abs(n)-calm); v=Math.max(100,Math.min(250,Math.round(base+n+rnd()*8-4))); } q+=hx(v); } sel.push(['Elevations Row '+r,q]); }
    const root={type:'CLayerSaveData', f:[['Width',''+w],['Height',''+h],['Plasma Ground',{type:'CPlasmaTileMap', f:[...th.tex.map((t,i)=>['Texture '+i,t]),['Blending',''+th.blending],...sel]}]]};
    const e=scr([(P.from.x+P.from.w/2)*CELL,(P.from.y+P.from.h/2)*CELL]);
    return {w,h,objs,root,plan:P,loops,start:[e[0]-x0,e[1]-y0], theme:th};
  }
  function make(o){
    if(!state.files.size || ![...state.files.keys()].some(k=>/\.mdl16$/i.test(k))){ toast(T('⚠ Carga antes la carpeta Data de Lionheart','⚠ Load Lionheart\'s Data folder first'),true); return null; }
    const B=build(o), name=T(B.theme.es,B.theme.en)+' · '+o.seed, R=zaxRepStart(name), map=newMap(Math.ceil(B.w/TILE),Math.ceil(B.h/TILE));
    map.pxW=B.w; map.pxH=B.h; map.source={name, path:name, kind:'zax'}; map.lhPolys=[]; map.lhSpawns=[{name:'Start Here',x:Math.round(B.start[0]),y:Math.round(B.start[1])}]; map.lhDungeon={...o};
    const gw=map.nextGroupId++, gd=map.nextGroupId++; map.groups.push({id:gw,name:T('Paredes','Walls'),collapsed:true,visible:true},{id:gd,name:T('Antorchas y decoración','Torches and decoration'),collapsed:true,visible:true});
    let miss=0;
    B.objs.forEach((b,i)=>{ const path=resolveKey(zaxModelKey('Environments/'+b.m)); if(!state.files.has(path)){ miss++; return; }
      map.objects.push({id:map.nextId++, path, x:Math.round(b.x)-64, y:Math.round(b.y)-64, w:128, h:128, ax:b.x, ay:b.y, anchored:false, visible:true, groupId:b.wall?gw:gd, flipH:false, flipV:false, cat:'env', seq:b.seq, rh:0, zi:i, sortY:b.y, ground:false, coll:!!b.wall || /Coffin|Chest|Vase/.test(b.m), door:false}); });
    R.w=B.w; R.h=B.h; R.objects=map.objects.length;
    const G=LHG.fromZax(B.root,{texKey:n=>resolveKey(zaxTexKey(n)), name:t('z_o_ground').split(' (')[0]});
    if(G){ G.id=map.nextTerrId++; G._rendered=null; map.terrainLayers.push(G); map.activeTerr=G.id; }
    for(const L of state.map.terrainLayers) if(L.kind==='lhground') TV.dropLayer(L);
    state.map=map; state.undo.length=0; state.redo.length=0; deselect(); $('empty').style.display='none';
    if(G) renderTerrLayer(G); compositeTerrain(); renderTerrList(); fitView(); renderObjList(); markDirty(); renderMinimap(); updateStatus();
    return anchorZaxObjects().then(()=>{ if(state.map!==map) return map; R.done=true;
      toast(miss? T(`⚠ Mazmorra creada, pero faltan ${miss} piezas en la carpeta Data`,`⚠ Dungeon made, but ${miss} pieces are missing from the Data folder`) : T(`🎲 Mazmorra lista · semilla ${o.seed}`,`🎲 Dungeon ready · seed ${o.seed}`), !!miss); return map; });
  }
  /* ---------- dialog */
  const DEF={theme:'brick', size:'m', shape:'rooms', decor:'normal'};
  function opts(){ try{ return {...DEF,...JSON.parse(localStorage.getItem('gf.lhdun')||'{}')}; }catch(_e){ return {...DEF}; } }
  function dialog(){
    const o=opts(); let seed=1+Math.floor(Math.random()*999999);
    const row=(k,lbl,L)=>`<div class="lhd-row"><span>${lbl}</span><div>${L.map(([v,l])=>`<button class="iex-btn lhd-o ${o[k]===v?'on':''}" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
    const box=mdlModal('🎲 '+T('Mazmorra aleatoria (Lionheart)','Random dungeon (Lionheart)'),
      row('theme',T('Estilo','Style'),Object.entries(THEMES).map(([k,v])=>[k,T(v.es,v.en)]))
      +row('size',T('Tamaño','Size'),[['s',T('Pequeña','Small')],['m',T('Mediana','Medium')],['l',T('Grande','Large')]])
      +row('shape',T('Forma','Shape'),[['rooms',T('Salas grandes','Big rooms')],['maze',T('Pasillos y salitas','Corridors and small rooms')]])
      +row('decor',T('Decoración','Decoration'),[['none',T('Solo antorchas','Torches only')],['few',T('Poca','Little')],['normal','Normal'],['lots',T('Mucha','A lot')]])
      +`<div class="lhd-row"><span>${T('Semilla','Seed')}</span><div><input id="lhdSeed" type="number" min="1" max="999999" value="${seed}"> <button class="iex-btn" id="lhdDice">🎲</button> <small>${T('El mismo número da siempre la misma mazmorra','The same number always gives the same dungeon')}</small></div></div>
      <canvas id="lhdPrev" width="820" height="300"></canvas>
      <div class="lhd-end"><small>${T('Sustituye al mapa abierto: guárdalo antes si lo necesitas.','It replaces the open map: save it first if you need it.')}</small><button class="iex-btn big" id="lhdGo">🎲 ${T('Crear mazmorra','Make dungeon')}</button></div>`);
    const S=box.querySelector('#lhdSeed'), val=()=>({...o, seed:Math.max(1,Math.min(999999,Math.round(+S.value)||1))});
    const prev=()=>{ const c=box.querySelector('#lhdPrev'), x=c.getContext('2d'), B=build(val()), th=B.theme, sc=Math.min((c.width-20)/B.w,(c.height-34)/B.h); x.fillStyle='#0b0d10'; x.fillRect(0,0,c.width,c.height); x.save(); x.translate((c.width-B.w*sc)/2,4); x.scale(sc,sc);
      const w0=B.objs[0], p0=[w0.s[0]-w0.x, w0.s[1]-w0.y]; x.beginPath(); for(const L of B.loops){ L.forEach((v,i)=>{ const X=v.p[0]*th.vA[0]+v.p[1]*th.vG[0]-p0[0], Y=v.p[0]*th.vA[1]+v.p[1]*th.vG[1]-p0[1]; i? x.lineTo(X,Y) : x.moveTo(X,Y); }); x.closePath(); }
      x.fillStyle='#3a3329'; x.fill('evenodd'); x.strokeStyle='#c9a35a'; x.lineWidth=2/sc; x.stroke(); x.fillStyle='#6fd07a'; x.beginPath(); x.arc(B.start[0],B.start[1],6/sc,0,7); x.fill(); x.restore();
      x.fillStyle='#9aa4ae'; x.font='12px Inter,system-ui,sans-serif'; x.fillText(`${B.w}×${B.h} px · ${B.plan.rooms.length} ${T('salas','rooms')} · ${T('verde: entrada','green: way in')}`,10,c.height-8); };
    box.querySelectorAll('.lhd-o').forEach(b=>b.onclick=()=>{ o[b.dataset.k]=b.dataset.v; box.querySelectorAll(`.lhd-o[data-k="${b.dataset.k}"]`).forEach(q=>q.classList.toggle('on',q===b)); try{ localStorage.setItem('gf.lhdun',JSON.stringify(o)); }catch(_e){} prev(); });
    S.oninput=prev; box.querySelector('#lhdDice').onclick=()=>{ S.value=1+Math.floor(Math.random()*999999); prev(); };
    box.querySelector('#lhdGo').onclick=()=>{ $('mdlToolModal').classList.remove('show'); make(val()); };
    prev();
  }
  return {dialog, make, build, THEMES};
})();
if(typeof window!=='undefined') window.LHDUN=LHDUN;
