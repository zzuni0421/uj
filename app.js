(() => {
"use strict";
const cfg=window.UJUNING_CONFIG||{};
const $=id=>document.getElementById(id);
const MAX_FILE=1024*1024*1024; // 개별 영상 최대 1GB
const STORAGE_CAP=9.5*1024*1024*1024; // 10GB 한도에 여유 공간 확보
let supabase,session,profile,videos=[],authMode="login",savedOnly=false;
const show=(el,on=true)=>$(el).classList.toggle("hidden",!on);
const msg=(id,t)=>$(id).textContent=t||"";
const toast=t=>{const e=$("toast");e.textContent=t;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2600)};
const headers=()=>({Authorization:`Bearer ${session.access_token}`,"Content-Type":"application/json"});
async function api(path,body){const r=await fetch(cfg.WORKER_URL+path,{method:"POST",headers:headers(),body:JSON.stringify(body||{})});const j=await r.json().catch(()=>({error:"서버 응답을 읽지 못했습니다."}));if(!r.ok)throw new Error(j.error||"요청 실패");return j}
async function init(){
 if(!window.supabase||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||!cfg.WORKER_URL){$("authMsg").textContent="config.js 설정이 필요합니다. config.example.js를 복사해 설정하세요.";return}
 supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 const {data}=await supabase.auth.getSession();session=data.session;
 supabase.auth.onAuthStateChange((_event,s)=>{session=s;setTimeout(()=>refresh(),0)});
 await refresh();
}
async function refresh(){
 if(!session){show("authView");show("appView",false);show("logoutBtn",false);show("adminOpen",false);$("userLabel").textContent="";return}
 show("authView",false);show("appView");show("logoutBtn");$("userLabel").textContent=session.user.email||"회원";
 try{const {data,error}=await supabase.from("profiles").select("role").eq("id",session.user.id).single();if(error)throw error;profile=data;show("adminOpen",profile.role==="admin");await loadVideos()}catch(e){toast("회원 정보를 불러오지 못했습니다: "+e.message)}
}
async function loadVideos(){
 const {data,error}=await supabase.from("videos").select("id,title,description,category,size_bytes,created_at").eq("published",true).order("created_at",{ascending:false});
 if(error)throw error;videos=data||[];renderVideos();if(profile?.role==="admin")renderAdmin();
}
function renderVideos(){
 const q=$("searchInput").value.trim().toLowerCase();const list=videos.filter(v=>(!savedOnly||localStorage.getItem("uj_saved_"+v.id)==="1")&&(!q||(v.title+" "+(v.description||"")+" "+v.category).toLowerCase().includes(q)));
 $("videoGrid").innerHTML="";$("emptyMsg").textContent=list.length?"":"표시할 영상이 없습니다.";
 for(const v of list){const card=document.createElement("article");card.className="video-card";const poster=document.createElement("div");poster.className="poster";poster.textContent="UJ";const details=document.createElement("div");details.className="details";const h=document.createElement("h3");h.textContent=v.title;const p=document.createElement("p");p.textContent=(v.category||"기타")+" · "+formatSize(v.size_bytes)+(v.description?" · "+v.description:"");const play=document.createElement("button");play.className="primary";play.textContent="재생하기";play.onclick=()=>playVideo(v);const save=document.createElement("button");save.className="ghost";save.textContent=localStorage.getItem("uj_saved_"+v.id)==="1"?"보관 해제":"내 보관함에 저장";save.onclick=()=>{const k="uj_saved_"+v.id;localStorage.getItem(k)==="1"?localStorage.removeItem(k):localStorage.setItem(k,"1");renderVideos()};details.append(h,p,play,save);card.append(poster,details);$("videoGrid").append(card)}
}
function formatSize(n){return (n/1024/1024).toFixed(0)+"MB"}
async function playVideo(v){
 try{const {url}=await api("/play",{video_id:v.id});$("videoPlayer").src=url;$("playerTitle").textContent=v.title;$("playerDescription").textContent=v.description||"";show("playerModal");$("videoPlayer").play().catch(()=>{})}catch(e){toast(e.message)}
}
function renderAdmin(){
 $("adminVideoList").innerHTML="";let total=videos.reduce((s,v)=>s+(v.size_bytes||0),0);$("quotaLabel").textContent=`${(total/1024/1024/1024).toFixed(2)}GB / 9.5GB`;
 for(const v of videos){const row=document.createElement("div");row.className="admin-row";const span=document.createElement("span");span.textContent=v.title+" · "+formatSize(v.size_bytes);const del=document.createElement("button");del.className="danger";del.textContent="삭제";del.onclick=async()=>{if(!confirm("이 영상을 영구 삭제할까요?"))return;try{await api("/delete",{video_id:v.id});toast("삭제했습니다.");await loadVideos()}catch(e){toast(e.message)}};row.append(span,del);$("adminVideoList").append(row)}
}
$("loginTab").onclick=()=>setAuthMode("login");$("signupTab").onclick=()=>setAuthMode("signup");
function setAuthMode(m){authMode=m;$("loginTab").classList.toggle("active",m==="login");$("signupTab").classList.toggle("active",m==="signup");$("authSubmit").textContent=m==="login"?"로그인":"회원가입";$("password").autocomplete=m==="login"?"current-password":"new-password";msg("authMsg","")}
$("authForm").onsubmit=async e=>{e.preventDefault();msg("authMsg","처리 중...");const email=$("email").value.trim(),password=$("password").value;try{if(authMode==="login"){const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error}else{const {data,error}=await supabase.auth.signUp({email,password});if(error)throw error;if(!data.session){msg("authMsg","가입 확인 메일을 보냈습니다. 이메일 인증 후 로그인하세요.");return}}msg("authMsg","");await refresh()}catch(e){msg("authMsg",e.message)}};
$("logoutBtn").onclick=()=>supabase.auth.signOut();$("adminOpen").onclick=()=>{show("adminModal");renderAdmin()};$("closeAdmin").onclick=()=>show("adminModal",false);$("closePlayer").onclick=()=>{show("playerModal",false);$("videoPlayer").pause();$("videoPlayer").removeAttribute("src");$("videoPlayer").load()};
$("searchInput").oninput=renderVideos;$("homeBtn").onclick=()=>{savedOnly=false;$("sectionTitle").textContent="지금 감상할 영상";renderVideos()};$("savedBtn").onclick=()=>{savedOnly=true;$("sectionTitle").textContent="내 보관함";renderVideos()};$("browseBtn").onclick=()=>$("videoGrid").scrollIntoView({behavior:"smooth"});
$("uploadForm").onsubmit=async e=>{
 e.preventDefault();msg("uploadMsg","");const file=$("videoFile").files[0];if(!file)return;
 if(!/^video\/(mp4|webm|quicktime)$/.test(file.type)){msg("uploadMsg","MP4, WebM, MOV 영상만 업로드할 수 있습니다.");return}
 if(file.size>MAX_FILE){msg("uploadMsg","영상 하나의 최대 용량은 1GB입니다.");return}
 const btn=$("uploadSubmit");btn.disabled=true;show("uploadProgress");$("uploadProgress").querySelector("i").style.width="3%";
 try{
  const title=$("videoTitle").value.trim();const category=$("videoCategory").value;
  const initData=await api("/upload-url",{filename:file.name,content_type:file.type,size_bytes:file.size,title,description:$("videoDescription").value,category});
  const put=await fetch(initData.upload_url,{method:"PUT",headers:{"Content-Type":file.type},body:file});
  if(!put.ok)throw new Error("R2 업로드 실패: "+put.status);
  $("uploadProgress").querySelector("i").style.width="85%";
  await api("/complete-upload",{upload_id:initData.upload_id});
  $("uploadProgress").querySelector("i").style.width="100%";msg("uploadMsg","업로드 완료!");$("uploadForm").reset();await loadVideos();toast("우주닝에 영상이 등록됐어요.");
 }catch(e){msg("uploadMsg",e.message)}finally{btn.disabled=false;setTimeout(()=>show("uploadProgress",false),1000)}
};
init();
})();