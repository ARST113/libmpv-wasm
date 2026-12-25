import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--autoplay-policy=no-user-gesture-required','--no-sandbox','--mute-audio']});
try{for(const fixture of (process.argv.slice(2).length?process.argv.slice(2):['mp4','mkv'])){
 const page=await browser.newPage();page.on('pageerror',e=>console.error('pageerror',String(e)));page.on('console',m=>{if(m.type()==='error')console.error('browser',m.text().slice(0,200))});
 await page.goto('http://127.0.0.1:8765/?fixture='+fixture);await page.locator('#start').click();const rep=()=>page.evaluate(()=>spike.report());const checkpoints=[];
 const wait=async(min)=>{await page.waitForFunction(t=>spike.report().error||(!spike.report().paused&&spike.report().position>t),min,{timeout:25000});const r=await rep();assert.equal(r.error,null,JSON.stringify(r));checkpoints.push(r)};
 await wait(2);let pre=await rep();await page.locator('#pause').click();await page.waitForTimeout(500);let paused=await rep();assert.ok(paused.paused);assert.ok(Math.abs(paused.position-pre.position)<.18);await page.locator('#pause').click();await wait(paused.position+.6);
 await page.evaluate(()=>spike.seek(20.24));await wait(21.3);await page.evaluate(()=>spike.seek(4.44));await wait(6);
 const fin=await rep();console.log(JSON.stringify({fixture,result:fin}));assert.equal(fin.mode,'native-video + wasm-pcm');assert.ok(fin.pcmDecoded>48000&&fin.pcmRendered>48000&&fin.peak>.001&&fin.range206>0&&fin.segments>0);assert.ok(fin.driftMs?.p95<50,'clock drift');
 await writeFile('report-chromium-'+fixture+'.json',JSON.stringify({platform:'Linux Chromium (not iOS)',version:browser.version(),fixture,checkpoints},null,2));await page.close();
}}finally{await browser.close()}
