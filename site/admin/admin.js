"use strict";
(()=>{
 const BASE="https://lctpjylipevoeqbbapae.supabase.co",API_KEY="sb_publishable_DKSoVrW78dVddOiRslkD4Q_0w4woeFE";
 const $=id=>document.getElementById(id),node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const fmt=new Intl.NumberFormat("ko-KR"),datefmt=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",dateStyle:"medium",timeStyle:"short"});
 const date=v=>{const d=new Date(v);return v&&!Number.isNaN(+d)?datefmt.format(d):""};
 const SP=15,LP=24;let session=null,expiresTimer=null,authEpoch=0,active="suggestions",sPage=1,sFilter="hidden",lPage=1,images=[],stats=new Map(),likesLoaded=false,loadingS=false,loadingL=false,sTotal=0,pendingWrites=0,sRun=0,lRun=0,searchValue="",categoryValue="all",sortValue="actual";
 const dirty=new Set();
 const imageManager=window.SECUImageManager.create({getSession:()=>session,onAuth:()=>lock("관리자 권한 또는 로그인 시간이 만료되었습니다. 다시 로그인해 주세요."),begin:()=>{if(!session||pendingWrites||dirty.size)return false;++pendingWrites;return true},end:old=>{if(session===old)pendingWrites=Math.max(0,pendingWrites-1)}});
 let tRun=0,titleItems=[],currentTitle=null,selectedTitle=null,titleLoading=false,titleSaving=false,deleteRow=null,deleting=false;
 function message(id,text="",success=false){const e=$(id);e.textContent=text;e.hidden=!text;e.classList.toggle("good",success);}
 function rowMessage(e,text,success=false){e.textContent=text;e.classList.toggle("good",success);}
 function mayLeave(){if(pendingWrites){alert("저장 중입니다. 잠시 기다려 주세요.");return false;}if(!dirty.size)return true;if(!confirm("저장하지 않은 수정 내용이 있습니다. 변경 내용을 버릴까요?"))return false;dirty.clear();return true;}
 function changed(key,on){if(on)dirty.add(key);else dirty.delete(key);}
 function busy(button,on){button.disabled=on;}
 function httpError(response,value){const e=new Error("request failed");e.status=response.status;e.code=value?.code||value?.error_code;return e;}
 async function request(path,payload,token=null){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{const headers={apikey:API_KEY,"Content-Type":"application/json"};if(token)headers.Authorization="Bearer "+token;
   const response=await fetch(BASE+path,{method:"POST",headers,body:JSON.stringify(payload),cache:"no-store",signal:controller.signal});
   const value=await response.json().catch(()=>null);if(!response.ok)throw httpError(response,value);return value;
  }finally{clearTimeout(timer);}
 }
 async function rpc(name,payload={}){
  const s=session;if(!s||Date.now()>=s.expires){lock("로그인 시간이 만료되었습니다. 다시 로그인해 주세요.");throw Error("Session expired");}
  try{const value=await request("/rest/v1/rpc/"+name,payload,s.token);if(session!==s)throw Error("Session closed");return value;}
  catch(e){if(session===s&&(e.status===401||e.status===403||e.code==="42501"))lock("관리자 권한 또는 로그인 시간이 만료되었습니다. 다시 로그인해 주세요.");throw e;}
 }
 function lock(reason=""){
  imageManager.reset();
  ++authEpoch;++sRun;++lRun;++tRun;titleItems=[];currentTitle=selectedTitle=null;titleLoading=titleSaving=deleting=false;deleteRow=null;clearTimeout(expiresTimer);session=null;pendingWrites=0;dirty.clear();images=[];stats.clear();likesLoaded=false;loadingS=false;loadingL=false;sTotal=0;sPage=1;lPage=1;
  $("dashboard").hidden=true;$("loginPanel").hidden=false;$("logout").hidden=true;$("suggestionList").replaceChildren();$("likesList").replaceChildren();$("password").value="";$("loginSubmit").disabled=false;
  if($("imagePreview").open)$("imagePreview").close();$("previewImage").removeAttribute("src");if($("deleteDialog").open)$("deleteDialog").close();$("deleteSummary").textContent="";$("deleteConfirmText").value="";$("regularTitles").replaceChildren();$("seasonTitles").replaceChildren();$("titleSelection").hidden=true;$("selectedTitlePreview").removeAttribute("src");message("loginStatus",reason);
 }
 function showDashboard(){
  $("loginPanel").hidden=true;$("dashboard").hidden=false;$("logout").hidden=false;$("suggestionFilter").value="hidden";sFilter="hidden";active="suggestions";
  $("tabSuggestions").setAttribute("aria-pressed","true");$("tabLikes").setAttribute("aria-pressed","false");$("suggestionsPanel").hidden=false;$("likesPanel").hidden=true;$("titlesPanel").hidden=true;$("tabTitles").setAttribute("aria-pressed","false");$("tabImageManager").setAttribute("aria-pressed","false");$("imageManagerPanel").hidden=true;message("suggestionStatus");loadSuggestions();
 }
 $("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();if($("loginSubmit").disabled)return;
  const epoch=++authEpoch,email=$("email").value.trim(),password=$("password").value;
  if(!email||!password)return;busy($("loginSubmit"),true);message("loginStatus","로그인 중입니다…");
  try{
   const response=await request("/auth/v1/token?grant_type=password",{email,password});
   $("password").value="";if(epoch!==authEpoch)return;
   if(!response?.access_token||!Number.isFinite(Number(response.expires_in)))throw Error("Invalid authentication response");
   // The access token is kept in this tab's memory only. Do not retain or use the refresh token.
   const until=Date.now()+Math.min(Number(response.expires_in),3600)*1000-5000;
   const s={token:response.access_token,expires:until};session=s;
   const allowed=await rpc("secu_admin_check_v13");if(epoch!==authEpoch)return;
   if(allowed!==true){lock("이 계정은 등록된 관리자가 아닙니다.");return;}
   expiresTimer=setTimeout(()=>lock("보안을 위해 로그인 시간이 만료되었습니다. 다시 로그인해 주세요."),Math.max(0,until-Date.now()));
   showDashboard();
  }catch(e){if(epoch===authEpoch)lock(e.status===429?"로그인 시도가 많습니다. 잠시 기다려 주세요.":e.status===400||e.status===401?"이메일 또는 비밀번호를 확인해 주세요.":"로그인 또는 관리자 설정을 확인해 주세요.");}
  finally{$("password").value="";$("loginSubmit").disabled=false;}
 });
 $("logout").onclick=()=>{if(!mayLeave())return;const token=session?.token;lock("로그아웃되었습니다.");if(token)request("/auth/v1/logout?scope=local",{},token).catch(()=>{});};
 // A back/forward-cached page must not reveal private contents after navigation.
 window.addEventListener("pagehide",()=>lock());window.addEventListener("pageshow",e=>{if(e.persisted)lock("다시 로그인해 주세요.");});
 window.addEventListener("beforeunload",e=>{if(dirty.size||pendingWrites){e.preventDefault();e.returnValue="";}});
 function setTab(tab){if(active===tab||!session||!mayLeave())return;active=tab;$("tabSuggestions").setAttribute("aria-pressed",String(tab==="suggestions"));$("tabLikes").setAttribute("aria-pressed",String(tab==="likes"));$("suggestionsPanel").hidden=tab!=="suggestions";$("likesPanel").hidden=tab!=="likes";$("tabTitles").setAttribute("aria-pressed",String(tab==="titles"));$("titlesPanel").hidden=tab!=="titles";$("tabImageManager").setAttribute("aria-pressed",String(tab==="imageManager"));$("imageManagerPanel").hidden=tab!=="imageManager";if(tab==="suggestions")loadSuggestions();else if(tab==="likes")loadLikes();else if(tab==="titles")loadTitles();else imageManager.open();}
 $("tabSuggestions").onclick=()=>setTab("suggestions");$("tabLikes").onclick=()=>setTab("likes");$("tabTitles").onclick=()=>setTab("titles");$("tabImageManager").onclick=()=>setTab("imageManager");
 function empty(text){return node("p","empty",text);}
 function renderSuggestion(row){
  const card=node("article","suggestion-card"),top=node("div","suggestion-top"),title=node("h3","",row.title),badge=node("span","badge"+(row.is_visible?" visible":""),row.is_visible?"공개":"미공개");top.append(title,badge);
  const meta=node("p","suggestion-meta",String(row.author??"")+" · "+date(row.created_at)),privateLabel=node("p","private-label","제안 본문 · 관리자만 열람"),content=node("p","private-content",row.content??"본문이 연결되어 있지 않습니다.");
  const replyLabel=node("label","reply-label","관리자 답변"),reply=node("textarea",""),replyId="reply-"+row.id;reply.id=replyId;replyLabel.htmlFor=replyId;reply.rows=3;reply.maxLength=2000;reply.placeholder="관리자 답변을 작성하세요.";reply.value=row.admin_reply||"";
  const tools=node("div","reply-tools"),visibleLabel=node("label","checkbox-label"),visible=node("input","");visible.type="checkbox";visible.checked=row.is_visible;visibleLabel.append(visible,node("span","","게시글 공개"));
  const example=node("button","secondary","수신 완료 문구"),save=node("button","primary","저장"),status=node("p","row-status");example.type=save.type="button";status.setAttribute("role","status");
  const key="s:"+row.id;const update=()=>{changed(key,reply.value!==(row.admin_reply||"")||visible.checked!==row.is_visible);save.disabled=!dirty.has(key);};
  reply.addEventListener("input",update);visible.addEventListener("change",update);example.onclick=()=>{reply.value="의견 수신 완료! 소중한 아이디어 감사합니다.";update();reply.focus();};update();
  save.onclick=async()=>{
   if(!dirty.has(key)||!session)return;const oldSession=session;++pendingWrites;save.disabled=true;reply.disabled=visible.disabled=example.disabled=true;rowMessage(status,"저장 중…");
   try{const saved=await rpc("secu_admin_save_suggestion_v13",{p_id:row.id,p_visible:visible.checked,p_reply:reply.value,p_expected_visible:row.is_visible,p_expected_reply:row.admin_reply||""});if(session!==oldSession)return;
    if(saved?.id!==row.id)throw Error("Invalid save response");Object.assign(row,saved);reply.value=row.admin_reply||"";visible.checked=row.is_visible;badge.textContent=row.is_visible?"공개":"미공개";badge.className="badge"+(row.is_visible?" visible":"");dirty.delete(key);rowMessage(status,"저장 완료"+(row.is_visible?" · 홈페이지에 공개됩니다.":" · 홈페이지에 표시되지 않습니다."),true);
   }catch(e){if(session===oldSession)rowMessage(status,e.status===409?"다른 기기에서 변경되었습니다. 새로고침 후 다시 확인해 주세요.":"저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");}
   finally{if(session===oldSession){pendingWrites=Math.max(0,pendingWrites-1);reply.disabled=visible.disabled=example.disabled=false;update();}}
  };
  const remove=node("button","danger-outline","삭제");remove.type="button";remove.onclick=()=>openDelete(row);tools.append(visibleLabel,example,save,remove);card.append(top,meta,privateLabel,content,replyLabel,reply,tools,status);return card;
 }
 async function loadSuggestions(){
  if(!session)return;const run=++sRun,oldSession=session;loadingS=true;$("refreshSuggestions").disabled=true;message("suggestionStatus","제안을 불러오는 중입니다…");
  $("suggestionList").replaceChildren();$("suggestionCount").textContent="";$("suggestionPages").hidden=true;
  try{const data=await rpc("secu_admin_suggestions_v13",{p_filter:sFilter,p_offset:(sPage-1)*SP,p_limit:SP});if(run!==sRun||session!==oldSession)return;
   if(!Array.isArray(data?.rows)||!Number.isFinite(data.total))throw Error("Invalid list");sTotal=data.total;const pages=Math.max(1,Math.ceil(sTotal/SP));if(sPage>pages){sPage=pages;return loadSuggestions();}
   $("suggestionList").replaceChildren(...(data.rows.length?data.rows.map(renderSuggestion):[empty("해당하는 제안이 없습니다.")]));$("suggestionCount").textContent=fmt.format(sTotal)+"건";$("suggestionPages").hidden=pages<=1;$("suggestionPageNumber").textContent=sPage+" / "+pages;$("suggestionPrev").disabled=sPage<=1;$("suggestionNext").disabled=sPage>=pages;message("suggestionStatus");
  }catch(e){if(run===sRun&&session===oldSession)message("suggestionStatus","제안을 불러오지 못했습니다. 새로고침을 눌러 주세요.");}
  finally{if(run===sRun&&session===oldSession){loadingS=false;$("refreshSuggestions").disabled=false;}}
 }
 $("refreshSuggestions").onclick=()=>{if(!loadingS&&mayLeave())loadSuggestions();};$("suggestionFilter").onchange=()=>{if(!mayLeave()){$("suggestionFilter").value=sFilter;return;}sFilter=$("suggestionFilter").value;sPage=1;loadSuggestions();};
 $("suggestionPrev").onclick=()=>{if(!loadingS&&sPage>1&&mayLeave()){sPage--;loadSuggestions();}};$("suggestionNext").onclick=()=>{if(!loadingS&&sPage*SP<sTotal&&mayLeave()){sPage++;loadSuggestions();}};
 function imageUrl(value){try{const u=new URL(value,new URL("../",location.href));return u.origin===location.origin?u.href:"";}catch{return "";}}
 function stat(key){return stats.get(key);}
 function validStat(r){return r&&typeof r.image_key==="string"&&[r.actual_count,r.display_offset,r.displayed_count].every(Number.isSafeInteger)&&r.actual_count>=0&&r.displayed_count>=0;}
 function setTotals(){let actual=0,displayed=0;for(const item of images){const s=stat(item.like_key);actual+=s?.actual_count||0;displayed+=s?.displayed_count||0;}$("totalImages").textContent=fmt.format(images.length);$("totalActual").textContent=fmt.format(actual);$("totalDisplayed").textContent=fmt.format(displayed);}
 async function loadLikes(){
  if(!session)return;const run=++lRun,oldSession=session;loadingL=true;likesLoaded=false;$("refreshLikes").disabled=true;$("likesList").replaceChildren();$("likesPages").hidden=true;$("likesCount").textContent="";for(const id of ["totalImages","totalActual","totalDisplayed"])$(id).textContent="—";message("likesStatus","이미지 목록과 추천 수를 불러오는 중입니다…");
  try{const r=await fetch("../manifest.json",{cache:"no-store"});if(!r.ok)throw Error("Manifest");const data=await r.json();if(!Array.isArray(data.items))throw Error("Manifest");
   const nextImages=data.items.filter(it=>typeof it.like_key==="string"&&["IMAGE","GIF","SPECIAL"].includes(it.category));const nextStats=new Map();
   const keys=[...new Set(nextImages.map(it=>it.like_key))];
   for(let i=0;i<keys.length;i+=100){const batch=keys.slice(i,i+100),rows=await rpc("secu_admin_likes_v13",{p_image_keys:batch});if(run!==lRun||session!==oldSession)return;if(!Array.isArray(rows)||rows.length!==batch.length)throw Error("Stats");for(const row of rows){if(!validStat(row)||!batch.includes(row.image_key))throw Error("Stats");nextStats.set(row.image_key,row);}}
   if(run!==lRun||session!==oldSession)return;if(nextStats.size!==keys.length)throw Error("Missing stats");images=nextImages;stats=nextStats;likesLoaded=true;setTotals();renderLikes();message("likesStatus");
  }catch(e){if(run===lRun&&session===oldSession){message("likesStatus","추천 정보를 불러오지 못했습니다. 새로고침을 눌러 주세요.");$("likesList").replaceChildren();}}
  finally{if(run===lRun&&session===oldSession){loadingL=false;$("refreshLikes").disabled=false;}}
 }
 function showImage(item){const url=imageUrl(item.url);if(!url)return;$("previewTitle").textContent=item.character+" · "+item.label;$("previewImage").src=url;$("previewImage").alt=item.character+" "+item.label;$("imagePreview").showModal();}
 $("previewClose").onclick=()=>$("imagePreview").close();$("imagePreview").addEventListener("close",()=>$("previewImage").removeAttribute("src"));
 function renderLikeCard(item,rank){
  const k=item.like_key,s=stat(k),card=node("article","like-card"),photo=node("button","like-image"),img=node("img","");photo.type="button";photo.setAttribute("aria-label",item.character+" "+item.label+" 확대 보기");img.loading="lazy";img.alt=item.label;const src=imageUrl(item.thumb||item.url);if(src)img.src=src;photo.append(img,node("span","type-label",item.category));photo.onclick=()=>showImage(item);
  const body=node("div","like-body"),title=node("h3","",item.label),char=node("p","like-character",item.character),rankLabel=node("p","rank","실제 추천 순위 "+rank+"위"),metrics=node("div","metrics"),actual=node("div",""),displayed=node("div","displayed"),actualValue=node("strong","",fmt.format(s.actual_count)),displayedValue=node("strong","",fmt.format(s.displayed_count));actual.append(node("span","","실제 추천"),actualValue);displayed.append(node("span","","공개 표시"),displayedValue);metrics.append(actual,displayed);
  const label=node("label","offset-label","조정값"),offset=node("input",""),offsetId="offset-"+item.id;offset.type="number";offset.id=offsetId;offset.min="-1000000";offset.max="1000000";offset.step="1";offset.inputMode="numeric";offset.value=String(s.display_offset);label.htmlFor=offsetId;
  const row=node("div","offset-row"),save=node("button","primary","저장"),estimate=node("p","preview-estimate"),status=node("p","row-status");save.type="button";status.setAttribute("role","status");row.append(offset,save);
  const dirtyKey="l:"+k;let current=s;
  const valid=()=>offset.value.trim()!==""&&Number.isSafeInteger(Number(offset.value))&&Number(offset.value)>=-1000000&&Number(offset.value)<=1000000;
  function update(){const val=Number(offset.value),diff=offset.value!==String(current.display_offset);changed(dirtyKey,diff);save.disabled=!diff||!valid();estimate.textContent=diff&&valid()?"변경 후 예상: "+fmt.format(Math.max(0,current.actual_count+val)):"";}
  offset.addEventListener("input",update);update();
  save.onclick=async()=>{if(!valid()||!dirty.has(dirtyKey)||!session)return;const oldSession=session;++pendingWrites;save.disabled=offset.disabled=true;rowMessage(status,"저장 중…");
   try{const result=await rpc("secu_admin_save_like_v13",{p_image_key:k,p_offset:Number(offset.value),p_expected_offset:current.display_offset});if(session!==oldSession)return;if(!validStat(result)||result.image_key!==k)throw Error("Invalid save response");stats.set(k,result);current=result;offset.value=String(result.display_offset);actualValue.textContent=fmt.format(result.actual_count);displayedValue.textContent=fmt.format(result.displayed_count);dirty.delete(dirtyKey);setTotals();rowMessage(status,"저장 완료",true);}
   catch(e){if(session===oldSession)rowMessage(status,e.status===409?"다른 기기에서 변경되었습니다. 새로고침해 주세요.":"저장하지 못했습니다. 다시 시도해 주세요.");}
   finally{if(session===oldSession){pendingWrites=Math.max(0,pendingWrites-1);offset.disabled=false;update();}}
  };
  body.append(title,char,rankLabel,metrics,label,row,estimate,status);card.append(photo,body);return card;
 }
 function renderLikes(){if(!likesLoaded)return;const alphabetical=(a,b)=>(a.character+" "+a.label+" "+a.filename).localeCompare(b.character+" "+b.label+" "+b.filename,"ko");const ordered=[...images].sort((a,b)=>stat(b.like_key).actual_count-stat(a.like_key).actual_count||alphabetical(a,b)),ranks=new Map();let rank=0,last=null;ordered.forEach((it,i)=>{const c=stat(it.like_key).actual_count;if(c!==last)rank=i+1;ranks.set(it.like_key,rank);last=c;});
  const q=searchValue.trim().toLocaleLowerCase();const filtered=ordered.filter(it=>(categoryValue==="all"||it.category===categoryValue)&&(!q||[it.label,it.character,it.filename].join(" ").toLocaleLowerCase().includes(q)));
  if(sortValue==="displayed")filtered.sort((a,b)=>stat(b.like_key).displayed_count-stat(a.like_key).displayed_count||alphabetical(a,b));else if(sortValue==="name")filtered.sort(alphabetical);
  const pages=Math.max(1,Math.ceil(filtered.length/LP));lPage=Math.min(pages,Math.max(1,lPage));const slice=filtered.slice((lPage-1)*LP,lPage*LP);$("likesList").replaceChildren(...(slice.length?slice.map(item=>renderLikeCard(item,ranks.get(item.like_key))):[empty("조건에 맞는 이미지가 없습니다.")]));$("likesCount").textContent=fmt.format(filtered.length)+"장";$("likesPages").hidden=pages<=1;$("likesPageNumber").textContent=lPage+" / "+pages;$("likesPrev").disabled=lPage<=1;$("likesNext").disabled=lPage>=pages;
 }
 $("refreshLikes").onclick=()=>{if(!loadingL&&mayLeave())loadLikes();};
 $("imageSearch").onchange=()=>{if(!mayLeave()){$("imageSearch").value=searchValue;return;}searchValue=$("imageSearch").value;lPage=1;renderLikes();};
 $("imageCategory").onchange=()=>{if(!mayLeave()){$("imageCategory").value=categoryValue;return;}categoryValue=$("imageCategory").value;lPage=1;renderLikes();};
 $("imageSort").onchange=()=>{if(!mayLeave()){$("imageSort").value=sortValue;return;}sortValue=$("imageSort").value;lPage=1;renderLikes();};
 $("likesPrev").onclick=()=>{if(lPage>1&&mayLeave()){lPage--;renderLikes();}};$("likesNext").onclick=()=>{if(!$("likesNext").disabled&&mayLeave()){lPage++;renderLikes();}};

 function openDelete(row){
  if(!session||pendingWrites||loadingS)return;
  if(dirty.size){alert("수정 중인 내용을 저장하거나 새로고침으로 취소한 뒤 삭제해 주세요.");return;}
  deleteRow=row;deleting=false;$("deleteSummary").textContent=row.title+" · "+row.author;
  $("deleteConfirmText").value="";$("deleteConfirmText").disabled=false;$("deleteConfirm").disabled=true;$("deleteCancel").disabled=$("deleteClose").disabled=false;message("deleteStatus");$("deleteDialog").showModal();$("deleteConfirmText").focus();
 }
 function closeDelete(){if(!deleting)$("deleteDialog").close();}
 $("deleteClose").onclick=$("deleteCancel").onclick=closeDelete;
 $("deleteDialog").addEventListener("cancel",e=>{if(deleting)e.preventDefault();});
 $("deleteDialog").addEventListener("close",()=>{deleteRow=null;$("deleteSummary").textContent="";$("deleteConfirmText").value="";message("deleteStatus");});
 $("deleteConfirmText").oninput=()=>{$("deleteConfirm").disabled=deleting||$("deleteConfirmText").value!=="삭제";};
 $("deleteConfirm").onclick=async()=>{
  if(!session||!deleteRow||deleting||pendingWrites||$("deleteConfirmText").value!=="삭제")return;
  const row=deleteRow,old=session;deleting=true;++pendingWrites;
  $("deleteConfirm").disabled=$("deleteConfirmText").disabled=$("deleteCancel").disabled=$("deleteClose").disabled=true;message("deleteStatus","삭제 중…");
  try{
   const result=await rpc("secu_admin_delete_suggestion_v15",{p_id:row.id,p_expected_visible:row.is_visible,p_expected_reply:row.admin_reply||"",p_confirmation:"삭제"});
   if(session!==old)return;if(result?.id!==row.id)throw Error("Invalid response");
   $("deleteDialog").close();await loadSuggestions();if(session===old)message("suggestionStatus","제안을 삭제했습니다.",true);
  }catch(e){if(session===old)message("deleteStatus",e.status===409||e.status===404?"이미 변경되었거나 삭제된 글입니다. 닫고 새로고침해 주세요.":"삭제 결과를 확인하지 못했습니다. 목록을 새로고침하여 확인해 주세요.");}
  finally{if(session===old){deleting=false;pendingWrites=Math.max(0,pendingWrites-1);$("deleteConfirmText").disabled=$("deleteCancel").disabled=$("deleteClose").disabled=false;$("deleteConfirm").disabled=$("deleteConfirmText").value!=="삭제";}}
 };
 function renderTitles(){
  const t=titleItems.find(x=>x.id===selectedTitle);
  const actual=titleItems.find(x=>x.id===currentTitle);
  $("titleSelection").hidden=!t;
  if(t){$("selectedTitlePreview").src=imageUrl(t.url);$("selectedTitleName").textContent=t.name;}
  $("currentTitle").textContent="현재 적용: "+(actual?.name||"등록되지 않은 타이틀 (기본형으로 표시)");
  $("applyTitle").disabled=!t||t.id===currentTitle||titleSaving||titleLoading;
  function card(t){
   const b=node("button","title-card"),img=node("img"),line=node("span","title-card-line");b.type="button";b.setAttribute("aria-pressed",String(t.id===selectedTitle));b.disabled=titleSaving;img.alt=t.name;img.src=imageUrl(t.url);line.append(node("strong","",t.name));if(t.id===currentTitle)line.append(node("span","badge visible","적용 중"));b.append(img,line);b.onclick=()=>{selectedTitle=t.id;renderTitles();};return b;
  }
  for(const [id,season] of [["regularTitles",false],["seasonTitles",true]]){
   const list=titleItems.filter(t=>t.seasonal===season);$(id).replaceChildren(...(list.length?list.map(card):[empty("등록된 타이틀이 없습니다.")]));
  }
 }
 async function loadTitles(){
  if(!session)return;const run=++tRun,old=session;titleLoading=true;titleItems=[];$("titleSelection").hidden=true;$("regularTitles").replaceChildren();$("seasonTitles").replaceChildren();$("refreshTitles").disabled=true;message("titleStatus","타이틀 목록을 불러오는 중입니다…");
  try{
   const r=await fetch("../title-catalog.json",{cache:"no-store"});if(!r.ok)throw Error();
   const data=await r.json(),id=await rpc("secu_current_title_v15");
   if(session!==old||run!==tRun)return;
   if(!Array.isArray(data.titles)||typeof id!=="string")throw Error("Invalid title list");
   titleItems=data.titles.filter(t=>/^(0[1-5]|S[0-9]{2})$/.test(t.id)&&/^titles\/[A-Z0-9]+-[a-f0-9]+\.png$/.test(t.url)&&typeof t.name==="string");
   currentTitle=id;selectedTitle=titleItems.find(t=>t.id===id)?.id||titleItems.find(t=>t.id==="01")?.id||titleItems[0]?.id||null;message("titleStatus");
  }catch(e){if(session===old&&run===tRun)message("titleStatus","타이틀 목록을 불러오지 못했습니다. V1.5 SQL과 배포 상태를 확인해 주세요.");}
  finally{if(session===old&&run===tRun){titleLoading=false;$("refreshTitles").disabled=false;renderTitles();}}
 }
 $("refreshTitles").onclick=()=>{if(!titleLoading&&!titleSaving)loadTitles();};
 $("applyTitle").onclick=async()=>{
  if(!session||titleSaving||titleLoading||pendingWrites||!titleItems.some(t=>t.id===selectedTitle)||selectedTitle===currentTitle)return;
  const old=session,id=selectedTitle;titleSaving=true;++pendingWrites;$("refreshTitles").disabled=true;renderTitles();message("titleStatus","적용 중…");
  try{const result=await rpc("secu_admin_set_title_v15",{p_title_id:id,p_expected_id:currentTitle});if(session!==old)return;if(result!==id)throw Error("Invalid response");currentTitle=result;message("titleStatus","적용 완료. 홈페이지를 새로고침하면 변경된 타이틀을 확인할 수 있습니다.",true);}
  catch(e){if(session===old)message("titleStatus",e.status===409?"다른 기기에서 타이틀을 변경했습니다. 새로고침해 주세요.":"타이틀 적용 결과를 확인하지 못했습니다. 새로고침해 주세요.");}
  finally{if(session===old){titleSaving=false;pendingWrites=Math.max(0,pendingWrites-1);$("refreshTitles").disabled=false;renderTitles();}}
 };
})();
