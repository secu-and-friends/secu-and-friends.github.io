"use strict";
(()=>{
 const image=document.getElementById("heroTitleImage"),fallback=document.getElementById("heroTitleText");
 const base="https://lctpjylipevoeqbbapae.supabase.co",key="sb_publishable_DKSoVrW78dVddOiRslkD4Q_0w4woeFE";
 let serial=0,last=0;
 function textFallback(){if(image.hidden)fallback.hidden=false;}
 async function json(url,opts){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000);
  try{const r=await fetch(url,{...opts,signal:ctrl.signal,cache:"no-store"});if(!r.ok)throw Error("Title request");return await r.json();}
  finally{clearTimeout(timer);}
 }
 async function refresh(){
  const run=++serial;last=Date.now();
  // Load catalog and selected setting together; never paint a speculative default first.
  const [catalog,setting]=await Promise.allSettled([
   json("title-catalog.json",{}),
   json(base+"/rest/v1/rpc/secu_current_title_v15",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:"{}"})
  ]);
  if(run!==serial)return;
  const titles=catalog.status==="fulfilled"&&Array.isArray(catalog.value?.titles)?catalog.value.titles.filter(t=>/^(0[1-5]|S[0-9]{2})$/.test(t.id)&&/^titles\/[A-Z0-9]+-[a-f0-9]+\.png$/.test(t.url)):[];
  if(!titles.length){textFallback();return;}
  if(setting.status!=="fulfilled"&&!image.hidden)return;
  const chosen=titles.find(t=>t.id===setting.value)||titles.find(t=>t.id==="01")||titles[0];
  if(image.getAttribute("src")===chosen.url&&!image.hidden)return;
  const preload=new Image();
  preload.onload=()=>{if(run!==serial)return;image.src=chosen.url;image.hidden=false;fallback.hidden=true;};
  preload.onerror=()=>{if(run===serial)textFallback();};
  preload.src=chosen.url;
 }
 refresh();const maybe=()=>{if(!document.hidden&&Date.now()-last>1000)refresh();};window.addEventListener("focus",maybe);document.addEventListener("visibilitychange",maybe);
})();
