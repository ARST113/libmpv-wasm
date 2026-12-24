import {webkit} from 'playwright-core';import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';
const b=await webkit.launch({headless:true,...(process.env.WEBKIT?{executablePath:process.env.WEBKIT}:{})});const out={platform:'Linux Playwright WebKit (WPE/GStreamer), NOT iOS/Safari/Apple Simulator',version:b.version(),results:[]};
try{for(const fixture of ['mp4','mkv']){const p=await b.newPage();await p.goto('http://127.0.0.1:8765/?fixture='+fixture);
 const caps=await p.evaluate(()=>({ua:navigator.userAgent,mse:!!window.MediaSource,mms:!!window.ManagedMediaSource,h264:(window.ManagedMediaSource||window.MediaSource)?.isTypeSupported('video/mp4;codecs="avc1.64000c"'),worklet:!!window.AudioWorkletNode}));
 await p.locator('#start').click();await p.waitForFunction(()=>spike.report().error||spike.report().position>2.2,null,{timeout:35000});
 const first=await p.evaluate(()=>spike.report());const r={fixture,caps,first};if(!first.error){await p.evaluate(()=>spike.seek(20.24));await p.waitForFunction(()=>spike.report().error||spike.report().position>21.2,null,{timeout:20000});r.seek=await p.evaluate(()=>spike.report())}
 out.results.push(r);console.log(JSON.stringify({fixture,caps,mode:first.mode,error:first.error,position:first.position,pcm:first.pcmRendered,range:first.range206,seek:r.seek?.position,drift:r.seek?.driftMs}));await p.close()}
}finally{await b.close();await writeFile('report-linux-webkit.json',JSON.stringify(out,null,2))}

