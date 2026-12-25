import {makeRangeFetch} from './isolated-range.js';
import {progressiveTiming,exactMux} from './iso-timing.js';
import {Input,UrlSource,BlobSource,MP4,MATROSKA,EncodedPacketSink,EncodedVideoPacketSource,AudioSampleSink,Output,Mp4OutputFormat,NullTarget} from 'mediabunny';
const $=s=>document.querySelector(s),v=$('#v'),state=$('#state'), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const documentBase=new URL(document.baseURI), profileTest=document.documentElement.dataset.profileTest==='true';
const q=new URLSearchParams(location.search), fixture=q.get('fixture')==='mkv'?'test-eac3.mkv':'test-ac3.mp4';
const defaultFile=new URL(fixture,documentBase).href;
let input, videoTrack, audioTrack, mime, config, ctx, worklet, outSource, videoId=0, audioId=0,
    base=0,duration=0, minPts=0, blob='',splitting=false, pending=false, frame=null, frameToken=0, sourceId=0;
let drift=[],holdUntil=0,exact=null,sampleBlobURL=''; const clean=()=>({mode:null,source:null,codec:null,audio:null,audioTracks:[],audioCodecNative:null,range206:0,
 segments:0,packets:0,videoBytes:0,pcmDecoded:0,pcmRendered:0,underFrames:0,peak:0,hardResyncs:0,epochResets:0,
 queueBlocks:0,maxQueue:0,driftMs:null,clock:null,remoteHint:false,error:null});
let s=clean();
const bounded=(p,ms,label)=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error(label+' timeout')),ms);Promise.resolve(p).then(v=>{clearTimeout(t);resolve(v)},e=>{clearTimeout(t);reject(e)});});
const phoneFixtureLab=document.documentElement.dataset.fixtureLab==='true';
const localFixtures=new Set(['test-ac3.mp4','test-native-eac3.mp4','test-eac3.mkv','test-hevc-eac3.mp4'].map(x=>new URL(x,documentBase).href));
async function readBoundedFixture(url){
 if(!localFixtures.has(url.href))throw Error('На этой странице доступны только встроенные тестовые файлы');
 const response=await fetch(url,{credentials:'same-origin',referrerPolicy:'no-referrer'});
 if(!response.ok||response.redirected||!response.body)throw Error('Не удалось получить встроенный тестовый файл');
 const max=4*1024*1024,reader=response.body.getReader(),pieces=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error('Тестовый файл превышает 4 МиБ');}pieces.push(value)}}finally{reader.releaseLock()}
 if(!total)throw Error('Пустой тестовый файл');
 return new Blob(pieces,{type:url.pathname.endsWith('.mkv')?'video/x-matroska':'video/mp4'});
}

const now=()=>base+v.currentTime;
const percentile=(v,p)=>v.length?v[Math.min(v.length-1,Math.floor((v.length-1)*p))]:null;
function report(){
 const d=drift.map(Math.abs).sort((a,b)=>a-b);
 s.driftMs=d.length?{samples:d.length,p50:percentile(d,.5),p95:percentile(d,.95),max:d.at(-1)}:null;
 return {...s,position:now(),duration,audioContextState:ctx?.state||null,paused:v.paused,ready:v.readyState,contextRate:ctx?.sampleRate||null,
  pageHeap:performance.memory?.usedJSHeapSize??null,frames:v.getVideoPlaybackQuality?.().totalVideoFrames??null,dropped:v.getVideoPlaybackQuality?.().droppedVideoFrames??null,
  buffered:v.buffered.length?Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i)+base,v.buffered.end(i)+base]):[]};
}
function fail(e){let text=String(e?.message||e);if(profileTest){const http=text.match(/(?:^|\b)HTTP\s+(\d{3})\b/i);text=http?'HTTP '+http[1]:text.includes('metadata timeout')?'Таймаут чтения метаданных потока':text.includes('Нет MSE')?'Нет MSE для кодека':/AC-3|E-AC-3/.test(text)?'Не поддерживается AC-3 или E-AC-3':/Range|Content-Length|Content-Range|индекс/i.test(text)?'Не удалось проверить Range':/fetch|network|CORS|load failed|networkerror/i.test(text)?'Ошибка сети или CORS':/AudioWorklet|AudioContext|NotAllowed/i.test(text)?'Ошибка AudioWorklet':/Видеодекодер не начал|Таймаут|timeout/i.test(text)?'Таймаут запуска видеодекодера':'Ошибка воспроизведения';}s.error=text.replace(/https?:\/\/[^\s]+/g,'[URL]');state.textContent='Ошибка: '+s.error;}
function stopAudio(){audioId++;s.epochResets++;worklet?.port.postMessage({type:'clear',epoch:audioId});frame=null}
async function unlock(){
 if(!ctx){ctx=new AudioContext({latencyHint:'interactive'});if(!ctx.audioWorklet)throw Error('AudioWorklet недоступен: нужен HTTPS или localhost.');}
 // resume synchronously within the click before waiting on any network operation.
 s.audioResume='pending';const resumed=bounded(ctx.resume(),8000,'AudioContext.resume');resumed.catch(()=>{});if(!worklet){const moduleName=document.documentElement.dataset.workletName||'pcm-worklet.js';if(!/^[a-zA-Z0-9_-]+\.js$/.test(moduleName))throw Error('Недопустимый AudioWorklet');await ctx.audioWorklet.addModule(new URL(moduleName,documentBase).href);worklet=new AudioWorkletNode(ctx,'split-pcm',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});worklet.connect(ctx.destination);
 worklet.port.onmessage=({data:d})=>{if(d.epoch!==audioId)return;Object.assign(s,{pcmRendered:d.n,underFrames:d.under,peak:d.peak,hardResyncs:d.hard,queueBlocks:d.queue,maxQueue:d.maxQueue});drift.push(...d.delta);if(drift.length>100000)drift.splice(0,2000);};}
 try{await resumed;s.audioResume='ok'}catch(e){s.audioResume='failed';throw e}
}
function clock(){
 if(!splitting||pending||v.paused||v.readyState<3||!ctx||!worklet)return;
 const t=performance.now(), ts=ctx.getOutputTimestamp?.();
 let ctxRef=ctx.currentTime,wall=t;
 if(ts?.performanceTime>0 && Math.abs(t-ts.performanceTime)<250){ctxRef=ts.contextTime;wall=ts.performanceTime;s.clock='getOutputTimestamp'}
 else {ctxRef-=ctx.outputLatency||ctx.baseLatency||0;s.clock='latency-estimate'}
 const pt=frame&&Date.now()-frame.at<240?frame.pts+(wall-frame.wall)/1000:now()+(wall-t)/1000;
 worklet.port.postMessage({type:'anchor',epoch:audioId,ctx:ctxRef,pts:pt});
}
function watchFrames(){
 if(!v.requestVideoFrameCallback)return;
 const loop=(t,m)=>{frame={pts:base+m.mediaTime,wall:m.expectedDisplayTime,at:Date.now()};clock();frameToken=v.requestVideoFrameCallback(loop)};
 if(frameToken)v.cancelVideoFrameCallback(frameToken);frameToken=v.requestVideoFrameCallback(loop);
}
async function fillAudio(a){
 const first=Math.max(minPts,now()-.09);
 const sink=new AudioSampleSink(audioTrack);
 for await(const sample of sink.samples(first)){
   try{
    if(a!==audioId)return;
    while(a===audioId&&sample.timestamp>now()+.85)await sleep(12);
    if(a!==audioId)return;
    if(sample.timestamp+sample.duration<now()-.15)continue;
    const ch=sample.numberOfChannels, n=sample.numberOfFrames;
    if(![1,2,6].includes(ch))throw Error('Поддерживается моно, стерео и стандартный 5.1; у файла '+ch+' каналов.');
    let planes=[];for(let i=0;i<ch;i++){const p=new Float32Array(n);sample.copyTo(p,{planeIndex:i,format:'f32-planar'});planes.push(p)}
    const l=planes[0],r=ch===1?l.slice():planes[1];if(ch===6)for(let i=0;i<n;i++){l[i]=(l[i]+.707107*(planes[2][i]+planes[4][i]))/2.414214;r[i]=(r[i]+.707107*(planes[2][i]+planes[5][i]))/2.414214}
    worklet.port.postMessage({type:'data',epoch:a,t:sample.timestamp,sr:sample.sampleRate,l,r},[l.buffer,r.buffer]);
    s.pcmDecoded+=n;
   }finally{sample.close()}
 }
}
function beginAudio(){if(!splitting||pending||v.paused||v.readyState<3)return;stopAudio();clock();fillAudio(audioId).catch(e=>{if(splitting)fail(e)})}
function waitEvent(target,event,ms=12000){
 return new Promise((ok,no)=>{const end=()=>{clearTimeout(timer);target.removeEventListener(event,on);target.removeEventListener('error',bad)};
 const on=()=>{end();ok()};const bad=()=>{end();no(Error('Ошибка '+event+': '+(v.error?.message||'media')))};
 const timer=setTimeout(()=>{end();no(Error('Таймаут '+event))},ms);target.addEventListener(event,on,{once:true});target.addEventListener('error',bad,{once:true})});
}
async function videoPump(id,start,codec,M){
 const key=await new EncodedPacketSink(videoTrack).getKeyPacket(start) || await new EncodedPacketSink(videoTrack).getFirstKeyPacket();
 if(!key)throw Error('Нет ключевого кадра в видеодорожке');if(id!==videoId)return;
 // Per-epoch video timeline starts from the actual keyframe, not the requested seek PTS.
 base=key.timestamp;
 const ms=new M();outSource=ms;const opened=waitEvent(ms,'sourceopen');v.disableRemotePlayback=true;v.setAttribute('disableremoteplayback','');v.muted=true;
 blob=URL.createObjectURL(ms);v.src=blob;v.load();await opened;if(id!==videoId)return;
 ms.duration=Math.max(.01,duration-base);const sb=ms.addSourceBuffer(mime);
 let bytes=[], mp4,boot=true,inFlight=0,gate=true; const managed=M===window.ManagedMediaSource;
 ms.addEventListener('startstreaming',()=>{gate=true});ms.addEventListener('endstreaming',()=>{gate=false});
 const add=b=>{bytes.push(b.slice());inFlight+=b.byteLength;if(inFlight>48*1024*1024)throw Error('Слишком большой видеофрагмент')};
 let strict=null,src; const target=new NullTarget();if(exact){strict=exactMux(exact,key,add);s.videoMux='copy STTS/CTTS';}else{ s.videoMux='demux decode order';mp4=new Output({format:new Mp4OutputFormat({fastStart:'fragmented',minimumFragmentDuration:1,onFtyp:add,onMoov:add,onMoof:add,onMdat:add}),target});
 src=new EncodedVideoPacketSource(codec);mp4.addVideoTrack(src);await mp4.start();}
 let localSeek=Math.max(0,start-key.timestamp),mapped=false;
 async function drain(){
   for(const chunk of bytes.splice(0)){
    if(id!==videoId)return;
    if(!sb.updating&&sb.buffered.length&&sb.buffered.start(0)<v.currentTime-20){const up=waitEvent(sb,'updateend');sb.remove(0,v.currentTime-8);await up;}
    let up=waitEvent(sb,'updateend');sb.appendBuffer(chunk);await up;inFlight-=chunk.length;
    if(String.fromCharCode(...chunk.slice(4,8))==='mdat')s.segments++;
   }
   if(boot&&!mapped&&v.buffered.length){const localOrigin=v.buffered.start(0);base=strict?strict.mediaBase:key.timestamp-localOrigin;localSeek=Math.max(0,start-base);mapped=true;ms.duration=Math.max(.01,duration-base);}
   if(boot&&v.buffered.length&&v.buffered.end(v.buffered.length-1)>localSeek+.045){
    boot=false;v.currentTime=localSeek;pending=false;state.textContent='Подготавливаю видеодекодер…';
    // Do not block fragment pumping on play(): some native decoders need more
    // coded frames before resolving that promise (even when readyState >= 3).
    watchFrames();let started=false;
    const timer=setTimeout(()=>{if(!started&&id===videoId){s.videoPlay='timeout';++videoId;v.pause();stopAudio();fail(Error('Видеодекодер не начал воспроизведение '+mime));}},20000);
    s.videoPlay='pending';v.play().then(()=>{started=true;clearTimeout(timer);if(id!==videoId)return;s.videoPlay='ok';state.textContent='Видео в браузере, звук через WASM';if(!v.paused)beginAudio();},e=>{clearTimeout(timer);if(id===videoId){s.videoPlay='failed';++videoId;v.pause();stopAudio();fail(e)}});
   }
 }
 const sink=new EncodedPacketSink(videoTrack);let i=0;
 try{
  for await(const pkt of sink.packets(key)){
   if(id!==videoId)break;
   // Backpressure; allow one initial keyframe interval, but reject pathological GOPs instead of downloading a film.
   if(boot && pkt.timestamp-start>35)throw Error('Слишком длинная группа кадров для первого фрагмента');
   while(!boot && id===videoId && (performance.now()<holdUntil || pkt.timestamp>now()+8 || (managed&&!gate&&v.buffered.length&&v.buffered.end(v.buffered.length-1)-v.currentTime>2)))await sleep(25);
   if(id!==videoId)break;
   if(strict){strict.add(pkt)}else{const packet=pkt.clone({timestamp:pkt.timestamp-key.timestamp});await src.add(packet,i++===0?{decoderConfig:config}:undefined)}
   s.packets++;s.videoBytes+=pkt.byteLength;await drain();
  }
  if(id===videoId){if(strict)strict.finish();else await mp4.finalize();await drain();if(boot)throw Error('Нет начального буфера для выбранной позиции');if(ms.readyState==='open')ms.endOfStream();}
 }finally{if(mp4&&id!==videoId&&mp4.state!=='finalized'&&mp4.state!=='canceled')await mp4.cancel().catch(()=>{});}
}
async function seek(t){if(!splitting){v.currentTime=t;return}const id=++videoId;pending=true;stopAudio();v.pause();v.removeAttribute('src');v.load();if(blob){URL.revokeObjectURL(blob);blob=''}
 t=Math.max(minPts,Math.min(duration-.15,t));frame=null;const M=[window.ManagedMediaSource,window.MediaSource].find(m=>m?.isTypeSupported(mime));
 if(!M)throw Error('Нет MSE для '+mime);s.source=M===window.ManagedMediaSource?'ManagedMediaSource':'MediaSource';videoPump(id,t,await videoTrack.getCodec(),M).catch(e=>{if(id===videoId)fail(e)});}
async function start(){
 state.textContent='Читаю дорожки…';
 // This session exclusively handles one title at a time; stop old work before exposing new state.
 const loadId=++sourceId;splitting=false;pending=true;++videoId;v.pause();stopAudio();input?.dispose();input=null;drift=[];s=clean();if(sampleBlobURL){v.removeAttribute('src');v.load();URL.revokeObjectURL(sampleBlobURL);sampleBlobURL=''}
 await unlock();if(loadId!==sourceId)return;worklet.port.postMessage({type:'reset',epoch:++audioId});
 if(profileTest&&!$('#url').value)throw Error('Источник торрента не подтверждён');
 const url=new URL($('#url').value||defaultFile,documentBase);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Нужен HTTP(S) URL без логина/пароля в строке');
 if(documentBase.protocol==='https:'&&url.protocol==='http:')throw Error('Смешанный HTTP/HTTPS заблокирует Safari');
 s.remoteHint=url.origin!==documentBase.origin;
 const fetchFn=makeRangeFetch(derived=>{s.range206++;if(derived)s.headValidatedRanges=(s.headValidatedRanges||0)+1;});
 const sampleBlob=phoneFixtureLab?await readBoundedFixture(url):null;if(loadId!==sourceId)return;
 s.transport=sampleBlob?'local-file-buffer (not network Range)':'HTTP Range';
 const source=sampleBlob?new BlobSource(sampleBlob,{useStreamReader:false}):new UrlSource(url,{maxCacheSize:8*1024*1024,parallelism:1,fetchFn,getRetryDelay:()=>null}); const localIn=new Input({formats:[MP4,MATROSKA],source});input=localIn;exact=null;
 let ats;try{[videoTrack,ats]=await bounded(Promise.all([localIn.getPrimaryVideoTrack(),localIn.getAudioTracks()]),20000,'metadata');}catch(e){if(loadId!==sourceId)return;localIn.dispose();if(input===localIn)input=null;throw e;}if(loadId!==sourceId)return;
 s.audioTracks=await Promise.all(ats.map(t=>t.getCodec()));audioTrack=ats[s.audioTracks.findIndex(c=>c==='ac3'||c==='eac3')];if(!videoTrack||!audioTrack)throw Error('Нужны видеодорожка и AC-3 или E-AC-3; аудио: '+s.audioTracks.join(', '));
 const codec=await videoTrack.getCodec();if(!['avc','hevc'].includes(codec))throw Error('Нет видеопути для '+codec);config=await videoTrack.getDecoderConfig();
 const format=await localIn.getFormat();s.audio=await audioTrack.getCodec();s.codec=await videoTrack.getCodecParameterString();mime='video/mp4; codecs="'+s.codec+'"';minPts=await videoTrack.getFirstTimestamp();duration=(await localIn.getDurationFromMetadata())||await localIn.computeDuration();
 if(!Number.isFinite(duration)||duration<=0)throw Error('Не удалось определить длительность файла');
 $('#seek').max=duration;const aCodec=s.audio==='ac3'?'ac-3':'ec-3';s.audioCodecNative=v.canPlayType('video/mp4; codecs="'+s.codec+','+aCodec+'"');
 if($('#mode').value==='auto'&&format===MP4&&s.audioCodecNative){
   try{s.mode='native';base=0;pending=false;v.muted=false;v.src=sampleBlob?(sampleBlobURL=URL.createObjectURL(sampleBlob)):url.href;s.videoPlay='pending';await bounded(v.play(),20000,'video.play');s.videoPlay='ok';state.textContent='Обычный плеер';return}catch{s.videoPlay='failed';v.muted=true}
 }
 if(format===MP4){
   const readIndex=async(o,n)=>{if(sampleBlob){const b=new Uint8Array(await sampleBlob.slice(o,o+n).arrayBuffer());if(b.length!==n)throw Error('Неполный локальный индекс');return b;}const end=o+n-1,r=await fetchFn(url,{headers:{Range:'bytes='+o+'-'+end}});const cr=r.headers.get('Content-Range');
    if(!cr.startsWith('bytes '+o+'-'+end+'/')||Number(r.headers.get('Content-Length')||n)!==n){await r.body?.cancel();throw Error('Источник проигнорировал пределы Range при чтении индекса');}
    const data=new Uint8Array(await r.arrayBuffer());if(data.length!==n)throw Error('Неполный индекс MP4');return data};
   exact=await progressiveTiming(await source.getSize(),readIndex,videoTrack.id);
  }
  const {registerAc3Decoder}=await import('@mediabunny/ac3');registerAc3Decoder();s.mode='native-video + wasm-pcm';splitting=true;await seek(minPts);
}
v.addEventListener('playing',beginAudio);for(const ev of ['pause','waiting','seeking','ended'])v.addEventListener(ev,()=>{if(splitting)stopAudio()});
v.addEventListener('seeked',()=>{if(splitting&&!v.paused)beginAudio()});
async function resumeByGesture(){const id=sourceId;s.audioResume='pending';s.videoPlay='pending';const a=ctx?bounded(ctx.resume(),8000,'AudioContext.resume'):Promise.reject(Error('AudioContext ещё не запущен'));const p=bounded(v.play(),10000,'video.play');const [ar,pr]=await Promise.allSettled([a,p]);if(id!==sourceId)return;s.audioResume=ar.status==='fulfilled'?'ok':'failed';s.videoPlay=pr.status==='fulfilled'?'ok':'failed';if(ar.status!=='fulfilled'||pr.status!=='fulfilled')fail(Error('AudioContext или video.play требуют повторного жеста'));else{s.error=null;state.textContent=s.mode==='native'?'Обычный плеер':'Видео в браузере, звук через WASM';if(splitting)beginAudio()}}
$('#start').onclick=()=>start().catch(fail);if(profileTest&&$('#resume'))$('#resume').onclick=()=>resumeByGesture().catch(fail);$('#pause').onclick=()=>v.paused?(profileTest?resumeByGesture():v.play()).catch(fail):v.pause();$('#seek').onchange=()=>seek(+$('#seek').value).catch(fail);
window.addEventListener('message',e=>{if(e.origin===documentBase.origin && e.source===parent&& e.data?.type==='split-source'&&(!profileTest||e.data.profileTest===true))$('#url').value=e.data.url;});
if(parent!==window)parent.postMessage({type:'split-ready'},documentBase.origin);
setInterval(()=>{clock();if(!$('#seek').matches(':focus'))$('#seek').value=now();$('#stats').textContent=JSON.stringify(report(),null,2)},200);
window.spike={report,seek,holdVideoFeed:ms=>{if(location.hostname==='127.0.0.1'&&q.get('test')==='1')holdUntil=performance.now()+Math.max(0,Math.min(30000,ms))},pause:()=>v.pause(),resume:()=>v.play(),media:v};
