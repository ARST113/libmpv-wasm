/* Explicit, private, per-profile Safari torrent test. No global player hooks. */
(function(){'use strict';
 const ua=navigator.userAgent||'';
 const ios=/\b(?:iPhone|iPad|iPod)\b/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1);
 const safari=/Safari\//.test(ua)&&!/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser|GSA\//i.test(ua);
 if(!ios||!safari)return;
 const root=location.origin, assetBase=new URL('.',document.currentScript?.src||new URL('/lampac-js/uploads/ios-torrent-lab-v1-bridge.js',root).href);
 if(assetBase.origin!==root||assetBase.protocol!=='https:'||location.protocol!=='https:')return;
 const release=new URL(document.currentScript?.src||assetBase.href).searchParams.get('v');
 const asset=(name)=>{const u=new URL(name,assetBase);if(release&&/^[0-9-]{1,30}$/.test(release))u.searchParams.set('v',release);return u.href};
 const version='ios-torrent-lab-v1';
 const workerParts=/* generated worker part list */ [];
 if(window.__iosTorrentLabInstalled)return;
 let panel=null, allowedProfile=null, profileEpoch=0;
 const allowedProfileHash='__PROFILE_GUARD_SHA256__';
 function currentProfile(){try{const v=window.Lampa?.Storage?.get('lampac_profile_id','');return typeof v==='string'?v.trim():''}catch{return ''}}
 const profileAllowed=()=>!!allowedProfile&&currentProfile()===allowedProfile;
 async function refreshProfile(){const current=currentProfile(),epoch=++profileEpoch;if(current===allowedProfile&&current)return;allowedProfile=null;if(!current||current.length>128||!globalThis.crypto?.subtle)return;try{const bytes=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(current))),hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');if(epoch===profileEpoch&&currentProfile()===current&&hex===allowedProfileHash)allowedProfile=current;}catch{}}
 
 function validate(el){
  if(!el||typeof el.url!=='string'||typeof el.torrent_hash!=='string'||!/^[a-f0-9]{40,64}$/i.test(el.torrent_hash))return {error:'not-torrserver-file'};
  try{
   const u=new URL(el.url,location.href);
   if(u.protocol!=='https:')return {error:'mixed-http'};
   if(u.username||u.password)return {error:'embedded-basic-credentials'};
   if(!/\/stream\/[^/]+$/.test(u.pathname)||u.searchParams.get('link')!==el.torrent_hash||!/^\d+$/.test(u.searchParams.get('index')||'')||Number(u.searchParams.get('index'))!==Number(el.id))return {error:'not-torrserver-file'};
   if(u.hash||(!/(?:^|&)play(?:&|$)/.test(u.search.slice(1))&&!/(?:^|&)preload(?:&|$)/.test(u.search.slice(1))))return {error:'not-torrserver-play-url'};
   const expected=u.href.replace(/([?&])preload(?=&|#|$)/,'$1play');
   const resolve=window.Lampa?.Torserver?.toPlayUrl;
   if(typeof resolve!=='function'||new URL(resolve(el.url),location.href).href!==expected||!/(?:^|&)play(?:&|$)/.test(new URL(expected).search.slice(1)))return {error:'not-torrserver-play-url'};
   return {url:expected,source:new URL(expected).origin===root?'same-origin':'cross-origin'};
  }catch{return {error:'invalid-torrent-url'}}
 }
 function escapeAttr(s){return String(s).replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]));}
 function open(result,prior){
  if(panel||!profileAllowed())return;
  const overlay=document.createElement('div');panel=overlay;
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Разовый тест звука Safari');Object.assign(overlay.style,{position:'fixed',inset:'0',zIndex:'2147483600',background:'#111820',display:'flex',flexDirection:'column',paddingTop:'env(safe-area-inset-top)',paddingBottom:'env(safe-area-inset-bottom)'});
  const close=document.createElement('button');close.type='button';close.textContent='Закрыть тест и вернуться к торренту';close.style.cssText='padding:12px 10px;font:16px system-ui;background:#1f303e;color:#eef8ff;border:0;min-height:44px;text-align:center;flex:none';
  const fr=document.createElement('iframe');fr.title='Тест WASM Dolby';fr.allow='autoplay';fr.referrerPolicy='no-referrer';fr.style.cssText='border:0;width:100%;height:100%;flex:1;background:#111820;';
  const deliver=()=>{if(!profileAllowed()){close.click();return;}try{fr.contentWindow?.postMessage({type:'split-source',url:result.url||'',blocked:result.error||null,source:result.source||null,profileTest:true},root)}catch{}};
  const ready=e=>{if(e.origin===root&&e.source===fr.contentWindow&&e.data?.type==='split-ready')deliver()};
  window.addEventListener('message',ready);fr.onload=deliver;
  const decoderAssets=result.url?workerParts.map(n=>'<script defer src="'+escapeAttr(asset(n))+'"></script>').join('')+'<script defer src="'+escapeAttr(asset('ios-torrent-lab-v1-player.js'))+'"></script>':'';
  fr.srcdoc='<!doctype html><html lang="ru" data-profile-test="true" data-worklet-name="ios-torrent-lab-v1-worklet.js"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><base href="'+escapeAttr(assetBase.href)+'"><style>:root{color-scheme:dark;font:16px/1.45 system-ui;background:#111820;color:#eef3f8}*{box-sizing:border-box}main{max-width:620px;margin:0 auto;padding:10px 12px 30px}h2{font-size:21px;margin:.2em 0}p{color:#c1cedc;margin:.6em 0}button,select,input{font:inherit;min-height:44px;padding:8px 10px;border:1px solid #495868;border-radius:8px;background:#273948;color:#f4f9ff}button:disabled{opacity:.45}#start{background:#a5e5d7;color:#091c20}select,input[type=range],video,#copy{width:100%}video{display:block;aspect-ratio:16/9;background:#080b0f;margin:10px 0;border-radius:6px}.row{display:flex;gap:8px;margin:8px 0}.row button{flex:1}#state{min-height:1.55em;font-weight:650}pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:23em;overflow:auto;background:#18242e;padding:9px;font-size:12px}a{color:#9ed8ff}.fine{font-size:14px}</style><main><h2>Проверка звука торрента на iPhone</h2><p class="fine">Разовая проверка выбранного файла. Запускай только то, что законно доступно. До кнопки «Начать» чтения потока нет. Обычный плеер не изменён.</p><input id="url" type="hidden" autocomplete="off"><label for="mode">Способ декодирования</label><select id="mode"><option value="split" selected>Оригинальное видео + звук WASM</option><option value="auto">Сначала нативный плеер (если поддерживается)</option></select><div class="row"><button id="start" disabled>Начать</button><button id="pause" disabled>Пауза</button></div><button id="resume" disabled style="width:100%">Продолжить / включить звук</button><video id="v" playsinline muted disableremoteplayback></video><p id="state" role="status">Загрузка тестового плеера…</p><label for="seek">Перемотка</label><input id="seek" type="range" min="0" max="0" step="0.1" disabled><div id="metrics" class="fine">Отчёт ещё пуст.</div><pre id="stats" hidden></pre><button id="copy">Скопировать отчёт</button><p id="copy-status" aria-live="polite" class="fine"></p><details><summary>Что сохраняет отчёт</summary><p class="fine">Только технические этапы, кодеки, кадры, диапазоны чтения, буфер и ошибки. Не сохраняет фильм, torrent hash, адрес, логин, пароль или историю. Отчёт не отправляется автоматически. <a href="https://github.com/ARST113/libmpv-wasm/pull/1" rel="noreferrer" target="_blank">Исходники и лицензии</a>.</p></details></main><script src="'+escapeAttr(asset('ios-torrent-lab-v1-diag.js'))+'"></script>'+decoderAssets+'</html>';
  close.onclick=()=>{window.removeEventListener('message',ready);fr.remove();overlay.remove();panel=null;try{if(prior)window.Lampa?.Controller?.toggle(prior)}catch{}};
  overlay.appendChild(close);overlay.appendChild(fr);document.body.appendChild(overlay);
 }
 function install(){
  if(!window.Lampa?.Listener?.follow)return;if(window.__iosTorrentLabInstalled){refreshProfile();return;}
  window.__iosTorrentLabInstalled=true;refreshProfile();
  window.Lampa?.Storage?.listener?.follow?.('change',e=>{if(e?.name==='lampac_profile_id'){if(panel&&!profileAllowed())panel.querySelector('button')?.click();refreshProfile();}});
  window.Lampa.Listener.follow('torrent_file',e=>{
   if(e?.type!=='onlong'||!Array.isArray(e.menu)||!e.element||typeof e.element.torrent_hash!=='string'||typeof e.element.url!=='string')return;
   if(!profileAllowed()){refreshProfile();return;}
   if(e.menu.some(x=>x?.id===version))return;
   const result=validate(e.element),prior=window.Lampa?.Controller?.enabled?.()?.name;
   // Only the explicit test menu item invokes the isolated player. Do not call
   // Player.play(), replace view state, update history, preload or change settings.
   e.menu.push({id:version,title:'iOS: тест AC-3 / E-AC-3 (WASM)',subtitle:'Разово, с локальным техническим отчётом',onSelect:()=>{if(profileAllowed())open(result,prior)}});
  });
 }
 if(window.appready)install();else if(window.Lampa?.Listener?.follow){window.Lampa.Listener.follow('app',e=>{if(e?.type==='ready')install()});install()}
})();
