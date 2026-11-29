/* ===================== TERRENO GPU (clipmap) E ACQUA ===================== */
const CLIP_N=32;
const noiseTex=(()=>{const n=256,d=new Uint8Array(n*n*4);const r=mulberry(99);
  // rumore a più frequenze, tileable, canali indipendenti
  const oct=(x,y,s,per)=>{let v=0,a=.5,f=1,t=0;for(let o=0;o<5;o++){const p=per*f;const fx=x*p/n,fy=y*p/n;const ix=Math.floor(fx),iy=Math.floor(fy),ax=fx-ix,ay=fy-iy;
      const h=(i,j)=>hash2(((i%p)+p)%p,((j%p)+p)%p,s+o);const ux=ax*ax*(3-2*ax),uy=ay*ay*(3-2*ay);
      v+=a*lerp(lerp(h(ix,iy),h(ix+1,iy),ux),lerp(h(ix,iy+1),h(ix+1,iy+1),ux),uy);t+=a;a*=.5;f*=2}return v/t};
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4;d[k]=oct(x,y,1,4)*255;d[k+1]=oct(x,y,2,8)*255;d[k+2]=oct(x,y,3,16)*255;d[k+3]=r()*255}
  const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t})();

const GLSL_TERRAIN_COMMON=`
uniform sampler2D uHM; uniform float uL; uniform vec2 uC; uniform vec3 uDet; uniform int uSeed;
uniform vec4 uLA[8]; uniform vec4 uLB[8]; uniform vec4 uLC[8]; uniform vec4 uLD[8]; uniform int uNL;
uniform int uRiver; uniform float uRiverLvl; uniform float uBank;
${GLSL_NOISE}
vec2 hmS(vec2 p){
  float N=${HM_N}.;
  vec2 g=(p-uC+uL*.5)/uL*(N-1.); g=clamp(g,vec2(0.),vec2(N-1.001));
  vec2 fl=floor(g); ivec2 i=ivec2(fl); vec2 f=g-fl;
  vec2 a=texelFetch(uHM,i,0).rg,b=texelFetch(uHM,i+ivec2(1,0),0).rg,c=texelFetch(uHM,i+ivec2(0,1),0).rg,d=texelFetch(uHM,i+ivec2(1,1),0).rg;
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
float lineSD(int i,vec2 p){
  vec4 A=uLA[i],B=uLB[i],C=uLC[i],D=uLD[i];
  float u=A.x<.5?p.x:p.y, v=A.x<.5?p.y:p.x;
  float f=A.y+B.x*sin(u*B.y+B.z)+B.w*sin(u*C.x+C.y)+C.z*sin(u*C.w+D.x);
  float df=B.x*B.y*cos(u*B.y+B.z)+B.w*C.x*cos(u*C.x+C.y)+C.z*C.w*cos(u*C.w+D.x);
  float d=(v-f)/sqrt(1.+df*df);
  float o=max(A.z-u,u-A.w); if(o>0.)d=length(vec2(d,o));
  return d;
}
uniform vec4 uRip;
float detailN(vec2 p){float v=uDet.x*(vnoise(p/230.,uSeed)-.5)*2.+uDet.y*(vnoise(p/71.,uSeed+7)-.5)*2.+uDet.z*(vnoise(p/23.,uSeed+13)-.5)*2.;
  if(uRip.x>0.){float u=p.x*cos(uRip.z)+p.y*sin(uRip.z);v+=uRip.x*(pow(abs(sin(u/uRip.y+uRip.w*(vnoise(p/1900.,uSeed+21)-.5)*6.)),1.5)-.45);}
  return v;}
float riverCarve(vec2 p,float h){
  if(uRiver<0)return h;
  float d=abs(lineSD(uRiver,p)); float w=uLD[uRiver].y;
  float t=uRiverLvl-6.+6.*smoothstep(w*.5-12.,w*.5+8.,d)+max(0.,d-w*.5-8.)*uBank;
  return min(h,t);
}
float HT(vec2 p){vec2 s=hmS(p);return riverCarve(p,s.x+s.y*detailN(p));}
`;

function terrainUniforms(map){
  return Object.assign({
    uHM:{value:map.hmTex},uL:{value:map.L},uC:{value:new THREE.Vector2(map.cx,map.cz)},uDet:{value:new THREE.Vector3(...map.det)},uSeed:{value:map.dseed},uRip:{value:new THREE.Vector4(...map.rip)},
    uRiver:{value:map.riverIdx},uRiverLvl:{value:map.riverLevel},uBank:{value:map.bankSlope},
  },map.lineUniforms());
}

class Terrain{
  constructor(map,q){
    this.map=map;this.q=q||{};this.group=new THREE.Group();this.levels=[];
    const B=map.B,col=c=>new THREE.Color(c);
    this.shared=Object.assign(terrainUniforms(map),{
      uMacro:{value:map.macTex},uNoise:{value:noiseTex},
      uGA:{value:col(B.grass[0])},uGB:{value:col(B.grass[1])},uDirt:{value:col(B.dirt)},uRock:{value:col(B.rock)},uSand:{value:col(B.sand)},uSnowC:{value:col(B.snow)},
      uSnowLine:{value:B.snowline},uRockLine:{value:map.biomeId==='montagna'?1750:1e9},uWaterLvl:{value:map.water==null?-1e9:map.water},uDryRiver:{value:map.biomeId==='deserto'?1:0},
      uSnowCover:{value:(map.weatherId==='neve'?.75:0)+(map.biomeId==='tundra'?1:0)},uUrbanK:{value:B.urban},uFarmK:{value:B.farm},
      uTundra:{value:map.biomeId==='tundra'?1:0},uCoast:{value:map.biomeId==='costa'?1:0},uPivot:{value:map.biomeId==='savana'?1:0},uRockK:{value:map.biomeId==='montagna'?1:map.biomeId==='tundra'?.4:0},uT:{value:TERRA},uTM:{value:TERRA_MEAN},uCanopy:{value:q&&!q.shadows?0:1},uCamT:{value:new THREE.Vector3()},uCamAGL:{value:10},uTime:{value:0},uAO:{value:map.aoTex},uCloud:{value:null},uCloudY:{value:1500},uCloudK:{value:0},uSunT:{value:new THREE.Vector3(0,1,0)},
    });
    const full=this.makeGrid(false),ring=this.makeGrid(true);
    for(let k=0;k<16;k++){
      const u={uLev:{value:new THREE.Vector2()},uCell:{value:1},uHalf:{value:1},uInner:{value:new THREE.Vector3(0,0,-1)}};
      const mat=this.makeMat(u);
      const mesh=new THREE.Mesh(k?ring:full,mat);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=-1;
      this.group.add(mesh);this.levels.push({mesh,u});
    }
  }
  makeGrid(ring){
    const n=CLIP_N,pos=[],idx=[],W=2*n+1;
    for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++)pos.push(i,0,j);
    const id=(i,j)=>(j+n)*W+(i+n);
    for(let j=-n;j<n;j++)for(let i=-n;i<n;i++){
      if(ring&&i>=-n/2+1&&i<=n/2-2&&j>=-n/2+1&&j<=n/2-2)continue;
      const a=id(i,j),b=id(i+1,j),c=id(i,j+1),d=id(i+1,j+1);
      if((i+j)&1){idx.push(a,c,b,b,c,d)}else{idx.push(a,c,d,a,d,b)}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
    g.setAttribute('normal',new THREE.Float32BufferAttribute(new Array(pos.length).fill(0),3));
    return g;
  }
  makeMat(u){
    const mat=new THREE.MeshLambertMaterial({color:0xffffff});const lowQ=!this.q.shadows;
    const sh=this.shared;
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,sh,u,ATMO);s.fragmentShader='#define FOG_SUN\n'+(lowQ?'#define TS_SINGLE\n':'')+s.fragmentShader;
      s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
${GLSL_TERRAIN_COMMON}
uniform vec2 uLev; uniform float uCell; uniform float uHalf; uniform vec3 uCamT; uniform sampler2D uMacro; uniform float uCanopy; uniform float uWaterLvl;
// a distanza le celle del terreno sono più larghe del fiume: si abbassa il corridoio del fiume sotto il pelo dell'acqua
// così l'acqua resta continua e non compare/scompare mentre la camera si muove
float HTV(vec2 p,float c){float h=HT(p);if(uRiver>=0&&uWaterLvl>-1e8&&c>3.){float dr=abs(lineSD(uRiver,p));if(dr<uLD[uRiver].y*.5+c*.6)h=min(h,uRiverLvl-1.2);}return h;}
varying vec3 vW; varying vec3 vWN; varying float vDist;
float CAN(vec2 p){vec4 m=textureLod(uMacro,(p-uC)/uL+.5,0.);float f=smoothstep(.43,.53,m.r+(vnoise(p/180.,uSeed+5)-.5)*.5);return f*(11.+8.*vnoise(p/37.,uSeed+9));}`)
      .replace('#include <beginnormal_vertex>',`
vec2 gp=position.xz; vec2 wp=uLev+gp*uCell;
// transizione calcolata sulla griglia del livello: al bordo i vertici coincidono con quelli del livello più grosso (niente fessure)
float cheb=max(abs(gp.x),abs(gp.y))/${CLIP_N}.;
float mk=smoothstep(.72,.93,cheb);
wp-=mod(gp,2.)*uCell*mk;
float e=uCell*(1.+mk);
float hc=HTV(wp,e);
float hl=HTV(wp-vec2(e,0.),e),hr=HTV(wp+vec2(e,0.),e),hd=HTV(wp-vec2(0.,e),e),hu=HTV(wp+vec2(0.,e),e);
float cf=smoothstep(1700.,3300.,length(wp-uCamT.xz))*uCanopy;
if(cf>0.){hc+=CAN(wp)*cf;hl+=CAN(wp-vec2(e,0.))*cf;hr+=CAN(wp+vec2(e,0.))*cf;hd+=CAN(wp-vec2(0.,e))*cf;hu+=CAN(wp+vec2(0.,e))*cf;}
vec3 objectNormal=normalize(vec3(hl-hr,2.*e,hd-hu));
vec2 dc=wp-uCamT.xz; float curv=dot(dc,dc)/${(2*EARTH_R).toFixed(1)};
vW=vec3(wp.x,hc,wp.y); vWN=objectNormal; vDist=length(vec3(dc.x,hc-uCamT.y,dc.y));
vec3 tPos=vec3(wp.x,hc-curv,wp.y);`)
      .replace('#include <begin_vertex>','vec3 transformed=tPos;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
uniform sampler2D uMacro; uniform sampler2D uNoise; uniform vec3 uInner; uniform sampler2D uAO; uniform sampler2D uCloud; uniform float uCloudY,uCloudK; uniform vec3 uSunT;
uniform float uCamAGL;
uniform vec3 uGA,uGB,uDirt,uRock,uSand,uSnowC; uniform float uRockLine,uSnowLine,uWaterLvl,uDryRiver,uSnowCover,uUrbanK,uFarmK,uTundra,uTime,uCoast,uRockK,uPivot;
uniform vec4 uLA[8]; uniform vec4 uLB[8]; uniform vec4 uLC[8]; uniform vec4 uLD[8]; uniform int uNL; uniform float uL; uniform vec2 uC; uniform int uSeed;
${GLSL_NOISE}
float lineSD(int i,vec2 p){
  vec4 A=uLA[i],B=uLB[i],C=uLC[i],D=uLD[i];
  float u=A.x<.5?p.x:p.y, v=A.x<.5?p.y:p.x;
  float f=A.y+B.x*sin(u*B.y+B.z)+B.w*sin(u*C.x+C.y)+C.z*sin(u*C.w+D.x);
  float df=B.x*B.y*cos(u*B.y+B.z)+B.w*C.x*cos(u*C.x+C.y)+C.z*C.w*cos(u*C.w+D.x);
  float d=(v-f)/sqrt(1.+df*df);
  float o=max(A.z-u,u-A.w); if(o>0.)d=length(vec2(d,o));
  return d;
}
varying vec3 vW; varying vec3 vWN; varying float vDist;
precision highp sampler2DArray;
uniform sampler2DArray uT; uniform vec3 uTM[7];
float gH=.5;
vec4 TS(float l,vec2 p,float s){vec4 a=texture(uT,vec3(p/s,l));
#ifdef TS_SINGLE
return a;
#endif
vec2 r=vec2(p.x*.8-p.y*.6,p.x*.6+p.y*.8);vec4 b=texture(uT,vec3(r/(s*3.3)+.31,l));return mix(a,b,.45);}
// suddivisione dei campi (identica a GameMap.fieldAt): file sfalsate come nei mosaici agricoli reali
void fieldGrid(vec2 P,out vec2 q,out vec2 sz,out vec2 id,out vec2 lc,out float qx0){
  vec2 cell4=floor(P/4200.); float ang=hash2(int(cell4.x),int(cell4.y),uSeed+3)*3.1416;
  q=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*P;
  q+=vec2(vnoise(P/900.,uSeed+31)-.5,vnoise(P/900.,uSeed+37)-.5)*60.;
  sz=vec2(240.,160.)*(.6+1.*hash2(int(cell4.x),int(cell4.y),uSeed+5))*vec2(.8+.5*hash2(int(cell4.y),int(cell4.x),uSeed+6),1.);
  qx0=q.x; float row=floor(q.y/sz.y); q.x+=hash2(int(row),int(cell4.x),uSeed+57)*sz.x;
  id=floor(q/sz); lc=fract(q/sz);
}
float hedgeAt(vec2 P){vec2 q,sz,id,lc;float qx0;fieldGrid(P,q,sz,id,lc,qx0);vec2 e0=min(lc,1.-lc)*sz;
  float hx=hash2(int(id.x+step(.5,lc.x)),int(id.y),uSeed+51)<.42?1.-smoothstep(2.,4.5,e0.x):0.;
  float hz=hash2(int(floor(qx0/(sz.x*1.5))),int(id.y+step(.5,lc.y)),uSeed+53)<.32?1.-smoothstep(2.,4.5,e0.y):0.;
  return clamp(hx+hz,0.,1.);}
float FO(vec2 p){return smoothstep(.43,.53,texture2D(uMacro,(p-uC)/uL+.5).r+(vnoise(p/180.,uSeed+5)-.5)*.5+(vnoise(p/38.,uSeed+61)-.5)*.16);}
vec3 terrainColor(){
  vec3 P=vW; vec3 N=normalize(vWN); float slope=1.-N.y;
  vec4 mc=texture2D(uMacro,(P.xz-uC)/uL+.5);
  float n1=texture2D(uNoise,P.xz/1900.).r, n2=texture2D(uNoise,P.xz/310.).g, n3=texture2D(uNoise,P.xz/41.).b;
  float pert=vnoise(P.xz/180.,uSeed+5)-.5;
  // materiali di base tinti con i colori del bioma
  vec4 tG=uDryRiver>.5?TS(3.,P.xz,7.):TS(0.,P.xz,6.); vec3 gm=uDryRiver>.5?uTM[3]:uTM[0];
  vec4 tD=TS(1.,P.xz,4.5);
  vec3 gt=mix(uGA,uGB,clamp(n1*.75+n2*.5-.2,0.,1.))*(.86+.28*n2);
  vec3 grass=mix(tG.rgb/gm,vec3(1.),smoothstep(250.,1600.,vDist)*.55)*gt;
  grass=mix(grass,grass*vec3(1.16,1.04,.74),clamp(mc.a*1.3-.2+n2*.3-.15,0.,1.)*(1.-uTundra*.5));
  vec3 dirt=tD.rgb/uTM[1]*uDirt;
  float dp=smoothstep(.6,.74,n2*.7+n3*.5+mc.a*.2)*clamp(mc.a,.15,.55)*(1.-uTundra)*(1.-uDryRiver);
  vec3 col=mix(grass,dirt,dp); gH=mix(tG.a,tD.a,dp);
  // campi coltivati
  float farm=smoothstep(.35,.6,mc.g+pert*.4);float hedgeH=0.;
  if(farm>.01){
    vec2 q,sz,id,lc;float qx0;fieldGrid(P.xz,q,sz,id,lc,qx0);vec2 lc0=lc;
    float h=hash2(int(id.x),int(id.y),uSeed+11);float h0=h;bool piv=uPivot>.5&&fract(h0*31.)<.55;
    float sp=piv?1.:hash2(int(id.x),int(id.y),uSeed+17);
    if(sp<.42){float cut=.3+.4*hash2(int(id.y),int(id.x),uSeed+19);float side=step(cut,lc.x);h=fract(h+side*.37);lc.x=side>.5?(lc.x-cut)/(1.-cut):lc.x/cut;}
    else if(sp<.75){float cut=.3+.4*hash2(int(id.y),int(id.x),uSeed+23);float side=step(cut,lc.y);h=fract(h+side*.53);lc.y=side>.5?(lc.y-cut)/(1.-cut):lc.y/cut;}
    vec2 edge=min(lc,1.-lc)*sz; float me=min(edge.x,edge.y);
    // capezzagne: fascia lungo i bordi dove il trattore gira, con le file perpendicolari
    bool hl=me<7.+5.*fract(h*23.)&&(h<.5||(h>=.64&&h<.78));
    vec4 tc0=texture(uT,vec3(P.xz/23.,5.));bool ax=(fract(h*7.)<.5)!=hl; float rs=1.2+2.4*fract(h*13.);
    float st=texture(uT,vec3(ax?vec2(q.x/(64.*rs),q.y/37.):vec2(q.y/(64.*rs),q.x/37.),6.)).r;
    float rf=1.-smoothstep(70.,480.,vDist); float rows=mix(1.,.82+.34*st,rf);
    // binari del trattore: coppie di tracce ogni ~20 m, antialiasate (sottopixel = sfumate)
    float ac=ax?q.x:q.y; float tl=abs(fract(ac/(18.+6.*fract(h*5.))+h*3.)-.5)*(18.+6.*fract(h*5.)); float tdd=abs(tl-.9); float aw=fwidth(ac)+.001;
    float tram=(1.-smoothstep(.3-aw,.3+aw,tdd))*min(1.,.6/aw);
    vec3 fc;float fh=st;
    float wetp=texture2D(uNoise,P.xz/520.+h*3.).g;
    float fv=fract(h*17.);
    if(h<.2){fc=pow(mix(vec3(.32,.41,.17),vec3(.43,.47,.21),fv),vec3(2.2))*mix(1.,tG.rgb.g/gm.g,rf*.5)*1.05*rows*(.85+.3*wetp);fc=mix(fc,dirt*.8,tram*.55*float(!hl));}
    else if(h<.235){fc=pow(mix(vec3(.74,.7,.24),vec3(.66,.66,.26),fv),vec3(2.2))*rows*(.9+.2*wetp);fc=mix(fc,fc*.7,tram*.5*float(!hl));}
    else if(h<.36){fc=pow(mix(vec3(.7,.6,.36),vec3(.58,.53,.38),fv),vec3(2.2))*mix(1.,.93+.14*tD.a,rf)*rows*(.88+.24*wetp);fc=mix(fc,fc*.72,tram*.6*float(!hl));}
    else if(h<.5){fc=dirt*mix(.7,.98,fv)*mix(1.,.66+.5*st,rf)*(.7+.5*wetp);fh=mix(tD.a,st,.6);
      // chiazze umide più scure nel terreno arato
      fc*=1.-.28*smoothstep(.55,.75,texture2D(uNoise,P.xz/140.+h*9.).g);}
    else if(h<.64){fc=grass*.95;fh=tG.a;}
    else if(h<.78){fc=mix(dirt*.9,pow(vec3(.32,.4,.18),vec3(2.2))*1.1,smoothstep(.45,.75,st));}
    else{fc=pow(vec3(.5,.47,.33),vec3(2.2))*mix(vec3(1.),tG.rgb/gm,rf*.6)*1.05;
      // prato da fieno: andane di falciatura chiare/scure
      float mp=4.+3.*fract(h*11.);float mw=fwidth(ac)/mp;fc*=1.+.08*sin(ac*3.1416/mp)*(1.-smoothstep(.25,.9,mw));}
    // irrigazione a perno centrale (savana): cerchi coltivati con le tracce delle ruote
    if(piv){vec2 cc=(lc0-.5)*sz;float R=min(sz.x,sz.y)*.46;float rr=length(cc);float v0=fract(h0*53.);
      if(rr<R){vec3 g1=pow(mix(vec3(.36,.44,.2),vec3(.46,.48,.24),v0),vec3(2.2)),g2=pow(vec3(.6,.54,.35),vec3(2.2));
        float sec=fract(atan(cc.y,cc.x)/6.2832+h0*3.);fc=(v0<.3&&sec<.5)?g2:g1;fc*=.88+.24*wetp;
        float tw=fwidth(rr)+.01;fc*=1.-.18*(1.-smoothstep(.35-tw,.35+tw,abs(fract(rr/42.)-.5)*42.))*min(1.,.7/tw);}
      else fc=dirt*.92*(.9+.2*wetp);}
    fc*=.82+.3*texture2D(uNoise,P.xz/160.+h*7.).r;fc*=.92+.16*texture2D(uNoise,P.xz/63.+h*4.).b;fc=mix(vec3(dot(fc,vec3(.3,.59,.11))),fc,.72)*.92;
    float margin=1.-smoothstep(1.,3.2,me); fc=mix(fc,grass*.85,margin);
    // strade di campo lungo alcuni confini
    vec2 e0=min(lc0,1.-lc0)*sz; float tr=hash2(int(id.x+step(.5,lc0.x)),int(id.y),uSeed+43);
    float track=(tr<.22?1.-smoothstep(1.2,2.4,e0.x):0.)+(hash2(int(floor(qx0/(sz.x*1.5))),int(id.y+step(.5,lc0.y)),uSeed+47)<.18?1.-smoothstep(1.2,2.4,e0.y):0.);
    fc=mix(fc,dirt*1.15,clamp(track,0.,1.)*.9);
    // siepi (le stesse dove compaiono gli alberi in 3D)
    float hx=hash2(int(id.x+step(.5,lc0.x)),int(id.y),uSeed+51)<.42?1.-smoothstep(2.,4.5,e0.x):0.;
    float hz=hash2(int(floor(qx0/(sz.x*1.5))),int(id.y+step(.5,lc0.y)),uSeed+53)<.32?1.-smoothstep(2.,4.5,e0.y):0.;
    float hedge=clamp(hx+hz,0.,1.)*(.75+.25*n3);hedgeH=clamp(hx+hz,0.,1.)*farm;fc=mix(fc,uGA*vec3(.42,.55,.4)*(.7+.5*tc0.a),hedge);fh=mix(fh,tc0.a,hedge);
    col=mix(col,fc,farm);gH=mix(gH,fh,farm);
  }
  // zone industriali dismesse
  float urb=smoothstep(.42,.62,mc.b+pert*.35);
  if(urb>.01){
    vec2 id=floor(P.xz/90.); vec2 lc=fract(P.xz/90.);
    float h=hash2(int(id.x),int(id.y),uSeed+21);
    vec3 cc=mix(vec3(.075,.075,.07),vec3(.14,.135,.125),h)*(.75+.45*n3)*(tD.rgb/uTM[1]*.5+.5);
    vec2 e=min(lc,1.-lc)*90.; float road=1.-smoothstep(5.,7.,min(e.x,e.y));
    cc=mix(cc,vec3(.05,.05,.05),road);
    cc=mix(cc,grass*.8,smoothstep(.55,.8,n2)*.6);
    col=mix(col,cc,urb);
  }
  // boschi: chiome viste dall'alto
  float fo=smoothstep(.43,.53,mc.r+pert*.5+(vnoise(P.xz/38.,uSeed+61)-.5)*.16);
  vec4 tc=TS(5.,P.xz,46.);
  vec3 can=tc.rgb/uTM[5]*mix(uGA*vec3(.5,.66,.5),uGA*vec3(.34,.48,.38),n3)*(.7+.5*n1+.3*n2);
  if(uTundra>.5)can=mix(tc.rgb/uTM[5]*vec3(.03,.05,.035),vec3(.66,.71,.76),.12+.3*smoothstep(.3,.9,tc.a));
  // da vicino si vede il sottobosco (lettiera, muschio, ombra delle chiome) tra gli alberi 3D
  {vec3 floorC=mix(dirt*vec3(.5,.42,.34),grass*vec3(.55,.62,.45),smoothstep(.35,.7,n3*.7+tD.a*.4))*(.55+.25*n2);
   if(uTundra>.5)floorC=mix(floorC,uSnowC*.8,.5*uSnowCover);
   {vec2 so=uSunT.xz/max(uSunT.y,.12);float a0=texture(uT,vec3(P.xz/46.,5.)).a,a1=texture(uT,vec3((P.xz+so*2.4)/46.,5.)).a;can*=1.-clamp((a1-a0)*1.9,0.,.5);}
   can=mix(floorC,can,max(smoothstep(900.,1700.,vDist),smoothstep(70.,260.,uCamAGL)));}
  col=mix(col,can,fo*.95);gH=mix(gH,tc.a,fo);
  // spiagge e argini
  vec4 tS=TS(3.,P.xz,5.); vec3 sand=tS.rgb/uTM[3]*uSand;
  if(uWaterLvl>-1e8){
    if(uCoast>.5){float bch=1.-smoothstep(uWaterLvl+.3,uWaterLvl+1.6+n2*1.5,P.y);col=mix(col,sand,bch);gH=mix(gH,tS.a,bch);
      col*=1.-.35*(1.-smoothstep(uWaterLvl,uWaterLvl+.45,P.y));}
    else{
      // argini: fango e ghiaia scuri, fascia bagnata, fondale fangoso visibile sotto l'acqua bassa
      float bank=1.-smoothstep(uWaterLvl+.2,uWaterLvl+.8+n2*1.1+n3*.4,P.y);
      vec3 mud=mix(dirt*vec3(.55,.53,.5),grass*.7,.25)*(.85+.25*tD.a)*(.9+.2*n2);
      col=mix(col,mud,bank*(1.-uTundra*.4));gH=mix(gH,tD.a,bank);
      col*=1.-.38*(1.-smoothstep(uWaterLvl-.1,uWaterLvl+.35,P.y));
      col=mix(col,dirt*vec3(.32,.34,.28),smoothstep(uWaterLvl,uWaterLvl-3.,P.y));
    }
  }
  // roccia: sui pendii proiezione verticale
  vec2 rp=abs(N.x)>abs(N.z)?vec2(P.z,P.y):vec2(P.x,P.y);
  vec4 tR=mix(TS(2.,P.xz,11.),TS(2.,rp,11.),smoothstep(.22,.6,slope));
  vec3 rc=tR.rgb/uTM[2]*uRock;
  // variazione a grande scala della roccia: bancate, canaloni e macchie scure
  {float rv=texture2D(uNoise,rp/vec2(150.,60.)).r*.6+texture2D(uNoise,rp/vec2(38.,14.)).g*.4;rc*=.62+.75*rv;rc=mix(rc,rc*vec3(.9,.95,.88),smoothstep(.55,.7,n2));}
  float rk=max(smoothstep(.2-.08*uRockK,.42-.12*uRockK,slope+(n2-.5)*.18+(tR.a-.5)*.12),smoothstep(uRockLine,uRockLine+300.,P.y+(n1-.5)*400.)*.85*(.3+.7*smoothstep(.03,.13,slope)));
  rk=max(rk,smoothstep(.82,.9,n3*.75+n2*.35+slope*.9)*smoothstep(.1,.22,slope)*uRockK);
  // ghiaione chiaro ai piedi delle pareti
  float scree=smoothstep(.1,.2,slope)*(1.-rk)*uRockK*smoothstep(.45,.75,n3+n2*.3);
  col=mix(col,rc*1.18*(.85+.3*tR.a),scree*.75);
  col=mix(col,rc,rk);gH=mix(gH,tR.a,rk);
  // neve
  vec4 tN=TS(4.,P.xz,9.); vec3 snow=tN.rgb/uTM[4]*uSnowC*(.8+.25*n2)*mix(.92,1.,n1);
  float sn=smoothstep(uSnowLine-120.,uSnowLine+120.,P.y+(n1-.5)*500.)*(1.-smoothstep(.45,.7,slope));
  float patchy=uTundra>.5?smoothstep(.28,.62,n2*.8+n3*.35+tN.a*.25+n1*.2):(.75+.25*n2);
  sn=max(sn,min(uSnowCover,1.)*(1.-smoothstep(.3,.62,slope))*patchy);
  sn=clamp(sn+(tN.a-.5)*.3*sn,0.,1.);
  col=mix(col,snow,sn);gH=mix(gH,tN.a,sn);
  // strade, ferrovia, letti asciutti
  for(int i=0;i<8;i++){
    if(i>=uNL)break;
    float tp=uLD[i].z; float w=uLD[i].y; float d=abs(lineSD(i,P.xz));
    if(d>w*2.+30.)continue;
    if(tp<.5){
      float sh=1.-smoothstep(w*.5,w*.5+4.,d); col=mix(col,dirt*.95,sh*.7);
      float r=1.-smoothstep(w*.5-1.,w*.5,d); vec3 asp=vec3(.1,.1,.1)*(tD.rgb/uTM[1]*.35+.65);
      asp=mix(asp,snow*.85,uSnowCover*.55);
      float lane=(1.-smoothstep(.12,.25,abs(d-0.)))*step(.5,fract(P.x*.05+P.z*.05))*(1.-smoothstep(100.,800.,vDist));
      col=mix(col,asp+lane*.45,r);gH=mix(gH,.5,r);
    }else if(tp<1.5){
      float bal=1.-smoothstep(w*.5-1.,w*.5+1.,d); col=mix(col,vec3(.24,.22,.2)*(tR.rgb/uTM[2]),bal);
      float rail=(1.-smoothstep(.06,.14,abs(d-.72)))*(1.-smoothstep(40.,400.,vDist)); col=mix(col,vec3(.5,.48,.46),rail);
    }else if(uDryRiver>.5){
      float bed=1.-smoothstep(w*.5,w*.5+25.,d); col=mix(col,sand*1.08,bed);
    }
  }
  // ombre proiettate viste dall'alto (margini dei boschi, siepi): come nelle foto satellitari
#ifndef TS_SINGLE
  {float fs=smoothstep(160.,480.,vDist)*(1.-smoothstep(12000.,26000.,vDist));
   if(fs>0.&&uSunT.y>.04){vec2 so=uSunT.xz/max(uSunT.y,.1);
     float occ=max(FO(P.xz+so*5.),FO(P.xz+so*13.))*(1.-fo);
     if(farm>.01)occ=max(occ,hedgeAt(P.xz+so*3.5)*(1.-hedgeH)*farm);
     col*=1.-.5*clamp(occ,0.,1.)*fs;}}
#endif
  col*=1.-slope*.35;
  return col;
}`)
      .replace('#include <clipping_planes_fragment>',`if(uInner.z>0.&&max(abs(vW.x-uInner.x),abs(vW.z-uInner.y))<uInner.z)discard;
#include <clipping_planes_fragment>`)
      .replace('#include <map_fragment>',`diffuseColor.rgb=terrainColor();
{vec2 auv=(vW.xz-uC)/uL+.5;float ao=texture2D(uAO,auv).r;diffuseColor.rgb*=mix(.55,1.18,ao);
 if(uCloudK>0.){vec2 cp=vW.xz+uSunT.xz/max(uSunT.y,.08)*(uCloudY-vW.y);float cs=texture2D(uCloud,(cp-uC)/uL+.5).r;diffuseColor.rgb*=1.-uCloudK*smoothstep(.15,.6,cs);}}`)
      .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
{float bf=1.-smoothstep(30.,900.,vDist);if(bf>0.){vec3 vp=-vViewPosition;vec3 dpx=dFdx(vp),dpy=dFdy(vp);float dhx=dFdx(gH),dhy=dFdy(gH);
 vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);float det=dot(dpx,r1);vec3 grd=sign(det)*(dhx*r1+dhy*r2);vec3 nb=abs(det)*normal-grd*.06*bf;if(dot(nb,nb)>1e-20)normal=normalize(nb);}}`);
    };
    mat.customProgramCacheKey=()=>'terrain_v7'+(lowQ?'L':'');
    return mat;
  }
  update(cam){
    const m=this.map;
    const agl=Math.max(1,cam.y-m.groundAt(cam.x,cam.z));
    const s0=Math.pow(2,clamp(Math.round(Math.log2(agl/(this.q.shadows?60:20))),0,7));
    this.shared.uCamT.value.copy(cam);this.shared.uCamAGL.value=agl;
    let prev=null;
    for(let k=0;k<this.levels.length;k++){
      const L=this.levels[k],s=s0*Math.pow(2,k),half=CLIP_N*s;
      const vis=!prev||prev.half<420000;
      L.mesh.visible=vis;
      if(!vis){continue}
      const cx=Math.round(cam.x/(2*s))*2*s,cz=Math.round(cam.z/(2*s))*2*s;
      L.u.uLev.value.set(cx,cz);L.u.uCell.value=s;L.u.uHalf.value=half;
      if(prev)L.u.uInner.value.set(prev.cx,prev.cz,prev.half-prev.s*1.5);else L.u.uInner.value.set(0,0,-1);
      prev={cx,cz,half,s};
    }
  }
  dispose(){this.group.traverse(o=>{if(o.material)o.material.dispose()});}
}

/* acqua: griglia polare che segue la camera, con curvatura terrestre */
class Water{
  constructor(map){
    this.map=map;
    const rings=90,segs=96,pos=[],idx=[];
    for(let i=0;i<=rings;i++){const rr=i===0?0:8*Math.pow(1.13,i);for(let j=0;j<segs;j++){const a=j/segs*Math.PI*2;pos.push(Math.cos(a)*rr,0,Math.sin(a)*rr)}}
    for(let i=0;i<rings;i++)for(let j=0;j<segs;j++){const a=i*segs+j,b=i*segs+(j+1)%segs,c=a+segs,d=b+segs;idx.push(a,c,b,b,c,d)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
    const frozen=map.B.frozen?1:0;
    this.u=Object.assign(terrainUniforms(map),{uLvl:{value:map.water},uCamW:{value:new THREE.Vector3()},uTime:{value:0},uSun:{value:new THREE.Vector3(0,1,0)},uSunCol:{value:new THREE.Color(1,1,1)},
      uSkyH:{value:new THREE.Color()},uSkyZ:{value:new THREE.Color()},uNoise:{value:noiseTex},uFrozen:{value:frozen},uDeep:{value:new THREE.Color(map.biomeId==='costa'?0x0a2f45:map.biomeId==='montagna'?0x173a40:0x1b3330)},uShal:{value:new THREE.Color(map.biomeId==='costa'?0x2a7f80:map.biomeId==='montagna'?0x3a6a62:0x3d5446)},uCoastW:{value:map.biomeId==='costa'?1:0}});
    const mat=new THREE.ShaderMaterial({
      uniforms:Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{}]),ATMO),defines:{FOG_SUN:''},fog:true,transparent:true,side:THREE.DoubleSide,
      vertexShader:`#include <common>
${GLSL_TERRAIN_COMMON}
uniform float uLvl; uniform vec3 uCamW;
varying float vDepth0; varying vec3 vWP; varying float vDist;
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main(){
  vec2 wp=uCamW.xz+position.xz*max(1.,(uCamW.y-uLvl)/60.);
  vec2 dc=wp-uCamW.xz; float curv=dot(dc,dc)/${(2*EARTH_R).toFixed(1)};
  vDepth0=uLvl-HT(wp); vWP=vec3(wp.x,uLvl,wp.y); vDist=length(dc);
  // vicino al fiume il vertice conta sempre come acqua: l'interpolazione tra argini alti non deve scartare il letto
  if(uRiver>=0){float sc=max(1.,(uCamW.y-uLvl)/60.);float cs=length(position.xz)*.15*sc+10.*sc;if(abs(lineSD(uRiver,wp))<uLD[uRiver].y*.5+cs)vDepth0=max(vDepth0,2.);}
  vec4 mvPosition=viewMatrix*vec4(wp.x,uLvl-curv,wp.y,1.);
  gl_Position=projectionMatrix*mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`,
      fragmentShader:`#include <common>
${GLSL_TERRAIN_COMMON}
uniform sampler2D uNoise; uniform float uTime,uFrozen,uLvl,uCoastW; uniform vec3 uSun,uSunCol,uSkyH,uSkyZ,uDeep,uShal,uCamW;
varying float vDepth0; varying vec3 vWP; varying float vDist;
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main(){
  #include <logdepthbuf_fragment>
  if(vDepth0<-40.)discard;
  float vDepth=uLvl-HT(vWP.xz);
  if(vDepth<-.3)discard;
  vec3 V=normalize(uCamW-vWP);
  vec2 p=vWP.xz;
  vec3 n;
  if(uFrozen>.5){ float c=texture2D(uNoise,p/60.).b; n=normalize(vec3((c-.5)*.04,1.,(texture2D(uNoise,p/47.).g-.5)*.04)); }
  else{
    vec2 a=texture2D(uNoise,p/38.+vec2(uTime*.011,uTime*.007)).rg-.5, b=texture2D(uNoise,p/13.-vec2(uTime*.017,-uTime*.013)).gb-.5, c=texture2D(uNoise,p/170.+uTime*.003).rg-.5;
    float k=mix(1.,.25,smoothstep(300.,6000.,vDist));
    n=normalize(vec3((a.x*.32+b.x*.2+c.x*.45)*k,1.,(a.y*.32+b.y*.2+c.y*.45)*k));
  }
  float fres=.02+.98*pow(1.-max(dot(n,V),0.),5.);
  vec3 R=reflect(-V,n);
  float mu=max(dot(R,uSun),0.);
  vec3 sky=mix(uSkyH,uSkyZ,pow(clamp(R.y,0.,1.),.45))+uSunCol*.12*pow(mu,6.);
  // assorbimento per profondità: il fondale si vede dove l'acqua è bassa
  float dep=clamp(vDepth/9.,0.,1.);
  vec3 body=mix(uShal,uDeep,smoothstep(0.,1.,dep))*(.3+.7*max(uSun.y,.15));
  vec3 col=mix(body,sky,clamp(fres*1.05,0.,1.));
  // riflesso del sole: picco nitido + bagliore diffuso sulle increspature
  float spec=uFrozen>.5?pow(mu,40.)*.6:pow(mu,900.)*9.+pow(mu,120.)*.5;
  col+=uSunCol*spec;
  float fn=texture2D(uNoise,p/4.+uTime*.05).r*.6+texture2D(uNoise,p/1.7-uTime*.08).g*.4;
  float foam=(1.-smoothstep(.0,.35+.9*uCoastW,vDepth))*smoothstep(.35,.7,fn);
  col=mix(col,vec3(.82,.85,.84)*(.4+.6*max(uSun.y,.2)),foam*(1.-uFrozen)*(.25+.6*uCoastW));
  if(uFrozen>.5){ vec3 ice=mix(vec3(.38,.5,.6),vec3(.62,.74,.84),texture2D(uNoise,p/90.).r); float crack=smoothstep(.49,.5,texture2D(uNoise,p/35.).b)*(1.-smoothstep(.5,.51,texture2D(uNoise,p/35.).b)); col=mix(ice,sky,fres*.4)-crack*.15+spec; }
  float alpha=uFrozen>.5?1.:clamp(.35+dep*1.1+fres*.5,0.,1.)*smoothstep(-.3,.25,vDepth);
  gl_FragColor=vec4(col,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`});
    Object.assign(mat.uniforms,this.u);
    this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=1;this.mat=mat;
  }
  update(cam,t,sky){const u=this.mat.uniforms;u.uCamW.value.copy(cam);u.uTime.value=t;u.uSun.value.copy(sky.sunDir);u.uSunCol.value.copy(sky.sunCol);u.uSkyH.value.copy(sky.hor);u.uSkyZ.value.copy(sky.zen)}
}
