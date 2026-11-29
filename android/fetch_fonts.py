# Scarica una volta i caratteri (licenza OFL) per l'uso offline nell'app: solo i sottoinsiemi latin e latin-ext
import re, os, urllib.request, hashlib
UA={'User-Agent':'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'}
url='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Saira+Condensed:wght@500;600;700;800&display=swap'
css=urllib.request.urlopen(urllib.request.Request(url,headers=UA)).read().decode()
blocks=re.findall(r'/\* ([\w-]+) \*/\s*(@font-face\s*\{[^}]*\})',css)
os.makedirs('fonts',exist_ok=True);out=[]
for sub,b in blocks:
    if sub not in('latin','latin-ext'):continue
    u=re.search(r'url\((https://[^)]+)\)',b).group(1);name=hashlib.sha1(u.encode()).hexdigest()[:12]+'.woff2'
    if not os.path.exists('fonts/'+name):open('fonts/'+name,'wb').write(urllib.request.urlopen(urllib.request.Request(u,headers=UA)).read())
    out.append(f'/* {sub} */\n'+b.replace(u,name))
open('fonts/fonts.css','w').write('\n'.join(out))
print(len(out),'blocchi,',len([f for f in os.listdir('fonts') if f.endswith('.woff2')]),'file')
