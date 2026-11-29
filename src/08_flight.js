/* ===================== BALISTICA E VOLO ===================== */
function atmos(h,dT){
  let Ti,p;
  if(h<11000){Ti=288.15-.0065*h;p=101325*Math.pow(Ti/288.15,5.25588)}
  else if(h<20000){Ti=216.65;p=22632.1*Math.exp(-(h-11000)/6341.62)}
  else if(h<32000){Ti=216.65+.001*(h-20000);p=5474.89*Math.pow(216.65/Ti,34.1632)}
  else{Ti=228.65+.0028*(h-32000);p=868.02*Math.pow(228.65/Ti,12.2011)}
  const T=Ti+dT*Math.max(0,1-h/12000);
  return{T,rho:p/(287.05*T),a:Math.sqrt(401.874*T)};
}
const CDT=[[0,.16],[.7,.16],[.85,.18],[.95,.30],[1.05,.40],[1.2,.39],[1.5,.35],[2,.30],[2.5,.27],[3,.25],[6,.22]];
function cdOf(M){for(let i=1;i<CDT.length;i++)if(M<CDT[i][0]){const a=CDT[i-1],b=CDT[i];return a[1]+(b[1]-a[1])*(M-a[0])/(b[0]-a[0])}return .22}
function windAt(w,h,t){
  if(!w)return{x:0,y:0,z:0,sp:0,from:0,vert:0};
  const s=Math.max(0,h);
  const inCloud=smooth(w.cb-300,w.cb,s)*(1-smooth(w.ct,w.ct+400,s));
  const sp=w.ws*(.7+.3*Math.min(1,s/400))*(1+1.5*smooth(0,10000,s)-.7*smooth(12000,24000,s))*(1+.18*w.nA(t*.35+s/1500));
  const from=w.wd+32*Math.min(s,12000)/12000+14*w.nB(s/2500+3.3);
  const vert=w.turb*(1+1.8*inCloud)*1.1*w.nC(s/700+t*.2);
  const r=from*D2R;
  return{x:-Math.sin(r)*sp,z:Math.cos(r)*sp,y:vert,sp,from:norm360(from),vert};
}
function gauss(r){let u=0,v=0;while(u===0)u=r();v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}

/* ---- campionamento comune ---- */
function pushSample(S,t,x,y,z,vx,vy,vz,map,ph){
  const at=atmos(y,map?map.wind.dT:0),w=windAt(map?map.wind:null,y,t);
  S.push({t,x,y,z,vx,vy,vz,rho:at.rho,T:at.T-273.15,ws:w.sp,wf:w.from,wv:w.vert,M:Math.hypot(vx,vy,vz)/at.a,ph:ph||0});
}
function groundHit(map,x,z){return map?map.groundAt(x,z):0}

/* ---- proietto d'artiglieria / razzo ---- */
function simProjectile(o){
  // o: map, from{x,y,z}, az, el, v0, W, mun, rnd, full, targetY, target{x,y,z}, rocket{acc,burn}, guided
  const W=o.W,mun=o.mun,A=Math.PI*W.d*W.d/4,mass=W.mass,map=o.full?o.map:null,dT=o.map?o.map.wind.dT:0;
  let az=o.az,el=o.el,v0=o.v0;
  if(o.full&&o.rnd){const d=(mun.disp||1)*(o.dispMul||1);v0*=1+gauss(o.rnd)*.0009*d;az+=gauss(o.rnd)*.025*d;el+=gauss(o.rnd)*.02*d}
  const a=az*D2R,e=el*D2R;const dx=Math.sin(a)*Math.cos(e),dy=Math.sin(e),dz=-Math.cos(a)*Math.cos(e);
  let x=o.from.x,y=o.from.y,z=o.from.z,vx=dx*v0,vy=dy*v0,vz=dz*v0,t=0;
  const dt=o.full?.01:.04,SE=o.full?5:(o.trace?6:1e9);const S=[];let maxY=y,px,py,pz,impact=null;
  const rk=o.rocket;if(rk){vx=dx*30;vy=dy*30;vz=dz*30}
  const guided=o.guided&&o.target;let apex=false;
  for(let i=0;t<600;i++){
    const at=atmos(y,0);const w=map?windAt(map.wind,y,t):null;
    const rx=vx-(w?w.x:0),ry=vy-(w?w.y:0),rz=vz-(w?w.z:0);const vr=Math.hypot(rx,ry,rz)||1;
    let cd=cdOf(vr/at.a)*(o.cdMul||1);if(mun.bleed&&t<32)cd*=.62;
    const k=.5*at.rho*vr*cd*A/mass;
    let ax=-k*rx,ay=-G-k*ry,az2=-k*rz;
    if(rk&&t<rk.burn){const v=Math.hypot(vx,vy,vz)||1;const th=t<.4?[dx,dy,dz]:[vx/v,vy/v,vz/v];ax+=th[0]*rk.acc;ay+=th[1]*rk.acc;az2+=th[2]*rk.acc}
    if(o.full&&!rk){const hv=Math.hypot(vx,vz)||1;ax+=-vz/hv*.012;az2+=vx/hv*.012}
    if(vy<0)apex=true;
    if(guided&&apex&&t>2){
      const tx=o.target.x-x,ty=o.target.y-y,tz=o.target.z-z,tl=Math.hypot(tx,ty,tz)||1,v=Math.hypot(vx,vy,vz);
      let gx=(tx/tl*v-vx),gy=(ty/tl*v-vy),gz=(tz/tl*v-vz);const gl=Math.hypot(gx,gy,gz)||1,lim=(rk?60:38)*Math.min(1,gl/30);
      ax+=gx/gl*lim;ay+=gy/gl*lim;az2+=gz/gl*lim;
      if(rk){ay+=G*.55*clamp(tl/30000,0,1)}
    }
    if(i%SE===0){if(o.full)pushSample(S,t,x,y,z,vx,vy,vz,o.map,rk&&t<rk.burn?1:0);else S.push({t,x,y,z})}
    px=x;py=y;pz=z;
    vx+=ax*dt;vy+=ay*dt;vz+=az2*dt;x+=vx*dt;y+=vy*dt;z+=vz*dt;t+=dt;
    if(y>maxY)maxY=y;
    const gy=o.full?(y<5000?groundHit(map,x,z):-1e9):(o.targetY??0);
    if(t>.5&&y<gy&&vy<0){const g0=o.full?groundHit(map,px,pz):gy;const f=clamp((py-g0)/((py-g0)-(y-gy)),0,1);impact={x:px+(x-px)*f,y:gy,z:pz+(z-pz)*f,t:t-dt+dt*f,vx,vy,vz};break}
  }
  if(!impact)impact={x,y,z,t,vx,vy,vz};
  if(o.full)pushSample(S,impact.t,impact.x,impact.y,impact.z,impact.vx,impact.vy,impact.vz,o.map,0);
  return{S,impact,T:impact.t,maxAlt:maxY,range:Math.hypot(impact.x-o.from.x,impact.z-o.from.z)};
}

/* ---- missile balistico ---- */
function simBallistic(o){
  const map=o.map,f=o.from,tg=o.target,rnd=o.rnd;
  const R=Math.hypot(tg.x-f.x,tg.z-f.z),brg=Math.atan2(tg.x-f.x,-(tg.z-f.z));
  const hx=Math.sin(brg),hz=-Math.cos(brg);
  const gam=(48+clamp((R-25000)/100000,0,1)*6)*D2R;
  const vreq=Math.sqrt(R*G/Math.sin(2*gam))*1.04;
  const aim={x:tg.x+(rnd?gauss(rnd)*8:0),y:tg.y,z:tg.z+(rnd?gauss(rnd)*8:0)};
  let x=f.x,y=f.y,z=f.z,vx=0,vy=0,vz=0,t=0,burn=true,maxY=y;const dt=.02,S=[];let impact=null,px,py,pz;
  for(let i=0;t<900;i++){
    const at=atmos(y,map.wind.dT);const v=Math.hypot(vx,vy,vz);
    let ax=0,ay=-G,az=0,ph=0;
    if(burn){ph=1;
      const pt=clamp((t-4)/12,0,1);const pitch=lerp(Math.PI/2,gam,pt*pt*(3-2*pt));
      const dx=hx*Math.cos(pitch),dy=Math.sin(pitch),dz=hz*Math.cos(pitch);
      const acc=42;ax+=dx*acc;ay+=dy*acc;az+=dz*acc;
      if(t>16&&v>=vreq)burn=false;
      if(t>16){const hv=Math.hypot(vx,vz);const cur=Math.atan2(vy,hv);vx=lerp(vx,hx*Math.cos(gam)*v,.05);vz=lerp(vz,hz*Math.cos(gam)*v,.05);vy=lerp(vy,Math.sin(gam)*v,.05)}
    }else{
      const tx=aim.x-x,ty=aim.y-y,tz=aim.z-z,dist=Math.hypot(tx,ty,tz);
      if(vy<0&&dist<45000){ph=2;const k=Math.min(1,(45000-dist)/15000);let gx=tx/dist*v-vx,gy=ty/dist*v-vy,gz=tz/dist*v-vz;const gl=Math.hypot(gx,gy,gz)||1;const lim=90*k;ax+=gx/gl*Math.min(lim,gl*2);ay+=gy/gl*Math.min(lim,gl*2);az+=gz/gl*Math.min(lim,gl*2)}
    }
    const k=.5*at.rho*v*.25*(Math.PI*.45*.45)/1800;ax-=k*vx;ay-=k*vy;az-=k*vz;
    if(i%10===0)pushSample(S,t,x,y,z,vx,vy,vz,map,ph);
    px=x;py=y;pz=z;vx+=ax*dt;vy+=ay*dt;vz+=az*dt;x+=vx*dt;y+=vy*dt;z+=vz*dt;t+=dt;if(y>maxY)maxY=y;
    if(t>5&&y<6000){const gy=map.groundAt(x,z);if(y<gy){const g0=map.groundAt(px,pz);const fr=clamp((py-g0)/((py-g0)-(y-gy)),0,1);impact={x:px+(x-px)*fr,y:gy,z:pz+(z-pz)*fr,t:t-dt+dt*fr,vx,vy,vz};break}}
  }
  if(!impact)impact={x,y,z,t,vx,vy,vz};
  pushSample(S,impact.t,impact.x,impact.y,impact.z,impact.vx,impact.vy,impact.vz,map,2);
  return{S,impact,T:impact.t,maxAlt:maxY,range:R};
}

/* ---- missile da crociera e droni: volo a quota relativa con punti di rotta ---- */
function simAir(o){
  // o: map, from, route[{x,z}], target{x,y,z}, speed, agl, kind('cruise'|'drone'|'loiter'), rnd, recon
  const map=o.map,f=o.from;const pts=o.route.slice();if(o.target)pts.push({x:o.target.x,z:o.target.z});
  let x=f.x,y=f.y+2,z=f.z,t=0,wi=0;const dt=.1,S=[];
  let hd=Math.atan2(pts[0].x-x,-(pts[0].z-z));let sp=o.kind==='cruise'?60:30,vy=0,maxY=y,impact=null,term=false,termT=null;
  const vmax=o.speed,turn=(o.kind==='cruise'?4.5:7)*D2R;let pop=false;
  const pushIf=(ii,p)=>{if(ii%3===0)pushSample(S,t,x,y,z,Math.sin(hd)*sp,vy,-Math.cos(hd)*sp,map,p||0)};
  for(let i=0;t<3600;i++){
    const tgt=pts[wi];const dx=tgt.x-x,dz=tgt.z-z,dist=Math.hypot(dx,dz);
    const want=Math.atan2(dx,-dz);let dh=want-hd;while(dh>Math.PI)dh-=2*Math.PI;while(dh<-Math.PI)dh+=2*Math.PI;
    hd+=clamp(dh,-turn*dt,turn*dt);
    if(wi<pts.length-1&&dist<(o.kind==='cruise'?1500:600))wi++;
    const isLast=wi===pts.length-1;
    sp=Math.min(vmax,sp+(o.kind==='cruise'?25:8)*dt);
    // quota desiderata
    let gAhead=-1e9;for(const la of[0,400,900,1600])gAhead=Math.max(gAhead,map.groundAt(x+Math.sin(hd)*la,z-Math.cos(hd)*la));
    let want_y=gAhead+o.agl;
    let ph=0;
    if(t<3&&o.kind==='cruise'){want_y=f.y+120;ph=1}
    if(isLast&&o.target){
      if(o.kind==='cruise'){if(dist<5000&&!pop){pop=true}if(pop&&dist>1700){want_y=Math.max(want_y,o.target.y+380)}if(dist<1700){term=true}}
      else if(o.kind==='loiter'&&dist<2200){term=true}
      else if(o.kind==='drone'&&dist<200&&o.recon){impact={x,y,z,t,vx:Math.sin(hd)*sp,vy:0,vz:-Math.cos(hd)*sp,recon:true};break}
    }
    if(term){ph=2;if(termT==null)termT=t;
      const tx=o.target.x-x,ty=o.target.y-y,tz=o.target.z-z,dd=Math.hypot(tx,ty,tz);const v=sp;
      const vx=tx/dd*v,vz2=tz/dd*v,vyy=ty/dd*v;
      vy=vyy;pushIf(i,2);x+=vx*dt;y+=vyy*dt;z+=vz2*dt;t+=dt;
      const gy=map.groundAt(x,z);if(y<=gy||dd<v*dt){impact={x:o.target.x,y:Math.max(gy,o.target.y),z:o.target.z,t,vx,vy:vyy,vz:vz2};break}
      continue;
    }
    const climb=clamp((want_y-y)*.6,-45,o.kind==='cruise'?60:12);vy=lerp(vy,climb,.15);
    const vx=Math.sin(hd)*sp,vz2=-Math.cos(hd)*sp;
    pushIf(i,ph);
    x+=vx*dt;y+=vy*dt;z+=vz2*dt;t+=dt;if(y>maxY)maxY=y;
    const gy=map.groundAt(x,z);if(y<gy+3){y=gy+3}
  }
  if(!impact)impact={x,y,z,t,vx:0,vy:0,vz:0};
  pushSample(S,impact.t,impact.x,impact.y,impact.z,impact.vx,impact.vy,impact.vz,map,2);
  return{S,impact,T:impact.t,maxAlt:maxY,range:Math.hypot(impact.x-f.x,impact.z-f.z),termT};
}

/* ---- tavole di tiro e calcolatore ---- */
const RT_CACHE={};
function rangeTable(wid,munId,charge){
  const k=wid+munId+charge;if(RT_CACHE[k])return RT_CACHE[k];
  const W=WEAPONS[wid],mun=MUNITIONS[munId];
  const sim=(el)=>simProjectile({W,mun,from:{x:0,y:0,z:0},az:0,el,v0:W.v?W.v[charge-1]:0,rocket:rocketOf(munId),full:false,targetY:0}).range;
  let lo=W.el[0],hi=W.el[1];
  for(let i=0;i<22;i++){const m1=lo+(hi-lo)/3,m2=hi-(hi-lo)/3;if(sim(m1)<sim(m2))lo=m1;else hi=m2}
  const elOpt=(lo+hi)/2;const r={elOpt,max:sim(elOpt),minHigh:sim(W.el[1]),minLow:sim(W.el[0])};RT_CACHE[k]=r;return r;
}
function rocketOf(munId){return munId==='razzi'?{acc:265,burn:3.0}:munId==='razzoG'?{acc:200,burn:5.2}:null}
function weaponRange(wid,munId){
  if(RANGE_FIXED[munId])return RANGE_FIXED[munId];
  const W=WEAPONS[wid];if(W.kind==='rocket'){const t=rangeTable(wid,munId,1);return[Math.max(3000,t.minLow),t.max]}
  const lo=rangeTable(wid,munId,1),hi=rangeTable(wid,munId,5);
  return[W.high?Math.min(lo.minHigh,500):Math.max(400,lo.minLow),hi.max];
}
/* soluzione di tiro senza vento verso un punto */
function solveFire(wid,munId,from,target,high){
  const W=WEAPONS[wid],mun=MUNITIONS[munId];
  const R=Math.hypot(target.x-from.x,target.z-from.z),az=bearing(target.x-from.x,target.z-from.z);
  const useHigh=W.high||high;const rk=rocketOf(munId);
  const charges=W.v?[1,2,3,4,5]:[0];
  for(const ch of charges){
    const tb=rangeTable(wid,munId,ch||1);
    if(tb.max<R*1.02)continue;
    if(useHigh&&tb.minHigh>R)continue;
    const sim=(el)=>simProjectile({W,mun,from:{x:0,y:from.y,z:0},az:0,el,v0:W.v?W.v[ch-1]:0,rocket:rk,full:false,targetY:target.y});
    let a,b;if(useHigh){a=tb.elOpt;b=W.el[1]}else{a=W.el[0];b=tb.elOpt}
    let ra=sim(a).range,rb=sim(b).range;
    if((ra-R)*(rb-R)>0){if(useHigh)continue;else continue}
    let el=0,res=null;
    for(let i=0;i<26;i++){el=(a+b)/2;res=sim(el);const r=res.range;if((r<R)===(ra<rb)){a=el;ra=r}else{b=el;rb=r}}
    return{ok:true,az,el,ch,T:res.T,apex:res.maxAlt,R};
  }
  return{ok:false,az,R,reason:R>rangeTable(wid,munId,charges[charges.length-1]||1).max?'Fuori gittata':'Troppo vicino'};
}
