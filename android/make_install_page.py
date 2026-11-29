# Genera la pagina d'installazione con l'APK (in uno zip) incorporato
import base64, hashlib, io, os, zipfile
from PIL import Image
apk=open('build/Balistica155.apk','rb').read()
sha=hashlib.sha256(apk).hexdigest()
buf=io.BytesIO()
with zipfile.ZipFile(buf,'w',zipfile.ZIP_STORED) as z:
    zi=zipfile.ZipInfo('Balistica155.apk',date_time=(2026,11,29,12,0,0));zi.compress_type=zipfile.ZIP_STORED;z.writestr(zi,apk)
zb=buf.getvalue()
ic=io.BytesIO();Image.open('icon-512.png').resize((192,192),Image.LANCZOS).save(ic,'PNG',optimize=True)
icon='data:image/png;base64,'+base64.b64encode(ic.getvalue()).decode()
tpl=open('install_page.tpl.html',encoding='utf-8').read()
mb=len(apk)/1048576
html=(tpl.replace('{{ICON}}',icon).replace('{{SIZE}}',f'{mb:.2f}'.replace('.',',')).replace('{{SHA}}',sha)
      .replace('{{VERSION}}',os.environ.get('VERSION_NAME','1.0')).replace('{{ZIPB64}}',base64.b64encode(zb).decode()))
os.makedirs('build',exist_ok=True);open('build/install.html','w',encoding='utf-8').write(html)
print('pagina ok',len(html)//1024,'KB sha',sha[:16])
