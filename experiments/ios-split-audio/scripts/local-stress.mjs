import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--autoplay-policy=no-user-gesture-required','--no-sandbox','--mute-audio']});
try {
 const page=await browser.newPage();await page.goto('http://127.0.0.1:8765/?test=1&fixture=mkv');const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');const checks=[];
 await page.locator('#start').click();async function r(){return page.evaluate(()=>spike.report())}
 await page.waitForFunction(()=>spike.report()?.position>2&&spike.report().pcmRendered>30000,{timeout:25000});checks.push(await r());await page.evaluate(()=>{window.realWaiting=0;spike.media.addEventListener('waiting',()=>window.realWaiting++);spike.holdVideoFeed(15000)});
 await page.waitForFunction(()=>window.realWaiting>0,null,{timeout:19000});await page.waitForTimeout(360);const a=await r();await page.waitForTimeout(360);const b=await r();checks.push(a,b);assert.ok(Math.abs(a.position-b.position)<.02);assert.ok(Math.abs(a.pcmRendered-b.pcmRendered)<200,'audio must stop for the real stall');
 await page.waitForFunction(x=>spike.report().position>x+1&&spike.report().ready>=3,a.position,{timeout:22000});const recovered=await r();checks.push(recovered);assert.ok(recovered.pcmRendered>b.pcmRendered+15000);
 const metrics=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.filter(x=>['TaskDuration','ScriptDuration','JSHeapUsedSize'].includes(x.name)).map(x=>[x.name,x.value]));
 console.log(JSON.stringify({genuineWaiting:await page.evaluate(()=>window.realWaiting),stalledAt:b.position,recoveredAt:recovered.position,pcmStopped:b.pcmRendered===a.pcmRendered,metrics}));
 await writeFile('report-stall.json',JSON.stringify({platform:'Linux Chromium',checks,metrics},null,2));
 await page.reload();await page.locator('#url').fill('http://127.0.0.1:8765/test-hevc-eac3.mp4');await page.locator('#start').click();
 await page.waitForFunction(()=>spike.report().error||spike.report().pcmRendered>30000,null,{timeout:20000});console.log(JSON.stringify({hevc:await r()}));
}finally{await browser.close()}
