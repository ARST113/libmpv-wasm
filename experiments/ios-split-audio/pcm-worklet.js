/* Received PCM only. No synthesis. All worklet times are AudioContext seconds. */
class SplitPCM extends AudioWorkletProcessor {
  constructor() {
    super(); this.epoch=0; this.q=[]; this.init=false; this.anchor=null; this.blocks=0;
    this.win=[]; this.n=0; this.under=0; this.hard=0; this.peak=0; this.outpts=null; this.maxQueue=0; this.audioTime=0;
    this.port.onmessage=({data:d})=>{
      if(d.type==='clear'||d.type==='reset'){this.epoch=d.epoch;this.q=[];this.init=false;this.anchor=null;this.outpts=null;if(d.type==='reset'){this.blocks=0;this.win=[];this.n=0;this.under=0;this.hard=0;this.peak=0;this.maxQueue=0;this.audioTime=0;}return}
      if(d.epoch!==this.epoch)return;
      if(d.type==='anchor')this.anchor=d;
      if(d.type==='data'&&this.q.length<180){this.q.push(d);this.maxQueue=Math.max(this.maxQueue,this.q.length)}
    };
  }
  process(_,outputs) {
    const out=outputs[0]; if(out.length!==2)return true;
    const a=this.anchor, n=out[0].length;
    if(a && currentTime-a.ctx<0.7) {
      const expected=a.pts+(currentTime-a.ctx);
      if(!this.init && this.q.length){this.p=expected;this.init=true}
      if(this.init) {
        const err=this.p-expected;
        if(Math.abs(err)>.080){this.p=expected;this.hard++}
        const speed=Math.max(.995,Math.min(1.005,1-err*.13));
        
        let got=0;
        for(let i=0;i<n;i++,this.p+=speed/sampleRate){
          while(this.q.length && this.p>=this.q[0].t+this.q[0].l.length/this.q[0].sr-1e-8)this.q.shift();
          const c=this.q[0];if(!c||this.p<c.t) continue;
          const x=(this.p-c.t)*c.sr, j=Math.max(0,Math.floor(x)), k=Math.min(j+1,c.l.length-1);
          if(j>=c.l.length) continue;
          const z=x-j; out[0][i]=c.l[j]+z*(c.l[k]-c.l[j]);out[1][i]=c.r[j]+z*(c.r[k]-c.r[j]);
          this.peak=Math.max(this.peak,Math.abs(out[0][i]),Math.abs(out[1][i]));got++;this.outpts=c.t+x/c.sr;
        }
        if(this.blocks%8===0 && got===n && this.outpts!==null) this.win.push((this.outpts-(expected+(n-1)/sampleRate))*1000);
        this.n+=got; this.under+=n-got;
      } else this.under+=n;
    }
    if(++this.blocks%64===0){ this.port.postMessage({epoch:this.epoch,n:this.n,under:this.under,hard:this.hard,peak:this.peak,delta:this.win.splice(0),queue:this.q.length,maxQueue:this.maxQueue,outpts:this.outpts}); }
    return true;
  }
}
registerProcessor('split-pcm',SplitPCM);
