/* ===================== BATTAGLIA: regole, unità, IA ===================== */
const CALLSIGNS=['Alfa','Bravo','Charlie','Delta','Echo','Fox','Golf','Hotel','India','Juliet','Kilo','Lima'];
const DIFF={recluta:{name:'Recluta',err:340,corr:.7},veterano:{name:'Veterano',err:190,corr:.8},esperto:{name:'Esperto',err:100,corr:.9}};
const UNLOCK={fumo:2,er:3,pg:5,pen:5,vespa:12,razzoG:14};
const AMMO={fumo:3,mhe:40,he:30,er:8,pg:3,pen:6,razzi:6,razzoG:4,msb:3,mcr:4,ricog:4,vespa:4};

function sampleAtT(P,t){const S=P.S;if(t<=S[0].t)return S[0];if(t>=S[S.length-1].t)return S[S.length-1];let lo=0,hi=S.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(S[m].t<=t)lo=m;else hi=m}
  const a=S[lo],b=S[hi],f=(t-a.t)/((b.t-a.t)||1);return{t,x:lerp(a.x,b.x,f),y:lerp(a.y,b.y,f),z:lerp(a.z,b.z,f)}}
class Battle{
  constructor(cfg){
    this.cfg=cfg;this.mode=cfg.mode;this.mis=cfg.mission||null;this.misIdx=cfg.misIdx??-1;
    this.diff=DIFF[cfg.difficulty||'veterano'];
    const seed=cfg.seed??((Math.random()*1e9)|0);
    this.map=new GameMap({biome:cfg.biome,seed,weather:cfg.weather,time:cfg.time});
    this.rnd=mulberry(seed+999);
    this.units=[];this.turn=1;this.worldT=0;this.log=[];this.smokes=[];this.shots=[];this.aiMem={};this.lost=0;this.fired=0;
    this.layout();
    if(cfg.deploy)return;
    this.finalize();
  }
  finalize(){
    if(this.mode==='campaign'){const intel=this.mis.intel;for(const u of this.units)if(u.side==='enemy'&&(intel==='all'||(intel==='obj'&&u.tag==='obj')))u.known=2}
    if(this.mode==='range')for(const u of this.units)if(u.side==='enemy')u.known=2;
    if(this.mode==='skirmish'||(this.mis&&this.mis.ai===2)){for(const u of this.units)if(u.side==='player'&&(u.type==='hq'||this.rnd()<.4)){u.aiKnown=1;u.asr=3000;u.asx=u.x+(this.rnd()-.5)*3000;u.asz=u.z+(this.rnd()-.5)*3000}}
    this.map.genMacro();this.map.makeTextures();
    this.front=this.computeFront();this.ready=true;
  }
  /* schieramento scelto dal giocatore: [{type,x,z,ammo}] */
  deployPlayer(army){
    const map=this.map;
    for(const e of army){const def=UNIT_TYPES[e.type];const p=map.findSite(e.x,e.z,250,{minSep:Math.max(60,def.size*3)});map.flatten(p.x,p.z,Math.max(120,def.size*3));
      const u=this.addUnit(e.type,'player',p.x,p.z,'',{ammo:e.ammo});u.name=def.role==='launcher'||def.role==='support'?CALLSIGNS[this.callN.player++%12]:def.name}
    this.postLayout();this.finalize();
  }
  /* ---------- schieramento ---------- */
  munAllowed(m){if(this.mode!=='campaign')return true;const u=UNLOCK[m];return u==null||this.misIdx>=u||PROFILE.mun.includes(m)}
  addUnit(type,side,x,z,tag,extra){
    const def=UNIT_TYPES[type];const u={id:this.units.length,type,def,side,x,z,y:0,rot:0,hp:def.hp,maxHp:def.hp,alive:true,tag:tag||'',reload:0,ammo:{},known:side==='player'?2:0,aiKnown:0,sx:0,sz:0,sr:0,extra:extra||{},hits:0};
    // potenziamenti: quelli acquistati per il giocatore, per l'IA in battaglia libera dipendono dalla difficoltà
    const L=side==='enemy'?(this.mode==='skirmish'?({recluta:0,veterano:1,esperto:2}[this.cfg.difficulty||'veterano']||0):0):null;
    u.up=side==='player'?{pot:upgLevel(type,'pot'),int:upgLevel(type,'int'),pre:upgLevel(type,'pre')}:{pot:L,int:L,pre:L};
    u.hp=u.maxHp=Math.round(def.hp*(1+.2*u.up.int));
    if(extra&&extra.ammo){u.ammo=Object.assign({},extra.ammo);this.units.push(u);return u}
    if(def.weapon){for(const m of WEAPONS[def.weapon].mun)if(this.munAllowed(m)&&!(side==='enemy'&&MUNITIONS[m].smoke)){let n=AMMO[m]*(this.mode==='range'?50:1);
      if(side==='enemy'&&(m==='pg'||m==='razzoG'))n=Math.round(n*({recluta:0,veterano:.34,esperto:.67}[this.cfg.difficulty||'veterano']??.34));
      u.ammo[m]=n}}
    if(def.aa)u.ammo.sam=10;if(def.cram)u.ammo.dr=24;
    this.units.push(u);return u;
  }
  layout(){
    const map=this.map,r=this.rnd;
    let groups;
    if(this.mode==='campaign')groups={player:this.mis.player,enemy:this.mis.enemy};
    else if(this.mode==='range')groups=this.rangeGroups();
    else groups=this.skirmishGroups();
    const callN={player:0,enemy:0};this.x0=(r()-.5)*16000;this.centers={player:{},enemy:{}};
    for(const side of['player','enemy'])for(const g of groups[side]){
      const[type,n,depth,tag,opts={}]=g;const def=UNIT_TYPES[type];
      if(type==='ponte'){this.placeBridge(side,tag,opts);continue}
      if(type==='treno'){if(map.railIdx>=0)this.placeTrain(side,depth,tag);continue}
      const sgn=side==='player'?1:-1;
      const lat=Math.min(8000,500+depth*300);let cx=opts.x!=null?opts.x*1000:this.x0+(r()-.5)*2*lat,cz=sgn*depth*1000+(r()-.5)*1500;
      const near=opts.near&&this.centers[side][opts.near];if(near){const a=r()*6.28;cx=near.x+Math.cos(a)*3500;cz=near.z+Math.sin(a)*3500}
      const spread=opts.spread||(def.role==='launcher'?450:def.armor==='structure'||def.armor==='hard'?0:260);
      let c=map.findSite(cx,cz,2500,{minSep:spread*.6+def.size*2});this.centers[side][type]=this.centers[side][type]||c;
      for(let i=0;i<n;i++){
        const p=i===0&&spread===0?c:map.findSite(c.x+(r()-.5)*spread*2,c.z+(r()-.5)*spread*2,Math.max(200,spread),{minSep:Math.max(60,def.size*3)});
        map.flatten(p.x,p.z,Math.max(120,def.size*3));
        const u=this.addUnit(type,side,p.x,p.z,tag,opts.ammo?{ammo:opts.ammo}:{});
        if(def.role==='launcher'||def.role==='support')u.name=side==='player'?CALLSIGNS[callN.player++%12]:'K-'+(++callN.enemy);
        else u.name=def.name;
      }
    }
    this.callN=callN;
    if(!this.cfg.deploy)this.postLayout();
  }
  postLayout(){
    const map=this.map,r=this.rnd;
    // garantisce che ogni obiettivo sia raggiungibile da almeno un lanciatore
    if(this.mode!=='skirmish'){
      const L=this.units.filter(u=>u.side==='player'&&u.def.role==='launcher');
      const maxR=l=>Math.max(...Object.keys(l.ammo).filter(m=>m!=='sam'&&!MUNITIONS[m].recon).map(m=>weaponRange(l.def.weapon,m)[1]),0);
      for(const e of this.units){if(e.side!=='enemy'||e.type==='ponte'||e.type==='treno'||!L.length)continue;
        if(L.some(l=>Math.hypot(l.x-e.x,l.z-e.z)<maxR(l)*.9))continue;
        const l=L.reduce((a,b)=>maxR(b)>maxR(a)?b:a);const d=Math.hypot(l.x-e.x,l.z-e.z),want=maxR(l)*.8;
        const nx=l.x+(e.x-l.x)*want/d,nz=l.z+(e.z-l.z)*want/d;const p=map.findSite(nx,nz,800,{minSep:60});map.flatten(p.x,p.z,Math.max(120,e.def.size*3));e.x=p.x;e.z=p.z}
    }
    // l'IA deve poter raggiungere almeno un'unità del giocatore con ogni lanciatore
    if(this.mode==='skirmish'||(this.mis&&this.mis.ai)){
      const P=this.units.filter(u=>u.side==='player');
      const maxR=l=>Math.max(...Object.keys(l.ammo).filter(m=>m!=='sam'&&!MUNITIONS[m].recon).map(m=>weaponRange(l.def.weapon,m)[1]),0);
      for(const e of this.units){if(e.side!=='enemy'||e.def.role!=='launcher'||!P.length)continue;const R=maxR(e);if(!R)continue;
        let best=null,bd=1e12;for(const p of P){const d=Math.hypot(p.x-e.x,p.z-e.z);if(d<bd){bd=d;best=p}}
        if(bd<R*.85)continue;const want=R*.75;const nx=best.x+(e.x-best.x)*want/bd,nz=best.z+(e.z-best.z)*want/bd;
        const q=map.findSite(nx,nz,800,{minSep:80});map.flatten(q.x,q.z,Math.max(120,e.def.size*3));e.x=q.x;e.z=q.z}
    }
    for(const u of this.units){u.y=map.groundAt(u.x,u.z);const ex=this.units.filter(q=>q.side!==u.side);
      const tz=u.side==='player'?-15000:15000;u.rot=Math.atan2(0-u.x*.2,-(tz-u.z))}
  }
  placeBridge(side,tag,opts){
    const map=this.map;if(map.riverIdx<0)return;
    let li=opts.rail&&map.railIdx>=0?map.railIdx:map.roadIdx[0];
    const c=map.crossing(li);if(!c)return;
    const d=map.lineDir(li,c.z);const W=map.lines[map.riverIdx].w;
    const ang=Math.atan2(d.x,-d.z);const len=W/Math.max(.5,Math.abs(d.z))+50;
    const u=this.addUnit('ponte','enemy',c.x,c.z,tag,{rail:li===map.railIdx,len,ang});
    u.name=u.extra.rail?'Ponte ferroviario':'Ponte stradale';u.rot=ang;
  }
  placeTrain(side,depth,tag){
    const map=this.map;let u0=-depth*1000;const span=7000;
    // il tratto percorso dal treno non deve attraversare il fiume
    const c=map.crossing(map.railIdx);if(c&&Math.abs(c.z-u0)<span/2+1800)u0=c.z-span/2-1800;
    const u=this.addUnit('treno',side,0,0,tag,{u0,span,speed:13,phase:this.rnd()*6.28});
    u.name='Treno di rifornimento';this.updateMoving(0);
  }
  rangeGroups(){
    const W=this.cfg.weapon;const ut=Object.keys(UNIT_TYPES).find(k=>UNIT_TYPES[k].weapon===W)||'ob155';
    const mun=WEAPONS[W].mun[0];const rr=weaponRange(W,mun);const r=this.rnd;const en=[];
    const types=['camion','blindato','carro','deposito','bunker','carburante'];
    for(let i=0;i<6;i++){const d=(lerp(Math.max(rr[0]*1.3,2000),Math.min(rr[1]*.9,90000),(i+.5)/6))/1000-4;en.push([pick(r,types.slice(0,3+i%3)),i<3?3:1,Math.max(1,d),'obj',{x:(r()-.5)*24,spread:250}])}
    return{player:[[ut,1,4],['hq',1,10]],enemy:en};
  }
  skirmishGroups(){
    const s=this.cfg.size||'media',r=this.rnd;const B=BUDGET[s];
    const toG=(army,side)=>army.map(e=>{const d=AI_DEPTH[e.type]+(r()-.4)*2.5;return[e.type,1,Math.max(1.5,d),'',e.type==='sam'&&army.some(q=>q.type==='hq')&&r()<.7?{near:'hq',ammo:e.ammo}:{ammo:e.ammo,spread:1}]}).sort((a,b)=>(a[0]==='hq'?-1:0)-(b[0]==='hq'?-1:0));
    const enemy=toG(aiArmy(Math.round(B*({recluta:.85,veterano:1,esperto:1.15}[this.cfg.difficulty||'veterano']||1)),r,s),'enemy');
    enemy.push(['deposito',1,20+r()*8,''],['carburante',1,24+r()*8,'']);
    if(s!=='piccola')enemy.push(['carro',3,12+r()*6,'',{spread:400}],['camion',3,18,'',{spread:300}]);
    const player=this.cfg.deploy?[]:toG(aiArmy(B,mulberry(this.cfg.seed||7),s),'player');
    return{player,enemy};
  }
  computeFront(){return{player:{x:0,z:8000},enemy:{x:0,z:-12000}}}
  /* ---------- treni e unità mobili ---------- */
  updateMoving(t){
    for(const u of this.units){if(u.type!=='treno')continue;const e=u.extra;const map=this.map;
      const s=Math.sin(t*e.speed/e.span+e.phase);const uz=e.u0+s*e.span*.5;
      const dirSign=Math.cos(t*e.speed/e.span+e.phase)>=0?1:-1;
      e.cars=[];let along=uz;
      for(let i=0;i<9;i++){const len=i===0?17:13;const p=map.linePoint(map.railIdx,along);const d=map.lineDir(map.railIdx,along);
        e.cars.push({x:p.x,z:p.z,y:map.water!=null?Math.max(map.heightAt(p.x,p.z),map.water+.6):map.heightAt(p.x,p.z),ang:Math.atan2(d.x*dirSign,-d.z*dirSign)});along-=dirSign*(len+1)}
      u.x=e.cars[4].x;u.z=e.cars[4].z;u.y=e.cars[4].y;u.vel=dirSign*e.speed*Math.cos(t*e.speed/e.span+e.phase);
    }
  }
  posAt(u,dt){if(u.type!=='treno')return{x:u.x,z:u.z,y:u.y};const sv=this.worldT;this.updateMoving(sv+dt);const p={x:u.extra.cars[0].x,z:u.extra.cars[0].z,y:u.extra.cars[0].y};const p4={x:u.x,z:u.z,y:u.y};this.updateMoving(sv);return p4}
  unitDist(u,x,z){
    if(u.type==='treno'){let m=1e9;for(const c of u.extra.cars)m=Math.min(m,Math.hypot(c.x-x,c.z-z)-3);return Math.max(0,m)}
    if(u.type==='ponte'){const a=u.extra.ang,dx=x-u.x,dz=z-u.z;const al=dx*Math.sin(a)-dz*Math.cos(a),cr=dx*Math.cos(a)+dz*Math.sin(a);
      return Math.max(0,Math.hypot(Math.max(0,Math.abs(al)-u.extra.len/2),Math.max(0,Math.abs(cr)-5)))}
    return Math.max(0,Math.hypot(u.x-x,u.z-z)-u.def.size*.35);
  }
  /* ---------- liste ---------- */
  launchers(side){return this.units.filter(u=>u.side===side&&u.alive&&u.def.role==='launcher')}
  alive(side){return this.units.filter(u=>u.side===side&&u.alive)}
  hasAmmo(u){return Object.entries(u.ammo).some(([k,v])=>k!=='sam'&&k!=='dr'&&!MUNITIONS[k].smoke&&v>0)}
  /* ---------- tiro ---------- */
  muzzleOf(u){return{x:u.x,y:u.y+(u.def.role==='launcher'?2.5:2),z:u.z}}
  makeShot(side,u,munId,aim,opts={}){
    // aim: {kind:'gun',az,el,ch} | {kind:'point',x,z,y,route:[]}
    const W=WEAPONS[u.def.weapon],mun=MUNITIONS[munId],map=this.map;const rnd=mulberry((this.rnd()*1e9)|0);
    const from=this.muzzleOf(u);const shot={side,unit:u,munId,mun,W,kind:W.kind,aim,paths:[],impacts:[],t0:this.worldT,from};
    // tiro verso una zona coperta da una cortina fumogena: meno preciso
    const ap=opts.aimPt||(aim.kind==='point'?aim:null);const smk=ap&&this.smokeAt(ap.x,ap.z)?2.2:1;
    if(W.kind==='shell'||W.kind==='rocket'){
      const n=mun.salvo||Math.max(1,Math.min(aim.rounds||1,3));const tgt=aim.target||null;
      for(let i=0;i<n;i++){
        const p=simProjectile({map,W,mun,from,az:aim.az,el:aim.el,v0:W.v?W.v[aim.ch-1]:0,rocket:rocketOf(munId),full:true,rnd,guided:mun.guided,target:tgt,cdMul:1,dispMul:(1-.15*((u.up&&u.up.pre)||0))*smk});
        p.delay=i*(mun.salvo?.45:1.6);shot.paths.push(p)}
    }else if(W.kind==='ballistic'){shot.paths.push(simBallistic({map,from,target:{x:aim.x,y:aim.y,z:aim.z},rnd}))}
    else if(W.kind==='cruise'){shot.paths.push(simAir({map,from,route:aim.route||[],target:{x:aim.x,y:aim.y,z:aim.z},speed:245,agl:60,kind:'cruise',rnd}))}
    else if(W.kind==='drone'){
      if(mun.recon)shot.paths.push(simAir({map,from,route:aim.route||[],target:{x:aim.x,y:aim.y+700,z:aim.z},speed:85,agl:750,kind:'drone',recon:true,rnd}));
      else shot.paths.push(simAir({map,from,route:aim.route||[],target:{x:aim.x,y:aim.y,z:aim.z},speed:70,agl:380,kind:'loiter',rnd}));
    }
    this.checkIntercept(shot,opts.manualDefense);
    if(!(shot.mun.manual&&side==='player'))this.checkCram(shot,opts.manualDR);
    return shot;
  }
  /* difesa aerea dell'avversario */
  checkIntercept(shot,manual,only){
    if(!shot.mun.intercept)return;const map=this.map;
    const sams=only?only.filter(u=>u.alive&&u.ammo.sam>0):manual?[]:this.units.filter(u=>u.side!==shot.side&&u.alive&&u.def.aa&&u.ammo.sam>0);
    const P=shot.paths[0];let best=null;
    for(const s of sams){
      let exp=0,first=null;
      for(let i=1;i<P.S.length;i++){const p=P.S[i];const dt=p.t-P.S[i-1].t;const d=Math.hypot(p.x-s.x,p.z-s.z);
        if(d>s.def.aa.r||p.y>s.def.aa.alt+s.y)continue;
        // mascheramento del terreno
        let masked=false;const agl=p.y-map.groundAt(p.x,p.z);
        if(agl<600){for(const f of[.25,.5,.75]){const x=lerp(s.x,p.x,f),z=lerp(s.z,p.z,f),y=lerp(s.y+8,p.y,f);if(map.groundAt(x,z)>y){masked=true;break}}}
        if(masked)continue;
        exp+=dt;if(exp>5&&!first){first=p;break}
      }
      if(first){const agl=first.y-map.groundAt(first.x,first.z);let pk=shot.mun.intercept*(shot.kind==='cruise'&&agl<120?.75:1);
        s.ammo.sam--;
        const hit=this.rnd()<pk;
        if(!best||first.t<best.t)best={t:first.t+(hit?3:0),sam:s,hit,p:first};
        // la batteria si rivela sparando
        if(shot.side==='player'&&s.known<2){s.known=Math.max(s.known,1);s.sx=s.x+(this.rnd()-.5)*1500;s.sz=s.z+(this.rnd()-.5)*1500;s.sr=1500}
        if(hit)break;
      }
    }
    if(best){shot.engaged=best;if(best.hit){
      const S=P.S;let k=S.findIndex(q=>q.t>=best.t);if(k<0)k=S.length-1;const q=S[k];
      P.S=S.slice(0,k+1);P.impact={x:q.x,y:q.y,z:q.z,t:q.t,vx:q.vx,vy:q.vy,vz:q.vz,air:true};P.T=q.t;shot.intercepted=best}}
  }
  /* difesa ravvicinata: automatica, corto raggio, a raffiche; agisce sulla fase finale di ogni proietto */
  cramPk(shot){const m=shot.munId,k=shot.kind;if(shot.mun.smoke)return 0;
    if(k==='shell')return m==='mhe'?.3:(m==='pen'||m==='pg')?.2:.25;if(k==='rocket')return .33;if(k==='drone')return shot.mun.recon?.5:.55;if(k==='cruise')return .35;if(k==='ballistic')return .06;return 0}
  checkCram(shot,exclude){const pk=this.cramPk(shot);if(!pk)return;
    const drs=this.units.filter(u=>u.side!==shot.side&&u.alive&&u.def.cram&&u.ammo.dr>0&&!(exclude&&exclude.includes(u)));if(!drs.length)return;const used=new Map();
    for(const P of shot.paths){
      for(const u of drs){if(u.ammo.dr<=0||(used.get(u)||0)>=3)continue;const R=u.def.cram.r,A=u.def.cram.alt;
        // ingaggio nella fase finale: proietto in discesa, vicino e sotto i 1800 m sopra la batteria
        let tin=null;for(let i=1;i<P.S.length;i++){const p=P.S[i];if(Math.hypot(p.x-u.x,p.z-u.z)<R&&p.y-u.y<Math.min(A,1800)&&p.vy<=1&&!this.masked(u,p)){tin=p.t;break}}
        if(tin==null)continue;const te=Math.min(tin+1.2,P.T-.5);if(te<tin)continue;
        u.ammo.dr--;used.set(u,(used.get(u)||0)+1);const hit=this.rnd()<pk;
        (P.cram=P.cram||[]).push({u,t:te,hit});
        if(shot.side==='player'&&u.known<2){u.known=Math.max(u.known,1);u.sx=u.x+(this.rnd()-.5)*800;u.sz=u.z+(this.rnd()-.5)*800;u.sr=800}
        if(hit){const S=P.S;let k=S.findIndex(q=>q.t>=te);if(k<0)k=S.length-1;const q=S[k];P.S=S.slice(0,k+1);P.impact={x:q.x,y:q.y,z:q.z,t:q.t,vx:q.vx,vy:q.vy,vz:q.vz,air:true};P.T=q.t;P.cramHit=true;break}
      }
    }
    shot.cramN=shot.paths.filter(p=>p.cramHit).length;
  }
  /* finestre di tiro della difesa ravvicinata comandata dal giocatore: una per proietto e batteria */
  cramWindows(shot,drs){const out=[];if(!this.cramPk(shot))return out;
    shot.paths.forEach((P,pi)=>{for(const u of drs){if(!u.alive||!(u.ammo.dr>0))continue;const R=u.def.cram.r,A=Math.min(u.def.cram.alt,1800);let t0=null,t1=null;
      for(let i=1;i<P.S.length;i++){const p=P.S[i];const ok=Math.hypot(p.x-u.x,p.z-u.z)<R&&p.y-u.y<A&&p.vy<=1&&!this.masked(u,p);if(ok){if(t0==null)t0=p.t;t1=p.t}else if(t0!=null)break}
      if(t0==null)continue;t1=Math.min(t1,P.T-.4);t0=Math.max(t0,t1-3.6);if(t1-t0<1.2)continue;const d=P.delay||0;out.push({kind:'dr',dr:u,pi,t0:t0+d,t1:t1+d,used:0})}});
    return out}
  /* raffica manuale: la probabilità dipende dal tempismo */
  manualCram(shot,pi,u,tPath,q){const P=shot.paths[pi];u.ammo.dr--;const te=Math.min(tPath+1,P.T-.25);
    const pk=Math.min(.75,this.cramPk(shot)*(.6+.75*q));const hit=this.rnd()<pk;const e={u,t:te,hit,manual:true,pk};(P.cram=P.cram||[]).push(e);
    if(hit){const S=P.S;let k=S.findIndex(q2=>q2.t>=te);if(k<0)k=S.length-1;const q2=S[k];P.S=S.slice(0,k+1);P.impact={x:q2.x,y:q2.y,z:q2.z,t:q2.t,vx:q2.vx,vy:q2.vy,vz:q2.vz,air:true};P.T=q2.t;P.cramHit=true;shot.cramN=(shot.cramN||0)+1}
    return e}
  /* finestre di ingaggio delle difese aeree del lato bersagliato (per l'intercettazione manuale) */
  samWindows(shot){
    if(!shot.mun.intercept)return[];const map=this.map,P=shot.paths[0],out=[];
    for(const s of this.units){if(s.side===shot.side||!s.alive||!s.def.aa||!(s.ammo.sam>0))continue;
      let t0=null,t1=null;
      for(let i=1;i<P.S.length;i++){const p=P.S[i];const ok=Math.hypot(p.x-s.x,p.z-s.z)<s.def.aa.r&&p.y<s.def.aa.alt+s.y&&!this.masked(s,p);
        if(ok){if(t0==null)t0=p.t;t1=p.t}else if(t0!=null&&p.t-t1>4)break}
      if(t0!=null&&t1-t0>3)out.push({sam:s,t0:Math.max(t0,t1-7),t1})}
    return out.sort((a,b)=>a.t0-b.t0);
  }
  masked(s,p){const map=this.map;if(p.y-map.groundAt(p.x,p.z)>600)return false;for(const f of[.25,.5,.75]){const x=lerp(s.x,p.x,f),z=lerp(s.z,p.z,f),y=lerp(s.y+8,p.y,f);if(map.groundAt(x,z)>y)return true}return false}
  /* lancio manuale di un intercettore: la probabilità dipende dal tempismo nella finestra */
  manualIntercept(shot,sam,tNow,quality){
    const P=shot.paths[0];sam.ammo.sam--;
    let fly=3;for(let k=0;k<3;k++){const q=sampleAtT(P,tNow+fly);fly=Math.max(2.5,Math.hypot(q.x-sam.x,q.y-sam.y,q.z-sam.z)/1100)}
    const tHit=Math.min(tNow+fly,P.T-.2);let pk=shot.mun.intercept*(.55+.6*quality);if(shot.kind==='cruise'&&sampleAtT(P,tHit).y-this.map.groundAt(sampleAtT(P,tHit).x,sampleAtT(P,tHit).z)<120)pk*=.8;
    const hit=this.rnd()<Math.min(.93,pk);
    const e={sam,hit,t:tHit,p:sampleAtT(P,tHit-3),pk};shot.engaged=e;
    if(hit){const S=P.S;let k=S.findIndex(q=>q.t>=tHit);if(k<0)k=S.length-1;const q=S[k];P.S=S.slice(0,k+1);P.impact={x:q.x,y:q.y,z:q.z,t:q.t,vx:q.vx,vy:q.vy,vz:q.vz,air:true};P.T=q.t;shot.intercepted=e}
    return e;
  }
  /* ---------- effetti dell'impatto ---------- */
  /* i proietti d'artiglieria crescono di effetto con il calibro (riferimento 155 mm) */
  calF(shot){return shot.W&&shot.W.cal&&shot.W.kind==='shell'&&shot.munId!=='mhe'?shot.W.cal/155:1}
  smokeAt(x,z){return this.smokes.some(s=>s.until>=this.turn&&Math.hypot(s.x-x,s.z-z)<s.R)}
  addSmoke(x,z,R){const s={x,z,R,until:this.turn+2};this.smokes.push(s);return s}
  applyImpact(shot,path){
    const imp=path.impact,res=[];const mun=shot.mun;
    if(imp.air||mun.recon)return res;
    if(mun.smoke){this.addSmoke(imp.x,imp.z,mun.smoke);return res}
    const inWater=this.map.isWater(imp.x,imp.z);
    for(const u of this.units){if(!u.alive)continue;const d=this.unitDist(u,imp.x,imp.z);const R=mun.radius;if(d>R*4+15)continue;
      let f=1/(1+Math.pow(d/R,3));if(d<u.def.size*.4)f=1.3;
      let dmg=mun.power*this.calF(shot)*(mun.mult[u.def.armor]??.5)*f*(1+.12*((shot.unit.up&&shot.unit.up.pot)||0));if(inWater&&u.type!=='ponte')dmg*=.4;
      if(dmg<2)continue;u.hp-=dmg;u.hits++;
      const killed=u.hp<=0;if(killed){u.alive=false;u.hp=0;if(u.side==='player')this.lost++}
      res.push({u,dmg,killed,d});
    }
    return res;
  }
  /* rilevamento del tiratore da parte dell'avversario */
  detectShooter(shot){
    const u=shot.unit;const opp=shot.side==='player'?'enemy':'player';
    const radar=this.units.some(r=>r.side===opp&&r.alive&&r.def.radar&&Math.hypot(r.x-u.x,r.z-u.z)<r.def.radar);
    const set=(lvl,rad)=>{if(shot.side==='player'){if(u.aiKnown>=2)return;if(lvl===2)u.aiKnown=2;else if(u.aiKnown<1||rad<u.sr){u.aiKnown=1;u.asx=u.x+(this.rnd()-.5)*rad;u.asz=u.z+(this.rnd()-.5)*rad;u.asr=rad}}
      else{if(u.known>=2)return;if(lvl===2)u.known=2;else{u.known=1;u.sx=u.x+(this.rnd()-.5)*rad;u.sz=u.z+(this.rnd()-.5)*rad;u.sr=rad}}};
    if(radar)set(2,0);else if(shot.kind==='shell'||shot.kind==='rocket')set(1,1400);else set(1,3500);
    return radar;
  }
  recon(shot,path){
    const found=[];const opp=shot.side==='player'?'enemy':'player';const R=shot.mun.recon;
    for(const u of this.units){if(u.side!==opp||!u.alive)continue;
      if(this.smokeAt(u.x,u.z))continue;
      for(let i=0;i<path.S.length;i+=3){const p=path.S[i];if(Math.hypot(p.x-u.x,p.z-u.z)<R){
        if(shot.side==='player'){if(u.known<2){u.known=2;found.push(u)}}else{if(u.aiKnown<2){u.aiKnown=2;found.push(u)}}break}}}
    return found;
  }
  relocate(u){
    const p=this.map.findSite(u.x+(this.rnd()-.5)*5000,u.z+(this.rnd()-.5)*3000,1500,{minSep:200});
    this.map.flatten(p.x,p.z,120);u.x=p.x;u.z=p.z;u.y=this.map.groundAt(p.x,p.z);
    if(u.side==='player'){if(u.aiKnown){u.aiKnown=1;u.asx=u.x+(this.rnd()-.5)*5000;u.asz=u.z+(this.rnd()-.5)*5000;u.asr=4000}}
    else if(u.known){u.known=1;u.sx=u.x+(this.rnd()-.5)*5000;u.sz=u.z+(this.rnd()-.5)*5000;u.sr=4000}
  }
  /* ---------- turni e vittoria ---------- */
  startSideTurn(side){for(const u of this.units)if(u.side===side&&u.reload>0)u.reload--}
  status(){
    if(this.mode==='range')return null;
    const en=this.units.filter(u=>u.side==='enemy');const pl=this.units.filter(u=>u.side==='player');
    const objs=en.filter(u=>u.tag==='obj');
    const win=(this.mis&&this.mis.win)||(objs.length?'obj':'army');
    if(win==='obj'&&objs.length&&objs.every(u=>!u.alive))return'win';
    if(win==='army'){const L=en.filter(u=>u.def.role==='launcher');const hq=en.find(u=>u.type==='hq');if((L.length&&L.every(u=>!u.alive))||(hq&&!hq.alive))return'win'}
    const pL=pl.filter(u=>u.def.role==='launcher'&&u.alive);
    if(!pL.length)return'lose';
    const phq=pl.find(u=>u.type==='hq');if(phq&&!phq.alive)return'lose';
    if(!pL.some(u=>this.hasAmmo(u)))return'lose';
    const max=this.mis?this.mis.max:60;if(this.turn>max)return'lose';
    return null;
  }
  objectives(){const en=this.units.filter(u=>u.side==='enemy');const objs=en.filter(u=>u.tag==='obj');
    if(objs.length)return{done:objs.filter(u=>!u.alive).length,total:objs.length,label:'Obiettivi'};
    const L=en.filter(u=>u.def.role==='launcher');return{done:L.filter(u=>!u.alive).length,total:L.length,label:'Lanciatori nemici'}}
  stars(){const m=this.mis;if(!m)return 1;let s=1;if(this.turn<=m.par)s++;if(this.turn<=m.par&&this.lost===0)s++;return s}

  /* ---------- intelligenza artificiale ---------- */
  aiDecide(){
    const L=this.launchers('enemy').filter(u=>u.reload===0&&this.hasAmmo(u));
    if(!L.length||!this.mis&&this.mode==='range')return null;
    if(this.mis&&!this.mis.ai)return null;
    const tg=this.units.filter(u=>u.side==='player'&&u.alive&&u.aiKnown>0);
    const opts=[];
    for(const l of L){const W=WEAPONS[l.def.weapon];
      for(const m of Object.keys(l.ammo)){if(!l.ammo[m]||m==='sam'||m==='dr'||MUNITIONS[m].smoke)continue;const mun=MUNITIONS[m];
        if(mun.recon){const k=tg.filter(t=>t.aiKnown===2).length;if(k<2)opts.push({l,m,t:null,score:(k===0?220:60)+this.rnd()*30});continue}
        const rr=weaponRange(l.def.weapon,m);
        for(const t of tg){const px=t.aiKnown===2?t.x:t.asx,pz=t.aiKnown===2?t.z:t.asz;const d=Math.hypot(px-l.x,pz-l.z);if(d<rr[0]||d>rr[1]*.97)continue;
          let sc=t.def.value*(t.aiKnown===2?1:(mun.salvo?.4:.22))*(mun.mult[t.def.armor]??.5)*(mun.power/100)**.5;
          if(t.def.role==='launcher')sc*=1.4;if(t.def.aa&&mun.intercept)sc*=.3;if(mun.guided&&t.aiKnown===2)sc*=1.6;if(mun.intercept)sc*=.8;
          if(m==='msb'||m==='mcr')sc*=(t.def.value>=150?1.2:.4);
          opts.push({l,m,t,score:sc*(.75+this.rnd()*.5)})}}}
    if(!opts.length){
      const harass=L.find(l=>l.def.weapon!=='droni'&&!WEAPONS[l.def.weapon].kind.match(/ballistic|cruise/));
      if(harass&&this.rnd()<.5){const m=Object.keys(harass.ammo).find(k=>harass.ammo[k]>0&&k!=='sam'&&k!=='dr'&&!MUNITIONS[k].smoke);if(!m)return null;
        const rr=weaponRange(harass.def.weapon,m);const a=this.rnd()*Math.PI*.6+Math.PI*.2;const d=Math.min(rr[1]*.8,lerp(rr[0],rr[1],.6));
        return this.aiAim(harass,m,null,{x:harass.x+Math.cos(a)*d*.3,z:harass.z+Math.sin(a)*d})}
      return null}
    opts.sort((a,b)=>b.score-a.score);const o=opts[0];
    if(MUNITIONS[o.m].recon){const pl=this.units.filter(u=>u.side==='player'&&u.alive);const c=pl.reduce((a,u)=>({x:a.x+u.x/pl.length,z:a.z+u.z/pl.length}),{x:0,z:0});
      return{unit:o.l,munId:o.m,aim:{kind:'point',x:c.x+(this.rnd()-.5)*8000,z:c.z+(this.rnd()-.5)*4000,y:this.map.groundAt(c.x,c.z),route:[]},target:null}}
    const t=o.t;return this.aiAim(o.l,o.m,t,t.aiKnown===2?{x:t.x,z:t.z}:{x:t.asx+(this.rnd()-.5)*t.asr,z:t.asz+(this.rnd()-.5)*t.asr});
  }
  aiAim(l,m,t,p){
    const mun=MUNITIONS[m],W=WEAPONS[l.def.weapon];const key=t?t.id:'area';
    const mem=this.aiMem[key]||(this.aiMem[key]={n:0,cx:0,cz:0});
    const err=this.diff.err*(mun.guided?.12:1)*Math.pow(.62,mem.n);
    const ax=p.x+mem.cx+gauss(this.rnd)*err*.6,az=p.z+mem.cz+gauss(this.rnd)*err*.6;const y=this.map.groundAt(ax,az);
    if(W.kind==='shell'||W.kind==='rocket'){
      let sol=solveFire(l.def.weapon,m,this.muzzleOf(l),{x:ax,y,z:az},false);
      // se una cresta blocca il tiro teso, prova il tiro curvo
      if(sol.ok&&W.kind==='shell'&&this.trajBlocked(l,m,sol,y)){const s2=solveFire(l.def.weapon,m,this.muzzleOf(l),{x:ax,y,z:az},true);if(s2.ok)sol=s2}
      if(!sol.ok)return null;
      const rounds=W.kind==='shell'&&!mun.guided&&mem.n>=2&&this.cfg.difficulty!=='recluta'&&l.ammo[m]>=3&&t?3:1;
      return{unit:l,munId:m,aim:{kind:'gun',az:sol.az,el:sol.el,ch:sol.ch,rounds,target:mun.guided?{x:ax,y,z:az}:null},target:t,aimPt:{x:p.x,z:p.z},memKey:key};
    }
    return{unit:l,munId:m,aim:{kind:'point',x:ax,y,z:az,route:[]},target:t,aimPt:{x:p.x,z:p.z},memKey:key};
  }
  trajBlocked(l,m,sol,ty){const W=WEAPONS[l.def.weapon];const from=this.muzzleOf(l);
    const tr=simProjectile({W,mun:MUNITIONS[m],from,az:sol.az,el:sol.el,v0:W.v?W.v[sol.ch-1]:0,rocket:rocketOf(m),full:false,trace:true,targetY:ty}).S;
    const n=tr.length;for(let i=Math.floor(n*.05);i<n*.95;i++){const p=tr[i];if(this.map.groundAt(p.x,p.z)>p.y+5)return true}return false}
  aiLearn(dec,impact){if(!dec||!dec.memKey||!impact)return;const mem=this.aiMem[dec.memKey];mem.n++;
    const ex=impact.x-dec.aimPt.x,ez=impact.z-dec.aimPt.z;mem.cx-=ex*this.diff.corr;mem.cz-=ez*this.diff.corr}
}
