"use strict";
const $=id=>document.getElementById(id);
let groups=[],items=[],activeGroup="",filtered=[],selected=new Set(),selecting=false,previewItem=null,shareFile=null,requestID=0;
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function makeImg(src,alt){const img=el("img");img.src=src;img.alt=alt;img.loading="lazy";img.decoding="async";return img;}
function makeCharacter(group){
 const button=el("button","character");button.type="button";button.dataset.id=group.id;button.setAttribute("aria-pressed",String(activeGroup===group.id));
 const img=el("span","character-image");
 if(group.thumb)img.append(makeImg(group.thumb,""));
 else{const shape=el("span","all-symbol");for(let i=0;i<4;i++)shape.append(el("i"));img.append(shape);}
 button.append(img,el("strong","",group.name),el("small","",group.count+"장"));
 button.addEventListener("click",()=>{activeGroup=group.id;renderCharacters();renderGallery();});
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
function renderGallery(){
 const expression=$("expression").value,q=$("search").value.trim().toLocaleLowerCase();
 filtered=items.filter(it=>(!activeGroup||it.group===activeGroup)&&(!expression||it.label===expression)&&(!q||[it.character,it.english,it.label,it.filename].join(" ").toLocaleLowerCase().includes(q)));
 const group=groups.find(g=>g.id===activeGroup);
 $("galleryTitle").textContent=group?group.name+" 이미지":"모든 이미지";
 $("resultCount").textContent=filtered.length+"장의 이미지";
 $("groupDownload").hidden=!group;
 if(group){$("groupDownload").href=group.zip;$("groupDownload").download=group.name+".zip";}
 const fragment=document.createDocumentFragment();
 for(const item of filtered){
  const tile=el("article","tile");if(selected.has(item.id))tile.classList.add("selected");
  const photo=el("button","tile-photo");photo.type="button";photo.setAttribute("aria-label",item.character+" "+item.label+" 확대 보기");photo.append(makeImg(item.thumb,item.character+" "+item.label));photo.addEventListener("click",()=>showPreview(item));
  const body=el("div","tile-body");body.append(el("span","tile-label",item.label),el("span","tile-character",item.character));
  const a=el("a","mini-save","저장 ↓");a.href=item.url;a.download=item.filename;a.setAttribute("aria-label",item.character+" "+item.label+" 이미지 저장");body.append(a);tile.append(photo,body);
  if(selecting){const checkbox=el("input","check");checkbox.type="checkbox";checkbox.checked=selected.has(item.id);checkbox.setAttribute("aria-label",item.character+" "+item.label+" 선택");checkbox.onchange=()=>{if(checkbox.checked)selected.add(item.id);else selected.delete(item.id);tile.classList.toggle("selected",checkbox.checked);updateSelection();};tile.append(checkbox);}
  fragment.append(tile);
 }
 if(!filtered.length)fragment.append(el("p","empty","조건에 맞는 이미지가 없습니다."));
 $("gallery").replaceChildren(fragment);updateSelection();
}
function showPreview(item){
 previewItem=item;shareFile=null;const token=++requestID;
 $("previewCharacter").textContent=item.character+" · "+item.english;
 $("previewTitle").textContent=item.label;
 $("previewImage").src=item.url;$("previewImage").alt=item.character+" "+item.label;
 $("downloadOne").href=item.url;$("downloadOne").download=item.filename;
 const i=filtered.findIndex(x=>x.id===item.id);
 $("previewIndex").textContent=(i+1)+" / "+filtered.length;
 $("prev").disabled=i<=0;$("next").disabled=i>=filtered.length-1;
 $("shareOne").hidden=true;
 if(!$("preview").open)$("preview").showModal();
 if(navigator.share&&navigator.canShare){
  fetch(item.url).then(r=>{if(!r.ok)throw Error();return r.blob();}).then(blob=>{
   if(token!==requestID)return;
   const file=new File([blob],item.filename,{type:"image/png"});
   if(navigator.canShare({files:[file]})){shareFile=file;$("shareOne").hidden=false;}
  }).catch(()=>{});
 }
}
function movePreview(step){const i=filtered.findIndex(x=>x.id===previewItem?.id);if(filtered[i+step])showPreview(filtered[i+step]);}
$("prev").onclick=()=>movePreview(-1);$("next").onclick=()=>movePreview(1);
$("previewClose").onclick=()=>$("preview").close();
$("preview").addEventListener("close",()=>{requestID++;previewItem=null;shareFile=null;});
$("preview").addEventListener("keydown",e=>{if(e.key==="ArrowLeft")movePreview(-1);if(e.key==="ArrowRight")movePreview(1);});
$("preview").addEventListener("click",e=>{if(e.target===$("preview"))$("preview").close();});
$("shareOne").onclick=async()=>{if(!shareFile)return;try{await navigator.share({files:[shareFile]});}catch(e){if(e.name!=="AbortError")alert("공유하지 못했습니다. 이미지 저장을 이용해 주세요.");}};
$("helpOpen").onclick=()=>$("help").showModal();$("helpClose").onclick=()=>$("help").close();
$("search").addEventListener("input",renderGallery);$("expression").addEventListener("change",renderGallery);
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
fetch("manifest.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
 groups=data.groups;items=data.items;$("allDownload").href=data.allZip;
 $("characterCount").textContent=groups.length+"명(팀)의 친구들";
 const heroGroups=[groups[1],groups[0],groups[5]].filter(Boolean);
 for(const group of heroGroups){const card=el("div","hero-card");const item=items.find(it=>it.group===group.id&&it.label==="퇴근이다!")||items.find(it=>it.group===group.id);const img=makeImg(item.thumb,"");img.loading="eager";card.append(img);$("heroArt").append(card);}
 const expressions=[...new Set(items.map(it=>it.label))];
 for(const exp of expressions){const option=el("option","",exp);option.value=exp;$("expression").append(option);}
 renderCharacters();renderGallery();
}).catch(()=>{$("gallery").replaceChildren(el("p","empty","이미지를 불러오지 못했습니다. 잠시 후 새로고침해 주세요."));});
