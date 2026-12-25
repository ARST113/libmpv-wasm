import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';import {chromium} from 'playwright-core';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--autoplay-policy=no-user-gesture-required','--no-sandbox','--mute-audio']});
const logs=[], target=Number(process.env.SOAK_SECONDS||1800);let pass=false;try{
 const p=await browser.newPage();await p.goto('http://127.0.0.1:8765/');await p.locator('#url').fill('http://127.0.0.1:8765/long-ac3.mp4');await p.locator('#start').click();const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable');await p.waitForFunction(()=>spike.report().error||spike.report().position>1.3,null,{timeout:35000});
 const start=Date.now();let prev=0;
 while(Date.now()-start < (target+60)*1000){const r=await p.evaluate(()=>spike.report());const m=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(v=>[v.name,v.value]));
  logs.push({wall:Math.round((Date.now()-start)/1000),report:r,mainThreadTaskSeconds:m.TaskDuration,jsHeapBytes:m.JSHeapUsedSize});
  assert.equal(r.error,null,JSON.stringify(r));assert.ok(r.position>prev||r.position>=target,'lost progress');prev=r.position;
  if(r.position>=target){assert.ok(r.driftMs?.p95<50&&r.pcmRendered/r.contextRate>=.9*target);pass=true;break}
  if(logs.length%2===1)console.log(JSON.stringify({sec:r.position,p95:r.driftMs?.p95,heap:m.JSHeapUsedSize,under:r.underFrames}));await p.waitForTimeout(30000);
 }
 assert.ok(pass);
}finally{await writeFile('report-linux-soak.json',JSON.stringify({platform:'Linux Chromium; software timing, not Mobile Safari',browser:browser.version(),targetSeconds:target,passed:pass,logs},null,2));await browser.close()}

