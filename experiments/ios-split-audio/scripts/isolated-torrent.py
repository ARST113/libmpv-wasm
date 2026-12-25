"""Seed ONLY the bundled legal fixture to a disposable loopback MatriX instance.
No public trackers, DHT, PEX, upload, LPD or LAN discovery. No auth/changes on remote servers.
Strongly prefer running within a disposable local network namespace.
"""
from pathlib import Path
import hashlib, json, os, sys, time, struct, urllib.request, urllib.parse
from subprocess import run
BASE='http://127.0.0.1:18790'
def enc(val):
 if isinstance(val,int): return b'i'+str(val).encode()+b'e'
 if isinstance(val,str): val=val.encode()
 if isinstance(val,bytes): return str(len(val)).encode()+b':'+val
 if isinstance(val,list): return b'l'+b''.join(map(enc,val))+b'e'
 return b'd'+b''.join(enc(k)+enc(val[k]) for k in sorted(val))+b'e'
def req(path,obj):
 return urllib.request.urlopen(urllib.request.Request(BASE+path,data=json.dumps(obj).encode(),headers={'Content-Type':'application/json'}),timeout=10).read()
for _ in range(60):
 try: cfg=json.loads(req('/settings',{'action':'get'}));break
 except Exception:time.sleep(.25)
else: raise RuntimeError('No local TorrServer')
cfg.update({'RetrackersMode':0,'EnableDLNA':False,'EnableBonjour':False,'EnableRutorSearch':False,'DisableDHT':True,'DisablePEX':True,'DisableUPNP':True,'DisableUpload':True,'DisableUTP':True,'EnableIPv6':False,'EnableLPD':False,'PreloadCache':1,'UseDisk':True,'TorrentsSavePath':str(Path(sys.argv[1])/'pieces'),'RemoveCacheOnDrop':False,'CacheSize':32*1024*1024})
req('/settings',{'action':'set','sets':cfg});time.sleep(.8)
name='test-ac3.mp4';data=Path('public',name).read_bytes();block=65536
pad=(-len(data))%block
if pad<8:pad+=block
data+=struct.pack('>I',pad)+b'free'+bytes(pad-8)
info={'length':len(data),'name':name,'piece length':block,'pieces':b''.join(hashlib.sha1(data[i:i+block]).digest() for i in range(0,len(data),block)), 'private':1}
hh=hashlib.sha1(enc(info)).hexdigest()
cache=Path(sys.argv[1])/'pieces'/hh;cache.mkdir(parents=True,exist_ok=True)
for j,i in enumerate(range(0,len(data),block)):(cache/str(j)).write_bytes(data[i:i+block])
dest=Path(sys.argv[1])/'sample.torrent';dest.write_bytes(enc({'info':info}))
r=run(['curl','-f','--max-time','12','-sS','-F','file=@'+str(dest),BASE+'/torrent/upload'],capture_output=True,check=True)
d=json.loads(r.stdout);d=d[0] if isinstance(d,list) else d
assert hh==d['hash'], d.keys()
stream=BASE+'/stream/'+name+'?link='+hh+'&index=1&play'
def curl(method,args):return run(['curl','-fsS','--max-time','35',*method,'-H','Origin: http://127.0.0.1:8765',*args,stream],capture_output=True,check=True).stdout
h=curl(['-I'],[]).decode()
buf=curl([],['-r','1500-1599'])
assert buf==data[1500:1600], (len(buf),len(data))
print(json.dumps({'binary':urllib.request.urlopen(BASE+'/echo').read().decode()[:50],'private':True,'source':'verified complete LOCAL disk cache, no swarm; not a torrent throughput test','size':len(data),'head':h.splitlines()[0],'corsExposeContentRange':'Access-Control-Expose-Headers'.lower() in h.lower(),'sampleRange':'1500–1599 bytes match fixture','fixture':'H.264 / AC-3'}))
(Path(sys.argv[1])/'hash.txt').write_text(hh)

