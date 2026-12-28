"use strict";
// Compare the whole published gallery, not just the first page or active tab.
// Stable paths + source content fingerprints survive sorting, pagination and ID changes.
(() => {
 const LAST="secu.gallery.last-catalog.v1", VISIT="secu.gallery.visit.v1", TIMEOUT=30*60*1000;
 let baseline=new Set();
 function identity(item){
  if(typeof item?.like_key!=="string"||!item.like_key)return null;
  const fingerprint=item.source_sha256||item.ios_original?.sha256||item.url||"";
  return JSON.stringify([item.like_key.normalize("NFC"),fingerprint]);
 }
 function read(storage,key){
  try{return JSON.parse(storage().getItem(key)||"null");}catch{return null;}
 }
 function write(storage,key,value){
  try{storage().setItem(key,JSON.stringify(value));}catch{/* Private/restricted mode: never block the gallery. */}
 }
 const local=()=>window.localStorage, session=()=>window.sessionStorage;
 const valid=x=>Array.isArray(x)&&x.every(v=>typeof v==="string");
 function start(manifest){
  const groups=["IMAGE","GIF","SPECIAL"];
  // A malformed or partial manifest must not wipe the user's history.
  if(!groups.every(k=>Array.isArray(manifest?.categories?.[k]?.items)))return;
  const ids=groups.flatMap(k=>manifest.categories[k].items.map(identity));
  if(ids.some(v=>!v))return;
  const current=[...new Set(ids)], now=Date.now(), old=read(local,LAST), active=read(session,VISIT);
  const sameVisit=active&&valid(active.baseline)&&Number.isFinite(active.at)&&now>=active.at&&now-active.at<TIMEOUT;
  baseline=new Set(sameVisit?active.baseline:valid(old?.ids)?old.ids:[]);
  write(session,VISIT,{at:now,baseline:[...baseline]});
  write(local,LAST,{at:now,ids:current});
 }
 window.SecuNewImages={start,isNew:item=>{const key=identity(item);return key!==null&&!baseline.has(key);}};
})();
