"use strict";
(()=>{
 const $=id=>document.getElementById(id);
 const ua=navigator.userAgent||"",isIOS=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const isAndroid=!isIOS&&(/Android/i.test(ua)||navigator.userAgentData?.platform==="Android"),isMobile=isIOS||isAndroid;
 // This is only a hint. File sharing is always decided by actual capability.
 const likelyInApp=/KAKAOTALK|Instagram|FBAN|FBAV|LINE\/|NAVER|GSA\//i.test(ua);
 const dialog=$("iosDownloadDialog"),status=$("iosStatus"),confirm=$("iosConfirm"),storageKey="secu-ios-guide-skip-v1";
 const canOpen=typeof dialog?.showModal==="function";
 let cache=null,current=null,guideOnly=false,busy=false,shareFailed=false;
 function skipped(){try{return localStorage.getItem(storageKey)==="1";}catch{return false;}}
 function remember(){if(!isIOS||$("iosGuide").hidden||guideOnly)return;try{if($("iosSkip").checked)localStorage.setItem(storageKey,"1");else localStorage.removeItem(storageKey);}catch{}}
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
 function androidDialog(){return isAndroid&&!guideOnly;}
 function fallback(show,link=false){
  $("iosFallback").hidden=!show||androidDialog()||guideOnly;
  $("iosFallbackHint").hidden=$("iosFallback").hidden;
  $("iosShowFallback").hidden=!link||show||androidDialog()||guideOnly;
  $("iosSafariHint").hidden=!(show&&likelyInApp&&!androidDialog()&&!guideOnly);
 }
 function update(){
  if(!dialog.open||guideOnly||!current||busy)return;
  const active=cache?.url===current.url?cache:null;
  const pending=!!active?.pending,ready=available(active?.file);
  const android=androidDialog();
  confirm.disabled=pending||!ready;
  confirm.hidden=!android&&!pending&&!ready;
  confirm.textContent=pending?"공유 파일 준비 중…":android?"공유하기":"확인 및 파일 공유";
  $("iosRetry").hidden=active?.state!=="error";
  if(pending){fallback(false);status.textContent=android?"저장할 수 있습니다. 공유 파일을 준비 중입니다.":"이미지 파일을 준비하고 있습니다.";return;}
  if(ready){fallback(shareFailed);status.textContent=android?"갤러리에 저장하거나 메시지·카카오톡 등으로 공유하세요.":"이미지 파일이 준비되었습니다.";return;}
  fallback(true);
  if(android){
   status.textContent=active?.state==="error"?"공유 파일 준비에 실패했습니다. 다시 준비하거나 저장한 이미지로 공유하세요.":"파일 공유를 지원하지 않는 브라우저입니다. 저장한 이미지로 공유하거나 외부 브라우저에서 시도하세요.";
  }else{
   status.textContent=active?.state==="error"?"파일을 준비하지 못했습니다. 다시 준비하거나 아래 방법을 이용하세요.":"이 브라우저에서 파일 공유를 지원하지 않습니다. Safari에서 아래 방법을 이용하세요.";
   $("iosSafariHint").hidden=false;
  }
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
  if(!isMobile||!s)return;
  if(!force&&cache?.url===s.url)return;
  cache?.controller?.abort();
  const c={url:s.url,pending:true,state:"loading",file:null,controller:new AbortController()};cache=c;
  if(!shareSupported()){c.pending=false;c.state="unsupported";update();return;}
  update();
  const timer=setTimeout(()=>c.controller.abort(),30000);
  verifiedFile(s,c.controller.signal).then(file=>{c.file=file;c.state=available(file)?"ready":"unsupported";}).catch(()=>{c.state="error";}).finally(()=>{clearTimeout(timer);c.pending=false;if(cache===c)update();});
 }
 function prepare(item){if(item)prepareSource(source(item));}
 function reveal(s,guide=false,force=false,download=null){
  current=s;guideOnly=guide;busy=false;shareFailed=force;
  const android=androidDialog();
  $("iosGuide").hidden=android||(!guide&&!force&&skipped());
  $("iosSkipLabel").hidden=guide||android;$("iosSkip").checked=skipped();
  $("iosFileInfo").hidden=guide;
  $("androidSave").hidden=!android;
  $("androidHint").hidden=!android;
  $("iosRetry").hidden=true;fallback(false);
  $("iosDownloadTitle").textContent=guide?"아이폰 저장 안내":android?"이미지 저장 및 공유":"아이폰 이미지 저장";
  confirm.classList.toggle("mobile-share-secondary",android);
  confirm.hidden=false;confirm.textContent=guide?"확인":android?"공유하기":"확인 및 파일 공유";confirm.disabled=false;status.textContent="";
  if(s){
   $("iosFileName").textContent=s.filename;
   $("iosFileDetails").textContent=(android?"공유 파일 · ":"")+fileLabel(s);
   $("iosFileDownload").href=s.url;$("iosFileDownload").download=s.filename;
   $("iosOpenImage").href=s.url;
   if(android){$("androidSave").href=download.url;$("androidSave").download=download.filename;}
  }
  if(!dialog.open)dialog.showModal();update();
  // Preserve the optional real iPhone guide capture, never show it on Android.
  if(!$("iosGuide").hidden&&!$("iosGuideCapture").dataset.checked){
   const capture=$("iosGuideCapture");capture.dataset.checked="1";
   fetch("guides/ios-share.png",{method:"HEAD"}).then(r=>{if(r.ok&&r.headers.get("content-type")?.includes("image/")){capture.onload=()=>capture.hidden=false;capture.src="guides/ios-share.png";}}).catch(()=>{});
  }
 }
 async function share(file){
  const android=androidDialog();
  busy=true;confirm.disabled=true;status.textContent="이미지 파일 공유 메뉴 여는 중…";
  try{
   // Original bytes only; no await before share, no URL fallback.
   await navigator.share({files:[file]});
   if(!dialog.open)return;
   status.textContent=android?"공유 요청을 완료했습니다. 전송 여부는 선택한 앱에서 확인하세요.":"공유 메뉴가 닫혔습니다. 사진·파일 앱에서 저장 여부를 확인하세요.";
   fallback(false,!android);
  }catch(e){
   if(!dialog.open)return;
   if(e.name==="AbortError"){
    status.textContent="공유가 취소되었거나 이용할 수 있는 앱이 없습니다. 다시 시도해 주세요.";
    fallback(false,!android);
   }else{
    shareFailed=true;
    fallback(!android);
    status.textContent=android?"파일 공유가 제한되었습니다. 저장 후 갤러리에서 공유하거나 외부 브라우저에서 시도하세요.":"파일 공유가 제한되었습니다. 아래 대체 방법을 이용해 주세요.";
    if(!android)$("iosSafariHint").hidden=false;
   }
  }finally{busy=false;confirm.disabled=false;}
 }
 function open(item){
  const s=source(item);
  if(!canOpen||!isMobile||busy)return;
  prepareSource(s,cache?.url===s.url&&cache?.state==="error");
  reveal(s,false,false,{url:item.url,filename:item.filename});
  // Keep the user's existing iPhone preference. Android always presents both choices.
  if(isIOS&&skipped()&&!likelyInApp&&cache?.url===s.url&&available(cache.file))share(cache.file);
 }
 confirm.onclick=()=>{
  if(guideOnly){try{localStorage.removeItem(storageKey);}catch{}dialog.close();return;}
  remember();if(!current||busy)return;
  if(available(cache?.url===current.url?cache.file:null)){share(cache.file);return;}
  update();
 };
 $("iosRetry").onclick=()=>{if(current){shareFailed=false;prepareSource(current,true);}};
 $("iosShowFallback").onclick=()=>{shareFailed=true;fallback(true);$("iosSafariHint").hidden=false;};
 $("iosFileDownload").addEventListener("click",()=>{remember();status.textContent="파일 다운로드를 요청했습니다. Safari 다운로드 목록 또는 파일 앱에서 확인해 주세요.";});
 $("iosOpenImage").addEventListener("click",remember);
 $("androidSave").addEventListener("click",()=>{status.textContent="다운로드를 요청했습니다. 갤러리 또는 내 파일의 다운로드에서 확인해 주세요.";});
 $("iosClose").onclick=()=>{if(!busy)dialog.close();};
 dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
 if(canOpen){
  $("iosHelpGuide").onclick=()=>reveal(null,true,true);
  $("iosPreviewGuide").hidden=!isIOS;$("iosPreviewGuide").onclick=()=>reveal(null,true,true);
 }else{$("iosHelpGuide").hidden=true;$("iosPreviewGuide").hidden=true;}
 window.SecuDownload={isIOS,isAndroid,isMobile,canOpen,source,prepare,open};
})();
