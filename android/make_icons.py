# Genera le icone dell'app (adattiva per Android 8+ e classica per le versioni precedenti)
import math, os
from PIL import Image, ImageDraw, ImageFilter
BG=(31,42,24); BRASS=(232,185,49); OLIVE=(92,110,58); DARK=(18,24,14)
def fg(S=432, ss=4):
    W=S*ss; im=Image.new('RGBA',(W,W),(0,0,0,0)); d=ImageDraw.Draw(im); c=W/2
    # mirino
    R=W*.30; lw=int(W*.018)
    d.ellipse([c-R,c-R,c+R,c+R],outline=BRASS+(255,),width=lw)
    for a in range(4):
        ang=a*math.pi/2; x0=c+math.cos(ang)*R*.62; y0=c+math.sin(ang)*R*.62; x1=c+math.cos(ang)*R*1.16; y1=c+math.sin(ang)*R*1.16
        d.line([x0,y0,x1,y1],fill=BRASS+(255,),width=lw)
    # traiettoria tratteggiata
    for i in range(9):
        t=i/8; x=c-R*1.05+t*R*1.9; y=c+R*.55-math.sin(t*math.pi)*R*1.05
        r=W*.011; d.ellipse([x-r,y-r,x+r,y+r],fill=(240,236,220,200))
    # proietto inclinato (ogiva + corpo + fascia)
    L=W*.36; Wd=W*.085; ang=-math.radians(40)
    def rot(px,py):
        return (c+px*math.cos(ang)-py*math.sin(ang), c+px*math.sin(ang)+py*math.cos(ang))
    body=[(-L*.5,-Wd/2),(L*.18,-Wd/2),(L*.18,Wd/2),(-L*.5,Wd/2)]
    d.polygon([rot(*p) for p in body],fill=OLIVE+(255,))
    og=[(L*.18,-Wd/2)]+[(L*.18+L*.32*math.sin(t*math.pi/2),-Wd/2*math.cos(t*math.pi/2)) for t in [i/12 for i in range(1,13)]]+[(L*.18+L*.32*math.sin(t*math.pi/2),Wd/2*math.cos(t*math.pi/2)) for t in [i/12 for i in range(11,-1,-1)]]
    d.polygon([rot(*p) for p in og],fill=(120,134,80,255))
    band=[(-L*.36,-Wd/2),(-L*.28,-Wd/2),(-L*.28,Wd/2),(-L*.36,Wd/2)]
    d.polygon([rot(*p) for p in band],fill=BRASS+(255,))
    hl=[(-L*.48,-Wd*.32),(L*.4,-Wd*.12),(L*.4,-Wd*.04),(-L*.48,-Wd*.2)]
    d.polygon([rot(*p) for p in hl],fill=(255,255,255,60))
    return im.resize((S,S),Image.LANCZOS)
def legacy(S, ss=4):
    W=S*ss; im=Image.new('RGBA',(W,W),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle([0,0,W-1,W-1],radius=int(W*.22),fill=BG+(255,))
    f=fg(int(W*1.35/ss)*ss//ss*1, 2).resize((int(W*1.35),int(W*1.35)),Image.LANCZOS)
    o=(W-f.size[0])//2; im.alpha_composite(f,(o,o))
    return im.resize((S,S),Image.LANCZOS)
dens={'mdpi':1,'hdpi':1.5,'xhdpi':2,'xxhdpi':3,'xxxhdpi':4}
for k,m in dens.items():
    os.makedirs(f'res/mipmap-{k}',exist_ok=True)
    fg(int(108*m)).save(f'res/mipmap-{k}/ic_launcher_fg.png')
    legacy(int(48*m)).save(f'res/mipmap-{k}/ic_launcher.png')
legacy(512).save('icon-512.png')
print('icone ok')
