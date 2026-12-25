// Stock MatriX.152 accepts Range via CORS but does not expose Content-Range.
// Keep cross-origin cookies out of arbitrary pasted URLs. No proxy or credentials here.
export function makeRangeFetch(on206=()=>{}, fetcher=fetch){
 let sizePromise;
 function integral(v){return v!=null && /^\d+$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v):null}
 const opts={credentials:'same-origin',referrerPolicy:'no-referrer'};
 return async(resource,init={})=>{
   const range=new Headers(init.headers || (resource instanceof Request?resource.headers:undefined)).get('Range');
   const r=await fetcher(resource,{...init,...opts});const reject=async msg=>{await r.body?.cancel();throw Error(msg)};
   if(!r.ok)return reject('HTTP '+r.status);if(r.status!==206)return reject('Источник не поддерживает HTTP 206 Range');
   if(r.headers.has('Content-Range')){on206(false);return r}
   const m=/^bytes=(\d+)-(\d*)$/i.exec(range||''),len=integral(r.headers.get('Content-Length'));
   if(!m||len===null||len<=0||r.headers.get('Content-Encoding'))return reject('Не удалось проверить длину ответа Range');
   if(!sizePromise)sizePromise=(async()=>{const h=await fetcher(resource instanceof Request?resource.url:resource,{method:'HEAD',...opts,signal:init.signal});
     const n=integral(h.headers.get('Content-Length'));if(h.status!==200||!n||h.headers.has('Content-Encoding'))throw Error('Для этого сервера нужен HEAD с полным Content-Length или открытый Content-Range');return n})();
   let n;try{n=await sizePromise}catch(e){return reject(String(e.message))}
   const lo=integral(m[1]),asked=m[2]?integral(m[2]):n-1,end=Math.min(n-1,asked);
   if(lo===null||asked===null||lo>=n||end<lo||len!==end-lo+1)return reject('Размер Range расходится с запросом');
   const headers=new Headers(r.headers);headers.set('Content-Range','bytes '+lo+'-'+end+'/'+n);
   on206(true);return new Response(r.body,{status:206,headers});
 }
}

