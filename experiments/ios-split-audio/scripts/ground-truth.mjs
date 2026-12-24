// Compare WASM-decoded PCM to FFmpeg on the same recorded sound before worklet resampling.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {execFileSync} from 'node:child_process';
import {Input,BufferSource,MP4,MATROSKA,AudioSampleSink} from 'mediabunny';import {registerAc3Decoder} from '@mediabunny/ac3';
registerAc3Decoder();for(const path of process.argv.slice(2)){
 const input=new Input({formats:[MP4,MATROSKA],source:new BufferSource(await readFile(path))});const audio=await input.getPrimaryAudioTrack();const sink=new AudioSampleSink(audio),out=[];
 for await(const sample of sink.samples()) {try{const p=new Float32Array(sample.numberOfFrames);sample.copyTo(p,{planeIndex:0,format:'f32-planar'});out.push(...p);if(out.length>=4*48000)break}finally{sample.close()}}
 const raw=execFileSync('ffmpeg',['-v','error','-i',path,'-map','0:a:0','-t','4','-af','pan=mono|c0=c0','-f','f32le','pipe:1'],{maxBuffer:4e6});
 const ref=new Float32Array(raw.buffer,raw.byteOffset,Math.floor(raw.byteLength/4));let best=-2,shift=0;
 // MP4 can carry a priming edit. Align within exactly one Dolby frame then compare the entire interior.
 for(let k=-1536;k<=1536;k++){let dot=0,aa=0,bb=0;for(let i=2048;i<Math.min(ref.length,out.length)-2048;i+=97){const a=ref[i],b=out[i+k];dot+=a*b;aa+=a*a;bb+=b*b}const corr=dot/Math.sqrt(aa*bb);if(corr>best){best=corr;shift=k}}
 let sq=0,ss=0,n=0;for(let i=2048;i<Math.min(ref.length,out.length)-2048;i++){const a=ref[i],b=out[i+shift];sq+=(a-b)**2;ss+=a*a;n++}
 const rel=Math.sqrt(sq/ss);console.log(JSON.stringify({path,samplesCompared:n,sourceRate:await audio.getSampleRate(),alignmentSamples:shift,correlation:best,relativeRmsError:rel}));assert.ok(best>.999&&rel<.02,'PCM differs from independent decoder');input.dispose();
}
