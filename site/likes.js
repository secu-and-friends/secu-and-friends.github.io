"use strict";
(()=>{
 const API="https://lctpjylipevoeqbbapae.supabase.co/rest/v1/rpc/";
 const KEY="sb_publishable_DKSoVrW78dVddOiRslkD4Q_0w4woeFE";
 const STORAGE="secu-friends-like-voter-v12";
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 let voter=null;
 try{
  const old=localStorage.getItem(STORAGE);
  if(old&&uuid.test(old)) voter=old;
  else if(globalThis.crypto?.randomUUID){
   const next=crypto.randomUUID();localStorage.setItem(STORAGE,next);
   if(localStorage.getItem(STORAGE)===next)voter=next;
  }
 }catch(_){/* Counts remain readable; no votes without a persistent browser ID. */}
 const compactCount=new Intl.NumberFormat("ko-KR",{notation:"compact",maximumFractionDigits:1});
 const states=new Map(),pending=new Set(),revision=new Map();
 let visible=[],generation=0;
 const $=id=>document.getElementById(id);
 const element=(tag,className,text)=>{const n=document.createElement(tag);n.className=className;if(text!==undefined)n.textContent=text;return n;};
 function status(message="") {const box=$("likeStatus");if(box){box.textContent=message;box.hidden=!message;}}
 async function rpc(name,payload){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  try{
   const response=await fetch(API+name,{method:"POST",headers:{apikey:KEY,"Content-Type":"application/json"},body:JSON.stringify(payload),cache:"no-store",signal:controller.signal});
   const value=await response.json().catch(()=>null);
   if(!response.ok){const e=Error("like API");e.code=value?.code;throw e;}
   return value;
  }finally{clearTimeout(timer);}
 }
 function paint(button){
  const key=button.dataset.likeKey,s=states.get(key),waiting=pending.has(key);
  button.querySelector(".heart").textContent=s?.liked?"♥":"♡";
  button.querySelector(".like-number").textContent=s?(s.like_count>=1000?compactCount.format(s.like_count):String(s.like_count)):"–";
  button.setAttribute("aria-pressed",String(!!s?.liked));
  button.setAttribute("aria-busy",String(waiting));
  button.disabled=waiting||!voter||!key;
  button.title=!voter?"이 브라우저에서는 추천 기록을 저장할 수 없습니다.":s?`표시 추천 수 ${s.like_count.toLocaleString("ko-KR")} · 다시 누르면 추천 상태가 바뀝니다.`:"추천 수를 다시 불러오려면 누르세요.";
 }
 function paintKey(key){for(const button of document.querySelectorAll(".like-button"))if(button.dataset.likeKey===key)paint(button);}
 function accept(row){
  if(!row||typeof row.image_key!=="string"||!Number.isSafeInteger(row.like_count)||row.like_count<0||typeof row.liked!=="boolean")return false;
  states.set(row.image_key,row);paintKey(row.image_key);return true;
 }
 async function refresh(keys){
  if(!keys.length)return;
  const snapshot=new Map(keys.map(k=>[k,revision.get(k)||0]));
  const data=await rpc("secu_like_list_v12",{p_image_keys:keys,p_voter:voter});
  if(!Array.isArray(data)||data.length!==keys.length)throw Error("incomplete like data");
  for(const row of data){
   const k=row?.image_key;
   if(snapshot.has(k)&&!pending.has(k)&&(revision.get(k)||0)===snapshot.get(k)){
    if(!accept(row))throw Error("invalid like data");
   }
  }
 }
 async function toggle(key){
  if(!voter||pending.has(key))return;
  if(!states.has(key)){
   try{await refresh([key]);if(!states.has(key))throw Error();}
   catch{status("추천 기능을 불러오지 못했습니다. 잠시 후 하트를 다시 눌러 주세요.");return;}
  }
  if(pending.has(key))return;
  const desired=!states.get(key).liked;
  pending.add(key);revision.set(key,(revision.get(key)||0)+1);paintKey(key);status();
  try{
   const row=await rpc("secu_like_set_v12",{p_image_key:key,p_voter:voter,p_liked:desired});
   if(row?.image_key!==key||!accept(row))throw Error("invalid like response");
  }catch(error){
   // An interrupted request may have committed; reload the server result instead of inventing a count.
   pending.delete(key);revision.set(key,(revision.get(key)||0)+1);
   states.delete(key);paintKey(key);
   try{await refresh([key]);}catch{}
   status(error.code==="PT429"?"추천을 너무 빠르게 변경했습니다. 잠시 후 다시 시도해 주세요.":"추천 상태를 확인해 주세요. 연결이 원활하지 않습니다.");
  }finally{pending.delete(key);paintKey(key);}
 }
 function makeButton(item){
  const button=element("button","like-button");button.type="button";button.dataset.likeKey=item.like_key||"";
  button.setAttribute("aria-label",`${item.character} ${item.label} 좋아요`);
  const heart=element("span","heart","♡");heart.setAttribute("aria-hidden","true");
  const number=element("span","like-number","–");number.setAttribute("aria-live","polite");
  button.append(heart,number);paint(button);
  button.addEventListener("click",()=>toggle(button.dataset.likeKey));
  return button;
 }
 function loadPage(items){
  visible=[...new Set(items.map(item=>item.like_key).filter(Boolean))];
  const run=++generation;status();
  if(!visible.length)return;
  refresh(visible).then(()=>{
   if(run===generation&&!voter)status("브라우저 저장소를 사용할 수 없어 추천 수만 확인할 수 있습니다.");
  }).catch(()=>{
   if(run===generation)status("추천 수를 불러오지 못했습니다. 잠시 후 하트를 다시 눌러 주세요.");
  });
 }
 window.SecuLikes={makeButton,loadPage};
})();
