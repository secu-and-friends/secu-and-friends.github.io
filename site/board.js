"use strict";
(()=>{
 const CONFIG={
  supabaseUrl:"https://lctpjylipevoeqbbapae.supabase.co",
  publishableKey:"sb_publishable_DKSoVrW78dVddOiRslkD4Q_0w4woeFE",
  turnstileSiteKey:"0x4AAAAAAG8TgC6ES_TcplHe"
 };
 const $=id=>document.getElementById(id);
 const pageSize=15;
 let page=0,loading=false,scriptPromise=null,widgetId=null,token="",sending=false;
 const dateFormat=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"});
 const element=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 function showStatus(text){$("suggestionStatus").textContent=text;}
 function setSubmit(){ $("suggestionSubmit").disabled=sending||!token; }
 function entry(row){
  const box=element("article","board-entry");
  const date=new Date(row.created_at);
  box.append(element("h3","",row.title),element("p","board-meta",String(row.author)+" · "+(Number.isNaN(+date)?"":dateFormat.format(date))));
  if(row.admin_reply){
   const reply=element("div","board-reply");
   reply.append(element("strong","","관리자 답변"),element("div","",row.admin_reply));
   box.append(reply);
  }
  return box;
 }
 function exampleEntry(){
  const box=element("article","board-entry example-entry");
  box.append(element("p","example-label","작성 예시"),element("h3","","시큐와 친구들의 크리스마스 인사를 만들어 주세요!"),element("p","board-meta","예시 작성자"));
  const reply=element("div","board-reply");
  reply.append(element("strong","","관리자 답변 예시"),element("div","","의견 수신 완료! 소중한 아이디어 감사합니다."));
  box.append(reply);
  return box;
 }
 async function list(reset=false){
  if(loading)return;
  loading=true;$("boardRefresh").disabled=true;$("boardMore").disabled=true;
  try{
   const offset=reset?0:page*pageSize;
   const params=new URLSearchParams({select:"id,title,author,created_at,admin_reply,replied_at",is_visible:"eq.true",order:"created_at.desc,id.desc",offset:String(offset),limit:String(pageSize+1)});
   const response=await fetch(CONFIG.supabaseUrl+"/rest/v1/suggestions?"+params.toString(),{headers:{apikey:CONFIG.publishableKey},cache:"no-store"});
   if(!response.ok)throw Error("list");
   const rows=await response.json();
   if(!Array.isArray(rows))throw Error("list");
   if(reset){$("boardList").replaceChildren();page=0;}
   if(reset&&!rows.length)$("boardList").append(exampleEntry());
   for(const row of rows.slice(0,pageSize))$("boardList").append(entry(row));
   page++;$("boardMore").hidden=rows.length<=pageSize;
  }catch{
   if(reset)$("boardList").replaceChildren(element("p","hint","제안 목록을 불러오지 못했습니다. 새로고침을 눌러 주세요."));
   else alert("다음 제안을 불러오지 못했습니다. 다시 시도해 주세요.");
  }finally{loading=false;$("boardRefresh").disabled=false;$("boardMore").disabled=false;}
 }
 function loadTurnstile(){
  if(window.turnstile)return Promise.resolve();
  if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{
   const script=document.createElement("script");
   script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
   script.async=true;script.defer=true;
   script.onload=()=>{if(window.turnstile)resolve();else reject(Error("turnstile"));};
   script.onerror=()=>{script.remove();reject(Error("turnstile"));};
   document.head.append(script);
  }).catch(err=>{scriptPromise=null;throw err;});
  return scriptPromise;
 }
 async function startWidget(){
  token="";setSubmit();showStatus("보안 확인을 준비하는 중입니다…");
  try{
   await loadTurnstile();
   if(!$("suggestionDialog").open)return;
   if(widgetId!==null)window.turnstile.remove(widgetId);
   widgetId=window.turnstile.render("#turnstileWidget",{
    sitekey:CONFIG.turnstileSiteKey,size:"flexible",
    callback:value=>{token=value;setSubmit();if(!sending&&$("suggestionStatus").textContent==="보안 확인을 준비하는 중입니다…")showStatus("");},
    "expired-callback":()=>{token="";setSubmit();if(!sending)showStatus("보안 확인이 만료되었습니다. 다시 확인해 주세요.");},
    "error-callback":()=>{token="";setSubmit();if(!sending)showStatus("보안 확인에 실패했습니다. 창을 닫았다가 다시 열어 주세요.");}
   });
   showStatus("");
  }catch{showStatus("보안 확인을 불러오지 못했습니다. 창을 닫았다가 다시 열어 주세요.");}
 }
 function showSuccess(){
  $("suggestionDialogTitle").textContent="의견 접수 완료";
  $("suggestionForm").hidden=true;
  $("suggestionSuccess").hidden=false;
  $("suggestionConfirm").focus();
 }
 function resetDialogView(){
  $("suggestionDialogTitle").textContent="시큐에게 부탁해요!";
  $("suggestionSuccess").hidden=true;
  $("suggestionForm").hidden=false;
 }
 function close(){
  if(!sending)$("suggestionDialog").close();
 }
 $("suggestionOpen").onclick=()=>{resetDialogView();$("suggestionDialog").showModal();startWidget();};
 $("suggestionClose").onclick=close;
 $("suggestionConfirm").onclick=close;
 $("suggestionDialog").addEventListener("cancel",e=>{if(sending)e.preventDefault();});
 $("suggestionDialog").addEventListener("close",()=>{
  token="";setSubmit();
  if(widgetId!==null&&window.turnstile){window.turnstile.remove(widgetId);widgetId=null;}
 });
 $("suggestionForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(sending||!token)return;
  const title=$("suggestionTitle").value.trim(),author=$("suggestionAuthor").value.trim(),content=$("suggestionContent").value.trim();
  if(!title||!author||!content){showStatus("제목, 작성자, 내용을 모두 입력해 주세요.");return;}
  sending=true;setSubmit();$("suggestionClose").disabled=true;showStatus("의견을 보내는 중입니다…");
  let success=false;
  try{
   const response=await fetch(CONFIG.supabaseUrl+"/functions/v1/submit-suggestion",{
    method:"POST",headers:{"Content-Type":"application/json",apikey:CONFIG.publishableKey},
    body:JSON.stringify({title,author,content,token})
   });
   const result=await response.json().catch(()=>({}));
   if(response.ok&&result?.ok!==false&&result?.success!==false&&!result?.error){
    success=true;$("suggestionForm").reset();showStatus("");
    list(true);
   }else if(response.status===429){showStatus("잠시 후 다시 시도해 주세요. 연속 등록 또는 하루 등록 횟수 제한에 걸렸습니다.");}
   else if(response.status===409){showStatus("동일한 내용이 이미 접수되었습니다.");}
   else if(response.status===400||response.status===403){showStatus("입력값 또는 보안 확인에 문제가 있습니다. 다시 확인해 주세요.");}
   else{showStatus("의견을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.");}
  }catch{showStatus("서버에 연결하지 못했습니다. 등록 여부를 확인한 후 다시 시도해 주세요.");}
  finally{
   sending=false;token="";setSubmit();$("suggestionClose").disabled=false;
   if(success){
    if(widgetId!==null&&window.turnstile){try{window.turnstile.remove(widgetId);}catch{}widgetId=null;}
    showSuccess();
   }else if(widgetId!==null&&window.turnstile){
    try{window.turnstile.reset(widgetId);}catch{}
   }
  }
 });
 $("boardRefresh").onclick=()=>list(true);
 $("boardMore").onclick=()=>list(false);
 list(true);
})();
