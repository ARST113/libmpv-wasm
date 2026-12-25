// Requires a local build of the user's Lampa sources at /lampa, not an external account.
import {chromium,webkit} from 'playwright-core';import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
const hash=(await readFile(process.argv[2],'utf8')).trim(),origin='http://127.0.0.1:8765',ts='http://127.0.0.1:18790';
const useWebKit=process.env.PLAYWRIGHT_ENGINE==='webkit';
const browser=useWebKit?await webkit.launch({headless:true,...(process.env.WEBKIT?{executablePath:process.env.WEBKIT}:{})}):await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--autoplay-policy=no-user-gesture-required','--no-sandbox','--mute-audio']});
try {
 const p=await browser.newPage();await p.route('**/*',r=>{const h=new URL(r.request().url());return ['http:','https:'].includes(h.protocol)&&h.hostname!=='127.0.0.1'?r.abort():r.continue()});
 p.on('pageerror',e=>console.log('Lampa page note:',e.message.slice(0,125)));
 await p.addInitScript(()=>{localStorage.setItem('language','ru');localStorage.setItem('tmdb_lang','ru')});
 await p.goto(origin+'/lampa/index.html');await p.waitForFunction(()=>window.Lampa?.Player?.play,{},{timeout:20000});
 await p.evaluate(()=>{if(!window.appready && window.Lampa?.Lang) Lampa.Storage.set('language','ru');});
 // Try a normal initialized application; no external movie/telemetry requests are allowed.
 await p.waitForFunction(()=>window.appready,{},{timeout:45000}).catch(async e=>{console.log('Lampa state',await p.evaluate(()=>document.body.innerText.slice(0,200)));throw e});
 const appready=await p.evaluate(()=>!!window.appready);
 await p.addScriptTag({url:origin+'/lampa-spike.js'});
 await p.locator('[data-split-audio=launch]').click();console.log('armed label:',await p.locator('[data-split-audio=launch]').textContent());
 const contract=await p.evaluate(({hash,ts})=>{Lampa.Storage.set('torrserver_url',ts);Lampa.Storage.set('torrserver_preload',true);Lampa.Storage.set('player','inner');
   const url=Lampa.Torserver.stream('test-ac3.mp4',hash,1),prepared=Lampa.Torserver.toPlayUrl(url);window.testEventCount=0;Lampa.Player.listener.follow('create',()=>window.testEventCount++);
   if(!prepared.includes('&play')||!url.includes('&preload'))throw Error('real TorrServer link conversion not observed');
   Lampa.Player.play({url,torrent_hash:hash,title:'Public test clip',launch_player:'inner'});return {ui:!!window.Lampa,preload:url.includes('&preload'),play:prepared.includes('&play'),match:new URL(prepared,location.href).href===new URL(url,location.href).href.replace(/([?&])preload(?=&|#|$)/,'$1play'), proto:new URL(url,location.href).protocol };
 },{hash,ts});
 console.log('after player',contract,await p.evaluate(()=>({events:window.testEventCount,ready:window.appready,label:document.querySelector('[data-split-audio=launch]')?.textContent,frames:Array.from(document.querySelectorAll('iframe'),f=>new URL(f.src,location.href).pathname)})));const fr=p.frameLocator('iframe[src$="index.html"]');await fr.locator('#url').waitFor();
 const box=p.frames().find(f=>f.url()===origin+'/index.html');await box.waitForFunction(()=>document.querySelector('#url')?.value.includes('&play'),null,{timeout:8000});
 assert.equal(await fr.locator('#url').inputValue(),ts+'/stream/test-ac3.mp4?link='+hash+'&index=1&play');
 await fr.locator('#start').click();const iframe=p.frames().find(f=>f.url()===origin+'/index.html');await iframe.waitForFunction(()=>spike.report().error||spike.report().position>3.1,null,{timeout:35000});
 const rep=await iframe.evaluate(()=>spike.report());assert.equal(rep.error,null,JSON.stringify(rep));assert.ok(rep.headValidatedRanges>0&&rep.pcmRendered>48000&&rep.peak>.001);
 await iframe.evaluate(()=>spike.seek(20.24));await iframe.waitForFunction(()=>!spike.report().paused&&spike.report().position>21.5,null,{timeout:22000});
 const tail=await iframe.evaluate(()=>spike.report()),out={environment:`Isolated Linux ${useWebKit?'WebKit WPE':'Chromium'}; original Lampa build and real upstream Go TorrServer on loopback. NOT owner Flynet or iOS.`,version:browser.version(),appready,originalPlayerCreateEvents:await p.evaluate(()=>window.testEventCount),contract,playback:tail};
 console.log(JSON.stringify({appready,events:out.originalPlayerCreateEvents,contract,mode:tail.mode,position:tail.position,peak:tail.peak,headValidatedRanges:tail.headValidatedRanges,driftMs:tail.driftMs}));assert.ok(out.originalPlayerCreateEvents>0);await writeFile(process.env.REPORT||'report-own-frontend-local-torrserver.json',JSON.stringify(out,null,2))
}finally{await browser.close()}

