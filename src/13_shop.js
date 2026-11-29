/* ===================== SCHIERAMENTO E NEGOZIO ===================== */
const DP={army:[],sel:-1,tm:null,budget:0};
function crChip(){document.querySelectorAll('.crv').forEach(e=>e.textContent=fmtInt(PROFILE.cr))}
function deployZone(){return{x0:B.x0-16000,x1:B.x0+16000,z0:2000,z1:24000}}
function autoPos(e){const d=(AI_DEPTH[e.type]||6)*.9,lat=Math.min(8000,500+d*300);
  for(let k=0;k<20;k++){const x=B.x0+(Math.random()-.5)*2*lat,z=d*1000+(Math.random()-.5)*1500;if(!B.map.isWater(x,z)&&!DP.army.some(q=>q!==e&&q.x!=null&&Math.hypot(q.x-x,q.z-z)<350)){e.x=x;e.z=z;return}}
  e.x=B.x0;e.z=d*1000}
function openDeploy(){
  S.state='deploy';DP.budget=BUDGET[B.cfg.size||'media'];
  const prev=S.lastArmy;DP.army=prev?prev.map(e=>({type:e.type,ammo:Object.assign({},e.ammo)})):[{type:'hq',ammo:{}},{type:'ob155',ammo:defaultLoad('ob155')},{type:'ob155',ammo:defaultLoad('ob155')},{type:'radar',ammo:{}}];
  DP.army=DP.army.filter(e=>unitUnlocked(e.type));DP.army.forEach(autoPos);DP.sel=-1;
  show('scrDeploy');
  setTimeout(()=>{DP.tm=new TacMap($('dmap'),B);DP.tm.resize();const z=deployZone();DP.tm.fit([{x:z.x0,z:z.z0},{x:z.x1,z:z.z1},{x:B.x0,z:-6000}],1.05);
    DP.tm.onTap=(w)=>deployTap(w);DP.tm.onChange=drawDeploy;renderDeploy()},30);
}
function deployTap(w){
  const e=DP.army[DP.sel];if(!e){
    // selezione del mezzo più vicino al tocco
    let bi=-1,bd=1e9;DP.army.forEach((q,i)=>{const d=Math.hypot(q.x-w.x,q.z-w.z);if(d<bd){bd=d;bi=i}});if(bi>=0&&bd*DP.tm.view.s<30){DP.sel=bi;renderDeploy()}else toast('Scegli un mezzo dall\'elenco, poi tocca la mappa');return}
  const z=deployZone();if(w.x<z.x0||w.x>z.x1||w.z<z.z0||w.z>z.z1){toast('Fuori dalla zona di schieramento (area blu)');return}
  if(B.map.isWater(w.x,w.z)){toast('Non puoi schierare in acqua');return}
  e.x=w.x;e.z=w.z;sfxClick();renderDeploy();
}
function drawDeploy(){
  const tm=DP.tm;if(!tm)return;tm.draw({impacts:[]});const g=tm.cv.getContext('2d'),dp=tm.dpr,z=deployZone();
  const a=tm.w2s(z.x0,z.z0),b=tm.w2s(z.x1,z.z1);g.fillStyle='rgba(91,155,255,.10)';g.strokeStyle='rgba(91,155,255,.7)';g.lineWidth=1.5*dp;g.setLineDash([6*dp,4*dp]);g.fillRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);g.strokeRect(a[0],a[1],b[0]-a[0],b[1]-a[1]);g.setLineDash([]);
  g.fillStyle='rgba(255,120,100,.8)';g.font=`600 ${10*dp}px Inter,system-ui`;g.textAlign='center';const f=tm.w2s(B.x0,-9000);g.fillText('TERRITORIO NEMICO',f[0],f[1]);
  DP.army.forEach((e,i)=>{if(e.x==null)return;const[x,y]=tm.w2s(e.x,e.z);const s=7*dp,def=UNIT_TYPES[e.type];
    if(def.aa){g.fillStyle='rgba(91,155,255,.08)';g.beginPath();g.arc(x,y,def.aa.r*tm.view.s*dp,0,7);g.fill()}
    g.fillStyle=i===DP.sel?'#e8b931':COL.pl;g.strokeStyle='rgba(0,0,0,.6)';g.beginPath();g.rect(x-s,y-s*.75,s*2,s*1.5);g.fill();g.stroke();
    g.fillStyle=i===DP.sel?'#17170e':'#fff';g.font=`700 ${8*dp}px Inter,system-ui`;g.fillText(def.code,x,y+3*dp)});
  g.textAlign='left';
}
function renderDeploy(){
  const spent=armyCost(DP.army),left=DP.budget-spent;
  $('dpBud').innerHTML=`<b class="num">${fmtInt(spent)}</b> / ${fmtInt(DP.budget)} punti · ${left>=0?`restano ${fmtInt(left)}`:`<em class="warn">oltre il budget di ${fmtInt(-left)}</em>`}`;
  $('dpBar').style.width=Math.min(100,spent/DP.budget*100)+'%';$('dpBar').classList.toggle('over',left<0);
  // catalogo
  const types=Object.keys(DEPLOY_COST).filter(t=>t!=='hq');
  $('dpCat').innerHTML=types.map(t=>{const ok=unitUnlocked(t),c=DEPLOY_COST[t];const aff=c<=left;
    return`<button class="uc cat${ok?'':' lock'}" data-t="${t}" ${ok&&aff?'':'disabled'}><b>${UNIT_TYPES[t].code}</b><span>${UNIT_TYPES[t].name}</span><small>${ok?fmtInt(c)+' punti':'Da sbloccare'}</small></button>`}).join('');
  $('dpCat').querySelectorAll('.cat').forEach(b=>b.onclick=()=>{sfxClick();const t=b.dataset.t;const e={type:t,ammo:defaultLoad(t)};autoPos(e);DP.army.push(e);DP.sel=DP.army.length-1;renderDeploy();toast('Tocca la mappa per spostarlo')});
  // elenco
  $('dpList').innerHTML=DP.army.map((e,i)=>{const def=UNIT_TYPES[e.type],W=WEAPONS[def.weapon];
    const muns=(W?W.mun:[]).concat(def.aa?['sam']:[]).concat(def.cram?['dr']:[]);
    const chips=muns.map(m=>{const ok=m==='sam'||m==='dr'||munUnlocked(m);const n=e.ammo[m]||0;const nm=m==='sam'?'Intercettori':m==='dr'?'Raffiche':MUNITIONS[m].short;
      return ok?`<span class="am"><button data-i="${i}" data-m="${m}" data-d="-1">−</button><i><b>${nm}</b> ${n}</i><button data-i="${i}" data-m="${m}" data-d="1">+</button></span>`:`<span class="am lock"><i><b>${nm}</b> da sbloccare</i></span>`}).join('');
    return`<div class="dpr${i===DP.sel?' on':''}" data-i="${i}"><div class="dph"><b>${def.code}</b><span>${def.name}</span><em class="num">${fmtInt(entryCost(e))}</em>${e.type!=='hq'?`<button class="rm" data-i="${i}" aria-label="Rimuovi">✕</button>`:''}</div>${chips?`<div class="ams">${chips}</div>`:''}</div>`}).join('');
  $('dpList').querySelectorAll('.dpr').forEach(r=>r.onclick=ev=>{if(ev.target.closest('button'))return;DP.sel=+r.dataset.i;renderDeploy()});
  $('dpList').querySelectorAll('.rm').forEach(b=>b.onclick=()=>{DP.army.splice(+b.dataset.i,1);DP.sel=-1;renderDeploy()});
  $('dpList').querySelectorAll('.am button').forEach(b=>b.onclick=()=>{const e=DP.army[+b.dataset.i],m=b.dataset.m,d=+b.dataset.d;const pk=PACK[m][0],def=defaultLoad(e.type)[m]||0;
    let n=(e.ammo[m]||0)+d*pk;n=clamp(n,def,AMMO_MAX[m]);if(d>0&&armyCost(DP.army)+PACK[m][1]>DP.budget&&n>(e.ammo[m]||0)){toast('Budget insufficiente');return}e.ammo[m]=n;sfxClick();renderDeploy()});
  const L=DP.army.filter(e=>UNIT_TYPES[e.type].role==='launcher');
  const ok=L.length>0&&left>=0;$('dpGo').disabled=!ok;
  $('dpHint').textContent=!L.length?'Serve almeno un lanciatore.':left<0?'Riduci mezzi o munizioni per rientrare nel budget.':DP.sel>=0?`${UNIT_TYPES[DP.army[DP.sel].type].name}: tocca la mappa nella zona blu per spostarlo.`:'Tocca un mezzo nell\'elenco o sulla mappa per spostarlo. Il nemico dispone dello stesso budget.';
  drawDeploy();
}
$('dpAuto').onclick=()=>{DP.army.forEach(autoPos);renderDeploy()};
$('dpIn').onclick=()=>DP.tm&&DP.tm.zoom(1.5);$('dpOut').onclick=()=>DP.tm&&DP.tm.zoom(1/1.5);
$('dpBack').onclick=()=>{S.lastArmy=DP.army.map(e=>({type:e.type,ammo:e.ammo}));B=null;menuScene();S.state='menu';show('scrSkirm')};
$('dpGo').onclick=()=>{
  S.lastArmy=DP.army.map(e=>({type:e.type,ammo:e.ammo}));hideScr();loading('Preparazione delle postazioni…');
  setTimeout(()=>{try{B.deployPlayer(DP.army.map(e=>({type:e.type,x:e.x,z:e.z,ammo:e.ammo})));launchView()}catch(err){console.error(err);$('loading').hidden=true;show('scrMenu');toast('Errore: '+err.message,4000)}},40)};

/* ---------- negozio ---------- */
let SHOP_TAB='units';
function renderShop(){
  crChip();document.querySelectorAll('#shopTabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===SHOP_TAB));
  let h='';
  if(SHOP_TAB==='units'){
    for(const[t,u]of Object.entries(UNIT_TYPES)){if(DEPLOY_COST[t]==null||t==='hq')continue;const ok=unitUnlocked(t),c=UNLOCK_CR[t];
      h+=`<article class="ars"><header><b>${u.name}</b><span>${u.code}</span></header><p>${u.weapon?WEAPONS[u.weapon].name+' · ':''}integrità ${u.hp} · schieramento ${DEPLOY_COST[t]} punti</p>
        ${ok?`<em class="okc">Disponibile</em>`:`<button class="btn buy" data-id="${t}" ${PROFILE.cr>=c?'':'disabled'}>Sblocca · ${fmtInt(c)} CR</button>`}</article>`}}
  else if(SHOP_TAB==='mun'){
    for(const[m,M]of Object.entries(MUNITIONS)){if(UNLOCK_CR[m]==null&&!FREE_MUN.includes(m))continue;const ok=munUnlocked(m),c=UNLOCK_CR[m];
      h+=`<article class="ars"><header><b>${M.name}</b><span>${M.short}</span></header><p>${M.desc}</p>${ok?`<em class="okc">Disponibile</em>`:`<button class="btn buy" data-id="${m}" ${PROFILE.cr>=c?'':'disabled'}>Sblocca · ${fmtInt(c)} CR</button>`}</article>`}}
  else if(SHOP_TAB==='upg'){
    for(const t of Object.keys(TIER)){if(!unitUnlocked(t))continue;const u=UNIT_TYPES[t];
      h+=`<article class="ars"><header><b>${u.name}</b><span>${u.code}</span></header><ul>`+Object.entries(UPG_TRACKS).map(([k,tr])=>{const l=upgLevel(t,k),c=upgCost(t,k);
        return`<li class="upr"><span><b>${tr.name}</b> <i class="dots">${[1,2,3].map(n=>`<s class="${n<=l?'on':''}"></s>`).join('')}</i><small>${tr.desc}</small></span>${c==null?'<em class="okc">Massimo</em>':`<button class="btn buyu" data-t="${t}" data-k="${k}" ${PROFILE.cr>=c?'':'disabled'}>${fmtInt(c)} CR</button>`}</li>`}).join('')+`</ul></article>`}}
  else{
    h+=`<p class="tag">I crediti si guadagnano giocando: missioni della campagna (di più la prima volta e con più stelle), battaglie vinte contro l'IA (di più a difficoltà alta), mezzi nemici distrutti.</p>`;
    h+=CR_PACKS.map(p=>`<article class="ars"><header><b>${p.label}</b><span>${p.tag||''}</span></header><p class="num">${fmtInt(p.cr)} crediti</p><button class="btn iap" data-id="${p.id}" ${IAP.available()?'':'disabled'}>${IAP.available()?'Acquista':'Disponibile nell\'app Android'}</button></article>`).join('');
    h+=`<p class="tag">Totale guadagnato giocando: <b class="num">${fmtInt(PROFILE.earned)}</b> crediti.</p>`;
  }
  $('shopList').innerHTML=h;
  $('shopList').querySelectorAll('.buy').forEach(b=>b.onclick=()=>{if(buyUnlock(b.dataset.id)){sfxTone(700,1200,.15,.08);toast('Sbloccato')}renderShop()});
  $('shopList').querySelectorAll('.buyu').forEach(b=>b.onclick=()=>{if(buyUpgrade(b.dataset.t,b.dataset.k)){sfxTone(700,1200,.15,.08);toast('Potenziamento acquistato')}renderShop()});
  $('shopList').querySelectorAll('.iap').forEach(b=>b.onclick=()=>{const p=CR_PACKS.find(q=>q.id===b.dataset.id);IAP.buy(p).then(()=>renderShop()).catch(()=>toast('Acquisto non completato'))});
}
document.querySelectorAll('#shopTabs button').forEach(b=>b.onclick=()=>{SHOP_TAB=b.dataset.t;sfxClick();renderShop()});
$('mShop').onclick=()=>{sfxClick();renderShop();show('scrShop')};
crChip();
