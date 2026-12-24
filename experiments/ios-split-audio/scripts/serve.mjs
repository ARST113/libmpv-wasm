import http from 'node:http';import {createReadStream} from 'node:fs';import {stat} from 'node:fs/promises';import {resolve,extname,sep} from 'node:path'; const root=resolve('public'),mt={'.js':'text/javascript','.html':'text/html','.mkv':'video/x-matroska','.mp4':'video/mp4'};
http.createServer(async(req,res)=>{try{
 const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname).replace(/\/$/,'/index.html'));
 if(!path.startsWith(root+sep)||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}
 const {size}=await stat(path);let lo=0,hi=size-1;const range=req.headers.range;
 if(range){const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m||Number(m[1])>=size){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return}lo=Number(m[1]);hi=m[2]?Math.min(hi,Number(m[2])):hi;if(hi<lo){res.writeHead(416).end();return}}
 res.writeHead(range?206:200,{'Content-Type':mt[extname(path)]||'application/octet-stream','Accept-Ranges':'bytes','Content-Length':hi-lo+1,'Cache-Control':'no-store','Referrer-Policy':'no-referrer',...(range?{'Content-Range':'bytes '+lo+'-'+hi+'/'+size}:{})});
 if(req.method==='HEAD')res.end();else{const f=createReadStream(path,{start:lo,end:hi});f.on('error',()=>res.destroy());res.on('close',()=>f.destroy());f.pipe(res);}
}catch{if(!res.headersSent)res.writeHead(404);res.end()}}).listen(Number(process.env.PORT)||8765,'127.0.0.1',()=>console.log('Loopback test ready'));
