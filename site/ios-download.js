"use strict";
(()=>{
 const $=id=>document.getElementById(id);
 const ua=navigator.userAgent||"",isIOS=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 // This is only a hint. File sharing is always decided by actual capability.
 const likelyInApp=/KAKAOTALK|Instagram|FBAN|FBAV|LINE\/|NAVER|GSA\//i.test(ua);
 const dialog=$("iosDownloadDialog"),status=$("iosStatus"),confirm=$("iosConfirm"),storageKey="secu-ios-guide-skip-v1";
 const canOpen=typeof dialog?.showModal==="function";
 let cache=null,current=null,guideOnly=false,busy=false,shareFailed=false;
 function skipped(){try{return localStorage.getItem(storageKey)==="1";}catch{return false;}}
 function remember(){if($("iosGuide").hidden||guideOnly)return;try{if($("iosSkip").checked)localStorage.setItem(storageKey,"1");else localStorage.removeItem(storageKey);}catch{}}
 function source(item){
  const x=item.ios_original;
  if(x&&typeof x.url==="string"&&x.filename&&["image/png","image/gif"].includes(x.mime))return x;
  // During deployment a stale manifest can only provide the prior downloadable bytes.
  return {url:item.url,filename:item.filename,mime:item.format==="GIF"?"image/gif":"image/png",size:item.size,width:item.width,height:item.height,source_original:false};
 }
 function shareSupported(){return typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&typeof File==="function"&&typeof Blob==="function";}
 function available(file){try{return !!(file&&shareSupported()&&navigator.canShare({files:[file]}));}catch{return false;}}
 function fileLabel(s){
  const size=s.size>=1024*1024?(s.size/(1024*1024)).toFixed(2)+" MB":Number.isFinite(s.size)?Math.max(1,Math.round(s.size/1024))+" KB":"";
  return [s.source_original?"업로드 원본":"사이트 제공 파일",s.mime==="image/gif"?"GIF":"PNG",s.width&&s.height?s.width+" × "+s.height+" px":"",size].filter(Boolean).join(" · ");
 }
 function setSafariHint(force=false){$("iosSafariHint").hidden=!(likelyInApp||force);}
 function update(){
  if(!dialog.open||guideOnly||!current||busy)return;
  const active=cache?.url===current.url?cache:null;
  const pending=!!active?.pending;
  const ready=available(active?.file);
  confirm.disabled=pending;
  confirm.hidden=!pending&&!ready;
  confirm.textContent=pending?"파일 준비 중…":"확인 및 파일 공유";
  $("iosRetry").hidden=active?.state!=="error";
  if(pending){status.textContent="이미지 파일을 준비하고 있습니다. 아래 다운로드도 이용할 수 있습니다.";return;}
  if(ready){status.textContent="이미지 파일이 준비되었습니다. 주소가 아닌 파일 자체를 공유합니다.";setSafariHint(shareFailed);return;}
  setSafariHint(true);
  status.textContent=active?.state==="error"?"파일을 준비하지 못했습니다. 다시 준비하거나 Safari에서 다운로드해 주세요.":"이 브라우저에서 파일 공유를 지원하지 않습니다. Safari에서 아래 저장 방법을 이용해 주세요.";
 }
 async function verifiedFile(s,signal){
  const response=await fetch(s.url,{signal});
  if(!response.ok)throw Error("Download failed");
  const bytes=await response.arrayBuffer();
  const b=new Uint8Array(bytes);
  if(Number.isFinite(s.size)&&s.size!==b.byteLength)throw Error("Size mismatch");
  const signature=s.mime==="image/gif"?b.length>6&&/^GIF8[79]a$/.test(String.fromCharCode(...b.slice(0,6))):b.length>8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
  if(!signature)throw Error("Invalid image signature");
  if(s.sha256&&globalThis.crypto?.subtle){
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
   if(digest!==s.sha256)throw Error("Original integrity mismatch");
  }
  // Nothing is decoded, drawn to canvas, resized, converted or re-encoded.
  const blob=new Blob([bytes],{type:s.mime});
  return new File([blob],s.filename,{type:s.mime});
 }
 function prepareSource(s,force=false){
  if(!isIOS||!s)return;
  if(!force&&cache?.url===s.url)return;
  cache?.controller?.abort();
  const c={url:s.url,pending:true,state:"loading",file:null,controller:new AbortController()};cache=c;
  if(!shareSupported()){c.pending=false;c.state="unsupported";update();return;}
  update();
  const timer=setTimeout(()=>c.controller.abort(),30000);
  verifiedFile(s,c.controller.signal).then(file=>{c.file=file;c.state=available(file)?"ready":"unsupported";}).catch(()=>{c.state="error";}).finally(()=>{clearTimeout(timer);c.pending=false;if(cache===c)update();});
 }
 function prepare(item){if(item)prepareSource(source(item));}
 function reveal(s,guide=false,force=false){
  current=s;guideOnly=guide;busy=false;shareFailed=force;
  $("iosGuide").hidden=!guide&&!force&&skipped();
  $("iosSkipLabel").hidden=guide;$("iosSkip").checked=skipped();
  $("iosFileInfo").hidden=guide;$("iosFallback").hidden=guide;$("iosFallbackHint").hidden=guide;
  $("iosRetry").hidden=true;setSafariHint(force);
  $("iosDownloadTitle").textContent=guide?"아이폰 저장 안내":"아이폰 이미지 저장";
  confirm.hidden=false;confirm.textContent=guide?"확인":"확인 및 파일 공유";confirm.disabled=false;status.textContent="";
  if(s){
   $("iosFileName").textContent=s.filename;$("iosFileDetails").textContent=fileLabel(s);
   $("iosFileDownload").href=s.url;$("iosFileDownload").download=s.filename;
   $("iosOpenImage").href=s.url;
  }
  if(!dialog.open)dialog.showModal();update();
  // Optional actual iPhone screenshot, added only when supplied.
  if(!$("iosGuide").hidden&&!$("iosGuideCapture").dataset.checked){
   const capture=$("iosGuideCapture");capture.dataset.checked="1";
   fetch("guides/ios-share.png",{method:"HEAD"}).then(r=>{if(r.ok&&r.headers.get("content-type")?.includes("image/")){capture.onload=()=>capture.hidden=false;capture.src="guides/ios-share.png";}}).catch(()=>{});
  }
 }
 async function share(file,s){
  busy=true;confirm.disabled=true;status.textContent="이미지 파일 공유 메뉴 여는 중…";
  try{
   // No await before navigator.share: retain the user's transient activation.
   // Never set a title, text, or URL; never call a URL-sharing fallback.
   await navigator.share({files:[file]});
   if(!dialog.open)return;
   status.textContent="공유 메뉴가 닫혔습니다. 실제 저장 여부는 사진·파일 앱에서 확인해 주세요. 저장 항목이 없었다면 아래 대체 방법을 이용하세요.";
   setSafariHint(true);
  }catch(e){
   if(!dialog.open)reveal(s,false,true);
   if(e.name==="AbortError")status.textContent="공유가 취소되었거나 대상 앱이 없었습니다. 다시 시도하거나 아래 저장 방법을 이용하세요.";
   else status.textContent="파일 공유가 제한되었습니다. Safari에서 다운로드하거나 이미지를 열어 저장하세요.";
   shareFailed=true;setSafariHint(true);
  }finally{busy=false;confirm.disabled=false;}
 }
 function open(item){
  const s=source(item);
  if(!canOpen)return;
  prepareSource(s,cache?.url===s.url&&cache?.state==="error");
  // After the user skips detailed guidance, a prepared file can share immediately
  // on a normal browser. In an in-app browser keep the fallback accessible.
  if(skipped()&&!likelyInApp&&cache?.url===s.url&&available(cache.file)){reveal(s);share(cache.file,s);return;}
  reveal(s);
 }
 confirm.onclick=()=>{
  if(guideOnly){try{localStorage.removeItem(storageKey);}catch{}dialog.close();return;}
  remember();if(!current||busy)return;
  if(available(cache?.url===current.url?cache.file:null)){share(cache.file,current);return;}
  setSafariHint(true);update();
 };
 $("iosRetry").onclick=()=>{if(current)prepareSource(current,true);};
 $("iosFileDownload").addEventListener("click",()=>{remember();status.textContent="파일 다운로드를 요청했습니다. Safari 다운로드 목록 또는 파일 앱에서 확인해 주세요.";});
 $("iosOpenImage").addEventListener("click",remember);
 $("iosClose").onclick=()=>{if(!busy)dialog.close();};
 dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
 if(canOpen){
  $("iosHelpGuide").onclick=()=>reveal(null,true,true);
  $("iosPreviewGuide").hidden=!isIOS;$("iosPreviewGuide").onclick=()=>reveal(null,true,true);
 }else{$("iosHelpGuide").hidden=true;$("iosPreviewGuide").hidden=true;}
 window.SecuDownload={isIOS,canOpen,source,prepare,open};
})();
