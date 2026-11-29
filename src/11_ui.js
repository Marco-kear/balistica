/* ===================== INTERFACCIA: mappa tattica, grafici, schermate ===================== */
const COL={pl:'#5b9bff',en:'#ff5a4a',sus:'#ffb03a',dead:'#7d827a',aim:'#e8b931',route:'#6fd3e8',sam:'rgba(255,90,74,.13)',samP:'rgba(91,155,255,.10)'};
const ICON_CODE=t=>UNIT_TYPES[t].code;

class TacMap{
  constructor(cv,battle){
    this.cv=cv;this.b=battle;this.map=battle.map;this.view={x:0,z:0,s:.01};this.ptr=new Map();this.moved=false;this.onTap=null;this.onChange=null;
    this.buildBase();this.bind();
  }
  buildBase(){
    const map=this.map,N=512,cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d');const img=g.createImageData(N,N);
    const L=map.L,c=L/N,H=new Float32Array(N*N);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=map.cx-L/2+(i+.5)*c,z=map.cz-L/2+(j+.5)*c;H[j*N+i]=map.riverCarve(x,z,map.hmSample(x,z)[0])}
    const B=map.B,hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
    const gA=hex(B.grass[0]),gB=hex(B.grass[1]),sand=hex(B.sand),rock=hex(B.rock),snow=hex(B.snow);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const k=j*N+i,h=H[k],hl=H[j*N+Math.max(0,i-1)],hu=H[Math.max(0,j-1)*N+i];
      const sh=clamp(.82+((hl-h)+(hu-h))/c*3.2,.45,1.35);
      const x=map.cx-L/2+(i+.5)*c,z=map.cz-L/2+(j+.5)*c;const m=map.macroAt(x,z);
      let col=gA.map((v,q)=>lerp(v,gB[q],.4+m[3]*.4));
      col=col.map((v,q)=>lerp(v,[70,90,50][q]*(B.frozen?2.4:1),m[0]*.6));
      if(m[2]>.4)col=col.map((v,q)=>lerp(v,[110,108,104][q],.7));
      const sl=Math.abs(hl-h)/c+Math.abs(hu-h)/c;if(sl>.35)col=col.map((v,q)=>lerp(v,rock[q],.7));
      if(h>B.snowline)col=snow.slice();
      if(map.water!=null&&h<map.water){const d=clamp((map.water-h)/40,0,1);col=B.frozen?[200,214,224]:[lerp(60,20,d),lerp(110,60,d),lerp(130,95,d)]}
      else if(map.water!=null&&h<map.water+3)col=sand.slice();
      img.data[k*4]=clamp(col[0]*sh,0,255);img.data[k*4+1]=clamp(col[1]*sh,0,255);img.data[k*4+2]=clamp(col[2]*sh,0,255);img.data[k*4+3]=255;
    }
    g.putImageData(img,0,0);
    const toPx=(x,z)=>[(x-map.cx+L/2)/c,(z-map.cz+L/2)/c];
    map.lines.forEach((l,i)=>{g.beginPath();for(let u=Math.max(l.from,-90000);u<=Math.min(l.to,90000);u+=400){const p=map.linePoint(i,u);const q=toPx(p.x,p.z);u===Math.max(l.from,-90000)?g.moveTo(q[0],q[1]):g.lineTo(q[0],q[1])}
      if(l.type===2){g.strokeStyle=map.water!=null?(B.frozen?'#d6e2ea':'#3f7392'):'#c8ab78';g.lineWidth=Math.max(1.2,l.w/c*1.6)}else if(l.type===1){g.strokeStyle='#2a2a2a';g.lineWidth=1.2;g.setLineDash([3,2])}else{g.strokeStyle='rgba(235,225,200,.75)';g.lineWidth=1}
      g.stroke();g.setLineDash([])});
    this.base=cv;this.baseC=c;
  }
  fit(pts,pad=1.25){let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const p of pts){a=Math.min(a,p.x);b=Math.max(b,p.x);c=Math.min(c,p.z);d=Math.max(d,p.z)}
    const W=this.cv.clientWidth,H=this.cv.clientHeight;const span=Math.max(b-a,(d-c)*W/H,3000)*pad;this.view.x=(a+b)/2;this.view.z=(c+d)/2;this.view.s=W/span}
  w2s(x,z){const W=this.cv.width,H=this.cv.height,dp=this.dpr;return[W/2+(x-this.view.x)*this.view.s*dp,H/2+(z-this.view.z)*this.view.s*dp]}
  s2w(px,py){const W=this.cv.clientWidth,H=this.cv.clientHeight;return{x:this.view.x+(px-W/2)/this.view.s,z:this.view.z+(py-H/2)/this.view.s}}
  resize(){this.dpr=Math.min(2,window.devicePixelRatio||1);this.cv.width=this.cv.clientWidth*this.dpr;this.cv.height=this.cv.clientHeight*this.dpr}
  bind(){
    const cv=this.cv;cv.style.touchAction='none';
    cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);this.ptr.set(e.pointerId,{x:e.offsetX,y:e.offsetY});this.moved=false;this.start={x:e.offsetX,y:e.offsetY};this.pinch=null};
    cv.onpointermove=e=>{if(!this.ptr.has(e.pointerId))return;const p=this.ptr.get(e.pointerId);const dx=e.offsetX-p.x,dy=e.offsetY-p.y;
      if(this.ptr.size===1){if(Math.hypot(e.offsetX-this.start.x,e.offsetY-this.start.y)>6)this.moved=true;if(this.moved){this.view.x-=dx/this.view.s;this.view.z-=dy/this.view.s}}
      else if(this.ptr.size===2){this.moved=true;const ids=[...this.ptr.keys()];const o=this.ptr.get(ids[0]===e.pointerId?ids[1]:ids[0]);
        const d0=Math.hypot(p.x-o.x,p.y-o.y),d1=Math.hypot(e.offsetX-o.x,e.offsetY-o.y);if(d0>0){const mx=(e.offsetX+o.x)/2,my=(e.offsetY+o.y)/2;const w=this.s2w(mx,my);this.view.s=clamp(this.view.s*d1/d0,.0015,1.2);const w2=this.s2w(mx,my);this.view.x+=w.x-w2.x;this.view.z+=w.z-w2.z}}
      p.x=e.offsetX;p.y=e.offsetY;this.onChange&&this.onChange()};
    const up=e=>{if(!this.ptr.has(e.pointerId))return;this.ptr.delete(e.pointerId);if(!this.moved&&this.ptr.size===0&&this.onTap)this.onTap(this.s2w(e.offsetX,e.offsetY),e.offsetX,e.offsetY)};
    cv.onpointerup=up;cv.onpointercancel=e=>{this.ptr.delete(e.pointerId)};
    cv.onwheel=e=>{e.preventDefault();const w=this.s2w(e.offsetX,e.offsetY);this.view.s=clamp(this.view.s*(e.deltaY<0?1.15:.87),.0015,1.2);const w2=this.s2w(e.offsetX,e.offsetY);this.view.x+=w.x-w2.x;this.view.z+=w.z-w2.z;this.onChange&&this.onChange()};
  }
  zoom(f){this.view.s=clamp(this.view.s*f,.0015,1.2);this.onChange&&this.onChange()}
  /* disegno */
  draw(st){
    const g=this.cv.getContext('2d'),W=this.cv.width,H=this.cv.height,dp=this.dpr,map=this.map,b=this.b;
    g.setTransform(1,0,0,1,0,0);g.fillStyle='#1a1f1b';g.fillRect(0,0,W,H);
    const[ox,oy]=this.w2s(map.cx-map.L/2,map.cz-map.L/2);const sz=map.L*this.view.s*dp;
    g.imageSmoothingEnabled=true;g.drawImage(this.base,ox,oy,sz,sz);
    // griglia
    const kmPx=this.view.s*dp*1000;const step=kmPx>60?1000:kmPx>14?5000:10000;
    g.strokeStyle='rgba(255,255,255,.07)';g.lineWidth=1;g.beginPath();
    const tl=this.s2w(0,0),br=this.s2w(this.cv.clientWidth,this.cv.clientHeight);
    for(let x=Math.floor(tl.x/step)*step;x<br.x;x+=step){const p=this.w2s(x,0);g.moveTo(p[0],0);g.lineTo(p[0],H)}
    for(let z=Math.floor(tl.z/step)*step;z<br.z;z+=step){const p=this.w2s(0,z);g.moveTo(0,p[1]);g.lineTo(W,p[1])}g.stroke();
    g.font=`${10*dp}px Inter,system-ui`;g.fillStyle='rgba(255,255,255,.55)';g.fillText(`griglia ${step/1000} km`,8*dp,H-8*dp);
    g.fillText('N ↑',8*dp,14*dp);
    // coperture antiaeree note
    for(const u of b.units){if(!u.alive||!(u.def.aa||u.def.cram))continue;const vis=u.side==='player'||u.known===2;if(!vis)continue;const[x,y]=this.w2s(u.x,u.z);const RR=u.def.aa?u.def.aa.r:u.def.cram.r;
      g.fillStyle=u.def.cram?'rgba(240,138,60,.08)':u.side==='player'?COL.samP:COL.sam;g.strokeStyle=u.def.cram?(u.side==='player'?'rgba(240,138,60,.8)':'rgba(255,90,74,.6)'):u.side==='player'?'rgba(111,211,232,.75)':'rgba(255,90,74,.6)';g.lineWidth=1.6*dp;g.setLineDash([6*dp,4*dp]);g.beginPath();g.arc(x,y,RR*this.view.s*dp,0,7);g.fill();g.stroke();g.setLineDash([]);g.lineWidth=1}
    // gittata dell'arma selezionata
    if(st.rangeRing){const[x,y]=this.w2s(st.rangeRing.x,st.rangeRing.z);g.strokeStyle='rgba(232,185,49,.55)';g.lineWidth=1.2*dp;g.setLineDash([6*dp,5*dp]);g.beginPath();g.arc(x,y,st.rangeRing.max*this.view.s*dp,0,7);g.stroke();
      if(st.rangeRing.min>600){g.beginPath();g.arc(x,y,st.rangeRing.min*this.view.s*dp,0,7);g.stroke()}g.setLineDash([])}
    // rotta / linea di tiro
    if(st.line){g.strokeStyle=st.line.col||COL.aim;g.lineWidth=1.6*dp;g.beginPath();st.line.pts.forEach((p,i)=>{const q=this.w2s(p.x,p.z);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])});g.stroke();
      st.line.pts.slice(1,-1).forEach(p=>{const q=this.w2s(p.x,p.z);g.fillStyle=COL.route;g.beginPath();g.arc(q[0],q[1],4.5*dp,0,7);g.fill()})}
    // impatti precedenti
    for(const im of st.impacts||[]){const[x,y]=this.w2s(im.x,im.z);g.strokeStyle=im.side==='enemy'?'rgba(255,140,120,.9)':'rgba(255,255,255,.85)';g.lineWidth=1.4*dp;const s=3.5*dp;g.beginPath();g.moveTo(x-s,y-s);g.lineTo(x+s,y+s);g.moveTo(x+s,y-s);g.lineTo(x-s,y+s);g.stroke()}
    // previsione impatto
    if(st.pred){const[x,y]=this.w2s(st.pred.x,st.pred.z);g.strokeStyle=COL.aim;g.setLineDash([2*dp,2*dp]);g.lineWidth=1.5*dp;g.beginPath();g.arc(x,y,6*dp,0,7);g.stroke();g.setLineDash([])}
    // unità
    for(const u of b.units){
      let x=u.x,z=u.z,mode;
      if(u.side==='player')mode=u.alive?'pl':'dead';
      else{if(u.known===2)mode=u.alive?'en':'dead';else if(u.known===1&&u.alive)mode='sus';else continue}
      if(mode==='sus'){const[px,py]=this.w2s(u.sx,u.sz);g.strokeStyle=COL.sus;g.lineWidth=1.3*dp;g.setLineDash([4*dp,3*dp]);g.beginPath();g.arc(px,py,Math.max(9*dp,u.sr*this.view.s*dp),0,7);g.stroke();g.setLineDash([]);
        g.fillStyle=COL.sus;g.font=`700 ${11*dp}px Inter,system-ui`;g.textAlign='center';g.fillText('?',px,py+4*dp);g.textAlign='left';continue}
      const[px,py]=this.w2s(x,z);const s=(u.def.role==='target'||u.def.role==='hq'?8:7)*dp;
      g.fillStyle=mode==='pl'?COL.pl:mode==='en'?COL.en:COL.dead;g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=1*dp;
      g.beginPath();if(u.side==='player')g.rect(px-s,py-s*.75,s*2,s*1.5);else{g.moveTo(px,py-s);g.lineTo(px+s,py);g.lineTo(px,py+s);g.lineTo(px-s,py)}g.fill();g.stroke();
      if(u.tag==='obj'&&u.alive){g.strokeStyle='#ffd34a';g.lineWidth=1.5*dp;g.beginPath();g.arc(px,py,s*1.6,0,7);g.stroke()}
      if(mode==='dead'){g.strokeStyle='#222';g.lineWidth=2*dp;g.beginPath();g.moveTo(px-s,py-s*.7);g.lineTo(px+s,py+s*.7);g.stroke()}
      if(this.view.s*dp>.004||st.selUnit===u||st.selTarget===u){g.font=`600 ${8.5*dp}px Inter,system-ui`;g.fillStyle='#fff';g.textAlign='center';g.fillText(ICON_CODE(u.type),px,py+3*dp);
        if(this.view.s*dp>.012){g.fillStyle='rgba(255,255,255,.75)';g.font=`${8.5*dp}px Inter,system-ui`;g.fillText(u.name,px,py+s+10*dp)}g.textAlign='left'}
      if(st.selUnit===u){g.strokeStyle='#fff';g.lineWidth=2*dp;g.strokeRect(px-s-4*dp,py-s-4*dp,s*2+8*dp,s*2+8*dp)}
      if(u.alive&&u.hp<u.maxHp&&u.side==='player'||u.alive&&u.hp<u.maxHp&&u.known===2){const w=s*2,f=u.hp/u.maxHp;g.fillStyle='rgba(0,0,0,.6)';g.fillRect(px-w/2,py-s-7*dp,w,3*dp);g.fillStyle=f>.5?'#7fd36a':f>.25?'#f0b43c':'#e5483b';g.fillRect(px-w/2,py-s-7*dp,w*f,3*dp)}
    }
    // bersaglio scelto
    if(st.aim){const[x,y]=this.w2s(st.aim.x,st.aim.z);g.strokeStyle=COL.aim;g.lineWidth=2*dp;g.beginPath();g.arc(x,y,11*dp,0,7);g.moveTo(x-16*dp,y);g.lineTo(x-6*dp,y);g.moveTo(x+6*dp,y);g.lineTo(x+16*dp,y);g.moveTo(x,y-16*dp);g.lineTo(x,y-6*dp);g.moveTo(x,y+6*dp);g.lineTo(x,y+16*dp);g.stroke()}
    // vento
    const wd=(map.wind.wd+180)*D2R,cx=W-26*dp,cy=26*dp;g.strokeStyle=COL.route;g.fillStyle=COL.route;g.lineWidth=2*dp;
    const ex=cx+Math.sin(wd)*13*dp,ey=cy-Math.cos(wd)*13*dp;g.beginPath();g.moveTo(cx-Math.sin(wd)*13*dp,cy+Math.cos(wd)*13*dp);g.lineTo(ex,ey);g.stroke();
    g.beginPath();g.moveTo(ex,ey);g.lineTo(ex-Math.sin(wd-.5)*7*dp,ey+Math.cos(wd-.5)*7*dp);g.lineTo(ex-Math.sin(wd+.5)*7*dp,ey+Math.cos(wd+.5)*7*dp);g.fill();
    g.font=`${9*dp}px Inter,system-ui`;g.textAlign='center';g.fillText(map.wind.ws.toFixed(0)+' m/s',cx,cy+25*dp);g.textAlign='left';
  }
}

/* ---- grafici telemetria ---- */
function niceMax(v){if(v<=0)return 1;const p=Math.pow(10,Math.floor(Math.log10(v)));const n=v/p;return(n<=1?1:n<=1.5?1.5:n<=2?2:n<=2.5?2.5:n<=5?5:10)*p}
function drawChart(cv,xs,ys,fi,xmax,ymin,ymax,color,yt,lbl,xFmt,dp){
  const g=cv.getContext('2d'),W=cv.width,H=cv.height,d=dp;if(!W)return;g.clearRect(0,0,W,H);
  const L=24*d,R=4*d,T=4*d,B=13*d,pw=W-L-R,ph=H-T-B;const X=x=>L+x/xmax*pw,Y=y=>T+ph-(y-ymin)/((ymax-ymin)||1)*ph;
  g.font=`${7.5*d}px Inter,system-ui`;g.fillStyle='rgba(255,255,255,.85)';g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=d*.8;g.textAlign='right';g.textBaseline='middle';
  yt.forEach(v=>{g.beginPath();g.moveTo(L,Y(v));g.lineTo(W-R,Y(v));g.stroke();g.fillText(+v.toFixed(2)+'',L-3*d,Y(v))});
  g.textAlign='center';g.textBaseline='alphabetic';[0,xmax/2,xmax].forEach(v=>g.fillText(xFmt(v),X(v),H-4*d));
  g.font=`${6.5*d}px Inter,system-ui`;g.fillStyle='rgba(255,255,255,.7)';g.fillText(lbl,L+pw/2,H-.5*d);
  const n=xs.length;if(n<2)return;
  g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=1.2*d;g.beginPath();for(let i=0;i<n;i++){i?g.lineTo(X(xs[i]),Y(ys[i])):g.moveTo(X(xs[i]),Y(ys[i]))}g.stroke();
  const i0=Math.min(n-1,Math.floor(fi)),f=fi-i0;const px=i0+1<n?lerp(xs[i0],xs[i0+1],f):xs[n-1],py=i0+1<n?lerp(ys[i0],ys[i0+1],f):ys[n-1];
  g.strokeStyle=color;g.lineWidth=2*d;g.beginPath();for(let i=0;i<=i0;i++){i?g.lineTo(X(xs[i]),Y(ys[i])):g.moveTo(X(xs[i]),Y(ys[i]))}g.lineTo(X(px),Y(py));g.stroke();
  g.fillStyle='#fff';g.beginPath();g.arc(X(px),Y(py),2.6*d,0,7);g.fill();g.strokeStyle=color;g.lineWidth=1.2*d;g.stroke();
}
/* profilo traiettoria nel pannello di puntamento */
function drawProfile(cv,map,from,target,trace,dp){
  const g=cv.getContext('2d'),W=cv.width,H=cv.height;g.clearRect(0,0,W,H);if(!trace||trace.length<2)return null;
  const R=Math.hypot(target.x-from.x,target.z-from.z);const ux=(target.x-from.x)/R,uz=(target.z-from.z)/R;
  const N=90,terr=[];let ymax=0,ymin=1e9;for(let i=0;i<=N;i++){const d=R*1.05*i/N;const h=map.groundAt(from.x+ux*d,from.z+uz*d);terr.push(h);ymax=Math.max(ymax,h);ymin=Math.min(ymin,h)}
  for(const p of trace)ymax=Math.max(ymax,p.y);ymin=Math.min(ymin,from.y)-30;
  const X=d=>6*dp+d/(R*1.05)*(W-12*dp),Y=y=>H-10*dp-(y-ymin)/((ymax-ymin)||1)*(H-18*dp);
  g.fillStyle='rgba(120,130,100,.55)';g.beginPath();g.moveTo(X(0),H);terr.forEach((h,i)=>g.lineTo(X(R*1.05*i/N),Y(h)));g.lineTo(X(R*1.05),H);g.fill();
  let blocked=false;g.strokeStyle='#e8b931';g.lineWidth=1.6*dp;g.beginPath();
  trace.forEach((p,i)=>{const d=(p.x-from.x)*ux+(p.z-from.z)*uz;if(i?g.lineTo(X(d),Y(p.y)):g.moveTo(X(d),Y(p.y)));
    if(d>R*.03&&d<R*.97){const h=map.groundAt(p.x,p.z);if(h>p.y+5)blocked=true}});g.stroke();
  g.fillStyle='#e5483b';g.beginPath();g.arc(X(R),Y(target.y),3*dp,0,7);g.fill();
  g.fillStyle='rgba(255,255,255,.7)';g.font=`${8.5*dp}px Inter,system-ui`;g.fillText(`apogeo ${fmtInt(Math.max(...trace.map(p=>p.y)))} m`,8*dp,12*dp);
  if(blocked){g.fillStyle='#ff7a5a';g.font=`700 ${9*dp}px Inter,system-ui`;g.textAlign='right';g.fillText('IL RILIEVO BLOCCA LA TRAIETTORIA',W-6*dp,12*dp);g.textAlign='left'}
  return blocked;
}
function toast(s,ms=1600){const t=$('toast');t.textContent=s;t.style.opacity=1;clearTimeout(toast._t);toast._t=setTimeout(()=>t.style.opacity=0,ms)}
function banner(s,sub,ms=1800){const b=$('banner');b.innerHTML=`<b>${s}</b>${sub?`<span>${sub}</span>`:''}`;b.hidden=false;b.classList.remove('show');void b.offsetWidth;b.classList.add('show');clearTimeout(banner._t);return new Promise(res=>{banner._t=setTimeout(()=>{b.hidden=true;res()},ms)})}
function show(id){document.querySelectorAll('.scr').forEach(e=>e.hidden=e.id!==id)}
function hideScr(){document.querySelectorAll('.scr').forEach(e=>e.hidden=true)}
