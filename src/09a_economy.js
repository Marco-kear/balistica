/* ===================== ECONOMIA: crediti, sblocchi, potenziamenti, schieramento ===================== */
/* Due valute con ruoli distinti:
   - Crediti (CR): valuta permanente del profilo, si guadagna giocando e serve a sbloccare e potenziare.
   - Budget di schieramento (punti): uguale per entrambi gli schieramenti in ogni battaglia, così la partita resta equa
     anche contro chi ha speso di più. I crediti sbloccano opzioni, non comprano vittorie. */
const DEPLOY_COST={dr:260,mortaio:120,ob105:160,ob155:240,sp155:360,ob203:420,lrm:450,droni:300,crociera:600,balistico:800,radar:220,sam:350,hq:0};
const PACK={dr:[12,40],fumo:[3,30],mhe:[10,25],he:[10,30],er:[4,40],pg:[1,60],pen:[3,45],razzi:[2,70],razzoG:[1,80],msb:[1,250],mcr:[1,180],ricog:[1,40],vespa:[1,60],sam:[4,60]};
const BASE_LOAD={dr:24,mhe:20,he:15,razzi:2,msb:1,mcr:2,ricog:2,sam:8};
const AMMO_MAX={dr:48,fumo:9,mhe:60,he:50,er:16,pg:6,pen:12,razzi:8,razzoG:6,msb:3,mcr:6,ricog:6,vespa:6,sam:16};
const BUDGET={piccola:1300,media:2300,grande:3600};
const FREE_UNITS=['mortaio','ob105','ob155','radar','dr','sam','hq'];
const FREE_MUN=['mhe','he','razzi','msb','mcr','ricog'];
const UNLOCK_CR={fumo:350,sp155:800,lrm:1200,droni:1400,ob203:1600,crociera:2400,balistico:3500,er:500,pen:700,pg:1200,vespa:1300,razzoG:1500};
const TIER={dr:1,mortaio:.6,ob105:.8,ob155:1,sp155:1.2,ob203:1.3,lrm:1.4,droni:1.3,crociera:1.6,balistico:1.8,radar:.8,sam:1.2};
const UPG_TRACKS={pot:{name:'Potenza',desc:'+12% danni per livello'},int:{name:'Integrità',desc:'+20% resistenza per livello'},pre:{name:'Precisione',desc:'−15% dispersione per livello'}};
const UPG_COST=[400,900,1800];
const REWARD={skirmish:{piccola:300,media:500,grande:800},diff:{recluta:.6,veterano:1,esperto:1.6},kill:30,mission:300,star:150,replay:60,replayStar:30};
const CR_PACKS=[{id:'cr_s',cr:2000,label:'Cassa piccola'},{id:'cr_m',cr:5500,label:'Cassa media',tag:'+10%'},{id:'cr_l',cr:12000,label:'Cassa grande',tag:'+20%'}];

const PROFILE=Object.assign({cr:500,units:[],mun:[],upg:{},earned:0},store.get('profile',{}));
function saveProfile(){store.set('profile',PROFILE)}
function campaignDone(){const p=store.get('prog',{});return Object.keys(p).filter(k=>p[k]>0).map(Number)}
function unitUnlocked(t){if(FREE_UNITS.includes(t)||PROFILE.units.includes(t))return true;const done=campaignDone();return done.some(i=>MISSIONS[i]&&MISSIONS[i].player.some(g=>g[0]===t))}
function munUnlocked(m){if(FREE_MUN.includes(m)||PROFILE.mun.includes(m))return true;const u=UNLOCK[m];return u!=null&&campaignDone().some(i=>i>=u)}
function upgLevel(t,k){return(PROFILE.upg[t]&&PROFILE.upg[t][k])||0}
function upgCost(t,k){const l=upgLevel(t,k);return l>=3?null:Math.round(UPG_COST[l]*(TIER[t]||1)/10)*10}
function spend(n){if(PROFILE.cr<n)return false;PROFILE.cr-=n;saveProfile();return true}
function buyUnlock(id){const c=UNLOCK_CR[id];if(c==null||!spend(c))return false;(UNIT_TYPES[id]?PROFILE.units:PROFILE.mun).push(id);saveProfile();return true}
function buyUpgrade(t,k){const c=upgCost(t,k);if(c==null||!spend(c))return false;PROFILE.upg[t]=PROFILE.upg[t]||{};PROFILE.upg[t][k]=upgLevel(t,k)+1;saveProfile();return true}
function earn(n){PROFILE.cr+=n;PROFILE.earned+=n;saveProfile()}

/* dotazione e costi di un mezzo nello schieramento */
function baseMun(t){const W=WEAPONS[UNIT_TYPES[t].weapon];return W?W.mun[0]:null}
function defaultLoad(t){const o={};const b=baseMun(t);if(b)o[b]=BASE_LOAD[b];if(UNIT_TYPES[t].aa)o.sam=BASE_LOAD.sam;if(UNIT_TYPES[t].cram)o.dr=BASE_LOAD.dr;return o}
function loadCost(t,load){let c=0;const def=defaultLoad(t);for(const[m,n]of Object.entries(load)){const extra=Math.max(0,n-(def[m]||0));if(extra>0)c+=Math.ceil(extra/PACK[m][0])*PACK[m][1]}return c}
function entryCost(e){return DEPLOY_COST[e.type]+loadCost(e.type,e.ammo)}
function armyCost(a){return a.reduce((s,e)=>s+entryCost(e),0)}

/* esercito dell'IA: stesso budget, composizione ragionata con un po' di varietà */
const AI_DEPTH={dr:8,mortaio:2.5,ob105:5,ob155:6,sp155:6,ob203:7,lrm:9,droni:8,crociera:15,balistico:20,radar:9,sam:12,hq:16};
function aiArmy(budget,rnd,size){
  const army=[{type:'hq',ammo:{}}];let left=budget;
  const add=(t)=>{if(DEPLOY_COST[t]>left)return false;army.push({type:t,ammo:defaultLoad(t)});left-=DEPLOY_COST[t];return true};
  add(rnd()<.6?'ob155':'sp155');add('radar');if(size!=='piccola')add('sam');
  const pool=[['ob155',3],['sp155',3],['ob105',1],['lrm',2],['droni',1.5],['ob203',1.5],['crociera',.8],['balistico',.6],['mortaio',.5],['dr',.7]];
  const lim={crociera:1,balistico:1,droni:1,mortaio:1,lrm:2,dr:1};
  for(let guard=0;guard<30&&left>Math.max(200,budget*.18);guard++){
    const opts=pool.filter(([t])=>DEPLOY_COST[t]<=left*.8&&army.filter(e=>e.type===t).length<(lim[t]||3));if(!opts.length)break;
    const tot=opts.reduce((s,o)=>s+o[1],0);let x=rnd()*tot,pick=opts[0][0];for(const o of opts){x-=o[1];if(x<=0){pick=o[0];break}}add(pick)}
  // munizioni con il resto del budget
  for(let guard=0;guard<40&&left>20;guard++){const L=army.filter(e=>baseMun(e.type));if(!L.length)break;const e=L[Math.floor(rnd()*L.length)];
    const W=WEAPONS[UNIT_TYPES[e.type].weapon];const ms=W.mun.filter(m=>!MUNITIONS[m].smoke&&(e.ammo[m]||0)<AMMO_MAX[m]);if(!ms.length)continue;const m=ms[Math.floor(rnd()*ms.length)];
    if(PACK[m][1]>left)continue;e.ammo[m]=Math.min(AMMO_MAX[m],(e.ammo[m]||0)+PACK[m][0]);left-=PACK[m][1]}
  return army;
}
/* acquisti con denaro reale: predisposti per l'app Android (Google Play Billing tramite un wrapper nativo). */
const IAP={available(){return!!(window.NativeBilling&&window.NativeBilling.purchase)},
  buy(pack){if(!this.available())return Promise.reject(new Error('non disponibile'));return window.NativeBilling.purchase(pack.id).then(ok=>{if(ok)earn(pack.cr);return ok})}};
