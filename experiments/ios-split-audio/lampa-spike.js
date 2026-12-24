/* Optional test-profile-only plug-in. Same-origin only; no proxy, URL logging, remote telemetry or persistence. */
(()=>{const L=window.Lampa;if(!L?.Player?.listener||window.__splitAudioInstalled)return;
 const entry=new URL('index.html',document.currentScript.src);
 // An untrusted remote test page must never receive the box's signed stream URL.
 if(entry.origin!==location.origin){console.warn('Split audio: serve the experiment from the same origin as your private Lampa test instance.');return}
 window.__splitAudioInstalled=true;
 const b=document.createElement('button');b.textContent='Тест WASM-звука';Object.assign(b.style,{position:'fixed',bottom:'10px',right:'10px',zIndex:2147483646,display:'none'});document.body.append(b);
 let uri=null;L.Player.listener.follow('start',d=>{try{if(typeof d?.url!=='string'||!d.url)return;const u=new URL(d.url,location.href);if(!['http:','https:'].includes(u.protocol))return;uri=u.href;b.style.display='block';}catch{uri=null}});
 b.onclick=()=>{if(!uri)return; const overlay=document.createElement('div'), fr=document.createElement('iframe'), x=document.createElement('button');x.textContent='Вернуться в Lampa';Object.assign(overlay.style,{position:'fixed',inset:'0',background:'black',zIndex:2147483647});fr.src=entry.href;fr.allow='autoplay';fr.style.cssText='width:100%;height:90%;border:0';overlay.append(x,fr);document.body.append(overlay);x.onclick=()=>overlay.remove();
 for(const video of document.querySelectorAll('video'))video.pause();
 fr.onload=()=>fr.contentWindow.postMessage({type:'split-source',url:uri},entry.origin);};
})();
