/* ===================== TRAME DEL TERRENO (generate, ripetibili senza cuciture) =====================
   Strati: 0 erba, 1 terra, 2 roccia, 3 sabbia, 4 neve, 5 chiome viste dall'alto, 6 filari/solchi.
   RGB = colore, A = altezza (per il rilievo fine). */
const TEX_N=512,TEX_L=7;const TERRA_MEAN=[];
const TERRA=(()=>{
  const N=TEX_N,data=new Uint8Array(N*N*4*TEX_L);
  const lat={};const L=(p,s)=>{const k=p+'_'+s;if(lat[k])return lat[k];const r=mulberry(s*977+p),a=new Float32Array(p*p);for(let i=0;i<a.length;i++)a[i]=r();return lat[k]=a};
  const vn=(u,v,p,s)=>{const a=L(p,s);const x=u*p,y=v*p;const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;const ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy);
    const i0=((ix%p)+p)%p,i1=(i0+1)%p,j0=((iy%p)+p)%p,j1=(j0+1)%p;const A=a[j0*p+i0],B=a[j0*p+i1],C=a[j1*p+i0],D=a[j1*p+i1];return A+(B-A)*ux+(C-A)*uy+(A-B-C+D)*ux*uy};
  const fb=(u,v,p,o,s)=>{let t=0,am=.5,n=0;for(let i=0;i<o;i++){t+=am*vn(u,v,p<<i,s+i);n+=am;am*=.5}return t/n};
  const put=(l,i,r,g,b,a)=>{const k=(l*N*N+i)*4;data[k]=clamp(r,0,255);data[k+1]=clamp(g,0,255);data[k+2]=clamp(b,0,255);data[k+3]=clamp(a,0,255)};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=x/N,v=y/N,i=y*N+x;
    // erba: macchie di colore, ciuffi fini, qualche zona secca
    {const m=fb(u,v,4,4,1),d=fb(u,v,8,3,2),f=vn(u,v,128,3),f2=vn(u,v,256,4);const h=f*.6+f2*.4;
      const dry=clamp((d-.58)*2.4,0,1);const k=.78+.4*m;
      put(0,i,(58+20*dry)*k*(.78+.44*h),(78+12*dry)*k*(.78+.44*h),(34+5*dry)*k*(.72+.44*h),h*255)}
    // terra: zolle e sassolini
    {const m=fb(u,v,4,4,11),c=fb(u,v,32,3,12),st=vn(u,v,192,13);const peb=st>.82?(st-.82)*5:0;const k=.75+.5*m;
      put(1,i,(104+50*c)*k+peb*70,(82+38*c)*k+peb*65,(58+26*c)*k+peb*55,(c*.7+peb)*255)}
    // roccia: strati, fratture, licheni
    {const w=fb(u,v,4,4,21);const strata=.5+.5*Math.sin((v*18+w*5)*Math.PI*2);const cr=Math.abs(fb(u,v,8,4,22)-.5);const crack=cr<.025?1-cr/.025:0;const lic=fb(u,v,16,3,23)>.66?1:0;const g=fb(u,v,64,3,24);
      const b=(95+45*strata+30*g)*(1-crack*.55);put(2,i,b*1.02+lic*8,b*.98+lic*14,b*.92-lic*6,(strata*.5+g*.5)*(1-crack)*255)}
    // sabbia: grana fine e increspature
    {const g=vn(u,v,256,31),m=fb(u,v,4,3,32);const rip=.5+.5*Math.sin((u*40+fb(u,v,8,2,33)*3)*Math.PI*2);const k=.85+.3*m;
      put(3,i,(206+20*g)*k*(.9+.1*rip),(182+18*g)*k*(.9+.1*rip),(138+14*g)*k*(.9+.1*rip),(rip*.6+g*.4)*255)}
    // neve: avvallamenti azzurrini e brillii
    {const m=fb(u,v,4,4,41),g=vn(u,v,256,42);const sp=g>.97?40:0;const k=.86+.16*m;
      put(4,i,232*k+sp,238*k+sp,246*k+sp*.9,m*255)}
    // filari/solchi (in scala di grigi, modulano il colore dei campi)
    {const w=fb(u,v,4,2,61);const row=.5+.5*Math.cos((u*64+w*.14)*Math.PI*2);const n=vn(u,v,128,62);const s=Math.pow(row,1.6)*.85+n*.15;
      put(6,i,s*255,s*255,s*255,s*255)}
  }
  // chiome viste dall'alto: corone tonde con ombreggiatura, sfumature diverse
  {const cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d');g.fillStyle='#16210f';g.fillRect(0,0,N,N);const r=mulberry(51);
    for(let k=0;k<620;k++){const x=r()*N,y=r()*N,rad=12+r()*26,hue=r();const base=[34+hue*22,58+hue*30,24+hue*10];
      for(const dx of[-N,0,N])for(const dy of[-N,0,N]){const cx=x+dx,cy=y+dy;if(cx<-rad||cx>N+rad||cy<-rad||cy>N+rad)continue;
        const gr=g.createRadialGradient(cx-rad*.2,cy-rad*.2,rad*.1,cx,cy,rad);gr.addColorStop(0,`rgb(${base[0]*1.5|0},${base[1]*1.45|0},${base[2]*1.4|0})`);gr.addColorStop(.7,`rgb(${base[0]|0},${base[1]|0},${base[2]|0})`);gr.addColorStop(1,'rgba(10,16,8,0)');
        g.fillStyle=gr;g.beginPath();g.arc(cx,cy,rad,0,7);g.fill()}}
    const im=g.getImageData(0,0,N,N).data;for(let i=0;i<N*N;i++){const k=i*4,lum=(im[k]+im[k+1]+im[k+2])/3;put(5,i,im[k],im[k+1],im[k+2],lum*2.2)}}
  const t=new THREE.DataArrayTexture(data,N,N,TEX_L);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;
  // colore medio lineare di ogni strato: serve a tingere le trame con i colori del bioma
  const lin=c=>{c/=255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)};
  TERRA_MEAN.length=0;for(let l=0;l<TEX_L;l++){let r=0,g=0,b=0;const o=l*N*N*4;for(let i=0;i<N*N;i+=7){r+=lin(data[o+i*4]);g+=lin(data[o+i*4+1]);b+=lin(data[o+i*4+2])}const n=Math.ceil(N*N/7);TERRA_MEAN.push(new THREE.Vector3(Math.max(.01,r/n),Math.max(.01,g/n),Math.max(.01,b/n)))}
  return t;
})();
