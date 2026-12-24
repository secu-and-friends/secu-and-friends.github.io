"use strict";
(()=>{
 const image=document.getElementById("heroTitleImage"),fallback=document.getElementById("heroTitleText");
 const base="https://lctpjylipevoeqbbapae.supabase.co",key="sb_publishable_DKSoVrW78dVddOiRslkD4Q_0w4woeFE";
 let serial=0,last=0;
 async function refresh(){
  const run=++serial;last=Date.now();
  let titles;
  try{const r=await fetch("title-catalog.json",{cache:"no-cache"});if(!r.ok)throw Error();titles=(await r.json()).titles.filter(t=>/^(0[1-5]|S[0-9]{2})$/.test(t.id)&&/^titles\/[A-Z0-9]+-[a-f0-9]+\.png$/.test(t.url));}catch{return;}
  if(run!==serial||!titles.length)return;
  let chosen=titles.find(t=>t.id==="01")||titles[0];
  // Show the default without waiting for Supabase on the first load.
  function display(t){
   if(run!==serial||image.getAttribute("src")===t.url)return;
   const preload=new Image();preload.onload=()=>{if(run!==serial)return;image.src=t.url;image.hidden=false;fallback.hidden=true;};preload.src=t.url;
  }
  if(image.hidden)display(chosen);
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000);
  try{
   const r=await fetch(base+"/rest/v1/rpc/secu_current_title_v15",{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:"{}",cache:"no-store",signal:ctrl.signal});
   if(!r.ok)throw Error();const id=await r.json();chosen=titles.find(t=>t.id===id)||chosen;
  }catch{if(!image.hidden)return;}finally{clearTimeout(timer);}
  // Cancel a slow default-image preload so it cannot overwrite the selected image.
  if(run!==serial)return;const next=++serial;
  if(image.getAttribute("src")===chosen.url)return;
  const preload=new Image();preload.onload=()=>{if(next!==serial)return;image.src=chosen.url;image.hidden=false;fallback.hidden=true;};preload.src=chosen.url;
 }
 refresh();const maybe=()=>{if(!document.hidden&&Date.now()-last>1000)refresh();};window.addEventListener("focus",maybe);document.addEventListener("visibilitychange",maybe);
})();
