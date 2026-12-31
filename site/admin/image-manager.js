"use strict";
window.SECUImageManager={create(ctx){
 const ENDPOINT="https://secu-image-admin.acyang0428.workers.dev/";
 const $=id=>document.getElementById(id),el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const PAGE=24,LIMIT=100,names={delete:"삭제",move:"이동",restore:"복구"};
 let epoch=0,loadRun=0,previewRun=0,historyRun=0,pollRun=0,items=[],groups=[],history=[],head="",manifest=new Map(),selection=new Map(),page=1,loading=false,writing=false,ready=false,previewURL=null,confirmPlan=null,detail=null;
 const msg=(id,text="",good=false)=>{const n=$(id);n.textContent=text;n.hidden=!text;n.classList.toggle("good",good)};
 const valid=(old,e)=>ctx.getSession()===old&&epoch===e;
 const pathURL=p=>{try{const u=new URL(p,new URL("../",location.href));return u.origin===location.origin?u.href:""}catch{return ""}};
 async function api(action,body={},raw=false){
  const old=ctx.getSession();if(!old||Date.now()>=old.expires){ctx.onAuth();throw Error("다시 로그인해 주세요.")}
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),action==="preview"?30000:45000);
  try{
   const r=await fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+old.token},body:JSON.stringify({action,...body}),signal:ctl.signal,cache:"no-store"});
   if(ctx.getSession()!==old)throw Error("로그인 세션이 종료되었습니다.");
   if(r.status===401||r.status===403){ctx.onAuth();throw Error("관리자 인증이 만료되었습니다.")}
   if(!r.ok){const v=await r.json().catch(()=>null);const e=Error(v?.error||"서버 연결을 확인해 주세요.");e.status=r.status;throw e}
   return raw?await r.blob():await r.json();
  }finally{clearTimeout(timer)}
 }
 async function published(){
  const r=await fetch("../manifest.json?admin_check="+Date.now(),{cache:"no-store"});if(!r.ok)throw Error("홈페이지 목록 확인 실패");
  const d=await r.json();if(d.source_git_hash_version!==1||!Array.isArray(d.items)||!d.items.every(i=>typeof i.source_path==="string"&&/^[a-f0-9]{40}$/.test(i.source_git_sha)))throw Error("새 홈페이지 배포가 아직 확인되지 않았습니다.");
  return new Map(d.items.map(i=>[i.source_path,i]));
 }
 const same=row=>{const i=manifest.get(row.path);return i?.source_git_sha===row.sha?i:null};
 const filtered=()=>{const q=$("gmSearch").value.trim().normalize("NFC").toLocaleLowerCase(),f=$("gmFolder").value,c=$("gmCategory").value;return items.filter(r=>(!f||r.folder===f)&&(!c||r.category===c)&&(!q||[r.filename,r.character,r.path].join(" ").normalize("NFC").toLocaleLowerCase().includes(q)))};
 const visible=()=>filtered().slice((page-1)*PAGE,page*PAGE);
 function updateControls(){
  const list=filtered(),size=selection.size,countVisible=list.filter(r=>selection.has(r.path)).length,disabled=!ready||loading||writing;
  $("gmCount").textContent=size+"장 선택"+(countVisible!==size?" · 다른 검색 조건 "+(size-countVisible)+"장":"");
  $("gmResult").textContent=list.length+"장 / 전체 "+items.length+"장";
  $("gmRefresh").disabled=loading||writing;
  $("gmSelectPage").disabled=disabled||!list.length;$("gmSelectAll").disabled=disabled||!list.length;$("gmClear").disabled=disabled||!size;
  $("gmDelete").disabled=disabled||!size;$("gmMove").disabled=disabled||!size||!$("gmDestination").value;
  for(const id of ["gmSearch","gmFolder","gmCategory","gmDestination"])$(id).disabled=disabled;
 }
 function toggled(row,checked,card){
  if(!ready||loading||writing)return;
  if(checked&&!selection.has(row.path)&&selection.size>=LIMIT){msg("gmStatus","한 번에 최대 "+LIMIT+"장을 선택할 수 있습니다.");render();return}
  if(checked)selection.set(row.path,row);else selection.delete(row.path);
  if(card)card.classList.toggle("selected",checked);updateControls();
 }
 function render(){
  const list=filtered(),pages=Math.max(1,Math.ceil(list.length/PAGE));page=Math.min(page,pages);
  const grid=$("gmGrid");grid.replaceChildren();
  for(const r of visible()){
   const card=el("article","gm-card"+(selection.has(r.path)?" selected":""));
   const photo=el("button","gm-photo");photo.type="button";photo.disabled=writing;photo.setAttribute("aria-label",r.filename+" 원본 미리보기");
   const i=same(r),u=i&&pathURL(i.thumb||i.url);
   if(u){const img=el("img");img.alt=r.filename;img.loading="lazy";img.src=u;photo.append(img)}else photo.append(el("span","small muted","원본 미리보기"));
   photo.onclick=()=>preview(r);
   const label=el("label","gm-check"),check=el("input");check.type="checkbox";check.checked=selection.has(r.path);check.disabled=!ready||loading||writing;check.setAttribute("aria-label",r.filename+" 선택");check.onchange=()=>toggled(r,check.checked,card);label.append(check,el("span","",r.filename));
   card.append(photo,label,el("p","gm-meta",r.character+" · "+r.category+(i?"":" · 배포본 확인 전")));grid.append(card);
  }
  if(!visible().length)grid.append(el("p","empty",ready?"조건에 맞는 이미지가 없습니다.":loading?"이미지 목록을 불러오는 중…":"새로고침하여 GitHub 연결을 확인해 주세요."));
  $("gmPages").hidden=pages<=1;$("gmPage").textContent=page+" / "+pages;$("gmPrev").disabled=page<=1||writing;$("gmNext").disabled=page>=pages||writing;
  updateControls();
 }
 function options(id,placeholder){
  const n=$(id),before=n.value;n.replaceChildren(new Option(placeholder,""));
  for(const g of groups)n.append(new Option(g.label,g.folder));if(groups.some(g=>g.folder===before))n.value=before;
 }
 const localDate=time=>{try{return new Intl.DateTimeFormat("ko-KR",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Seoul"}).format(new Date(time.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z$/,"$1-$2-$3T$4:$5:$6.$7Z")))}catch{return time}};
 function renderHistory(){
  const box=$("gmHistory");box.replaceChildren();
  if(!history.length)box.append(el("p","small muted","작업 이력이 없습니다."));
  for(const h of history){
   const row=el("div","gm-history-row"),label=el("div");label.append(el("strong","",names[h.action]||h.action),el("p","small muted",localDate(h.time)+(h.restored?" · 복구 완료":"")));
   const b=el("button","secondary","상세 보기");b.type="button";b.disabled=writing;b.onclick=()=>openHistory(h);row.append(label,b);box.append(row);
  }
 }
 async function load(keepNotice=false){
  if(loading||!ctx.getSession())return;
  const old=ctx.getSession(),e=epoch,run=++loadRun;
  ready=false;loading=true;selection.clear();items=[];manifest.clear();history=[];head="";render();renderHistory();
  if(!keepNotice)msg("gmStatus","GitHub의 최신 원본 목록을 확인하는 중…");
  try{
   const [data,m]=await Promise.all([api("list"),published().catch(()=>new Map())]);
   if(!valid(old,e)||run!==loadRun)return;
   if(!Array.isArray(data.items)||!Array.isArray(data.groups)||!Array.isArray(data.history)||!data.head)throw Error("저장소 목록 형식이 올바르지 않습니다.");
   items=data.items.sort((a,b)=>a.folder.localeCompare(b.folder,"ko",{numeric:true})||a.filename.localeCompare(b.filename,"ko",{numeric:true}));groups=data.groups;history=data.history;head=data.head;manifest=m;ready=true;page=1;
   options("gmFolder","전체");options("gmDestination","선택해 주세요");
   if(!keepNotice)msg("gmStatus");
  }catch(err){if(valid(old,e)&&run===loadRun)msg("gmStatus",err.message==="Failed to fetch"?"이미지 관리 서버가 연결되지 않았습니다. Cloudflare Worker 주소와 배포 상태를 확인해 주세요.":err.message||"목록 확인 실패")}
  finally{if(valid(old,e)&&run===loadRun){loading=false;render();renderHistory()}}
 }
 function selectList(list){
  const next=new Map(selection);for(const row of list)next.set(row.path,row);
  if(next.size>LIMIT){msg("gmStatus","최대 100장까지 선택할 수 있어요. 검색 조건이나 카테고리를 좁혀 주세요.");return}
  selection=next;msg("gmStatus");render()
 }
 $("gmSelectPage").onclick=()=>selectList(visible());$("gmSelectAll").onclick=()=>selectList(filtered());$("gmClear").onclick=()=>{selection.clear();render()};
 $("gmRefresh").onclick=()=>load();for(const id of ["gmSearch","gmFolder","gmCategory"])$(id).addEventListener(id==="gmSearch"?"input":"change",()=>{page=1;render()});
 $("gmDestination").onchange=updateControls;$("gmPrev").onclick=()=>{if(page>1){page--;render()}};$("gmNext").onclick=()=>{page++;render()};
 function clearPreview(){++previewRun;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$("gmPreviewImage").removeAttribute("src")}
 function previewClose(){if($("gmPreviewDialog").open)$("gmPreviewDialog").close();clearPreview()}
 $("gmPreviewClose").onclick=previewClose;$("gmPreviewDialog").addEventListener("close",clearPreview);
 async function preview(row){
  if(!ctx.getSession()||writing)return;clearPreview();const old=ctx.getSession(),e=epoch,run=++previewRun;
  $("gmPreviewTitle").textContent=row.filename;$("gmPreviewStatus").textContent=row.path;$("gmPreviewImage").alt=row.filename;$("gmPreviewDialog").showModal();
  try{
   const i=same(row),src=i&&pathURL(i.ios_original?.url||i.url);
   if(src){$("gmPreviewImage").src=src;return}
   $("gmPreviewStatus").textContent="GitHub 원본을 불러오는 중…";
   const blob=await api("preview",{path:row.path,sha:row.sha},true);
   if(!valid(old,e)||run!==previewRun||!$("gmPreviewDialog").open)return;
   previewURL=URL.createObjectURL(blob);$("gmPreviewImage").src=previewURL;$("gmPreviewStatus").textContent=row.path;
  }catch(err){if(valid(old,e)&&run===previewRun)$("gmPreviewStatus").textContent=err.message||"미리보기를 불러오지 못했습니다."}
 }
 function entryList(entries,container){
  container.replaceChildren();
  for(const ent of entries){
   const line=el("div","gm-confirm-item"),i=manifest.get(ent.from||ent.to);
   const u=i?.source_git_sha===ent.sha&&pathURL(i.thumb||i.url);
   if(u){const img=el("img");img.src=u;img.alt="";line.append(img)}
   line.append(el("span","",ent.from&&ent.to?ent.from+" → "+ent.to:ent.from?"삭제: "+ent.from:"복구: "+ent.to));container.append(line)
  }
 }
 function openConfirm(action,restoration=null){
  if(!ready||loading||writing||(!restoration&&!selection.size))return;
  const rows=[...selection.values()],destination=$("gmDestination").value;
  if(action==="move"&&(!destination||rows.some(r=>r.path==="images/"+destination+"/"+r.filename))){msg("gmStatus","이동 대상 카테고리를 선택했고 동일 위치 파일이 없는지 확인해 주세요.");return}
  const entries=restoration?restoration.entries.map(x=>({from:x.to,to:x.from,sha:x.sha})):rows.map(r=>({from:r.path,to:action==="move"?"images/"+destination+"/"+r.filename:null,sha:r.sha}));
  confirmPlan={action,head,items:rows.map(r=>({path:r.path,sha:r.sha})),destination,id:restoration?.id,entries};
  $("gmConfirmTitle").textContent=entries.length+"장 "+names[action]+" 확인";
  $("gmConfirmDesc").textContent=action==="delete"?"선택한 원본 이미지만 GitHub에서 삭제합니다. 배포 후 홈페이지에서도 사라집니다. 이력에서 복구할 수 있습니다.":action==="move"?"선택한 원본 파일을 새 카테고리로 옮깁니다. 기존 경로의 좋아요 수는 삭제하지 않지만 새 위치로 이전하지 않습니다.": "선택한 작업을 되돌립니다. 같은 경로에 다른 파일이 생긴 경우에는 안전을 위해 중단합니다.";
  entryList(entries,$("gmConfirmList"));$("gmConfirmLabel").textContent="확인하려면 ‘"+names[action]+"’를 입력하세요.";
  $("gmConfirmText").value="";$("gmConfirmText").placeholder=names[action];$("gmConfirmApply").textContent=names[action]+" 실행";
  $("gmConfirmApply").className=action==="delete"?"danger":"primary";$("gmConfirmApply").disabled=true;msg("gmConfirmStatus");$("gmConfirmDialog").showModal();$("gmConfirmText").focus();
 }
 $("gmDelete").onclick=()=>openConfirm("delete");$("gmMove").onclick=()=>openConfirm("move");
 function closeConfirm(){if(!writing&&$("gmConfirmDialog").open)$("gmConfirmDialog").close()}
 $("gmConfirmClose").onclick=$("gmConfirmCancel").onclick=closeConfirm;
 $("gmConfirmDialog").addEventListener("cancel",e=>{if(writing)e.preventDefault()});
 $("gmConfirmDialog").addEventListener("close",()=>{confirmPlan=null;$("gmConfirmText").value="";$("gmConfirmList").replaceChildren()});
 $("gmConfirmText").oninput=()=>{$("gmConfirmApply").disabled=writing||!confirmPlan||$("gmConfirmText").value!==names[confirmPlan.action]};
 function freeze(on){for(const id of ["gmConfirmText","gmConfirmCancel","gmConfirmClose"])$(id).disabled=on;$("gmConfirmApply").disabled=on||!confirmPlan||$("gmConfirmText").value!==names[confirmPlan.action];render();renderHistory()}
 $("gmConfirmApply").onclick=async()=>{
  const plan=confirmPlan;if(!plan||writing||$("gmConfirmText").value!==names[plan.action]||!ctx.begin())return;
  const old=ctx.getSession(),e=epoch;writing=true;freeze(true);msg("gmConfirmStatus","GitHub 변경을 한 번의 커밋으로 처리하는 중…");
  let done=false;
  try{
   const res=await api(plan.action,{head:plan.head,items:plan.items,destination:plan.destination,id:plan.id,confirmation:names[plan.action]});
   if(!valid(old,e))return;if(!res.committed||!res.log?.id||!res.commit)throw Error("커밋 결과가 불명확합니다. 변경 이력을 확인해 주세요.");
   done=true;$("gmConfirmDialog").close();if($("gmHistoryDialog").open)$("gmHistoryDialog").close();selection.clear();msg("gmStatus",plan.entries.length+"장 "+names[plan.action]+" 커밋 완료. 홈페이지 반영 확인 중.",true);
   poll(res.log.id);
  }catch(err){if(valid(old,e)){ready=false;msg("gmConfirmStatus",(err.message||"결과를 확인하지 못했습니다.")+" 다시 실행하기 전에 닫고 최신 목록 및 작업 이력을 확인해 주세요.");}}
  finally{if(valid(old,e)){writing=false;ctx.end(old);if(!done)confirmPlan=null;freeze(false);if(done)await load(true);else render()}}
 };
 async function deployment(id){
  const result=await api("status",{id});
  if(result.status!=="completed")return {final:false,good:false,text:"GitHub 커밋 완료 · 자동 배포 "+(result.status==="waiting"?"대기 중":result.status==="queued"?"대기열":"진행 중")};
  if(result.conclusion!=="success")return {final:true,good:false,text:"커밋 완료 · 자동 배포 결과: "+result.conclusion+" (GitHub Actions에서 확인)"};
  let m;try{m=await published()}catch{return {final:false,good:false,text:"자동 배포 성공 · 실제 홈페이지 목록 확인 중"}}
  const ok=result.log.entries.every(x=>(!x.from||!m.has(x.from))&&(!x.to||m.get(x.to)?.source_git_sha===x.sha));
  return ok?{final:true,good:true,text:"자동 배포 및 실제 홈페이지 이미지 변경 확인 완료"}:{final:false,good:false,text:"자동 배포 성공 · 홈페이지 목록이 아직 일치하지 않습니다. 이후 변경 또는 전파 지연 여부를 확인해 주세요."};
 }
 async function poll(id){
  const old=ctx.getSession(),e=epoch,run=++pollRun;
  msg("gmDeploy","자동 배포 확인 중…");
  for(let i=0;i<15;i++){
   if(!valid(old,e)||run!==pollRun)return;
   try{const r=await deployment(id);if(!valid(old,e)||run!==pollRun)return;msg("gmDeploy",r.text,r.good);if(r.final)return}catch(err){if(valid(old,e)&&run===pollRun)msg("gmDeploy","배포 확인 중 연결 오류. 작업 이력에서 다시 확인할 수 있습니다.")}
   await new Promise(r=>setTimeout(r,10000));
  }
  if(valid(old,e)&&run===pollRun)msg("gmDeploy","커밋 완료. 실제 홈페이지 확인은 아직 완료되지 않았습니다. 이력에서 배포 확인을 눌러 주세요.");
 }
 async function openHistory(h){
  if(writing||!ready)return;const old=ctx.getSession(),e=epoch,run=++historyRun;
  detail=null;$("gmHistoryTitle").textContent=(names[h.action]||h.action)+" 작업 상세";$("gmHistoryList").replaceChildren();$("gmRestore").disabled=$("gmCheckDeploy").disabled=true;msg("gmHistoryStatus","이력을 불러오는 중…");$("gmHistoryDialog").showModal();
  try{const log=await api("detail",{id:h.id});if(!valid(old,e)||run!==historyRun||!$("gmHistoryDialog").open)return;detail=log;entryList(log.entries,$("gmHistoryList"));$("gmRestore").disabled=h.restored||h.action==="restore";$("gmCheckDeploy").disabled=false;msg("gmHistoryStatus",h.restored?"이미 복구한 작업입니다.":"")}
  catch(err){if(valid(old,e)&&run===historyRun)msg("gmHistoryStatus",err.message)}
 }
 $("gmHistoryClose").onclick=()=>$("gmHistoryDialog").close();
 $("gmHistoryDialog").addEventListener("close",()=>{++historyRun;detail=null;$("gmHistoryList").replaceChildren()});
 $("gmRestore").onclick=()=>{if(detail&&!$("gmRestore").disabled){const d=detail;$("gmHistoryDialog").close();openConfirm("restore",d)}};
 $("gmCheckDeploy").onclick=async()=>{if(!detail)return;const id=detail.id,old=ctx.getSession(),e=epoch,run=historyRun;$("gmCheckDeploy").disabled=true;msg("gmHistoryStatus","배포 상태 확인 중…");try{const r=await deployment(id);if(valid(old,e)&&run===historyRun)msg("gmHistoryStatus",r.text,r.good)}catch(err){if(valid(old,e)&&run===historyRun)msg("gmHistoryStatus",err.message)}finally{if(valid(old,e)&&run===historyRun)$("gmCheckDeploy").disabled=false}};
 function reset(){
  ++epoch;++loadRun;++previewRun;++historyRun;++pollRun;ready=loading=writing=false;items=[];groups=[];history=[];head="";selection.clear();manifest.clear();confirmPlan=detail=null;page=1;
  for(const id of ["gmConfirmDialog","gmHistoryDialog","gmPreviewDialog"])if($(id).open)$(id).close();
  clearPreview();for(const id of ["gmStatus","gmDeploy","gmConfirmStatus","gmHistoryStatus"])msg(id);
  $("gmSearch").value="";$("gmCategory").value="";options("gmFolder","전체");options("gmDestination","선택해 주세요");
  $("gmConfirmText").value="";$("gmConfirmList").replaceChildren();$("gmHistoryList").replaceChildren();render();renderHistory();
 }
 return {open:()=>{if(!ready&&!loading)load();else render()},reset};
}};
