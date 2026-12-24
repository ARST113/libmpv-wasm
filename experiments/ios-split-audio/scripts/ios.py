"""Exercise actual Mobile Safari via Apple's W3C safaridriver, not desktop WebKit."""
import json, os, time, urllib.request, urllib.error, subprocess, sys
from pathlib import Path
base='http://127.0.0.1:4444'
def cmd(path,body=None,method=None):
    data=None if body is None else json.dumps(body).encode()
    q=urllib.request.Request(base+path,data=data,headers={'Content-Type':'application/json'},method=method)
    try:
        with urllib.request.urlopen(q,timeout=125) as f: r=json.load(f)
    except urllib.error.HTTPError as ex: raise RuntimeError(ex.read().decode()[:2000]) from ex
    v=r.get('value',r)
    if isinstance(v,dict) and 'error' in v:raise RuntimeError(str(v)[:2000])
    return v
for attempt in range(60):
    try:cmd('/status');break
    except Exception:time.sleep(1)
s=cmd('/session',{'capabilities':{'alwaysMatch':{'browserName':'safari','platformName':'iOS','safari:useSimulator':True,'safari:deviceUDID':os.environ['UDID']}}})
sid=s['sessionId']; root='/session/'+sid; caps=s['capabilities']
def js(script,args=[]):return cmd(root+'/execute/sync',{'script':script,'args':args})
def report():return js('return window.spike && window.spike.report()')
def click(selector):
    el=cmd(root+'/element',{'using':'css selector','value':selector});key='element-6066-11e4-a52e-4f735466cecf'
    cmd(root+'/element/'+el[key]+'/click',{})
history=[];ps=[]
def save():Path('report-ios.json').write_text(json.dumps({'capabilities':caps,'checkpoints':history,'simulatorProcesses':ps},indent=2))
def check(name,condition,limit=25):
    start=time.monotonic();last=None
    while time.monotonic()-start<limit:
        last=report()
        if last and last['error']:raise RuntimeError(str(last))
        if last and condition(last):history.append({'event':name,'report':last});save();return last
        time.sleep(.25)
    raise RuntimeError(name+': '+str(last))
try:
    # First prove this runtime can present an ordinary video without any MSE/WASM.
    cmd(root+'/url',{'url':'http://127.0.0.1:8765/'})
    js("""let v=document.querySelector('video');v.src='/test-h264-videoonly.mp4';v.muted=true;
    const b=document.createElement('button');b.id='native-control';b.textContent='Control';b.onclick=()=>v.play().catch(e=>window.ctrlErr=String(e));document.body.prepend(b);
    window.ctrlFrames=0;if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(()=>window.ctrlFrames++);return true""")
    click('#native-control');deadline=time.monotonic()+18
    while time.monotonic()<deadline and not js("return document.querySelector('video').currentTime>.5"):time.sleep(.2)
    ctrl=js("""const v=document.querySelector('video');return {position:v.currentTime,ready:v.readyState,width:v.videoWidth,error:window.ctrlErr||v.error?.message||null,
        rvfc:window.ctrlFrames,userAgent:navigator.userAgent,managed:!!window.ManagedMediaSource}""")
    history.append({'event':'native-h264-control','result':ctrl});save();assert ctrl['position']>.5 and ctrl['width']>0,ctrl
    # Test the normal decoder path separately before forcing the experimental path.
    for native_file in ['test-ac3.mp4','test-native-eac3.mp4']:
        cmd(root+'/url',{'url':'http://127.0.0.1:8765/'})
        js("document.querySelector('#mode').value='auto';document.querySelector('#url').value='http://127.0.0.1:8765/'+arguments[0];return true",[native_file]);click('#start')
        result=check('native-first '+native_file,lambda r:r['position']>.8 and not r['paused'],40)
        assert result['mode'] in ('native','native-video + wasm-pcm'),result
    for fixture in ['mp4','mkv']:
        cmd(root+'/url',{'url':'http://127.0.0.1:8765/?fixture='+fixture})
        end=time.monotonic()+15
        while not js('return Boolean(window.spike)') and time.monotonic()<end:time.sleep(.2)
        click('#start')
        r=check(fixture+' start',lambda r:r['position']>2 and r['pcmRendered']>48000 and r['peak']>.001,45)
        assert r['source']=='ManagedMediaSource' and r['mode']=='native-video + wasm-pcm' and r['range206']>0
        click('#pause');a=report();time.sleep(.7);b=report();assert b['paused'] and abs(b['position']-a['position'])<.08
        click('#pause');check('resume',lambda r:not r['paused'] and r['position']>b['position']+.5)
        js('window.spike.seek(20.24);return true');check('seek-forward',lambda r:not r['paused'] and 21<r['position']<30)
        js('window.spike.seek(4.44);return true');r=check('seek-backward',lambda r:not r['paused'] and 6<r['position']<15)
        assert r['driftMs']['p95']<50 and r['peak']>.001
    # Probe HEVC honestly: a simulator may have no matching video decoder. If it advertises one, require real frames.
    cmd(root+'/url',{'url':'http://127.0.0.1:8765/'})
    js("document.querySelector('#url').value='http://127.0.0.1:8765/test-hevc-eac3.mp4';return true");click('#start')
    limit=time.monotonic()+35;h=None
    while time.monotonic()<limit:
        h=report()
        if h and (h['error'] or h['pcmRendered']>48000 and h['position']>1.5):break
        time.sleep(.25)
    history.append({'event':'HEVC-capability','report':h});save()
    assert h and (h['pcmRendered']>48000 and h['position']>1.5 and h['frames']!=0 or 'Нет MSE для' in (h['error'] or '')),h
    cmd(root+'/url',{'url':'http://127.0.0.1:8765/?test=1&fixture=mkv'});click('#start')
    check('pre-stall',lambda r:r['position']>2 and r['pcmRendered']>30000,45)
    js("window.realWaiting=0;spike.media.addEventListener('waiting',()=>window.realWaiting++);spike.holdVideoFeed(15000);return true")
    limit=time.monotonic()+23
    while not js("return window.realWaiting>0") and time.monotonic()<limit:time.sleep(.1)
    assert js("return window.realWaiting>0"),'Native media element did not report waiting'
    time.sleep(.35); sa=report();time.sleep(.35);sb=report()
    assert abs(sa['position']-sb['position'])<.025 and abs(sa['pcmRendered']-sb['pcmRendered'])<300,(sa,sb)
    history.append({'event':'genuine-stall','report':sb});save()
    check('recover-after-stall',lambda r:r['position']>sb['position']+.8 and r['pcmRendered']>sb['pcmRendered']+11000,24)
    if os.environ.get('SOAK_SECONDS'):
        length=int(os.environ['SOAK_SECONDS']);cmd(root+'/url',{'url':'http://127.0.0.1:8765/'})
        js("document.querySelector('#url').value='http://127.0.0.1:8765/long-ac3.mp4';return true");click('#start')
        r=check('soak-start',lambda r:r['position']>1.5 and r['pcmRendered']>10000,45)
        prev=r['position']; t=time.monotonic();target=int(length)
        while time.monotonic()-t<length+60:
            time.sleep(20);r=report();assert not r['error'] and (r['position']>prev+5 or r['position']>target),r
            prev=r['position'];history.append({'event':'soak','report':r});processes=subprocess.check_output(['ps','-axo','pcpu,rss,comm'],text=True);ps.append([l.strip() for l in processes.splitlines() if 'WebContent' in l or 'MobileSafari' in l][:12]);save()
            if r['position']>=target:break
        assert prev>=target and r['driftMs']['p95']<50 and r['pcmRendered']/r['contextRate']>target*.90, r
    print(json.dumps({'realIosSimulatorSafari':caps,'last':history[-1]}))
finally:save();cmd(root,None,'DELETE')

