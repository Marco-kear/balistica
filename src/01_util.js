/* ===================== UTILITÀ ===================== */
const $=id=>document.getElementById(id);
const D2R=Math.PI/180, R2D=180/Math.PI, G=9.80665, EARTH_R=6371000;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const fmtInt=n=>Math.round(n).toLocaleString('it-IT');
const fmtD=m=>m<1000?Math.round(m)+' m':(m/1000).toFixed(m<10000?2:1)+' km';
const norm360=a=>((a%360)+360)%360;
const CARD=['N','NE','E','SE','S','SO','O','NO'];
const cardinal=a=>CARD[Math.round(norm360(a)/45)%8];
const bearing=(dx,dz)=>norm360(Math.atan2(dx,-dz)*R2D);
const rv=()=>Math.random()-.5;
const store={get(k,d){try{const v=localStorage.getItem('bal2_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('bal2_'+k,JSON.stringify(v))}catch(e){}}};

/* hash intero identico in JS e GLSL (uint a 32 bit) */
function hash2(ix,iz,seed){
  let h=(Math.imul(ix|0,0x27d4eb2d)^Math.imul(iz|0,0x165667b1)^Math.imul(seed|0,0x1b873593))>>>0;
  h=Math.imul(h^(h>>>15),0x2c1b3c6d)>>>0;
  h=Math.imul(h^(h>>>12),0x297a2d39)>>>0;
  h=(h^(h>>>15))>>>0;
  return h/4294967295;
}
function vnoise(x,z,seed){
  const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz;
  const ux=fx*fx*(3-2*fx),uz=fz*fz*(3-2*fz);
  const a=hash2(ix,iz,seed),b=hash2(ix+1,iz,seed),c=hash2(ix,iz+1,seed),d=hash2(ix+1,iz+1,seed);
  return a+(b-a)*ux+(c-a)*uz+(a-b-c+d)*ux*uz;
}
const GLSL_NOISE=`
float hash2(int ix,int iz,int seed){
  uint h=(uint(ix)*0x27d4eb2du)^(uint(iz)*0x165667b1u)^(uint(seed)*0x1b873593u);
  h=(h^(h>>15u))*0x2c1b3c6du; h=(h^(h>>12u))*0x297a2d39u; h=h^(h>>15u);
  return float(h)/4294967295.;
}
float vnoise(vec2 p,int seed){
  vec2 fl=floor(p); ivec2 i=ivec2(fl); vec2 f=p-fl; vec2 u=f*f*(3.-2.*f);
  float a=hash2(i.x,i.y,seed),b=hash2(i.x+1,i.y,seed),c=hash2(i.x,i.y+1,seed),d=hash2(i.x+1,i.y+1,seed);
  return a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y;
}`;
/* fBm solo CPU, per la generazione macro */
function fbm(x,z,seed,oct){let s=0,a=.5,f=1,n=0;for(let i=0;i<oct;i++){s+=a*vnoise(x*f,z*f,seed+i*131);n+=a;a*=.5;f*=2.03}return s/n}
function ridged(x,z,seed,oct){let s=0,a=.5,f=1,n=0,w=1;for(let i=0;i<oct;i++){let v=1-Math.abs(vnoise(x*f,z*f,seed+i*71)*2-1);v*=v;s+=a*v*w;w=clamp(v*1.6,0,1);n+=a;a*=.5;f*=2.1}return s/n}
function makeNoise1(r){const v=new Float32Array(256);for(let i=0;i<256;i++)v[i]=r()*2-1;return x=>{const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return v[i&255]*(1-u)+v[(i+1)&255]*u}}
