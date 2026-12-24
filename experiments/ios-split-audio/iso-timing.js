// Tiny, bounded progressive ISO BMFF timing reader + video-only fragment writer.
// Read only the top-level box headers and original moov; media packets still come from the single input URL.
// Keep ORIGINAL STTS/CTTS and sample-entry bytes (colour configuration, hvcC/avcC etc.); no frame decoding.
const tys=s=>Uint8Array.from(s,c=>c.charCodeAt(0)),txt=(b,p)=>String.fromCharCode(...b.subarray(p,p+4));
const cat=(...chunks)=>{const a=new Uint8Array(chunks.reduce((n,x)=>n+x.length,0));let o=0;for(const x of chunks){a.set(x,o);o+=x.length}return a};
const arr=(...nums)=>{const a=new Uint8Array(nums.length*4),d=new DataView(a.buffer);nums.forEach((v,i)=>d.setUint32(i*4,v));return a};
const read=(a,pos,signed=false)=>{const d=new DataView(a.buffer,a.byteOffset,a.byteLength);return signed?d.getInt32(pos):d.getUint32(pos)};
const box=(type,...p)=>{const body=cat(...p);return cat(arr(8+body.length),tys(type),body)};
const full=(type,flags,...p)=>box(type,arr(flags),...p);
function header(bytes,off,remaining){
 if(bytes.length-off<8)throw Error('Short ISO header');const n=read(bytes,off),h=n===1?16:8;
 if(bytes.length-off<h)throw Error('Short extended size');const len=n===1?read(bytes,off+8)*4294967296+read(bytes,off+12):n||remaining;
 if(!Number.isSafeInteger(len)||len<h||len>remaining)throw Error('Invalid ISO box length');
 return {type:txt(bytes,off+4),start:off,p:off+h,len,end:off+len};
}
function kids(b,parent){let out=[],p=parent.p;while(p<parent.end){if(out.length>4096)throw Error('Too many ISO boxes');const h=header(b,p,parent.end-p);out.push(h);p=h.end}return out}
function only(b,p,type,optional=false){const x=kids(b,p).find(a=>a.type===type);if(!x&&!optional)throw Error('Missing ISO box '+type);return x}
const raw=(b,x)=>b.slice(x.start,x.end);
function times(b,h,isCto){
 const entries=[],p=h.p,n=read(b,p+4);if(n>800000||p+8+n*8>h.end)throw Error('Invalid timing table');let i=0,t=0;
 for(let j=0;j<n;j++){const count=read(b,p+8+j*8),value=read(b,p+12+j*8,isCto&&b[p]===1);
  if(!count||(!isCto&&!value))throw Error('Invalid timing run');entries.push({i,t,value,end:i+count});i+=count;if(!isCto)t+=count*value;
  if(!Number.isSafeInteger(i)||!Number.isSafeInteger(t)||i>7000000)throw Error('Time table too large');
 }return {count:i,at(k){if(!Number.isInteger(k)||k<0||k>=i)throw Error('Sample outside timing table');let lo=0,hi=entries.length-1;while(lo<hi){const m=Math.floor((lo+hi)/2);if(k<entries[m].end)hi=m;else lo=m+1}const e=entries[lo];return isCto?e.value:{dts:e.t+(k-e.i)*e.value,delta:e.value}}}
}
export async function progressiveTiming(size,readBytes,trackID){
 if(!Number.isSafeInteger(size)||size<16)throw Error('Unknown file size');
 let moov;for(let p=0,j=0;p+8<=size&&j<512;j++){const head=await readBytes(p,Math.min(16,size-p));const h=header(head,0,size-p);
  if(h.type==='moov'){if(h.len>32*1024*1024)throw Error('ISO movie header exceeds 32 MiB');moov=await readBytes(p,h.len);break}p+=h.len;}
 if(!moov)throw Error('No ISO movie header');const b=moov,root=header(b,0,b.length);if(only(b,root,'mvex',true))return null; // fragmented input: use regular demuxer path
 const mvhd=only(b,root,'mvhd');let track,tkhd;
 for(const t of kids(b,root).filter(x=>x.type==='trak')){const k=only(b,t,'tkhd'),id=read(b,k.p+(b[k.p]?20:12));if(id===trackID){track=t;tkhd=k;break}}
 if(!track)throw Error('Original video track not located');const mdia=only(b,track,'mdia'),mdhd=only(b,mdia,'mdhd'),hdlr=only(b,mdia,'hdlr'),minf=only(b,mdia,'minf'),vmhd=only(b,minf,'vmhd'),dinf=only(b,minf,'dinf'),stbl=only(b,minf,'stbl'),stsd=only(b,stbl,'stsd'),sz=only(b,stbl,'stsz',true);
 if(txt(b,hdlr.p+8)!=='vide'||read(b,stsd.p+4)!==1||!['avc1','avc3','hvc1','hev1'].includes(txt(b,stsd.p+12)))throw Error('Unsupported or encrypted video sample description');
 const scale=read(b,mdhd.p+(b[mdhd.p]?20:12)),stts=times(b,only(b,stbl,'stts'),false),ctab=only(b,stbl,'ctts',true),ctts=ctab?times(b,ctab,true):null;
 if(!scale||!stts.count||ctts&&ctts.count!==stts.count)throw Error('Invalid time base');if(sz&&read(b,sz.p+8)!==stts.count)throw Error('Sample count mismatch');
 // Versioned movie/track/media headers keep dimensions and display matrix but never advertise the source's full sample table.
 const zeroDuration=(h,kind)=>{const x=raw(b,h),i=h.p-h.start,v=x[i],o=i+(kind==='tkhd'?(v?28:20):(v?24:16));for(let j=0;j<(v?8:4);j++)x[o+j]=0;return x};
 const init=cat(box('ftyp',tys('iso6'),arr(1),tys('iso6'),tys('mp41')),box('moov',zeroDuration(mvhd,'mvhd'),box('trak',zeroDuration(tkhd,'tkhd'),box('mdia',zeroDuration(mdhd,'mdhd'),raw(b,hdlr),box('minf',raw(b,vmhd),raw(b,dinf),box('stbl',raw(b,stsd),full('stts',0,arr(0)),full('stsc',0,arr(0)),full('stsz',0,arr(0,0)),full('stco',0,arr(0)))))),box('mvex',full('trex',0,arr(trackID,1,0,0,0)))));
 return {init,scale,trackID,at(i){const {dts,delta}=stts.at(i);return {dts,delta,cto:ctts?ctts.at(i):0}}};
}
export function exactMux(model,first,emit){
 const info=model.at(first.sequenceNumber),d0=info.dts;const ptsShift=first.timestamp*model.scale-(info.dts+info.cto);
 let seq=1,g=[],bytes=0,next=first.sequenceNumber;
 function flush(){if(!g.length)return;const d=g[0].d-d0;
 const tfhd=full('tfhd',0x020000,arr(model.trackID)),tfdt=full('tfdt',0x01000000,arr(Math.floor(d/4294967296),d%4294967296));
 // Allocate directly: large GOPs must not hit JS's max argument count.
 const tab=new Uint8Array(16*g.length),view=new DataView(tab.buffer);g.forEach((x,i)=>{const o=i*16;view.setUint32(o,x.dur);view.setUint32(o+4,x.p.data.byteLength);view.setUint32(o+8,x.p.type==='key'?0x02000000:0x01010000);view.setInt32(o+12,x.c)});
 const moof=off=>box('moof',full('mfhd',0,arr(seq)),box('traf',tfhd,tfdt,full('trun',0x01000f01,arr(g.length,off),tab)));
 const m=moof(0);emit(moof(m.length+8));const data=new Uint8Array(8+bytes);data.set(arr(data.length),0);data.set(tys('mdat'),4);let off=8;for(const x of g){data.set(x.p.data,off);off+=x.p.data.length}emit(data);g=[];bytes=0;seq++;}
 emit(model.init);
 return {mediaBase:(d0+ptsShift)/model.scale,add(p){const n=p.sequenceNumber;if(n!==next++)throw Error('Unexpected ISO packet sequence');const {dts:d,delta:dur,cto:c}=model.at(n);
 if(Math.abs(p.timestamp*model.scale-(d+c+ptsShift))>1.1)throw Error('Discontinuous ISO edit list is not supported by strict remux');
 if(c<-2147483648||c>2147483647)throw Error('ISO composition offset is out of range');
 if(g.length&&((d-g[0].d)/model.scale>=1||bytes+p.byteLength>8*1024*1024))flush();if(p.byteLength>32*1024*1024)throw Error('Video packet exceeds spike memory budget');
 g.push({p,d,dur,c});bytes+=p.byteLength;},finish:flush};
}

