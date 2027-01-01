"use strict";
(()=>{
 const $=id=>document.getElementById(id);
 const ua=navigator.userAgent||"",isIOS=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const isAndroid=!isIOS&&(/Android/i.test(ua)||navigator.userAgentData?.platform==="Android"),isMobile=isIOS||isAndroid;
 const likelyInApp=/KAKAOTALK|Instagram|FBAN|FBAV|LINE\/|NAVER|GSA\//i.test(ua);
 const isSamsung=isAndroid&&!likelyInApp&&/SamsungBrowser/i.test(ua);
 const homepage="https://secu-and-friends.github.io/";
 const dialog=$("iosDownloadDialog"),status=$("iosStatus"),confirm=$("iosConfirm");
 const canOpen=typeof dialog?.showModal==="function";
 const cache=new Map();let observer=null,prefetched=0,current=null,currentAction="share",busy=false,attempt=0,guideOnly=false,androidAddress=homepage;
 const MAX_FILES=8,MAX_BYTES=24*1024*1024,MAX_PREFETCH=4,MAX_PREFETCH_SIZE=2*1024*1024;
 function source(item){
  const x=item.ios_original;
  if(x&&typeof x.url==="string"&&x.filename&&["image/png","image/gif"].includes(x.mime))return x;
  return {url:item.url,filename:item.filename,mime:item.format==="GIF"?"image/gif":"image/png",size:item.size,width:item.width,height:item.height,source_original:false};
 }
 function shareKey(item){
  const key=item?.like_key||item?.relative_path||item?.url;
  return typeof key==="string"?key:"";
 }
 function shareAddress(item){
  const address=new URL(homepage),key=shareKey(item);
  if(key)address.searchParams.set("share_image",key);
  return address.href;
 }
 function setAndroidAddress(item){
  androidAddress=shareAddress(item);
  $("androidOpenSamsung").href=androidAddress.replace(/^https:\/\//,"intent://")+"#Intent;scheme=https;package=com.sec.android.app.sbrowser;S.browser_fallback_url="+encodeURIComponent(androidAddress)+";end";
  $("androidManualAddress").value=androidAddress;
 }
 function shareSupported(){return typeof navigator.share==="function"&&typeof navigator.canShare==="function"&&typeof File==="function"&&typeof Blob==="function";}
 function available(file){try{return !!(file&&shareSupported()&&navigator.canShare({files:[file]}));}catch{return false;}}
 function fileLabel(s){
  const size=s.size>=1024*1024?(s.size/(1024*1024)).toFixed(2)+" MB":Number.isFinite(s.size)?Math.max(1,Math.round(s.size/1024))+" KB":"";
  return [s.source_original?"업로드 원본":"사이트 제공 파일",s.mime==="image/gif"?"GIF":"PNG",s.width&&s.height?s.width+" × "+s.height+" px":"",size].filter(Boolean).join(" · ");
 }
 function cacheKey(s){return s.url+"|"+s.filename+"|"+(s.sha256||"");}
 function lookup(s){return cache.get(cacheKey(s));}
 function trimCache(keep){
  let bytes=[...cache.values()].reduce((n,c)=>n+(c.file?.size||0),0);
  for(const [k,c] of cache){
   if(cache.size<=MAX_FILES&&bytes<=MAX_BYTES)break;
   if(k===keep)continue;
   c.controller?.abort();bytes-=c.file?.size||0;cache.delete(k);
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
  const key=cacheKey(s),old=cache.get(key);
  if(old&&!force){cache.delete(key);cache.set(key,old);return old;}
  old?.controller?.abort();cache.delete(key);
  const c={state:"loading",file:null,controller:new AbortController(),promise:null};
  cache.set(key,c);trimCache(key);
  if(!shareSupported()){c.state="unsupported";c.promise=Promise.resolve(c);return c;}
  const timer=setTimeout(()=>c.controller.abort(),30000);
  c.promise=verifiedFile(s,c.controller.signal).then(file=>{c.file=file;c.state=available(file)?"ready":"unsupported";})
   .catch(()=>{c.state="error";}).finally(()=>{clearTimeout(timer);if(cache.get(key)===c)trimCache(key);}).then(()=>c);
  return c;
 }
 function prepare(item){
  if(isMobile&&item&&shareSupported())prepareSource(source(item));
 }
 // Only a few visible cards per gallery page are warmed; never fetch an entire gallery.
 // A pointer press or viewing a single image also starts that exact file early.
 function resetPreload(){
  observer?.disconnect();observer=null;prefetched=0;
  if(!isMobile||!shareSupported()||navigator.connection?.saveData||typeof IntersectionObserver!=="function")return;
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting)continue;
    observer?.unobserve(entry.target);
    const item=entry.target._secuShareItem;
    if(!item||prefetched>=MAX_PREFETCH)continue;
    const s=source(item);
    if(Number.isFinite(s.size)&&s.size<=MAX_PREFETCH_SIZE&&!lookup(s)){prefetched++;prepareSource(s);}
   }
  },{rootMargin:"100px 0px",threshold:0});
 }
 function watch(button,item,target=button){
  if(!isMobile)return;
  if(target){target._secuShareItem=item;observer?.observe(target);}
  const warm=()=>prepare(item);
  button.addEventListener("pointerdown",warm,{passive:true});
  button.addEventListener("focus",warm);
  // Some mobile browsers do not dispatch Pointer Events.
  button.addEventListener("touchstart",warm,{passive:true});
 }
 function hideFallback(){
  for(const id of ["iosFallback","iosFallbackHint","iosSafariHint","androidBrowserHelp","androidSave","androidHint","iosShowFallback","iosRetry"])$(id).hidden=true;
  $("androidBrowserStatus").textContent="";$("androidManualAddress").hidden=true;
 }
 function showDialog(item,action,message,mode){
  if(!canOpen)return;
  current=item;currentAction=action;guideOnly=false;
  const s=source(item);
  hideFallback();$("iosGuide").hidden=true;$("iosSkipLabel").hidden=true;
  $("iosFileInfo").hidden=false;$("iosFileName").textContent=s.filename;$("iosFileDetails").textContent=fileLabel(s);
  $("iosDownloadTitle").textContent=action==="save"?"이미지 저장":"이미지 공유";
  confirm.classList.remove("mobile-share-secondary");confirm.hidden=true;confirm.disabled=false;status.textContent=message;
  $("iosFileDownload").href=s.url;$("iosFileDownload").download=s.filename;$("iosOpenImage").href=s.url;
  if(isAndroid){setAndroidAddress(item);$("androidSave").href=item.url;$("androidSave").download=item.filename;}
  if(mode==="loading"){confirm.hidden=false;confirm.disabled=true;confirm.textContent="이미지 파일 준비 중…";}
  if(mode==="ready"){confirm.hidden=false;confirm.textContent=action==="save"?"저장하기":"공유하기";}
  if(mode==="retry")$("iosRetry").hidden=false;
  if(mode==="fallback"||mode==="retry"){
   if(isAndroid){
    $("androidSave").hidden=false;$("androidHint").hidden=false;
    $("androidBrowserHelp").hidden=isSamsung;
   }else{
    $("iosSafariHint").hidden=false;$("iosFallback").hidden=false;$("iosFallbackHint").hidden=false;
    // Carry the exact selection when the in-app browser opens the current page in Safari.
    if(likelyInApp){try{history.replaceState(history.state,"",shareAddress(item));}catch{}}
   }
   if(available(lookup(s)?.file)){confirm.hidden=false;confirm.textContent=action==="save"?"저장하기":"공유하기";}
  }
  if(!dialog.open)dialog.showModal();
 }
 function setReady(item,action,message){
  showDialog(item,action,message,"ready");
 }
 function fallback(item,action,message,{retry=false,launch=false}={}){
  showDialog(item,action,message,retry?"retry":"fallback");
  // An external browser cannot inherit this document's user activation. The exact
  // manifest item will be restored and prepared there instead of searching again.
  if(launch&&isAndroid&&!isSamsung){
   try{window.location.href=$("androidOpenSamsung").href;}catch{}
  }
 }
 function closeInternal(){
  if(dialog.open)dialog.close();
 }
 async function nativeShare(item,action,file,token,delayed=false){
  if(token!==attempt||busy)return;
  busy=true;
  // Invoke before awaiting anything; the actual original File is the only payload.
  try{
   const result=navigator.share({files:[file]});
   closeInternal();
   await result;
  }catch(e){
   if(token!==attempt)return;
   if(e?.name==="AbortError"){closeInternal();return;}
   if(e?.name==="NotAllowedError"&&delayed&&!likelyInApp){
    setReady(item,action,"파일 준비 완료. 브라우저가 새 터치를 요구하여 한 번만 더 눌러 주세요.");
   }else fallback(item,action,isAndroid?"현재 브라우저에서 파일 공유가 제한되었습니다.":"현재 브라우저에서 파일 저장·공유가 제한되었습니다.");
  }finally{busy=false;}
 }
 function completed(item,action,c,token){
  if(token!==attempt)return;
  if(c.state==="error"){fallback(item,action,"이미지 파일을 준비하지 못했습니다. 다시 준비해 주세요.",{retry:true});return;}
  if(!available(c.file)){fallback(item,action,isAndroid?"현재 브라우저에서는 파일 공유를 지원하지 않습니다.":"Safari에서 다시 시도하거나 아래 대체 방법을 이용해 주세요.",{launch:isAndroid&&!isSamsung&&navigator.userActivation?.isActive===true});return;}
  if(navigator.userActivation?.isActive===false){
   setReady(item,action,"파일 준비 완료. 브라우저가 새 터치를 요구하여 한 번만 더 눌러 주세요.");return;
  }
  nativeShare(item,action,c.file,token,true);
 }
 function open(item,{handoff=false,action="share"}={}){
  if(!isMobile||!item||busy)return;
  const token=++attempt,s=source(item);
  if(!canOpen){if(isIOS)window.location.href=s.url;return;}
  if(!shareSupported()){
   fallback(item,action,isAndroid?(isSamsung?"현재 브라우저에서는 파일 공유가 지원되지 않습니다.":"외부 브라우저에서 선택한 이미지의 공유를 계속합니다."):"Safari에서 저장·공유하거나 아래 대체 방법을 이용해 주세요.",{launch:!handoff&&isAndroid&&!isSamsung});return;
  }
  const c=prepareSource(s,lookup(s)?.state==="error");
  if(handoff){
   showDialog(item,action,"선택한 이미지 파일을 준비하고 있습니다.","loading");
   c.promise.then(result=>{
    if(token!==attempt)return;
    if(available(result.file))setReady(item,action,"선택한 이미지가 준비되었습니다. 공유하기를 한 번 눌러 주세요.");
    else fallback(item,action,result.state==="error"?"이미지 파일을 준비하지 못했습니다. 다시 준비해 주세요.":"현재 브라우저에서는 파일 공유를 지원하지 않습니다.",{retry:result.state==="error"});
   });return;
  }
  if(available(c.file)){nativeShare(item,action,c.file,token);return;}
  if(c.state==="unsupported"){
   fallback(item,action,isAndroid?"현재 브라우저에서는 파일 공유가 제한되어 있습니다.":"Safari에서 저장·공유하거나 아래 대체 방법을 이용해 주세요.",{launch:isAndroid&&!isSamsung});return;
  }
  // On a cold cache, attempt automatic native sharing as soon as the file is ready.
  // If the browser expires activation while fetching, only then ask for a second tap.
  showDialog(item,action,"이미지 파일을 준비하고 있습니다.","loading");
  c.promise.then(result=>completed(item,action,result,token));
 }
 confirm.onclick=()=>{
  if(guideOnly){dialog.close();return;}
  if(!current||busy)return;
  const c=lookup(source(current));
  if(available(c?.file)){nativeShare(current,currentAction,c.file,++attempt);}
 };
 $("iosRetry").onclick=()=>{if(current&&!busy){const item=current,action=currentAction;cache.delete(cacheKey(source(item)));open(item,{action});}};
 $("iosFileDownload").addEventListener("click",()=>{status.textContent="다운로드를 요청했습니다. 파일 앱에서 저장 여부를 확인해 주세요.";});
 $("androidSave").addEventListener("click",()=>{status.textContent="다운로드를 요청했습니다. 갤러리 또는 내 파일의 다운로드에서 확인해 주세요.";});
 $("androidOpenSamsung").addEventListener("click",()=>{$("androidBrowserStatus").textContent="연결되지 않으면 아래 주소 복사를 이용해 주세요.";});
 $("androidCopyAddress").onclick=async()=>{
  const message=$("androidBrowserStatus"),field=$("androidManualAddress");
  try{
   if(typeof navigator.clipboard?.writeText!=="function")throw Error("Clipboard unavailable");
   await navigator.clipboard.writeText(androidAddress);
   message.textContent="선택한 이미지 주소를 복사했습니다. 삼성 인터넷 또는 Chrome에서 열어 주세요.";
  }catch{field.hidden=false;field.focus();field.select();message.textContent="주소를 길게 눌러 복사한 뒤 외부 브라우저에서 열어 주세요.";}
 };
 $("iosClose").onclick=()=>{attempt++;dialog.close();};
 dialog.addEventListener("cancel",()=>{attempt++;});
 function guide(item=null){
  attempt++;guideOnly=true;current=item;hideFallback();status.textContent="";
  $("iosDownloadTitle").textContent="아이폰 저장 안내";$("iosGuide").hidden=false;$("iosSkipLabel").hidden=true;$("iosFileInfo").hidden=true;
  confirm.hidden=false;confirm.disabled=false;confirm.textContent="확인";confirm.classList.remove("mobile-share-secondary");
  if(item&&isIOS){
   $("iosShowFallback").hidden=false;
   $("iosShowFallback").onclick=()=>{
    showDialog(item,"save","공유 메뉴에 저장 항목이 없다면 아래 대체 저장 방법을 이용해 주세요.","fallback");
   };
  }
  if(!dialog.open)dialog.showModal();
  const capture=$("iosGuideCapture");
  if(!capture.dataset.checked){capture.dataset.checked="1";fetch("guides/ios-share.png",{method:"HEAD"}).then(r=>{if(r.ok&&r.headers.get("content-type")?.includes("image/")){capture.onload=()=>capture.hidden=false;capture.src="guides/ios-share.png";}}).catch(()=>{});}
 }
 $("iosHelpGuide").hidden=!canOpen;$("iosPreviewGuide").hidden=!isIOS||!canOpen;
 if(canOpen){$("iosHelpGuide").onclick=()=>guide();$("iosPreviewGuide").onclick=()=>guide();}
 window.SecuDownload={isIOS,isAndroid,isMobile,canOpen,source,prepare,open,shareKey,shareAddress,resetPreload,watch,showGuide:guide};
})();
