/* ===================== GENERAZIONE MAPPA ===================== */
const MAP_L=150000, MAP_CX=0, MAP_CZ=-42000, HM_N=513, MAC_N=512;

class GameMap{
  constructor(o){
    this.biomeId=o.biome; this.B=BIOMES[o.biome]; this.seed=o.seed|0; this.weatherId=o.weather; this.timeId=o.time;
    this.W=WEATHERS[o.weather]; this.T=TIMES[o.time];
    this.r=mulberry(this.seed*7919+3);
    this.L=MAP_L; this.cx=MAP_CX; this.cz=MAP_CZ; this.N=HM_N;
    this.dseed=(this.seed*131+17)&0xffff;
    this.det=this.B.detail.slice();
    this.rip={deserto:[50,165,.6,1],tundra:[1.3,9,1.1,.6],savana:[0,1,0,0]}[this.biomeId]||[0,1,0,0];
    this.water=this.B.water; // livello del piano d'acqua o null
    this.lines=[]; this.riverIdx=-1; this.riverLevel=0; this.bankSlope=.08;
    this.hm=new Float32Array(HM_N*HM_N*2);
    this.macro=new Uint8Array(MAC_N*MAC_N*4);
    this.sites=[];
    this.genLines(); this.genHeight();
    // vento
    const wr=this.W.wind, r=this.r;
    this.wind={ws:lerp(wr[0],wr[1],r()),wd:r()*360,nA:makeNoise1(r),nB:makeNoise1(r),nC:makeNoise1(r),turb:this.W.turb,dT:this.W.dT+(this.biomeId==='tundra'?-14:this.biomeId==='deserto'?8:this.biomeId==='montagna'?-6:0),
      cb:this.W.cloud.base,ct:this.W.cloud.base+this.W.cloud.thick};
  }
  /* ---- linee analitiche: fiume, ferrovia, strade ---- */
  addLine(o){this.lines.push(o);return this.lines.length-1}
  genLines(){
    const r=this.r,B=this.B,TAU=Math.PI*2;
    const wl=(lam)=>TAU/lam;
    if(B.river==='river'||B.river==='wadi'||B.river==='canal'){
      const canal=B.river==='canal';
      const w={pianura:110,montagna:75,tundra:150,savana:95,deserto:85,industriale:55}[this.biomeId]||100;
      this.riverIdx=this.addLine({o:0,c0:-7500-r()*2500,a:canal?[350,0,0]:[1300,520,160],k:canal?[wl(26000),wl(5000),wl(900)]:[wl(9000+r()*3000),wl(3200),wl(950)],p:[r()*6,r()*6,r()*6],from:-1e7,to:1e7,w,type:2});
      this.riverLevel=this.biomeId==='deserto'?296:this.water;
      this.bankSlope=this.biomeId==='montagna'?.16:this.biomeId==='deserto'?.05:.07;
    }
    // ferrovia nord-sud sul lato nemico
    if(this.biomeId!=='costa'){
      this.railIdx=this.addLine({o:1,c0:(r()-.5)*24000,a:[2600,700,0],k:[wl(32000),wl(9000),wl(1000)],p:[r()*6,r()*6,0],from:-120000,to:-3200,w:7,type:1});
    }else this.railIdx=-1;
    const rx=this.railIdx>=0?this.lines[this.railIdx].c0:0;
    this.roadIdx=[];
    for(const sgn of[-1,1]){
      this.roadIdx.push(this.addLine({o:1,c0:rx+sgn*(9000+r()*12000),a:[1600,420,90],k:[wl(21000),wl(5200),wl(1300)],p:[r()*6,r()*6,r()*6],from:-120000,to:34000,w:8,type:0}));
    }
    for(const z of[7000,-16000,-39000]){
      this.roadIdx.push(this.addLine({o:0,c0:z+(r()-.5)*3000,a:[900,260,60],k:[wl(17000),wl(4100),wl(1100)],p:[r()*6,r()*6,r()*6],from:-70000,to:70000,w:7,type:0}));
    }
  }
  lineSD(i,x,z){
    const l=this.lines[i];const u=l.o?z:x, v=l.o?x:z;
    const f=l.c0+l.a[0]*Math.sin(u*l.k[0]+l.p[0])+l.a[1]*Math.sin(u*l.k[1]+l.p[1])+l.a[2]*Math.sin(u*l.k[2]+l.p[2]);
    const df=l.a[0]*l.k[0]*Math.cos(u*l.k[0]+l.p[0])+l.a[1]*l.k[1]*Math.cos(u*l.k[1]+l.p[1])+l.a[2]*l.k[2]*Math.cos(u*l.k[2]+l.p[2]);
    let d=(v-f)/Math.sqrt(1+df*df);
    const out=Math.max(l.from-u,u-l.to);
    if(out>0)d=Math.hypot(d,out);
    return d;
  }
  lineAt(i,u){const l=this.lines[i];return l.c0+l.a[0]*Math.sin(u*l.k[0]+l.p[0])+l.a[1]*Math.sin(u*l.k[1]+l.p[1])+l.a[2]*Math.sin(u*l.k[2]+l.p[2])}
  linePoint(i,u){const v=this.lineAt(i,u);return this.lines[i].o?{x:v,z:u}:{x:u,z:v}}
  lineDir(i,u){const a=this.linePoint(i,u-5),b=this.linePoint(i,u+5);const l=Math.hypot(b.x-a.x,b.z-a.z);return{x:(b.x-a.x)/l,z:(b.z-a.z)/l}}
  /* incrocio linea N-S (i) con fiume E-W */
  crossing(i){
    if(this.riverIdx<0)return null;let z=this.lineAt(this.riverIdx,this.lineAt(i,-8000));
    for(let k=0;k<30;k++){const x=this.lineAt(i,z);z=this.lineAt(this.riverIdx,x)}
    return{x:this.lineAt(i,z),z};
  }
  /* ---- altezze ---- */
  macroH(x,z){
    const s=this.seed, id=this.biomeId;
    const f=(sc,o,oc)=>fbm(x/sc,z/sc,s+o,oc||4);
    if(id==='pianura')return 100+70*(f(12000,1)-.5)*2+26*(f(3100,2,3)-.5)*2;
    if(id==='deserto'){
      const a=.6, u=x*Math.cos(a)+z*Math.sin(a);
      const dm=smooth(.42,.58,f(16000,3,3));
      const dune=Math.pow(Math.abs(Math.sin(u/620+5*f(4200,4,3))),1.5)*34*dm;
      const m=f(6500,5,4);
      const mesa=smooth(.6,.635,m)*150+smooth(.69,.715,m)*90;
      return 330+70*(f(21000,6,3)-.5)*2+dune+mesa*(1-dm*.6);
    }
    if(id==='montagna'){
      const v=ridged(x/15000,z/15000,s+7,5);
      const basin=smooth(.32,.66,f(27000,8,3));
      return 620+2500*Math.pow(v,1.7)*basin+160*(f(3800,9,3)-.5)*2+300*basin;
    }
    if(id==='tundra'){
      let h=188+48*(f(9000,10)-.5)*2+16*(f(2300,11,3)-.5)*2;
      const l=f(5200,12,3);if(l>.64)h=Math.min(h,lerp(h,128,smooth(.64,.7,l)));
      return h;
    }
    if(id==='savana'){
      const k=Math.max(0,f(2700,13,3)-.67)/.33;
      return 640+42*(f(14000,14)-.5)*2+150*Math.pow(k,1.6);
    }
    if(id==='costa'){
      const land=f(15000,15,5);
      const bias=smooth(1500,6500,z)*.55-smooth(-1500,-7000,z)*.12+smooth(-22000,-45000,z)*.1;
      let h=(land-.5+bias)*1100;
      if(h>0)h=h*1.0+40*smooth(0,60,h);
      return Math.max(h,-45+15*f(3000,16,2));
    }
    // industriale
    return 42+9*(f(8000,17)-.5)*2;
  }
  genHeight(){
    const N=HM_N,L=this.L,c=L/(N-1);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const x=this.cx-L/2+i*c,z=this.cz-L/2+j*c,k=(j*N+i)*2;
      this.hm[k]=this.macroH(x,z);
      let m=1;
      if(this.riverIdx>=0){const d=Math.abs(this.lineSD(this.riverIdx,x,z));m=smooth(this.lines[this.riverIdx].w*.5,this.lines[this.riverIdx].w*.5+500,d)*.85+.15}
      for(let q=0;q<this.lines.length;q++){if(q===this.riverIdx)continue;const d=Math.abs(this.lineSD(q,x,z));if(d<500)m=Math.min(m,smooth(30,480,d)*.85+.15)}
      this.hm[k+1]=m;
    }
  }
  hmSample(x,z){
    const N=HM_N;let gx=(x-this.cx+this.L/2)/this.L*(N-1),gz=(z-this.cz+this.L/2)/this.L*(N-1);
    gx=clamp(gx,0,N-1.001);gz=clamp(gz,0,N-1.001);
    const i=Math.floor(gx),j=Math.floor(gz),fx=gx-i,fz=gz-j,h=this.hm;
    const a=(j*N+i)*2,b=a+2,cc=a+N*2,d=cc+2;
    const h0=lerp(lerp(h[a],h[b],fx),lerp(h[cc],h[d],fx),fz);
    const m0=lerp(lerp(h[a+1],h[b+1],fx),lerp(h[cc+1],h[d+1],fx),fz);
    return[h0,m0];
  }
  detailN(x,z){const s=this.dseed,d=this.det,R=this.rip;let v=d[0]*(vnoise(x/230,z/230,s)-.5)*2+d[1]*(vnoise(x/71,z/71,s+7)-.5)*2+d[2]*(vnoise(x/23,z/23,s+13)-.5)*2;
    if(R[0]>0){const u=x*Math.cos(R[2])+z*Math.sin(R[2]);v+=R[0]*(Math.pow(Math.abs(Math.sin(u/R[1]+R[3]*(vnoise(x/1900,z/1900,s+21)-.5)*6)),1.5)-.45)}
    return v}
  riverCarve(x,z,h){
    if(this.riverIdx<0)return h;
    const l=this.lines[this.riverIdx],d=Math.abs(this.lineSD(this.riverIdx,x,z));
    const t=this.riverLevel-6+6*smooth(l.w*.5-12,l.w*.5+8,d)+Math.max(0,d-l.w*.5-8)*this.bankSlope;
    return Math.min(h,t);
  }
  heightAt(x,z){const s=this.hmSample(x,z);return this.riverCarve(x,z,s[0]+s[1]*this.detailN(x,z))}
  groundAt(x,z){const h=this.heightAt(x,z);return this.water!=null&&!this.B.frozen?Math.max(h,this.water):h}
  normalAt(x,z,e=4){const l=this.heightAt(x-e,z),r=this.heightAt(x+e,z),d=this.heightAt(x,z-e),u=this.heightAt(x,z+e);const n=new THREE.Vector3(l-r,2*e,d-u);return n.normalize()}
  slopeAt(x,z){return 1-this.normalAt(x,z,15).y}
  isWater(x,z){return this.water!=null&&this.heightAt(x,z)<this.water+1.5}
  /* spiana una zona per le unità */
  flatten(x,z,R){
    const N=HM_N,c=this.L/(N-1);const s0=this.hmSample(x,z)[0];const wet=this.water!=null&&s0<this.water+6;
    // il raggio deve coprire almeno una cella della mappa delle altezze, altrimenti la piazzola non si forma
    R=Math.max(R,c*1.3,wet?650:0);
    let h0=Math.max(s0,this.water!=null?this.water+7:-1e9);
    // postazioni vicine condividono lo stesso piano, così non si creano rampe tra loro
    {let bd=1e18;for(const st of this.sites){if(st.h0==null)continue;const d=Math.hypot(st.x-x,st.z-z);if(d<(R+st.r)*1.6&&d<bd){bd=d;h0=st.h0}}}
    // la piazzola deve stare sotto il profilo del solco fluviale, altrimenti il solco la renderebbe inclinata
    if(this.riverIdx>=0){const l=this.lines[this.riverIdx],dd=Math.max(0,Math.abs(this.lineSD(this.riverIdx,x,z))-R);
      const tMin=this.riverLevel-6+6*smooth(l.w*.5-12,l.w*.5+8,dd)+Math.max(0,dd-l.w*.5-8)*this.bankSlope;
      h0=Math.min(h0,tMin);if(this.water!=null)h0=Math.max(h0,this.water+7)}
    const R2=R*1.9;
    const i0=Math.floor((x-R2-this.cx+this.L/2)/c),i1=Math.ceil((x+R2-this.cx+this.L/2)/c),j0=Math.floor((z-R2-this.cz+this.L/2)/c),j1=Math.ceil((z+R2-this.cz+this.L/2)/c);
    for(let j=Math.max(0,j0);j<=Math.min(N-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(N-1,i1);i++){
      const px=this.cx-this.L/2+i*c,pz=this.cz-this.L/2+j*c,d=Math.hypot(px-x,pz-z);
      const w=1-smooth(R,R2,d),k=(j*N+i)*2;
      this.hm[k]=lerp(this.hm[k],h0,w);this.hm[k+1]=Math.min(this.hm[k+1],1-w*.92);
    }
    this.sites.push({x,z,r:R,h0});
  }
  /* sceglie un punto adatto vicino a (x,z) */
  findSite(x,z,maxR,opts={}){
    let best=null,bs=1e9;const r=this.r;
    for(let i=0;i<60;i++){
      const a=r()*Math.PI*2,d=i===0?0:Math.sqrt(r())*maxR;
      const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
      const h=this.heightAt(px,pz);
      let sc=this.slopeAt(px,pz)*800+d*.02;
      if(this.water!=null&&h<this.water+4)sc+=5000;
      if(this.water!=null&&this.isWater(px+60,pz)+this.isWater(px-60,pz)+this.isWater(px,pz+60)+this.isWater(px,pz-60))sc+=800;
      if(this.riverIdx>=0&&Math.abs(this.lineSD(this.riverIdx,px,pz))<400)sc+=2000;
      for(const l of this.roadIdx)if(Math.abs(this.lineSD(l,px,pz))<40)sc+=500;
      if(this.railIdx>=0&&Math.abs(this.lineSD(this.railIdx,px,pz))<60)sc+=500;
      for(const s of this.sites)if(Math.hypot(s.x-px,s.z-pz)<(opts.minSep||250))sc+=1500;
      if(this.biomeId==='montagna')sc+=Math.max(0,h-1400)*.6;
      if(sc<bs){bs=sc;best={x:px,z:pz}}
    }
    // se il punto migliore è ancora in acqua, allarga la ricerca
    if(this.water!=null&&this.heightAt(best.x,best.z)<this.water+4&&(opts.tries||0)<4)return this.findSite(x,z,maxR*2.5+1500,Object.assign({},opts,{tries:(opts.tries||0)+1}));
    return best;
  }
  /* ---- maschere macro (bosco, campi, urbano, secco) ---- */
  genMacro(){
    const N=MAC_N,L=this.L,c=L/(N-1),B=this.B,s=this.seed,m=this.macro;
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const x=this.cx-L/2+i*c,z=this.cz-L/2+j*c,k=(j*N+i)*4;
      const h=this.hmSample(x,z)[0];
      let near=1e9;for(const st of this.sites)near=Math.min(near,Math.hypot(st.x-x,st.z-z)-st.r);
      const clear=smooth(80,450,near);
      const wet=this.riverIdx>=0?smooth(150,700,Math.abs(this.lineSD(this.riverIdx,x,z))):1;
      const t=1-B.forest*.85;
      let forest=smooth(t,t+.07,fbm(x/7000,z/7000,s+40,4))*clear*wet;
      if(h>B.snowline+150)forest*=.0;if(this.biomeId==='montagna')forest*=1-smooth(1500,1900,h);
      if(this.water!=null&&h<this.water+3)forest=0;
      // campi solo dove il terreno è quasi pianeggiante e non troppo in quota (mai sui versanti)
      const gx=(this.hmSample(x+c,z)[0]-this.hmSample(x-c,z)[0])/(2*c),gz=(this.hmSample(x,z+c)[0]-this.hmSample(x,z-c)[0])/(2*c),gr=Math.hypot(gx,gz);
      const flatK=1-smooth(.035,.07,gr),hK=this.biomeId==='montagna'?1-smooth(900,1150,h):1-smooth(1200,1350,h);
      let farm=B.farm>0?smooth(.45-B.farm*.25,.55-B.farm*.25,fbm(x/19000,z/19000,s+41,3))*(1-forest)*flatK*hK:0;
      let urban=B.urban>0?smooth(.5,.56,fbm(x/9000,z/9000,s+42,3)+(1-wet)*.15)*smooth(120,600,near):0;
      if(urban>0){farm*=1-urban;forest*=1-urban}
      const dry=clamp(B.dry*.7+(fbm(x/5000,z/5000,s+43,3)-.5)*.9,0,1);
      m[k]=forest*255;m[k+1]=farm*255;m[k+2]=urban*255;m[k+3]=dry*255;
    }
  }
  macroAt(x,z){
    const N=MAC_N;let gx=(x-this.cx+this.L/2)/this.L*(N-1),gz=(z-this.cz+this.L/2)/this.L*(N-1);
    gx=clamp(gx,0,N-1.001);gz=clamp(gz,0,N-1.001);const i=Math.floor(gx),j=Math.floor(gz),fx=gx-i,fz=gz-j,m=this.macro,o=[];
    for(let ch=0;ch<4;ch++){const a=(j*N+i)*4+ch;o.push(lerp(lerp(m[a],m[a+4],fx),lerp(m[a+N*4],m[a+N*4+4],fx),fz)/255)}
    return o;
  }
  /* stessa suddivisione dei campi usata dallo shader del terreno */
  fieldAt(x,z){const s=this.dseed;const cx=Math.floor(x/4200),cz=Math.floor(z/4200);const ang=hash2(cx,cz,s+3)*3.1416;const c=Math.cos(ang),sn=Math.sin(ang);
    let qx=c*x+sn*z,qz=-sn*x+c*z;qx+=(vnoise(x/900,z/900,s+31)-.5)*60;qz+=(vnoise(x/900,z/900,s+37)-.5)*60;
    const k=.6+1*hash2(cx,cz,s+5),sx=240*k*(.8+.5*hash2(cz,cx,s+6)),sz=160*k;const qx0=qx;qx+=hash2(Math.floor(qz/sz),cx,s+57)*sx;const ix=Math.floor(qx/sx),iz=Math.floor(qz/sz);return{ix,iz,lx:qx/sx-ix,lz:qz/sz-iz,sx,sz,c,sn,qx0}}
  /* tipo di coltura del campo (stessa formula dello shader): <.5 colture/arato, .5–.64 prato */
  fieldKind(x,z){const f=this.fieldAt(x,z),s=this.dseed;let h=hash2(f.ix,f.iz,s+11);const sp=hash2(f.ix,f.iz,s+17);
    if(sp<.42){const cut=.3+.4*hash2(f.iz,f.ix,s+19);if(f.lx>=cut)h=(h+.37)%1}else if(sp<.75){const cut=.3+.4*hash2(f.iz,f.ix,s+23);if(f.lz>=cut)h=(h+.53)%1}
    const e=Math.min(Math.min(f.lx,1-f.lx)*f.sx,Math.min(f.lz,1-f.lz)*f.sz);return{h,edge:e}}
  farmAt(x,z){const g=this.macroAt(x,z)[1];return smooth(.35,.6,g+(vnoise(x/180,z/180,this.dseed+5)-.5)*.4)}
  forestAt(x,z){const f=this.macroAt(x,z)[0];return smooth(.35,.6,f+(vnoise(x/180,z/180,this.dseed+5)-.5)*.5)}
  urbanAt(x,z){const u=this.macroAt(x,z)[2];return smooth(.4,.6,u+(vnoise(x/400,z/400,this.dseed+9)-.5)*.4)}
  /* occlusione ambientale dal rilievo macro: valli più scure, creste più chiare */
  genAO(){
    const N=256,L=this.L,c=L/(N-1),ao=new Uint8Array(N*N);
    const dirs=[];for(let a=0;a<8;a++)dirs.push([Math.cos(a*Math.PI/4),Math.sin(a*Math.PI/4)]);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=this.cx-L/2+i*c,z=this.cz-L/2+j*c;const h=this.hmSample(x,z)[0];let occ=0;
      for(const r of[500,1400,3200])for(const d of dirs){const hh=this.hmSample(x+d[0]*r,z+d[1]*r)[0];occ+=Math.atan((hh-h)/r)}
      ao[j*N+i]=clamp(.62-occ/24*2.2,0,1)*255}
    const t=new THREE.DataTexture(ao,N,N,THREE.RedFormat,THREE.UnsignedByteType);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;this.aoTex=t;
  }
  makeTextures(){
    this.genAO();
    const hmT=new THREE.DataTexture(this.hm,HM_N,HM_N,THREE.RGFormat,THREE.FloatType);
    hmT.minFilter=hmT.magFilter=THREE.NearestFilter;hmT.generateMipmaps=false;hmT.needsUpdate=true;
    const mcT=new THREE.DataTexture(this.macro,MAC_N,MAC_N,THREE.RGBAFormat,THREE.UnsignedByteType);
    mcT.minFilter=THREE.LinearFilter;mcT.magFilter=THREE.LinearFilter;mcT.generateMipmaps=false;mcT.needsUpdate=true;
    this.hmTex=hmT;this.macTex=mcT;
  }
  /* array di uniform per le linee */
  lineUniforms(){
    const A=[],Bv=[],C=[],D=[];
    for(let i=0;i<8;i++){
      const l=this.lines[i];
      if(!l){A.push(new THREE.Vector4(0,1e9,0,0));Bv.push(new THREE.Vector4());C.push(new THREE.Vector4());D.push(new THREE.Vector4(0,0,-1,0));continue}
      A.push(new THREE.Vector4(l.o,l.c0,l.from,l.to));Bv.push(new THREE.Vector4(l.a[0],l.k[0],l.p[0],l.a[1]));
      C.push(new THREE.Vector4(l.k[1],l.p[1],l.a[2],l.k[2]));D.push(new THREE.Vector4(l.p[2],l.w,l.type,0));
    }
    return{uLA:{value:A},uLB:{value:Bv},uLC:{value:C},uLD:{value:D},uNL:{value:this.lines.length}};
  }
}
