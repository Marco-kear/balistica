# Allinea a 4 byte i dati dei file non compressi (come zipalign): richiesto da Android 11+ per resources.arsc
import sys, zipfile, struct
src,dst=sys.argv[1],sys.argv[2]
zi=zipfile.ZipFile(src);zo=zipfile.ZipFile(dst,'w')
for i in zi.infolist():
    data=zi.read(i.filename);n=zipfile.ZipInfo(i.filename,date_time=i.date_time);n.compress_type=i.compress_type;n.external_attr=i.external_attr
    if i.compress_type==zipfile.ZIP_STORED:
        off=zo.fp.tell()+30+len(i.filename.encode());pad=(-(off+6))%4
        n.extra=struct.pack('<HHH',0xD935,2+pad,4)+b'\0'*pad
    zo.writestr(n,data)
zo.close()
for i in zipfile.ZipFile(dst).infolist():
    if i.compress_type==zipfile.ZIP_STORED:
        f=open(dst,'rb');f.seek(i.header_offset);h=f.read(30);nl,el=struct.unpack('<HH',h[26:30]);assert (i.header_offset+30+nl+el)%4==0,i.filename
print('allineato')
