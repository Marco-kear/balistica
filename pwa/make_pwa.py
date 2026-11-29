# Costruisce la versione web installabile (PWA) per iPhone/iPad e browser: pagina, three.js, caratteri,
# icone, manifest e service worker per l'uso offline. Uscita: build/site e build/Balistica155-web.zip
import os, re, sys, shutil, json, hashlib, zipfile, math
from PIL import Image, ImageDraw
ROOT=os.path.dirname(os.path.abspath(__file__)); GAME=os.path.join(ROOT,'..','index.html'); AND=os.path.join(ROOT,'..','android')
THREE=sys.argv[1]; OUT=os.path.join(ROOT,'build','site')
shutil.rmtree(os.path.join(ROOT,'build'),ignore_errors=True); os.makedirs(OUT)
s=open(GAME,encoding='utf-8').read()
s=s.replace('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js','./three/build/three.module.js').replace('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/','./three/examples/jsm/')
s=re.sub(r'<link rel="preconnect" href="https://fonts\.(googleapis|gstatic)\.com"[^>]*>','',s)
s=re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">','<link rel="stylesheet" href="./fonts/fonts.css">',s)
assert 'cdn.jsdelivr' not in s and 'fonts.googleapis' not in s
head='''<!doctype html><html lang="it"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<title>Balistica 155</title>
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#0b0f0a">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Balistica">
<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="./icons/icon-192.png">
<style>html,body{margin:0;background:#0b0f0a}#iosHint{position:fixed;left:max(12px,env(safe-area-inset-left,0px));right:max(12px,env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:99999;background:#18200f;color:#eef1e8;border:1px solid #2c3820;border-radius:14px;padding:12px 44px 12px 14px;font:14px/1.45 Inter,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)}#iosHint b{color:#e8b931}#iosHint button{position:absolute;top:6px;right:6px;width:34px;height:34px;border:0;border-radius:10px;background:transparent;color:#a6ae9b;font-size:20px}</style>
</head><body>'''
tail='''<div id="iosHint" hidden>Per installare il gioco: tocca <b>Condividi</b> (il quadrato con la freccia) e poi <b>Aggiungi alla schermata Home</b>.<button type="button" aria-label="Chiudi" id="iosHintX">×</button></div>
<script>
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
(function(){const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=navigator.standalone||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches;
  let seen=false;try{seen=localStorage.getItem('bal2_ioshint')==='1'}catch(e){}
  if(ios&&!standalone&&!seen){const h=document.getElementById('iosHint');h.hidden=false;document.getElementById('iosHintX').onclick=()=>{h.hidden=true;try{localStorage.setItem('bal2_ioshint','1')}catch(e){}}}})();
</script></body></html>'''
open(os.path.join(OUT,'index.html'),'w',encoding='utf-8').write(head+s+tail)
os.makedirs(os.path.join(OUT,'three','build'));shutil.copy(os.path.join(THREE,'build','three.module.js'),os.path.join(OUT,'three','build'))
for d in ['postprocessing','shaders','utils']:shutil.copytree(os.path.join(THREE,'examples','jsm',d),os.path.join(OUT,'three','examples','jsm',d))
shutil.copytree(os.path.join(AND,'fonts'),os.path.join(OUT,'fonts'))
# icone: Apple vuole un quadrato pieno (gli angoli li arrotonda iOS); "maskable" con il disegno nella zona sicura
os.makedirs(os.path.join(OUT,'icons'))
fg=Image.open(os.path.join(AND,'res','mipmap-xxxhdpi','ic_launcher_fg.png')).convert('RGBA')
def square(S,scale):
    im=Image.new('RGBA',(S,S),(31,42,24,255));f=fg.resize((int(S*scale),int(S*scale)),Image.LANCZOS);o=(S-f.size[0])//2;im.alpha_composite(f,(o,o));return im.convert('RGB')
square(180,1.3).save(os.path.join(OUT,'icons','apple-touch-icon.png'))
square(192,1.3).save(os.path.join(OUT,'icons','icon-192.png'))
square(512,1.3).save(os.path.join(OUT,'icons','icon-512.png'))
square(512,1.0).save(os.path.join(OUT,'icons','maskable-512.png'))
json.dump({"name":"Balistica 155","short_name":"Balistica","description":"Simulatore di artiglieria: campagna, battaglie contro l'IA e poligono.","lang":"it",
  "start_url":"./index.html","scope":"./","display":"fullscreen","display_override":["fullscreen","standalone"],"orientation":"portrait",
  "background_color":"#0b0f0a","theme_color":"#0b0f0a","icons":[{"src":"icons/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icons/icon-512.png","sizes":"512x512","type":"image/png"},{"src":"icons/maskable-512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},
  open(os.path.join(OUT,'manifest.webmanifest'),'w'),ensure_ascii=False,indent=1)
# service worker: tutto in cache alla prima visita, poi funziona offline; la versione cambia con i contenuti
files=[];h=hashlib.sha256()
for dp,_,fs in os.walk(OUT):
    for f in sorted(fs):
        p=os.path.relpath(os.path.join(dp,f),OUT).replace(os.sep,'/');files.append('./'+p);h.update(p.encode());h.update(open(os.path.join(dp,f),'rb').read())
files.sort();ver='balistica-'+h.hexdigest()[:12]
sw='''const V=%s,CORE=%s.concat(['./']);
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==location.origin)return;
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(hit=>hit||fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match('./index.html'))))});
'''%(json.dumps(ver),json.dumps(files))
open(os.path.join(OUT,'sw.js'),'w').write(sw)
z=zipfile.ZipFile(os.path.join(ROOT,'build','Balistica155-web.zip'),'w',zipfile.ZIP_DEFLATED)
for dp,_,fs in os.walk(OUT):
    for f in fs:z.write(os.path.join(dp,f),os.path.relpath(os.path.join(dp,f),OUT))
z.close()
print('sito pronto:',len(files),'file,',ver,',zip',os.path.getsize(os.path.join(ROOT,'build','Balistica155-web.zip'))//1024,'KB')
