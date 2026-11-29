/* ===================== MONDO 3D DELLA BATTAGLIA ===================== */
const QUALITY={bassa:{name:'Bassa',pr:1,shadows:0,clouds:.45,trees:.3,bloom:false,post:false},media:{name:'Media',pr:1.5,shadows:1024,clouds:.75,trees:.6,bloom:false,post:true},alta:{name:'Alta',pr:2,shadows:2048,clouds:1,trees:1,bloom:true,post:true}};

const VEGT={value:0};
/* oscillazione al vento per la vegetazione instanziata */
function swayMat(m,amp,minH){m.onBeforeCompile=s=>{s.uniforms.uTime=VEGT;s.vertexShader='uniform float uTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
{vec2 ip=instanceMatrix[3].xz;float h=max(position.y-${minH.toFixed(2)},0.);float ph=dot(ip,vec2(.071,.053));
 float w=sin(uTime*1.5+ph)+.45*sin(uTime*3.7+ph*2.3);
 transformed.x+=w*${amp.toFixed(3)}*h*h*.012;transformed.z+=cos(uTime*1.2+ph)*${amp.toFixed(3)}*h*h*.009;}
#endif`)};m.customProgramCacheKey=()=>'sway'+amp.toFixed(3)+minH}

/* erba e sassi vicino alla camera */
class NearScatter{
  constructor(map,scene,q){
    this.map=map;this.scene=scene;this.q=q;this.last=new THREE.Vector3(1e9,0,0);const B=map.B,id=map.biomeId;
    this.grassOn=q.trees>.3&&id!=='tundra'&&id!=='deserto'&&map.weatherId!=='neve';
    const gA=new THREE.Color(B.grass[0]),gB=new THREE.Color(B.grass[1]);this.gA=gA;this.gB=gB;
    // ciuffi: fili in toni neutri (base scura, punte chiare); la tinta arriva dal colore d'istanza, uguale al prato sottostante
    const gt=texCanvas(256,(g,n)=>{g.clearRect(0,0,n,n);const r=mulberry(21);
      for(let i=0;i<150;i++){const x=n*(.06+r()*.88),h=n*(.28+Math.pow(r(),.7)*.68),w=1.2+r()*2.6,bend=(r()-.5)*n*.22;const dry=r()<.18;
        const tip=dry?`rgb(${240+r()*15|0},${222+r()*20|0},${150+r()*30|0})`:`rgb(${200+r()*40|0},${215+r()*35|0},${185+r()*30|0})`;
        const gr=g.createLinearGradient(0,n,0,n-h);gr.addColorStop(0,'rgb(48,50,40)');gr.addColorStop(.45,dry?'rgb(170,160,115)':'rgb(150,160,128)');gr.addColorStop(1,tip);g.fillStyle=gr;
        g.beginPath();g.moveTo(x-w,n);g.quadraticCurveTo(x+bend*.35,n-h*.55,x+bend,n-h);g.quadraticCurveTo(x+bend*.35+w*.3,n-h*.55,x+w,n);g.fill()}});
    gt.wrapS=gt.wrapT=THREE.ClampToEdgeWrapping;gt.anisotropy=4;
    // ciuffo: piccoli gruppi di fili sparsi e inclinati verso l'esterno (non una stella di piani incrociati)
    const quads=[];{const r=mulberry(77);for(let i=0;i<9;i++){const w=.32+r()*.25,h=.28+r()*.3;const pg=new THREE.PlaneGeometry(w,h);pg.translate(0,h/2,0);
      const a=r()*Math.PI*2,off=r()*.28;pg.rotateX(-(.15+r()*.45));pg.rotateY(a);pg.translate(Math.cos(a)*off,0,-Math.sin(a)*off);
      const back=pg.clone();back.rotateY(Math.PI);back.translate(0,0,0);const nn=pg.attributes.normal,nb=back.attributes.normal;for(let k=0;k<nn.count;k++){nn.setXYZ(k,0,1,0);nb.setXYZ(k,0,1,0)}
      // la copia girata copre il lato posteriore (materiale a faccia singola)
      const bp=back.attributes.position,pp=pg.attributes.position;for(let k=0;k<bp.count;k++)bp.setXYZ(k,pp.getX(k),pp.getY(k),pp.getZ(k));back.index.array.reverse();quads.push(pg,back)}}
    this.gGeo=mergeGeometries(quads,false);
    this.gMat=new THREE.MeshLambertMaterial({map:gt,alphaTest:.45});swayMat(this.gMat,1.2+map.wind.ws*.15,.05);
    this.gCap=Math.round(8000*q.trees);this.grass=new THREE.InstancedMesh(this.gGeo,this.gMat,this.gCap);this.grass.count=0;this.grass.frustumCulled=false;this.grass.receiveShadow=false;
    this.rockOn=['montagna','deserto','tundra','savana','costa','pianura'].includes(id);
    // rocce: forma irregolare levigata, parzialmente interrata, con licheni e cavità più scure
    const rg=new THREE.IcosahedronGeometry(1,3);{const P=rg.attributes.position,cols=[];const v=new THREE.Vector3();
      for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);const n1=fbm(v.x*1.3+3,v.z*1.3+v.y*.7,11,3),n2=vnoise(v.x*4.1+v.y*2.3,v.z*4.1-v.y*1.7,7);
        const flat=v.y>.35?1-(v.y-.35)*.55:1;const k=(.72+n1*.55+n2*.12)*flat;v.multiplyScalar(k);v.y*=.82;P.setXYZ(i,v.x,v.y,v.z);
        const lich=smooth(.62,.7,vnoise(v.x*3+9,v.z*3+v.y*2,13))*smooth(-.1,.4,v.y);const dark=.42+.62*n1+.16*n2;cols.push(dark*(1-lich*.12),dark*(1+lich*.08),dark*(1-lich*.3))}
      rg.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));rg.computeVertexNormals()}
    this.rMat=new THREE.MeshStandardMaterial({color:new THREE.Color(B.rock).multiplyScalar(.78),roughness:1,vertexColors:true,envMapIntensity:.3});
    this.rocks=new THREE.InstancedMesh(rg,this.rMat,400);this.rocks.count=0;this.rocks.frustumCulled=false;this.rocks.castShadow=!!q.shadows;this.rocks.receiveShadow=true;
    scene.add(this.grass,this.rocks);this.o=new THREE.Object3D();this.c=new THREE.Color();
  }
  update(cen,cam,enabled){
    const map=this.map;const agl=cam.y-map.groundAt(cam.x,cam.z);const on=enabled&&agl<160;cam=cen;
    this.grass.visible=on&&this.grassOn;this.rocks.visible=on&&this.rockOn;if(!on)return;
    if(Math.hypot(cam.x-this.last.x,cam.z-this.last.z)<6)return;this.last.copy(cam);
    const near=(x,z,pad)=>map.sites.some(s=>Math.hypot(s.x-x,s.z-z)<pad);
    const lineBad=(x,z,pad)=>{for(let q=0;q<map.lines.length;q++){if(Math.abs(map.lineSD(q,x,z))<map.lines[q].w*.5+pad)return true}return false};
    const farmOn=map.B.farm>0;if(!this.dry)this.dry=this.gB.clone().multiplyScalar(1.6).lerp(new THREE.Color(.42,.34,.16),.5);
    if(this.grassOn){const R=44,C=.9;let n=0;const cx=Math.round(cam.x/C),cz=Math.round(cam.z/C),k=Math.ceil(R/C);
      for(let j=-k;j<=k&&n<this.gCap;j++)for(let i=-k;i<=k&&n<this.gCap;i++){const gx=cx+i,gz=cz+j;const h=hash2(gx,gz,map.seed);const x=(gx+hash2(gz,gx,7)-.5)*C,z=(gz+hash2(gx,gz,9)-.5)*C;
        const d=Math.hypot(x-cam.x,z-cam.z);if(d>R||h>.92-d/R*.5)continue;
        const y=map.heightAt(x,z);if(map.water!=null&&y<map.water+1)continue;if(lineBad(x,z,1.5)||near(x,z,9))continue;if(map.urbanAt(x,z)>.5&&h>.3)continue;
        // niente ciuffi su arati e colture: solo prati, bordi dei campi e incolti
        if(farmOn&&map.farmAt(x,z)>.5){const fk=map.fieldKind(x,z);if(fk.edge>3.2&&(fk.h<.5||fk.h>=.64))continue}
        const m=map.macroAt(x,z);if(m[3]>.55&&h>.5)continue;if(map.forestAt(x,z)>.6&&h>.25)continue;
        this.o.position.set(x,y-.04,z);this.o.rotation.set(0,h*6.28,0);const sc=.6+hash2(gx,gz,11)*.6;this.o.scale.set(sc,sc*(.7+h*.6),sc);this.o.updateMatrix();this.grass.setMatrixAt(n,this.o.matrix);
        const t=clamp(vnoise(x/310,z/310,map.dseed+2)*.75+vnoise(x/41,z/41,map.dseed+3)*.5-.2,0,1);
        this.c.copy(this.gA).lerp(this.gB,t).multiplyScalar(1.5+hash2(gx,gz,13)*.5).lerp(this.dry,clamp(m[3]*1.3-.2,0,1)*.6);this.grass.setColorAt(n,this.c);n++}
      this.grass.count=n;this.grass.instanceMatrix.needsUpdate=true;if(this.grass.instanceColor)this.grass.instanceColor.needsUpdate=true}
    if(this.rockOn){const R=70,C=5;let n=0;const cx=Math.round(cam.x/C),cz=Math.round(cam.z/C),k=Math.ceil(R/C);const dens=map.biomeId==='montagna'?.26:map.biomeId==='costa'?.05:map.biomeId==='pianura'?.02:.12;
      for(let j=-k;j<=k&&n<400;j++)for(let i=-k;i<=k&&n<400;i++){const gx=cx+i,gz=cz+j;const h=hash2(gx,gz,map.seed+5);if(h>dens)continue;const x=(gx+hash2(gz,gx,17)-.5)*C,z=(gz+hash2(gx,gz,19)-.5)*C;
        if(Math.hypot(x-cam.x,z-cam.z)>R||lineBad(x,z,2)||near(x,z,14))continue;const y=map.heightAt(x,z);if(map.water!=null&&y<map.water)continue;
        if(map.biomeId==='pianura'&&map.farmAt(x,z)>.3)continue;const sc=.22+Math.pow(hash2(gx,gz,23),3)*1.7;this.o.position.set(x,y-sc*.22,z);this.o.rotation.set((h-.05)*1.2,hash2(gz,gx,29)*6.28,(hash2(gx,gz,31)-.5)*.5);this.o.scale.set(sc*(.8+hash2(gx,gz,37)*.5),sc*(.55+hash2(gx,gz,41)*.4),sc*(.8+hash2(gz,gx,43)*.5));this.o.updateMatrix();this.rocks.setMatrixAt(n++,this.o.matrix)}
      this.rocks.count=n;this.rocks.instanceMatrix.needsUpdate=true}
  }
}

class Vegetation{
  constructor(map,scene,q){
    this.map=map;this.scene=scene;this.q=q;this.chunks=new Map();this.CH=1000;this.R=2600;
    const kind=map.B.trees;this.geo=treeGeometry(kind,true);this.geo2=treeGeometry('shrub',true);this.geoH=treeGeometryHD(kind);this.geoH2=treeGeometryHD('shrub');
    this.HD=q.trees>=.6?(q.trees>=1?250:120):0;
    this.matH=new THREE.MeshLambertMaterial({map:treeAtlas(),vertexColors:true,alphaTest:.5,color:map.biomeId==='tundra'?0xdfe6ea:0xffffff});swayMat(this.matH,.35+map.wind.ws*.06,1);
    this.mat=new THREE.MeshLambertMaterial({vertexColors:true,color:map.biomeId==='tundra'?0xdfe6ea:0xffffff});
    swayMat(this.mat,.35+map.wind.ws*.06,1);
    this.urban=map.B.urban>0;
    if(this.urban){
      const wallT=texCanvas(256,(g,n)=>{g.fillStyle='#6f6b63';g.fillRect(0,0,n,n);const r=mulberry(12);for(let i=0;i<500;i++){const v=90+r()*50|0;g.fillStyle=`rgba(${v},${v-4},${v-8},.4)`;g.fillRect(r()*n,r()*n,3+r()*8,2+r()*6)}
        for(let y=24;y<n;y+=48)for(let x=10;x<n;x+=32){g.fillStyle=r()<.3?'#1a1c1e':'#2c3236';g.fillRect(x,y,18,22);if(r()<.4){g.fillStyle='#3d4448';g.fillRect(x+2,y+2,7,9)}}
        g.fillStyle='rgba(60,40,30,.35)';for(let i=0;i<20;i++)g.fillRect(r()*n,0,2+r()*4,n*r())});
      const roofT=texCanvas(128,(g,n)=>{g.fillStyle='#5a5652';g.fillRect(0,0,n,n);const r=mulberry(14);for(let x=0;x<n;x+=8){g.fillStyle=`rgba(${r()<.5?'90,60,40':'40,40,40'},.35)`;g.fillRect(x,0,4,n)}for(let i=0;i<60;i++){g.fillStyle='rgba(110,70,40,.4)';g.fillRect(r()*n,r()*n,6+r()*20,4+r()*12)}});
      this.bMat=new THREE.MeshLambertMaterial({map:wallT});this.rMat=new THREE.MeshLambertMaterial({map:roofT});this.bMats=[this.bMat,this.bMat,this.rMat,this.rMat,this.bMat,this.bMat];
      this.bGeo=new THREE.BoxGeometry(1,1,1).translate(0,.5,0);this.cGeo=new THREE.CylinderGeometry(.5,.62,1,14).translate(0,.5,0);
    }
    this.tmpO=new THREE.Object3D();this.tmpC=new THREE.Color();this.lastCam=new THREE.Vector3();this.blasts=[];
  }
  /* esplosione vicino alla vegetazione e agli edifici: alberi abbattuti o piegati e anneriti, capannoni crollati.
     Restituisce i punti che continuano a bruciare. */
  blast(x,z,R){const bl={x,z,R,fires:[]};this.blasts.push(bl);if(this.blasts.length>120)this.blasts.shift();
    for(const[k,c]of this.chunks){const[i,j]=k.split(',').map(Number);if(Math.abs((i+.5)*this.CH-x)>this.CH/2+R*2||Math.abs((j+.5)*this.CH-z)>this.CH/2+R*2)continue;this.hitTrees(c,bl,false);this.hitBld(c,bl,false)}
    return bl.fires}
  hitTrees(c,bl,silent){if(!c.groups)return;const R=bl.R,q=new THREE.Quaternion(),qy=new THREE.Quaternion(),ax=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0);
    for(const g of c.groups){let ch=false;g.list.forEach((t,n)=>{const dx=t[0]-bl.x,dz=t[2]-bl.z,d=Math.hypot(dx,dz);if(d>R*1.8)return;
        const sev=d<R?1:1-(d-R)/(R*.8);const tilt=d<R*.55?1.45:d<R?.5+.9*(1-d/R):.28*sev;if((t[7]||0)>=tilt)return;t[7]=tilt;
        ax.set(dz,0,-dx).normalize();if(d<.01)ax.set(1,0,0);qy.setFromAxisAngle(UP,t[4]);q.setFromAxisAngle(ax,tilt).multiply(qy);
        this.tmpO.position.set(t[0],t[1]+(tilt>1?.5:0),t[2]);this.tmpO.quaternion.copy(q);this.tmpO.scale.setScalar(t[3]*(d<R*.3?.55:1));this.tmpO.updateMatrix();
        const burnt=d<R?.16:lerp(.16,1,clamp((d-R)/(R*.8),0,1));this.tmpC.setRGB(burnt,burnt*.92,burnt*.85).multiplyScalar(t[6]||1);
        for(const m of g.meshes){m.setMatrixAt(n,this.tmpO.matrix);m.setColorAt(n,this.tmpC)}ch=true;
        if(!silent&&d<R*1.1&&bl.fires.length<6&&Math.random()<.45)bl.fires.push({x:t[0],y:t[1]+1,z:t[2],s:t[3]})});
      if(ch)for(const m of g.meshes){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}}
  hitBld(c,bl,silent){if(!c.B)return;let ch=false;
    c.B.forEach((b,n)=>{const d=Math.hypot(b[0]-bl.x,b[2]-bl.z)-Math.max(b[3],b[5])*.4;if(d>bl.R*1.2||b[7])return;b[7]=1;
      this.tmpO.position.set(b[0],b[1]-1,b[2]);this.tmpO.rotation.set((Math.random()-.5)*.12,b[6],(Math.random()-.5)*.12);this.tmpO.scale.set(b[3]*.92,b[4]*.28,b[5]*.92);this.tmpO.updateMatrix();
      c.bm.setMatrixAt(n,this.tmpO.matrix);c.bm.setColorAt(n,this.tmpC.setRGB(.3,.28,.26));ch=true;
      if(!silent&&bl.fires.length<8)bl.fires.push({x:b[0],y:b[1]+b[4]*.3,z:b[2],s:3,big:true})});
    if(ch){c.bm.instanceMatrix.needsUpdate=true;if(c.bm.instanceColor)c.bm.instanceColor.needsUpdate=true}}
  key(i,j){return i+','+j}
  update(cam){
    const map=this.map;const agl=cam.y-map.groundAt(cam.x,cam.z);this.lastCam=cam;
    const R=agl>4000?0:this.R,RB=this.urban?Math.min(9000,3000+agl*1.2):0;
    const need=new Set();let made=0;const CH=this.CH;
    const ci=Math.floor(cam.x/CH),cj=Math.floor(cam.z/CH),rr=Math.ceil(Math.max(R,RB)/CH);
    for(let j=cj-rr;j<=cj+rr;j++)for(let i=ci-rr;i<=ci+rr;i++){
      const cx=(i+.5)*CH,cz=(j+.5)*CH,d=Math.hypot(cx-cam.x,cz-cam.z);
      const wantT=d<R+CH*.7,wantB=d<RB+CH*.7;if(!wantT&&!wantB)continue;
      const k=this.key(i,j);need.add(k);let c=this.chunks.get(k);
      if(!c){if(made>=2)continue;c=this.gen(i,j);this.chunks.set(k,c);made++}
      else if(this.HD&&c.trees&&!c.hd&&d<this.HD+CH*.7&&made<2){this.drop(c);c=this.gen(i,j);this.chunks.set(k,c);made++}
      if(c.trees){const hd=!!c.hd&&d<this.HD+CH*.7&&agl<900;c.trees.visible=wantT&&!hd;if(c.hd)c.hd.visible=wantT&&hd}if(c.bld)c.bld.visible=wantB;
    }
    for(const[k,c]of this.chunks){if(!need.has(k)){if(c.trees)c.trees.visible=false;if(c.hd)c.hd.visible=false;if(c.bld)c.bld.visible=false;c.age=(c.age||0)+1;if(c.age>600){this.drop(c);this.chunks.delete(k)}}else c.age=0}
  }
  drop(c){for(const m of[c.trees,c.hd,c.bld,c.bld2]){if(m){this.scene.remove(m);m.dispose&&m.dispose()}}}
  clearNear(x,z,r){for(const[k,c]of this.chunks){const[i,j]=k.split(',').map(Number);if(Math.hypot((i+.5)*this.CH-x,(j+.5)*this.CH-z)<r+this.CH){this.drop(c);this.chunks.delete(k)}}}
  gen(i,j){
    const map=this.map,CH=this.CH,r=mulberry(i*73856093^j*19349663^map.seed);const T=[];const c={};
    const n=Math.round(2400*this.q.trees);
    const nearSite=(x,z,pad)=>map.sites.some(s=>Math.hypot(s.x-x,s.z-z)<s.r+pad);
    for(let k=0;k<n;k++){
      const x=(i+r())*CH,z=(j+r())*CH;const f=map.forestAt(x,z);
      if(r()>f*.92+(map.biomeId==='savana'?.07:map.biomeId==='deserto'?.006:.02))continue;
      const h=map.heightAt(x,z);if(map.water!=null&&h<map.water+1.5)continue;
      if(map.B.snowline<1e8&&h>map.B.snowline+200)continue;
      if(map.slopeAt(x,z)>.5)continue;
      let bad=false;for(const l of map.lines)if(Math.abs(map.lineSD(map.lines.indexOf(l),x,z))<l.w*.5+8){bad=true;break}
      if(bad||nearSite(x,z,25))continue;
      if(this.urban&&map.urbanAt(x,z)>.3)continue;
      T.push([x,h-.4,z,.8+r()*.75,r()*6.28,f>.4?0:(r()<.5?1:0)]);
    }
    // siepi e filari lungo i confini dei campi
    if(map.B.farm>0&&map.biomeId!=='tundra'&&map.farmAt((i+.5)*CH,(j+.5)*CH)+map.farmAt(i*CH,j*CH)>.3){const step=this.q.trees>.8?7:this.q.trees>.5?9:12;
      for(let gz=0;gz<CH;gz+=step)for(let gx=0;gx<CH;gx+=step){const x=i*CH+gx+(r()-.5)*step*.8,z=j*CH+gz+(r()-.5)*step*.8;if(map.farmAt(x,z)<.5)continue;
        const f=map.fieldAt(x,z);const ex=Math.min(f.lx,1-f.lx)*f.sx,ez=Math.min(f.lz,1-f.lz)*f.sz;
        let ok=false;
        if(ex<2.6&&hash2(f.ix+(f.lx>.5?1:0),f.iz,map.dseed+51)<.42)ok=true;
        if(ez<2.6&&hash2(Math.floor(f.qx0/(f.sx*1.5)),f.iz+(f.lz>.5?1:0),map.dseed+53)<.32)ok=true;
        if(!ok)continue;const h=map.heightAt(x,z);if(map.water!=null&&h<map.water+1.5)continue;
        let bad=false;for(let q=0;q<map.lines.length;q++)if(Math.abs(map.lineSD(q,x,z))<map.lines[q].w*.5+6){bad=true;break}
        if(bad||nearSite(x,z,30))continue;
        T.push([x,h-.4,z,.6+r()*.7,r()*6.28,r()<.3?1:0])}}
    if(T.length){const m0=T.filter(t=>t[5]===0),m1=T.filter(t=>t[5]===1);const grp=new THREE.Group();
      const dist=Math.hypot((i+.5)*CH-this.lastCam.x,(j+.5)*CH-this.lastCam.z);const wantHD=this.HD&&dist<this.HD+CH*1.6;const grpH=wantHD?new THREE.Group():null;
      c.groups=[];
      for(const[list,geo,geoH]of[[m0,this.geo,this.geoH],[m1,this.geo2,this.geoH2]]){if(!list.length)continue;const im=new THREE.InstancedMesh(geo,this.mat,list.length);const ih=grpH?new THREE.InstancedMesh(geoH,this.matH,list.length):null;c.groups.push({list,meshes:[im,ih].filter(Boolean)});
        list.forEach((t,q)=>{this.tmpO.position.set(t[0],t[1],t[2]);this.tmpO.rotation.set(0,t[4],0);this.tmpO.scale.setScalar(t[3]);this.tmpO.updateMatrix();im.setMatrixAt(q,this.tmpO.matrix);
          this.tmpC.setHSL(0,0,.75+r()*.45);t[6]=this.tmpC.r;im.setColorAt(q,this.tmpC);if(ih){ih.setMatrixAt(q,this.tmpO.matrix);ih.setColorAt(q,this.tmpC)}});
        im.castShadow=false;im.receiveShadow=false;im.computeBoundingSphere();grp.add(im);
        if(ih){ih.castShadow=!!this.q.shadows;ih.receiveShadow=false;ih.computeBoundingSphere();grpH.add(ih)}}
      this.scene.add(grp);c.trees=grp;if(grpH){grpH.visible=false;this.scene.add(grpH);c.hd=grpH}
      for(const bl of this.blasts)this.hitTrees(c,bl,true)}
    if(this.urban){
      const B=[],C=[];
      for(let gx=0;gx<CH/90;gx++)for(let gz=0;gz<CH/90;gz++){
        const lx=Math.floor((i*CH)/90)+gx,lz=Math.floor((j*CH)/90)+gz;const x=(lx+.5)*90,z=(lz+.5)*90;
        if(map.urbanAt(x,z)<.5||nearSite(x,z,140))continue;let bad=false;for(let q=0;q<map.lines.length;q++)if(Math.abs(map.lineSD(q,x,z))<map.lines[q].w*.5+50){bad=true;break}if(bad)continue;
        const h=hash2(lx,lz,map.seed);if(h<.55)continue;
        const y=map.heightAt(x,z);
        B.push([x+(h-.75)*20,y-.5,z,30+(h-.55)*110,7+hash2(lz,lx,3)*18,24+hash2(lx,lz,9)*44,h<.78?0:Math.PI/2]);
        if(h>.93)C.push([x+20,y,z+20,3.2,40+hash2(lx,lz,5)*45]);
      }
      if(B.length){const im=new THREE.InstancedMesh(this.bGeo,this.bMats,B.length);B.forEach((b,q)=>{this.tmpO.position.set(b[0],b[1],b[2]);this.tmpO.rotation.set(0,b[6],0);this.tmpO.scale.set(b[3],b[4],b[5]);this.tmpO.updateMatrix();im.setMatrixAt(q,this.tmpO.matrix);im.setColorAt(q,this.tmpC.setRGB(1,1,1))});
        im.castShadow=!!this.q.shadows;im.receiveShadow=true;im.computeBoundingSphere();const grp=new THREE.Group();grp.add(im);c.B=B;c.bm=im;
        if(C.length){const cm=new THREE.InstancedMesh(this.cGeo,this.bMat,C.length);C.forEach((b,q)=>{this.tmpO.position.set(b[0],b[1],b[2]);this.tmpO.rotation.set(0,0,0);this.tmpO.scale.set(b[3]*2,b[4],b[3]*2);this.tmpO.updateMatrix();cm.setMatrixAt(q,this.tmpO.matrix)});cm.computeBoundingSphere();grp.add(cm)}
        this.scene.add(grp);c.bld=grp;for(const bl of this.blasts)this.hitBld(c,bl,true)}
    }
    return c;
  }
}

/* quota dell'impalcato: allineata alle sponde, sempre sopra l'acqua */
function bridgeDeck(map,x,z,d,len){const a=map.heightAt(x+d.x*len/2,z+d.z*len/2),b=map.heightAt(x-d.x*len/2,z-d.z*len/2);return Math.max((map.water??map.riverLevel)+4,a,b)+.4}
class World{
  constructor(battle,q,renderer){
    this.b=battle;this.map=battle.map;this.q=q;
    const scene=this.scene=new THREE.Scene();
    makeMaterials(this.map.biomeId);
    this.terrain=new Terrain(this.map,q);scene.add(this.terrain.group);
    this.water=this.map.water!=null?new Water(this.map):null;if(this.water)scene.add(this.water.mesh);
    this.sky=new SkySystem(scene,this.map,q);
    this.fx=new FX(scene);this.fx.initFlip(renderer);
    this.veg=new Vegetation(this.map,scene,q);
    this.near=new NearScatter(this.map,scene,q);
    renderer.toneMappingExposure=(this.map.T.elev<15?1.38:1.05)*(this.map.biomeId==='tundra'||this.map.weatherId==='neve'?.8:1);
    this.time=0;
    // ombre delle nubi sul terreno
    const sh=this.terrain.shared;sh.uCloud.value=this.sky.cloudTex;sh.uCloudY.value=this.sky.cloudY;sh.uSunT.value.copy(this.sky.sunDir);
    sh.uCloudK.value=this.map.W.precip==='dust'?0:.42*this.map.W.sun+.12;
    // colore del terreno sollevato dalle esplosioni
    const id=this.map.biomeId;this.fx.groundCol=(id==='tundra'||this.map.weatherId==='neve')?[.86,.88,.92]:id==='deserto'?[.62,.5,.35]:id==='savana'?[.5,.33,.22]:[.34,.28,.21];
    const w=windAt(this.map.wind,60,0);WIND.x=w.x;WIND.z=w.z;
    // mappa d'ambiente per i riflessi sui mezzi
    try{const pm=new THREE.PMREMGenerator(renderer);const es=new THREE.Scene();const sk=this.sky;
      es.add(new THREE.Mesh(new THREE.SphereGeometry(10,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{uZ:{value:sk.zen},uH:{value:sk.hor},uG:{value:sk.ground},uS:{value:sk.sunDir},uSC:{value:sk.sunCol}},
        vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'uniform vec3 uZ,uH,uG,uS,uSC;varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=d.y>0.?mix(uH,uZ,pow(d.y,.5)):mix(uH*.6,uG*.8,smoothstep(0.,.25,-d.y));c+=uSC*pow(max(dot(d,uS),0.),300.)*30.;gl_FragColor=vec4(c,1.);}'})));
      this.envRT=pm.fromScene(es,.04);scene.environment=this.envRT.texture;pm.dispose()}catch(e){}
    // modelli delle unità
    for(const u of battle.units)this.addUnitModel(u);
    this.addSceneryBridges();
    // proiettili
    this.proj={};for(const k of['shell','rocket','ballistic','cruise','drone','loiter','interceptor']){const m=shellModel(k);m.visible=false;scene.add(m);this.proj[k]=m}
    this.extra=[];for(let i=0;i<5;i++){const m=shellModel('rocket');m.visible=false;scene.add(m);this.extra.push(m)}
    this.extraS=[];for(let i=0;i<2;i++){const m=shellModel('shell');m.visible=false;scene.add(m);this.extraS.push(m)}
    // marcatore bersaglio 3D
    const ringG=new THREE.RingGeometry(.92,1,64);this.mark=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0xff4433,transparent:true,opacity:.85,depthTest:false,side:THREE.DoubleSide}));
    this.mark.rotation.x=-Math.PI/2;this.mark.renderOrder=20;this.mark.visible=false;scene.add(this.mark);
    this.mark2=this.mark.clone();this.mark2.material=new THREE.MeshBasicMaterial({color:0x5aa0ff,transparent:true,opacity:.8,depthTest:false,side:THREE.DoubleSide});scene.add(this.mark2);
  }
  /* ponti di scenario dove strade nord-sud e ferrovia attraversano il fiume */
  addSceneryBridges(){
    const map=this.map;if(map.riverIdx<0)return;
    const lines=[...map.roadIdx.filter(i=>map.lines[i].o===1)];if(map.railIdx>=0)lines.push(map.railIdx);
    for(const li of lines){const c=map.crossing(li);if(!c)continue;
      if(this.b.units.some(u=>u.type==='ponte'&&Math.hypot(u.x-c.x,u.z-c.z)<400))continue;
      const d=map.lineDir(li,c.z);const ang=Math.atan2(d.x,-d.z);const len=map.lines[map.riverIdx].w/Math.max(.5,Math.abs(d.z))+50;
      const y=bridgeDeck(map,c.x,c.z,d,len);
      const g=buildUnitModel('ponte','enemy',{len,rail:li===map.railIdx,drop:y-(map.riverLevel-6)});g.position.set(c.x,y,c.z);g.rotation.y=-ang;this.scene.add(g)}
  }
  addUnitModel(u){
    if(u.type==='treno'){u.cars3d=buildTrain(u.side);u.cars3d.forEach(c=>this.scene.add(c));this.syncUnit(u);return}
    const extra=u.type==='ponte'?{len:u.extra.len,rail:u.extra.rail,drop:u.y-(this.map.riverLevel-6)+2}:{};
    if(u.type==='ponte'){const a=u.extra.ang;u.y=bridgeDeck(this.map,u.x,u.z,{x:Math.sin(a),z:-Math.cos(a)},u.extra.len);extra.drop=u.y-(this.map.riverLevel-6)}
    const g=buildUnitModel(u.type,u.side,extra);u.model=g;this.scene.add(g);this.syncUnit(u);
    if(!u.alive)this.destroyVisual(u,true);
  }
  syncUnit(u){
    if(u.type==='treno'){u.extra.cars.forEach((c,i)=>{const m=u.cars3d[i];m.position.set(c.x,c.y,c.z);m.rotation.set(0,-c.ang+Math.PI,0)});return}
    if(!u.model)return;u.model.position.set(u.x,u.y,u.z);
    if(u.type==='ponte'){u.model.rotation.y=-u.extra.ang}else u.model.rotation.y=-u.rot;
  }
  destroyVisual(u,silent){
    if(u.type==='treno'){u.cars3d.forEach((c,i)=>{wreckModel(c,'',false);c.rotation.z=(i%2?.4:-.3);c.position.y-=.6});if(!silent){const c=u.extra.cars[4];this.fx.bigFire(c.x,c.y,c.z,1.2)}const c=u.extra.cars[4];this.fx.burn(c.x,c.y,c.z,2.5,true);return}
    const g=u.model;if(!g)return;
    if(u.type==='ponte'){let i=0;g.traverse(o=>{if(o.name&&o.name.startsWith('span')){const k=parseInt(o.name.slice(4));const n=Math.max(3,Math.round(u.extra.len/30));if(Math.abs(k-(n-1)/2)<1.1){o.rotation.x=(k<(n-1)/2?.45:-.45);o.position.y-=u.y-this.map.riverLevel-1}}});
      this.fx.burn(u.x,this.map.riverLevel,u.z,2,false);return}
    const st=u.def.armor==='structure'||u.def.armor==='hard';
    wreckModel(g,u.type,st);
    this.fx.burn(u.x,u.y+2,u.z,st?2.4:1.2,true);
    if(!silent&&u.def.secondary===1){setTimeout(()=>{this.fx.explosion(u.x,u.y,u.z,900,this.map);sfxBoom(1,4,900)},600);setTimeout(()=>this.fx.explosion(u.x+20,u.y,u.z-10,400,this.map),1500)}
    if(!silent&&u.def.secondary===2){this.fx.bigFire(u.x,u.y,u.z,1.6)}
  }
  /* effetti dell'esplosione sull'ambiente: vegetazione, capannoni, incendi residui */
  blast(x,z,R){const fires=this.veg.blast(x,z,R);for(const f of fires){const y=this.map.groundAt(f.x,f.z);this.fx.smolder(f.x,Math.max(y,f.y),f.z,f.big?2.2:.9*f.s,f.big?60+Math.random()*40:18+Math.random()*25)}}
  damageVisual(u){if(u.hp/u.maxHp<.6&&!u.smoking&&u.model){u.smoking=true;this.fx.burn(u.x,u.y+2,u.z,1,false)}}
  /* posa delle armi verso un azimut/alzo */
  aimUnit(u,az,el,instant){
    const g=u.model;if(!g)return;
    const yaw=g.getObjectByName('yaw'),pitch=g.getObjectByName('pitch');
    const rel=(-az*D2R)-(-u.rot);
    if(yaw)yaw.rotation.y=rel;else if(az!=null&&(u.type==='mortaio'||!pitch||u.def.weapon)){g.rotation.y=-az*D2R;u.rot=az*D2R}
    if(pitch){const e=u.type==='tel'||UNIT_TYPES[u.type].model==='tel'?Math.PI/2:u.type==='crociera'?.5:u.type==='droni'?.25:el*D2R;pitch.rotation.x=e}
  }
  muzzleWorld(u){const m=u.model&&u.model.getObjectByName('muzzle');const p=new THREE.Vector3(u.x,u.y+2.5,u.z);if(m){m.getWorldPosition(p)}return p}
  update(dt,cam,focus){
    this.time+=dt;
    this.terrain.update(cam);if(this.water)this.water.update(cam,this.time,this.sky);
    this.sky.update(dt,cam,focus,camera);this.veg.update(cam);this.near.update(focus&&cam.distanceTo(focus)<300?focus:cam,cam,S.state!=='play'||!S.play||S.play.phase==='impact'||S.play.phase==='launch');this.fx.update(dt,cam,this.map);
    VEGT.value=this.time;
    for(const u of this.b.units){if(u.type==='treno'&&u.alive)this.syncUnit(u);
      if(u.model&&u.alive){const sp=u.model.getObjectByName('spin');if(sp)sp.rotation.y+=dt*1.6}}
  }
  dispose(){this.scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const ms=Array.isArray(o.material)?o.material:[o.material];ms.forEach(m=>{if(m.map&&m.map!==ATLAS&&m.map!==noiseTex)m.map.dispose();m.dispose()})}});
    this.map.hmTex.dispose();this.map.macTex.dispose();if(this.map.aoTex)this.map.aoTex.dispose();if(this.envRT)this.envRT.dispose();if(this.sky.cloudTex)this.sky.cloudTex.dispose()}
}
