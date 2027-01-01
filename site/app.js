"use strict";
const $=id=>document.getElementById(id);
let manifest=null,category="IMAGE",groups=[],items=[],activeGroup="",filtered=[],selected=new Set(),selecting=false,previewItem=null,shareFile=null,requestID=0;
const PAGE_SIZE=24;
let currentPage=1;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function makeImg(src,alt){const img=el("img");img.src=src;img.alt=alt;img.loading="lazy";img.decoding="async";return img;}
function makeCharacter(group){
 const button=el("button","character");button.type="button";button.dataset.id=group.id;button.setAttribute("aria-pressed",String(activeGroup===group.id));
 const img=el("span","character-image");
 if(group.thumb)img.append(makeImg(group.thumb,""));
 else{const shape=el("span","all-symbol");for(let i=0;i<4;i++)shape.append(el("i"));img.append(shape);}
 button.append(img,el("strong","",group.name),el("small","",group.count+"장"));
 button.addEventListener("click",()=>{activeGroup=group.id;currentPage=1;renderCharacters();renderGallery();});
 return button;
}
function renderCharacters(){
 $("characterList").replaceChildren(makeCharacter({id:"",name:"전체",count:items.length}),...groups.map(makeCharacter));
}
function updateSelection(){
 $("selectionBar").hidden=!selecting;
 $("selectionCount").textContent=selected.size+"장 선택";
 $("selectionDownload").disabled=selected.size===0;
 $("selectionDownload").style.opacity=selected.size?"1":".5";
}
function pageButton(label,target,{disabled=false,current=false,accessibleLabel=label}={}){
 const button=el("button","page-button",label);button.type="button";button.disabled=disabled;
 button.setAttribute("aria-label",accessibleLabel);
 if(current)button.setAttribute("aria-current","page");
 button.onclick=()=>{
  if(currentPage===target)return;
  currentPage=target;
  renderGallery();
  const heading=$("galleryTitle");
  heading.focus({preventScroll:true});
  heading.scrollIntoView({block:"start",behavior:"auto"});
 };
 return button;
}
function renderPagination(totalPages){
 const nav=$("galleryPagination");
 nav.replaceChildren();nav.hidden=totalPages<=1;
 if(totalPages<=1)return;
 nav.append(pageButton("‹",currentPage-1,{disabled:currentPage===1,accessibleLabel:"이전 페이지"}));
 // Keep navigation usable even with hundreds of images.
 const pages=[...new Set([1,totalPages,...[currentPage-1,currentPage,currentPage+1].filter(n=>n>=1&&n<=totalPages)])].sort((a,b)=>a-b);
 if(totalPages<=5){pages.splice(0,pages.length,...Array.from({length:totalPages},(_,i)=>i+1));}
 let last=0;
 for(const n of pages){
  if(n-last>1){const dots=el("span","page-dots","…");dots.setAttribute("aria-hidden","true");nav.append(dots);}
  nav.append(pageButton(String(n),n,{current:n===currentPage,accessibleLabel:n+"페이지"}));
  last=n;
 }
 nav.append(pageButton("›",currentPage+1,{disabled:currentPage===totalPages,accessibleLabel:"다음 페이지"}));
}
function renderGallery(){
 const expression=$("expression").value,q=$("search").value.trim().toLocaleLowerCase();
 filtered=items.filter(it=>(!activeGroup||it.group===activeGroup)&&(!expression||it.label===expression)&&(!q||[it.character,it.english,it.label,it.filename].join(" ").toLocaleLowerCase().includes(q)));
 const group=groups.find(g=>g.id===activeGroup);
 $("galleryTitle").textContent=group?group.name+" "+(category==="GIF"?"GIF":"이미지"):({IMAGE:"모든 이미지",GIF:"모든 GIF",SPECIAL:"스페셜 이미지"}[category]);
 const totalPages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
 currentPage=Math.min(totalPages,Math.max(1,currentPage));
 const start=(currentPage-1)*PAGE_SIZE,end=Math.min(start+PAGE_SIZE,filtered.length);
 $("resultCount").textContent=filtered.length+"장의 이미지"+(totalPages>1?" · "+(start+1)+"–"+end+"장 표시 ("+currentPage+"/"+totalPages+"페이지)":"");
 window.SecuDownload?.resetPreload();
 const fragment=document.createDocumentFragment();
 for(const item of filtered.slice(start,end)){
  const tile=el("article","tile");if(selected.has(item.id))tile.classList.add("selected");
  const photo=el("button","tile-photo");photo.type="button";photo.setAttribute("aria-label",item.character+" "+item.label+" 확대 보기");photo.append(makeImg(item.format==="GIF"?item.url:item.thumb,item.character+" "+item.label));if(item.format==="GIF")photo.append(el("span","gif-label","GIF"));if(window.SecuNewImages?.isNew(item)){photo.append(el("span","new-badge","NEW"));photo.setAttribute("aria-label",item.character+" "+item.label+" 신규 이미지 확대 보기");}if(selecting)tile.classList.add("is-selecting");photo.addEventListener("click",()=>showPreview(item));
  const body=el("div","tile-body");const nameRow=el("div","tile-name-row");nameRow.append(el("span","tile-character",item.character),window.SecuLikes.makeButton(item));body.append(el("span","tile-label",item.label),nameRow);
  const mobile=window.SecuDownload;
  const a=el("a","mini-save","저장 ↓");a.href=item.url;a.download=item.filename;
  a.setAttribute("aria-label",item.character+" "+item.label+" 이미지 저장");
  // Android and PC keep their direct browser download. iOS opens the native file
  // sheet so Photos or Files can be selected; no intermediate choice dialog.
  if(mobile?.isIOS){
   const original=mobile.source(item);a.href=original.url;a.download=original.filename;
   a.addEventListener("click",e=>{if(mobile.canOpen){e.preventDefault();mobile.open(item,{action:"save"});}});
  }
  if(mobile?.isMobile&&mobile.canOpen){
   const actions=el("div","tile-direct-actions"),share=el("button","mini-share","공유");
   share.type="button";share.setAttribute("aria-label",item.character+" "+item.label+" 이미지 공유하기");
   share.onclick=()=>mobile.open(item,{action:"share"});mobile.watch(share,item,tile);
   if(mobile.isIOS)mobile.watch(a,item,null);
   actions.append(a,share);body.append(actions);
  }else body.append(a);
  tile.append(photo,body);
  if(selecting){const checkbox=el("input","check");checkbox.type="checkbox";checkbox.checked=selected.has(item.id);checkbox.setAttribute("aria-label",item.character+" "+item.label+" 선택");checkbox.onchange=()=>{if(checkbox.checked)selected.add(item.id);else selected.delete(item.id);tile.classList.toggle("selected",checkbox.checked);updateSelection();};tile.append(checkbox);}
  fragment.append(tile);
 }
 if(!filtered.length)fragment.append(el("p","empty",items.length?"조건에 맞는 이미지가 없습니다.":"아직 등록된 이미지가 없습니다. 검수를 마친 이미지부터 순차적으로 공개됩니다."));
 $("gallery").replaceChildren(fragment);renderPagination(totalPages);updateSelection();window.SecuLikes.loadPage(filtered.slice(start,end));
}
function showPreview(item){
 previewItem=item;shareFile=null;const token=++requestID;
 $("previewCharacter").textContent=item.character+" · "+item.english;
 $("previewTitle").textContent=item.label;
 $("previewImage").src=item.url;$("previewImage").alt=item.character+" "+item.label;
 $("downloadOne").href=item.url;$("downloadOne").download=item.filename;if(window.SecuDownload?.isIOS){const source=window.SecuDownload.source(item);$("downloadOne").href=source.url;$("downloadOne").download=source.filename;}
 const i=filtered.findIndex(x=>x.id===item.id);
 $("previewIndex").textContent=(i+1)+" / "+filtered.length;
 $("prev").disabled=i<=0;$("next").disabled=i>=filtered.length-1;
 $("shareOne").hidden=true;
 if(!$("preview").open)$("preview").showModal();
 if(window.SecuDownload?.isMobile){$("shareOne").hidden=!window.SecuDownload.canOpen;window.SecuDownload.prepare(item);if(window.SecuDownload.isIOS)$("iosPreviewGuide").onclick=()=>window.SecuDownload.showGuide(item);return;}
 if(navigator.share&&navigator.canShare){
  fetch(item.url).then(r=>{if(!r.ok)throw Error();return r.blob();}).then(blob=>{
   if(token!==requestID)return;
   const file=new File([blob],item.filename,{type:item.format==="GIF"?"image/gif":"image/png"});
   if(navigator.canShare({files:[file]})){shareFile=file;$("shareOne").hidden=false;}
  }).catch(()=>{});
 }
}
$("downloadOne").addEventListener("click",e=>{if(window.SecuDownload?.isIOS&&window.SecuDownload.canOpen&&previewItem){e.preventDefault();window.SecuDownload.open(previewItem,{action:"save"});}});
let previewPageChanged=false;
function movePreview(step){
 const i=filtered.findIndex(x=>x.id===previewItem?.id),next=i+step;
 if(!filtered[next])return;
 const page=Math.floor(next/PAGE_SIZE)+1;
 if(page!==currentPage){currentPage=page;previewPageChanged=true;renderGallery();}
 showPreview(filtered[next]);
}
$("prev").onclick=()=>movePreview(-1);$("next").onclick=()=>movePreview(1);
$("previewClose").onclick=()=>$("preview").close();
$("preview").addEventListener("close",()=>{requestID++;previewItem=null;shareFile=null;if(previewPageChanged){previewPageChanged=false;$("galleryTitle").scrollIntoView({block:"start",behavior:"auto"});$("galleryTitle").focus({preventScroll:true});}});
$("preview").addEventListener("keydown",e=>{if(e.key==="ArrowLeft")movePreview(-1);if(e.key==="ArrowRight")movePreview(1);});
$("preview").addEventListener("click",e=>{if(e.target===$("preview"))$("preview").close();});
$("shareOne").onclick=async()=>{if(window.SecuDownload?.isMobile&&previewItem){window.SecuDownload.open(previewItem,{action:"share"});return;}if(!shareFile)return;try{await navigator.share({files:[shareFile]});}catch(e){if(e.name!=="AbortError")alert("공유하지 못했습니다. 이미지 저장을 이용해 주세요.");}};
$("helpOpen").onclick=()=>$("help").showModal();$("helpClose").onclick=()=>$("help").close();
const resetGalleryPage=()=>{currentPage=1;renderGallery();};
$("search").addEventListener("input",resetGalleryPage);$("expression").addEventListener("change",resetGalleryPage);
$("selectMode").onclick=()=>{selecting=!selecting;selected.clear();$("selectMode").textContent=selecting?"선택 모드 종료":"여러 장 선택";renderGallery();};
$("clearSelection").onclick=()=>{selecting=false;selected.clear();$("selectMode").textContent="여러 장 선택";renderGallery();};
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?(0xedb88320^(i>>>1)):(i>>>1);return i>>>0;});
function crc32(bytes){let n=0xffffffff;for(const b of bytes)n=(n>>>8)^crcTable[(n^b)&255];return (n^0xffffffff)>>>0;}
function zipBlob(files){
 const enc=new TextEncoder(),pieces=[],central=[];let offset=0,centralLen=0;
 const date=new Date(),dosDate=((date.getFullYear()-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate(),dosTime=(date.getHours()<<11)|(date.getMinutes()<<5)|(date.getSeconds()>>1);
 for(const f of files){
  const name=enc.encode(f.name),size=f.bytes.length,crc=crc32(f.bytes);
  const h=new Uint8Array(30),dv=new DataView(h.buffer);dv.setUint32(0,0x04034b50,true);dv.setUint16(4,20,true);dv.setUint16(6,0x800,true);dv.setUint16(10,dosTime,true);dv.setUint16(12,dosDate,true);dv.setUint32(14,crc,true);dv.setUint32(18,size,true);dv.setUint32(22,size,true);dv.setUint16(26,name.length,true);
  const c=new Uint8Array(46),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(12,dosTime,true);cv.setUint16(14,dosDate,true);cv.setUint32(16,crc,true);cv.setUint32(20,size,true);cv.setUint32(24,size,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);
  pieces.push(h,name,f.bytes);central.push(c,name);offset+=h.length+name.length+size;centralLen+=c.length+name.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,centralLen,true);v.setUint32(16,offset,true);
 return new Blob([...pieces,...central,end],{type:"application/zip"});
}
$("selectionDownload").onclick=async()=>{
 const btn=$("selectionDownload"),old=btn.textContent,chosen=items.filter(it=>selected.has(it.id));if(!chosen.length)return;
 btn.disabled=true;btn.textContent="파일 준비 중…";
 try{
  const files=[];for(const it of chosen){const r=await fetch(it.url);if(!r.ok)throw Error("다운로드 실패");files.push({name:"SECU & FRIENDS/"+it.folder+"/"+it.filename,bytes:new Uint8Array(await r.arrayBuffer())});}
  const url=URL.createObjectURL(zipBlob(files));const a=el("a");a.href=url;a.download="SECU-and-FRIENDS-selected.zip";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch(e){alert("선택한 파일을 준비하지 못했습니다. 다시 시도해 주세요.");}
 finally{btn.disabled=false;btn.textContent=old;updateSelection();}
};
function switchCategory(next,initialItem=null){
 if(!manifest||!manifest.categories[next])return;
 category=next;
 const data=manifest.categories[next];
 groups=data.groups;items=data.items;activeGroup="";filtered=[];currentPage=initialItem?Math.max(1,Math.floor(items.indexOf(initialItem)/PAGE_SIZE)+1):1;selected.clear();selecting=false;
 $("selectMode").textContent="여러 장 선택";$("search").value="";
 $("charactersSection").hidden=next==="SPECIAL";
 document.querySelectorAll("[data-category]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.category===next)));
 $("expression").replaceChildren(new Option("모든 표현",""));
 for(const exp of new Set(items.map(it=>it.label)))$("expression").append(new Option(exp,exp));
 renderCharacters();renderGallery();
}
// The external browser receives a stable manifest key. Never fetch arbitrary URLs
// from a query parameter. Only a single exact match in the published manifest opens.
function openInitialGallery(){
 const key=new URLSearchParams(window.location.search).get("share_image");
 if(key&&typeof window.SecuDownload?.shareKey==="function"){
  const matches=[];
  for(const name of ["IMAGE","GIF","SPECIAL"]){
   for(const item of manifest.categories[name].items){
    if(window.SecuDownload.shareKey(item)===key)matches.push({name,item});
   }
  }
  if(matches.length===1){
   const {name,item}=matches[0];
   switchCategory(name,item);
   if(window.SecuDownload.isMobile&&window.SecuDownload.canOpen){
    // The selected image is restored in the external browser. A real tap
    // is required for the native share sheet.
    window.SecuDownload.open(item,{handoff:true});
   }else showPreview(item);
   return;
  }
  $("shareLinkNotice").textContent="선택한 이미지를 찾을 수 없습니다. 삭제되었거나 파일명이 변경되었을 수 있습니다.";
  $("shareLinkNotice").hidden=false;
 }
 switchCategory("IMAGE");
}
document.querySelectorAll("[data-category]").forEach(button=>button.onclick=()=>switchCategory(button.dataset.category));
$("noticeOpen").onclick=()=>$("noticeDialog").showModal();
$("noticeClose").onclick=()=>$("noticeDialog").close();
$("noticeDialog").addEventListener("click",e=>{if(e.target===$("noticeDialog"))$("noticeDialog").close();});
fetch("manifest.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
 manifest=data;
 window.SecuNewImages?.start(data);
 if(!data.main.length){
  $("heroArt").hidden=true;
  $("heroArt").closest(".hero").classList.add("no-art");
 }
 for(const name of ["IMAGE","GIF","SPECIAL"])$("count"+name).textContent=data.categories[name].items.length;
 $("noticeText").textContent=data.notice.trim()?data.notice:"현재 등록된 공지가 없습니다.";
 if(data.main.length){
  $("heroArt").classList.add("custom-hero");
  $("heroArt").style.gridTemplateColumns="repeat("+data.main.length+",minmax(0,1fr))";
  $("heroArt").closest(".hero").classList.add("has-custom-hero");
  $("heroArt").removeAttribute("aria-hidden");
  for(const item of data.main){const card=el("div","main-card"),img=makeImg(item.url,item.alt);img.loading="eager";card.append(img);$("heroArt").append(card);}
 }
 openInitialGallery();
}).catch(()=>{$("gallery").replaceChildren(el("p","empty","이미지를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."));});
