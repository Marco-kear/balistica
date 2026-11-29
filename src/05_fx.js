/* ===================== EFFETTI: atmosfera, billboard illuminati, particelle, esplosioni, audio ===================== */
/* Nebbia atmosferica: densità esponenziale con la quota (prospettiva aerea fisica).
   THREE.Fog viene usato come contenitore: near = densità al livello del mare (1/m), far = altezza di scala (m). */
const ATMO={uFogSun:{value:new THREE.Vector3(0,1,0)},uFogSunCol:{value:new THREE.Color(1,.85,.6)}};
const LIGHT={uSunV:{value:new THREE.Vector3(0,1,0)},uSunC:{value:new THREE.Color(1,1,1)},uAmb:{value:new THREE.Color(.3,.35,.42)}};
const WIND={x:0,z:0};const FXT={value:0};
THREE.ShaderChunk.fog_pars_vertex=`#ifdef USE_FOG
varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex=`#ifdef USE_FOG
vFogW=cameraPosition+transpose(mat3(viewMatrix))*mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment=`#ifdef USE_FOG
uniform vec3 fogColor; varying vec3 vFogW; uniform float fogNear; uniform float fogFar;
#ifdef FOG_EXP2
uniform float fogDensity;
#endif
#ifdef FOG_SUN
uniform vec3 uFogSun; uniform vec3 uFogSunCol;
#endif
#endif`;
THREE.ShaderChunk.fog_fragment=`#ifdef USE_FOG
{vec3 fr=vFogW-cameraPosition;float fd=length(fr);float H=fogFar;
float h0=max(cameraPosition.y,0.),h1=max(vFogW.y,0.);float dh=h1-h0;float e0=exp(-h0/H);
float od=abs(dh)>1.?fogNear*fd*(e0-exp(-h1/H))*H/dh:fogNear*fd*e0;
float fogFactor=1.-exp(-od);vec3 fcol=fogColor;
#ifdef FOG_SUN
float sg=max(dot(fr/max(fd,1.),uFogSun),0.);fcol=mix(fcol,uFogSunCol,pow(sg,5.)*.8+pow(sg,40.)*.4);
#endif
gl_FragColor.rgb=mix(gl_FragColor.rgb,fcol,fogFactor);}
#endif`;

const ATLAS=(()=>{const S=512,cv=document.createElement('canvas');cv.width=cv.height=S*2;const g=cv.getContext('2d');
  const cell=(t,fn)=>{const cx=t%2,cy=Math.floor(t/2);g.save();g.translate(cx*S,(1-cy)*S);g.beginPath();g.rect(0,0,S,S);g.clip();fn(g);g.restore()};
  const soft=(r0)=>{g.globalCompositeOperation='destination-in';const m=g.createRadialGradient(S/2,S/2,S*r0,S/2,S/2,S*.5);m.addColorStop(0,'#000');m.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=m;g.fillRect(0,0,S,S);g.globalCompositeOperation='source-over'};
  const blobs=(seed,k,spread,rmin,rmax,a0,flat)=>{const r=mulberry(seed);for(let i=0;i<k;i++){const a=r()*Math.PI*2,d=Math.pow(r(),.6)*S*spread,x=S/2+Math.cos(a)*d,y=S/2+Math.sin(a)*d*(flat?.62:.85)-(flat?S*.04:0),rad=S*(rmin+r()*(rmax-rmin));
      const gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,`rgba(255,255,255,${a0})`);gr.addColorStop(.55,`rgba(255,255,255,${a0*.5})`);gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,S,S)}};
  // 0,1: nubi cumuliformi; 2: fumo; 3: fuoco
  cell(0,g=>{blobs(3,34,.26,.07,.17,.4,true);blobs(31,60,.3,.03,.07,.25,true);soft(.26)});
  cell(1,g=>{blobs(17,26,.24,.09,.19,.42,false);blobs(47,70,.3,.025,.06,.22,false);soft(.24)});
  cell(2,g=>{blobs(5,30,.2,.08,.17,.36,false);blobs(53,90,.28,.02,.05,.24,false);soft(.2)});
  cell(3,g=>{const r=mulberry(9);const gr=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);gr.addColorStop(0,'rgba(255,255,240,1)');gr.addColorStop(.18,'rgba(255,230,150,.95)');gr.addColorStop(.45,'rgba(255,140,40,.6)');gr.addColorStop(1,'rgba(120,30,0,0)');g.fillStyle=gr;g.fillRect(0,0,S,S);
    for(let i=0;i<18;i++){const a=r()*7,d=r()*S*.2,x=S/2+Math.cos(a)*d,y=S/2+Math.sin(a)*d,rad=S*(.05+r()*.12);const q=g.createRadialGradient(x,y,0,x,y,rad);q.addColorStop(0,'rgba(255,240,200,.5)');q.addColorStop(1,'rgba(255,120,20,0)');g.fillStyle=q;g.fillRect(0,0,S,S)}});
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t})();

/* billboard instanziati: 'lit' = illuminati dal sole (nubi, fumo), 'add' = additivi (fuoco), 'flat' = non illuminati */
class Billboards{
  constructor(cap,mode){
    this.cap=cap;this.n=0;const additive=mode==='add',lit=mode==='lit';
    const base=new THREE.PlaneGeometry(1,1);
    const g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.getAttribute('position'));g.setAttribute('uv',base.getAttribute('uv'));
    this.pos=new Float32Array(cap*3);this.col=new Float32Array(cap*4);this.sz=new Float32Array(cap*4);
    this.aPos=new THREE.InstancedBufferAttribute(this.pos,3).setUsage(THREE.DynamicDrawUsage);
    this.aCol=new THREE.InstancedBufferAttribute(this.col,4).setUsage(THREE.DynamicDrawUsage);
    this.aSz=new THREE.InstancedBufferAttribute(this.sz,4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos',this.aPos);g.setAttribute('iCol',this.aCol);g.setAttribute('iSz',this.aSz);g.instanceCount=0;
    const mat=new THREE.ShaderMaterial({uniforms:Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{uMap:{value:null},uNoiseT:{value:null},uRound:{value:.85}}]),ATMO,LIGHT,{uTime:FXT}),fog:!additive,transparent:true,depthWrite:false,
      defines:Object.assign({FOG_SUN:''},lit?{LIT:''}:{}),
      blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,
      vertexShader:`#include <common>
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iSz; varying vec2 vUv; varying vec4 vCol; varying vec2 vQ; varying vec2 vCS; varying float vSeed;
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main(){
  vec4 mvPosition=modelViewMatrix*vec4(iPos,1.);
  float c=cos(iSz.z),s=sin(iSz.z); vec2 q=position.xy*2.; vec2 p=position.xy*iSz.xy; p=vec2(c*p.x-s*p.y,s*p.x+c*p.y); mvPosition.xy+=p;
  vQ=vec2(c*q.x-s*q.y,s*q.x+c*q.y); vCS=vec2(c,s); vSeed=fract(iSz.z*.1591+iPos.x*.0013+iPos.z*.0017);
  gl_Position=projectionMatrix*mvPosition;
  float t=iSz.w; vec2 cell=vec2(mod(t,2.),floor(t/2.)); vUv=(uv*.992+.004+cell)*.5; vCol=iCol;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`,
      fragmentShader:`#include <common>
uniform sampler2D uMap; uniform sampler2D uNoiseT; uniform float uTime; uniform float uRound; uniform vec3 uSunV,uSunC,uAmb; varying vec2 vUv; varying vec4 vCol; varying vec2 vQ; varying vec2 vCS; varying float vSeed;
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main(){
  #include <logdepthbuf_fragment>
  // turbolenza animata e bordi sfilacciati che si erodono mentre la particella svanisce
  vec2 nuv=vQ*.32+vec2(vSeed*7.13,vSeed*3.71);
  float nz=texture2D(uNoiseT,nuv+vec2(uTime*.013,uTime*.021)).r*.6+texture2D(uNoiseT,nuv*2.7-vec2(uTime*.031,uTime*.017)).g*.4;
  vec4 t=texture2D(uMap,vUv+(nz-.5)*.03);
  float a=t.a*vCol.a;
  a*=smoothstep(0.,.42,t.a*1.7-(1.-vCol.a)*.5+(nz-.5)*.55);
  if(a<.004)discard;
#ifdef LIT
  float e=.005;
  float ax=texture2D(uMap,vUv+vec2(e,0.)).a-texture2D(uMap,vUv-vec2(e,0.)).a, ay=texture2D(uMap,vUv+vec2(0.,e)).a-texture2D(uMap,vUv-vec2(0.,e)).a;
  vec2 gr=vec2(vCS.x*ax-vCS.y*ay,vCS.y*ax+vCS.x*ay);
  vec3 n=normalize(vec3(vQ*uRound-gr*4.,.55+.7*t.a));
  float dif=clamp(dot(n,uSunV)*.6+.4,0.,1.);
  float fwd=pow(max(-uSunV.z,0.),4.)*(1.-smoothstep(0.,.55,t.a))*1.4;
  vec3 col=vCol.rgb*(uAmb+uSunC*(dif*(.55+.45*t.a)+fwd));
  gl_FragColor=vec4(col,a);
#else
  gl_FragColor=vec4(t.rgb*vCol.rgb*(.65+.7*nz),a);
#endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`});
    mat.uniforms.uMap.value=ATLAS;mat.uniforms.uNoiseT.value=noiseTex;
    this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.geo=g;this.mat=mat;
  }
  set(i,x,y,z,sx,sy,rot,tex,r,gg,b,a){const p=i*3,c=i*4;this.pos[p]=x;this.pos[p+1]=y;this.pos[p+2]=z;this.sz[c]=sx;this.sz[c+1]=sy;this.sz[c+2]=rot;this.sz[c+3]=tex;this.col[c]=r;this.col[c+1]=gg;this.col[c+2]=b;this.col[c+3]=a}
  commit(n){this.n=n;this.geo.instanceCount=n;this.aPos.needsUpdate=this.aCol.needsUpdate=this.aSz.needsUpdate=true}
}

/* ---- esplosioni "filmate": sequenza animata 8×8 fotogrammi generata una volta sulla GPU ----
   R = densità, G = calore (fuoco), B = illuminazione interna del volume */
let FLIP_TEX=null;
function makeFlipbook(renderer){
  if(FLIP_TEX)return FLIP_TEX;
  try{
    const rt=new THREE.WebGLRenderTarget(1024,1024,{type:THREE.UnsignedByteType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false});
    const mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`precision highp float;varying vec2 vUv;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.5;}return s;}
float T;
float rad(){return .26+.5*(1.-exp(-T*4.2));}
vec3 ctr(){return vec3(0.,-.3+.38*T,0.);}
// volume: sfera che si espande e sale, deformata da rigonfiamenti turbolenti
float dens(vec3 p){
  vec3 q=p-ctr();float r=length(q*vec3(1.,1.12,1.))/rad();
  float b=fbm(p*2.6+vec3(0.,-T*2.2,T*1.3));float c=1.-abs(2.*n(p*7.3+vec3(T*1.7,-T*3.,0.))-1.);
  float d=1.-r+(b-.48)*1.2+(c-.5)*.28;
  return clamp(d*3.2,0.,1.)*(1.-smoothstep(.55,1.,T)*.8);
}
void main(){
  vec2 cell=floor(vUv*8.);vec2 l=fract(vUv*8.);T=(cell.x+cell.y*8.)/63.;
  vec2 p=(l-.5)*1.75;
  float edge=1.-smoothstep(.8,.97,max(abs(l.x-.5),abs(l.y-.5))*2.);
  vec3 L=normalize(vec3(.35,.85,.4));
  float tr=1.,lit=0.,em=0.;const int NS=14;float ds=2.2/float(NS);
  for(int k=0;k<NS;k++){
    vec3 x=vec3(p,-1.1+(float(k)+.5)*ds);
    float d=dens(x);if(d<.01)continue;
    float a=1.-exp(-d*ds*5.5);
    float sh=exp(-dens(x+L*.16)*2.6-dens(x+L*.42)*1.7);
    float core=1.-length(x-ctr())/(rad()*.85);
    float temp=clamp(core*1.5+(fbm(x*3.1+T*5.)-.5)*1.1-T*5.2+.45,0.,1.);
    lit+=tr*a*(.12+.88*sh);em+=tr*a*temp;tr*=1.-a;if(tr<.02)break;
  }
  float op=(1.-tr)*edge;
  gl_FragColor=vec4(op,clamp(em/max(op,.05),0.,1.)*step(.01,op),clamp(lit/max(1.-tr,.05),0.,1.),1.);
}`});
    const sc=new THREE.Scene();sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat));const cam=new THREE.Camera();
    const prev=renderer.getRenderTarget();renderer.setRenderTarget(rt);renderer.render(sc,cam);renderer.setRenderTarget(prev);mat.dispose();
    FLIP_TEX=rt.texture;
  }catch(e){FLIP_TEX=null}
  return FLIP_TEX;
}
class FlipBB{
  constructor(cap){
    this.cap=cap;const base=new THREE.PlaneGeometry(1,1);const g=new THREE.InstancedBufferGeometry();g.index=base.index;g.setAttribute('position',base.getAttribute('position'));g.setAttribute('uv',base.getAttribute('uv'));
    this.pos=new Float32Array(cap*3);this.col=new Float32Array(cap*4);this.sz=new Float32Array(cap*4);this.hx=new Float32Array(cap*2);
    const A=(a,n)=>new THREE.InstancedBufferAttribute(a,n).setUsage(THREE.DynamicDrawUsage);
    this.aPos=A(this.pos,3);this.aCol=A(this.col,4);this.aSz=A(this.sz,4);this.aH=A(this.hx,2);
    g.setAttribute('iPos',this.aPos);g.setAttribute('iCol',this.aCol);g.setAttribute('iSz',this.aSz);g.setAttribute('iH',this.aH);g.instanceCount=0;
    const mat=new THREE.ShaderMaterial({uniforms:Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{uFlip:{value:null}}]),ATMO,LIGHT),fog:true,transparent:true,depthWrite:false,defines:{FOG_SUN:''},
      vertexShader:`#include <common>
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iSz; attribute vec2 iH; varying vec2 vUv; varying vec4 vCol; varying vec2 vH;
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main(){
  vec4 mvPosition=modelViewMatrix*vec4(iPos,1.);
  float c=cos(iSz.z),s=sin(iSz.z); vec2 p=position.xy*iSz.xy; p=vec2(c*p.x-s*p.y,s*p.x+c*p.y); mvPosition.xy+=p; mvPosition.y+=iH.y*.36*iSz.y;
  gl_Position=projectionMatrix*mvPosition; vUv=uv; vCol=iCol; vH=vec2(iSz.w,iH.x);
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`,
      fragmentShader:`#include <common>
uniform sampler2D uFlip; uniform vec3 uSunV,uSunC,uAmb; varying vec2 vUv; varying vec4 vCol; varying vec2 vH;
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main(){
  #include <logdepthbuf_fragment>
  float fr=clamp(vH.x,0.,1.)*62.999;float f0=floor(fr),fa=fr-f0;float f1=min(f0+1.,63.);
  vec2 l=clamp(vUv,.004,.996);
  vec4 s=mix(texture2D(uFlip,(vec2(mod(f0,8.),floor(f0/8.))+l)/8.),texture2D(uFlip,(vec2(mod(f1,8.),floor(f1/8.))+l)/8.),fa);
  float a=s.r*vCol.a; if(a<.004)discard;
  float heat=clamp(s.g*vH.y,0.,1.);
  vec3 smoke=vCol.rgb*(uAmb*(.55+.45*s.b)+uSunC*s.b*1.15);
  vec3 fire=mix(vec3(.9,.18,.02),vec3(1.,.55,.16),smoothstep(.15,.55,heat));fire=mix(fire,vec3(1.,.9,.66),smoothstep(.65,1.,heat));
  vec3 col=mix(smoke,fire*(1.3+3.8*heat),smoothstep(.04,.4,heat));
  gl_FragColor=vec4(col,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`});
    this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.geo=g;this.mat=mat;this.mesh.renderOrder=5;
  }
  set(i,x,y,z,sx,sy,rot,t,r,gg,b,a,heat,anc){const p=i*3,c=i*4;this.pos[p]=x;this.pos[p+1]=y;this.pos[p+2]=z;this.sz[c]=sx;this.sz[c+1]=sy;this.sz[c+2]=rot;this.sz[c+3]=t;this.col[c]=r;this.col[c+1]=gg;this.col[c+2]=b;this.col[c+3]=a;this.hx[i*2]=heat;this.hx[i*2+1]=anc||0}
  commit(n){this.geo.instanceCount=n;this.aPos.needsUpdate=this.aCol.needsUpdate=this.aSz.needsUpdate=this.aH.needsUpdate=true}
}

/* ---- sistema particellare ---- */
class Particles{
  constructor(scene){
    this.norm=new Billboards(3000,'lit');this.add=new Billboards(1600,'add');this.norm.mat.uniforms.uRound.value=.4;
    this.norm.mesh.renderOrder=5;this.add.mesh.renderOrder=6;
    scene.add(this.norm.mesh,this.add.mesh);
    this.flip=new FlipBB(260);this.flip.mesh.visible=false;scene.add(this.flip.mesh);
    this.P=[];this.A=[];this.F=[];this.emitters=[];
  }
  spawn(o){if(o.flip&&!this.flip.mat.uniforms.uFlip.value)return;const arr=o.flip?this.F:o.add?this.A:this.P;if(arr.length>=(o.flip?260:o.add?1600:3000))arr.shift();
    arr.push({x:o.x,y:o.y,z:o.z,vx:o.vx||0,vy:o.vy||0,vz:o.vz||0,life:(o.age||0)*o.life,max:o.life,s0:o.s0,s1:o.s1,a:o.a??1,r:o.r??1,g:o.g??1,b:o.b??1,tex:o.tex??2,rot:o.rot??Math.random()*6.28,vr:(Math.random()-.5)*(o.spin??.5),grav:o.grav||0,drag:o.drag??1,rise:o.rise||0,fadeIn:o.fadeIn??.08,ar:o.ar||1,cool:o.cool||0,wind:o.wind??(o.add?0:1),fade:o.fade??1,wait:o.delay||0,heat:o.heat||0,sp:o.speed||1,anc:o.anchor||0})}
  clear(){this.P.length=0;this.A.length=0;this.F.length=0;this.emitters.length=0}
  update(dt,cam){
    for(const e of this.emitters){e.acc+=dt*e.rate;while(e.acc>1){e.acc--;e.fn(e)}if(e.life!=null){e.life-=dt;if(e.life<0)e.dead=true}}
    this.emitters=this.emitters.filter(e=>!e.dead);
    const step=(arr)=>{for(let i=arr.length-1;i>=0;i--){const p=arr[i];if(p.wait>0){p.wait-=dt;continue}p.life+=dt;if(p.life>=p.max){arr.splice(i,1);continue}
      const dr=Math.exp(-p.drag*dt);p.vx*=dr;p.vy=p.vy*dr-p.grav*dt+p.rise*dt;p.vz*=dr;
      const w=p.wind*Math.min(1,p.life/2.5);p.x+=(p.vx+WIND.x*w)*dt;p.y+=p.vy*dt;p.z+=(p.vz+WIND.z*w)*dt;p.rot+=p.vr*dt}};
    step(this.P);step(this.A);step(this.F);
    const P=this.P;for(const p of P)p.d=(p.x-cam.x)**2+(p.y-cam.y)**2+(p.z-cam.z)**2;
    P.sort((a,b)=>b.d-a.d);
    const F=this.F;for(const p of F)p.d=(p.x-cam.x)**2+(p.y-cam.y)**2+(p.z-cam.z)**2;F.sort((a,b)=>b.d-a.d);
    const write=(bb,arr)=>{let n=0;for(const p of arr){if(p.wait>0)continue;const t=p.life/p.max;const s=lerp(p.s0,p.s1,1-Math.pow(1-t,2.2));
        const a=p.a*Math.min(1,t/p.fadeIn)*Math.pow(1-t,p.fade);
        let r=p.r,g=p.g,b=p.b;if(p.cool){const k=Math.min(1,t*p.cool);r=lerp(r,.5,k);g=lerp(g,.12,k);b=lerp(b,.02,k)}
        bb.set(n++,p.x,p.y,p.z,s*p.ar,s,p.rot,p.tex,r,g,b,a)}bb.commit(n)};
    write(this.norm,P);write(this.add,this.A);
    {let n=0;for(const p of F){if(p.wait>0)continue;const t=p.life/p.max;const s=lerp(p.s0,p.s1,1-Math.pow(1-t,2.6));const a=p.a*Math.min(1,t/p.fadeIn);
      this.flip.set(n++,p.x,p.y,p.z,s*p.ar,s,p.rot,Math.min(1,t*p.sp),p.r,p.g,p.b,a,p.heat,p.anc)}this.flip.commit(n);this.flip.mesh.visible=n>0}
  }
}

/* ---- detriti con scie di fumo ---- */
class Debris{
  constructor(scene,parts){
    this.parts=parts;this.cap=300;this.mesh=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.6,0),new THREE.MeshStandardMaterial({color:0x3a342c,roughness:1}),this.cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.count=0;this.mesh.frustumCulled=false;this.mesh.castShadow=true;scene.add(this.mesh);
    this.D=[];this.o=new THREE.Object3D();
  }
  spawn(x,y,z,n,power,col){for(let i=0;i<n;i++){if(this.D.length>=this.cap)this.D.shift();const sp=(18+Math.random()*65)*power;const a=Math.random()*6.28,el=.35+Math.random()*1.1;
    this.D.push({x,y:y+1,z,vx:Math.cos(a)*Math.cos(el)*sp,vy:Math.sin(el)*sp,vz:Math.sin(a)*Math.cos(el)*sp,rx:0,ry:0,rz:0,wr:(Math.random()-.5)*20,s:.25+Math.random()*1.3*power,rest:false,t:0,trail:Math.random()<.35,acc:0,col})}}
  update(dt,map){let n=0;for(let i=this.D.length-1;i>=0;i--){const d=this.D[i];d.t+=dt;if(d.t>40){this.D.splice(i,1);continue}
      if(!d.rest){d.vy-=G*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;d.rx+=d.wr*dt;d.rz+=d.wr*.7*dt;
        if(d.trail&&d.t<2.8){d.acc+=dt;while(d.acc>.035){d.acc-=.035;this.parts.spawn({x:d.x,y:d.y,z:d.z,life:2.5+Math.random()*1.5,s0:.6+d.s,s1:3+d.s*3,tex:2,r:.16,g:.15,b:.14,a:.55,drag:1,fade:1.5})}}
        const gy=map?map.groundAt(d.x,d.z):0;if(d.y<gy+d.s*.3){d.y=gy+d.s*.3;if(Math.abs(d.vy)<4){d.rest=true}else{d.vy*=-.3;d.vx*=.5;d.vz*=.5;
          this.parts.spawn({x:d.x,y:gy+.5,z:d.z,vx:rv()*3,vy:1,vz:rv()*3,life:2,s0:1,s1:4+d.s*3,tex:2,r:d.col[0],g:d.col[1],b:d.col[2],a:.5,drag:2})}}}
      this.o.position.set(d.x,d.y,d.z);this.o.rotation.set(d.rx,d.ry,d.rz);this.o.scale.set(d.s,d.s*.55,d.s*.8);this.o.updateMatrix();this.mesh.setMatrixAt(n++,this.o.matrix)}
    this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true}
  clear(){this.D.length=0}
}

/* ---- audio sintetizzato ---- */
const AUD={ctx:null,nb:null,master:null,on:store.get('audio',true),fl:null};
function audioInit(){try{if(!AUD.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;AUD.ctx=new C();const c=AUD.ctx;AUD.nb=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=AUD.nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  AUD.master=c.createGain();AUD.master.gain.value=AUD.on?1:0;const comp=c.createDynamicsCompressor();AUD.master.connect(comp).connect(c.destination)}if(AUD.ctx.state==='suspended')AUD.ctx.resume()}catch(e){AUD.ctx=null}}
function noiseSrc(){const n=AUD.ctx.createBufferSource();n.buffer=AUD.nb;n.loop=true;return n}
function sfxBoom(vol,dur,cut,delay=0){const c=AUD.ctx;if(!c)return;const t=c.currentTime+delay;const n=noiseSrc();const f=c.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(cut,t);f.frequency.exponentialRampToValueAtTime(50,t+dur);
  const g=c.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+dur);n.connect(f).connect(g).connect(AUD.master);n.start(t);n.stop(t+dur);
  const o=c.createOscillator();o.frequency.setValueAtTime(65,t);o.frequency.exponentialRampToValueAtTime(25,t+dur*.6);const g2=c.createGain();g2.gain.setValueAtTime(vol*.9,t);g2.gain.exponentialRampToValueAtTime(.001,t+dur*.7);o.connect(g2).connect(AUD.master);o.start(t);o.stop(t+dur)}
function sfxTone(f0,f1,dur,vol,type='sine'){const c=AUD.ctx;if(!c)return;const t=c.currentTime;const o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);const g=c.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g).connect(AUD.master);o.start(t);o.stop(t+dur)}
function sfxClick(){sfxTone(1400,900,.05,.05,'square')}
function sfxAlarm(){const c=AUD.ctx;if(!c)return;for(let i=0;i<3;i++){const t=c.currentTime+i*.32;const o=c.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(600,t);o.frequency.linearRampToValueAtTime(1100,t+.25);const g=c.createGain();g.gain.setValueAtTime(.06,t);g.gain.linearRampToValueAtTime(0,t+.28);o.connect(g).connect(AUD.master);o.start(t);o.stop(t+.3)}}
function flightAudio(on,kind){const c=AUD.ctx;if(!c)return;
  if(on&&!AUD.fl){const n=noiseSrc();const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=700;f.Q.value=.7;const g=c.createGain();g.gain.value=0;n.connect(f).connect(g).connect(AUD.master);n.start();
    const o=c.createOscillator();o.type=kind==='drone'?'sawtooth':'sine';const og=c.createGain();og.gain.value=0;o.connect(og).connect(AUD.master);o.start();AUD.fl={n,f,g,o,og,kind}}
  if(!on&&AUD.fl){try{AUD.fl.n.stop();AUD.fl.o.stop()}catch(e){}AUD.fl=null}}
const buzz=p=>{try{navigator.vibrate&&navigator.vibrate(p)}catch(e){}};

/* ---- effetti composti ---- */
class FX{
  constructor(scene){this.scene=scene;this.parts=new Particles(scene);this.debris=new Debris(scene,this.parts);this.rings=[];this.craters=[];this.groundCol=[.36,.29,.22];
    this.light=new THREE.PointLight(0xffa050,0,900,2);scene.add(this.light);
    this.ringMat=new THREE.MeshBasicMaterial({color:0xffe6c0,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
    this.craterTex=(()=>{const n=256,cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');const r=mulberry(4);
      const gr=g.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);gr.addColorStop(0,'rgba(14,11,8,.97)');gr.addColorStop(.3,'rgba(28,22,16,.95)');gr.addColorStop(.48,'rgba(60,48,34,.85)');gr.addColorStop(.56,'rgba(95,80,60,.7)');gr.addColorStop(.75,'rgba(40,34,26,.45)');gr.addColorStop(1,'rgba(40,34,26,0)');g.fillStyle=gr;g.fillRect(0,0,n,n);
      for(let i=0;i<220;i++){const a=r()*6.28,d=n*(.22+r()*.3);g.fillStyle=`rgba(${r()<.5?'25,20,15':'90,76,58'},${.2+r()*.5})`;g.beginPath();g.arc(n/2+Math.cos(a)*d,n/2+Math.sin(a)*d,1+r()*5,0,7);g.fill()}
      for(let i=0;i<40;i++){const a=r()*6.28;g.strokeStyle='rgba(20,16,12,.25)';g.lineWidth=1+r()*3;g.beginPath();g.moveTo(n/2+Math.cos(a)*n*.2,n/2+Math.sin(a)*n*.2);g.lineTo(n/2+Math.cos(a)*n*(.35+r()*.15),n/2+Math.sin(a)*n*(.35+r()*.15));g.stroke()}
      const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;return t})();
  }
  clear(){this.parts.clear();this.debris.clear();this.rings.forEach(r=>this.scene.remove(r.m));this.rings=[];this.craters.forEach(c=>{this.scene.remove(c);c.geometry.dispose();c.material.dispose()});this.craters=[]}
  /* esplosione: lampo, palla di fuoco, eiezione di terra, gonna di polvere, colonna di fumo, detriti, onda d'urto */
  initFlip(renderer){const t=makeFlipbook(renderer);this.parts.flip.mat.uniforms.uFlip.value=t}
  /* esplosione: la dimensione visiva cresce con la potenza (calibro e tipo di munizione) */
  explosion(x,y,z,power,map,inWater,opt={}){
    const P=this.parts,k=Math.pow(power/100,.6),gc=this.groundCol;const burst=opt.burst||0,by=y+burst;const heat=opt.heat??clamp(.55+power/900,.55,1);
    const flipOn=!!P.flip.mat.uniforms.uFlip.value;
    P.spawn({add:true,x,y:by+2*k,z,life:.1,s0:18*k,s1:40*k,tex:3,fadeIn:.01,r:1.2,g:1,b:.8,spin:0});
    if(inWater){
      for(let i=0;i<70*k;i++){const sp=Math.random();P.spawn({x:x+rv()*5*k,y:y+1,z:z+rv()*5*k,vx:rv()*14*k,vy:(25+sp*70)*k,vz:rv()*14*k,life:2.2+Math.random()*2,s0:3*k,s1:(14+sp*12)*k,tex:2,r:.95,g:.97,b:1,a:.85,grav:16,drag:.6,wind:.3})}
      for(let i=0;i<26*k;i++){const a=Math.random()*6.28;P.spawn({x,y:y+1,z,vx:Math.cos(a)*40*k,vy:3,vz:Math.sin(a)*40*k,life:3+Math.random()*2,s0:4*k,s1:22*k,tex:0,r:.9,g:.93,b:.97,a:.6,drag:1.6})}
      this.ring(x,y+.4,z,100*k,2.2);this.flashAt(x,y+22,z,2.5e4*k);return}
    if(flipOn){
      // palla di fuoco animata: un volume che si espande, si raffredda e diventa fumo
      const sk=burst?1:.85;
      P.spawn({flip:true,x,y:burst?by:y+1,z,anchor:burst?0:1,vx:0,vy:burst?3*k:1.5*k,vz:0,life:3.2+1.2*Math.min(k,3),s0:14*k,s1:44*k,r:.13,g:.12,b:.11,a:1,heat,fadeIn:.01,drag:1,rot:rv()*.3,wind:.4,speed:1});
      const ns=Math.round(2+Math.min(4,k*1.5));
      for(let i=0;i<ns;i++){const a=Math.random()*6.28,d=(5+Math.random()*9)*k;P.spawn({flip:true,delay:.04+Math.random()*.3,x:x+Math.cos(a)*d,y:by+(5+Math.random()*10)*k,z:z+Math.sin(a)*d,vx:Math.cos(a)*6*k,vy:4*k,vz:Math.sin(a)*6*k,life:2.6+Math.random()*1.6,s0:8*k,s1:(24+Math.random()*12)*k,r:.24,g:.22,b:.2,a:.95,heat:heat*.85,fadeIn:.02,drag:1.2,rot:rv()*.5,wind:.6})}
      if(!burst){
        // nube di terra sollevata (stessa animazione, senza fuoco, col colore del terreno)
        const nd=Math.round(3+Math.min(5,k*1.6));
        for(let i=0;i<nd;i++){const a=i/nd*6.28+Math.random()*.6,d=(6+Math.random()*10)*k;P.spawn({flip:true,anchor:1,delay:.02+Math.random()*.15,x:x+Math.cos(a)*d,y:(map?map.groundAt(x+Math.cos(a)*d,z+Math.sin(a)*d):y)+.5,z:z+Math.sin(a)*d,vx:Math.cos(a)*10*k,vy:.6*k,vz:Math.sin(a)*10*k,life:5+Math.random()*3,s0:10*k,s1:(36+Math.random()*16)*k,r:gc[0]*.9,g:gc[1]*.9,b:gc[2]*.9,a:.85,heat:0,fadeIn:.03,drag:1.4,rot:rv()*.6,wind:.8,speed:.85})}
      }
    }else{
      for(let i=0;i<11*k;i++)P.spawn({add:true,x:x+rv()*6*k,y:by+2+Math.random()*6*k,z:z+rv()*6*k,vx:rv()*30*k,vy:6+Math.random()*24*k,vz:rv()*30*k,life:.5+Math.random()*.6,s0:8*k,s1:(24+Math.random()*14)*k,tex:3,drag:3.5,fadeIn:.02,r:.95,g:.62,b:.32});
      for(let i=0;i<14*k;i++)P.spawn({delay:.05+Math.random()*.25,x:x+rv()*7*k,y:by+4+Math.random()*7*k,z:z+rv()*7*k,vx:rv()*16*k,vy:10+Math.random()*20*k,vz:rv()*16*k,life:2.2+Math.random()*1.6,s0:8*k,s1:(26+Math.random()*16)*k,tex:2,r:.55,g:.28,b:.12,a:.85,drag:1.2,rise:2,fade:1.6});
    }
    // lampi secondari
    for(let i=0;i<Math.round(2*k);i++)P.spawn({add:true,delay:.06+Math.random()*.4,x:x+rv()*12*k,y:by+3+Math.random()*8*k,z:z+rv()*12*k,vx:rv()*12,vy:6+Math.random()*10,vz:rv()*12,life:.3+Math.random()*.25,s0:5*k,s1:13*k,tex:3,drag:3,fadeIn:.02,r:1.2,g:.85,b:.5});
    if(power>=350)for(let i=0;i<16;i++)P.spawn({delay:.6+i*.14,x:x+rv()*12*k,y:by+10+i*7*k,z:z+rv()*12*k,vx:rv()*6,vy:14+Math.random()*10,vz:rv()*6,life:18+Math.random()*8,s0:18*k,s1:(70+i*4)*k,tex:2,r:.1,g:.095,b:.09,a:.85,drag:.5,rise:2.5,fade:1.4});
    // colonna di fumo che resta dopo il lampo
    for(let i=0;i<26*Math.min(k,3);i++)P.spawn({delay:.6+Math.random()*1.4,x:x+rv()*9*k,y:by+6+Math.random()*14*k,z:z+rv()*9*k,vx:rv()*6*k,vy:4+Math.random()*10*k,vz:rv()*6*k,life:12+Math.random()*10,s0:16*k,s1:(52+Math.random()*30)*k,tex:2,r:.16,g:.15,b:.14,a:.5,drag:.8,rise:1.4,fadeIn:.12,fade:1.2});
    if(!burst){
      for(let i=0;i<26*Math.min(k,3);i++){const a=Math.random()*6.28,el=(58+Math.random()*28)*D2R,sp=(28+Math.random()*60)*k;
        P.spawn({x:x+rv()*3,y:y+1,z:z+rv()*3,vx:Math.cos(a)*Math.cos(el)*sp,vy:Math.sin(el)*sp,vz:Math.sin(a)*Math.cos(el)*sp,life:1.8+Math.random()*1.6,s0:2*k,s1:(9+Math.random()*7)*k,tex:2,r:gc[0]*.75,g:gc[1]*.75,b:gc[2]*.75,a:.95,grav:11,drag:.35,fadeIn:.02,wind:.5})}
      for(let i=0;i<22*Math.min(k,3);i++){const a=Math.random()*6.28,sp=(30+Math.random()*60)*k;P.spawn({x,y:y+1.5,z,vx:Math.cos(a)*sp,vy:1+Math.random()*3,vz:Math.sin(a)*sp,life:5+Math.random()*4,s0:10*k,s1:(34+Math.random()*20)*k,tex:2,r:gc[0],g:gc[1],b:gc[2],a:.4,drag:2.1,fadeIn:.05})}
      for(let i=0;i<8*Math.min(k,3);i++)P.spawn({x:x+rv()*30*k,y:y+4+Math.random()*10*k,z:z+rv()*30*k,vx:rv()*4,vy:1+Math.random()*2,vz:rv()*4,life:18+Math.random()*10,s0:20*k,s1:70*k,tex:2,r:gc[0]*1.05,g:gc[1]*1.05,b:gc[2]*1.05,a:.3,drag:.4,fadeIn:.15,fade:1.5});
      this.debris.spawn(x,y,z,Math.min(44,14*k),Math.min(2.5,k),gc);
      this.ring(x,y+1,z,55*k,.45);
      this.crater(x,z,map,13*k);
      const nf=Math.round(2+2*Math.min(k,3));for(let i=0;i<nf;i++){const a=Math.random()*6.28,d=(6+Math.random()*18)*k,fx=x+Math.cos(a)*d,fz=z+Math.sin(a)*d,fy=map?map.groundAt(fx,fz):y;
        this.parts.emitters.push({acc:0,rate:5,life:5+Math.random()*7,fn:()=>{P.spawn({add:true,x:fx+rv()*2,y:fy+.6,z:fz+rv()*2,vx:rv(),vy:2+Math.random()*3,vz:rv(),life:.5+Math.random()*.4,s0:1.4*k,s1:3*k,tex:3,drag:1,fadeIn:.1,r:1.1,g:.7,b:.35});
          if(Math.random()<.4)P.spawn({x:fx,y:fy+1.5,z:fz,vx:rv(),vy:2+Math.random()*2,vz:rv(),life:6+Math.random()*4,s0:2*k,s1:(9+Math.random()*6)*k,tex:2,r:.16,g:.15,b:.14,a:.6,drag:.4,rise:.5})}})}
    }else{
      for(let i=0;i<28*k;i++){const a=Math.random()*6.28,d=Math.random()*40*k;P.spawn({x:x+Math.cos(a)*d,y:y+1,z:z+Math.sin(a)*d,vx:Math.cos(a)*8,vy:2+Math.random()*5,vz:Math.sin(a)*8,life:3+Math.random()*3,s0:2*k,s1:(12+Math.random()*10)*k,tex:2,r:gc[0],g:gc[1],b:gc[2],a:.55,drag:1.2,fadeIn:.2})}
      this.crater(x,z,map,7*Math.sqrt(k),.5);
    }
    for(let i=0;i<40*Math.min(k,3);i++)P.spawn({add:true,x,y:by+3,z,vx:rv()*140*k,vy:(burst?rv()*120:40+Math.random()*90)*k,vz:rv()*140*k,life:.8+Math.random()*1.1,s0:1.6,s1:.5,tex:3,grav:40,drag:.35,fadeIn:.01});
    this.flashAt(x,by+18,z,3.5e4*k);
  }
  /* alberi o edifici che bruciano dopo un'esplosione vicina */
  smolder(x,y,z,s,dur){const P=this.parts;this.parts.emitters.push({acc:0,rate:3.5,life:dur,fn:()=>{
      P.spawn({add:true,x:x+rv()*1.5*s,y:y+Math.random()*2*s,z:z+rv()*1.5*s,vx:rv(),vy:2+Math.random()*3,vz:rv(),life:.6+Math.random()*.5,s0:1.5*s,s1:3.5*s,tex:3,drag:1,fadeIn:.1,r:1.1,g:.65,b:.3});
      if(Math.random()<.55)P.spawn({x,y:y+2*s,z,vx:rv(),vy:3+Math.random()*2,vz:rv(),life:10+Math.random()*6,s0:2*s,s1:(12+Math.random()*8)*s,tex:2,r:.13,g:.12,b:.11,a:.6,drag:.4,rise:.6,fade:1.3})}})}
  /* cortina fumogena: densa, bianca, persistente finché resta attiva */
  smokeScreen(x,z,R,map){const P=this.parts;const w=Math.hypot(WIND.x,WIND.z)||1,wx=WIND.x/w,wz=WIND.z/w;
    const put=(first)=>{const u=Math.pow(Math.random(),.8)*R*.9-R*.08,v=(Math.random()-.5)*R*.42*(.4+u/R);const px=x+wx*u-wz*v,pz=z+wz*u+wx*v,py=map?map.groundAt(px,pz):0;
      if(P.flip.mat.uniforms.uFlip.value)P.spawn({flip:true,anchor:1,delay:first?Math.random()*.6:0,age:first?.3+Math.random()*.15:.15,x:px,y:py-2,z:pz,vx:wx*1.5,vy:.2,vz:wz*1.5,life:26+Math.random()*12,s0:55,s1:120+Math.random()*50,r:.8,g:.8,b:.79,a:.85,heat:0,fadeIn:.08,drag:.3,rot:rv()*.4,wind:.15,speed:.75});
      else P.spawn({x:px,y:py+6+Math.random()*10,z:pz,vx:rv()*2,vy:.5+Math.random(),vz:rv()*2,life:26+Math.random()*10,s0:22,s1:70+Math.random()*30,tex:2,r:.86,g:.86,b:.84,a:.55,drag:.5,rise:.15,fadeIn:.12,fade:1.1,wind:.25})};
    for(let i=0;i<18;i++)put(true);
    const e={acc:0,rate:.7,fn:()=>put(false)};this.parts.emitters.push(e);return e}
  bigFire(x,y,z,k){const P=this.parts;for(let i=0;i<34;i++)P.spawn({add:true,x:x+rv()*20*k,y:y+5+Math.random()*30*k,z:z+rv()*20*k,vx:rv()*15,vy:20+Math.random()*30,vz:rv()*15,life:1.2+Math.random(),s0:20*k,s1:60*k,tex:3,drag:1.5,fadeIn:.05});
    for(let i=0;i<34;i++)P.spawn({x:x+rv()*30*k,y:y+20,z:z+rv()*30*k,vx:rv()*10,vy:15+Math.random()*20,vz:rv()*10,life:16+Math.random()*10,s0:30*k,s1:130*k,tex:2,r:.07,g:.065,b:.06,a:.9,drag:.6,rise:1.5})}
  ring(x,y,z,R,dur){const m=new THREE.Mesh(new THREE.RingGeometry(.86,1,72),this.ringMat.clone());m.rotation.x=-Math.PI/2;m.position.set(x,y,z);this.scene.add(m);this.rings.push({m,t:0,R,dur})}
  crater(x,z,map,R,alpha=1){if(!map)return;const n=map.normalAt(x,z,R*.5);const m=new THREE.Mesh(new THREE.PlaneGeometry(R*2,R*2),new THREE.MeshLambertMaterial({map:this.craterTex,transparent:true,opacity:alpha,depthWrite:false}));
    m.position.set(x,map.heightAt(x,z)+.35,z);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);m.rotateZ(Math.random()*6);m.renderOrder=2;this.scene.add(m);this.craters.push(m);if(this.craters.length>80){const c=this.craters.shift();this.scene.remove(c)}}
  /* fumo persistente su unità distrutte o danneggiate */
  burn(x,y,z,k,heavy){const P=this.parts;this.parts.emitters.push({acc:0,rate:heavy?6:2.5,fn:()=>{
      P.spawn({x:x+rv()*4*k,y:y+2*k,z:z+rv()*4*k,vx:rv()*2,vy:4+Math.random()*5,vz:rv()*2,life:16+Math.random()*10,s0:4*k,s1:(30+Math.random()*24)*k,tex:2,r:heavy?.08:.32,g:heavy?.075:.3,b:heavy?.07:.28,a:.8,drag:.25,rise:.7,fade:1.4});
      if(heavy&&Math.random()<.85)P.spawn({add:true,x:x+rv()*3*k,y:y+1+Math.random()*2*k,z:z+rv()*3*k,vx:rv()*2,vy:3+Math.random()*4,vz:rv()*2,life:.6+Math.random()*.5,s0:3*k,s1:6*k,tex:3,drag:1,fadeIn:.1,r:1.1,g:.75,b:.4});
    }})}
  muzzle(pos,dir,k,ground){const P=this.parts;
    P.spawn({add:true,x:pos.x+dir.x*2*k,y:pos.y+dir.y*2*k,z:pos.z+dir.z*2*k,life:.09,s0:6*k,s1:12*k,tex:3,fadeIn:.01,r:1.5,g:1.3,b:1});
    for(let i=0;i<14;i++){const s=5+Math.random()*45;P.spawn({add:true,x:pos.x+dir.x*i*.45,y:pos.y+dir.y*i*.45,z:pos.z+dir.z*i*.45,vx:dir.x*s+rv()*8,vy:dir.y*s+rv()*8,vz:dir.z*s+rv()*8,life:.14+Math.random()*.15,s0:2*k,s1:7*k,tex:3,drag:5,fadeIn:.01})}
    for(let i=0;i<30;i++){const s=3+Math.random()*28;P.spawn({x:pos.x,y:pos.y,z:pos.z,vx:dir.x*s+rv()*12,vy:dir.y*s+Math.random()*4,vz:dir.z*s+rv()*12,life:4+Math.random()*5,s0:1.5*k,s1:(11+Math.random()*8)*k,tex:2,r:.85,g:.83,b:.79,a:.75,drag:1.1,fade:1.3})}
    const gc=this.groundCol,gy=ground??pos.y-2;
    for(let i=0;i<22;i++){const a=Math.random()*6.28,sp=15+Math.random()*30;P.spawn({x:pos.x+rv()*4,y:gy+.8,z:pos.z+rv()*4,vx:Math.cos(a)*sp,vy:Math.random()*2.5,vz:Math.sin(a)*sp,life:3+Math.random()*2,s0:2,s1:13,tex:2,r:gc[0],g:gc[1],b:gc[2],a:.55,drag:1.6})}
    this.flashAt(pos.x,pos.y+3,pos.z,2.5e3*k)}
  airburst(x,y,z,k){const P=this.parts;P.spawn({add:true,x,y,z,life:.12,s0:20*k,s1:50*k,tex:3,fadeIn:.01,r:1.5,g:1.35,b:1.1});
    for(let i=0;i<20;i++)P.spawn({add:true,x,y,z,vx:rv()*40*k,vy:rv()*40*k,vz:rv()*40*k,life:.5+Math.random()*.5,s0:6*k,s1:24*k,tex:3,drag:3,fadeIn:.02});
    for(let i=0;i<20;i++)P.spawn({x,y,z,vx:rv()*20*k,vy:rv()*20*k,vz:rv()*20*k,life:10+Math.random()*8,s0:8*k,s1:42*k,tex:2,r:.3,g:.29,b:.28,a:.75,drag:.8,fade:1.3});
    for(let i=0;i<30;i++)P.spawn({add:true,x,y,z,vx:rv()*90*k,vy:rv()*90*k,vz:rv()*90*k,life:1+Math.random(),s0:1.5,s1:.4,tex:3,grav:30,drag:.3,fadeIn:.01});
    this.flashAt(x,y,z,1.5e5*k)}
  /* lampo di luce: intensità limitata e mai troppo vicina alle superfici,
     altrimenti l'illuminazione supera il formato a mezza precisione e il bloom produce fotogrammi neri */
  flashAt(x,y,z,I){this.light.position.set(x,y,z);this.light.intensity=Math.min(I,2e5)}
  update(dt,cam,map){FXT.value+=dt;this.parts.update(dt,cam);this.debris.update(dt,map);this.light.intensity*=Math.exp(-dt*7);
    for(let i=this.rings.length-1;i>=0;i--){const r=this.rings[i];r.t+=dt;const t=r.t/r.dur;if(t>=1){this.scene.remove(r.m);r.m.geometry.dispose();r.m.material.dispose();this.rings.splice(i,1);continue}
      const s=r.R*Math.pow(t,.5);r.m.scale.setScalar(Math.max(.01,s));r.m.material.opacity=(1-t)*.22}}
}
