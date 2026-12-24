import assert from 'node:assert/strict'; import {makeRangeFetch} from '../isolated-range.js';
const source='https://example.test/fixture',init={headers:{Range:'bytes=10-19'}};
const response=(n,h={})=>new Response(new Uint8Array(n),{status:206,headers:{'Content-Length':String(n),...h}});
let heads=0,fallback=0;
const f=makeRangeFetch(derived=>{if(derived)fallback++},async(u,i)=>i.method==='HEAD'?(heads++,new Response(null,{status:200,headers:{'Content-Length':'100'}})):response(10));
for(let i=0;i<2;i++){const r=await f(source,init);assert.equal(r.headers.get('Content-Range'),'bytes 10-19/100');assert.equal((await r.arrayBuffer()).byteLength,10)}
assert.equal(heads,1);assert.equal(fallback,2);
const g=makeRangeFetch(()=>{},async(u,i)=>i.method==='HEAD'?new Response(null,{status:200,headers:{'Content-Length':'100'}}):response(7));
await assert.rejects(g(source,init),/расходится/);
const h=makeRangeFetch(()=>{},async()=>new Response('no range'));await assert.rejects(h(source,init),/206/);
let headUnexpected=false;const k=makeRangeFetch(()=>{},async(u,i)=>{if(i.method==='HEAD')headUnexpected=true;return response(10,{'Content-Range':'bytes 10-19/100'})});
assert.equal((await k(source,init)).headers.get('Content-Range'),'bytes 10-19/100');assert.equal(headUnexpected,false);
console.log('PASS: exposed Content-Range, cached HEAD fallback, wrong partial length, ignored range');

