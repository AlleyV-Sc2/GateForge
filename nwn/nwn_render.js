"use strict";
/* ============================================================ NEVERWINTER NIGHTS · an area drawn with the BG camera
   The scene of nwn_scene.js drawn with WebGL into one big picture, the way a Baldur's Gate area is seen:
   orthographic camera looking north, 48.6° above the ground, 40 px per metre (the NWN2 renders and the curbs use
   the same camera and light), the sun 45° high from the upper left, with shadows (a shadow map, softened).
   The picture is drawn in pieces (2048 px) and put together in a canvas, so big areas fit.
   Picture ↔ world: px = x·ppm, py = (top − sin48.6·y − cos48.6·z)·ppm  (top in metres, returned).
   Transparent textures: solid pixels first (they hide what is behind), then the soft edges blended on top.
   opts.grid {cell}: also, on a grid of cell × cell picture pixels, what a character standing there stands on (the walk
   triangle nearest the camera: its material, how lit it is, its depth) and how near the camera the drawn picture is
   there — read by nwn.js for the search map, the light map and the walls. */
const NWNRENDER=(()=>{
  const EL=48.6*Math.PI/180, SE=Math.sin(EL), CE=Math.cos(EL);
  const nrm=v=>{ const l=Math.hypot(...v)||1; return v.map(x=>x/l); };
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const SUN=nrm([-0.5,0.5,Math.SQRT1_2]);              // towards the sun: north-west, 45° high (shadows to the lower right)
  const VIEW=[0,-CE,SE];                               // towards the camera

  const VS=`#version 300 es
in vec3 aP; in vec3 aN; in vec2 aT;
uniform mat4 uVP, uLVP;
out vec3 vN; out vec2 vT; out vec4 vL; out float vZ;
void main(){ vZ=aP.z; vN=aN; vT=aT; vL=uLVP*vec4(aP+aN*0.03,1.0); gl_Position=uVP*vec4(aP,1.0); }`;
  const FS=`#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec2 vT; in vec4 vL; in float vZ;
uniform sampler2D uTex; uniform sampler2DShadow uSh;
uniform vec3 uSun, uView, uAmb, uDif, uTint; uniform float uCut, uMode, uShOn, uTexel, uAlpha, uShStr, uCatch, uBack, uTop;
out vec4 o;
float shadow(){
  vec3 p=vL.xyz/vL.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  float s=0.0;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++) s+=texture(uSh, vec3(p.xy+vec2(float(i),float(j))*uTexel, p.z-0.0004));
  return s/25.0;
}
void main(){
  if(vZ>uTop) discard;                                  // a chain that hangs from a ceiling nobody draws (v16.0.1)
  if(uCatch>0.0){ float c= uShOn>0.5? 1.0-shadow() : 0.0; float a=c*uCatch; if(a<0.004) discard; o=vec4(0.0,0.0,0.0,a); return; }   // a shadow catcher: only the shade
  vec4 t=texture(uTex,vT); t.rgb*=uTint; t.a*=uAlpha;
  if(uMode<0.5){ if(t.a<uCut) discard; t.a=1.0; } else { if(t.a>=uCut || t.a<0.01) discard; }
  if(uBack>0.5){ o=vec4(0.0,0.0,0.0,t.a); return; }
  vec3 n=normalize(vN); if(dot(n,uView)<0.0) n=-n;
  float ndl=max(dot(n,uSun),0.0);
  float sh= uShOn>0.5? mix(1.0, shadow(), uShStr) : 1.0;
  o=vec4(t.rgb*(uAmb+uDif*ndl*sh), t.a);
}`;
  const SVS=`#version 300 es
in vec3 aP; in vec2 aT; uniform mat4 uLVP; out vec2 vT;
void main(){ vT=aT; gl_Position=uLVP*vec4(aP,1.0); }`;
  const SFS=`#version 300 es
precision mediump float; in vec2 vT; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){ if(texture(uTex,vT).a<uCut) discard; o=vec4(1.0); }`;
  // grid passes: the walk triangles (material, light, depth) and the depth of the drawn picture, 16 bits in two bytes
  const PACK=`vec2 pack(float d){ float v=floor(clamp(d,0.0,1.0)*65535.0+0.5); float hi=floor(v/256.0); return vec2(hi, v-hi*256.0)/255.0; }`;
  const WVS=`#version 300 es
in vec3 aP; in vec3 aN; in float aM;
uniform mat4 uVP, uLVP;
out vec3 vN; out vec4 vL; flat out float vM;
void main(){ vN=aN; vM=aM; vL=uLVP*vec4(aP+aN*0.03,1.0); gl_Position=uVP*vec4(aP,1.0); }`;
  const WFS=`#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vN; in vec4 vL; flat in float vM;
uniform sampler2DShadow uSh; uniform vec3 uSun; uniform float uShOn, uTexel, uShStr;
out vec4 o;
${PACK}
float shadow(){
  vec3 p=vL.xyz/vL.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  float s=0.0;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++) s+=texture(uSh, vec3(p.xy+vec2(float(i),float(j))*uTexel, p.z-0.0004));
  return s/25.0;
}
void main(){
  vec3 n=normalize(vN); if(n.z<0.0) n=-n;
  float sh= uShOn>0.5? mix(1.0, shadow(), uShStr) : 1.0;
  o=vec4((vM+1.0)/255.0, max(dot(n,uSun),0.0)*sh, pack(gl_FragCoord.z));
}`;
  const DFS=`#version 300 es
precision highp float; in vec2 vT; uniform sampler2D uTex; uniform float uCut; out vec4 o;
${PACK}
void main(){ if(texture(uTex,vT).a<uCut) discard; o=vec4(0.0,0.0,pack(gl_FragCoord.z)); }`;

  // relief passes (v16, map/lighting.js): which way each pixel looks, and how high it is (16 bits: −16…48 m) with what is void in black
  const GFS=`#version 300 es
precision highp float; in vec3 vN; in vec2 vT; in float vZ; uniform sampler2D uTex; uniform vec3 uView, uTint; uniform float uCut, uWhat, uBack, uTop; out vec4 o;
void main(){ if(vZ>uTop || texture(uTex,vT).a<uCut) discard;
  if(uWhat<0.5){ vec3 n=normalize(vN); if(dot(n,uView)<0.0) n=-n; o=vec4(n*0.5+0.5,1.0); return; }
  vec3 c=textureLod(uTex,vT,4.0).rgb*uTint; float v=floor(clamp((vZ+16.0)/64.0,0.0,1.0)*65535.0+0.5), hi=floor(v/256.0);
  o=vec4(hi/255.0,(v-hi*256.0)/255.0, uBack>0.5||max(c.r,max(c.g,c.b))<0.03? 0.0 : 1.0, 1.0); }`;
  const GVS=`#version 300 es
in vec3 aP; in vec3 aN; in vec2 aT; uniform mat4 uVP; out vec3 vN; out vec2 vT; out float vZ;
void main(){ vN=aN; vT=aT; vZ=aP.z; gl_Position=uVP*vec4(aP,1.0); }`;

  const HANG=/^t[a-z0-9]{2}\d\d_(chain|rope)/;

  function program(gl, vs, fs){
    const sh=(t,src)=>{ const s=gl.createShader(t); gl.shaderSource(s,src); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p=gl.createProgram(); gl.attachShader(p,sh(gl.VERTEX_SHADER,vs)); gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));
    gl.bindAttribLocation(p,0,'aP'); gl.bindAttribLocation(p,1,'aN'); gl.bindAttribLocation(p,2,'aT'); gl.bindAttribLocation(p,3,'aM');
    gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u={}; const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); for(let i=0;i<n;i++){ const a=gl.getActiveUniform(p,i); u[a.name]=gl.getUniformLocation(p,a.name); }
    return {p,u};
  }
  // column-major matrix from 4 rows
  const rows=(r0,r1,r2,r3)=>new Float32Array([r0[0],r1[0],r2[0],r3[0], r0[1],r1[1],r2[1],r3[1], r0[2],r1[2],r2[2],r3[2], r0[3],r1[3],r2[3],r3[3]]);

  /* scene: NWNSCENE.build(…); R: the resources (for textures).
     opts: {ppm 40, shadows true, shadowStrength 0.75, bright 1, include(group) → bool, onProgress(text), chunk 2048,
            light 'bg' (warm sun of the other renders) | 'are' (the area's own colours),
            northTop false (the picture also shows what rises above the north edge; otherwise it ends there, as in BG),
            bg null (colour behind: '#000' fills what nothing covers; null leaves it see-through), shadowMax 8192,
            frame {x0, top (metres), W, H (px)}: the picture's own frame instead of the area's (a loose piece),
            back 'black': what is seen from behind comes out black, unless its texture has holes (the front walls of an
            interior: in the game, where backs are not drawn, only black is seen there),
            tex(name) → the texture (instead of reading it again), catch 0.45: how dark a shadow on a catcher group is} */
  async function render(scene, R, opts){
    opts=Object.assign({ppm:40, shadows:true, shadowStrength:0.75, bright:1, chunk:2048, light:'bg', northTop:false, bg:null, shadowMax:8192}, opts||{});
    const say=t=>{ if(opts.onProgress) opts.onProgress(t); };
    const ppm=opts.ppm, W=scene.W*10, H=scene.H*10, fr=opts.frame, fx0= fr? fr.x0 : 0;
    const top= fr? fr.top : opts.northTop? Math.max(SE*H, Math.min(scene.maxTop, SE*H+CE*20)) : SE*H;
    const outW= fr? fr.W : Math.round(W*ppm), outH= fr? fr.H : Math.round(top*ppm);
    const groups=scene.groups.filter(g=>!opts.include || opts.include(g));

    const cv=document.createElement('canvas'), CH=Math.min(opts.chunk, outW, outH)|0;
    cv.width=Math.min(CH,outW); cv.height=Math.min(CH,outH);
    const gl=cv.getContext('webgl2',{antialias:!opts.gbuf, premultipliedAlpha:false, preserveDrawingBuffer:true, alpha:true});
    if(!gl) throw new Error('Este navegador no tiene WebGL2');
    const prog=program(gl,VS,FS), sprog=program(gl,SVS,SFS);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');

    // textures
    say('texturas');
    const texCache=new Map(), white=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,white); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    const lost=gl.createTexture();                       // a texture that is nowhere: a dull stone colour, not a glaring white (v15.1)
    gl.bindTexture(gl.TEXTURE_2D,lost); gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,122,112,255]));
    const missing=[];
    for(const g of groups){
      if(!g.tex || texCache.has(g.tex)) continue;
      const t= opts.tex? await opts.tex(g.tex) : typeof NWNTEX!=='undefined'? await NWNTEX.load(R,g.tex) : null;
      if(!t){ texCache.set(g.tex,{tex:lost, alpha:false, txi:{}}); missing.push(g.tex); continue; }
      const tx=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tx);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,t.w,t.h,0,gl.RGBA,gl.UNSIGNED_BYTE,t.rgba);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      const clamp= t.txi && (t.txi.clamp==='1' || t.txi.clamp==='3');
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S, clamp? gl.CLAMP_TO_EDGE : gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T, clamp? gl.CLAMP_TO_EDGE : gl.REPEAT);
      if(aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      texCache.set(g.tex,{tex:tx, alpha:t.alpha, txi:t.txi||{}});
      await new Promise(r=>setTimeout(r,0));
    }
    // buffers
    say('geometría');
    const draws=[];
    for(const g of groups){
      const vao=gl.createVertexArray(); gl.bindVertexArray(vao);
      const buf=(data,loc,n)=>{ const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0); return b; };
      const bs=[buf(g.P,0,3), buf(g.N,1,3), buf(g.T,2,2)];
      const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,g.K,gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const tc= g.tex? texCache.get(g.tex) : {tex:white, alpha:false, txi:{}};
      const add= /additive/i.test(tc.txi.blending||'');
      draws.push({g, vao, bs, ib, n:g.K.length, itype: g.K instanceof Uint32Array? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
        tex:tc.tex, soft: tc.alpha || g.alpha<0.98 || add || !!g.catch, add, catch:!!g.catch, cast: g.cast && !add && g.alpha>0.5 && !g.catch});
    }

    // the light
    let amb, dif, soft=false;
    if(opts.light==='are'){ amb=scene.light.amb.map(x=>Math.max(x,0.18)); dif=scene.light.dif; }
    else if(scene.light.night){ amb=[0.16,0.18,0.26]; dif=[0.30,0.34,0.48]; }
    else if(!opts.gbuf && typeof LUZ!=='undefined' && LUZ.soft()){ amb=[0.74,0.74,0.76]; dif=[0.40,0.38,0.35]; soft=true; }      // the light is that of the map (map/lighting.js): here only the colours, with a hint of shape
    else { amb=[0.42,0.44,0.50]; dif=[1.0,0.93,0.80]; }
    amb=amb.map(x=>x*opts.bright); dif=dif.map(x=>x*opts.bright);
    const useSh= opts.shadows && !soft && !opts.gbuf && (scene.light.shadows || opts.light!=='are');

    // shadow map: the light's own orthographic view of the whole area
    const Rt=nrm(cross([0,0,1],SUN)), Up=cross(SUN,Rt), b=scene.box;
    let lx0=1e9,lx1=-1e9,ly0=1e9,ly1=-1e9,lz0=1e9,lz1=-1e9;
    for(const x of [b.x0,b.x1]) for(const y of [b.y0,b.y1]) for(const z of [b.z0,b.z1]){ const p=[x,y,z];
      const a=dot(p,Rt), c=dot(p,Up), d=dot(p,SUN); lx0=Math.min(lx0,a); lx1=Math.max(lx1,a); ly0=Math.min(ly0,c); ly1=Math.max(ly1,c); lz0=Math.min(lz0,d); lz1=Math.max(lz1,d); }
    const lsx=2/(lx1-lx0), lsy=2/(ly1-ly0), lsz=2/(lz1-lz0);
    const LVP=rows([Rt[0]*lsx,Rt[1]*lsx,Rt[2]*lsx,-lx0*lsx-1], [Up[0]*lsy,Up[1]*lsy,Up[2]*lsy,-ly0*lsy-1],
      [-SUN[0]*lsz,-SUN[1]*lsz,-SUN[2]*lsz, lz1*lsz-1], [0,0,0,1]);
    const maxT=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), opts.shadowMax);
    const ext=Math.max(lx1-lx0, ly1-ly0); let SS=Math.min(2048,maxT); while(SS<maxT && ext/SS>0.03) SS*=2;
    const shTex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,shTex);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SS,SS);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    gl.activeTexture(gl.TEXTURE0);
    if(useSh){
      say('sombras');
      const fb=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shTex,0);
      gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.viewport(0,0,SS,SS); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2,4);
      gl.useProgram(sprog.p); gl.uniformMatrix4fv(sprog.u.uLVP,false,LVP); gl.uniform1i(sprog.u.uTex,0); gl.uniform1f(sprog.u.uCut,0.5);
      for(const d of draws){ if(!d.cast) continue; gl.bindTexture(gl.TEXTURE_2D,d.tex); gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES,d.n,d.itype,0); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.deleteFramebuffer(fb);
    }

    // the picture, piece by piece
    const out=document.createElement('canvas'); out.width=outW; out.height=outH;
    const ctx=out.getContext('2d');
    if(opts.bg){ ctx.fillStyle=opts.bg; ctx.fillRect(0,0,outW,outH); }
    let d0=1e9,d1=-1e9; for(const y of [b.y0,b.y1]) for(const z of [b.z0,b.z1]){ const d=CE*y-SE*z; d0=Math.min(d0,d); d1=Math.max(d1,d); }
    d0-=1; d1+=1;
    gl.useProgram(prog.p);
    gl.uniformMatrix4fv(prog.u.uLVP,false,LVP); gl.uniform1i(prog.u.uTex,0); gl.uniform1i(prog.u.uSh,1);
    gl.uniform3fv(prog.u.uSun,SUN); gl.uniform3fv(prog.u.uView,VIEW); gl.uniform3fv(prog.u.uAmb,amb); gl.uniform3fv(prog.u.uDif,dif);
    gl.uniform1f(prog.u.uShOn, useSh?1:0); gl.uniform1f(prog.u.uTexel, 1/SS); gl.uniform1f(prog.u.uShStr, opts.shadowStrength); gl.uniform1f(prog.u.uCatch, 0);
    const topOf=d=> (scene.interior||scene.light.interior) && HANG.test(d.g.tex||'')? 4 : 1e6;
    if(opts.gbuf){ const gb=relief(); free(); return { ...gb, ppm, top, fx0, w:outW, h:outH, scene, toPx:(x,y,z)=>[(x-fx0)*ppm, (top-SE*y-CE*(z||0))*ppm] }; }
    const nx= opts.picture===false? 0 : Math.ceil(outW/cv.width), ny=Math.ceil(outH/cv.height);
    for(let cy=0;cy<ny && nx;cy++) for(let cx=0;cx<nx;cx++){
      say('dibujo '+(cy*nx+cx+1)+'/'+(nx*ny));
      const X0=cx*cv.width, Y0=cy*cv.height, cw=cv.width, ch=cv.height;
      // clip x = 2(ppm·x − X0)/cw − 1 ; clip y = 1 − 2(ppm(top − SE·y − CE·z) − Y0)/ch ; clip z from the depth (CE·y − SE·z)
      const kx=2*ppm/cw, ky=2*ppm/ch, kz=2/(d1-d0);
      const VP=rows([kx,0,0,-2*(X0+ppm*fx0)/cw-1], [0,ky*SE,ky*CE, 1-(2*(ppm*top-Y0))/ch], [0,CE*kz,-SE*kz,-d0*kz-1], [0,0,0,1]);
      gl.uniformMatrix4fv(prog.u.uVP,false,VP);
      gl.viewport(0,0,cw,ch); gl.clearColor(0,0,0,0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
      // 1) solid pixels
      gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(prog.u.uMode,0);
      const solid=back=>{ for(const d of draws){ if(d.add || d.catch || (back && d.soft)) continue; const bk=opts.back==='black' && !d.soft;
          if(bk){ gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.cullFace(back? gl.FRONT : gl.BACK); } else gl.disable(gl.CULL_FACE);
          gl.uniform1f(prog.u.uTop, topOf(d)); gl.uniform1f(prog.u.uCut, d.soft? 0.9 : 0.0); gl.uniform1f(prog.u.uAlpha, d.g.alpha<0.98? d.g.alpha : 1);
          gl.uniform3fv(prog.u.uTint, d.g.tint); gl.bindTexture(gl.TEXTURE_2D,d.tex); gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES,d.n,d.itype,0); }
        gl.disable(gl.CULL_FACE); };
      gl.uniform1f(prog.u.uBack,0); solid(false);
      // the backs in black, a hair behind (a leaf made of two faces, one on each side, keeps the one that faces the camera)
      if(opts.back==='black'){ gl.uniform1f(prog.u.uBack,1); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0,4); gl.depthFunc(gl.LESS); solid(true); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthFunc(gl.LEQUAL); gl.uniform1f(prog.u.uBack,0); }
      // 2) soft edges and see-through parts, blended
      gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(prog.u.uMode,1);
      // shadow catchers first (the floor left out of a piece: only its shade), then the rest
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(prog.u.uTop, 1e6); gl.uniform1f(prog.u.uCatch, opts.catch==null? 0.45 : opts.catch);
      for(const d of draws){ if(!d.catch) continue; gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES,d.n,d.itype,0); }
      gl.uniform1f(prog.u.uCatch, 0);
      for(const d of draws){ if(!d.soft || d.catch) continue; gl.uniform1f(prog.u.uTop, topOf(d));
        if(d.add){ gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ZERO,gl.ONE); gl.uniform1f(prog.u.uCut,2.0); }
        else { gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(prog.u.uCut,0.9); }
        gl.uniform1f(prog.u.uAlpha, d.g.alpha<0.98? d.g.alpha : 1);
        gl.uniform3fv(prog.u.uTint, d.g.tint); gl.bindTexture(gl.TEXTURE_2D,d.tex); gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES,d.n,d.itype,0); }
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.finish();
      ctx.drawImage(cv, 0,0,cw,ch, X0,Y0,cw,ch);
      await new Promise(r=>setTimeout(r,0));
    }
    // the grid: where a character stands, and how near the camera the picture is
    let grid=null;
    if(opts.grid && scene.walk && scene.walk.M.length){
      say('mapa de búsqueda');
      const maxRB=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
      let cell=Math.max(1, opts.grid.cell||4); while(Math.ceil(outW/cell)>Math.min(4096,maxRB) || Math.ceil(outH/cell)>Math.min(4096,maxRB)) cell*=2;
      const gw=Math.ceil(outW/cell), gh=Math.ceil(outH/cell);
      const kx=2*ppm/(gw*cell), ky=2*ppm/(gh*cell), kz=2/(d1-d0);
      const GVP=rows([kx,0,0,-1-kx*fx0], [0,ky*SE,ky*CE, 1-(2*ppm*top)/(gh*cell)], [0,CE*kz,-SE*kz,-d0*kz-1], [0,0,0,1]);
      const tex=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex); gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,gw,gh);
      const rb=gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER,rb); gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gw,gh);
      const fb=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);
      gl.viewport(0,0,gw,gh); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE);
      const read=()=>{ const px=new Uint8Array(gw*gh*4); gl.readPixels(0,0,gw,gh,gl.RGBA,gl.UNSIGNED_BYTE,px);
        const out=new Uint8Array(px.length), r=gw*4; for(let y=0;y<gh;y++) out.set(px.subarray(y*r,y*r+r),(gh-1-y)*r); return out; };
      // 1) walk triangles, flat: each vertex carries its triangle's normal and material
      const WPs=scene.walk.P, WMs=scene.walk.M, nF=WMs.length, P=new Float32Array(nF*9), N=new Float32Array(nF*9), Mt=new Float32Array(nF*3);
      for(let f=0;f<nF;f++){ const o=f*9; P.set(WPs.subarray(o,o+9),o);
        const ux=P[o+3]-P[o], uy=P[o+4]-P[o+1], uz=P[o+5]-P[o+2], vx=P[o+6]-P[o], vy=P[o+7]-P[o+1], vz=P[o+8]-P[o+2];
        let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx; const l=Math.hypot(nx,ny,nz)||1; nx/=l; ny/=l; nz/=l;
        for(let c=0;c<3;c++){ N[o+c*3]=nx; N[o+c*3+1]=ny; N[o+c*3+2]=nz; Mt[f*3+c]=WMs[f]; } }
      const wp=program(gl,WVS,WFS), vao=gl.createVertexArray(); gl.bindVertexArray(vao);
      const bufs=[[P,0,3],[N,1,3],[Mt,3,1]].map(([data,loc,n])=>{ const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0); return b; });
      gl.useProgram(wp.p); gl.uniformMatrix4fv(wp.u.uVP,false,GVP); gl.uniformMatrix4fv(wp.u.uLVP,false,LVP); gl.uniform1i(wp.u.uSh,1);
      gl.uniform3fv(wp.u.uSun,SUN); gl.uniform1f(wp.u.uShOn,useSh?1:0); gl.uniform1f(wp.u.uTexel,1/SS); gl.uniform1f(wp.u.uShStr,opts.shadowStrength);
      gl.clearColor(0,0,1,1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES,0,nF*3);
      const W=read();
      gl.bindVertexArray(null); gl.deleteVertexArray(vao); bufs.forEach(b=>gl.deleteBuffer(b));
      // 2) depth of the drawn picture (see-through pixels left out)
      const dp=program(gl,SVS.replace('uLVP','uVP').replace('uLVP','uVP'),DFS);
      gl.useProgram(dp.p); gl.uniformMatrix4fv(dp.u.uVP,false,GVP); gl.uniform1i(dp.u.uTex,0); gl.uniform1f(dp.u.uCut,0.5);
      gl.clearColor(0,0,1,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      for(const d of draws){ if(d.add || d.catch) continue; gl.bindTexture(gl.TEXTURE_2D,d.tex); gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES,d.n,d.itype,0); }
      const V=read();
      gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); gl.deleteTexture(tex);
      const n=gw*gh, mat=new Uint8Array(n), lit=new Uint8Array(n), dw=new Uint16Array(n), dv=new Uint16Array(n);
      for(let i=0;i<n;i++){ mat[i]=W[i*4]; lit[i]=W[i*4+1]; dw[i]=W[i*4+2]*256+W[i*4+3]; dv[i]=V[i*4+2]*256+V[i*4+3]; }
      grid={cell, gw, gh, mat, lit, dw, dv, d0, d1};
    }
    // the relief of the picture: two canvases, the same size
    function relief(){
      const gp=program(gl,GVS,GFS), res=[];
      gl.useProgram(gp.p); gl.uniform1i(gp.u.uTex,0); gl.uniform3fv(gp.u.uView,VIEW); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
      for(const what of [0,1]){ const o2=document.createElement('canvas'); o2.width=outW; o2.height=outH; const c2=o2.getContext('2d',{willReadFrequently:true}); gl.uniform1f(gp.u.uWhat,what);
        for(let Y0=0;Y0<outH;Y0+=cv.height) for(let X0=0;X0<outW;X0+=cv.width){ const cw=cv.width, ch=cv.height, kx=2*ppm/cw, ky=2*ppm/ch, kz=2/(d1-d0);
          gl.uniformMatrix4fv(gp.u.uVP,false,rows([kx,0,0,-2*(X0+ppm*fx0)/cw-1], [0,ky*SE,ky*CE, 1-(2*(ppm*top-Y0))/ch], [0,CE*kz,-SE*kz,-d0*kz-1], [0,0,0,1]));
          gl.viewport(0,0,cw,ch); gl.clearColor(0,0,0,0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LEQUAL);
          for(const back of opts.back==='black'? [0,1] : [0]){ gl.uniform1f(gp.u.uBack,back); if(back){ gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0,4); gl.depthFunc(gl.LESS); }
            for(const d of draws){ if(d.add || d.catch || (back && d.soft) || d.g.alpha<0.5) continue; if(opts.back==='black' && !d.soft){ gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.cullFace(back? gl.FRONT : gl.BACK); } else gl.disable(gl.CULL_FACE);
              gl.uniform1f(gp.u.uTop, topOf(d)); gl.uniform1f(gp.u.uCut, d.soft? 0.5 : 0.0); gl.uniform3fv(gp.u.uTint, d.g.tint); gl.bindTexture(gl.TEXTURE_2D,d.tex); gl.bindVertexArray(d.vao); gl.drawElements(gl.TRIANGLES,d.n,d.itype,0); }
            gl.disable(gl.POLYGON_OFFSET_FILL); }
          gl.finish(); c2.drawImage(cv,0,0,cw,ch,X0,Y0,cw,ch); }
        res.push(o2); }
      gl.disable(gl.CULL_FACE); return {n:res[0], z:res[1]};
    }
    // free the GPU
    function free(){
    for(const d of draws){ gl.deleteVertexArray(d.vao); d.bs.forEach(x=>gl.deleteBuffer(x)); gl.deleteBuffer(d.ib); }
    for(const t of texCache.values()) if(t.tex!==white && t.tex!==lost) gl.deleteTexture(t.tex);
    gl.deleteTexture(white); gl.deleteTexture(lost); gl.deleteTexture(shTex);
    const lose=gl.getExtension('WEBGL_lose_context'); if(lose) lose.loseContext(); }
    free();
    return { canvas:out, ppm, top, fx0, w:outW, h:outH, shadowSize:SS, missing, grid, light:{amb, dif},
      toPx:(x,y,z)=>[(x-fx0)*ppm, (top-SE*y-CE*(z||0))*ppm] };
  }
  return { render, EL, SUN };
})();
if(typeof module!=='undefined') module.exports=NWNRENDER;
