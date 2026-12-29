"use strict";
/* ============================================================ NEVERWINTER NIGHTS · its placeables as loose objects (v13.4)
   The furniture and scenery of NWN:EE (placeables.2da: tables, beds, barrels, rugs, lamps, tombs, trees…) and those of
   the user's folder, to decorate the interior pieces (nwn/nwn_interior.js) or any other map. Same camera, light and
   scale (40 px per metre) as the pieces, each with its own shadow.
   · Files → «NWN · Objetos» → one folder per kind (by the name the game gives them), one entry per model.
   · On the map: «,» «.» or R / Shift+R turn it 45° · E texture styles (nwn/nwn_style.js).
   · Order: rugs and other flat things lie on the floor (over the rooms, under everything else); the rest by their foot;
     a small thing (a mug, a candle, a book) put on a table or a chest stays on top of it.
   · Key: NWNP\<g|u>\<model>\<turn 0-7>[@<style id>] (g: the game's, u: from the user's folder). Drawn again from the
     game when the map is opened, as the pieces. */
const NWNP=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PRE='NWNP\\', PPM=40, SE=NWNPIECE.SE, CE=NWNPIECE.CE, DIRS=8;
  const S={ ready:false, list:new Map(), meta:new Map(), metaP:new Map(), last:{dir:0, style:''}, n:0 };
  try{ const l=JSON.parse(localStorage.getItem('gf.nwnp')||'null'); if(l) S.last={dir:(l.dir|0)&7, style: typeof l.style==='string'? l.style : ''}; }catch(_e){}
  const saveLast=()=>{ try{ localStorage.setItem('gf.nwnp', JSON.stringify(S.last)); }catch(_e){} };
  const ST=()=> typeof NWNSTYLE!=='undefined'? NWNSTYLE : null, styleOf=id=>{ const s=ST(); return s && id? s.get(id) : null; };
  const lastStyle=()=> styleOf(S.last.style)? S.last.style : '';
  const R=()=> typeof NWN1!=='undefined' && NWN1.ready? (NWN1.R.base || NWN1.R) : null;
  const keyOf=(src, model, dir, style)=>`${PRE}${src}\\${model}\\${dir&7}${style? '@'+style : ''}`;
  const parse=k=>{ const m=/^NWNP\\([gu])\\([^\\]+)\\([0-7])(?:@([a-z0-9]+))?$/i.exec(String(k||'')); return m? {src:m[1], model:m[2], dir:+m[3], style:m[4]||''} : null; };
  const baseKey=k=>String(k||'').replace(/@[a-z0-9]+$/i,''), M=k=>S.meta.get(baseKey(k));
  const isKey=k=>!!parse(k), isObj=o=>!!(o && isKey(o.path));

  /* ---------------------------------------------------------------- the kinds: [name in the game, folder, Spanish word] */
  const CAT={ edi:['Edificios','Buildings'], mue:['Muebles','Furniture'], caj:['Cajas, barriles y cofres','Boxes, barrels and chests'], coc:['Comida y vajilla','Food and tableware'], alf:['Alfombras, telas y banderas','Rugs, cloth and flags'],
    luz:['Luces y fuego','Lights and fire'], par:['Cuadros y adornos de pared','Pictures and wall ornaments'], lib:['Libros, juegos y música','Books, games and music'], ofi:['Talleres y oficios','Workshops and trades'],
    arm:['Armas y guerra','Arms and war'], tes:['Tesoros y gemas','Treasure and gems'], est:['Estatuas, altares y magia','Statues, altars and magic'], tum:['Tumbas, muertos y tortura','Tombs, the dead and torture'],
    pla:['Plantas y árboles','Plants and trees'], roc:['Rocas, suelo y escombros','Rocks, ground and rubble'], con:['Construcción, puertas y vallas','Building parts, doors and fences'], car:['Carros, barcos y campamento','Wagons, boats and camp'],
    agu:['Agua y mar','Water and sea'], raz:['Drow, illitas y otras razas','Drow, illithids and other races'], sen:['Carteles y señales','Signs and markers'], efe:['Efectos','Effects'], otr:['Otros','Others'] };
  const RULES=[
    [/^(list|path finding|invisible|icon |map (dead|corner|t-|hall|background)|arrow(red|green|blue|yellow|magenta|cyan|orange|white)|billboard|bb_|black 4x|the end)/i,'sen',''],
    [/^signpost|^sign\b|gygaxsign/i,'sen','Cartel'], [/prssplate/i,'con','Placa de presión'], [/fissure/i,'roc','Grieta'], [/^tree\b|^tree[A-Z]/i,'pla','Árbol'], [/miningwell/i,'ofi','Pozo de mina'],
    [/lightshaft|^sol[A-Z]|^magic(white|blue|cyan|green|yellow|orange|red|purple)|fog|mist\b|smoke|cloud|dustplume|rainbow|blade barrier|^vfx|butterfl|ambient bird|shaft of water|waterdrip|bubbles|^light\b/i,'efe','Efecto'],
    [/drow|illithid|lizardfolk|troglodyte|sciencetube/i,'raz',''], [/^dwarf|dwarven/i,'raz','Enano'],
    [/rug|bltofcloth|cushion/i,'alf','Alfombra'], [/flag|banner/i,'alf','Bandera'],
    [/plaque|painting|hangingshield|dartboard|head,|^head\b|wall plate|trophy|wall-mounted|boar decal|^mirror|bigmirror/i,'par','Adorno de pared'],
    [/candle|candelabra|chandelier/i,'luz','Vela'], [/lantern|lamppost/i,'luz','Farol'], [/torch(?!ure)/i,'luz','Antorcha'], [/campfr|flame(large|medium|small)|fireplace/i,'luz','Hoguera o chimenea'], [/brazier/i,'luz','Brasero'],
    [/gaming|domino|playing card|^die\b|hobbyhorse/i,'lib','Juego'], [/lute|gong|harp|drum|music/i,'lib','Instrumento'], [/bookpile|tome|^book$|papersheet|scroll|globe|telescope|worldmap|^map\d|lecturn/i,'lib','Libro o papel'],
    [/gem,|crystall|treasure|goldhoard|coin|souljar|mythallar|crystalball/i,'tes','Tesoro'],
    [/sarco|tomb|headstone|corpse|crpse|skel|skull|bones|impled|plague|hang(mn|ing ?(cage|dwarf))|hangman|torture|stocks|shackles|cage|bloodstain|floorblood|barrows|sleeper|oubliette|phylactery|spdcocoon/i,'tum','Muerte y tortura'],
    [/statue|satue|altr|altar|obelisk|shrine|idol|rune|sundial|divining|summoning|pedestal|portal|stonecircle|birdbath|fountain|floor symbol|flrdesign|gygax|^mage\b/i,'est','Estatua o altar'],
    [/barrel|^keg/i,'caj','Barril'], [/chest|chst\d/i,'caj','Cofre'], [/^box|crate|^sacks|lootbag|basket|garbage|\burn|jars|giant pot|vasebig/i,'caj','Caja o saco'],
    [/broken(furniture|table|chair|bookcase)/i,'mue','Mueble roto'],
    [/market|awning|trades|forge|anvil|loom|^lab\b|alch|gnomcntr|golem|scales|sawhorse|easel|pump|spinning|meatrack|cheese vat|wheelbarrow|^net$|hay|trough|woodpile|well\b|hitching|field crops|scien/i,'ofi','Taller'],
    [/armoire|cabinet|dresser|drwrs/i,'mue','Armario'], [/book(shelf|case)/i,'mue','Estantería'], [/desk/i,'mue','Escritorio'], [/^bed|bed(double|fancy)?$|^cot$|bunkbed/i,'mue','Cama'],
    [/wall ?weed|sea ?weed/i,'pla','Hierba'],
    [/table/i,'mue','Mesa'], [/chair|throne/i,'mue','Silla'], [/bench|stool|couch|ottoman/i,'mue','Banco o taburete'], [/^stand\b/i,'mue','Soporte'],
    [/goblet|tankard|mug|bottle|plate|bowl|^plate/i,'coc','Vajilla'], [/cheese|bread|apple|meat|(?<!star)fish(?! bones)|cauldron|cookpot|oven/i,'coc','Comida o cocina'], [/fish bones/i,'coc','Raspas'],
    [/weapon ?rack|shield rack|lance|ballista|catplt|bttrram|archery|archtarget|cmbtdummy|spear|cheval|sword/i,'arm','Arma'],
    [/flower|potted|vase/i,'pla','Flores'], [/tree|palm/i,'pla','Árbol'], [/mushroom|fungus|mold/i,'pla','Seta'], [/ivy|moss|fern|grass|shrub|bush|weed|reeds|cact|kelp|roots|stump|^log\b|plant|web\b/i,'pla','Planta'],
    [/placard|milestone/i,'sen','Cartel'],
    [/ship|boat|raft/i,'car','Barco'], [/wagon/i,'car','Carro'], [/tent|bedrolls/i,'car','Campamento'],
    [/water|puddle|starfish|seashell|driftwood|icefloe|pirate|parrot|anchor/i,'agu','Mar'],
    [/door|window|balcony|chimney|scaffold|ladder|fence|pillar|^post|building|cage|grate|lever|button|prss|pullrope|rope|dowel|wall|house|tower|^free$|barrier/i,'con','Construcción'],
    [/rubble|rock|stone|boulder|dirt|gravel|sand|cliff|fissure|patch|snow|hole|timber|tracks|footprint|soot|pile|ice crystal|weathmark|floor|ground/i,'roc','Roca o suelo'],
  ];
  const NOTHING=/^(invisobj|path finding|invisible|the end|list\b)/i;       // no picture in the game either
  const BARE=/^(plc_(d07|t03|w01|u02|u0[3-9]|u10|v0[1-8]|bbl_..|portal2|rainbow)|px2_g0[12]|tnp_(cloud_001|gsol\d.?|gmist|gwater)|pwc_skull_01|dag_(fog_.*|smk|black4x4)|silm_i?fog_.*)$/;   // only light or particles
  function kind(label){ for(const [re,c,es] of RULES) if(re.test(label)) return [c,es]; return ['otr','']; }

  /* ---------------------------------------------------------------- the catalog (when NWN is loaded) */
  async function catalog(){
    const r=R(); if(!r) return;
    for(const [k,v] of [...state.files]) if(v.nwp){ state.files.delete(k); state.imgCache.delete(k); }
    S.list.clear(); S.meta.clear(); S.metaP.clear(); S.n=0;
    // the game's list (or the user's override of it), then the lists of the user's haks
    const tabs=[]; { const t=await r.twoda('placeables'); if(t) tabs.push(t); }
    const id=NWNF.TYPE_ID['2da']; for(const h of (r.S.user && r.S.user.extra)||[]){ const e=h.by && h.by.get('placeables.'+id); if(e) try{ tabs.push(NWNF.parse2da(await h.src.read(e.off,e.size))); }catch(_e){} }
    const es= state.lang!=='en', root=X('NWN · Objetos','NWN · Placeables'), used=new Set();
    for(const T of tabs) for(const row of T.rows){ const m=row && String(row.modelname||'').toLowerCase(); if(!m || S.list.has(m) || /[\\@]/.test(m) || BARE.test(m) || !r.has(m,'mdl')) continue;
      const raw=String(row.label||m), lab=raw.replace(/^\s*(new|silm)\s*:\s*/i,'').trim()||m; if(NOTHING.test(lab)) continue;
      const user=r.origin(m,'mdl')!=='game', [c,w]=kind(lab), num=/(\d+[a-z]?)\s*$/i.exec(lab);
      // its name: the game's text (Spanish when the game has it), else the label of the list
      const tx=+row.strref>0 && +row.strref<0x01000000? String(r.tlk(+row.strref)||'').trim() : '', own=tx && !/^bad ?strref/i.test(tx);
      let name= own? tx+(num && !/\d/.test(tx)? ' '+num[1] : '') : lab;
      if(es && w && !(own && r.S.tlkLang==='es')) name=w+' · '+name;
      name=name.replace(/[\\\/]/g,'-').replace(/^[\s,]+/,''); name=name.charAt(0).toUpperCase()+name.slice(1); let q=name, i=2; while(used.has(c+q)) q=name+' ('+(i++)+')'; used.add(c+q);
      S.list.set(m,{model:m, name:q, cat:c, user});
      const k=keyOf(user?'u':'g', m, 0); state.files.set(k,{kind:'obj', name:q, nwp:parse(k), treePath:`NWNP\\${root}\\${user? '★ '+X('Míos','Mine') : X(...CAT[c])}\\${q}`}); S.n++; }
    // the buildings and features of the outdoor tilesets, each one whole (v15): the model's name is «=tileset=group»
    const root2=X('NWN · Edificios','NWN · Buildings'); if(typeof NWNBUILD!=='undefined') for(const E of NWNI.S.sets){ if(!E.ext || !E.rules) continue; const u2=new Set();
      for(const g of E.rules.groups){ const m=`=${E.res}=${g.i}`, k=keyOf(E.user?'u':'g', m, 0); let n=NWNBUILD.nameOf(g).replace(/[\\\/@]/g,'-'), q=n, i=2; while(u2.has(q)) q=n+' ('+(i++)+')'; u2.add(q);
        S.list.set(m,{model:m, name:q, cat:'edi', user:E.user}); state.files.set(k,{kind:'obj', name:q, nwp:parse(k), treePath:`NWNP\\${root2}\\${E.name} (${E.res})\\${q}`}); S.n++; } }
    S.ready=true;
    for(const o of (state.map && state.map.objects)||[]) if(isObj(o)){ ensure(o.path); getImage(o.path); }
    if(typeof buildTree==='function'){ buildTree(); renderTree($('search')? $('search').value : ''); }
    markDirty();
  }
  function ensure(key){
    if(state.files.has(key)) return state.files.get(key);
    const p=parse(key); if(!p || !S.ready) return null;
    const info={kind:'obj', name:nameOf(p), nwp:p, hide:true, treePath:'NWNP\\-\\'+key.slice(PRE.length)}; state.files.set(key,info); return info;
  }
  const nameOf=p=>{ const L=S.list.get(p.model); return L? L.name : p.model; };

  /* ---------------------------------------------------------------- the model → what the renderer draws */
  // skip(mesh) → true: a helper (a black or missing texture on a mesh that is not shown)
  function build(model, dir, skip){
    const W=NWNMDL.worldMatrices(model), a=dir*Math.PI/4, ca=Math.cos(a), sa=Math.sin(a), T=[], groups=new Map();
    const box={x0:1e9,y0:1e9,z0:1e9,x1:-1e9,y1:-1e9,z1:-1e9};
    model.nodes.forEach((N,ni)=>{ const me=N.mesh; if(!me || me.aabb || !me.vN || !me.faces.length || (!me.render && !me.tex) || N.alpha<0.02 || skip(me)) return;   // «render 0» with a texture shows in the game
      const mm=W[ni], v=me.verts, n=me.vN, P=new Float32Array(n*3), Q=new Float32Array(n*3); let nn=me.normals;
      if(!nn){ nn=new Float32Array(n*3); const f=me.faces; for(let i=0;i<f.length;i+=3){ const A=f[i]*3,B=f[i+1]*3,C=f[i+2]*3, ux=v[B]-v[A],uy=v[B+1]-v[A+1],uz=v[B+2]-v[A+2],wx=v[C]-v[A],wy=v[C+1]-v[A+1],wz=v[C+2]-v[A+2];
        for(const k of [A,B,C]){ nn[k]+=uy*wz-uz*wy; nn[k+1]+=uz*wx-ux*wz; nn[k+2]+=ux*wy-uy*wx; } } }
      for(let i=0;i<n;i++){ const x=v[i*3],y=v[i*3+1],z=v[i*3+2], mx=mm[0]*x+mm[4]*y+mm[8]*z+mm[12], my=mm[1]*x+mm[5]*y+mm[9]*z+mm[13], mz=mm[2]*x+mm[6]*y+mm[10]*z+mm[14];
        P[i*3]=ca*mx-sa*my; P[i*3+1]=sa*mx+ca*my; P[i*3+2]=mz;
        const p=nn[i*3],q=nn[i*3+1],s=nn[i*3+2], bx=mm[0]*p+mm[4]*q+mm[8]*s, by=mm[1]*p+mm[5]*q+mm[9]*s, bz=mm[2]*p+mm[6]*q+mm[10]*s, l=Math.hypot(bx,by,bz)||1;
        Q[i*3]=(ca*bx-sa*by)/l; Q[i*3+1]=(sa*bx+ca*by)/l; Q[i*3+2]=bz/l;
        box.z0=Math.min(box.z0,mz); box.z1=Math.max(box.z1,mz); }
      T.push({N,me,P,Q}); });
    const cut= box.z1>0.15 && box.z0<-0.02;                         // what is below the ground does not show (the game's floor hides it)
    let vT=-1e9, vB=1e9, casts=false; const grow=(x,y,z)=>{ box.x0=Math.min(box.x0,x); box.x1=Math.max(box.x1,x); box.y0=Math.min(box.y0,y); box.y1=Math.max(box.y1,y); const q=SE*y+CE*z; vT=Math.max(vT,q); vB=Math.min(vB,q); };
    for(const {N,me,P,Q} of T){ const tex=me.tex||'', k=tex+'|'+(N.alpha<0.98? N.alpha : 'o')+'|'+(me.shadow?1:0)+(tex?'':me.diffuse.join());
      let g=groups.get(k); if(!g){ g={tex, alpha:N.alpha, cast:!!me.shadow, P:[],N:[],T:[],K:[], tint:tex? [1,1,1] : me.diffuse.slice(), who:['plc']}; groups.set(k,g); }
      const at=i=>[P[i*3],P[i*3+1],P[i*3+2],Q[i*3],Q[i*3+1],Q[i*3+2],me.uvs[i*2]||0,me.uvs[i*2+1]||0], f=me.faces;
      for(let t=0;t<f.length;t+=3){ let poly=[at(f[t]),at(f[t+1]),at(f[t+2])];
        if(cut){ const out=[]; for(let i=0;i<poly.length;i++){ const A=poly[i], B=poly[(i+1)%poly.length], ia=A[2]>=0, ib=B[2]>=0; if(ia) out.push(A); if(ia!==ib){ const s=A[2]/(A[2]-B[2]); out.push(A.map((u,j)=>u+(B[j]-u)*s)); } } poly=out; if(poly.length<3) continue; }
        const b=g.P.length/3; for(const q of poly){ g.P.push(q[0],q[1],q[2]); g.N.push(q[3],q[4],q[5]); g.T.push(q[6],q[7]); grow(q[0],q[1],q[2]); }
        for(let i=1;i+1<poly.length;i++) g.K.push(b,b+i,b+i+1); }
      if(me.shadow) casts=true; }
    const list=[...groups.values()].filter(g=>g.K.length), empty=!list.length;
    if(empty) Object.assign(box,{x0:-.5,x1:.5,y0:-.5,y1:.5,z0:0,z1:.1}), grow(0,0,0);
    if(cut) box.z0=0;
    const foot2=Math.max(box.x1-box.x0, box.y1-box.y0), h=box.z1, flat= h<0.14 && foot2>0.9, small= foot2<=0.85 && h-Math.max(0,box.z0)<=0.9;
    const zLow=box.z0; if(!casts) for(const g of list) if(g.alpha>=0.98) g.cast=true;
    // the ground under it, only to show its shadow (the sun: north-west, 45° high); not under what hangs on a wall
    if(!empty && !flat && box.z0<0.5){ const d=h*0.7072+0.12, x0=box.x0-.12, x1=box.x1+d, y0=box.y0-d, y1=box.y1+.12;
      list.push({tex:'',alpha:1,cast:false,catch:true,P:[x0,y0,0,x1,y0,0,x1,y1,0,x0,y1,0],N:[0,0,1,0,0,1,0,0,1,0,0,1],T:[0,0,0,0,0,0,0,0],K:[0,1,2,0,2,3],tint:[1,1,1],who:['floor']});
      grow(x0,y0,0); grow(x1,y1,0); box.z0=Math.min(box.z0,0); }
    grow(0,0,0);
    const Ux=Math.ceil(-box.x0*PPM)+2, Vt=Math.ceil(vT*PPM)+2, Wp=Ux+Math.ceil(box.x1*PPM)+2, Hp=Vt+Math.ceil(-vB*PPM)+2;
    for(const g of list){ g.K= g.P.length/3>65535? new Uint32Array(g.K) : new Uint16Array(g.K); for(const k of ['P','N','T']) g[k]=new Float32Array(g[k]); }
    if(box.z1-box.z0<0.05) box.z1=box.z0+0.05;
    const hang= !empty && zLow>=0.5? Math.round(CE*(zLow+h)/2*PPM) : 0;                 // what hangs on a wall or from the ceiling: how high its middle is
    return {groups:list, box, empty, hang, flat, small, h, foot:[Ux,Vt], frame:{x0:-Ux/PPM, top:Vt/PPM, W:Wp, H:Hp}};
  }
  // a building of a tileset: its tiles without their ground, its doors, and its shadow on the floor it is put on
  async function building(p){
    const [,set,gi]=p.model.split('='), q=await NWNBUILD.loadSet(set), g=q.X.groups.find(z=>z.i===+gi); if(!g) return null; const r=R(), a=p.dir*Math.PI/4, ca=Math.cos(a), sa=Math.sin(a), G=new Map(), walk={P:[],M:[]}, ox=g.C*5, oy=g.R*5;
    const box={x0:1e9,y0:1e9,z0:0,x1:-1e9,y1:-1e9,z1:0.1}; let vT=-1e9, vB=1e9; const grow=(x,y,z)=>{ box.x0=Math.min(box.x0,x); box.x1=Math.max(box.x1,x); box.y0=Math.min(box.y0,y); box.y1=Math.max(box.y1,y); const w=SE*y+CE*z; vT=Math.max(vT,w); vB=Math.min(vB,w); };
    const add=(L,dx,dy)=>{ for(const s of L){ if(s.catch) continue; const k=s.tex+'|'+(s.alpha<0.98?s.alpha:'o')+'|'+(s.cast?1:0)+(s.tex?'':s.tint.join()); let d=G.get(k); if(!d){ d={tex:s.tex, alpha:s.alpha, cast:s.cast, P:[],N:[],T:[],K:[], tint:s.tint, who:['plc']}; G.set(k,d); }
      const b=d.P.length/3; for(let i=0;i<s.P.length;i+=3){ const x=s.P[i]+dx, y=s.P[i+1]+dy, z=s.P[i+2], X_=ca*x-sa*y, Y=sa*x+ca*y; d.P.push(X_,Y,z); d.N.push(ca*s.N[i]-sa*s.N[i+1], sa*s.N[i]+ca*s.N[i+1], s.N[i+2]); grow(X_,Y,z); box.z1=Math.max(box.z1,z); box.z0=Math.min(box.z0,z); }
      for(const v of s.T) d.T.push(v); for(const v of s.K) d.K.push(b+v); } };
    const cells=NWNTILES.groupCells(g,0), tiles=new Array(g.R*g.C).fill(null), doors=[];
    for(const c of cells){ const t=q.X.tiles[c.id]; let m=null; try{ const d=await r.get(t.model,'mdl'); if(d) m=NWNMDL.clean(NWNMDL.parse(d), r, true); }catch(_e){} if(!m) continue; const dx=c.x*10+5-ox, dy=c.y*10+5-oy;
      const b=NWNPIECE.build(m,{turn:0, wall:'e', floor:'q', ppm:PPM, dark:()=>false, lids:true, catcher:false, loose:true}); add(b.groups,dx,dy);
      // what blocks the way, and what one can step up to (stairs, a porch); the rest of its ground is that of the map
      for(let f=0;f<b.walk.M.length;f++){ const no=[0,2,7,8,15,16].includes(b.walk.M[f]); if(!no && Math.max(b.walk.P[f*9+2],b.walk.P[f*9+5],b.walk.P[f*9+8])<0.25) continue; for(let j=0;j<9;j+=3){ const x=b.walk.P[f*9+j]+dx, y=b.walk.P[f*9+j+1]+dy; walk.P.push(ca*x-sa*y, sa*x+ca*y, Math.max(0.02,b.walk.P[f*9+j+2])); } walk.M.push(no? 7 : b.walk.M[f]); }
      for(const D of t.doors) doors.push({Appearance:D.type, GenericType:0, X:c.x*10+5+D.x, Y:c.y*10+5+D.y, Z:D.z, Bearing:D.ang*Math.PI/180}); }
    if(doors.length){ const sc=await NWNSCENE.build(r, null, {own:{tileset:set, set:q.set, W:g.C, H:g.R, tiles, doors}, doors:true, placeables:false}); add(sc.groups,-ox,-oy); }
    const list=[...G.values()].filter(s=>s.K.length), empty=!list.length; if(empty) grow(0,0,0);
    if(!empty){ const h=box.z1, d=h*0.7072+0.12, x0=box.x0-.12, x1=box.x1+d, y0=box.y0-d, y1=box.y1+.12; list.push({tex:'',alpha:1,cast:false,catch:true,P:[x0,y0,0,x1,y0,0,x1,y1,0,x0,y1,0],N:[0,0,1,0,0,1,0,0,1,0,0,1],T:[0,0,0,0,0,0,0,0],K:[0,1,2,0,2,3],tint:[1,1,1],who:['floor']}); grow(x0,y0,0); grow(x1,y1,0); }
    grow(0,0,0); const Ux=Math.ceil(-box.x0*PPM)+2, Vt=Math.ceil(vT*PPM)+2, Wp=Ux+Math.ceil(box.x1*PPM)+2, Hp=Vt+Math.ceil(-vB*PPM)+2;
    for(const s of list){ s.K= s.P.length/3>65535? new Uint32Array(s.K) : new Uint16Array(s.K); for(const k of ['P','N','T']) s[k]=new Float32Array(s[k]); }
    return {groups:list, box, empty, hang:0, flat:false, small:false, h:box.z1, walk, foot:[Ux,Vt], frame:{x0:-Ux/PPM, top:Vt/PPM, W:Wp, H:Hp}};
  }
  function meta(key0){
    const key=baseKey(key0); if(S.meta.has(key)) return Promise.resolve(S.meta.get(key));
    if(!S.metaP.has(key)) S.metaP.set(key,(async()=>{ const p=parse(key), r=R(); if(!p || !r) return null;
      if(p.model[0]==='='){ let b=null; try{ b=await building(p); }catch(e){ console.warn('NWNP',key,e); } S.metaP.delete(key); if(!b) return null; const me={key, p, b, W:b.frame.W, H:b.frame.H, foot:b.foot, empty:b.empty, flat:false, small:false, h:b.h}; if(S.meta.size>3000) S.meta.clear(); S.meta.set(key,me); return me; }
      let m=null; try{ const d=await r.get(p.model,'mdl'); if(d) m=NWNMDL.clean(NWNMDL.parse(d), r); }catch(e){ console.warn('NWNP',key,e); }
      S.metaP.delete(key); if(!m) return null;
      // the dark of a crack or a pit is part of it; elsewhere a black mesh with «render 0» only casts the shadow
      const L=S.list.get(p.model), hole=!!(L && L.cat==='roc') || /fis|oubliette/.test(p.model), out=new Set();
      for(const N of m.nodes){ const t=N.mesh && N.mesh.tex; if(!t || N.mesh.aabb) continue; const im=await NWNI.tex(t);
        if((!im && (!N.mesh.render || /transp|obscur/i.test(t))) || (im && !N.mesh.render && !hole && await NWNI.isDark(t))) out.add(N.mesh); }
      const b=build(m,p.dir,x=>out.has(x)), me={key, p, b, W:b.frame.W, H:b.frame.H, foot:b.foot, empty:b.empty, flat:b.flat, small:b.small, h:b.h, lights:NWNMDL.lightsOf(m).filter(q=>q.k[0]!=='m'), ang:p.dir*Math.PI/4};
      if(S.meta.size>3000) S.meta.clear(); S.meta.set(key,me); return me; })());
    return S.metaP.get(key);
  }
  let chain=Promise.resolve();
  function picture(key, stOver){
    const run=chain.then(async()=>{ const me=await meta(key), r=R(); if(!me || !r) return null;
      if(me.empty){ const c=document.createElement('canvas'); c.width=me.W; c.height=me.H; c._mipOk=true; return c; }
      const p=parse(key), st= stOver!==undefined? stOver : styleOf(p.style);
      const out=await NWNRENDER.render(NWNPIECE.scene(me.b), r, {frame:me.b.frame, ppm:PPM, shadowMax:2048, tex: st? n=>ST().tex(r,n,st) : NWNI.tex});
      out.canvas._mipOk=true; return out.canvas; });
    chain=run.catch(()=>{}); return run;
  }

  /* ---------------------------------------------------------------- on the map */
  const footOf=o=>{ const me=M(o.path), s=me? o.w/me.W : 1; return me? [o.x+me.foot[0]*s, o.y+me.foot[1]*s] : [o.x+o.w/2, o.y+o.h/2]; };
  const settle=o=>{ const me=M(o.path); if(me) o.sortY=(me.flat? -9e7 : 0)+footOf(o)[1]; else if(o.sortY==null) o.sortY=o.y+o.h/2; };
  // a small thing whose foot is on the picture of a table, a chest…: over it (else in its own place)
  function onTop(o, skip){
    const me=M(o.path); if(!me || !me.small) return; const [fx,fy]=footOf(o); let k=null;
    for(const q of state.map.objects){ if(q===o || !isObj(q) || !effVisible(q) || (skip && skip.has(q))) continue; const mq=M(q.path); if(!mq || mq.flat || mq.small || mq.h<0.3 || mq.h>1.7) continue;
      if(fx<q.x||fx>q.x+q.w||fy<q.y||fy>q.y+q.h || !NWNI.solidAt(q,fx,fy)) continue; const kq=q.sortY+(q.zo||0); if(kq>=o.sortY && (k==null || kq>k)) k=kq; }
    if(k!=null) o.zo=k-o.sortY+0.5; else delete o.zo;
  }
  async function place(o, key, fx, fy){
    const me=await meta(key); if(!me) return false; ensure(key); const s= o.path && M(o.path)? o.w/M(o.path).W : 1;
    o.path=key; o.w=Math.round(me.W*s); o.h=Math.round(me.H*s); o.x=Math.round(fx-me.foot[0]*s); o.y=Math.round(fy-me.foot[1]*s); settle(o); getImage(key); return true;
  }
  async function drop(key, wx, wy){
    const p=parse(key); if(!p) return; const k=keyOf(p.src,p.model,S.last.dir,lastStyle()), me=await meta(k);
    if(!me || me.empty){ toast(X('Este objeto de NWN no tiene nada que ver (solo luz o partículas)','This NWN object has nothing to show (only light or particles)'),true); return; }
    const o={id:state.map.nextId++, path:'', x:0,y:0,w:0,h:0, visible:true, groupId:null}; await place(o,k,Math.round(wx),Math.round(wy)+me.b.hang); onTop(o);   // a picture: its middle under the pointer
    state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); updateStatus();
  }
  // turned d × 45° with its foot at another place (the whole map changes its view: nwn_interior.js, changeView)
  async function setDir(o, d, fx, fy){ const p=parse(o.path); if(p) await place(o, keyOf(p.src,p.model,(p.dir+d+DIRS)&7,p.style), Math.round(fx), Math.round(fy)); }
  function moved(list){ const L=(list||[]).filter(isObj), skip=new Set(list||[]); for(const o of L){ const z=(o.zo||0)+(o.sortY||0); settle(o); const me=M(o.path); if(me && me.small){
    // moved together with what it stands on: it stays on it
    const sup=(list||[]).some(q=>q!==o && isObj(q) && M(q.path) && !M(q.path).small); if(sup && o.zo){ onTop(o,null); } else onTop(o,skip); } } }
  const dragSnap=items=>moved((items||[]).map(i=>i.o)), objsMoved=moved;
  let q=Promise.resolve();
  const change=(list,f)=>(q=q.then(async()=>{ let last=null;
    for(const o of list){ const p=parse(o.path); if(!p) continue; const n={...p,...f(p)}, [fx,fy]=footOf(o); await place(o,keyOf(n.src,n.model,n.dir,n.style),fx,fy); S.last={dir:n.dir&7, style:n.style||''}; last=o; }
    saveLast(); markDirty(); renderMinimap(); updateStatus(); if(typeof renderObjList==='function') renderObjList(); if(last) toast(label(last)); }).catch(e=>console.warn('NWNP',e)));
  const turn=(list,d)=>change(list,p=>({dir:(p.dir+d+DIRS)&7})), setStyle=(list,id)=>change(list,()=>({style:id||''}));
  function label(o){ const p=isObj(o) && parse(o.path); if(!p) return null; const st=styleOf(p.style); return `${nameOf(p)} · NWN · ${X('giro','turn')} ${p.dir+1}/8 (${p.dir*45}°)`+(st? ` · ${X('estilo','style')}: ${st.name}` : ''); }

  /* ---------------------------------------------------------------- the preview in Files */
  function preview(key, box){
    const p=parse(key); if(!p) return false; const k=keyOf(p.src,p.model,S.last.dir,lastStyle());
    box.innerHTML=`<div class="nwi-prev"><div class="nwi-pic">…</div><div class="nwi-bar"><button class="tb-btn" data-t="-1" title="${X('Girar («,»)','Turn («,»)')}">⟲</button><button class="tb-btn" data-t="1" title="${X('Girar («.» o R)','Turn («.» or R)')}">⟳</button>
      <select data-s title="${X('Estilo de texturas del próximo objeto','Texture style of the next object')}"><option value="">${X('Estilo: ninguno','Style: none')}</option>${(ST()? ST().list() : []).map(x=>`<option value="${x.id}" ${x.id===lastStyle()?'selected':''}>${X('Estilo','Style')}: ${x.name.replace(/[<&"]/g,'')}</option>`).join('')}</select></div></div>`;
    const pic=box.querySelector('.nwi-pic');
    box.querySelectorAll('button[data-t]').forEach(b=>b.onclick=()=>{ S.last.dir=(S.last.dir+(+b.dataset.t)+8)&7; saveLast(); preview(key,box); });
    box.querySelector('select').onchange=e=>{ S.last.style=e.target.value; saveLast(); preview(key,box); };
    $('previewName').textContent=`${nameOf(p)} · ${X('giro','turn')} ${S.last.dir+1}/8 · NWN`;
    if(!R()){ pic.textContent=X('Carga Neverwinter Nights','Load Neverwinter Nights'); return true; }
    ensure(k); const ok=()=>state.selectedPath===key && box.contains(pic);
    const show=cv=>{ if(!ok()) return; pic.innerHTML=''; const me=M(k); if(!cv || !me || me.empty){ pic.textContent=X('Nada que ver: solo luz o partículas','Nothing to show: only light or particles'); return; } pic.appendChild(cv); };
    if(state.imgCache.get(k)) show(state.imgCache.get(k));
    else picture(k).then(cv=>{ if(cv && !state.imgCache.has(k)){ state.imgCache.set(k,cv); if(typeof IMIP!=='undefined') IMIP.prepare(cv); } show(cv); }).catch(e=>{ console.error(e); pic.textContent='⚠'; });
    return true;
  }
  function reveal(){
    if(!S.ready){ toast(X('Carga primero Neverwinter Nights','Load Neverwinter Nights first'),true); return; }
    if(state.mode!=='place') setMode('place'); const root='NWNP\\'+X('NWN · Objetos','NWN · Placeables');
    TREE.shut.delete(root); const s=$('search'); if(s) s.value=''; renderTree('');
    const r=[...document.querySelectorAll('#tree .tfolder')].find(x=>x.dataset.path===root); if(r) r.scrollIntoView({block:'start'});
    toast(X('Arrastra un objeto al mapa · «,» «.» o R girar · deja el puntero encima para ver todos sus giros','Drag an object onto the map · «,» «.» or R turn · rest the pointer on it to see all its turns'));
  }

  /* ---------------------------------------------------------------- texture styles of the chosen objects (E) */
  function styles(){
    if(!ST() || !S.ready) return; const sel=selection().filter(isObj); if(!sel.length) return NWNI.styles(); const first=parse(sel[0].path);
    ST().editor({ source:'sel', style:first.style||lastStyle()||null,
      sources:[{id:'sel', label:X(`Los objetos elegidos (${sel.length})`,`The chosen objects (${sel.length})`), tex:async()=>{ const s=new Set(); for(const o of sel){ const me=await meta(o.path); if(me) for(const g of me.b.groups) if(g.tex) s.add(g.tex.toLowerCase()); } return [...s].sort(); }, sample:st=>picture(keyOf(first.src,first.model,first.dir), st||null)}],
      apply:{label:X(`✔ Poner este estilo a los ${sel.length} objetos elegidos`,`✔ Put this style on the ${sel.length} chosen objects`), fn:async id=>{ pushUndo(); await setStyle(sel,id); }},
      clear:{label:X('Quitar el estilo de los elegidos','Take the style off the chosen ones'), fn:async()=>{ pushUndo(); await setStyle(sel,''); }} });
  }
  if(ST()) ST().onChange((id,how)=>{ if(how==='name'||how==='new') return; const hit=k=>{ const p=parse(k); return p && p.style && (id==null||p.style===id); }, L=(state.map&&state.map.objects)||[];
    for(const k of [...state.imgCache.keys()]) if(hit(k)) state.imgCache.delete(k);
    for(const o of L) if(isObj(o) && hit(o.path)){ state.pending.delete(o.path); if(how==='gone'){ const p=parse(o.path); o.path=keyOf(p.src,p.model,p.dir); } }
    if(how==='gone' && S.last.style===id){ S.last.style=''; saveLast(); }
    for(const o of L) if(isObj(o)) getImage(o.path); });

  if(typeof NWN1!=='undefined'){ const l0=NWN1.load; NWN1.load=async function(...a){ const r=await l0.apply(this,a); if(NWN1.ready){ try{ await catalog(); }catch(e){ console.error(e); } } return r; }; }
  // for the sheet that shows every turn (nwn2/nwn2_hover.js)
  const turns=key=>{ const p=parse(key); return p && {name:nameOf(p), dir:p.dir, keys:[...Array(DIRS).keys()].map(d=>keyOf(p.src,p.model,d,p.style))}; };
  return { catalog, ensure, isKey, isObj, parse, keyOf, meta, metaNow:k=>M(k), nameOf:k=>{ const p=parse(k); return p? nameOf(p) : ''; }, picture, drop, turn, setDir, setStyle, styles, label, preview, reveal, dragSnap, objsMoved, settle, footOf, turns, kind, CAT, S, get ready(){ return S.ready; } };
})();
