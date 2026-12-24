import assert from 'node:assert/strict';import {readFile,mkdtemp,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync} from 'node:child_process';
import {Input,BufferSource,MP4,EncodedPacketSink} from 'mediabunny';import {progressiveTiming,exactMux} from '../iso-timing.js';
for(const path of process.argv.slice(2)){
 const buf=await readFile(path),input=new Input({source:new BufferSource(buf),formats:[MP4]}),track=await input.getPrimaryVideoTrack();
 const times=await progressiveTiming(buf.length,async(o,n)=>buf.subarray(o,o+n),track.id),sink=new EncodedPacketSink(track);
 const stream=await sink.getFirstKeyPacket(),bytes=[];const mux=exactMux(times,stream,d=>bytes.push(d));for await(const p of sink.packets(stream))mux.add(p);mux.finish();
 const dir=await mkdtemp(join(tmpdir(),'split-exact-')),out=join(dir,'video.mp4');await writeFile(out,Buffer.concat(bytes));const get=f=>JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v','-show_packets','-show_data_hash','SHA256','-show_entries','packet=pts_time,dts_time,data_hash','-of','json',f],{maxBuffer:24e6})).packets;
 const a=get(path),b=get(out);assert.equal(a.length,b.length);const dp=a.map((x,j)=>+b[j].pts_time-+x.pts_time),dd=a.map((x,j)=>+b[j].dts_time-+x.dts_time);
 a.forEach((v,j)=>assert.equal(v.data_hash,b[j].data_hash));const drift=t=>Math.max(...t)-Math.min(...t);
 assert.ok(drift(dp)<1.1/times.scale);assert.ok(drift(dd)<1.1/times.scale);assert.ok(Math.abs(dp[0]-dd[0])<1.1/times.scale);
 console.log(JSON.stringify({strict:true,path,videoPackets:a.length,bytesIdentical:true,timeScale:times.scale,presentationOffset:dp[0],decodeOffset:dd[0],maxPtsSpan:drift(dp),maxDtsSpan:drift(dd),audioTracks:0}));input.dispose();
}

