/* ===================== MODELLI 3D PROCEDURALI ===================== */
function camoTex(cols,seed){const n=256,cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');const r=mulberry(seed);
  g.fillStyle=cols[0];g.fillRect(0,0,n,n);
  for(let k=1;k<cols.length;k++)for(let i=0;i<14;i++){g.fillStyle=cols[k];const x=r()*n,y=r()*n;g.beginPath();for(let a=0;a<6.28;a+=.5){const rr=(14+r()*22);g.lineTo(x+Math.cos(a)*rr*1.4,y+Math.sin(a)*rr)}g.fill();
    for(const dx of[-n,n])for(const dy of[-n,n,0]){g.save();g.translate(dx,dy);g.beginPath();for(let a=0;a<6.28;a+=.5){g.lineTo(x+Math.cos(a)*20,y+Math.sin(a)*14)}g.restore()}}
  for(let i=0;i<4000;i++){g.fillStyle=`rgba(0,0,0,${r()*.06})`;g.fillRect(r()*n,r()*n,2,2)}
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}
function texCanvas(n,fn){const cv=document.createElement('canvas');cv.width=cv.height=n;fn(cv.getContext('2d'),n);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}

let MAT=null;
/* usura: fango a chiazze, sporco sulle superfici rivolte in basso, colature, lucidità variabile */
function weatherMat(m){m.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWNm;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;vWNm=normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWP;varying vec3 vWNm;
float whh(vec3 p){return fract(sin(dot(floor(p),vec3(12.9898,78.233,37.719)))*43758.5453);}
float wvn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(whh(i),whh(i+vec3(1,0,0)),f.x),mix(whh(i+vec3(0,1,0)),whh(i+vec3(1,1,0)),f.x),f.y),mix(mix(whh(i+vec3(0,0,1)),whh(i+vec3(1,0,1)),f.x),mix(whh(i+vec3(0,1,1)),whh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
  .replace('#include <map_fragment>',`#include <map_fragment>
{float d=wvn(vWP*1.3)*.6+wvn(vWP*4.1)*.4;float mud=smoothstep(.56,.82,d)*.5+(1.-smoothstep(-.7,.15,vWNm.y))*.3;
 float streak=smoothstep(.62,.92,wvn(vec3(vWP.x*7.,vWP.y*.5,vWP.z*7.)))*.16*(1.-abs(vWNm.y));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.07,.05),clamp(mud,0.,.6))*(1.-streak);}`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(wvn(vWP*3.)-.5)*.3,.25,1.);')};
  m.customProgramCacheKey=()=>'weather'}
function makeMaterials(biome){
  const pal={player:{pianura:['#4d5532','#6b5b3c','#2c2c22'],deserto:['#b89c6a','#937a52','#cdb98d'],montagna:['#4d5532','#6b5b3c','#2c2c22'],tundra:['#d9ddd8','#6f746a','#a2a79d'],savana:['#8a7d4c','#6b5a3a','#a8935e'],costa:['#5a6038','#7d6c48','#33342a'],industriale:['#555c45','#6e6a55','#33362c']},
    enemy:{pianura:['#565d50','#3d4339','#767a6c'],deserto:['#9f8c66','#7b6c50','#b8a57f'],montagna:['#565d50','#3d4339','#767a6c'],tundra:['#c7cbc8','#5d625e','#8f948f'],savana:['#7d745a','#5a5442','#99906e'],costa:['#5b6250','#3e4438','#7a7e6e'],industriale:['#5b5d55','#40423b','#7a7b72']}};
  const S=(o)=>new THREE.MeshStandardMaterial(Object.assign({roughness:.85,metalness:.05,envMapIntensity:.55},o));
  const concreteT=texCanvas(128,(g,n)=>{g.fillStyle='#8b8a84';g.fillRect(0,0,n,n);const r=mulberry(3);for(let i=0;i<900;i++){const v=110+r()*60|0;g.fillStyle=`rgba(${v},${v},${v-4},.5)`;g.fillRect(r()*n,r()*n,1+r()*3,1+r()*3)}g.strokeStyle='rgba(60,60,58,.5)';for(let i=0;i<n;i+=32){g.beginPath();g.moveTo(0,i);g.lineTo(n,i);g.stroke()}});
  const crateT=texCanvas(64,(g,n)=>{g.fillStyle='#6b5a38';g.fillRect(0,0,n,n);g.strokeStyle='#4a3d25';g.lineWidth=3;g.strokeRect(2,2,n-4,n-4);g.beginPath();g.moveTo(0,0);g.lineTo(n,n);g.stroke();for(let i=8;i<n;i+=12){g.strokeStyle='rgba(40,30,15,.25)';g.beginPath();g.moveTo(0,i);g.lineTo(n,i);g.stroke()}});
  const rustT=texCanvas(128,(g,n)=>{g.fillStyle='#6d5a4a';g.fillRect(0,0,n,n);const r=mulberry(8);for(let i=0;i<400;i++){g.fillStyle=pick(r,['rgba(120,70,40,.4)','rgba(80,80,80,.4)','rgba(60,50,40,.5)']);g.fillRect(r()*n,r()*n,2+r()*10,2+r()*6)}for(let x=0;x<n;x+=8){g.fillStyle='rgba(0,0,0,.15)';g.fillRect(x,0,2,n)}});
  MAT={
    player:S({map:camoTex(pal.player[biome],11)}),enemy:S({map:camoTex(pal.enemy[biome],23)}),
    dark:S({color:0x1d1e1a,roughness:.9}),steel:S({color:0x4a4c48,roughness:.5,metalness:.6}),tire:S({color:0x151515,roughness:.95}),
    concrete:S({map:concreteT,roughness:.95}),crate:S({map:crateT}),canvas:S({color:0x5d5a42,roughness:1}),glass:S({color:0x22303a,roughness:.15,metalness:.4}),
    earth:S({color:new THREE.Color(BIOMES[biome].dirt).multiplyScalar(.9),roughness:1}),sand:S({color:0x9d8a66,roughness:1}),
    white:S({color:0xd8d8d0,roughness:.6}),tank:S({color:0xa7a9a2,roughness:.5,metalness:.3}),rust:S({map:rustT,roughness:.9}),
    missile:S({color:0xc9cbc2,roughness:.45,metalness:.2}),olive:S({color:0x4b5233}),black:S({color:0x0e0e0e}),
    marker:S({color:0x3b6fd1,emissive:0x0b1a40}),red:S({color:0x9a2b22}),wire:S({color:0x222222}),
    burnt:S({color:0x161412,roughness:1}),brick:S({color:0x7a4a38,roughness:.95}),roofs:S({color:0x4a4a48,roughness:.8,metalness:.3}),
    net:S({color:0x3a4029,roughness:1,side:THREE.DoubleSide}),lamp:S({color:0xe8e6d8,emissive:0x2a2a20,roughness:.2,metalness:.3}),
  };
  for(const k of['player','enemy','olive','dark','tire','canvas','steel'])weatherMat(MAT[k]);
  return MAT;
}

/* costruttore con fusione delle geometrie per materiale */
class MB{
  constructor(){this.root=new THREE.Group()}
  m(geo,mat,x=0,y=0,z=0,rx=0,ry=0,rz=0,p=this.root){const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);p.add(o);return o}
  box(w,h,d,mat,x,y,z,rx,ry,rz,p){return this.m(new THREE.BoxGeometry(w,h,d),mat,x,y,z,rx,ry,rz,p)}
  cyl(r1,r2,h,seg,mat,x,y,z,rx,ry,rz,p){return this.m(new THREE.CylinderGeometry(r1,r2,h,seg),mat,x,y,z,rx,ry,rz,p)}
  piv(name,x=0,y=0,z=0,p=this.root){const g=new THREE.Group();g.name=name;g.position.set(x,y,z);p.add(g);return g}
  wheel(x,y,z,r,w,p){const sg=x>=0?1:-1;
    this.m(new THREE.TorusGeometry(r*.78,r*.22,8,22),MAT.tire,x,y,z,0,Math.PI/2,0,p);this.cyl(r*.86,r*.86,w*.78,20,MAT.tire,x,y,z,0,0,Math.PI/2,p);
    this.cyl(r*.56,r*.56,w*.84,16,MAT.olive,x,y,z,0,0,Math.PI/2,p);this.cyl(r*.2,r*.25,w*.34,10,MAT.steel,x+sg*w*.42,y,z,0,0,Math.PI/2,p);
    for(let k=0;k<6;k++){const a=k/6*Math.PI*2;this.cyl(.025,.025,.07,5,MAT.steel,x+sg*w*.43,y+Math.cos(a)*r*.37,z+Math.sin(a)*r*.37,0,0,Math.PI/2,p)}}
  wheels(xs,zs,r,w,p){for(const x of xs)for(const z of zs)this.wheel(x,r,z,r,w,p)}
  tracks(sx,len,p,cam,skirt){const n=6,R=.34;
    for(let i=0;i<n;i++){const z=-len/2+.9+i*(len-1.8)/(n-1);this.cyl(R,R,.46,16,MAT.tire,sx,R+.07,z,0,0,Math.PI/2,p);this.cyl(R*.74,R*.74,.5,14,MAT.olive,sx,R+.07,z,0,0,Math.PI/2,p);this.cyl(.09,.09,.55,8,MAT.steel,sx,R+.07,z,0,0,Math.PI/2,p)}
    this.cyl(.4,.4,.52,14,MAT.steel,sx,.8,-len/2+.3,0,0,Math.PI/2,p);for(let k=0;k<10;k++){const a=k/10*Math.PI*2;this.box(.5,.09,.09,MAT.steel,sx,.8+Math.cos(a)*.42,-len/2+.3+Math.sin(a)*.42,a,0,0,p)}
    this.cyl(.33,.33,.5,14,MAT.olive,sx,.72,len/2-.28,0,0,Math.PI/2,p);
    for(let i=0;i<3;i++)this.cyl(.1,.1,.42,8,MAT.steel,sx,1.13,-len/2+1.5+i*(len-3)/2,0,0,Math.PI/2,p);
    this.box(.6,.07,len-1.3,MAT.dark,sx,.04,0,0,0,0,p);this.box(.6,.07,len-1.,MAT.dark,sx,1.25,0,0,0,0,p);
    this.cyl(.62,.62,.6,16,MAT.dark,sx,.64,-len/2+.62,0,0,Math.PI/2,p);this.cyl(.6,.6,.6,16,MAT.dark,sx,.64,len/2-.62,0,0,Math.PI/2,p);
    for(let z=-len/2+.7;z<len/2-.7;z+=.3){this.box(.64,.05,.11,MAT.steel,sx,.1,z,0,0,0,p);this.box(.64,.05,.11,MAT.steel,sx,1.3,z,0,0,0,p)}
    if(skirt)this.box(.06,.62,len-.5,cam,sx+(sx>0?.34:-.34),.98,0,0,0,0,p)}
  bake(){bakeGroup(this.root);this.root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});return this.root}
}
function bakeGroup(g){
  const byMat=new Map(),keep=[];
  g.updateMatrix();
  const collect=(o,mtx)=>{for(const c of o.children.slice()){
    if(c.isMesh){c.updateMatrix();const m=new THREE.Matrix4().multiplyMatrices(mtx,c.matrix);const geo=c.geometry.index?c.geometry.toNonIndexed():c.geometry.clone();geo.applyMatrix4(m);
      for(const k of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(k))geo.deleteAttribute(k);
      if(!geo.attributes.uv)geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
      if(!byMat.has(c.material))byMat.set(c.material,[]);byMat.get(c.material).push(geo);o.remove(c);c.geometry.dispose()}
    else if(c.name){bakeGroup(c);keep.push(c)}
    else{c.updateMatrix();collect(c,new THREE.Matrix4().multiplyMatrices(mtx,c.matrix));o.remove(c)}}};
  collect(g,new THREE.Matrix4());
  for(const[mat,geos]of byMat){const merged=mergeGeometries(geos,false);geos.forEach(q=>q.dispose());const mesh=new THREE.Mesh(merged,mat);g.add(mesh)}
}

function truck(b,len,axles,cam,p){
  const L=len,W=2.5,cz=-L/2+1.2;
  b.box(.24,.3,L,MAT.dark,-.55,.92,0,0,0,0,p);b.box(.24,.3,L,MAT.dark,.55,.92,0,0,0,0,p);b.box(W*.88,.1,L*.97,MAT.dark,0,1.1,.1,0,0,0,p);
  b.box(W,1.3,2.15,cam,0,1.92,cz+.05,0,0,0,p);b.box(W*.95,.34,1.85,cam,0,2.74,cz+.18,0,0,0,p);
  b.box(W*.9,.62,.05,MAT.glass,0,2.42,cz-1.05,-.14,0,0,p);
  for(const sx of[-1,1]){b.box(.04,.46,.95,MAT.glass,sx*(W/2+.01),2.4,cz+.15,0,0,0,p);b.box(.03,1.05,.03,MAT.dark,sx*(W/2+.02),1.85,cz+.68,0,0,0,p);
    b.cyl(.11,.11,.06,12,MAT.lamp,sx*W*.37,1.55,cz-1.1,Math.PI/2,0,0,p);b.box(.04,.04,.42,MAT.dark,sx*(W/2+.16),2.42,cz-.78,0,0,0,p);b.box(.05,.32,.2,MAT.dark,sx*(W/2+.36),2.42,cz-.6,0,0,0,p);
    b.box(.5,.07,.24,MAT.steel,sx*(W/2-.12),.82,cz+.55,0,0,0,p)}
  b.box(W*.66,.5,.08,MAT.dark,0,1.55,cz-1.07,0,0,0,p);for(let i=0;i<5;i++)b.box(W*.62,.035,.03,MAT.steel,0,1.36+i*.1,cz-1.12,0,0,0,p);
  b.box(W*1.02,.24,.26,MAT.dark,0,1.02,cz-1.2,0,0,0,p);
  b.cyl(.06,.06,1.7,8,MAT.dark,W/2-.22,2.55,cz+1.15,0,0,0,p);b.cyl(.28,.28,1.1,14,MAT.steel,-W/2+.32,.98,cz+1.85,Math.PI/2,0,0,p);
  const zs=[];zs[0]=-L/2+1.3;for(let i=1;i<axles;i++)zs[i]=-L/2+3.2+(L-4.6)*((i-1)/Math.max(1,axles-2));
  b.wheels([-W/2+.2,W/2-.2],zs,.55,.45,p);
  for(const sx of[-1,1]){b.box(.62,.06,1.35,cam,sx*(W/2-.2),1.2,zs[0],0,0,0,p);if(axles>1)b.box(.62,.06,zs[axles-1]-zs[1]+1.35,MAT.dark,sx*(W/2-.2),1.2,(zs[1]+zs[axles-1])/2,0,0,0,p)}
}
function shellModel(kind){
  const b=new MB();
  if(kind==='shell'){const pts=[[0,0],[.07,0],[.0775,.02],[.0775,.46],[.072,.52],[.058,.62],[.038,.71],[.016,.77],[.012,.8],[0,.81]].map(p=>new THREE.Vector2(p[0],p[1]));
    b.m(new THREE.LatheGeometry(pts,24),new THREE.MeshStandardMaterial({color:0x7e8a3d,roughness:.6,metalness:.2}),0,-.4,0);
    b.cyl(.0815,.0815,.035,24,new THREE.MeshStandardMaterial({color:0xb4703f,metalness:.7,roughness:.4}),0,-.33,0);
    b.cyl(.079,.079,.018,24,new THREE.MeshStandardMaterial({color:0xe5c23a}),0,.03,0);b.cyl(.079,.079,.018,24,new THREE.MeshStandardMaterial({color:0xe5c23a}),0,.1,0);
    b.root.scale.setScalar(1.5)}
  else if(kind==='rocket'){b.cyl(.061,.061,2.6,16,MAT.olive,0,0,0);b.m(new THREE.ConeGeometry(.061,.5,16),MAT.olive,0,1.55,0);
    for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;b.box(.13,.32,.012,MAT.dark,Math.cos(a)*.12,-1.12,Math.sin(a)*.12,0,-a,0)}b.cyl(.062,.062,.04,16,MAT.black,0,1.1,0);b.root.scale.setScalar(1.3)}
  else if(kind==='ballistic'){b.cyl(.45,.45,7.5,24,MAT.missile,0,0,0);b.m(new THREE.ConeGeometry(.45,2.2,24),MAT.missile,0,4.85,0);b.cyl(.455,.455,.6,24,MAT.olive,0,2.2,0);b.cyl(.455,.455,.4,24,MAT.black,0,-2.5,0);
    for(let i=0;i<4;i++){const f=b.box(.05,1.2,.8,MAT.olive,0,-3.2,0,0,i*Math.PI/2+Math.PI/4,0);f.translateZ(.75)}}
  else if(kind==='cruise'){b.cyl(.27,.27,5.2,16,MAT.missile,0,0,0);b.m(new THREE.SphereGeometry(.27,16,8,0,6.29,0,1.6),MAT.missile,0,2.6,0);
    b.box(2.6,.04,.35,MAT.missile,0,.3,0);for(let i=0;i<4;i++){const f=b.box(.03,.45,.4,MAT.missile,0,-2.3,0,0,i*Math.PI/2+Math.PI/4,0);f.translateZ(.3)}
    b.cyl(.15,.18,.3,12,MAT.dark,0,-2.7,0);}
  else if(kind==='drone'||kind==='loiter'){
    if(kind==='drone'){b.cyl(.25,.15,3.5,12,MAT.white,0,0,0,0,0,0);b.box(7,.06,.5,MAT.white,0,.2,0);b.box(.04,.6,.4,MAT.white,.5,-1.6,0,0,0,.6);b.box(.04,.6,.4,MAT.white,-.5,-1.6,0,0,0,-.6);b.cyl(.06,.06,.1,8,MAT.dark,0,-1.8,0)}
    else{b.cyl(.12,.12,1.6,12,MAT.olive,0,0,0);b.m(new THREE.ConeGeometry(.12,.3,12),MAT.olive,0,.95,0);b.box(1.6,.03,.22,MAT.olive,0,.4,0);b.box(1.6,.03,.22,MAT.olive,0,-.55,0)}
    b.root.children.forEach(c=>{});b.root.rotation.set(0,0,0)}
  else if(kind==='interceptor'){b.cyl(.15,.15,4,12,MAT.white,0,0,0);b.m(new THREE.ConeGeometry(.15,.6,12),MAT.white,0,2.3,0)}
  const g=b.bake();
  // il modello punta lungo +Y
  const wrap=new THREE.Group();
  wrap.add(g);
  const fl={rocket:[-1.7,7,.22],ballistic:[-3.8,22,.75],cruise:[-2.8,4,.22],interceptor:[-2,6,.2]}[kind];
  if(fl){const f=new THREE.Group();f.name='flame';f.position.y=fl[0];
    const mk=(rad,len,col,op)=>{const m=new THREE.Mesh(new THREE.ConeGeometry(rad,len,14,1,true),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));m.rotation.x=Math.PI;m.position.y=-len/2;return m};
    f.add(mk(fl[2]*1.6,fl[1],0xff7a20,.45),mk(fl[2],fl[1]*.55,0xffe0a0,.9),mk(fl[2]*.5,fl[1]*.25,0xffffff,1));f.visible=false;wrap.add(f);wrap.userData.flame=f}
  return wrap;
}

/* ---------- unità ---------- */
function buildUnitModel(type,side,extra){
  const b=new MB(),cam=side==='player'?MAT.player:MAT.enemy;const R=b.root;
  const marker=()=>{if(side==='player')b.box(.8,.04,.5,MAT.marker,0,0,0)};
  switch(UNIT_TYPES[type].model){
  case'towed105':case'towed155':{
    const s=type==='ob105'?.78:1;
    b.box(2*s,.45,1.8*s,cam,0,.95*s,0);
    b.wheels([-1.15*s,1.15*s],s>.9?[-.35,.55]:[.1],.55*s,.36*s);
    for(const sx of[-1,1]){b.box(.24*s,.24*s,4.6*s,cam,sx*1.05*s,.45*s,2.6*s,.08,-sx*.28,0);b.box(.7*s,.12,.5*s,MAT.dark,sx*1.7*s,.1,4.75*s)}
    b.box(1.9*s,1.1*s,.07,cam,0,1.55*s,-.85*s,-.12,0,0);
    const yaw=b.piv('yaw',0,1.45*s,0),pitch=b.piv('pitch',0,.15*s,0,yaw),rec=b.piv('recoil',0,0,0,pitch);
    b.box(1.2*s,.8*s,1.3*s,cam,0,.1*s,-.1,0,0,0,yaw);
    b.cyl(.085*s,.12*s,5.6*s,14,cam,0,0,-2.6*s,-Math.PI/2,0,0,rec);b.box(.5*s,.48*s,.9*s,cam,0,0,.55*s,0,0,0,rec);
    b.box(.36*s,.3*s,.18*s,MAT.dark,0,0,-5.3*s,0,0,0,rec);b.box(.36*s,.3*s,.18*s,MAT.dark,0,0,-5.62*s,0,0,0,rec);b.cyl(.12*s,.12*s,.5*s,12,MAT.dark,0,0,-5.45*s,-Math.PI/2,0,0,rec);
    b.cyl(.14*s,.14*s,1.4*s,14,cam,0,0,-.4*s,-Math.PI/2,0,0,rec);b.box(.5*s,.38*s,2.6*s,cam,0,-.26*s,-.9*s,0,0,0,pitch);b.box(.16*s,.22*s,.3*s,MAT.dark,-.42*s,.18*s,.1*s,0,0,0,pitch);
    for(const sx of[-1,1])b.cyl(.06*s,.06*s,1.5*s,8,MAT.steel,sx*.55*s,-.35*s,-.2*s,-1.,0,0,yaw);
    b.m(new THREE.TorusGeometry(.16*s,.025*s,6,14),MAT.dark,.62*s,-.2*s,.4*s,0,Math.PI/2,0,yaw);
    for(const sx of[-.22,.22])b.cyl(.07*s,.07*s,2.3*s,10,MAT.dark,sx*s,.14*s,-1.2*s,-Math.PI/2,0,0,rec);
    b.piv('muzzle',0,0,-5.7*s,rec);
    for(let i=0;i<5;i++)b.box(.5,.32,.3,MAT.crate,2.6+(i%2)*.55,.16+Math.floor(i/2)*.33,1.5+(i%3)*.32);
    break}
  case'spg':case'spgHeavy':{
    const hv=type==='ob203',s=hv?1.12:1;
    b.box(3.1*s,1.3,6.6*s,cam,0,1.35,0);b.box(3.0*s,.6,1.2,cam,0,1.6,-3.5*s,.5,0,0);
    for(const sx of[-1,1])b.tracks(sx*1.55*s,7*s,R,cam,true);
    b.box(1.2,.06,1.4,MAT.dark,0,2.02,2.6*s);for(const sx of[-1,1]){b.cyl(.09,.09,.05,10,MAT.lamp,sx*1.1,1.9,-3.95*s,Math.PI/2,0,0);b.box(.5,.4,.9,cam,sx*1.3,2.2,2.4*s)}
    const yaw=b.piv('yaw',0,2.0,.6);
    if(!hv){b.box(2.9,1.25,3.6,cam,0,.62,0,0,0,0,yaw);b.box(2.7,.3,1.,cam,0,1.3,-1.5,-.35,0,0,yaw);b.cyl(.35,.38,.25,14,cam,.7,1.38,.5,0,0,0,yaw);b.cyl(.3,.3,.06,14,MAT.dark,.7,1.53,.5,0,0,0,yaw);
      b.cyl(.3,.3,.06,14,cam,-.7,1.28,.9,0,0,0,yaw);b.cyl(.025,.03,2.4,6,MAT.dark,-1.1,2.4,1.5,0,0,0,yaw);b.cyl(.025,.03,1.8,6,MAT.dark,1.2,2.1,1.6,0,0,0,yaw);
      b.box(2.6,.5,.7,MAT.canvas,0,.7,2.1,0,0,0,yaw);for(const sx of[-1,1])for(let k=0;k<3;k++)b.cyl(.06,.06,.3,8,MAT.dark,sx*1.48,.95+k*.13,-1.2,Math.PI/2-.4,sx*.5,0,yaw);
      b.cyl(.04,.04,1.1,6,MAT.dark,.7,1.75,.1,Math.PI/2,0,0,yaw)}
    else{b.box(2.4,.9,2.4,cam,0,.45,0,0,0,0,yaw);for(const sx of[-1,1])b.box(.25,1.5,1.6,cam,sx*.8,1.1,-.2,0,0,0,yaw)}
    const pitch=b.piv('pitch',0,hv?1.2:.75,hv?-.4:-1.7,yaw),rec=b.piv('recoil',0,0,0,pitch);
    const L=hv?8.2:7.2;b.cyl(hv?.13:.1,hv?.18:.13,L,16,cam,0,0,-L/2,-Math.PI/2,0,0,rec);b.cyl(.17,.17,.9,12,cam,0,0,-L*.55,-Math.PI/2,0,0,rec);b.cyl(.2,.2,.55,12,MAT.dark,0,0,-L-.15,-Math.PI/2,0,0,rec);
    if(hv)b.box(.7,.7,1.2,cam,0,0,.6,0,0,0,rec);
    b.piv('muzzle',0,0,-L-.4,rec);
    break}
  case'mortar':{
    b.cyl(.6,.65,.1,16,MAT.steel,0,.05,0);
    const pitch=b.piv('pitch',0,.15,0);b.cyl(.075,.075,1.9,12,cam,0,0,-.95,-Math.PI/2,0,0,pitch);b.piv('muzzle',0,0,-1.95,pitch);
    b.cyl(.025,.025,1.2,6,MAT.dark,-.3,.55,-.75,.3,0,.3);b.cyl(.025,.025,1.2,6,MAT.dark,.3,.55,-.75,.3,0,-.3);
    for(let i=0;i<16;i++){const a=i/16*Math.PI*2;b.box(.9,.35,.45,MAT.sand,Math.cos(a)*2.6,.18,Math.sin(a)*2.6,0,-a,0);if(i%2)b.box(.9,.35,.45,MAT.sand,Math.cos(a)*2.6,.5,Math.sin(a)*2.6,0,-a,0)}
    for(let i=0;i<6;i++)b.box(.5,.25,.3,MAT.crate,1+(i%3)*.52,.13+Math.floor(i/3)*.26,1.1);
    break}
  case'mlrs':{
    truck(b,8.5,3,cam,R);b.box(2.4,.9,4.8,cam,0,1.6,1.5);
    const yaw=b.piv('yaw',0,2.2,1.9),pitch=b.piv('pitch',0,.4,1.4,yaw);
    b.box(2.2,1.05,4.2,cam,0,0,-1.8,0,0,0,pitch);
    for(let i=0;i<12;i++)b.cyl(.13,.13,.06,10,MAT.black,-.85+(i%6)*.34,-.25+Math.floor(i/6)*.5,-3.92,-Math.PI/2,0,0,pitch);
    b.piv('muzzle',0,0,-4,pitch);break}
  case'tel':{
    truck(b,12.5,4,cam,R);b.box(2.5,.7,8.5,cam,0,1.55,1.6);
    const er=b.piv('pitch',0,2.3,5.5);
    b.box(.5,.5,9.8,MAT.steel,-.8,.2,-4.9,0,0,0,er);b.box(.5,.5,9.8,MAT.steel,.8,.2,-4.9,0,0,0,er);
    const ms=b.piv('missile',0,.95,-4.6,er);
    const msl=shellModel('ballistic');msl.rotation.x=-Math.PI/2;msl.name='msl';ms.add(msl);
    b.piv('muzzle',0,.95,-10,er);
    break}
  case'cruiseL':{
    truck(b,10.5,4,cam,R);b.box(2.5,.7,6.8,cam,0,1.55,1.6);
    const p=b.piv('pitch',0,2.1,4.8);
    for(let i=0;i<4;i++)b.box(.85,.85,7,cam,-.48+(i%2)*.96,.45+Math.floor(i/2)*.9,-3.4,0,0,0,p);
    b.piv('muzzle',-.48,.45,-7,p);break}
  case'droneSt':{
    b.box(6,2.6,2.4,cam,0,1.3,0);b.box(.9,1.8,.05,MAT.dark,1.5,1,-1.21);
    b.cyl(.08,.1,11,8,MAT.steel,-2.6,5.5,1.2);b.box(1.6,.06,.06,MAT.steel,-2.6,10.5,1.2);b.box(1.2,.06,.06,MAT.steel,-2.6,9.3,1.2);
    b.m(new THREE.SphereGeometry(.9,16,8,0,6.29,0,1.2),MAT.white,1.5,3.1,.4,-1,0,0);
    b.box(2.2,.9,6,cam,4.8,.75,1);b.wheels([3.9,5.7],[2.8],.4,.3);
    const p=b.piv('pitch',4.8,1.3,1.5);b.box(.5,.3,6.5,MAT.steel,0,0,-2.8,0,0,0,p);
    const d=shellModel('drone');d.rotation.x=-Math.PI/2;d.position.set(0,.5,-2.5);d.scale.setScalar(.6);d.name='uav';p.add(d);
    b.piv('muzzle',0,.5,-5,p);break}
  case'radar':{
    truck(b,8.2,3,cam,R);b.box(2.4,1.2,4.6,cam,0,1.8,1.4);
    const sp=b.piv('spin',0,3.0,1.6);b.cyl(.15,.15,1.4,8,MAT.steel,0,.6,0,0,0,0,sp);
    b.box(3.8,2.4,.28,MAT.olive,0,2.2,0,-.35,0,0,sp);b.box(3.6,2.2,.05,MAT.dark,0,2.22,-.16,-.35,0,0,sp);break}
  case'sam':{
    truck(b,9,3,cam,R);b.box(2.4,.7,5,cam,0,1.5,1.5);
    const yaw=b.piv('yaw',0,2.0,2.0),p=b.piv('pitch',0,.5,1,yaw);
    for(let i=0;i<4;i++)b.cyl(.32,.32,6,12,cam,-.36+(i%2)*.72,Math.floor(i/2)*.7,-2.4,-Math.PI/2,0,0,p);
    b.piv('muzzle',0,.4,-5.4,p);
    const sp=b.piv('spin',0,1.8,-2.6);b.box(1.6,1.1,.15,MAT.dark,0,.6,0,-.3,0,0,sp);b.cyl(.06,.06,1,6,MAT.steel,0,0,0,0,0,0,sp);break}
  case'dr':{
    truck(b,8.6,3,cam,R);b.box(2.4,.8,4.2,cam,0,1.6,1.4);
    const yaw=b.piv('yaw',0,2.1,1.6);b.box(1.9,1.2,2.2,cam,0,.6,0,0,0,0,yaw);b.cyl(.5,.55,.8,16,MAT.olive,0,1.6,.4,0,0,0,yaw);b.cyl(.2,.2,.5,8,MAT.dark,0,1.1,.4,0,0,0,yaw);
    const p=b.piv('pitch',0,.75,-1,yaw);b.cyl(.3,.3,.9,12,MAT.dark,0,0,-.4,-Math.PI/2,0,0,p);
    for(let i=0;i<6;i++){const a=i/6*6.283;b.cyl(.045,.045,3.1,6,MAT.steel,Math.cos(a)*.14,Math.sin(a)*.14,-2,-Math.PI/2,0,0,p)}
    b.box(.5,.5,.9,MAT.olive,.6,0,-.2,0,0,0,p);b.piv('muzzle',0,0,-3.6,p);break}
  case'hq':{
    const tent=(x,z,ry)=>{const t=b.m(new THREE.CylinderGeometry(2.6,2.6,8,3,1),MAT.canvas,x,1.3,z,0,ry,Math.PI/2);t.scale.set(1,1,1.2)};
    tent(-5,0,0);tent(5,2,0);b.box(6,2.6,2.4,cam,0,1.3,-8);b.box(6,2.6,2.4,cam,-2,1.3,9);
    for(const[x,z]of[[10,-6],[-11,6]]){b.cyl(.08,.12,14,6,MAT.steel,x,7,z);b.box(2,.05,.05,MAT.steel,x,13.5,z);b.box(1.4,.05,.05,MAT.steel,x,12,z)}
    b.m(new THREE.PlaneGeometry(26,18,8,6),MAT.net,0,4.2,0,-Math.PI/2,0,0);
    for(const[x,z]of[[-12,-8],[12,-8],[-12,8],[12,8]])b.cyl(.06,.06,4.2,6,MAT.steel,x,2.1,z);
    truck(b,7,2,cam,b.piv('t1',9,0,10));
    b.box(1.6,1.2,1,MAT.olive,-8,.6,-9);
    break}
  case'ammo':{
    for(const[w,d,x,z]of[[44,3,0,-17],[44,3,0,17],[3,34,-22,0],[3,34,22,0]])b.box(w,2.6,d,MAT.earth,x,1.1,z);
    for(let i=0;i<3;i++){const ig=b.m(new THREE.CylinderGeometry(4,4,12,16,1,false,0,Math.PI),MAT.concrete,-13+i*13,0,-6,0,0,Math.PI/2);ig.rotation.set(Math.PI/2,0,Math.PI/2);ig.position.set(-13+i*13,0,-6);b.box(8,4,.4,MAT.concrete,-13+i*13,2,-.2)}
    for(let i=0;i<14;i++){const x=-15+(i%7)*4.4,z=7+Math.floor(i/7)*4;b.box(2.8,1.2,1.6,MAT.crate,x,.6,z);if(i%3)b.box(2.6,1.1,1.5,MAT.crate,x+.1,1.75,z)}
    break}
  case'fuel':{
    for(let i=0;i<3;i++){const x=-16+i*16;b.cyl(6.2,6.2,8,28,MAT.tank,x,4,-4);b.m(new THREE.ConeGeometry(6.3,1.2,28),MAT.tank,x,8.6,-4);b.cyl(.15,.15,6,6,MAT.steel,x+6.4,3,-4)}
    for(const[w,d,x,z]of[[56,1.6,0,-14],[56,1.6,0,8],[1.6,22,-28,-3],[1.6,22,28,-3]])b.box(w,1.8,d,MAT.earth,x,.9,z);
    b.cyl(.25,.25,48,8,MAT.steel,0,1.2,4,0,0,Math.PI/2);b.box(5,3,4,MAT.concrete,22,1.5,12);
    const tr=b.piv('tk',-10,0,14);truck(b,9,3,cam,tr);b.cyl(1.1,1.1,5.5,14,MAT.tank,0,2.4,1,Math.PI/2,0,0,tr);
    break}
  case'generator':{
    for(let i=0;i<4;i++){b.box(6,2.6,2.4,cam,-9+i*6,1.3,-4,0,0,0);b.cyl(.18,.18,1.6,8,MAT.dark,-10+i*6,3.3,-4.6)}
    b.box(3,2.6,2,MAT.steel,6,1.3,5);for(let i=0;i<6;i++)b.box(.1,2.2,2.1,MAT.dark,4.6+i*.55,1.2,5);
    b.m(new THREE.SphereGeometry(3,16,8),MAT.black,-8,.7,6).scale.set(1.5,.25,1);
    for(let i=0;i<4;i++){b.cyl(.12,.15,7,6,MAT.crate,-12+i*8,3.5,10);b.box(1.4,.08,.08,MAT.crate,-12+i*8,6.6,10)}
    for(let i=0;i<3;i++)b.cyl(.02,.02,8,4,MAT.wire,-8+i*8,6.5,10,0,0,Math.PI/2);
    break}
  case'tank':{
    b.box(3.4,1.1,6.8,cam,0,1.25,0);b.box(3.3,.5,1.4,cam,0,1.45,-3.5,.55,0,0);
    for(const sx of[-1,1])b.tracks(sx*1.6,7.1,R,cam,true);
    b.box(1.4,.06,1.2,MAT.dark,0,1.82,2.7);for(const sx of[-1,1])b.cyl(.09,.09,.05,10,MAT.lamp,sx*1.2,1.65,-3.9,Math.PI/2,0,0);
    const yaw=b.piv('yaw',0,2.15,.3);b.box(2.9,.85,3.4,cam,0,0,0,0,0,0,yaw);b.box(2.4,.4,1.2,cam,0,.1,-1.9,-.3,0,0,yaw);b.box(2.5,.55,.9,cam,0,.05,2.05,0,0,0,yaw);
    b.cyl(.32,.36,.3,14,cam,.65,.55,.4,0,0,0,yaw);b.cyl(.28,.28,.05,14,MAT.dark,.65,.72,.4,0,0,0,yaw);b.cyl(.025,.03,2.6,6,MAT.dark,-1.1,1.7,1.6,0,0,0,yaw);b.box(.5,.3,.5,MAT.canvas,-.9,.55,-.3,0,0,0,yaw);
    for(const sx of[-1,1])for(let k=0;k<3;k++)b.cyl(.06,.06,.28,8,MAT.dark,sx*1.42,.3+k*.12,-1.,Math.PI/2-.4,sx*.5,0,yaw);
    const p=b.piv('pitch',0,.05,-1.6,yaw);b.cyl(.08,.1,5.2,12,cam,0,0,-2.6,-Math.PI/2,0,0,p);b.piv('muzzle',0,0,-5.3,p);break}
  case'apc':{
    b.box(2.8,1.8,7,cam,0,1.65,0);b.box(2.7,.9,1.4,cam,0,1.4,-3.8,.7,0,0);
    b.wheels([-1.35,1.35],[-2.6,-.9,.9,2.6],.55,.45);
    const yaw=b.piv('yaw',0,2.75,-.6);b.box(1.2,.6,1.4,cam,0,0,0,0,0,0,yaw);b.cyl(.05,.05,2,8,MAT.dark,0,.1,-1.3,-Math.PI/2,0,0,yaw);break}
  case'truck':{
    truck(b,8,3,cam,R);b.box(2.5,1.9,5,MAT.canvas,0,2.3,1.3);b.box(2.55,.12,5.05,MAT.canvas,0,3.28,1.3);break}
  case'bunker':{
    const mo=b.m(new THREE.SphereGeometry(1,24,12,0,6.29,0,1.5),MAT.earth,0,-1,0);mo.scale.set(13,7,10);
    b.box(14,4.2,9,MAT.concrete,0,2.1,-2.5);b.box(10,.6,.4,MAT.black,0,3,-7.05);b.box(3,3,4,MAT.concrete,5,1.5,6);b.box(2,2.4,.2,MAT.black,5,1.2,8.05);
    b.cyl(.2,.2,3,6,MAT.steel,-4,5.2,-1);break}
  case'bridge':{
    const len=extra.len,w=extra.rail?6.5:11,drop=extra.drop;
    const nsp=Math.max(3,Math.round(len/30)),sl=len/nsp;
    for(let i=0;i<nsp;i++){const sp=b.piv('span'+i,0,0,-len/2+sl*(i+.5));
      b.box(w,1.3,sl-.1,MAT.concrete,0,-.65,0,0,0,0,sp);
      if(extra.rail){for(const sx of[-1,1]){b.box(.35,.35,sl,MAT.rust,sx*w/2,5,0,0,0,0,sp);b.box(.35,5,.35,MAT.rust,sx*w/2,2.5,-sl/2+.2,0,0,0,sp);b.box(.3,7,.3,MAT.rust,sx*w/2,2.5,0,Math.atan2(sl,5)*.9,0,0,sp)}b.box(w,.3,.3,MAT.rust,0,5,-sl/2+.2,0,0,0,sp);b.box(.15,.18,sl,MAT.steel,-.72,.1,0,0,0,0,sp);b.box(.15,.18,sl,MAT.steel,.72,.1,0,0,0,0,sp)}
      else{for(const sx of[-1,1])b.box(.25,1,sl,MAT.concrete,sx*(w/2-.1),.5,0,0,0,0,sp);b.box(w*.9,.05,sl,MAT.dark,0,.02,0,0,0,0,sp)}
    }
    for(let i=1;i<nsp;i++){b.box(w*.7,drop+2,3,MAT.concrete,0,-(drop+2)/2-1,-len/2+sl*i);}
    for(const s of[-1,1])b.box(w+1,drop+1,4,MAT.concrete,0,-(drop+1)/2,s*len/2);
    break}
  case'train':{
    // costruito a vagoni separati: vedi buildTrain
    break}
  case'hangar':{
    const h=b.m(new THREE.CylinderGeometry(13,13,42,24,1,true,0,Math.PI),MAT.roofs,0,0,0,0,0,0);h.rotation.set(Math.PI/2,0,Math.PI/2);h.position.set(0,0,0);
    h.material=MAT.roofs;h.material.side=THREE.DoubleSide;
    b.m(new THREE.CircleGeometry(13,24,0,Math.PI),MAT.roofs,0,0,21,0,0,0);
    b.box(70,.2,50,MAT.concrete,0,.1,-40);b.box(8,.05,600,MAT.concrete,30,.12,-200);
    const d=shellModel('drone');d.rotation.x=-Math.PI/2;d.position.set(-14,1.4,-30);R.add(d);
    b.cyl(.06,.06,6,6,MAT.steel,-30,3,-15);break}
  }
  marker;
  const g=b.bake();
  g.userData.type=type;
  return g;
}
function buildTrain(side){
  const cars=[];const cam=side==='player'?MAT.player:MAT.enemy;
  for(let i=0;i<9;i++){const b=new MB();const L=i===0?17:13;
    b.box(2.9,.5,L,MAT.dark,0,1.25,0);for(const z of[-L/2+2,L/2-2]){b.box(2.4,.7,2.6,MAT.dark,0,.6,z)}
    if(i===0){b.box(2.9,3.2,L-4,MAT.olive,0,3.1,1.4);b.box(2.9,3.6,3.6,MAT.olive,0,3.3,-L/2+1.8);b.box(2.6,.8,.05,MAT.glass,0,4.2,-L/2-.02)}
    else if(i%3===1){b.cyl(1.4,1.4,L-1,18,MAT.tank,0,3,0,Math.PI/2,0,0)}
    else if(i%3===2){b.box(2.6,1.6,4.5,cam,0,2.3,-3);b.box(2.6,1.6,4.5,cam,0,2.3,3);b.box(1.3,.6,2,cam,0,3.4,-3)}
    else{b.box(2.9,3,L-.6,MAT.rust,0,3,0)}
    const g=b.bake();g.userData.len=L;cars.push(g)}
  return cars;
}

/* resa "distrutta" */
function wreckModel(g,type,structure){
  g.traverse(o=>{if(o.isMesh){o.material=MAT.burnt}});
  if(structure){g.scale.y*=.45;g.rotation.z+=(Math.random()-.5)*.08}
  else{g.rotation.z+=(Math.random()-.5)*.35;g.rotation.x+=(Math.random()-.5)*.2;g.position.y-=.25;
    const yaw=g.getObjectByName('yaw');if(yaw){yaw.rotation.z=.4;yaw.position.y+=.3}
    const p=g.getObjectByName('pitch');if(p)p.rotation.x=-.15}
}

/* alberi e scenari instanziati */
/* ---- alberi ad alta definizione: chiome fatte di ciuffi di foglie (carte con trasparenza) ----
   atlante 512×512: sinistra = rametti di latifoglia, destra = rami di conifera, striscia in basso = corteccia e fogliame pieno */
let TREE_ATLAS=null;
function treeAtlas(){
  if(TREE_ATLAS)return TREE_ATLAS;const n=512;const cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d');const r=mulberry(4242);
  g.clearRect(0,0,n,n);
  // latifoglia: foglie ellittiche addensate al centro del ciuffo, con piccoli rametti
  g.strokeStyle='rgba(70,52,34,.9)';g.lineWidth=2;for(let i=0;i<9;i++){g.beginPath();g.moveTo(128,420);g.quadraticCurveTo(128+(r()-.5)*120,300,128+(r()-.5)*200,60+r()*200);g.stroke()}
  for(let i=0;i<1100;i++){const a=r()*6.283,d=Math.pow(r(),.62)*118;const x=128+Math.cos(a)*d,y=225+Math.sin(a)*d*1.55;if(y<8||y>452)continue;
    const L=.7+r()*.55,hue=r();const cr=(70+hue*50)*L,cg=(104+hue*46)*L,cb=(38+hue*18)*L;
    g.save();g.translate(x,y);g.rotate(r()*6.283);g.fillStyle=`rgb(${cr|0},${cg|0},${cb|0})`;g.beginPath();g.ellipse(0,0,5+r()*5,2.6+r()*2.4,0,0,6.283);g.fill();
    g.fillStyle=`rgba(255,255,230,${.08+r()*.12})`;g.beginPath();g.ellipse(-1,-1,3,1.2,0,0,6.283);g.fill();g.restore()}
  // conifera: ramo principale con rametti e aghi fitti, leggermente pendente
  for(let b=0;b<3;b++){const y0=90+b*130;g.strokeStyle='rgb(60,45,32)';g.lineWidth=3;g.beginPath();g.moveTo(262,y0);g.quadraticCurveTo(380,y0+18,508,y0+40);g.stroke();
    for(let k=0;k<34;k++){const t=k/34,bx=262+t*246,by=y0+t*t*40;for(const sd of[-1,1]){const len=(46-30*t)*(.7+r()*.5);const ex=bx+len*.55,ey=by+sd*len*.8+12;
      g.strokeStyle='rgba(50,40,28,.8)';g.lineWidth=1.2;g.beginPath();g.moveTo(bx,by);g.lineTo(ex,ey);g.stroke();
      for(let m=0;m<16;m++){const u=m/16,px=bx+(ex-bx)*u,py=by+(ey-by)*u;const L=.75+r()*.5;g.strokeStyle=`rgb(${(46+r()*18)*L|0},${(84+r()*26)*L|0},${(52+r()*16)*L|0})`;g.lineWidth=1.6;
        g.beginPath();g.moveTo(px,py);g.lineTo(px+5+r()*4,py+(r()-.3)*7);g.stroke();g.beginPath();g.moveTo(px,py);g.lineTo(px+4+r()*4,py-(r()-.3)*7);g.stroke()}}}}
  // corteccia (x 0–384) e fogliame pieno (x 384–512) nella striscia in basso
  g.fillStyle='#6b5843';g.fillRect(0,468,384,44);for(let i=0;i<400;i++){const v=40+r()*50|0;g.fillStyle=`rgba(${v+20},${v+8},${v},.5)`;g.fillRect(r()*384,468+r()*44,1+r()*2,4+r()*10)}
  g.fillStyle='#3c5a2c';g.fillRect(384,468,128,44);for(let i=0;i<300;i++){const v=r();g.fillStyle=`rgba(${20+v*40|0},${40+v*50|0},${16+v*20|0},.6)`;g.fillRect(384+r()*128,468+r()*44,2,2)}
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;
  return TREE_ATLAS=t;
}
function treeGeometryHD(kind){
  const r=mulberry(kind.length*577+29);const P=[],N=[],U=[],C=[],I=[];
  const REG={leaf:[.01,.12,.49,.985],ndl:[.515,.1,.995,.86],bark:[.01,.005,.74,.08],fol:[.76,.005,.99,.08]};
  const tint={broad:[1,1,1],pine:[.92,1,.9],acacia:[1.25,1.18,.8],shrub:[1.02,1,.82],conifer:[1,1,1]}[kind]||[1,1,1];
  const vert=(x,y,z,nx,ny,nz,u,v,c)=>{P.push(x,y,z);N.push(nx,ny,nz);U.push(u,v);C.push(c[0]*1.35,c[1]*1.35,c[2]*1.35);return P.length/3-1};
  // carta a due facce con normale "sferica" (rispetto al centro della chioma): luce morbida e volumetrica
  const card=(cx,cy,cz,w,h,dir,up,reg,ctr,col,flatN,noFlip)=>{
    const d=new THREE.Vector3(...dir).normalize(),u0=new THREE.Vector3(...up);const t=new THREE.Vector3().crossVectors(u0,d).normalize();if(t.lengthSq()<.01)t.set(1,0,0);const b=new THREE.Vector3().crossVectors(d,t).normalize();
    let nn=new THREE.Vector3(cx-ctr[0],cy-ctr[1],cz-ctr[2]).normalize().multiplyScalar(.8).add(new THREE.Vector3(0,.35,0)).normalize();if(flatN)nn.set(0,1,0).lerp(nn,.4).normalize();
    const q=[[-1,-1],[1,-1],[1,1],[-1,1]],ids=[];const fl=!noFlip&&r()<.5;
    for(const[sx,sy]of q){const x=cx+t.x*sx*w/2+b.x*sy*h/2,y=cy+t.y*sx*w/2+b.y*sy*h/2,z=cz+t.z*sx*w/2+b.z*sy*h/2;
      const uu=reg[0]+(reg[2]-reg[0])*((fl?-sx:sx)*.5+.5),vv=reg[1]+(reg[3]-reg[1])*(sy*.5+.5);ids.push(vert(x,y,z,nn.x,nn.y,nn.z,uu,vv,col))}
    I.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);const j=ids.map(k=>vert(P[k*3],P[k*3+1],P[k*3+2],nn.x,nn.y,nn.z,U[k*2],U[k*2+1],col));I.push(j[0],j[2],j[1],j[0],j[3],j[2])};
  // cilindro (tronco/rami) e volumi pieni interni, mappati su regioni opache dell'atlante
  const solid=(geo,reg,col,mat)=>{geo=geo.index?geo.toNonIndexed():geo;if(mat)geo.applyMatrix4(mat);geo.computeVertexNormals();const p=geo.attributes.position,nm=geo.attributes.normal,uv=geo.attributes.uv;
    for(let i=0;i<p.count;i+=3){const ids=[];for(let k=0;k<3;k++){const q=i+k;const uu=uv?uv.getX(q):.5,vv=uv?uv.getY(q):.5;ids.push(vert(p.getX(q),p.getY(q),p.getZ(q),nm.getX(q),nm.getY(q),nm.getZ(q),reg[0]+(reg[2]-reg[0])*(uu%1),reg[1]+(reg[3]-reg[1])*vv,col))}I.push(...ids)}};
  const M=(x,y,z,sx=1,sy=1,sz=1,rx=0,rz=0)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,0,rz)),new THREE.Vector3(sx,sy,sz));
  const trunk=(r0,r1,h,x=0,z=0,rx=0,rz=0,y=0)=>solid(new THREE.CylinderGeometry(r0,r1,h,7,1,true),REG.bark,[1,1,1],new THREE.Matrix4().makeTranslation(x,y,z).multiply(M(0,0,0,1,1,1,rx,rz)).multiply(new THREE.Matrix4().makeTranslation(0,h/2,0)));
  const rv=()=>[r()-.5,r()-.5,r()-.5];
  const crown=(blobs,cards,size,flat)=>{let cx=0,cy=0,cz=0;for(const q of blobs){cx+=q[0];cy+=q[1];cz+=q[2]}cx/=blobs.length;cy/=blobs.length;cz/=blobs.length;const ctr=[cx,cy,cz];
    for(const q of blobs){solid(new THREE.IcosahedronGeometry(q[3]*.74,0),REG.fol,[.62*tint[0],.62*tint[1],.62*tint[2]],M(q[0],q[1],q[2],1,flat||1,1))}
    for(const q of blobs){const k=Math.round(cards*q[3]/2.2);for(let i=0;i<k;i++){const v=new THREE.Vector3(...rv()).normalize();v.y*=flat||1;
      const px=q[0]+v.x*q[3]*(.55+r()*.5),py=q[1]+v.y*q[3]*(.55+r()*.5),pz=q[2]+v.z*q[3]*(.55+r()*.5);
      const ao=.62+.38*clamp((py-cy)/(q[3]*1.6)+.5,0,1)+.12*v.length();const s=size*(.75+r()*.5);
      const dir=flat?[v.x*.4+(r()-.5)*.3,1,v.z*.4+(r()-.5)*.3]:[v.x+(r()-.5)*1.1,v.y+(r()-.5)*1.1+.2,v.z+(r()-.5)*1.1];
      card(px,py,pz,s,s*1.15,dir,[0,1,.001],REG.leaf,ctr,[ao*tint[0],ao*tint[1],ao*tint[2]],!!flat)}}};
  if(kind==='conifer'){
    trunk(.13,.3,10.5);solid(new THREE.ConeGeometry(1.9,8.2,8,1,true),REG.fol,[.5,.55,.5],M(0,6.2,0));
    const wh=9;for(let i=0;i<wh;i++){const f=i/(wh-1),y=2.1+f*8.2,R=2.75*(1-f)+.45;const nb=Math.round(8-f*3);const a0=r()*6.283;
      for(let k=0;k<nb;k++){const a=a0+k/nb*6.283+(r()-.5)*.4;const dx=Math.cos(a),dz=Math.sin(a);const L=R*(.85+r()*.3);
        const ao=.55+.45*f+.1*r();card(dx*L*.5,y-L*.16,dz*L*.5,L*1.05,.95+R*.18,[-dx*.3,1,-dz*.3],[dz,0,-dx],REG.ndl,[0,y+1.2,0],[ao,ao,ao],false,true)}}
    // cima
    card(0,10.9,0,.9,1.5,[1,0,.2],[0,1,0],REG.ndl,[0,9,0],[1,1,1]);card(0,10.9,0,.9,1.5,[-.2,0,1],[0,1,0],REG.ndl,[0,9,0],[1,1,1]);
  }else if(kind==='broad'){
    trunk(.2,.34,3.8);trunk(.08,.15,2.4,.1,0,.1,-.55,3.1);trunk(.07,.13,2.2,-.1,.1,-.5,.45,3.3);
    crown([[0,5.4,0,2.5],[1.5,6.1,.6,1.9],[-1.4,5.8,-.5,1.9],[.3,7,-.8,1.7],[-.4,6.7,1.1,1.6],[1,4.7,-1,1.5]],9,2.3);
  }else if(kind==='pine'){
    trunk(.18,.3,7.8);trunk(.07,.12,2,0,0,0,-.7,6.4);trunk(.07,.12,2,0,0,0,.7,6.6);
    crown([[0,8.3,0,2.8],[1.5,8.7,.3,1.9],[-1.3,8.5,-.6,1.8],[.2,9.2,1,1.6]],12,2.2,.45);
  }else if(kind==='acacia'){
    trunk(.16,.26,3.5);trunk(.08,.13,2.6,0,0,0,-.55,3.1);trunk(.08,.12,2.4,0,0,.2,.5,3.1);
    crown([[0,5.4,0,3.4],[1.7,5.7,.4,2.3],[-1.6,5.6,-.3,2.2],[.2,5.9,1.5,2]],12,2.4,.3);
  }else{
    crown([[0,.75,0,1.2],[.8,.55,.3,.9],[-.6,.6,-.4,.85]],10,1.2,.7);
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setIndex(I);g.computeBoundingSphere();return g;
}
function treeGeometry(kind,low){
  const parts=[];const r=mulberry(kind.length*977+13);const ID=low?0:1,CS=low?5:8;
  const add=(geo,col,x,y,z,sx=1,sy=1,sz=1,crown=true)=>{geo=geo.index?geo.toNonIndexed():geo;geo.scale(sx,sy,sz);geo.translate(x,y,z);
    const pa=geo.attributes.position;
    if(crown){for(let i=0;i<pa.count;i++){const px=pa.getX(i),py=pa.getY(i),pz=pa.getZ(i);const h=hash2(Math.round(px*7),Math.round(py*7)+Math.round(pz*7)*131,5)-.5;
      const dx=px-x,dz=pz-z;pa.setXYZ(i,x+dx*(1+h*.36),py+h*.35*sy,z+dz*(1+h*.36))}}
    const c=new THREE.Color(col).multiplyScalar(crown?1.9:1.3);const a=new Float32Array(pa.count*3);for(let i=0;i<pa.count;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}
    geo.setAttribute('color',new THREE.BufferAttribute(a,3));for(const k of Object.keys(geo.attributes))if(!['position','color'].includes(k))geo.deleteAttribute(k);parts.push(geo)};
  const trunk='#4a3a2a';const T=(r0,r1,h,col)=>add(new THREE.CylinderGeometry(r0,r1,h,low?4:6),col||trunk,0,h/2,0,1,1,1,false);
  if(kind==='conifer'){T(.14,.28,4);const lv=low?4:6;for(let i=0;i<lv;i++){const f=i/(lv-1);add(new THREE.ConeGeometry(2.6-f*1.9,low?3.6:2.8,CS),i%2?'#2c4729':'#335230',0,2.4+i*(low?2:1.25),0,1,1,1)}}
  else if(kind==='broad'){T(.2,.34,3.6);add(new THREE.CylinderGeometry(.08,.14,2.2,4),trunk,.5,3.8,.2,1,1,1,false);
    const bl=[[0,5.2,0,2.5],[1.4,6,.6,1.9],[-1.3,5.7,-.5,1.9],[.3,6.9,-.8,1.7],[-.4,6.6,1.1,1.6],[1,4.6,-1,1.5]];for(const q of bl)add(new THREE.IcosahedronGeometry(q[3],ID),r()<.5?'#3b5628':'#46622f',q[0],q[1],q[2],1,.85,1)}
  else if(kind==='acacia'){T(.16,.26,3.4,'#5a4632');add(new THREE.CylinderGeometry(.08,.13,2.4,4),'#5a4632',.9,4,0,1,1,1,false);add(new THREE.CylinderGeometry(.08,.12,2.2,4),'#5a4632',-.8,3.9,.3,1,1,1,false);
    for(const q of[[0,5.3,0,3.4],[1.7,5.6,.4,2.3],[-1.6,5.5,-.3,2.2],[.2,5.8,1.5,2]])add(new THREE.SphereGeometry(q[3],low?6:10,low?3:5),r()<.5?'#66702f':'#727a38',q[0],q[1],q[2],1,.26,1)}
  else if(kind==='pine'){T(.18,.3,7.5,'#5a4632');for(const q of[[0,8.2,0,2.8],[1.5,8.6,.3,1.9],[-1.3,8.4,-.6,1.8],[.2,9.2,1,1.6]])add(new THREE.IcosahedronGeometry(q[3],ID),r()<.5?'#3c5330':'#45603a',q[0],q[1],q[2],1,.42,1)}
  else{for(const q of[[0,.7,0,1.2],[.8,.5,.3,.85],[-.6,.55,-.4,.8]])add(new THREE.IcosahedronGeometry(q[3],ID),'#7a7346',q[0],q[1],q[2],1,.62,1)}
  const g=mergeGeometries(parts,false);g.computeVertexNormals();
  // occlusione: più scuro in basso e all'interno della chioma
  g.computeBoundingBox();const bb=g.boundingBox,P=g.attributes.position,C=g.attributes.color;const H=bb.max.y-bb.min.y,R=Math.max(bb.max.x,-bb.min.x,bb.max.z,-bb.min.z)||1;
  for(let i=0;i<P.count;i++){const y=(P.getY(i)-bb.min.y)/H,rad=Math.hypot(P.getX(i),P.getZ(i))/R;const f=.5+.32*y+.3*rad;C.setXYZ(i,C.getX(i)*f,C.getY(i)*f,C.getZ(i)*f)}
  return g;
}
