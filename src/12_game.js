/* ===================== CONTROLLER DI GIOCO ===================== */
const canvas=$('c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const camera=new THREE.PerspectiveCamera(60,1,.1,3e6);
const SET={q:store.get('q','media'),cin:store.get('cin',true),speed:store.get('speed',4)};
let Q=QUALITY[SET.q];
let composer=null,bloom=null,camPass=null;
/* filtro "videocamera": tonemapping filmico, nitidezza, curva di contrasto, viraggio leggero
   e grana fine. Rende l'immagine meno "computer grafica". */
const CamShader={uniforms:{tDiffuse:{value:null},uRes:{value:new THREE.Vector2(1,1)},uExpo:{value:1},uTime:{value:0},uGrain:{value:.02},uSharp:{value:.22},uCA:{value:1},uFlash:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 uRes;uniform float uExpo,uTime,uGrain,uSharp,uCA,uFlash;varying vec2 vUv;
vec3 RRT(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
vec3 ACES(vec3 c){const mat3 I=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
 const mat3 O=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
 c*=uExpo/.6;c=I*c;c=RRT(c);c=O*c;return clamp(c,0.,1.);}
vec3 SRGB(vec3 v){return mix(pow(v,vec3(.41666))*1.055-vec3(.055),v*12.92,vec3(lessThanEqual(v,vec3(.0031308))));}
vec3 T(vec2 uv){vec3 x=texture2D(tDiffuse,uv).rgb;if(!(x.r+x.g+x.b<1e5))x=vec3(0.);return SRGB(ACES(clamp(x,0.,64.)));}
float h12(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
void main(){
  vec2 px=1./uRes; vec2 d=vUv-.5; float r2=dot(d,d);
  vec3 c=T(vUv);
  // nitidezza (maschera di contrasto a croce)
  vec3 nb=T(vUv+vec2(px.x,0.))+T(vUv-vec2(px.x,0.))+T(vUv+vec2(0.,px.y))+T(vUv-vec2(0.,px.y));
  c=clamp(c+(c*4.-nb)*uSharp*.25,0.,1.);
  // curva a S morbida e saturazione "naturale" (vibranza)
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(c,c*c*(3.-2.*c),.14);
  float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  c=mix(vec3(l),c,1.+.06*(1.-sat));
  // viraggio: ombre leggermente fredde, luci calde
  c+=vec3(-.012,.0,.016)*(1.-smoothstep(.0,.45,l))+vec3(.014,.006,-.014)*smoothstep(.55,1.,l);
  // grana fine, più visibile nei mezzitoni
  float g=h12(gl_FragCoord.xy+fract(uTime*7.31)*917.)-.5;
  c+=g*uGrain*(.4+2.4*l*(1.-l));
  c+=uFlash;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`};
function setupPost(scene){
  composer=null;camPass=null;if(!Q.post)return;
  try{const pr=Math.min(devicePixelRatio||1,Q.pr);
    composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(innerWidth*pr,innerHeight*pr,{type:THREE.HalfFloatType,samples:4}));composer.addPass(new RenderPass(scene,camera));
    if(Q.bloom){bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.28,.5,.97);
      // filtro di sicurezza: un solo pixel non valido (NaN/infinito) nel bloom si allargherebbe a tutto il fotogramma rendendolo nero
      const hp=bloom.materialHighPassFilter;hp.fragmentShader=hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv ); if(!(texel.r+texel.g+texel.b<1e5)) texel=vec4(0.); texel.rgb=clamp(texel.rgb,0.,32.);');hp.needsUpdate=true;
      composer.addPass(bloom)}
    camPass=new ShaderPass(CamShader);camPass.uniforms.uGrain.value=Q.bloom?.013:.01;camPass.uniforms.uSharp.value=Q.bloom?.24:.18;composer.addPass(camPass);resize()}catch(e){console.warn('post',e);composer=null;camPass=null}
}
let B=null,WD=null,TM=null;
const S={state:'boot',sel:null,play:null,impacts:[],viewOff:0,orbit:{ang:.6,dist:120,h:45,focus:new THREE.Vector3(),tDist:120,tH:45},camPos:new THREE.Vector3(0,500,0),camLook:new THREE.Vector3(),misIdx:-1,cfg:null,lastDec:null};
const PROG=store.get('prog',{});

function resize(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,Q.pr));renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<.75?64:48;applyView();
  if(composer){const pr=Math.min(devicePixelRatio||1,Q.pr);composer.setPixelRatio(pr);composer.setSize(w,h);if(camPass)camPass.uniforms.uRes.value.set(w*pr,h*pr)}
  if(TM&&S.state==='plan'){TM.resize();drawMap()}if(!$('hud').hidden)sizeCharts()}
function applyView(){const w=innerWidth,h=innerHeight;if(S.viewOff)camera.setViewOffset(w,h,0,h*S.viewOff,w,h);else camera.clearViewOffset();camera.updateProjectionMatrix()}
function setViewOff(v){if(S.viewOff!==v){S.viewOff=v;applyView()}}
addEventListener('resize',resize);

/* ---------- avvio partita ---------- */
function loading(txt){$('loading').hidden=false;$('loadTxt').textContent=txt}
function startBattle(cfg){
  audioInit();S.cfg=cfg;hideScr();loading('Generazione del teatro operativo…');
  setTimeout(()=>{
    try{
      if(WD){WD.dispose();WD=null}
      B=new Battle(cfg);
      if(cfg.deploy&&!B.ready){$('loading').hidden=true;openDeploy();return}
      launchView();
    }catch(e){console.error(e);$('loading').hidden=true;show('scrMenu');toast('Errore nella generazione: '+e.message,4000)}
  },40);
}
function launchView(){
  const cfg=S.cfg;loading('Costruzione del terreno e delle unità…');
  setTimeout(()=>{
    try{
      WD=new World(B,Q,renderer);setupPost(WD.scene);
      TM=new TacMap($('tmap'),B);TM.onTap=onMapTap;TM.onChange=drawMap;
      S.impacts=[];S.smokeFx=[];S.kills0=B.units.filter(u=>u.side==='enemy').length;S.sel={unit:null,mun:null,tgt:null,pt:null,route:[],wp:false,high:false,rounds:1,daz:0,del:0,corr:{x:0,z:0,n:0},sol:null};S.corrs={};
      $('loading').hidden=true;
      const first=B.launchers('player')[0];S.orbit.focus.set(first.x,first.y,first.z);S.camPos.set(first.x+300,first.y+200,first.z+300);
      toPlan();
      const t=cfg.mode==='campaign'?cfg.mission.title:cfg.mode==='range'?'Poligono di tiro':'Battaglia';
      banner(t,`${B.map.B.name} · ${B.map.W.name} · ${B.map.T.name}`,2600);
    }catch(e){console.error(e);$('loading').hidden=true;show('scrMenu');toast('Errore nella generazione: '+e.message,4000)}
  },30);
}

/* ---------- pianificazione ---------- */
function toPlan(){
  S.state='plan';hideScr();['hud','fctl','bda','fpv','tgt'].forEach(id=>$(id).hidden=true);$('bUI').hidden=false;$('fogov').style.opacity=0;
  B.startSideTurn('player');
  const L=B.launchers('player');
  if(!S.sel.unit||!S.sel.unit.alive)S.sel.unit=L.find(u=>u.reload===0&&B.hasAmmo(u))||L[0];
  if(S.sel.unit){const m=S.sel.mun;if(!m||!S.sel.unit.ammo[m])S.sel.mun=Object.keys(S.sel.unit.ammo).find(k=>S.sel.unit.ammo[k]>0)}
  if(S.sel.tgt&&!S.sel.tgt.alive){S.sel.tgt=null;S.sel.pt=null;S.sel.corr={x:0,z:0,n:0}}
  setViewOff(.3);
  setTimeout(()=>{TM.resize();if(!S.mapFitted){fitMap();S.mapFitted=true}renderUnits();computeSolution();updatePlanUI()},0);
}
function fitMap(){const pts=B.units.filter(u=>u.side==='player'||u.known>0).map(u=>u.known===1&&u.side==='enemy'?{x:u.sx,z:u.sz}:u);
  if(pts.length<3)pts.push({x:0,z:-15000});TM.fit(pts);drawMap()}
function renderUnits(){
  const st=$('uStrip');const P=B.units.filter(u=>u.side==='player');
  for(const u of P)if((u.def.aa||u.def.cram)&&!u.aaMode)u.aaMode='man';
  st.innerHTML=P.map(u=>{const L=u.def.role==='launcher';const s=!u.alive?'Distrutto':!L?(u.hp<u.maxHp?Math.round(u.hp/u.maxHp*100)+'%':'Operativo'):u.reload>0?`Ricarica ${u.reload}`:B.hasAmmo(u)?'Pronto':'Senza munizioni';
    const AA=!!u.def.aa||!!u.def.cram;
    return`<button class="uc${S.sel.unit===u?' on':''}${!u.alive?' dead':''}${!L&&!AA?' sup':''}${AA?' aa':''}${u.reload>0?' rel':''}" data-id="${u.id}" ${(!L&&!AA)||!u.alive?'disabled':''}><b>${u.def.code}</b><span>${u.name}</span><small>${s}</small></button>`}).join('');
  st.querySelectorAll('.uc').forEach(b=>b.onclick=()=>{sfxClick();const u=B.units[+b.dataset.id];S.sel.unit=u;const m=Object.keys(u.ammo).find(k=>u.ammo[k]>0&&k!=='sam'&&k!=='dr');S.sel.mun=m;S.sel.route=[];S.sel.daz=S.sel.del=0;renderUnits();computeSolution();updatePlanUI()});
  const u=S.sel.unit;const mr=$('mRow');
  if(!u){mr.innerHTML='';return}
  if(u.def.aa){mr.innerHTML=`<button class="mc${u.aaMode!=='auto'?' on':''}" data-aa="man"><b>MAN</b><span>Comando manuale</span><i class="num">${u.ammo.sam}</i></button><button class="mc${u.aaMode==='auto'?' on':''}" data-aa="auto"><b>AUTO</b><span>Ingaggio automatico</span><i class="num">${u.ammo.sam}</i></button>`;
    mr.querySelectorAll('.mc').forEach(b=>b.onclick=()=>{sfxClick();u.aaMode=b.dataset.aa;renderUnits();updatePlanUI()});return}
  if(u.def.cram){mr.innerHTML=`<button class="mc${u.aaMode!=='auto'?' on':''}" data-aa="man"><b>MAN</b><span>Fuoco comandato</span><i class="num">${u.ammo.dr}</i></button><button class="mc${u.aaMode==='auto'?' on':''}" data-aa="auto"><b>AUTO</b><span>Fuoco automatico</span><i class="num">${u.ammo.dr}</i></button>`;
    mr.querySelectorAll('.mc').forEach(b=>b.onclick=()=>{sfxClick();u.aaMode=b.dataset.aa;renderUnits();updatePlanUI()});return}
  mr.innerHTML=Object.keys(u.ammo).filter(k=>k!=='sam'&&k!=='dr').map(k=>{const M=MUNITIONS[k];return`<button class="mc${S.sel.mun===k?' on':''}" data-m="${k}" ${u.ammo[k]?'':'disabled'}><b>${M.short}</b><span>${M.name}</span><i class="num">${u.ammo[k]}</i></button>`}).join('');
  mr.querySelectorAll('.mc').forEach(b=>b.onclick=()=>{sfxClick();S.sel.mun=b.dataset.m;S.sel.route=[];renderUnits();computeSolution();updatePlanUI()});
}
function targetPoint(){
  const s=S.sel;if(s.tgt){const t=s.tgt;if(t.side==='enemy'&&t.known===1)return{x:t.sx,z:t.sz,y:B.map.groundAt(t.sx,t.sz)};return{x:t.x,z:t.z,y:t.y}}
  if(s.pt)return{x:s.pt.x,z:s.pt.z,y:B.map.groundAt(s.pt.x,s.pt.z)};return null;
}
function leadPoint(tp,T){const t=S.sel.tgt;if(!t||t.type!=='treno'||t.known<2)return tp;const sv=B.worldT;B.updateMoving(sv+T);const p={x:t.x,z:t.z,y:t.y};B.updateMoving(sv);return p}
function computeSolution(){
  const s=S.sel;s.sol=null;s.trace=null;s.pred=null;s.blocked=false;s.msg='';s.refPt=null;
  const u=s.unit;if(!u||!s.mun||!u.def.weapon||!WEAPONS[u.def.weapon].mun.includes(s.mun))return;const W=WEAPONS[u.def.weapon],mun=MUNITIONS[s.mun];
  let tp=targetPoint();if(!tp)return;
  // ogni pezzo conserva la propria correzione per munizione e bersaglio
  const ck=u.id+'|'+s.mun+'|'+(s.tgt?s.tgt.id:'pt');S.corrs=S.corrs||{};s.corr=S.corrs[ck]||(S.corrs[ck]={x:0,z:0,n:0});
  const from=B.muzzleOf(u);
  if(W.kind==='shell'||W.kind==='rocket'){
    let aim={x:tp.x+s.corr.x,z:tp.z+s.corr.z,y:tp.y};
    let sol=solveFire(u.def.weapon,s.mun,from,aim,s.high);
    if(sol.ok&&s.tgt&&s.tgt.type==='treno'){for(let k=0;k<2;k++){const lp=leadPoint(tp,sol.T+1.7);aim={x:lp.x+s.corr.x,z:lp.z+s.corr.z,y:lp.y};const s2=solveFire(u.def.weapon,s.mun,from,aim,s.high);if(s2.ok)sol=s2}s.lead=Math.hypot(aim.x-s.corr.x-tp.x,aim.z-s.corr.z-tp.z)}else s.lead=0;
    s.aimPt=aim;s.refPt={x:aim.x-s.corr.x,z:aim.z-s.corr.z,y:aim.y};
    if(!sol.ok){s.msg=sol.reason;s.sol=null;return}
    sol.az=norm360(sol.az+s.daz);sol.el=sol.el+s.del;s.sol=sol;
    const tr=simProjectile({W,mun,from,az:sol.az,el:sol.el,v0:W.v?W.v[sol.ch-1]:0,rocket:rocketOf(s.mun),full:false,trace:true,targetY:aim.y});
    s.trace=tr.S;s.pred=tr.impact;s.T=tr.T;s.apex=tr.maxAlt;
  }else{
    const rr=weaponRange(u.def.weapon,s.mun);const d=Math.hypot(tp.x-from.x,tp.z-from.z);
    const sp=W.kind==='ballistic'?600:W.kind==='cruise'?245:mun.recon?85:70;let T=d/sp+(W.kind==='ballistic'?20:8);
    const lp=leadPoint(tp,T+2);s.aimPt={x:lp.x,y:lp.y,z:lp.z};s.refPt=s.aimPt;s.T=T;s.lead=Math.hypot(lp.x-tp.x,lp.z-tp.z);
    if(d<rr[0]){s.msg='Troppo vicino';return}if(d>rr[1]){s.msg='Fuori portata';return}
    s.sol={ok:true,az:bearing(tp.x-from.x,tp.z-from.z),R:d};
  }
}
function samExposure(pts){let worst=0;for(const u of B.units){if(u.side!=='enemy'||!u.alive||!u.def.aa||u.known<1)continue;const cx=u.known===2?u.x:u.sx,cz=u.known===2?u.z:u.sz;
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];const L=Math.hypot(b.x-a.x,b.z-a.z);for(let d=0;d<L;d+=1500){const x=lerp(a.x,b.x,d/L),z=lerp(a.z,b.z,d/L);if(Math.hypot(x-cx,z-cz)<u.def.aa.r)worst+=1500}}}
  return worst}
function updatePlanUI(){
  const s=S.sel,u=s.unit;const o=B.objectives();
  $('bTurn').textContent=B.mode==='range'?'Poligono':`Turno ${B.turn}${B.mis?' / '+B.mis.max:''}`;
  $('bObj').textContent=B.mode==='range'?`Colpi ${B.fired}`:`${o.label} ${o.done}/${o.total}`;
  $('bWx').textContent=`${B.map.W.name} · vento ${B.map.wind.ws.toFixed(0)} m/s da ${cardinal(B.map.wind.wd)}`;
  const W=u?WEAPONS[u.def.weapon]:null,mun=s.mun?MUNITIONS[s.mun]:null;
  const isGun=W&&(W.kind==='shell'||W.kind==='rocket')&&!(u&&(u.def.aa||u.def.cram));
  $('gunCtl').hidden=!isGun;$('airCtl').hidden=!(W&&(W.kind==='cruise'||W.kind==='drone'));
  const tp=targetPoint();let html='';
  if(u&&u.def.aa){html=`<b>${u.name} · difesa aerea</b> · copertura ${fmtD(u.def.aa.r)} · ${u.ammo.sam} intercettori<br>${u.aaMode==='auto'?'Ingaggia da sola missili, droni e razzi guidati nemici che entrano nella copertura.':'Quando il nemico lancia missili, droni o razzi guidati dentro la copertura, durante il turno nemico compare il pannello di intercettazione: lancia quando l\'indicatore è nella zona verde.'}<div class="mdesc">I proiettili d'artiglieria e le salve di razzi non guidati non sono intercettabili. Puoi spostare la batteria per coprire altre unità (il cerchio blu sulla mappa).</div>`}
  else if(u&&u.def.cram){html=`<b>${u.name} · difesa ravvicinata</b> · copertura ${fmtD(u.def.cram.r)} · ${u.ammo.dr} raffiche<br>${u.aaMode==='auto'?'Spara da sola':'Durante il turno nemico compare il pannello: premi FUOCO quando l\'indicatore è nella zona verde'} contro granate d'obice, bombe da mortaio, razzi, droni e missili da crociera che arrivano entro la copertura. Contro i missili balistici serve la difesa aerea (AA).<div class="mdesc">Proteggi con lei pezzi e posto comando: il cerchio arancione sulla mappa mostra la zona coperta. Può fermare anche più colpi della stessa salva.</div>`}
  else if(!u){html='Nessun lanciatore disponibile.'}
  else if(!tp){html=mun&&mun.recon?'Tocca sulla mappa la zona da sorvolare con il drone.':'Tocca un bersaglio sulla mappa (rombo rosso o area sospetta arancione), oppure un punto qualsiasi.'}
  else{
    const from=B.muzzleOf(u);const d=Math.hypot(tp.x-from.x,tp.z-from.z),brg=bearing(tp.x-from.x,tp.z-from.z);
    const nm=s.tgt?(s.tgt.side==='enemy'&&s.tgt.known<2?'Posizione sospetta':s.tgt.name):'Punto sulla mappa';
    html=`<b>${nm}</b> · ${fmtD(d)} · rilevamento ${brg.toFixed(1)}°`;
    if(s.tgt&&s.tgt.known===2&&s.tgt.side==='enemy')html+=` · integrità ${Math.round(s.tgt.hp/s.tgt.maxHp*100)}%`;
    if(s.msg)html+=`<br><em class="warn">${s.msg}</em>`;
    else if(s.sol){
      if(isGun)html+=`<br>Volo <b class="num">${s.T.toFixed(1)} s</b> · apogeo <b class="num">${fmtInt(s.apex)} m</b>${s.lead>5?` · anticipo <b>${fmtD(s.lead)}</b>`:''}${(s.corr.x||s.corr.z)?` · correzione <b>${fmtD(Math.hypot(s.corr.x,s.corr.z))}</b>`:''}`;
      else{const pts=[from,...s.route,tp];const ex=samExposure(pts);html+=`<br>Tempo stimato <b class="num">${Math.round(s.T)} s</b>${mun.intercept?` · esposizione antiaerea nota <b class="${ex>12000?'warn':''}">${ex===0?'nessuna':ex<12000?'moderata':'alta'}</b>`:''}${s.lead>5?` · anticipo ${fmtD(s.lead)}`:''}`}
    }
  }
  if(mun)html+=`<div class="mdesc">${mun.desc}</div>`;
  $('tInfo').innerHTML=html;
  if(isGun){const sol=s.sol;$('vAz').innerHTML=sol?`${sol.az.toFixed(1).padStart(5,'0')}°<small>${Math.round(sol.az/360*6400)} mil</small>`:'—';
    $('vEl').innerHTML=sol?`${sol.el.toFixed(1)}°<small>${Math.round(sol.el/360*6400)} mil</small>`:'—';
    $('vCh').innerHTML=sol&&W.v?`${sol.ch}<small>${W.v[sol.ch-1]} m/s</small>`:W.kind==='rocket'?'—<small>motore</small>':'—';
    $('highT').classList.toggle('on',!!(s.high||W.high));$('highT').disabled=!!W.high||W.kind==='rocket';
    const ffeOk=W.kind==='shell'&&mun&&!mun.guided&&u.ammo[s.mun]>=3;$('ffeT').disabled=!ffeOk;$('ffeT').classList.toggle('on',ffeOk&&s.rounds===3);
    $('adjInfo').textContent=(s.daz||s.del)?`regolazione manuale ${s.daz>=0?'+':''}${s.daz.toFixed(1)}° az, ${s.del>=0?'+':''}${s.del.toFixed(1)}° alzo`:'';
    const pc=$('prof');const dp=Math.min(2,devicePixelRatio||1);pc.width=pc.clientWidth*dp;pc.height=pc.clientHeight*dp;
    s.blocked=tp&&s.trace?drawProfile(pc,B.map,B.muzzleOf(u),s.aimPt||tp,s.trace,dp):false;if(!s.trace)pc.getContext('2d').clearRect(0,0,pc.width,pc.height);
  }
  $('wpBtn').classList.toggle('on',s.wp);$('wpBtn').textContent=s.wp?'Tocca la mappa per il punto di rotta':`Aggiungi punto di rotta (${s.route.length}/2)`;
  const can=u&&u.alive&&u.reload===0&&s.mun&&u.ammo[s.mun]>0&&s.sol&&!s.msg;
  const f=$('bFire');f.disabled=!can;f.textContent=W&&W.kind!=='shell'&&W.kind!=='rocket'?'LANCIO':'FUOCO';
  $('bHint').textContent=u&&u.reload>0?`${u.name} in ricarica per ${u.reload} turn${u.reload>1?'i':'o'}: scegli un altro lanciatore o passa il turno.`:'';
  $('bRelo').disabled=!u||!u.alive;$('bPass').hidden=B.mode==='range';$('bRelo').hidden=B.mode==='range';
  drawMap();updateFocus();
}
function drawMap(){
  if(!TM||S.state!=='plan')return;const s=S.sel,u=s.unit;let st={impacts:S.impacts,selUnit:u,selTarget:s.tgt};
  if(u&&s.mun&&u.def.weapon&&MUNITIONS[s.mun]&&WEAPONS[u.def.weapon].mun.includes(s.mun)){const rr=weaponRange(u.def.weapon,s.mun);st.rangeRing={x:u.x,z:u.z,min:rr[0],max:rr[1]}}
  const tp=targetPoint();if(tp){st.aim=tp;if(u){const pts=[u,...s.route,s.aimPt||tp];st.line={pts,col:s.route.length?COL.route:COL.aim}}}
  if(s.pred)st.pred=s.pred;
  TM.draw(st);
}
function onMapTap(w,px,py){
  if(S.state!=='plan')return;sfxClick();const s=S.sel;
  if(s.wp){if(s.route.length<2)s.route.push({x:w.x,z:w.z});s.wp=s.route.length<2&&s.wp;if(s.route.length>=2)s.wp=false;computeSolution();updatePlanUI();return}
  // cerca un'unità nemica vicino al tocco
  let best=null,bd=26;
  for(const u of B.units){if(u.side!=='enemy'||!u.alive)continue;let x,z;if(u.known===2){x=u.x;z=u.z}else if(u.known===1){x=u.sx;z=u.sz}else continue;
    const p=TM.w2s(x,z);const d=Math.hypot(p[0]/TM.dpr-px,p[1]/TM.dpr-py);if(d<bd){bd=d;best=u}}
  if(best!==s.tgt){s.daz=0;s.del=0}
  s.tgt=best;s.pt=best?null:{x:w.x,z:w.z};
  computeSolution();updatePlanUI();
}
function updateFocus(){
  const s=S.sel;const tp=targetPoint();
  if(tp&&s.tgt&&s.tgt.known===2){S.orbit.focus.set(tp.x,tp.y+2,tp.z);S.orbit.tDist=Math.max(70,s.tgt.def.size*3.2);S.orbit.tH=S.orbit.tDist*.45;WD.mark.visible=true;WD.mark.position.set(tp.x,tp.y+1.5,tp.z);WD.mark.scale.setScalar(Math.max(12,s.tgt.def.size*.9))}
  else if(s.unit){S.orbit.focus.set(s.unit.x,s.unit.y+2,s.unit.z);S.orbit.tDist=Math.max(45,s.unit.def.size*4.5);S.orbit.tH=S.orbit.tDist*.42;WD.mark.visible=!!tp;if(tp){WD.mark.position.set(tp.x,tp.y+1.5,tp.z);WD.mark.scale.setScalar(30)}}
  if(s.unit){WD.mark2.visible=true;WD.mark2.position.set(s.unit.x,s.unit.y+.6,s.unit.z);WD.mark2.scale.setScalar(s.unit.def.size*1.2);if(s.sol)WD.aimUnit(s.unit,s.sol.az,s.sol.el||30)}
}
/* controlli */
document.querySelectorAll('#gunCtl .adj button').forEach(b=>{
  const act=()=>{const d=+b.dataset.d;if(b.dataset.a==='az')S.sel.daz=Math.round((S.sel.daz+d)*10)/10;else S.sel.del=Math.round((S.sel.del+d)*10)/10;computeSolution();updatePlanUI()};
  let tm=null;b.onpointerdown=e=>{e.preventDefault();act();let n=0;clearInterval(tm);tm=setInterval(()=>{if(++n>4)act()},110)};['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>clearInterval(tm)))});
$('adjReset').onclick=()=>{S.sel.daz=S.sel.del=0;S.sel.corr.x=S.sel.corr.z=0;S.sel.corr.n=0;computeSolution();updatePlanUI()};
$('highT').onclick=()=>{S.sel.high=!S.sel.high;computeSolution();updatePlanUI()};
$('ffeT').onclick=()=>{S.sel.rounds=S.sel.rounds===3?1:3;updatePlanUI()};
$('wpBtn').onclick=()=>{S.sel.wp=!S.sel.wp;if(S.sel.route.length>=2)S.sel.route=[];updatePlanUI()};
$('wpClr').onclick=()=>{S.sel.route=[];S.sel.wp=false;computeSolution();updatePlanUI()};
$('mapFit').onclick=()=>fitMap();$('mapIn').onclick=()=>TM.zoom(1.5);$('mapOut').onclick=()=>TM.zoom(1/1.5);
$('mapTgt').onclick=()=>{const tp=targetPoint();if(tp){TM.view.x=tp.x;TM.view.z=tp.z;TM.view.s=Math.max(TM.view.s,.02);drawMap()}};
$('bPass').onclick=()=>{sfxClick();afterPlayerAction()};
$('bRelo').onclick=()=>{const u=S.sel.unit;if(!u)return;B.relocate(u);WD.syncUnit(u);WD.veg.clearNear(u.x,u.z,500);toast(`${u.name} si sposta in una nuova posizione`);afterPlayerAction()};
$('bFire').onclick=()=>fire();
$('bMenuBtn').onclick=()=>{$('pause').hidden=false};
/* audio sospeso quando l'app va in secondo piano */
document.addEventListener('visibilitychange',()=>{try{if(AUD.ctx){document.hidden?AUD.ctx.suspend():AUD.ctx.resume()}}catch(e){}});
/* tasto Indietro dell'app Android: chiude la pausa, torna alla schermata precedente, in battaglia apre la pausa; dal menu principale esce */
window.__onBack=()=>{
  if(!$('pause').hidden){$('pause').hidden=true;return}
  const scr=[...document.querySelectorAll('.scr')].find(e=>!e.hidden&&e.id!=='scrMenu');
  if(scr){const b=scr.querySelector('.back');if(b){b.click();return}}
  if(['plan','play','bda','enemy','view'].includes(S.state)){$('pause').hidden=false;return}
  if(window.AndroidApp&&window.AndroidApp.exit)window.AndroidApp.exit();
};
$('pResume').onclick=()=>{$('pause').hidden=true};
$('pRestart').onclick=()=>{$('pause').hidden=true;startBattle(S.cfg)};
$('pQuit').onclick=()=>{$('pause').hidden=true;quitToMenu()};

/* ---------- fuoco ---------- */
function fire(){
  const s=S.sel,u=s.unit;if(!u||!s.sol)return;audioInit();
  const W=WEAPONS[u.def.weapon],mun=MUNITIONS[s.mun];const tp=s.aimPt||targetPoint();
  // riferimento per misurare lo scarto: il bersaglio vero (con anticipo), senza la correzione già applicata
  const ref=s.refPt||tp;
  let aim;
  const rounds=W.kind==='shell'&&!mun.guided&&s.rounds===3&&u.ammo[s.mun]>=3?3:1;
  if(W.kind==='shell'||W.kind==='rocket')aim={kind:'gun',az:s.sol.az,el:s.sol.el,ch:s.sol.ch,rounds,target:mun.guided?{x:ref.x,y:B.map.groundAt(ref.x,ref.z),z:ref.z}:null};
  else aim={kind:'point',x:tp.x,y:tp.y,z:tp.z,route:s.route.slice()};
  const shot=B.makeShot('player',u,s.mun,aim,{aimPt:{x:ref.x,z:ref.z}});shot.aimPt={x:ref.x,z:ref.z};shot.corrUsed={x:s.corr.x,z:s.corr.z};shot.corrObj=s.corr;
  u.ammo[s.mun]-=aim.rounds||1;u.reload=u.def.reload?u.def.reload+1:0;B.fired+=aim.rounds||1;
  shot.detected=B.detectShooter(shot);
  s.route=[];s.wp=false;
  startPlay(shot,'player');
}
function afterPlayerAction(){
  const st=B.status();if(st){endBattle(st);return}
  if(B.mode==='range'){B.worldT+=60;toPlan();return}
  if(B.mode==='campaign'&&!B.mis.ai){nextTurn();return}
  enemyTurn();
}

/* ---------- riproduzione del volo ---------- */
function sampleAt(P,t){const S_=P.S;if(t<=S_[0].t)return S_[0];if(t>=S_[S_.length-1].t)return S_[S_.length-1];let lo=0,hi=S_.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(S_[m].t<=t)lo=m;else hi=m}
  const a=S_[lo],b=S_[hi],f=(t-a.t)/((b.t-a.t)||1);const o={};for(const k in a)o[k]=k==='wf'?a[k]+((((b[k]-a[k])%360)+540)%360-180)*f:typeof a[k]==='number'?lerp(a[k],b[k],f):a[k];return o}
function chartData(P){const C={t:[],dr:[],alt:[],rho:[],T:[],ws:[]};const f=P.S[0];let last=-1;
  for(const p of P.S){if(p.t-last<.5&&p!==P.S[P.S.length-1])continue;last=p.t;C.t.push(p.t);C.dr.push(Math.hypot(p.x-f.x,p.z-f.z)/1000);C.alt.push(p.y/1000);C.rho.push(p.rho);C.T.push(p.T);C.ws.push(p.ws)}return C}
const CH={traj:$('chTraj'),rho:$('chRho'),tmp:$('chTmp'),wind:$('chWind')};let CDP=1;
function sizeCharts(){CDP=Math.min(2,devicePixelRatio||1);Object.values(CH).forEach(c=>{c.width=c.clientWidth*CDP;c.height=c.clientHeight*CDP})}
const PH_NAMES={shell:['IN VOLO','IN VOLO','GUIDA'],rocket:['IN VOLO','SPINTA','GUIDA'],ballistic:['IN VOLO','SPINTA','RIENTRO TERMINALE'],cruise:['CROCIERA','DECOLLO','ATTACCO'],drone:['IN VOLO','DECOLLO','PICCHIATA'],loiter:['IN VOLO','DECOLLO','PICCHIATA']};
function startPlay(shot,who,wins){
  const P=shot.paths[0];
  const kind=shot.kind==='drone'?(shot.mun.recon?'drone':'loiter'):shot.kind;
  S.play={shot,who,t:0,wall:0,phase:who==='player'?'launch':'incoming',kind,P,C:chartData(P),speed:who==='player'?(shot.kind==='shell'||shot.kind==='rocket'?SET.speed:shot.kind==='ballistic'?8:16):1,cam:kind==='drone'||kind==='loiter'?4:0,
    done:shot.paths.map(()=>false),res:[],lastPos:shot.paths.map(p=>({x:p.S[0].x,y:p.S[0].y,z:p.S[0].z})),fired:false,intDone:false,manual:null,lastHud:0,sDir:new THREE.Vector3(0,1,0)};
  if(who==='player'&&shot.mun.manual&&P.termT!=null)S.play.manualAt=P.termT;
  S.state='play';$('bUI').hidden=true;setViewOff(0);WD.mark.visible=false;WD.mark2.visible=false;
  $('hud').hidden=false;$('fctl').hidden=who!=='player';sizeCharts();
  $('hWpn').textContent=who==='player'?`${shot.unit.def.name.toUpperCase()} · ${shot.mun.name}`:`FUOCO NEMICO · ${shot.mun.name}`;
  document.querySelectorAll('#spd button').forEach(b=>b.classList.toggle('on',+b.dataset.s===S.play.speed));
  const u=shot.unit;if(shot.aim.kind==='gun')WD.aimUnit(u,shot.aim.az,shot.aim.el);else WD.aimUnit(u,bearing(P.S[Math.min(20,P.S.length-1)].x-u.x,P.S[Math.min(20,P.S.length-1)].z-u.z),45);
  if(who==='enemy'){const T=P.T;S.play.t=Math.max(0,T-(shot.kind==='cruise'||shot.kind==='drone'?8:shot.kind==='ballistic'?4.5:5));S.play.wall=0;S.play.speed=shot.kind==='cruise'||shot.kind==='drone'?2.5:1.6;
    const imp=P.impact;const dir=new THREE.Vector3(imp.x-P.S[0].x,0,imp.z-P.S[0].z).normalize();
    const ob=new THREE.Vector3(imp.x,0,imp.z).addScaledVector(dir,230).add(new THREE.Vector3(-dir.z*110,0,dir.x*110));ob.y=Math.max(B.map.groundAt(ob.x,ob.z),imp.y)+28;
    S.play.obs=ob;S.camPos.copy(ob);flightAudio(true,kind);sfxAlarm();
    if(wins&&wins.length){S.play.def={wins};S.play.t=Math.max(0,wins[0].t0-2.5);S.play.speed=shot.kind==='cruise'||shot.kind==='drone'?4:2.5;$('defUI').hidden=false;
      const w=wins[0];
      if(w.kind==='dr'){const P=shot.paths[w.pi];const q=sampleAtT(P,w.t1-(P.delay||0));const u=w.dr;const dd=new THREE.Vector3(q.x-u.x,0,q.z-u.z).normalize();const o=new THREE.Vector3(u.x,0,u.z).addScaledVector(dd,-230).add(new THREE.Vector3(-dd.z*45,0,dd.x*45));
        o.y=Math.max(B.map.groundAt(o.x,o.z)+12,u.y+8);S.play.obs=o;S.camPos.copy(o);S.play.t=Math.max(0,w.t0-2);S.play.dEng={e:{u,done:false},P,manual:true};S.play.ipt=null}
      else{const ob=new THREE.Vector3(w.sam.x,0,w.sam.z);const dd=new THREE.Vector3(imp.x-w.sam.x,0,imp.z-w.sam.z).normalize();ob.addScaledVector(dd,-90).add(new THREE.Vector3(-dd.z*60,0,dd.x*60));ob.y=B.map.groundAt(ob.x,ob.z)+30;S.play.obs=ob;S.camPos.copy(ob);S.play.ipt=null}}
    else{// la difesa ravvicinata entra in azione: si osserva dalla sua posizione
      let ce=null,cp=null;for(const Pi of shot.paths)for(const e of(Pi.cram||[]))if(!ce||e.t+(Pi.delay||0)<ce.t+(cp.delay||0)){ce=e;cp=Pi}
      if(ce){const q=sampleAtT(cp,ce.t);const u=ce.u;const dd=new THREE.Vector3(q.x-u.x,0,q.z-u.z).normalize();const o=new THREE.Vector3(u.x,0,u.z).addScaledVector(dd,-230).add(new THREE.Vector3(-dd.z*45,0,dd.x*45));
        o.y=Math.max(B.map.groundAt(o.x,o.z)+12,u.y+8);S.play.obs=o;S.camPos.copy(o);S.play.t=Math.max(0,ce.t+(cp.delay||0)-3.5);S.play.dEng={e:ce,P:cp};S.play.ipt=null}}
    S.play.lastPos=shot.paths.map(p=>{const q=sampleAt(p,S.play.t-(p.delay||0));return{x:q.x,y:q.y,z:q.z}});}
  updHud(sampleAt(P,S.play.t));
}
document.querySelectorAll('#spd button').forEach(b=>b.onclick=e=>{e.stopPropagation();if(!S.play)return;S.play.speed=+b.dataset.s;if(S.play.who==='player'&&(S.play.kind==='shell'||S.play.kind==='rocket')){SET.speed=S.play.speed;store.set('speed',SET.speed)}document.querySelectorAll('#spd button').forEach(x=>x.classList.toggle('on',x===b))});
const CAMS=['Inseguimento','Laterale','Panoramica','Frontale','Soggettiva','Tutti i colpi'];
$('bCam').onclick=e=>{e.stopPropagation();if(!S.play)return;S.play.cam=(S.play.cam+1)%CAMS.length;toast('Camera: '+CAMS[S.play.cam],900)};
$('bSkip').onclick=e=>{e.stopPropagation();const p=S.play;if(!p||p.phase!=='flight'||p.manual)return;const end=(p.manualAt??p.P.T)-4*p.speed/2;if(p.t<end)p.t=end};
canvas.addEventListener('click',()=>{if(S.play&&S.play.phase==='flight'&&!S.play.manual){S.play.cam=(S.play.cam+1)%CAMS.length;toast('Camera: '+CAMS[S.play.cam],900)}});

function updHud(p){
  const pl=S.play,P=pl.P,C=pl.C,f=P.S[0];
  const dist=Math.hypot(p.x-f.x,p.z-f.z);
  const ph=PH_NAMES[pl.kind]||PH_NAMES.shell;
  $('hSt').textContent=(pl.phase==='impact'?'IMPATTO ':pl.manual?'GUIDA MANUALE ':ph[p.ph||0]+' ')+p.t.toFixed(1)+' s';
  $('hDist').textContent=(dist/1000).toFixed(2)+' km';$('hAlt').textContent=fmtInt(p.y)+' m';
  $('hRho').textContent=p.rho.toFixed(3)+' kg/m³';$('hMach').textContent=`Mach ${p.M.toFixed(2)} · ${fmtInt(p.M*atmos(p.y,0).a*3.6)} km/h`;
  $('hTmp').textContent=`${p.T>=0?'+':''}${p.T.toFixed(1)} °C / ${(p.T*9/5+32).toFixed(1)} °F`;
  $('hWind').textContent=p.ws.toFixed(1)+' m/s';
  $('hWsub').textContent=`DA ${Math.round(p.wf)}° ${cardinal(p.wf)} / verticale ${p.wv>=0?'+':''}${p.wv.toFixed(1)} m/s`;
  let fi=0;while(fi<C.t.length-1&&C.t[fi+1]<=p.t)fi++;fi+=C.t.length>fi+1?clamp((p.t-C.t[fi])/((C.t[fi+1]-C.t[fi])||1),0,1):0;
  const T=P.T,tf=v=>Math.round(v)+'';const rmax=niceMax(Math.max(...C.dr,.1)),amax=niceMax(Math.max(...C.alt,.05)*1.05);
  drawChart(CH.traj,C.dr,C.alt,fi,rmax,0,amax,'#e8b931',[0,amax/2,amax],'distanza km / quota km s.l.m.',v=>+v.toFixed(1)+'',CDP);
  const tx=niceMax(T);drawChart(CH.rho,C.t,C.rho,fi,tx,0,1.5,'#6fd3e8',[0,.75,1.5],'tempo di volo (s)',tf,CDP);
  const tmin=Math.floor(Math.min(...C.T)/25)*25,tmax=Math.max(tmin+25,Math.ceil(Math.max(...C.T)/25)*25);
  drawChart(CH.tmp,C.t,C.T,fi,tx,tmin,tmax,'#f08a3c',[tmin,tmax],'tempo di volo (s)',tf,CDP);
  const wmax=niceMax(Math.max(...C.ws,1)*1.1);drawChart(CH.wind,C.t,C.ws,fi,tx,0,wmax,'#ffffff',[0,wmax/2,wmax],'tempo di volo (s)',tf,CDP);
}
const V=()=>new THREE.Vector3();
function updatePlay(dt){
  const pl=S.play,shot=pl.shot,P=pl.P;pl.wall+=dt;
  if(pl.phase==='launch'){
    const u=shot.unit,isM=pl.kind==='ballistic';const fireAt=isM?1.3:.35;
    if(isM){const p=u.model.getObjectByName('pitch');if(p)p.rotation.x=Math.min(Math.PI/2,pl.wall/1.1*Math.PI/2)}
    const mz=WD.muzzleWorld(u);const back=new THREE.Vector3(Math.sin(u.rot),0,-Math.cos(u.rot));
    const side=new THREE.Vector3(-back.z,0,back.x);const sz=Math.max(8,u.def.size);
    S.camPos.copy(mz).addScaledVector(back,-sz*1.6).addScaledVector(side,sz*1.3).add(new THREE.Vector3(0,sz*.45,0));S.camLook.copy(mz).add(new THREE.Vector3(0,isM?6:1,0));
    if(pl.wall>fireAt&&!pl.fired){pl.fired=true;const d=new THREE.Vector3(P.S[1].x-P.S[0].x,P.S[1].y-P.S[0].y,P.S[1].z-P.S[0].z).normalize();
      if(pl.kind==='shell'){WD.fx.muzzle(mz,d,shot.W.cal/155,u.y);sfxBoom(.9,1.6,3000);const r=u.model.getObjectByName('recoil');if(r){r.position.z=.9;pl.rec=r}}
      else{WD.fx.muzzle(mz,d,pl.kind==='ballistic'?3:1.5,u.y);sfxBoom(.6,3,1200);
        for(let i=0;i<40;i++)WD.fx.parts.spawn({x:mz.x+rv()*8,y:u.y+1,z:mz.z+rv()*8,vx:rv()*40,vy:Math.random()*6,vz:rv()*40,life:6+Math.random()*4,s0:6,s1:30,tex:2,r:.85,g:.83,b:.8,a:.75,drag:.9})}
      if(pl.kind==='ballistic'){const ms=u.model.getObjectByName('missile');if(ms)ms.visible=false}
      buzz(70);$('flash').style.opacity=.35;S.shake=.5}
    if(pl.rec)pl.rec.position.z*=Math.exp(-dt*3);
    // più colpi o salva: si resta sul pezzo e si vedono partire tutti
    const multi=shot.paths.length>1&&(pl.kind==='shell'||pl.kind==='rocket');const lastD=multi?Math.max(...shot.paths.map(p=>p.delay||0)):0;
    if(multi&&pl.fired)pl.t+=dt;
    if(pl.wall>fireAt+1.4+lastD){pl.phase='flight';flightAudio(true,pl.kind);$('tgt').hidden=false;if(multi&&pl.kind==='shell')pl.cam=5}
    if(!multi||!pl.fired){WD.proj[pl.kind].visible=false;return}
  }
  if(pl.phase==='flight'||pl.phase==='incoming'){
    if(pl.manual){updateManual(dt);return}
    let sp=pl.speed;
    // ultimi secondi di un tiro del giocatore: rallentatore e camera sul bersaglio per vedere arrivare il colpo
    if(pl.who==='player'&&(pl.kind==='shell'||pl.kind==='rocket')&&pl.phase==='flight'){const first=Math.min(...shot.paths.map(p=>p.T+(p.delay||0)));if(first-pl.t<2.4){pl.term=true;sp=Math.min(sp,1)}}
    if(shot.paths.some(P=>P.cram&&P.cram.some(e=>{const r=e.t-(pl.t-(P.delay||0));return r<1.5&&r>-.3})))sp=Math.min(sp,1.2);
    // turno nemico: veloce fino alla finestra di tiro della contraerea, poi ritmo giocabile
    if(pl.who==='enemy'&&pl.def&&pl.def.wins.some(w=>winOk(pl,w)&&pl.t>=w.t0-.6&&pl.t<=w.t1))sp=Math.min(sp,1.35);
    pl.t+=dt*sp;
    if(pl.manualAt!=null&&!pl.manualDone&&pl.t>=pl.manualAt&&!(shot.intercepted&&shot.intercepted.t<=pl.manualAt)){startManual();return}
  }
  // proiettili
  let allDone=true;const maxT=Math.max(...shot.paths.map(p=>p.T+(p.delay||0)));
  shot.paths.forEach((Pi,i)=>{const lt=pl.t-(Pi.delay||0);const mesh=i===0?WD.proj[pl.kind]:(pl.kind==='shell'?WD.extraS[i-1]:WD.extra[i-1]);
    if(pl.done[i]){if(mesh)mesh.visible=false;return}allDone=false;
    if(lt<0){if(mesh)mesh.visible=false;return}
    if(i>0&&!pl.shotFx)pl.shotFx=[];
    if(i>0&&!pl.shotFx[i]){pl.shotFx[i]=true;const u=shot.unit;const mz=WD.muzzleWorld(u);const d0=V().set(Pi.S[1].x-Pi.S[0].x,Pi.S[1].y-Pi.S[0].y,Pi.S[1].z-Pi.S[0].z).normalize();
      const dd=S.camPos.distanceTo(mz);WD.fx.muzzle(mz,d0,pl.kind==='shell'?shot.W.cal/155:.8,u.y);sfxBoom(Math.min(.9,600/(dd+300)),pl.kind==='shell'?1.6:1.2,dd<800?3000:1200,Math.min(4,dd/343));
      if(pl.kind==='shell'){const r=u.model.getObjectByName('recoil');if(r){r.position.z=.9;pl.rec=r}}if(dd<600)S.shake=Math.max(S.shake||0,.35)}
    if(Pi.cram)cramFx(pl,shot,Pi,lt);
    const p=sampleAt(Pi,lt);if(mesh&&mesh.userData.flame){const f=mesh.userData.flame;f.visible=p.ph===1||(pl.kind==='cruise'&&lt<3.2);if(f.visible)f.scale.set(1+rv()*.2,.8+Math.random()*.4,1+rv()*.2)}if(mesh){mesh.visible=true;mesh.position.set(p.x,p.y,p.z);const v=V().set(p.vx,p.vy,p.vz);if(v.lengthSq()>1){v.normalize();mesh.quaternion.setFromUnitVectors(V().set(0,1,0),v);if(pl.kind==='shell')mesh.rotateY(lt*60)}}
    const lp0=pl.lastPos[i]?{x:pl.lastPos[i].x,y:pl.lastPos[i].y,z:pl.lastPos[i].z}:null;trail(pl,i,p,lt);
    // tracciante: i colpi restano visibili anche da lontano quando ce ne sono più in volo
    if(pl.kind==='shell'){const dc=S.camPos.distanceTo(V().set(p.x,p.y,p.z));if(dc>40)WD.fx.parts.spawn({add:true,x:p.x,y:p.y,z:p.z,life:.06,s0:Math.max(2.2,dc*.011),s1:Math.max(2.2,dc*.011),tex:3,fadeIn:.01,r:2.6,g:1.7,b:.8,spin:0});
      // scia luminosa nella fase finale: si vede la traiettoria fino al bersaglio
      if((pl.term||pl.who==='enemy')&&Pi.T-lt<4){const lp=lp0;if(lp){const n=6;for(let q=0;q<n;q++){const f=q/n;WD.fx.parts.spawn({add:true,x:lerp(lp.x,p.x,f),y:lerp(lp.y,p.y,f),z:lerp(lp.z,p.z,f),life:.35,s0:Math.max(.9,dc*.005),s1:.3,tex:3,fadeIn:.01,r:1.6,g:1,b:.45,spin:0})}}}}
    if(lt>=Pi.T){pl.done[i]=true;if(mesh)mesh.visible=false;onImpactPath(Pi,i)}
  });
  // intercettore
  if(shot.engaged&&!pl.intDone)updInterceptor(pl,shot);
  if(pl.def)updDefense(pl,shot);
  const p0=sampleAt(P,Math.min(pl.t,P.T));
  if(pl.wall-pl.lastHud>.07&&pl.phase!=='impact'){pl.lastHud=pl.wall;updHud(p0)}
  if(pl.phase!=='impact'&&pl.phase!=='launch'){flightCam(pl,p0,dt);targetLabel(p0);flightSound(pl,p0)}
  if(pl.done.every(x=>x)&&pl.phase!=='impact'){pl.phase='impact';pl.impactWall=pl.wall;flightAudio(false);$('tgt').hidden=true;$('fctl').hidden=true}
  if(pl.phase==='impact'){impactCam(pl,dt);if(pl.wall-pl.impactWall>(pl.who==='enemy'?1.7:3.4))finishPlay()}
}
function trail(pl,i,p,lt){
  const last=pl.lastPos[i];const dx=p.x-last.x,dy=p.y-last.y,dz=p.z-last.z,L=Math.hypot(dx,dy,dz);
  const k=pl.kind;let sp=0,s0=1,s1=6,life=8,a=.6,col=.85,add=false;
  if(k==='ballistic'&&p.ph===2&&p.y<38000&&L>0){const gl=clamp((p.M-2)/3,0,1)*clamp(p.rho*3,0,1);if(gl>.05){for(let q=0;q<3;q++)WD.fx.parts.spawn({add:true,x:p.x-dx*q/3,y:p.y-dy*q/3,z:p.z-dz*q/3,life:.35,s0:4+gl*5,s1:1,tex:3,fadeIn:.01,r:1.2,g:.6+gl*.2,b:.3,spin:0})}}
  if(k==='rocket'&&p.ph===1){sp=4;s0=1.2;s1=9;life=6}
  else if(k==='ballistic'&&p.ph===1){sp=Math.max(8,L/40);s0=4;s1=40;life=40;a=.75}
  else if(k==='cruise'){sp=Math.max(6,L/25);s0=.5;s1=4;life=3;a=.3}
  else if(k==='shell'&&pl.shot.mun.bleed&&lt<30){sp=Math.max(10,L/20);s0=.4;s1=2;life=2;a=.25}
  else if(k==='interceptor'){sp=5}
  if(sp&&L>0&&L<20000){const n=Math.min(40,Math.floor(L/sp));for(let q=0;q<n;q++){const f=q/n;WD.fx.parts.spawn({x:last.x+dx*f,y:last.y+dy*f,z:last.z+dz*f,vx:rv()*2,vy:rv()*2,vz:rv()*2,life,s0,s1,tex:2,r:col,g:col,b:col*.98,a,drag:.5});
      if((k==='rocket'||k==='ballistic')&&p.ph===1&&q%2===0)WD.fx.parts.spawn({add:true,x:last.x+dx*f,y:last.y+dy*f,z:last.z+dz*f,life:.25,s0:k==='ballistic'?5:1.5,s1:k==='ballistic'?2:.5,tex:3,fadeIn:.01})}}
  last.x=p.x;last.y=p.y;last.z=p.z;
}
function winOk(pl,w){if(w.kind==='dr')return w.dr.alive&&w.dr.ammo.dr>0&&!pl.done[w.pi]&&w.used<2;return w.sam.alive&&w.sam.ammo.sam>0}
function activeWin(pl){return pl.def.wins.find(w=>pl.t>=w.t0&&pl.t<=w.t1&&winOk(pl,w))}
function updDefense(pl,shot){
  if(pl.phase==='impact'||shot.intercepted){$('defUI').hidden=true;if(pl.dEng&&pl.dEng.manual)pl.dEng.e.done=true;return}
  if(pl.dEng&&pl.dEng.manual&&!pl.def.wins.some(q=>q.kind==='dr'&&pl.t<=q.t1+.5&&winOk(pl,q)))pl.dEng.e.done=true;
  const w=activeWin(pl),next=pl.def.wins.find(q=>q.t0>pl.t&&winOk(pl,q));const b=$('bIntc');
  if(w&&w.kind==='dr'){const f=(pl.t-w.t0)/(w.t1-w.t0);const busy=w.busyUntil>pl.t;$('defM').style.left=(f*100).toFixed(1)+'%';$('defT').textContent=busy?'Raffica in corso…':'BERSAGLIO AGGANCIATO';
    const P=shot.paths[w.pi],q=sampleAt(P,Math.max(0,pl.t-(P.delay||0)));$('defS').textContent=`${w.dr.name} · ${w.dr.ammo.dr} raffiche · colpo ${w.pi+1}/${shot.paths.length} · quota ${fmtInt(Math.max(0,q.y-w.dr.y))} m`;
    b.textContent='FUOCO DIFESA RAVVICINATA';b.disabled=busy;$('defBar').style.opacity=1}
  else if(w){b.textContent='LANCIA INTERCETTORE';const f=(pl.t-w.t0)/(w.t1-w.t0);$('defM').style.left=(f*100).toFixed(1)+'%';$('defT').textContent=pl.intBusy?'Intercettore in volo…':'INGAGGIO POSSIBILE';
    $('defS').textContent=`${w.sam.name} · ${w.sam.ammo.sam} intercettori · distanza ${fmtD(Math.hypot(sampleAt(pl.P,pl.t).x-w.sam.x,sampleAt(pl.P,pl.t).z-w.sam.z))}`;b.disabled=!!pl.intBusy;$('defBar').style.opacity=1}
  else{$('defT').textContent=next?'Minaccia tracciata dal radar':'Fuori portata delle difese';$('defS').textContent=next?`Ingaggio tra ${Math.max(0,(next.t0-pl.t)).toFixed(0)} s`:'';b.disabled=true;$('defBar').style.opacity=.35;$('defM').style.left='0%'}
}
$('bIntc').onclick=e=>{e.stopPropagation();const pl=S.play;if(!pl||!pl.def)return;const w=activeWin(pl);if(!w)return;
  if(w.kind==='dr'){if(w.busyUntil>pl.t)return;const P=pl.shot.paths[w.pi];const f=(pl.t-w.t0)/(w.t1-w.t0);const q=clamp(1-Math.abs(f-.55)/.55,0,1);
    const r=B.manualCram(pl.shot,w.pi,w.dr,pl.t-(P.delay||0),q);w.used++;w.busyUntil=pl.t+1.2;if(r.hit)w.used=9;
    toast(`Raffica da ${w.dr.name} · tempismo ${q>.7?'ottimo':q>.4?'buono':'scarso'} · probabilità ${Math.round(r.pk*100)}%`,1800);sfxBoom(.3,.25,2600);return}
  if(pl.intBusy)return;
  const f=(pl.t-w.t0)/(w.t1-w.t0);const q=clamp(1-Math.abs(f-.55)/.55,0,1);
  const r=B.manualIntercept(pl.shot,w.sam,pl.t,q);pl.intDone=false;pl.intStart=false;pl.intBusy=true;
  toast(`Intercettore lanciato da ${w.sam.name} · tempismo ${q>.7?'ottimo':q>.4?'buono':'scarso'} · probabilità ${Math.round(Math.min(.93,r.pk)*100)}%`,2200);sfxTone(400,900,.4,.08,'sawtooth')};
function updInterceptor(pl,shot){
  const e=shot.engaged,sam=e.sam;const tHit=e.hit?e.t:e.p.t+3;
  const pt=sampleAt(pl.P,tHit);const from=new THREE.Vector3(sam.x,sam.y+4,sam.z);const to=new THREE.Vector3(pt.x+(e.hit?0:70),pt.y+(e.hit?0:40),pt.z);
  const fly=Math.max(3,from.distanceTo(to)/1000);const t0=tHit-fly;
  if(pl.t<t0){WD.proj.interceptor.visible=false;return}
  if(!pl.intStart){pl.intStart=true;if(sam.side==='player'||pl.who==='player')WD.fx.muzzle(from,V().set(0,1,0),1.2);pl.lastPos.int={x:from.x,y:from.y,z:from.z}}
  const f=clamp((pl.t-t0)/fly,0,1);const pos=from.clone().lerp(to,f);pos.y+=Math.sin(f*Math.PI)*from.distanceTo(to)*.08;
  const m=WD.proj.interceptor;m.visible=true;if(m.userData.flame){m.userData.flame.visible=true;m.userData.flame.scale.set(1,.8+Math.random()*.4,1)}m.position.copy(pos);const v=to.clone().sub(from).normalize();m.quaternion.setFromUnitVectors(V().set(0,1,0),v);
  const last=pl.lastPos.int;const L=pos.distanceTo(V().set(last.x,last.y,last.z));const n=Math.min(30,Math.floor(L/6));
  for(let q=0;q<n;q++){const ff=q/n;WD.fx.parts.spawn({x:lerp(last.x,pos.x,ff),y:lerp(last.y,pos.y,ff),z:lerp(last.z,pos.z,ff),life:7,s0:1,s1:7,tex:2,r:.9,g:.9,b:.9,a:.6,drag:.5})}
  last.x=pos.x;last.y=pos.y;last.z=pos.z;
  if(f>=1){pl.intDone=true;pl.intBusy=false;m.visible=false;WD.fx.airburst(to.x,to.y,to.z,e.hit?2.2:1);sfxBoom(.6,2,1500);
    if(e.hit)toast(`Intercettato dalla difesa aerea ${sam.side==='player'?sam.name:'nemica'}`,2200);else toast('Intercettore mancato',1600)}
}
function onImpactPath(Pi,i){
  const pl=S.play,shot=pl.shot,imp=Pi.impact;
  B.updateMoving(B.worldT+imp.t);
  if(imp.air){S.shake=.3;return}
  if(shot.mun.recon){const found=B.recon(shot,Pi);pl.res.push(...found.map(u=>({u,recon:true})));return}
  const inW=B.map.isWater(imp.x,imp.z);const y=B.map.groundAt(imp.x,imp.z);
  if(shot.mun.smoke){
    // granata fumogena: piccolo scoppio e cortina persistente
    WD.fx.airburst(imp.x,y+6,imp.z,.35);B.applyImpact(shot,Pi);
    const sm=B.smokes[B.smokes.length-1];if(sm&&!inW){S.smokeFx=S.smokeFx||[];S.smokeFx.push({sm,e:WD.fx.smokeScreen(imp.x,imp.z,sm.R,B.map)})}
    sfxBoom(.35,1.5,900,Math.min(5,S.camPos.distanceTo(V().set(imp.x,y,imp.z))/343));S.impacts.push({x:imp.x,z:imp.z,side:shot.side});if(!pl.impactPos)pl.impactPos=V().set(imp.x,y,imp.z);return}
  // la dimensione dell'esplosione dipende da calibro e munizione
  const cf=B.calF(shot);const pw=shot.mun.power*cf*(shot.kind==='ballistic'?1.5:1);
  const heat=shot.kind==='ballistic'||shot.kind==='cruise'?1:shot.kind==='drone'?.85:shot.kind==='rocket'?.75:.62;
  WD.fx.explosion(imp.x,y,imp.z,pw,B.map,inW,{heat});
  if(!inW&&shot.mun.radius)WD.blast(imp.x,imp.z,shot.mun.radius*cf*(shot.kind==='ballistic'?1.4:1)*.6);
  const dd=S.camPos.distanceTo(V().set(imp.x,y,imp.z));sfxBoom(Math.min(1,1.2*Math.cbrt(pw/100)*(dd<3000?1:.5)),2.8+Math.min(2,dd/2000),dd<1500?1800:dd<5000?900:450,Math.min(5,dd/343));buzz([100,40,180]);
  if(i===0){$('flash').style.opacity=Math.min(.8,.25+pw/1000);S.shake=1.3*Math.cbrt(pw/100)}
  const res=B.applyImpact(shot,Pi);
  for(const r of res){if(r.killed)WD.destroyVisual(r.u);else WD.damageVisual(r.u);
    if(r.u.side==='enemy'&&shot.side==='player'&&r.u.known<2)r.u.known=2;
    if(r.u.side==='player'&&shot.side==='enemy'&&r.u.aiKnown<2)r.u.aiKnown=2}
  pl.res.push(...res);S.impacts.push({x:imp.x,z:imp.z,side:shot.side});
  if(!pl.impactPos)pl.impactPos=V().set(imp.x,y,imp.z);
}
/* camere di volo */
function flightCam(pl,p,dt){
  const pos=V().set(p.x,p.y,p.z);const v=V().set(p.vx,p.vy,p.vz);if(v.lengthSq()<1)v.set(0,-1,0);v.normalize();
  pl.sDir.lerp(v,1-Math.exp(-dt*5)).normalize();const sd=pl.sDir;
  const side=V().crossVectors(sd,V().set(0,1,0));if(side.lengthSq()<1e-4)side.set(1,0,0);side.normalize();const up2=V().crossVectors(side,sd);
  const big=pl.kind==='ballistic'?6:pl.kind==='cruise'?3.5:pl.kind==='drone'?3:1;
  if(pl.phase==='incoming'&&pl.dEng&&!pl.dEng.e.done){const Pi=pl.dEng.P,u=pl.dEng.e.u;S.camPos.lerp(pl.obs,.1);const q=sampleAt(Pi,Math.max(0,pl.t-(Pi.delay||0)));{const c=S.camPos;const a=V().set(q.x,q.y,q.z).sub(c).normalize(),b2=V().set(u.x,u.y+3,u.z).sub(c).normalize();S.camLook.lerp(c.clone().add(a.add(b2).normalize().multiplyScalar(500)),.15)}camera.up.set(0,1,0);return}
  if(pl.phase==='incoming'){const ob=pl.obs;S.camPos.lerp(ob,.1);const ip=pl.ipt||(pl.ipt=V().set(pl.P.impact.x,pl.P.impact.y+20,pl.P.impact.z));
    const d=pos.distanceTo(ip);const k=pl.def&&!pl.shot.intercepted?.9:clamp(1-d/1800,0,.45);S.camLook.lerp(ip.clone().lerp(pos,k),.2);camera.up.set(0,1,0);return}
  const m=pl.cam;camera.up.set(0,1,0);
  if(pl.term&&(m===0||m===5)){termCam(pl,dt);return}
  if(m===5){// inquadra tutti i colpi in volo dal lato della traiettoria
    const pts=pl.shot.paths.map((Pi,i)=>pl.done[i]||pl.t-(Pi.delay||0)<0?null:sampleAt(Pi,pl.t-(Pi.delay||0))).filter(Boolean);if(!pts.length)pts.push(p);
    const c=pts.reduce((a,q)=>a.add(V().set(q.x,q.y,q.z)),V()).multiplyScalar(1/pts.length);let spr=0;for(const q of pts)spr=Math.max(spr,c.distanceTo(V().set(q.x,q.y,q.z)));
    const hs=V().set(sd.x,0,sd.z);if(hs.lengthSq()<1e-4)hs.set(1,0,0);hs.normalize();const sideH=V().set(-hs.z,0,hs.x);const D=Math.max(260,spr*1.5);
    const tp=c.clone().addScaledVector(sideH,D).addScaledVector(hs,-D*.35).add(V().set(0,D*.22,0));S.camPos.lerp(tp,1-Math.exp(-dt*2));S.camLook.lerp(c,1-Math.exp(-dt*4));
    const g=B.map.groundAt(S.camPos.x,S.camPos.z)+6;if(S.camPos.y<g)S.camPos.y=g;pl.camSnap=false;return}
  if(m===0){S.camPos.copy(pos).addScaledVector(sd,-3.4*big).addScaledVector(up2,.8*big).addScaledVector(side,.4*big);S.camLook.copy(pos).addScaledVector(sd,1.2*big);camera.up.copy(up2)}
  else if(m===1){S.camPos.copy(pos).addScaledVector(side,4*big).addScaledVector(up2,.5*big).addScaledVector(sd,-.6*big);S.camLook.copy(pos)}
  else if(m===2){S.camPos.copy(pos).addScaledVector(sd,-45*big).addScaledVector(side,16*big).add(V().set(0,12*big,0));S.camLook.copy(pos)}
  else if(m===3){S.camPos.copy(pos).addScaledVector(sd,4.5*big).addScaledVector(up2,.5*big).addScaledVector(side,-.4*big);S.camLook.copy(pos);camera.up.copy(up2)}
  else{S.camPos.copy(pos).addScaledVector(sd,1.2*big).addScaledVector(up2,-.15*big);S.camLook.copy(pos).addScaledVector(sd,50).addScaledVector(up2,-8)}
  const g=B.map.groundAt(S.camPos.x,S.camPos.z)+1.5;if(S.camPos.y<g)S.camPos.y=g;
  pl.camSnap=true;
}
/* difesa ravvicinata: raffiche traccianti verso il proietto e scoppio se colpito */
function cramFx(pl,shot,Pi,lt){
  for(const e of Pi.cram){if(e.done)continue;const u=e.u;if(!u.alive){e.done=true;continue}
    if(lt<e.t-1.4)continue;
    const q=sampleAtT(Pi,Math.min(lt+.15,Pi.T));
    if(!e.started){e.started=true;const qa=sampleAtT(Pi,e.t);WD.aimUnit(u,bearing(qa.x-u.x,qa.z-u.z),Math.atan2(qa.y-u.y-3,Math.hypot(qa.x-u.x,qa.z-u.z))/D2R);e.snd=0}
    const mz=WD.muzzleWorld(u);const to=V().set(q.x,q.y,q.z);const d=to.clone().sub(mz);const L=d.length();d.normalize();const dc=S.camPos.distanceTo(mz);
    for(let k=0;k<4;k++){const sp=1150+Math.random()*120;const j=V().set(rv(),rv(),rv()).multiplyScalar(.018);const v=d.clone().add(j).normalize().multiplyScalar(sp);
      WD.fx.parts.spawn({add:true,x:mz.x,y:mz.y,z:mz.z,vx:v.x,vy:v.y,vz:v.z,life:Math.min(4,L/sp),s0:Math.max(1.4,dc*.0065),s1:Math.max(1.4,dc*.0065),tex:3,fadeIn:.01,drag:0,wind:0,r:3,g:1.9,b:.7,spin:0})}
    WD.fx.parts.spawn({add:true,x:mz.x,y:mz.y,z:mz.z,life:.05,s0:2.5,s1:4,tex:3,fadeIn:.01,r:1.6,g:1.1,b:.6,spin:0});
    if(performance.now()-e.snd>110){e.snd=performance.now();sfxBoom(Math.min(.25,300/(dc+400)),.12,2800,Math.min(3,dc/343))}
    if(lt>=e.t){e.done=true;const h=sampleAtT(Pi,e.t);
      if(e.hit){WD.fx.airburst(h.x,h.y,h.z,1.3);sfxBoom(.5,1.4,1600);toast(shot.side==='player'?'Colpo abbattuto dalla difesa ravvicinata nemica':'Difesa ravvicinata: colpo intercettato!',1800)}
      else{for(let k=0;k<3;k++)WD.fx.parts.spawn({x:h.x+rv()*25,y:h.y+rv()*15,z:h.z+rv()*25,life:5,s0:3,s1:12,tex:2,r:.2,g:.19,b:.18,a:.7,drag:.8});if(shot.side!=='player')toast('Difesa ravvicinata: mancato',1200)}}
  }
}
function termCam(pl,dt){
  // camera laterale che accompagna il colpo negli ultimi secondi fino all'impatto
  const imp=pl.P.impact;const ip=V().set(imp.x,B.map.groundAt(imp.x,imp.z),imp.z);
  let sh=null,best=1e9;pl.shot.paths.forEach((Pi,i)=>{if(pl.done[i])return;const lt=pl.t-(Pi.delay||0);if(lt<0)return;const r=Pi.T-lt;if(r<best){best=r;sh=sampleAt(Pi,lt)}});
  if(!sh){return}
  const k=clamp(Math.cbrt(pl.shot.mun.power*B.calF(pl.shot)/100),.8,2.5);
  if(!pl.tside){const v=V().set(imp.vx,0,imp.vz);if(v.lengthSq()<1)v.set(1,0,0);v.normalize();pl.thd=v;pl.tside=V().set(-v.z,0,v.x)}
  const sp=V().set(sh.x,sh.y,sh.z);const vd=V().set(sh.vx,sh.vy,sh.vz);if(vd.lengthSq()<1)vd.set(0,-1,0);vd.normalize();
  // dietro e un po' di lato al proietto: si vedono il colpo con la sua scia e il bersaglio davanti
  const want=sp.clone().addScaledVector(vd,-62*k).addScaledVector(pl.tside,26*k).add(V().set(0,5*k,0));
  const g=B.map.groundAt(want.x,want.z)+8;if(want.y<g)want.y=g;
  if(!pl.tinit){pl.tinit=true;S.camPos.copy(want)}else S.camPos.lerp(want,1-Math.exp(-dt*8));
  S.camLook.lerp(sp.clone().addScaledVector(vd,45*k),1-Math.exp(-dt*10));camera.up.set(0,1,0);
  pl.icam=S.camPos.clone();pl.ilook=ip.clone().add(V().set(0,10,0));
}
function impactCam(pl,dt){
  const ip=pl.impactPos||V().set(pl.P.impact.x,pl.P.impact.y,pl.P.impact.z);
  if(!pl.icam){const v=V().set(pl.P.impact.vx,0,pl.P.impact.vz);if(v.lengthSq()<1)v.set(1,0,0);v.normalize();const sd=V().set(-v.z,0,v.x);
    const k=pl.P.impact.air?6:Math.cbrt(pl.shot.mun.power/100)||1;pl.icam=ip.clone().addScaledVector(v,-160*k).addScaledVector(sd,80*k);pl.icam.y=Math.max(ip.y+60*k,B.map.groundAt(pl.icam.x,pl.icam.z)+30);
    if(pl.who==='enemy'&&pl.obs){pl.icam=pl.obs.clone()}S.camPos.copy(pl.icam);pl.ilook=ip.clone().add(V().set(0,12,0))}
  const t=pl.wall-pl.impactWall;S.camPos.copy(pl.icam).add(V().set(Math.sin(t*.2)*20,t*3,0));S.camLook.copy(pl.ilook);camera.up.set(0,1,0);
}
function targetLabel(p){const pl=S.play,tg=$('tgt');const tp=pl.shot.aimPt||(pl.shot.aim.kind==='point'?pl.shot.aim:null);if(!tp||pl.phase==='incoming'){tg.style.opacity=0;return}
  const y=B.map.groundAt(tp.x,tp.z)+4;const v=V().set(tp.x,y,tp.z).project(camera);
  if(v.z<1&&Math.abs(v.x)<1.05&&Math.abs(v.y)<1.05){tg.style.opacity=1;tg.style.left=((v.x+1)/2*innerWidth)+'px';tg.style.top=((1-v.y)/2*innerHeight)+'px';$('tgtd').textContent='BERSAGLIO '+(Math.hypot(p.x-tp.x,p.z-tp.z,p.y-y)/1000).toFixed(2)+' km'}else tg.style.opacity=0}
function flightSound(pl,p){const f=AUD.fl,c=AUD.ctx;if(!f||!c)return;const spd=Math.hypot(p.vx,p.vy,p.vz);
  const near=pl.phase==='incoming'?clamp(1-S.camPos.distanceTo(V().set(p.x,p.y,p.z))/3000,0,1):1;
  f.g.gain.setTargetAtTime((.02+.05*clamp(spd/800,0,1)*Math.sqrt(p.rho))*near+(pl.kind==='ballistic'&&p.ph===1?.12:0),c.currentTime,.1);f.f.frequency.setTargetAtTime(300+spd*1.1,c.currentTime,.1);
  if(pl.kind==='drone'||pl.kind==='loiter'){f.o.frequency.setTargetAtTime(120+spd,c.currentTime,.1);f.og.gain.setTargetAtTime(.015,c.currentTime,.2);return}
  const rem=(pl.P.T-pl.t)/pl.speed;if(rem<5&&pl.kind!=='cruise'){f.o.frequency.setTargetAtTime(500+1500*(rem/5),c.currentTime,.05);f.og.gain.setTargetAtTime(.08*(1-rem/5)*near,c.currentTime,.05)}else f.og.gain.setTargetAtTime(0,c.currentTime,.1)}

/* ---------- guida manuale della munizione circuitante ---------- */
function startManual(){
  const pl=S.play,p=sampleAt(pl.P,pl.manualAt);const tg=pl.shot.aim;pl.manualDone=true;
  pl.manual={x:p.x,y:p.y,z:p.z,v:V().set(p.vx,p.vy,p.vz),ax:tg.x,az:tg.z,t:pl.manualAt};pl.speed=1;pl.cam=4;
  $('fpv').hidden=false;$('fctl').hidden=true;$('tgt').hidden=true;toast('Guida manuale: trascina per spostare il mirino',2200);
}
let fpvDrag=null;
canvas.addEventListener('pointerdown',e=>{if(S.play&&S.play.manual){fpvDrag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)}else if(S.state==='plan'||S.state==='menu'){orbitDrag={x:e.clientX,y:e.clientY}}});
canvas.addEventListener('pointermove',e=>{
  if(fpvDrag&&S.play&&S.play.manual){const m=S.play.manual;const dx=e.clientX-fpvDrag.x,dy=e.clientY-fpvDrag.y;fpvDrag={x:e.clientX,y:e.clientY};
    const fw=V().set(m.v.x,0,m.v.z).normalize(),rt=V().set(-fw.z,0,fw.x);const d=Math.hypot(m.ax-m.x,m.az-m.z)+200;const k=d*.0022;
    m.ax+=rt.x*dx*k-fw.x*dy*k;m.az+=rt.z*dx*k-fw.z*dy*k}
  else if(orbitDrag){const dx=e.clientX-orbitDrag.x,dy=e.clientY-orbitDrag.y;orbitDrag={x:e.clientX,y:e.clientY};S.orbit.ang-=dx*.006;S.orbit.tH=clamp(S.orbit.tH+dy*.4*(S.orbit.tDist/100),5,S.orbit.tDist*1.5);S.orbitUser=3}});
addEventListener('pointerup',()=>{fpvDrag=null;orbitDrag=null});let orbitDrag=null;
function updateManual(dt){
  const pl=S.play,m=pl.manual;m.t+=dt;
  if(pl.shot.intercepted&&m.t>=pl.shot.intercepted.t){endManual({x:m.x,y:m.y,z:m.z,t:m.t,vx:m.v.x,vy:m.v.y,vz:m.v.z,air:true});WD.fx.airburst(m.x,m.y,m.z,1.5);return}
  const gy=B.map.groundAt(m.ax,m.az);const to=V().set(m.ax-m.x,gy-m.y,m.az-m.z);const dist=to.length();to.normalize();
  const sp=Math.min(110,m.v.length()+dt*15);const cur=m.v.clone().normalize();const ang=cur.angleTo(to);const mx=50*D2R*dt;
  if(ang>1e-4){const f=Math.min(1,mx/ang);cur.lerp(to,f).normalize()}m.v.copy(cur).multiplyScalar(sp);
  m.x+=m.v.x*dt;m.y+=m.v.y*dt;m.z+=m.v.z*dt;
  const p={t:m.t,x:m.x,y:m.y,z:m.z,vx:m.v.x,vy:m.v.y,vz:m.v.z,rho:atmos(m.y,0).rho,T:atmos(m.y,B.map.wind.dT).T-273.15,ws:B.map.wind.ws,wf:B.map.wind.wd,wv:0,M:sp/340,ph:2};
  const mesh=WD.proj.loiter;mesh.visible=true;mesh.position.set(m.x,m.y,m.z);mesh.quaternion.setFromUnitVectors(V().set(0,1,0),cur);
  flightCam(pl,p,dt);if(pl.wall-pl.lastHud>.07){pl.lastHud=pl.wall;updHud(p)}
  const cv=V().set(m.ax,gy+1,m.az).project(camera);const x=$('fpvX');x.style.left=((cv.x+1)/2*innerWidth)+'px';x.style.top=((1-cv.y)/2*innerHeight)+'px';x.style.opacity=cv.z<1?1:0;
  $('fpvD').textContent=fmtD(dist);
  if(m.y<=B.map.groundAt(m.x,m.z)+.5||dist<2){endManual({x:m.x,y:B.map.groundAt(m.x,m.z),z:m.z,t:m.t,vx:m.v.x,vy:m.v.y,vz:m.v.z})}
}
function endManual(imp){const pl=S.play;pl.manual=null;$('fpv').hidden=true;WD.proj.loiter.visible=false;
  pl.P.impact=imp;pl.P.T=imp.t;pl.P.S.push(Object.assign({},sampleAt(pl.P,imp.t),{x:imp.x,y:imp.y,z:imp.z,t:imp.t}));pl.t=imp.t;pl.done[0]=true;onImpactPath(pl.P,0)}

/* ---------- esito ---------- */
function finishPlay(){
  const pl=S.play,shot=pl.shot;S.state='bda';$('hud').hidden=true;$('defUI').hidden=true;flightAudio(false);
  B.worldT+=Math.max(30,pl.P.T);
  if(pl.who==='enemy'&&S.lastDec){B.aiLearn(S.lastDec,pl.P.impact);S.lastDec=null}
  const list=$('bdaList');let title,cls='';
  const isP=pl.who==='player';const res=pl.res;
  const items=[];
  if(shot.mun.smoke){title=isP?'Cortina fumogena stesa':'Il nemico ha steso una cortina fumogena';cls='mid';
    items.push(`<li><b>Raggio ${fmtD(shot.mun.smoke)}</b><span>attiva per 2 turni</span></li>`)}
  else if(shot.mun.recon){const found=res.filter(r=>r.recon);title=isP?(found.length?`Ricognizione: ${found.length} unità individuate`:'Ricognizione: nessuna unità individuata'):'Drone nemico sulle nostre linee';
    if(isP)found.forEach(r=>items.push(`<li><b>${r.u.def.name}</b><span>individuato</span></li>`));
    if(shot.intercepted)items.push(`<li><b>Drone abbattuto</b><span>dalla difesa aerea</span></li>`)}
  else if(shot.cramN&&!res.length){const n=shot.cramN,tot=shot.paths.length;title=isP?(n>1?'Colpi abbattuti in volo':'Colpo abbattuto in volo'):(n>1?'Colpi nemici intercettati':'Colpo nemico intercettato');cls=isP?'bad':'good';
    items.push(`<li><b>Difesa ravvicinata ${isP?'nemica':''}</b><span>${n} su ${tot} intercettati</span></li>`);if(isP)items.push(`<li><b>Posizione approssimativa</b><span>segnata sulla mappa</span></li>`)}
  else if(shot.intercepted&&!res.length){const dr=shot.kind==='drone';title=isP?(dr?'Drone abbattuto':'Missile intercettato'):(dr?'Drone nemico abbattuto':'Attacco nemico intercettato');cls=isP?'bad':'good';
    if(isP&&shot.intercepted.sam.known===2)items.push(`<li><b>Difesa aerea nemica</b><span>posizione nota</span></li>`);else if(isP)items.push(`<li><b>Difesa aerea nemica</b><span>posizione approssimativa segnata</span></li>`)}
  else{
    const kills=res.filter(r=>r.killed),hurt=res.filter(r=>!r.killed);
    if(isP){title=kills.some(r=>r.u.side==='enemy')?(kills.filter(r=>r.u.side==='enemy').length>1?'Bersagli distrutti':'Bersaglio distrutto'):hurt.some(r=>r.u.side==='enemy')?'Bersaglio danneggiato':'Nessun danno';cls=kills.length?'good':hurt.length?'mid':'bad'}
    else{title=kills.some(r=>r.u.side==='player')?'Abbiamo perso un\'unità':hurt.some(r=>r.u.side==='player')?'Unità danneggiata':'Il colpo nemico è andato a vuoto';cls=kills.length?'bad':hurt.length?'mid':'good'}
    const seen=new Set();for(const r of res){if(seen.has(r.u))continue;seen.add(r.u);const own=r.u.side==='player';
      items.push(`<li class="${own?'own':''}"><b>${own?r.u.name+' · ':''}${r.u.def.name}</b><span>${r.u.alive?`danneggiato · integrità ${Math.round(r.u.hp/r.u.maxHp*100)}%`:'DISTRUTTO'}</span></li>`)}
  }
  let note='';
  if(isP&&!shot.mun.recon&&shot.aimPt&&pl.P.impact&&!pl.P.impact.air){
    // scarto misurato dal bersaglio (media dei colpi a terra se è una salva)
    const gi=shot.paths.map(p=>p.impact).filter(i=>i&&!i.air);const imp=gi.reduce((a,i)=>({x:a.x+i.x/gi.length,z:a.z+i.z/gi.length}),{x:0,z:0}),ap=shot.aimPt;const dx=imp.x-ap.x,dz=imp.z-ap.z,dist=Math.hypot(dx,dz);
    const u=shot.unit;const R=Math.hypot(ap.x-u.x,ap.z-u.z)||1;const ux=(ap.x-u.x)/R,uz=(ap.z-u.z)/R;const al=dx*ux+dz*uz,cr=dx*(-uz)+dz*ux;
    note=`${gi.length>1?'Centro della salva':'Impatto'} a <b>${fmtD(dist)}</b> dal bersaglio: ${al>=0?'lungo':'corto'} ${fmtD(Math.abs(al))}, ${cr>=0?'a destra':'a sinistra'} ${fmtD(Math.abs(cr))}.`;
    const cu=shot.corrUsed||{x:0,z:0};S.lastDev={ex:dx-cu.x,ez:dz-cu.z,c:shot.corrObj};
    $('bdaCorr').hidden=!(shot.kind==='shell'||shot.kind==='rocket')||shot.mun.guided||!shot.corrObj||dist<8||S.sel.tgt&&!S.sel.tgt.alive;
  }else $('bdaCorr').hidden=true;
  if(!isP&&shot.detected!=null){note=shot.detected?'Il nostro radar ha localizzato il lanciatore nemico.':'Vampa di partenza avvistata: posizione nemica approssimativa segnata sulla mappa.';if(shot.mun.recon)note='Il nemico potrebbe aver individuato alcune nostre posizioni.'}
  $('bdaT').textContent=title;$('bdaT').className=cls;list.innerHTML=items.join('')||'';$('bdaNote').innerHTML=note;
  $('bdaWho').textContent=isP?`${shot.unit.name} · ${shot.mun.name}`:`Fuoco nemico · ${shot.mun.name}`;
  $('bda').hidden=false;
  clearTimeout(S.bdaTimer);if(!isP){const lost=res.some(r=>r.killed&&r.u.side==='player');const tok=pl;S.bdaTimer=setTimeout(()=>{if(!$('bda').hidden&&S.play===tok)$('bdaNext').click()},lost?3200:1900)}
  $('bdaNext').onclick=()=>{clearTimeout(S.bdaTimer);$('bda').hidden=true;S.play=null;hideProj();
    const st=B.status();if(st){endBattle(st);return}
    if(isP)afterPlayerAction();else nextTurn()};
}
/* correzione: stima dello scarto sistematico (soprattutto vento) come media dei colpi osservati,
   così i colpi successivi convergono sul bersaglio invece di inseguire la dispersione casuale */
$('bdaCorr').onclick=()=>{const d=S.lastDev;if(d&&d.c){const c=d.c;c.n=(c.n||0)+1;const a=Math.max(1/c.n,.4);c.x-=a*(d.ex+c.x);c.z-=a*(d.ez+c.z);S.lastDev=null}$('bdaCorr').hidden=true;toast('Correzione applicata alla prossima soluzione di tiro')};
function hideProj(){for(const k in WD.proj)WD.proj[k].visible=false;WD.extra.forEach(m=>m.visible=false);WD.extraS.forEach(m=>m.visible=false)}

/* ---------- turno nemico ---------- */
async function enemyTurn(){
  S.state='enemy';$('bUI').hidden=true;setViewOff(0);
  B.startSideTurn('enemy');
  await banner('TURNO NEMICO','',650);
  const dec=B.aiDecide();
  if(!dec){await banner('Il nemico non spara','',800);nextTurn();return}
  const pDR=B.units.filter(u=>u.side==='player'&&u.alive&&u.def.cram&&u.ammo.dr>0);const manDR=pDR.filter(u=>u.aaMode!=='auto'&&SET.cin);
  const shot=B.makeShot('enemy',dec.unit,dec.munId,dec.aim,{manualDefense:true,aimPt:dec.aimPt,manualDR:manDR});dec.unit.ammo[dec.munId]-=dec.aim.rounds||1;dec.unit.reload=dec.unit.def.reload?dec.unit.def.reload+1:0;
  shot.detected=B.detectShooter(shot);S.lastDec=dec;
  const t=dec.target;
  // difesa aerea: le batterie in automatico ingaggiano da sole, quelle in manuale le comandi tu
  const pSams=B.units.filter(u=>u.side==='player'&&u.alive&&u.def.aa&&u.ammo.sam>0);
  const manSams=pSams.filter(u=>u.aaMode!=='auto'&&SET.cin),autoSams=pSams.filter(u=>!manSams.includes(u));
  if(shot.mun.intercept&&autoSams.length)B.checkIntercept(shot,false,autoSams);
  const samW=shot.mun.intercept&&!shot.intercepted?B.samWindows(shot).filter(w=>manSams.includes(w.sam)):[];
  const drW=manDR.length&&!shot.mun.recon?B.cramWindows(shot,manDR):[];
  const wins=[...samW,...drW].sort((a,b)=>a.t0-b.t0);
  if(wins.length){await banner(samW.length?'MINACCIA AEREA':'FUOCO IN ARRIVO',`${shot.mun.name} · ${samW.length?'difesa aerea':'difesa ravvicinata'} pronta`,750);startPlay(shot,'enemy',wins);return}
  if(manDR.length&&B.cramPk(shot)&&!shot.mun.recon)toast('Colpo nemico fuori dalla copertura della difesa ravvicinata',2200);
  if(shot.mun.intercept&&pSams.length&&!shot.engaged)toast(`${shot.mun.name} nemico fuori dalla copertura della contraerea`,2400);
  if(shot.mun.recon){await banner('Drone nemico in avvicinamento','',900);B.recon(shot,shot.paths[0]);S.play={shot,who:'enemy',P:shot.paths[0],res:[],kind:'drone'};finishPlay();return}
  await banner('FUOCO IN ARRIVO',t?`Obiettivo: ${t.name}`:'Bombardamento d\'area',700);
  if(!SET.cin){S.play={shot,who:'enemy',P:shot.paths[0],res:[],done:shot.paths.map(()=>false),kind:shot.kind,lastPos:shot.paths.map(p=>({...p.S[0]})),wall:0};
    shot.paths.forEach((P,i)=>onImpactPath(P,i));finishPlay();return}
  startPlay(shot,'enemy');
}
function nextTurn(){
  B.turn++;B.worldT+=60;const st=B.status();if(st){endBattle(st);return}
  if(S.smokeFx)S.smokeFx=S.smokeFx.filter(f=>{if(f.sm.until<B.turn){f.e.dead=true;return false}return true});
  for(const u of B.units)if(u.type==='treno')u.alive&&WD.syncUnit(u);
  toPlan();renderUnits();
}

/* ---------- fine partita ---------- */
function endBattle(st){
  S.state='end';['bUI','hud','fctl','bda','fpv'].forEach(id=>$(id).hidden=true);setViewOff(0);
  const win=st==='win';let stars=0;
  let cr=0;
  if(win&&B.mode==='campaign'){stars=B.stars();const k=S.misIdx;const prev=PROG[k]||0;cr=prev?(stars>prev?REWARD.mission/2+(stars-prev)*REWARD.star:REWARD.replay+stars*REWARD.replayStar):REWARD.mission+stars*REWARD.star;PROG[k]=Math.max(prev,stars);store.set('prog',PROG)}
  if(B.mode==='skirmish'){const dm=REWARD.diff[B.cfg.difficulty||'veterano']||1;const kills=B.units.filter(u=>u.side==='enemy'&&!u.alive).length;cr=Math.round((REWARD.skirmish[B.cfg.size||'media']*(win?1:.25)+kills*REWARD.kill)*dm)}
  if(cr>0)earn(cr);
  $('endT').textContent=win?'Missione compiuta':'Missione fallita';$('endT').className=win?'good':'bad';
  $('endStars').innerHTML=B.mode==='campaign'?[1,2,3].map(i=>`<i class="${i<=stars?'on':''}">★</i>`).join(''):'';
  const o=B.objectives();
  $('endStats').innerHTML=`<div><small>Turni</small><b>${B.turn}</b></div><div><small>Colpi</small><b>${B.fired}</b></div><div><small>Unità perse</small><b>${B.lost}</b></div><div><small>${o.label}</small><b>${o.done}/${o.total}</b></div>`;
  $('endCr').innerHTML=cr>0?`<b class="num">+${fmtInt(cr)}</b> crediti · totale <span class="num">${fmtInt(PROFILE.cr)}</span>`:'';
  $('endNote').textContent=B.mode==='campaign'?(win?(stars<3?`Per 3 stelle: vinci entro ${B.mis.par} turni senza perdere unità.`:'Valutazione massima.'):'Riprova cambiando tattica: muovi i pezzi individuati, usa la ricognizione.'):'';
  const next=B.mode==='campaign'&&win&&S.misIdx<MISSIONS.length-1;
  $('endNext').hidden=!next;$('endNext').onclick=()=>{$('endScr').hidden=true;openBrief(S.misIdx+1)};
  $('endRetry').onclick=()=>{$('endScr').hidden=true;startBattle(S.cfg)};
  $('endMenu').onclick=()=>{$('endScr').hidden=true;quitToMenu()};
  $('endScr').hidden=false;
  S.orbit.focus.copy(S.camLook);
}
function quitToMenu(){crChip();$('defUI').hidden=true;['bUI','hud','fctl','bda','fpv','tgt','endScr'].forEach(id=>$(id).hidden=true);flightAudio(false);S.play=null;S.state='menu';setViewOff(0);menuScene();show('scrMenu')}

/* ---------- riflesso dell'obiettivo ---------- */
const FL=[...document.querySelectorAll('#flare i')];
function lensFlare(sp,fog){const el=$('flare');if(!sp||sp.k<.15||S.state==='end'){el.style.opacity=0;return}
  const W=innerWidth,H=innerHeight,cx=(sp.x+1)/2*W,cy=(1-sp.y)/2*H;const edge=1-Math.min(1,Math.max(Math.abs(sp.x),Math.abs(sp.y)));
  el.style.opacity=(sp.k*(1-fog)*clamp(edge*3,0,1)).toFixed(3);
  FL.forEach((d,i)=>{const t=[0,.35,.6,1.15,1.5][i];const x=cx+(W/2-cx)*t*2,y=cy+(H/2-cy)*t*2;d.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`})}
/* ---------- ciclo principale ---------- */
const clock=new THREE.Clock();S.shake=0;
function frame(){
  requestAnimationFrame(frame);
  const dt=Math.min(clock.getDelta(),.05);
  if(!WD){renderer.clear();return}
  if(S.state==='play'&&S.play)updatePlay(dt);
  else{
    // orbita
    const o=S.orbit;if(S.orbitUser>0)S.orbitUser-=dt;else o.ang+=dt*(S.state==='menu'?.03:.05);
    o.dist=lerp(o.dist,o.tDist,1-Math.exp(-dt*2));o.h=lerp(o.h,o.tH,1-Math.exp(-dt*2));
    const tp=V().set(o.focus.x+Math.sin(o.ang)*o.dist,o.focus.y+o.h,o.focus.z+Math.cos(o.ang)*o.dist);
    const g=WD.map.groundAt(tp.x,tp.z)+4;if(tp.y<g)tp.y=g;
    S.camPos.lerp(tp,1-Math.exp(-dt*2.2));S.camLook.lerp(o.focus,1-Math.exp(-dt*3));camera.up.set(0,1,0);
  }
  camera.position.copy(S.camPos);camera.lookAt(S.camLook);
  if(S.shake>0){camera.position.add(V().set(rv(),rv(),rv()).multiplyScalar(S.shake*(S.state==='play'&&S.play&&S.play.phase==='launch'?.3:1.2)));S.shake=Math.max(0,S.shake-dt*1.5)}
  camera.updateMatrixWorld();
  const fo=$('flash');if(+fo.style.opacity>0)fo.style.opacity=Math.max(0,+fo.style.opacity-dt*2.5);
  const focus=S.state==='play'&&S.play?(S.play.impactPos||camera.position):S.orbit.focus;
  WD.update(dt,camera.position,V().copy(S.camLook));
  // nebbia dentro le nubi
  const cd=WD.sky.cloudDensity(camera.position);S.fog=lerp(S.fog||0,cd,.25);$('fogov').style.opacity=(S.fog*.92).toFixed(3);
  lensFlare(WD.sky.sunScreen(camera,WD.map),S.fog);
  if(composer){if(camPass){camPass.uniforms.uExpo.value=renderer.toneMappingExposure;camPass.uniforms.uTime.value=performance.now()/1000}composer.render()}else renderer.render(WD.scene,camera);
}

/* ---------- menu e schermate ---------- */
function menuScene(){
  if(WD&&S.menuWorld)return;
  if(WD){WD.dispose();WD=null}
  const bi=pick(Math.random,Object.keys(BIOMES));const wx=pick(Math.random,BIOMES[bi].weathers);const tm=pick(Math.random,['alba','giorno','tramonto']);
  B=new Battle({mode:'range',biome:bi,weather:wx,time:tm,weapon:'ob155',seed:(Math.random()*1e6)|0});
  WD=new World(B,Q,renderer);setupPost(WD.scene);S.menuWorld=true;
  const u=B.launchers('player')[0];S.orbit.focus.set(u.x,u.y+3,u.z);S.orbit.tDist=38;S.orbit.tH=10;S.orbit.dist=60;S.orbit.h=30;S.camPos.set(u.x+60,u.y+40,u.z);S.camLook.copy(S.orbit.focus);
  WD.aimUnit(u,bearing(-u.x,-15000-u.z),18);
}
function totalStars(){return Object.values(PROG).reduce((a,b)=>a+b,0)}
function unlockedIdx(){let i=0;while(i<MISSIONS.length&&PROG[i])i++;return i}
function renderCampaign(){
  const un=unlockedIdx();let h=`<div class="eyebrow">Stelle ${totalStars()} / ${MISSIONS.length*3}</div>`;
  CHAPTERS.forEach((c,ci)=>{const ms=MISSIONS.map((m,i)=>({m,i})).filter(o=>o.m.ch===ci);
    h+=`<section class="chap"><h3><span>Capitolo ${ci+1}</span>${c.name}</h3><p>${c.intro}</p><div class="mlist">`;
    ms.forEach(({m,i})=>{const lock=i>un;const st=PROG[i]||0;h+=`<button class="mis${lock?' lock':''}" data-i="${i}" ${lock?'disabled':''}><b>${i+1}. ${m.title}</b><span>${BIOMES[m.biome].name} · ${WEATHERS[m.weather].name}</span><i>${lock?'Bloccata':'★'.repeat(st)+'☆'.repeat(3-st)}</i></button>`});
    h+='</div></section>'});
  $('campList').innerHTML=h;$('campList').querySelectorAll('.mis').forEach(b=>b.onclick=()=>{sfxClick();openBrief(+b.dataset.i)});
}
function openBrief(i){
  const m=MISSIONS[i];S.misIdx=i;show('scrBrief');
  $('brCh').textContent=`Capitolo ${m.ch+1} · ${CHAPTERS[m.ch].name}`;$('brTitle').textContent=m.title;
  $('brChips').innerHTML=[BIOMES[m.biome].name,WEATHERS[m.weather].name,TIMES[m.time].name,m.ai?'Il nemico risponde al fuoco':'Bersagli statici',`3 stelle entro ${m.par} turni`].map(s=>`<span class="chip">${s}</span>`).join('');
  $('brText').textContent=m.brief;
  const fl=g=>g.map(([t,n])=>`<li><b>${n}×</b> ${UNIT_TYPES[t].name}</li>`).join('');
  $('brForces').innerHTML=`<div><h4>Le tue forze</h4><ul>${fl(m.player)}</ul></div><div><h4>Intelligence sul nemico</h4><ul>${m.intel==='none'?'<li>Posizioni sconosciute</li>':fl(m.enemy.filter(g=>m.intel==='all'||g[3]==='obj'))}</ul></div>`;
  const newW=[];for(const[k,v]of Object.entries(UNLOCK))if(v===i)newW.push(MUNITIONS[k].name);
  const newU=m.player.map(g=>g[0]).filter(t=>!MISSIONS.slice(0,i).some(q=>q.player.some(g=>g[0]===t)));
  $('brNew').innerHTML=(newU.length||newW.length)?`<b>Nuovo:</b> ${[...newU.map(t=>UNIT_TYPES[t].name),...newW].join(', ')}`:'';
  $('brStart').onclick=()=>startBattle({mode:'campaign',mission:m,misIdx:i,biome:m.biome,weather:m.weather,time:m.time,seed:m.seed*7+3,difficulty:store.get('diff','veterano')});
}
function chipGroup(id,opts,cur,cb){const el=$(id);el.innerHTML=opts.map(([k,l])=>`<button data-k="${k}" class="${k===cur?'on':''}">${l}</button>`).join('');el.querySelectorAll('button').forEach(b=>b.onclick=()=>{sfxClick();el.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));cb(b.dataset.k)})}
const SK={biome:'pianura',weather:'nuvoloso',time:'giorno',difficulty:store.get('diff','veterano'),size:'media'};
function renderSkirm(){
  chipGroup('skBiome',Object.entries(BIOMES).map(([k,v])=>[k,v.name]),SK.biome,k=>{SK.biome=k;if(!BIOMES[k].weathers.includes(SK.weather))SK.weather=BIOMES[k].weathers[0];renderSkirm()});
  chipGroup('skWx',BIOMES[SK.biome].weathers.map(k=>[k,WEATHERS[k].name]),SK.weather,k=>SK.weather=k);
  chipGroup('skTime',Object.entries(TIMES).map(([k,v])=>[k,v.name]),SK.time,k=>SK.time=k);
  chipGroup('skDiff',Object.entries(DIFF).map(([k,v])=>[k,v.name]),SK.difficulty,k=>{SK.difficulty=k;store.set('diff',k)});
  chipGroup('skSize',[['piccola','Piccola'],['media','Media'],['grande','Grande']],SK.size,k=>SK.size=k);
}
const RG={biome:'pianura',weapon:'ob155'};
function renderRange(){
  chipGroup('rgBiome',Object.entries(BIOMES).map(([k,v])=>[k,v.name]),RG.biome,k=>RG.biome=k);
  chipGroup('rgWpn',Object.entries(WEAPONS).map(([k,v])=>[k,v.name]),RG.weapon,k=>RG.weapon=k);
}
function renderArsenal(){
  const un=unlockedIdx();let h='';
  for(const[k,u]of Object.entries(UNIT_TYPES)){if(u.role!=='launcher')continue;const W=WEAPONS[u.weapon];const first=MISSIONS.findIndex(m=>m.player.some(g=>g[0]===k));const lock=first>un;
    h+=`<article class="ars${lock?' lock':''}"><header><b>${u.name}</b><span>${u.code}</span></header><p>${W.name} · integrità ${u.hp} · ricarica ${u.reload} turn${u.reload===1?'o':'i'}</p><ul>`;
    for(const m of W.mun){const M=MUNITIONS[m];const r=weaponRange(u.weapon,m);h+=`<li><b>${M.short}</b> ${M.name}<span>${fmtD(r[0])}–${fmtD(r[1])}${M.power?` · potenza ${M.power}`:''}</span></li>`}
    h+=`</ul>${lock?`<em>Si sblocca nella missione ${first+1}</em>`:''}</article>`}
  $('arsList').innerHTML=h;
}
function renderSettings(){
  chipGroup('setQ',Object.entries(QUALITY).map(([k,v])=>[k,v.name]),SET.q,k=>{SET.q=k;store.set('q',k);Q=QUALITY[k];resize();toast('La qualità completa si applica alla prossima partita')});
  chipGroup('setAud',[['1','Attivo'],['0','Disattivato']],AUD.on?'1':'0',k=>{AUD.on=k==='1';store.set('audio',AUD.on);if(AUD.master)AUD.master.gain.value=AUD.on?1:0});
  chipGroup('setCin',[['1','Cinematica'],['0','Rapido']],SET.cin?'1':'0',k=>{SET.cin=k==='1';store.set('cin',SET.cin)});
  chipGroup('setDiff',Object.entries(DIFF).map(([k,v])=>[k,v.name]),store.get('diff','veterano'),k=>store.set('diff',k));
}
$('mCamp').onclick=()=>{audioInit();sfxClick();renderCampaign();show('scrCamp')};
$('mSkirm').onclick=()=>{audioInit();sfxClick();renderSkirm();show('scrSkirm')};
$('mRange').onclick=()=>{audioInit();sfxClick();renderRange();show('scrRange')};
$('mArs').onclick=()=>{sfxClick();renderArsenal();show('scrArs')};
$('mSet').onclick=()=>{sfxClick();renderSettings();show('scrSet')};
document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{sfxClick();show(b.dataset.back)});
$('skStart').onclick=()=>{S.misIdx=-1;startBattle({mode:'skirmish',deploy:true,biome:SK.biome,weather:SK.weather,time:SK.time,difficulty:SK.difficulty,size:SK.size})};
$('rgStart').onclick=()=>{S.misIdx=-1;const bi=RG.biome;startBattle({mode:'range',biome:bi,weather:BIOMES[bi].weathers[0],time:'giorno',weapon:RG.weapon})};
$('setReset').onclick=()=>{$('setConfirm').hidden=false};
$('setNo').onclick=()=>{$('setConfirm').hidden=true};
$('setYes').onclick=()=>{for(const k in PROG)delete PROG[k];store.set('prog',PROG);$('setConfirm').hidden=true;toast('Progressi azzerati')};

/* avvio */
const _sb=startBattle;
startBattle=function(cfg){S.menuWorld=false;S.mapFitted=false;_sb(cfg)};
resize();
setTimeout(()=>{try{menuScene()}catch(e){console.error(e)}S.state='menu';$('loading').hidden=true;show('scrMenu');frame()},50);
document.addEventListener('visibilitychange',()=>{if(!AUD.ctx)return;if(document.hidden)AUD.ctx.suspend();else AUD.ctx.resume()});
window.__G={S,startPlay,get R(){return renderer},get B(){return B},get WD(){return WD},get TM(){return TM},onMapTap,fire,MISSIONS,startBattle:(c)=>{if(c.mis!=null){const m=MISSIONS[c.mis];c=Object.assign({mode:"campaign",mission:m,misIdx:c.mis,biome:m.biome,weather:m.weather,time:m.time,seed:m.seed*7+3},c)}startBattle(c)}};
