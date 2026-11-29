# Prepara i file del gioco per l'app: pagina completa e three.js incluso (nessun download all'avvio)
import os, re, shutil, sys
ROOT=os.path.dirname(os.path.abspath(__file__)); GAME=os.path.join(ROOT,'..','index.html'); OUT=os.path.join(ROOT,'build','assets','www')
THREE=sys.argv[1]  # cartella del pacchetto npm three@0.160.0
shutil.rmtree(OUT,ignore_errors=True); os.makedirs(OUT)
s=open(GAME,encoding='utf-8').read()
s=s.replace('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js','./three/build/three.module.js')
s=s.replace('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/','./three/examples/jsm/')
assert 'cdn.jsdelivr' not in s
# caratteri inclusi nell'app al posto di Google Fonts
s=re.sub(r'<link rel="preconnect" href="https://fonts\.(googleapis|gstatic)\.com"[^>]*>','',s)
s=re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com/[^"]*">','<link rel="stylesheet" href="./fonts/fonts.css">',s)
assert 'fonts.googleapis' not in s
html='<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>Balistica 155</title></head><body>'+s+'</body></html>'
open(os.path.join(OUT,'index.html'),'w',encoding='utf-8').write(html)
os.makedirs(os.path.join(OUT,'three','build'))
shutil.copy(os.path.join(THREE,'build','three.module.js'),os.path.join(OUT,'three','build'))
shutil.copytree(os.path.join(ROOT,'fonts'),os.path.join(OUT,'fonts'))
for d in ['postprocessing','shaders','utils']:
    shutil.copytree(os.path.join(THREE,'examples','jsm',d),os.path.join(OUT,'three','examples','jsm',d))
print('www pronta', sum(os.path.getsize(os.path.join(dp,f)) for dp,_,fs in os.walk(OUT) for f in fs)//1024,'KB')
