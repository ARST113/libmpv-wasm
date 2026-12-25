/* Optional, isolated profile plug-in. No production edit, proxy, persistence or remote logging. */
(()=>{const L=window.Lampa;if(!L?.Player?.listener||window.__splitAudioInstalled)return;
 const entry=new URL('index.html',document.currentScript.src);if(entry.origin!==location.origin){console.warn('Split audio: нужен тот же origin, что у тестовой Lampa');return}
 window.__splitAudioInstalled=true;
 const b=document.createElement('button');b.type='button';b.dataset.splitAudio='launch';Object.assign(b.style,{position:'fixed',bottom:'10px',right:'10px',zIndex:2147483646});document.body.appendChild(b);
 let uri=null,armed=false,panel=null;const label=()=>b.textContent=armed?'Тест включён: выбери фильм':uri?'Открыть в тестовом плеере':'Тест WASM-звука';label();
 function resolve(d){try{if(typeof d?.url!=='string'||!d.url)return null;
  let u=new URL(d.url,location.href);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return null;
  // Actual Lampa sends create/start BEFORE Video.url(Torserver.toPlayUrl). Allow ONLY its
  // conversion of the exact bare preload flag; preserve signed URL encoding and order.
  if(/(?:^|&)preload(?:&|$)/.test(u.search.slice(1))&&/\/stream(?:\/|$)/.test(u.pathname)&&L.Torserver?.toPlayUrl){
   const transformed=L.Torserver.toPlayUrl(d.url);if(transformed!==d.url){const result=new URL(transformed,location.href);
    if(result.href!==u.href.replace(/([?&])preload(?=&|#|$)/,'$1play'))return null;u=result;}
  }return u.href;
 }catch{return null}}
 function open(source){if(panel)return;armed=false;label();panel=document.createElement('div');const fr=document.createElement('iframe'),x=document.createElement('button');
  x.type='button';x.textContent='Вернуться в Lampa';Object.assign(panel.style,{position:'fixed',inset:'0',background:'black',zIndex:2147483647});
  fr.allow='autoplay';fr.style.cssText='width:100%;height:90%;border:0';const deliver=()=>fr.contentWindow?.postMessage({type:'split-source',url:source},entry.origin);
  const ready=e=>{if(e.origin===entry.origin&&e.source===fr.contentWindow&&e.data?.type==='split-ready')deliver()};window.addEventListener('message',ready);fr.onload=deliver;
  fr.src=entry.href;panel.appendChild(x);panel.appendChild(fr);document.body.appendChild(panel);x.onclick=()=>{window.removeEventListener('message',ready);panel.remove();panel=null;uri=null;label();b.focus()};
  for(const video of document.querySelectorAll('video'))video.pause();
 }
 b.onclick=()=>{if(uri){open(uri);return}armed=!armed;label()};
 // A player can reject AC3 or destroy its surface immediately. Pre-arm once, then use
 // Lampa.Player's documented abort callback so the original and trial aren't opened together.
 L.Player.listener.follow('create',e=>{if(!armed||typeof e?.abort!=='function')return;const u=resolve(e.data);if(!u)return;
  e.abort();open(u);
 });
 L.Player.listener.follow('start',d=>{uri=resolve(d);label()});
 L.Player.listener.follow('destroy',()=>{uri=null;label()});
})();

