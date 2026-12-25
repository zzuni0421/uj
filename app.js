(() => {
"use strict";

const cfg = window.UJUNING_CONFIG || {};
const $ = id => document.getElementById(id);

let supabase, session, profile, videos = [], authMode = "login", savedOnly = false;

const show = (id, on = true) => $(id).classList.toggle("hidden", !on);
const msg = (id, t) => $(id).textContent = t || "";

const toast = t => {
  const e = $("toast");
  e.textContent = t;
  e.classList.add("show");
  setTimeout(() => e.classList.remove("show"), 2600);
};

function youtubeId(input) {
  const s = String(input || "").trim();
  if (/^[\w-]{11}$/.test(s)) return s;

  try {
    const u = new URL(s);
    let id = "";

    if (u.hostname === "youtu.be") {
      id = u.pathname.split("/").filter(Boolean)[0] || "";
    } else if (u.hostname.includes("youtube.com")) {
      if (u.pathname === "/watch") {
        id = u.searchParams.get("v") || "";
      } else if (/^\/(embed|shorts|live)\//.test(u.pathname)) {
        id = u.pathname.split("/")[2] || "";
      }
    }

    return /^[\w-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

// 초기화
async function init() {
  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    msg("authMsg", "config.js의 Supabase 설정이 필요합니다.");
    return;
  }

  supabase = window.supabase.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_ANON_KEY
  );

  const { data } = await supabase.auth.getSession();
  session = data.session;

  supabase.auth.onAuthStateChange((_e, s) => {
    session = s;
    setTimeout(refresh, 0);
  });

  await refresh();
}

// 로그인 상태 갱신
async function refresh() {
  if (!session) {
    show("authView");
    show("appView", false);
    show("logoutBtn", false);
    show("adminOpen", false);
    $("userLabel").textContent = "";
    return;
  }

  show("authView", false);
  show("appView");
  show("logoutBtn");

  $("userLabel").textContent =
    session.user.email ||
    session.user.user_metadata?.full_name ||
    session.user.user_metadata?.name ||
    session.user.user_metadata?.preferred_username ||
    "회원";

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", session.user.id)
      .single();

    if (error) throw error;

    profile = data;
    show("adminOpen", profile.role === "admin");

    await loadVideos();
  } catch (e) {
    toast("회원 정보 오류: " + e.message);
  }
}

// Google / 카카오 소셜 로그인
async function socialLogin(provider) {
  if (!supabase) {
    msg("authMsg", "Supabase 연결을 확인해 주세요.");
    return;
  }

  msg("authMsg", "로그인 페이지로 이동합니다...");

  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: window.location.origin,

        // 카카오에서는 이메일을 요청하지 않음
        ...(provider === "kakao" && {
          scopes: "profile_nickname,profile_image"
        })
      }
    });

    if (error) throw error;

  } catch (e) {
    msg("authMsg", "소셜 로그인 오류: " + e.message);
  }
}

$("googleLogin").onclick = () => socialLogin("google");
$("kakaoLogin").onclick = () => socialLogin("kakao");

// 영상 불러오기
async function loadVideos() {
  const { data, error } = await supabase
    .from("videos")
    .select("id,title,description,category,youtube_id,created_at")
    .eq("published", true)
    .order("created_at", { ascending: false });

  if (error) throw error;

  videos = (data || []).filter(v => v.youtube_id);

  renderVideos();

  if (profile?.role === "admin") renderAdmin();
}

// 영상 목록 출력
function renderVideos() {
  const q = $("searchInput").value.trim().toLowerCase();

  const list = videos.filter(v =>
    (!savedOnly || localStorage.getItem("uj_saved_" + v.id) === "1") &&
    (!q || (v.title + " " + (v.description || "") + " " + (v.category || ""))
      .toLowerCase().includes(q))
  );

  $("videoGrid").innerHTML = "";
  $("emptyMsg").textContent = list.length ? "" : "표시할 영상이 없습니다.";

  for (const v of list) {
    const card = document.createElement("article");
    card.className = "video-card";

    const poster = document.createElement("div");
    poster.className = "poster";

    const img = document.createElement("img");
    img.src = `https://i.ytimg.com/vi/${encodeURIComponent(v.youtube_id)}/hqdefault.jpg`;
    img.alt = "";
    img.loading = "lazy";

    poster.append(img);

    const details = document.createElement("div");
    details.className = "details";

    const h = document.createElement("h3");
    h.textContent = v.title;

    const p = document.createElement("p");
    p.textContent = (v.category || "기타") +
      (v.description ? " · " + v.description : "");

    const play = document.createElement("button");
    play.className = "primary";
    play.textContent = "재생하기";
    play.onclick = () => playVideo(v);

    const save = document.createElement("button");
    save.className = "ghost";
    save.textContent =
      localStorage.getItem("uj_saved_" + v.id) === "1"
        ? "보관 해제"
        : "내 보관함에 저장";

    save.onclick = () => {
      const k = "uj_saved_" + v.id;

      localStorage.getItem(k) === "1"
        ? localStorage.removeItem(k)
        : localStorage.setItem(k, "1");

      renderVideos();
    };

    details.append(h, p, play, save);
    card.append(poster, details);

    $("videoGrid").append(card);
  }
}

// 영상 재생
function playVideo(v) {
  $("youtubePlayer").src =
    `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.youtube_id)}?autoplay=1&rel=0`;

  $("playerTitle").textContent = v.title;
  $("playerDescription").textContent = v.description || "";

  show("playerModal");
}

// 관리자 영상 목록
function renderAdmin() {
  $("adminVideoList").innerHTML = "";

  for (const v of videos) {
    const row = document.createElement("div");
    row.className = "admin-row";

    const span = document.createElement("span");
    span.textContent = v.title + " · " + (v.category || "기타");

    const del = document.createElement("button");
    del.className = "danger";
    del.textContent = "삭제";

    del.onclick = async () => {
      if (!confirm("우주닝 목록에서 삭제할까요? 유튜브 원본은 삭제되지 않습니다.")) return;

      try {
        const { error } = await supabase
          .from("videos")
          .delete()
          .eq("id", v.id);

        if (error) throw error;

        toast("삭제했습니다.");
        await loadVideos();
      } catch (e) {
        toast(e.message);
      }
    };

    row.append(span, del);
    $("adminVideoList").append(row);
  }
}

// 이메일 로그인 / 회원가입
$("loginTab").onclick = () => setAuthMode("login");
$("signupTab").onclick = () => setAuthMode("signup");

function setAuthMode(m) {
  authMode = m;

  $("loginTab").classList.toggle("active", m === "login");
  $("signupTab").classList.toggle("active", m === "signup");

  $("authSubmit").textContent = m === "login" ? "로그인" : "회원가입";

  msg("authMsg", "");
}

$("authForm").onsubmit = async e => {
  e.preventDefault();

  msg("authMsg", "처리 중...");

  const email = $("email").value.trim();
  const password = $("password").value;

  try {
    if (authMode === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password
      });

      if (error) throw error;

      if (!data.session) {
        msg("authMsg", "가입 확인 메일을 보냈습니다. 인증 후 로그인하세요.");
        return;
      }
    }

    msg("authMsg", "");
    await refresh();

  } catch (e) {
    msg("authMsg", e.message);
  }
};

// 로그아웃
$("logoutBtn").onclick = () => supabase.auth.signOut();

// 관리자
$("adminOpen").onclick = () => {
  show("adminModal");
  renderAdmin();
};

$("closeAdmin").onclick = () => show("adminModal", false);

// 플레이어 닫기
$("closePlayer").onclick = () => {
  show("playerModal", false);
  $("youtubePlayer").src = "about:blank";
};

// 검색
$("searchInput").oninput = renderVideos;

// 홈
$("homeBtn").onclick = () => {
  savedOnly = false;
  $("sectionTitle").textContent = "지금 감상할 영상";
  renderVideos();
};

// 보관함
$("savedBtn").onclick = () => {
  savedOnly = true;
  $("sectionTitle").textContent = "내 보관함";
  renderVideos();
};

// 둘러보기
$("browseBtn").onclick = () =>
  $("videoGrid").scrollIntoView({ behavior: "smooth" });

// 영상 등록
$("uploadForm").onsubmit = async e => {
  e.preventDefault();

  msg("uploadMsg", "");

  const id = youtubeId($("youtubeUrl").value);

  if (!id) {
    msg("uploadMsg", "올바른 유튜브 영상 주소를 입력해 주세요.");
    return;
  }

  const btn = $("uploadSubmit");
  btn.disabled = true;

  msg("uploadMsg", "등록 중...");

  try {
    const { error } = await supabase
      .from("videos")
      .insert({
        title: $("videoTitle").value.trim(),
        description: $("videoDescription").value.trim(),
        category: $("videoCategory").value,
        youtube_id: id,
        published: true,
        size_bytes: 0,
        storage_path: "youtube:" + id
      });

    if (error) throw error;

    $("uploadForm").reset();

    msg("uploadMsg", "등록 완료!");

    await loadVideos();

    toast("우주닝에 영상이 등록됐어요.");

  } catch (e) {
    msg("uploadMsg", e.message);
  } finally {
    btn.disabled = false;
  }
};

init();

})();
