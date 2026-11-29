/* ===================== CIELO, LUCI, NUVOLE, METEO ===================== */
class SkySystem{
  constructor(scene,map,quality){
    this.scene=scene;this.map=map;const T=map.T,W=map.W;
    const el=T.elev*D2R,az=T.az*D2R;
    this.sunDir=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)).normalize();
    const k=smooth(2,28,T.elev);
    const V=(a)=>new THREE.Color(a[0],a[1],a[2]);
    const zen=V([.035,.12,.46]).lerp(V([.05,.08,.24]),1-k), hor=V([.5,.64,.86]).lerp(V([.98,.56,.3]),1-k);
    const over=1-W.sun; const grey=V([.42,.45,.5]).multiplyScalar(.5+.5*k);
    zen.lerp(grey.clone().multiplyScalar(.8),over*.9);hor.lerp(grey,over*.85);
    if(W.haze){const h=V(W.haze).convertSRGBToLinear();hor.lerp(h,.85);zen.lerp(h.clone().multiplyScalar(.7),.6)}
    this.zen=zen;this.hor=hor;this.over=over;
    this.sunCol=V(T.sunCol);
    this.ground=new THREE.Color(map.B.grass[0]).multiplyScalar(.5);
    // luci
    this.sunI=4.8*(.25+.75*W.sun)*(.6+.4*k);
    this.sun=new THREE.DirectionalLight(this.sunCol.clone(),this.sunI);
    this.sun.position.copy(this.sunDir).multiplyScalar(1000);this.target=new THREE.Object3D();this.sun.target=this.target;
    const sq=quality.shadows;
    if(sq){this.sun.castShadow=true;this.sun.shadow.mapSize.set(sq,sq);const c=this.sun.shadow.camera;c.left=-220;c.right=220;c.top=220;c.bottom=-220;c.near=1;c.far=4000;this.sun.shadow.bias=-.0004;this.sun.shadow.normalBias=.6}
    this.hemi=new THREE.HemisphereLight(hor.clone().lerp(zen,.45).multiplyScalar(1.25),this.ground,.62+over*.7+(1-k)*.35);
    scene.add(this.sun,this.target,this.hemi);
    // uniform condivisi per nebbia solare e billboard illuminati
    ATMO.uFogSun.value.copy(this.sunDir);ATMO.uFogSunCol.value.copy(hor).lerp(this.sunCol,.55).multiplyScalar(1.25*(1-over*.6));
    LIGHT.uSunC.value.copy(this.sunCol).multiplyScalar(1.05*(.25+.75*W.sun)*(.55+.45*k));
    LIGHT.uAmb.value.copy(hor).lerp(zen,.35).multiplyScalar(.55+over*.35);
    // cupola
    this.mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,
      uniforms:{uSunDir:{value:this.sunDir},uZen:{value:zen},uHor:{value:hor},uSunCol:{value:this.sunCol},uGround:{value:this.ground.clone().lerp(hor,.5)},uAlt:{value:0},uSunI:{value:W.sun},uOver:{value:over},uFlash:{value:0}},
      vertexShader:`varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}`,
      fragmentShader:`uniform vec3 uSunDir,uZen,uHor,uSunCol,uGround;uniform float uAlt,uSunI,uOver,uFlash;varying vec3 vD;
void main(){
  vec3 d=normalize(vD);
  float dip=sqrt(2.*max(uAlt,1.)/6371000.);
  float y=(d.y+dip)/(1.+dip);
  float hk=smoothstep(7000.,42000.,uAlt);
  float mu=dot(d,uSunDir);float low=1.-smoothstep(.05,.5,uSunDir.y);
  vec3 hor=uHor*mix(vec3(.88,.95,1.08),vec3(1.12,1.,.84),(mu*.5+.5)*(.35+.65*low));
  vec3 zen=mix(uZen,vec3(.001,.004,.02),hk);
  hor=mix(hor,hor*.6+vec3(.02,.05,.16),hk*.75);
  vec3 c;
  if(y>0.){float t=pow(clamp(y,0.,1.),.4+hk*.4);c=mix(hor,zen,t);c+=hor*.12*exp(-y*40.);}
  else{c=mix(hor*.9,uGround,smoothstep(0.,.08,-y));}
  float m=max(mu,0.);
  c+=uSunCol*(pow(m,4.)*.16+pow(m,40.)*.28+pow(m,300.)*.6)*uSunI*(1.-uOver*.7);
  c+=uSunCol*smoothstep(.99965,.9999,m)*14.*uSunI*(1.-uOver*.95);
  if(hk>.02){vec3 sd=d*380.;vec3 cl=floor(sd);float h=fract(sin(dot(cl,vec3(12.9898,78.233,37.719)))*43758.5453);
    float st=step(.9982,h)*(1.-smoothstep(.05,.5,length(fract(sd)-.5)));c+=vec3(st)*hk*2.*smoothstep(0.,.05,y)*(1.-smoothstep(.2,.8,m));}
  c+=vec3(.6,.65,.8)*uFlash;
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`});
    this.dome=new THREE.Mesh(new THREE.SphereGeometry(1000,48,24),this.mat);this.dome.frustumCulled=false;this.dome.renderOrder=-100;scene.add(this.dome);
    // nebbia ad altezza esponenziale: near=densità, far=altezza di scala
    this.fogBase=Math.max(0,Math.min(map.water??0,500));
    scene.fog=new THREE.Fog(hor.clone(),3/(W.vis*1000),W.fogH);
    this.flash=0;this.nextBolt=8+Math.random()*10;
    // nuvole
    this.clouds=new Billboards(3600,'lit');this.clouds.mesh.renderOrder=4;scene.add(this.clouds.mesh);
    this.genClouds(quality.clouds);
    // precipitazioni
    this.precip=W.precip?new Billboards(1500,'flat'):null;
    if(this.precip){this.precip.mesh.renderOrder=7;scene.add(this.precip.mesh);this.pp=[];for(let i=0;i<1500;i++)this.pp.push({x:rv()*160,y:Math.random()*90,z:rv()*160,s:Math.random()})}
  }
  genClouds(q){
    const W=this.map.W,cf=W.cloud,r=mulberry(this.map.seed+77);this.cl=[];this.cp=[];
    const n=Math.round(cf.n*3*q);
    const albedo=new THREE.Color(1,1,1).multiplyScalar(1-cf.dark*.5);
    // mappa di copertura per le ombre al suolo
    const map=this.map,N=512,cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,N,N);
    const toPx=(x,z)=>[(x-map.cx+map.L/2)/map.L*N,(z-map.cz+map.L/2)/map.L*N];
    for(let i=0;i<n;i++){
      const x=lerp(-75000,75000,r()),z=lerp(-120000,35000,r());
      const rad=lerp(cf.r[0],cf.r[1],r()),base=cf.base+(r()-.5)*300,height=Math.min(cf.thick,rad*(.9+r()*1.8));
      this.cl.push({x,y:base+height*.45,z,r:rad*.85,h:height*.55});
      const[px,pz]=toPx(x,z),pr=rad/map.L*N*1.1;const gr=g.createRadialGradient(px,pz,0,px,pz,pr);gr.addColorStop(0,`rgba(255,255,255,${.55+cf.dark*.4})`);gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.beginPath();g.arc(px,pz,pr,0,7);g.fill();
      const np=6+Math.floor(r()*4);
      for(let k=0;k<np&&this.cp.length<3400;k++){
        const a=r()*6.28,d=Math.sqrt(r())*rad*.8,hy=Math.pow(r(),1.3);
        const ox=Math.cos(a)*d,oz=Math.sin(a)*d,y=base+hy*height*(1-d/rad*.35);
        const sc=rad*(.75+r()*.55)*(1-hy*.35);
        const c=albedo.clone().multiplyScalar(.72+.28*Math.pow(hy,.6));
        this.cp.push({x:x+ox,y,z:z+oz,sx:sc*1.55,sy:sc*1.05,rot:(r()-.5)*.4,tex:r()<.55?0:1,c,a:.9});
      }
      // base piatta più scura
      for(let k=0;k<2&&this.cp.length<3400;k++){const a=r()*6.28,d=r()*rad*.4;this.cp.push({x:x+Math.cos(a)*d,y:base+rad*.1,z:z+Math.sin(a)*d,sx:rad*1.9,sy:rad*.55,rot:0,tex:0,c:albedo.clone().multiplyScalar(.62),a:.85})}
    }
    // cirri in quota
    if(W.precip!=='dust'){const nc=Math.round((W.sun>.5?40:20)*q);for(let i=0;i<nc&&this.cp.length<3600;i++){const x=lerp(-80000,80000,r()),z=lerp(-130000,40000,r());const s=2500+r()*4000;
      this.cp.push({x,y:8500+r()*2500,z,sx:s*2.2,sy:s*.35,rot:(r()-.5)*.3,tex:1,c:new THREE.Color(1,1,1),a:.28+r()*.2})}}
    const t=new THREE.CanvasTexture(cv);t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;this.cloudTex=t;this.cloudY=cf.base+cf.thick*.4;
    this.sortT=0;
  }
  writeClouds(cam){const cp=this.cp;for(const p of cp)p.d=(p.x-cam.x)**2+(p.y-cam.y)**2+(p.z-cam.z)**2;cp.sort((a,b)=>b.d-a.d);
    let n=0;for(const p of cp)this.clouds.set(n++,p.x,p.y,p.z,p.sx,p.sy,p.rot,p.tex,p.c.r,p.c.g,p.c.b,p.a);this.clouds.commit(n)}
  /* quanto la camera è dentro una nube (0..1) */
  cloudDensity(cam){let best=0;for(const k of this.cl){const dx=(cam.x-k.x)/k.r,dy=(cam.y-k.y)/k.h,dz=(cam.z-k.z)/k.r;const dd=dx*dx+dy*dy+dz*dz;if(dd<1.25){best=Math.max(best,smooth(1.25,.3,dd))}}return best}
  update(dt,cam,focus,camera){
    const alt=cam.y;this.dome.position.copy(cam);this.mat.uniforms.uAlt.value=alt;
    this.scene.fog.color.copy(this.hor).lerp(this.zen,smooth(5000,40000,alt)*.4);
    if(camera){LIGHT.uSunV.value.copy(this.sunDir).transformDirection(camera.matrixWorldInverse)}
    this.sortT-=dt;if(this.sortT<=0){this.sortT=.25;this.writeClouds(cam)}
    if(focus){this.target.position.copy(focus);this.sun.position.copy(focus).addScaledVector(this.sunDir,1500)}
    const W=this.map.W;
    if(W.lightning){this.nextBolt-=dt;if(this.nextBolt<0){this.nextBolt=6+Math.random()*14;this.flash=1;setTimeout(()=>sfxBoom(.35,3,500),600+Math.random()*1500)}}
    this.flash=Math.max(0,this.flash-dt*3.5);this.mat.uniforms.uFlash.value=this.flash>0?this.flash*(Math.random()<.5?1:.4):0;
    this.sun.intensity=this.sunI*(1+this.flash*.4);
    if(this.precip){const agl=alt-this.map.groundAt(cam.x,cam.z);const show=agl<3000;this.precip.mesh.visible=show;
      if(show){const tp=W.precip;let n=0;const fall=tp==='rain'?28:tp==='snow'?2.2:4;
        for(const p of this.pp){p.y-=fall*dt*(.7+p.s*.6);p.x+=WIND.x*dt*(tp==='dust'?1.5:.8);p.z+=WIND.z*dt*(tp==='dust'?1.5:.8);if(p.y<-45)p.y+=90;
          let x=((p.x-cam.x)%160+240)%160-80,z=((p.z-cam.z)%160+240)%160-80;p.x=cam.x+x;p.z=cam.z+z;
          const y=tp==='dust'?this.map.groundAt(p.x,p.z)+(p.y+45)*.35:cam.y+p.y-45;
          if(tp==='rain')this.precip.set(n++,p.x,y,p.z,.03,1.4,0,3,.55,.6,.7,.35);
          else if(tp==='snow')this.precip.set(n++,p.x,y,p.z,.14+p.s*.1,.14+p.s*.1,p.s*6,0,1,1,1,.9);
          else if(agl<500)this.precip.set(n++,p.x,y,p.z,7+p.s*9,.9+p.s*1.4,0,2,.62,.5,.36,.13)}
        this.precip.commit(n)}}
  }
  /* posizione del sole sullo schermo e visibilità, per il riflesso dell'obiettivo */
  sunScreen(camera,map){
    const p=camera.position.clone().addScaledVector(this.sunDir,10000).project(camera);
    if(p.z>1||Math.abs(p.x)>1.3||Math.abs(p.y)>1.3)return null;
    let occ=0;const c=camera.position;
    for(let i=1;i<=14;i++){const d=i*i*90;const x=c.x+this.sunDir.x*d,y=c.y+this.sunDir.y*d,z=c.z+this.sunDir.z*d;if(map.groundAt(x,z)>y){occ=1;break}}
    if(occ)return null;
    return{x:p.x,y:p.y,k:this.map.W.sun*(1-this.over)};
  }
}
