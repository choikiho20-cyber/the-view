/* 사장님 작업실 화면 — 해시(#home 등)로 화면을 바꾼다. 자동 발송 없음: 문구를 만들고, 사장님이 복사해서 직접 보낸다. */
(() => {
  const app = document.getElementById("app");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (msg) => { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600); };
  let SITE = {};

  async function api(path, opts = {}) {
    const r = await fetch("/api/studio/" + path, {
      method: opts.method || (opts.body ? "POST" : "GET"),
      headers: { "x-studio": "1", ...(opts.body && !(opts.body instanceof Blob) ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) },
      body: opts.body instanceof Blob ? opts.body : opts.body ? JSON.stringify(opts.body) : undefined,
    });
    if (r.status === 401) { location.reload(); throw new Error("다시 로그인해 주세요."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "문제가 생겼습니다. 다시 눌러 주세요.");
    return j;
  }
  // 버튼을 누르는 동안 막고, 오류는 사장님 말로
  async function busy(btn, label, fn) {
    const old = btn.textContent; btn.disabled = true; btn.textContent = label;
    try { return await fn(); } catch (e) { toast(e.message); throw e; } finally { btn.disabled = false; btn.textContent = old; }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("복사했습니다. 붙여넣기 하세요."); }
    catch (_) { prompt("아래 글을 길게 눌러 복사하세요.", text); }
  }
  const copyBtn = (text, label = "복사") => `<button class="btn sm" type="button" data-copy="${esc(text)}">${label}</button>`;
  app.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });
  const $ = (s) => app.querySelector(s);
  const $$ = (s) => [...app.querySelectorAll(s)];
  const fmt = (d) => (d || "").slice(0, 10).replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, dd) => `${+y !== new Date().getFullYear() ? y + "년 " : ""}${+m}월 ${+dd}일`);

  // ── 홈 ──────────────────────────────────────────────
  async function home() {
    const h = await api("home");
    const st = h.steps, allDone = st.info && st.key && st.test && st.intro && st.pw;
    const day = "일월화수목금토"[new Date(h.today + "T00:00:00").getDay()];
    const routine = { 월: "플레이스 소식 1개 · 기념일 확인", 화: "숙소 촬영(날씨 좋은 날)", 수: "콘티 → 편집 → 예약 업로드", 목: "리뷰 답글 몰아서", 금: "주말 예약 현황 확인", 토: "퇴실 손님께 후기 부탁", 일: "다음 주 예약 확인" };
    app.innerHTML = `
      <p class="en">${esc(h.today)}</p><h1>사장님, 좋은 하루입니다.</h1>
      <p class="lead">오늘 ${day}요일 할 일: ${esc(routine[day])}</p>
      <section class="card dark"><h2>오늘 할 일</h2><ul class="todo">
        <li><a href="#customers"><div><b>연락할 기념일 손님</b><small>이번 주 안부 연락 · 문구는 버튼 한 번</small></div><span class="n ${h.due ? "" : "zero"}">${h.due}</span></a></li>
        <li><a href="#tool/video"><div><b>이번 주 올릴 영상</b><small>촬영 콘티 · 예정일 기준</small></div><span class="n ${h.video ? "" : "zero"}">${h.video}</span></a></li>
        <li><a href="#tool/review"><div><b>리뷰 답글</b><small>목요일에 몰아서 · 붙여넣으면 2안</small></div><span class="n zero">›</span></a></li>
        <li><a href="#site"><div><b>홈페이지 [확인 필요]</b><small>전화 · 시간 · 가격 등 비어 있는 칸</small></div><span class="n ${h.todo ? "" : "zero"}">${h.todo}</span></a></li>
      </ul></section>
      ${allDone ? "" : `<section class="card"><h2>처음이시면 이 순서로</h2><p class="muted small">다섯 가지만 끝내면 모든 도구를 쓸 수 있습니다.</p>
        <ol class="steps"><li class="${st.info ? "done" : ""}"><a href="#settings">가게 정보 확인</a></li><li class="${st.key ? "done" : ""}"><a href="#settings">AI 키 등록</a></li>
        <li class="${st.test ? "done" : ""}"><a href="#settings">연결 테스트</a></li><li class="${st.intro ? "done" : ""}"><a href="#tool/platform">소개글 만들기</a></li>
        <li class="${st.pw ? "done" : ""}"><a href="#settings">비밀번호 바꾸기</a></li></ol></section>`}
      <h2 style="margin:22px 0 8px;font-size:17px">만들기 <small class="muted" style="font-size:13px">AI 키 없이</small></h2>${window.MAKE.grid()}
      <h2 style="margin:22px 0 8px;font-size:17px">AI 도구 <small class="muted" style="font-size:13px">AI 키를 넣으면</small></h2>${toolGrid()}
      <h2 style="margin:22px 0 8px;font-size:17px">내 가게 관리 <small class="muted" style="font-size:13px">눌러서 로그인</small></h2>${window.MAKE.manage()}
      <div class="grid" style="margin-top:10px"><a class="tile wide" href="#site"><h3>홈페이지 수정</h3><p>공지 · 첫 화면 · 요금 · 사진 · 자주 묻는 질문 · 이용 규칙</p></a>
      <a class="tile" href="#settings"><h3>설정</h3><p>가게 정보 · 말투 · AI 키</p></a><a class="tile" href="#help"><h3>사용법</h3><p>처음 쓰는 법 · 일주일 루틴</p></a></div>`;
  }
  const TOOLS = [["platform", "01", "플랫폼 정보", "네이버·카카오·구글·당근·인스타 소개글 9종"], ["blog", "02", "블로그 따라쓰기", "잘 쓴 글의 구조만 빌려 초안"],
    ["video", "03", "영상 콘티", "링크·파일·메모 → 촬영 콘티"], ["kakao", "04", "카톡 자동응답", "웰컴 + 질문별 답 + 만실 3단계"],
    ["review", "05", "리뷰 답글", "붙여넣으면 다정·담백 2안"], ["customers", "06", "기념일 안부", "동의한 손님 · 안부 문구"],
    ["upload", "07", "올릴 글", "유튜브 제목 · 설명 · 인스타 캡션 · 해시태그"], ["news", "08", "소식 글", "메모 몇 줄 → 홈페이지 소식에 바로 올리기"]];
  const toolGrid = () => `<div class="grid">${TOOLS.map(([k, n, t, d]) => `<a class="tile" href="#${k === "customers" || k.startsWith("make/") ? k : "tool/" + k}"><span class="no">${n}</span><h3>${t}</h3><p>${d}</p></a>`).join("")}</div>`;
  async function tools() {
    const key = (await api("home")).steps.key;
    app.innerHTML = `<h1>AI 도구</h1><p class="lead">버튼을 누르면 초안이 나옵니다. 읽고 다듬어서 사장님이 직접 올려 주세요.</p>
      ${key ? "" : `<p class="notice">AI 키를 넣으면 아래 도구가 모두 켜집니다. <a href="#settings">설정 › AI 키 등록</a> (구글 AI 스튜디오에서 무료로 받을 수 있습니다)</p>`}${toolGrid()}`;
  }

  // 지난 결과(복사 · 「썼어요」 · 날짜)
  async function history(tool, render) {
    const list = await api("outputs?tool=" + tool);
    if (!list.length) return "";
    return `<details class="hist"><summary>지난 결과 ${list.length}개</summary>${list.map((o) => `
      <div class="card"><div class="item head"><b>${esc(o.title)}</b><span class="small muted">${esc(fmt(o.created_at))}</span></div>
      ${render(o.body)}
      <label class="check"><input type="checkbox" data-used="${o.id}" ${o.used_at ? "checked" : ""}> 썼어요 ${o.used_at ? `<span class="small muted">(${esc(o.used_at)})</span>` : ""}</label>
      ${tool === "video" ? `<label class="f">업로드 예정일</label><input type="date" data-plan="${o.id}" value="${esc(o.plan_date || "")}">` : ""}
      <button class="btn sm" type="button" data-del="${o.id}">지우기</button></div>`).join("")}</details>`;
  }
  app.addEventListener("change", async (e) => {
    const u = e.target.closest("[data-used]"), p = e.target.closest("[data-plan]");
    try {
      if (u) { await api(`outputs/${u.dataset.used}`, { body: { used: u.checked } }); toast(u.checked ? "썼다고 표시했습니다." : "표시를 지웠습니다."); }
      if (p) { await api(`outputs/${p.dataset.plan}`, { body: { plan_date: p.value } }); toast("예정일을 저장했습니다."); }
    } catch (err) { toast(err.message); }
  });
  app.addEventListener("click", async (e) => {
    const d = e.target.closest("[data-del]");
    if (d && confirm("이 결과를 지울까요?")) { await api(`outputs/${d.dataset.del}/delete`, { body: {} }); d.closest(".card").remove(); }
  });

  // ── ① 플랫폼 정보 ───────────────────────────────────
  const platformItems = (items, checks = {}) => items.map((it) => {
    const key = it.platform + "|" + it.where;
    return `<div class="item"><div class="head"><b>${esc(it.platform)} · ${esc(it.where)}</b><span class="small muted">${it.len}자 / ${esc(it.guide)}</span></div>
      <div class="out">${esc(it.text)}</div>${it.warn && it.warn.length ? `<p class="flags warn">${esc(it.warn.join(" · "))}</p>` : ""}
      <div class="btns">${copyBtn(it.text)}</div>
      <label class="check"><input type="checkbox" data-pc="${esc(key)}" ${checks[key] ? "checked" : ""}> 붙여넣고 정보 일치 확인 ${checks[key] ? `<span class="small ok">마지막 확인 ${esc(fmt(checks[key]))}</span>` : ""}</label></div>`;
  }).join("");
  async function toolPlatform() {
    const checks = await api("platform-check");
    app.innerHTML = `<a class="back" href="#tools">‹ 도구</a><h1>플랫폼 정보 통일</h1>
      <p class="lead">네이버 · 카카오맵 · 구글 · 당근 · 인스타 · 블로그 · 유튜브에 붙여넣을 소개글 9종을 만듭니다. 상호 · 주소 · 전화 · 시간은 모든 곳에서 글자 하나까지 같게 맞추세요.</p>${window.MAKE.help("tool/platform")}
      <button class="btn main full" id="go">소개글 9종 만들기</button><div id="res"></div>${await history("platform", (b) => platformItems(b.items, checks))}`;
    $("#go").onclick = (e) => busy(e.target, "만드는 중… (30초쯤)", async () => {
      const r = await api("tool/platform", { body: {} });
      $("#res").innerHTML = `<section class="card">${platformItems(r.items, checks)}</section>`;
      toast("다 만들었습니다. 복사해서 붙여넣으세요.");
    });
    app.onchange = async (e) => {
      const c = e.target.closest("[data-pc]"); if (!c) return;
      await api("platform-check", { body: { key: c.dataset.pc, checked: c.checked } }); toast(c.checked ? "확인 날짜를 남겼습니다." : "확인 표시를 지웠습니다.");
    };
  }

  // ── ② 블로그 따라쓰기 ────────────────────────────────
  const blogOut = (r) => `${r.similarity >= 15 ? `<p class="notice warn">참고 글과 겹치는 문장이 ${r.similarity}% 있습니다. 그대로 올리면 베낀 글이 됩니다. 겹친 부분을 사장님 말로 바꿔 주세요.</p>` : ""}
    ${r.banned && r.banned.length ? `<p class="notice warn">쓰면 안 되는 표현: ${esc(r.banned.join(", "))}</p>` : ""}
    <h3 style="margin-top:12px">우리 글 초안</h3><div class="out">${esc(r.draft)}</div><div class="btns">${copyBtn(r.draft, "초안 복사")}</div>
    <h3 style="margin-top:16px">사진 넣을 자리</h3><div class="out">${esc(r.photos)}</div>
    <h3 style="margin-top:16px">참고 글 구조</h3><div class="out">${esc(r.structure)}</div>`;
  async function toolBlog() {
    app.innerHTML = `<a class="back" href="#tools">‹ 도구</a><h1>블로그 따라쓰기</h1>
      <p class="lead">잘 쓴 인플루언서 글을 붙여넣으면 <b>문장은 베끼지 않고 구조만</b> 따라 우리 글 초안을 만듭니다. 발행은 글해줌이나 블로그에서 직접 해 주세요.</p>${window.MAKE.help("tool/blog")}
      <section class="card"><label class="f" for="topic">우리 주제 (필수)</label><input type="text" id="topic" placeholder="예: 호숫가 독채에서 보낸 칠순 가족 모임 후기">
      <label class="f" for="kw">넣을 키워드 (비우면 설정의 키워드)</label><input type="text" id="kw">
      <label class="f" for="ref">참고 글 본문 (선택)</label><textarea id="ref" placeholder="잘 쓴 블로그 글 본문을 붙여넣으세요"></textarea>
      <button class="btn main full" id="go" style="margin-top:14px">초안 만들기</button></section><div id="res"></div>${await history("blog", blogOut)}`;
    $("#go").onclick = (e) => busy(e.target, "쓰는 중… (40초쯤)", async () => {
      const r = await api("tool/blog", { body: { topic: $("#topic").value, keywords: $("#kw").value, ref: $("#ref").value } });
      $("#res").innerHTML = `<section class="card">${blogOut(r)}</section>`;
    });
  }

  // ── ③ 영상 레퍼런스 → 촬영 콘티 ─────────────────────
  const videoOut = (r) => `<h3>잘된 이유</h3><div class="out">${esc(r.analysis)}</div>
    <h3 style="margin-top:14px">촬영 콘티</h3><div class="out">${esc(r.shots)}</div><div class="btns">${copyBtn(r.shots, "콘티 복사")}</div>
    <h3 style="margin-top:14px">첫 화면 자막 3개</h3><div class="out">${esc(r.hooks)}</div><div class="btns">${copyBtn(r.hooks, "자막 복사")}</div>
    <h3 style="margin-top:14px">캡션 · 해시태그</h3><div class="out">${esc(r.caption)}</div><div class="btns">${copyBtn(r.caption, "캡션 복사")}</div>`;
  async function toolVideo() {
    app.innerHTML = `<a class="back" href="#tools">‹ 도구</a><h1>영상 레퍼런스 → 촬영 콘티</h1>
      <p class="lead">잘된 릴스 · 쇼츠를 보여 주면 우리 펜션용 촬영 콘티 · 첫 화면 자막 · 캡션을 만듭니다.</p>${window.MAKE.help("tool/video")}
      <p class="notice">다른 사람 영상은 <b>분석용으로만</b> 씁니다. 받은 영상을 다시 올리거나 그대로 따라 쓰면 안 됩니다. 올린 파일은 분석이 끝나면 바로 지웁니다.</p>
      <section class="card"><p class="f">레퍼런스를 어떻게 줄까요?</p><div class="seg" id="mode">
        <button type="button" class="on" data-m="youtube">유튜브 링크</button><button type="button" data-m="file">영상 파일</button><button type="button" data-m="memo">메모만</button></div>
      <div id="m-youtube"><label class="f" for="url">유튜브 주소</label><input type="url" id="url" placeholder="https://youtube.com/shorts/…"></div>
      <div id="m-file" hidden><label class="f" for="file">영상 파일 (50MB 이하 · mp4)</label><input type="file" id="file" accept="video/*"><p class="small muted" id="fileState"></p></div>
      <label class="f" for="memo">본 내용 메모 <span class="small" id="memoReq">(선택)</span></label><textarea id="memo" placeholder="첫 3초 · 컷 순서 · 자막 · 길이 · 음악"></textarea>
      <label class="f" for="stats">조회수 / 계정 팔로워 (선택)</label><input type="text" id="stats">
      <label class="f" for="topic">우리 주제 (필수)</label><input type="text" id="topic" placeholder="예: 불멍과 바비큐가 있는 호숫가 독채의 저녁">
      <label class="f" for="plan">업로드 예정일 (선택)</label><input type="date" id="plan">
      <button class="btn main full" id="go" style="margin-top:14px">촬영 콘티 만들기</button>
      <p class="small muted" style="margin-top:10px">편집은 캡컷 템플릿, 예약 업로드는 메타 비즈니스 스위트(인스타) · 유튜브 스튜디오의 무료 예약 기능을 쓰세요.</p></section>
      <div id="res"></div>${await history("video", videoOut)}`;
    let mode = "youtube";
    $("#mode").onclick = (e) => {
      const b = e.target.closest("[data-m]"); if (!b) return; mode = b.dataset.m;
      $$("#mode button").forEach((x) => x.classList.toggle("on", x === b));
      $("#m-youtube").hidden = mode !== "youtube"; $("#m-file").hidden = mode !== "file"; $("#memoReq").textContent = mode === "memo" ? "(필수)" : "(선택)";
    };
    $("#go").onclick = (e) => busy(e.target, "만드는 중…", async () => {
      const body = { mode, url: $("#url").value, memo: $("#memo").value, stats: $("#stats").value, topic: $("#topic").value, planDate: $("#plan").value };
      if (mode === "file") {
        const f = $("#file").files[0];
        if (!f) throw new Error("영상 파일을 골라 주세요.");
        if (f.size > 50 * 1024 * 1024) throw new Error("50MB보다 큽니다. 앞부분 30초만 잘라서 올려 주세요.");
        if (!$("#topic").value.trim()) throw new Error("우리 주제를 먼저 적어 주세요.");
        $("#fileState").textContent = "영상을 올리는 중…";
        const up = await api("tool/video/upload", { body: f, headers: { "x-file-type": f.type || "video/mp4" } });
        let st = up.state;
        for (let i = 0; st !== "ACTIVE" && i < 40; i++) {  // 제미나이가 영상을 읽는 동안 기다림(최대 2분)
          if (st === "FAILED") throw new Error("AI가 영상을 읽지 못했습니다. 다른 파일로 해 주세요.");
          $("#fileState").textContent = `AI가 영상을 보는 중… (${i * 3}초)`;
          await new Promise((r) => setTimeout(r, 3000));
          st = (await api("tool/video/file?name=" + encodeURIComponent(up.name))).state;
        }
        if (st !== "ACTIVE") throw new Error("영상 처리가 오래 걸립니다. 잠시 뒤 다시 해 주세요.");
        Object.assign(body, { fileName: up.name, fileUri: up.uri, mime: up.mime });
        $("#fileState").textContent = "콘티를 쓰는 중…";
      }
      const r = await api("tool/video", { body });
      $("#res").innerHTML = `<section class="card">${videoOut(r)}</section>`;
      if (mode === "file") $("#fileState").textContent = "끝났습니다. 올린 영상은 지웠습니다.";
    });
  }

  // ── ④ 카톡 자동응답 ─────────────────────────────────
  const kakaoOut = (b) => b.items.map((it) => `<div class="item"><div class="head"><b>${esc(it.keyword)}</b><span class="small muted">${it.len}자</span></div>
    <div class="out">${esc(it.answer)}</div>${it.banned && it.banned.length ? `<p class="flags warn">쓰면 안 되는 표현: ${esc(it.banned.join(", "))}</p>` : ""}
    <div class="btns">${copyBtn(it.keyword, "키워드 복사")}${copyBtn(it.answer, "답변 복사")}</div></div>`).join("");
  async function toolKakao() {
    app.innerHTML = `<a class="back" href="#tools">‹ 도구</a><h1>카톡 자동응답 문구</h1>
      <p class="lead">웰컴 메시지와 자주 묻는 질문 답을 만듭니다. 카카오톡 채널 관리자센터 › 채팅 › 자동응답에 하나씩 붙여넣으세요. 이 앱이 카톡으로 직접 보내지는 않습니다.</p>${window.MAKE.help("tool/kakao")}
      <button class="btn main full" id="go">자동응답 문구 만들기</button><div id="res"></div>${await history("kakao", kakaoOut)}`;
    $("#go").onclick = (e) => busy(e.target, "만드는 중… (30초쯤)", async () => {
      const r = await api("tool/kakao", { body: {} });
      $("#res").innerHTML = `<section class="card">${kakaoOut(r)}</section>`;
    });
  }

  // ── ⑤ 리뷰 답글 ─────────────────────────────────────
  const reviewOut = (b) => b.results.map((x) => `<div class="item"><p class="small muted">${esc(x.platform)} 리뷰: ${esc(x.review.slice(0, 80))}${x.review.length > 80 ? "…" : ""}</p>
    <h3 style="font-size:15px;margin-top:8px">다정하게</h3><div class="out">${esc(x.a)}</div><div class="btns">${copyBtn(x.a)}</div>
    <h3 style="font-size:15px;margin-top:10px">담백하게</h3><div class="out">${esc(x.b)}</div><div class="btns">${copyBtn(x.b)}</div></div>`).join("");
  async function toolReview() {
    app.innerHTML = `<a class="back" href="#tools">‹ 도구</a><h1>리뷰 답글</h1>
      <p class="lead">리뷰를 붙여넣으면 답글 두 가지(다정 · 담백)를 만듭니다. 한 번에 10개까지. 등록은 네이버 · 구글에서 직접 해 주세요.</p>${window.MAKE.help("tool/review")}
      <section class="card"><div id="rows"></div><div class="btns"><button class="btn" type="button" id="add">+ 리뷰 하나 더</button></div>
      <button class="btn main full" id="go" style="margin-top:14px">답글 만들기</button></section><div id="res"></div>${await history("review", reviewOut)}`;
    const addRow = () => {
      if ($$(".rv").length >= 10) return toast("한 번에 10개까지입니다.");
      $("#rows").insertAdjacentHTML("beforeend", `<div class="rv item"><div class="row"><select class="pf"><option>네이버</option><option>카카오맵</option><option>구글</option><option>당근</option><option>인스타</option></select>
        <select class="tn"><option value="">성격은 AI가 판단</option><option>칭찬</option><option>아쉬움</option></select></div>
        <textarea class="tx" placeholder="리뷰 원문을 붙여넣으세요" style="margin-top:8px"></textarea></div>`);
    };
    addRow(); $("#add").onclick = addRow;
    $("#go").onclick = (e) => busy(e.target, "쓰는 중…", async () => {
      const reviews = $$(".rv").map((r) => ({ platform: r.querySelector(".pf").value, tone: r.querySelector(".tn").value, text: r.querySelector(".tx").value })).filter((r) => r.text.trim());
      const r = await api("tool/review", { body: { reviews } });
      $("#res").innerHTML = `<section class="card">${reviewOut(r)}</section>`;
    });
  }

  // ── ⑥ 기념일 손님 ───────────────────────────────────
  async function customers() {
    const [due, all] = await Promise.all([api("customers?due=1"), api("customers")]);
    const card = (c, isDue) => `<div class="item" data-id="${c.id}"><div class="head"><b>${esc(c.name)}</b><span class="small muted">${esc(c.event_type)} ${esc(fmt(c.event_date))} · 연락할 날 ${esc(fmt(c.alert_date))}</span></div>
      <p class="small muted">${esc(c.product || "")}${c.note ? " · " + esc(c.note) : ""}</p>
      ${isDue ? `<div class="out msg">${esc(c.message || "")}</div>
        <div class="btns"><button class="btn sm" type="button" data-act="message">${c.message ? "문구 다시 만들기" : "안부 문구 만들기"}</button>
        <button class="btn sm" type="button" data-act="copy">문구 복사</button><a class="btn sm" href="sms:${esc(c.phone)}">문자 열기</a>
        <button class="btn sm main" type="button" data-act="sent">보냈어요</button></div>` : ""}
      <div class="btns"><button class="btn sm" type="button" data-act="withdraw">수신 거부</button></div></div>`;
    app.innerHTML = `<h1>기념일 안부</h1>
      <p class="lead">체크아웃 때 「다음 기념일에 안부 연락 드려도 될까요?」라고 여쭤 보고, <b>동의한 손님만</b> 넣으세요. 다음 기념일 30일 전에 이 화면에 뜹니다.</p>${window.MAKE.help("customers")}
      <p class="notice">문구는 안부 중심입니다(할인 · 이벤트 문구 없음). 카톡이나 문자로 <b>사장님이 직접</b> 보내고 「보냈어요」를 누르면 내년으로 넘어갑니다. 밤 9시~아침 8시에는 보내지 마세요. 광고성 문자 규칙은 제작사가 따로 안내합니다.</p>
      <section class="card"><h2>이번 주 연락할 손님 ${due.length}명</h2>${due.length ? due.map((c) => card(c, true)).join("") : `<p class="muted">이번 주는 없습니다.</p>`}</section>
      <section class="card"><h2>손님 넣기</h2>
        <div class="row"><div><label class="f" for="c_name">이름</label><input type="text" id="c_name" maxlength="30"></div><div><label class="f" for="c_phone">연락처</label><input type="tel" id="c_phone" maxlength="20"></div></div>
        <div class="row"><div><label class="f" for="c_type">행사</label><select id="c_type">${(SITE.event_types || []).map((t) => `<option>${esc(t)}</option>`).join("")}</select></div>
        <div><label class="f" for="c_date">행사 날짜</label><input type="date" id="c_date"></div></div>
        <label class="f" for="c_prod">이용한 것 (선택)</label><select id="c_prod"><option value="">—</option>${(SITE.menu_items || []).map((m) => `<option>${esc(m.name)}</option>`).join("")}</select>
        <label class="f" for="c_note">메모 (선택)</label><input type="text" id="c_note" maxlength="300">
        <label class="check"><input type="checkbox" id="c_ok"> 손님께 안부 연락 동의를 받았습니다 (동의 시각이 기록됩니다)</label>
        <button class="btn main full" id="c_add">넣기</button></section>
      <details class="hist"><summary>전체 손님 ${all.length}명</summary><section class="card">${all.map((c) => card(c, false)).join("") || `<p class="muted">아직 없습니다.</p>`}</section></details>`;
    $("#c_add").onclick = (e) => busy(e.target, "넣는 중…", async () => {
      const r = await api("customers", { body: { name: $("#c_name").value, phone: $("#c_phone").value, event_type: $("#c_type").value, event_date: $("#c_date").value,
        product: $("#c_prod").value, note: $("#c_note").value, consent: $("#c_ok").checked } });
      toast(`넣었습니다. ${fmt(r.alert_date)}에 연락할 손님으로 뜹니다.`); customers();
    });
    app.onclick = async (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const row = b.closest("[data-id]"), cid = row.dataset.id, act = b.dataset.act;
      try {
        if (act === "message") await busy(b, "쓰는 중…", async () => { row.querySelector(".msg").textContent = (await api(`customers/${cid}/message`, { body: {} })).message; });
        if (act === "copy") { const t = row.querySelector(".msg").textContent; t ? copy(t) : toast("먼저 「안부 문구 만들기」를 눌러 주세요."); }
        if (act === "sent" && confirm("보냈다고 표시할까요? 내년 같은 때 다시 뜹니다.")) { const r = await api(`customers/${cid}/sent`, { body: {} }); toast(`다음 연락: ${fmt(r.alert_date)}`); customers(); }
        if (act === "withdraw" && confirm("수신 거부로 바꿀까요? 이름과 연락처가 지워지고 다시 뜨지 않습니다.")) { await api(`customers/${cid}/withdraw`, { body: {} }); toast("수신 거부로 바꿨습니다."); customers(); }
      } catch (err) { /* busy가 알림 */ }
    };
  }

  // ── 설정 ────────────────────────────────────────────
  async function settings() {
    const s = await api("settings");
    app.innerHTML = `<h1>설정</h1>${window.MAKE.help("settings")}
      <section class="card"><h2>가게 정보</h2><p class="small muted">홈페이지와 같은 값입니다. AI가 이 정보만 보고 글을 씁니다. 빈 칸은 AI가 지어내지 않고 [확인]으로 남깁니다.</p>
        ${s.shop.map(([k, v]) => `<div class="item head"><span class="muted small">${esc(k)}</span><span>${v ? esc(v) : `<span class="warn small">비어 있음</span>`}</span></div>`).join("")}
        <div class="btns"><a class="btn" href="#site">홈페이지 수정에서 바꾸기</a><button class="btn main" id="infoOk" type="button">확인했어요</button></div></section>
      <section class="card"><h2>AI 키 · 구글 API 키 ${s.hasKey ? `<span class="small ok">등록됨</span>` : `<span class="small warn">없음</span>`}</h2>
        <p class="small muted">사장님 구글 계정의 제미나이 키입니다. 사용료는 사장님 구글 계정에서 나가고, 키는 이 작업실 서버에만 잠가 둡니다(화면에 다시 보이지 않음).</p>
        <ol class="small muted" style="margin:10px 0 0 1.2em"><li>aistudio.google.com 에 사장님 구글 계정으로 들어갑니다.</li><li>「Get API key」 › 「Create API key」를 누르고 키를 복사합니다.</li><li>아래 칸에 붙여넣고 「등록」을 누릅니다.</li></ol>
        <label class="f" for="key">AI 키 (구글 AI 스튜디오의 「API 키」와 같은 것)</label><input type="password" id="key" autocomplete="off" placeholder="${s.hasKey ? "바꾸시려면 새 키를 넣으세요" : "구글에서 복사한 키 (AIza… 또는 AQ.…)"}">
        <div class="btns"><button class="btn main" id="saveKey" type="button">등록</button><button class="btn" id="showKey" type="button">키 보기</button><button class="btn" id="test" type="button">AI 연결 테스트</button></div><p id="testRes" class="ok" style="margin-top:8px"></p></section>
      <section class="card"><h2>비밀번호 바꾸기 ${s.pwChanged ? `<span class="small ok">직접 정하셨음</span>` : `<span class="small warn">처음 받은 그대로</span>`}</h2>
        <p class="small muted">제작사가 처음에 정해 드린 비밀번호는 사장님만 아는 것으로 꼭 바꾸세요. 10자 이상, 글자와 숫자를 섞고, 가게 이름·전화번호·생일은 쓰지 마세요. 바꾸면 다른 폰·컴퓨터는 새 비밀번호로 다시 들어가야 합니다.</p>
        <label class="f" for="pwCur">지금 비밀번호</label><input type="password" id="pwCur" autocomplete="current-password">
        <label class="f" for="pwNew">새 비밀번호</label><input type="password" id="pwNew" autocomplete="new-password">
        <label class="f" for="pwNew2">새 비밀번호 한 번 더</label><input type="password" id="pwNew2" autocomplete="new-password">
        <div class="btns"><button class="btn main" id="savePw" type="button">비밀번호 바꾸기</button><button class="btn" id="showPw" type="button">비밀번호 보기</button></div></section>
      <section class="card"><h2>글쓰기 설정</h2>
        <label class="f" for="tone">말투</label><input type="text" id="tone" value="${esc(s.ai.tone)}">
        <label class="f" for="keywords">꼭 넣을 키워드 (쉼표로)</label><input type="text" id="keywords" value="${esc(s.ai.keywords)}">
        <label class="f" for="banned">쓰면 안 되는 표현 (쉼표로)</label><input type="text" id="banned" value="${esc(s.ai.banned)}">
        <label class="f" for="model">AI 모델 이름</label><input type="text" id="model" value="${esc(s.ai.model)}"><p class="small muted">구글이 이름을 바꾸면 여기만 고치면 됩니다.</p>
        <button class="btn main full" id="saveAi" type="button" style="margin-top:14px">저장</button></section>`;
    $("#infoOk").onclick = async () => { await api("info-checked", { body: {} }); toast("가게 정보 확인을 표시했습니다."); };
    $("#showKey").onclick = (e) => { const k = $("#key"), on = k.type === "password"; k.type = on ? "text" : "password"; e.target.textContent = on ? "키 숨기기" : "키 보기"; };
    $("#saveKey").onclick = (e) => busy(e.target, "잠그는 중…", async () => { await api("key", { body: { key: $("#key").value.trim() } }); $("#key").value = ""; toast("AI 키를 등록했습니다. 연결 테스트를 눌러 보세요."); settings(); });
    $("#test").onclick = (e) => busy(e.target, "확인 중…", async () => { $("#testRes").textContent = ""; const r = await api("test", { body: {} }); $("#testRes").textContent = r.message; });
    $("#showPw").onclick = (e) => { const on = $("#pwCur").type === "password"; ["#pwCur", "#pwNew", "#pwNew2"].forEach((id) => { $(id).type = on ? "text" : "password"; }); e.target.textContent = on ? "비밀번호 숨기기" : "비밀번호 보기"; };
    $("#savePw").onclick = (e) => busy(e.target, "바꾸는 중…", async () => {
      if ($("#pwNew").value !== $("#pwNew2").value) throw new Error("새 비밀번호 두 칸이 서로 다릅니다.");
      await api("password", { body: { current: $("#pwCur").value, next: $("#pwNew").value } });
      toast("비밀번호를 바꿨습니다. 다른 기기는 새 비밀번호로 다시 들어가야 합니다."); settings();
    });
    $("#saveAi").onclick = (e) => busy(e.target, "저장 중…", async () => {
      await api("settings", { body: { tone: $("#tone").value, keywords: $("#keywords").value, banned: $("#banned").value, model: $("#model").value } }); toast("저장했습니다.");
    });
  }

  // ── 홈페이지 수정 (값만 · 저장하면 1~2분 뒤 반영) — 고운떡 작업실 편집기를 펜션 칸에 맞춤(12/8) ─────────
  let CFG = null, SHA = "", ORIG = "", TODO = [];
  const localPrev = {};  // 방금 올린 사진은 홈페이지에 아직 없으니 이 기기 미리보기로
  const imgSrc = (n) => localPrev[n] || `/images/${n}-400.webp`;
  const todoCard = (list) => `<section class="card"><h2>지금 비어 있는 칸</h2>${list.length ? `<ul class="small" style="margin:6px 0 0 1.2em">${list.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p class="muted">없습니다.</p>`}</section>`;
  async function shrink(file) {  // 폰 사진 → 가로 1600 이하 JPG (위치 정보 같은 사진 속 기록은 이때 빠진다)
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(",")[1]); fr.readAsDataURL(blob); });
    return { data, url: URL.createObjectURL(blob) };
  }
  async function site() {
    const [s, h] = await Promise.all([api("site"), api("home")]);
    if (!s.connected) {
      app.innerHTML = `<h1>홈페이지 수정</h1><section class="card"><h2>연결 준비 중</h2><p class="muted">홈페이지 저장소가 아직 이 작업실에 연결되지 않았습니다. 연결되면 여기서 공지 · 첫 화면 · 요금 · 사진 · 자주 묻는 질문 · 이용 규칙을 직접 바꿀 수 있습니다.</p></section>${todoCard(h.todoList)}`;
      return;
    }
    CFG = s.config; SHA = s.sha; ORIG = JSON.stringify(CFG); TODO = h.todoList;
    renderSite();
  }
  // [제목, 내용] 줄 목록(요금 · 추가 요금 · 질문 · 규칙) — big 이면 내용 칸을 넓게
  const pairRows = (k, a, b, big) => `${CFG[k].map((r, i) => `<div class="item">${big
      ? `<input type="text" data-p="${k}.${i}.0" value="${esc(r[0])}" placeholder="${a}"><textarea data-p="${k}.${i}.1" style="margin-top:6px;min-height:70px" placeholder="${b}">${esc(r[1])}</textarea>`
      : `<div class="row"><input type="text" data-p="${k}.${i}.0" value="${esc(r[0])}" placeholder="${a}"><input type="text" data-p="${k}.${i}.1" value="${esc(r[1])}" placeholder="${b}"></div>`}
    <button class="btn sm" type="button" data-pdel="${k}.${i}" style="margin-top:6px">이 줄 빼기</button></div>`).join("")}
    <button class="btn sm" type="button" data-padd="${k}">+ 줄 추가</button>`;
  const photoStrip = (gi) => `<div class="photos" data-g="${gi}">${CFG.gallery[gi].photos.map((n, i) => `<figure><img src="${esc(imgSrc(n))}" alt="">
    <div class="ctl"><button type="button" data-mv="-1" data-i="${i}" aria-label="앞으로">‹</button><button type="button" data-rm="${i}" aria-label="빼기">✕</button><button type="button" data-mv="1" data-i="${i}" aria-label="뒤로">›</button></div></figure>`).join("")}
    <label class="add">+ 사진<input type="file" accept="image/*" hidden data-up="${gi}"></label></div>`;
  const heroSlot = (k, label) => `<div><label class="f">${label}</label><div class="photos"><figure><img src="${esc(imgSrc(CFG.images[k]))}" alt=""></figure>
    <label class="add">바꾸기<input type="file" accept="image/*" hidden data-hero="${k}"></label></div></div>`;
  function renderSite() {
    const c = CFG, gName = (g) => (g.building ? g.building + " · " : "") + g.label;
    app.innerHTML = `<h1>홈페이지 수정</h1><p class="lead">고치고 맨 아래 「저장」을 누르면 1~2분 뒤 홈페이지에 반영됩니다. 잘못 바꿨으면 「되돌리기」로 전으로 돌아갈 수 있습니다.</p>${window.MAKE.help("site")}
      ${todoCard(TODO)}
      <section class="card"><h2>공지 한 줄</h2><label class="check"><input type="checkbox" data-k="notice_on" ${c.notice_on ? "checked" : ""}> 홈페이지 맨 위에 보이기</label>
        <input type="text" data-k="notice" value="${esc(c.notice)}" placeholder="예: 12월 24~25일은 예약이 마감되었습니다"></section>
      <section class="card"><h2>첫 화면</h2><label class="f">큰 제목 (줄바꿈은 엔터)</label><textarea data-k="tagline" style="min-height:80px">${esc(c.tagline.split("|").join("\n"))}</textarea>
        <label class="f">한 줄 소개 (비우면 대지 · 집 크기 · 인원으로 자동)</label><input type="text" data-k="hero_sub" value="${esc(c.hero_sub)}">
        <div class="row" style="align-items:flex-start;margin-top:6px">${heroSlot("hero", "컴퓨터 화면 사진 (가로)")}${heroSlot("hero_m", "폰 화면 사진 (세로)")}</div>
        <p class="small muted">첫 화면은 사진 5장이 차례로 넘어갑니다. 여기서 바꾸면 첫 장만 바뀌고, 나머지 넉 장은 제작사에 말씀해 주세요.</p></section>
      <section class="card"><h2>연락처 · 입퇴실</h2><p class="small muted">네이버 플레이스 · 카카오맵 · 구글과 글자 하나까지 같게 적어 주세요.</p>
        <label class="f">대표 전화</label><input type="tel" data-k="phone" value="${esc(c.phone)}">
        <label class="f">문자 받을 번호 (비우면 대표 전화로)</label><input type="tel" data-k="sms" value="${esc(c.sms)}">
        <label class="f">문자 버튼을 누르면 미리 써지는 말</label><input type="text" data-k="sms_body" value="${esc(c.sms_body)}">
        <div class="row"><div><label class="f">입실</label><input type="text" data-k="checkin" value="${esc(c.checkin)}" placeholder="15:00"></div><div><label class="f">퇴실</label><input type="text" data-k="checkout" value="${esc(c.checkout)}" placeholder="11:00"></div></div></section>
      <section class="card"><h2>예약처 · 채널 주소</h2><p class="small muted">더뷰동 예약처(에어비앤비 · 야놀자 · 여기어때) 주소입니다. 비우면 그 단추가 홈페이지에서 빠집니다. 힐뷰동 에어비앤비 주소는 제작사에 말씀해 주세요.</p>
        ${c.booking.map((x) => `<label class="f">${esc(x.name)} 예약</label><input type="url" data-bk="${esc(x.name)}" value="${esc(x.url)}" placeholder="https://">`).join("")}
        ${c.channels.map((x) => `<label class="f">${esc(x.name)}</label><input type="url" data-ch="${esc(x.name)}" value="${esc(x.url)}" placeholder="https://">`).join("")}</section>
      <section class="card"><h2>요금</h2><p class="small muted">값을 비워 두면 홈페이지에 「문의」로 나옵니다.</p>${pairRows("rates", "예: 주중 (일~목)", "예: 450,000원")}
        <label class="f">요금 아래 안내</label><textarea data-k="rate_note" style="min-height:70px">${esc(c.rate_note)}</textarea>
        <h2 style="margin-top:18px">추가 요금</h2>${pairRows("extras", "예: 바비큐", "예: 4인 기준 30,000원")}</section>
      ${c.ratings && (c.ratings.tv || c.ratings.hv) ? `<section class="card"><h2>에어비앤비 평점</h2><p class="small muted">에어비앤비 숙소 화면에 보이는 숫자를 그대로 옮겨 적어 주세요. 홈페이지 첫 화면과 「후기」에 기준일과 함께 나옵니다. 평점이 내려갔을 때는 꼭 고쳐 주세요.</p>
        ${[["tv", "더뷰동"], ["hv", "힐뷰동"]].filter(([k]) => c.ratings[k]).map(([k, n]) => `<div class="item"><b>${n}</b><div class="row">
          <div><label class="f">평점</label><input type="text" inputmode="decimal" data-rt="${k}.score" value="${esc(c.ratings[k].score)}" placeholder="4.99"></div>
          <div><label class="f">후기 개수</label><input type="text" inputmode="numeric" data-rt="${k}.count" value="${esc(c.ratings[k].count)}" placeholder="344"></div>
          <div><label class="f">확인한 날</label><input type="date" data-rt="${k}.date" value="${esc(c.ratings[k].date)}"></div></div></div>`).join("")}</section>` : ""}
      <section class="card"><h2>사진첩에 사진 더 넣기</h2><p class="small muted">넣은 사진은 그 묶음 맨 앞에 붙습니다. 더뷰동 사진은 더뷰동 묶음에, 힐뷰동 사진은 힐뷰동 묶음에만 넣어 주세요(다른 동 건물이 보이는 사진은 빼기). 원래 있던 사진을 빼고 싶으면 제작사에 말씀해 주세요.</p>
        ${c.gallery.map((g, i) => `<div class="item"><b>${esc(gName(g))}</b>${(SITE.gallery_counts || [])[i] ? ` <small class="muted">이미 ${SITE.gallery_counts[i]}장 있음</small>` : ""}${photoStrip(i)}</div>`).join("")}</section>
      <section class="card"><h2>자주 묻는 질문</h2>${pairRows("faq", "질문", "답 (첫 문장에 바로 답을)", true)}</section>
      <section class="card"><h2>이용 규칙</h2>${pairRows("rules", "예: 흡연", "내용", true)}</section>
      <section class="card"><h2>저장 전 확인</h2><div id="diff" class="small muted">아직 바꾼 것이 없습니다.</div>
        <button class="btn main full" id="saveSite" type="button" style="margin-top:12px">저장</button></section>
      <details class="hist" id="histBox"><summary>되돌리기 (이전 저장 기록)</summary><div id="hist" class="card small muted">불러오는 중…</div></details>`;
    bindSite();
  }
  const LABEL = { notice: "공지", notice_on: "공지 보이기", tagline: "첫 화면 제목", hero_sub: "첫 화면 소개", images: "첫 화면 사진", phone: "전화", sms: "문자 번호", sms_body: "문자 문구",
    checkin: "입실", checkout: "퇴실", booking: "예약처 주소", channels: "채널 주소", rates: "요금", rate_note: "요금 안내", extras: "추가 요금", gallery: "사진첩", ratings: "에어비앤비 평점", faq: "자주 묻는 질문", rules: "이용 규칙" };
  function changed() { const o = JSON.parse(ORIG); return Object.keys(LABEL).filter((k) => JSON.stringify(o[k]) !== JSON.stringify(CFG[k])); }
  function showDiff() { const ks = changed(); $("#diff").textContent = ks.length ? "바뀌는 것: " + ks.map((k) => LABEL[k]).join(" · ") : "아직 바꾼 것이 없습니다."; }
  function bindSite() {
    const c = CFG;
    app.oninput = app.onchange = (e) => {
      const t = e.target, d = t.dataset;
      if (d.k) c[d.k] = t.type === "checkbox" ? t.checked : d.k === "tagline" ? t.value.split("\n").map((x) => x.trim()).filter(Boolean).join("|") : t.value;
      if (d.ch) c.channels.find((x) => x.name === d.ch).url = t.value.trim();
      if (d.bk) c.booking.find((x) => x.name === d.bk).url = t.value.trim();
      if (d.p) { const [k, i, j] = d.p.split("."); c[k][+i][+j] = t.value; }
      if (d.rt) {  // 평점 · 개수를 고치면 「확인한 날」을 오늘로(날짜를 깜빡하지 않게)
        const [k, f] = d.rt.split("."); c.ratings[k][f] = t.value.trim();
        if (f !== "date") { const td = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), di = app.querySelector(`[data-rt="${k}.date"]`); c.ratings[k].date = td; if (di) di.value = td; }
      }
      if (e.type === "change" && t.files && t.files[0] && (d.up || d.hero)) upload(t, d);  // input · change 둘 다 오므로 한 번만
      showDiff();
    };
    app.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      const rerender = () => { renderSite(); showDiff(); };
      if (d.pdel) { const [k, i] = d.pdel.split("."); c[k].splice(+i, 1); rerender(); }
      if (d.padd) { c[d.padd].push(["", ""]); rerender(); }
      if (d.rm || d.mv) {
        const list = c.gallery[+b.closest(".photos").dataset.g].photos;
        if (d.rm) list.splice(+d.rm, 1);
        else { const i = +d.i, j = i + +d.mv; if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]; }
        rerender();
      }
      if (b.id === "saveSite") save(b);
      if (d.revert && confirm("이 시점의 값으로 되돌릴까요? 지금 값도 기록에 남아 다시 돌아올 수 있습니다.")) {
        await busy(b, "되돌리는 중…", () => api("site/revert", { body: { sha: d.revert } })); toast("되돌렸습니다. 1~2분 뒤 홈페이지에 반영됩니다."); site();
      }
    };
    $("#histBox").ontoggle = async (e) => {
      if (!e.target.open) return;
      try {
        const h = await api("site/history");
        $("#hist").innerHTML = h.map((x) => `<div class="item head"><span>${esc(x.date.slice(0, 16).replace("T", " "))} · ${esc(x.message)}</span><button class="btn sm" type="button" data-revert="${esc(x.sha)}">이때로 되돌리기</button></div>`).join("") || "기록이 없습니다.";
      } catch (err) { $("#hist").textContent = err.message; }
    };
  }
  async function upload(input, d) {
    const f = input.files[0]; input.value = "";
    try {
      toast("사진을 줄여서 올리는 중…");
      const { data, url } = await shrink(f);
      const r = await api("site/photo", { body: { data } });
      localPrev[r.name] = url;
      if (d.hero) CFG.images[d.hero] = r.name; else CFG.gallery[+d.up].photos.unshift(r.name);
      renderSite(); showDiff(); toast("사진을 올렸습니다. 「저장」을 눌러야 홈페이지에 나옵니다.");
    } catch (e) { toast(e.message); }
  }
  async function save(btn) {
    const ks = changed();
    if (!ks.length) return toast("바꾼 것이 없습니다.");
    if (!confirm("이렇게 저장할까요?\n" + ks.map((k) => "· " + LABEL[k]).join("\n"))) return;
    await busy(btn, "저장 중…", () => api("site", { body: { sha: SHA, config: CFG, summary: ks.map((k) => LABEL[k]).join("·") } }));
    toast("저장했습니다. 1~2분 뒤 홈페이지에 반영됩니다."); site();
  }

  // ── 사용법 ──────────────────────────────────────────
  function help() {
    app.innerHTML = `<div class="help"><h1>사용법 한 장</h1>
      <h2>1. 홈 화면에 추가</h2><ul><li>폰에서 이 주소를 열고 공유 › 「홈 화면에 추가」를 누르면 앱처럼 열립니다.</li><li>비밀번호는 이 기기에서 30일 동안 다시 묻지 않습니다.</li></ul>
      <h2>2. 처음 한 번</h2><ul><li>설정 › 가게 정보 확인 → AI 키 등록 → AI 연결 테스트(「연결 성공」) → 플랫폼 정보에서 소개글 만들기.</li></ul>
      <h2>3. 도구는 「초안」입니다</h2><ul><li>AI가 만든 글은 꼭 읽고 사장님 말투로 다듬어서 직접 올리세요.</li><li>[확인]이라고 나온 곳은 정보가 비어 있다는 뜻입니다. 지어내지 말고 채워 주세요.</li><li>복사 버튼 → 각 플랫폼에 붙여넣기 → 「썼어요」 체크.</li></ul>
      <h2>4. 기념일 안부</h2><ul><li>체크아웃 때 동의를 받은 손님만 넣습니다. 30일 전에 홈에 뜹니다.</li><li>문구 만들기 → 복사 → 카톡 · 문자로 직접 보내기 → 「보냈어요」.</li><li>그만 받고 싶다는 손님은 「수신 거부」. 이름 · 연락처가 지워집니다.</li></ul>
      <h2>5. 홈페이지 수정</h2><ul><li>공지 · 첫 화면 · 요금 · 사진 · 자주 묻는 질문 · 이용 규칙을 바꾸고 「저장」. 1~2분 뒤 반영됩니다.</li><li>잘못 바꿨으면 맨 아래 「되돌리기」.</li><li>소식 글은 「AI 도구 › 소식 글」에서 올립니다.</li></ul>
      <h2>일주일 루틴</h2><div class="week">${[["월", "플레이스 소식 1개 · 기념일 확인"], ["화", "숙소 촬영(날씨 좋은 날)"], ["수", "콘티 → 편집 → 예약 업로드"], ["목", "리뷰 답글 몰아서"], ["금", "주말 예약 현황 확인"], ["토", "퇴실 손님께 후기 부탁"], ["일", "다음 주 예약 확인"]].map(([d, t]) => `<div><b>${d}</b>${t}</div>`).join("")}</div>
      <h2>안 될 때</h2><ul><li>「AI 키를 확인해 주세요」: 설정에서 키를 다시 넣으세요.</li><li>「사용량이 잠시 초과」: 1~2분 뒤 다시 누르세요.</li><li>비밀번호를 잊으셨을 때: 제작사(소통마케팅센터)에 말씀하시면 처음 비밀번호로 되돌려 드립니다. 들어오신 뒤 설정에서 다시 바꾸세요.</li><li>그래도 안 되면 제작사(소통마케팅센터)로 연락 주세요.</li></ul></div>`;
  }

  // ── 화면 바꾸기 ─────────────────────────────────────
  const ROUTES = { home, tools, customers, settings, site, help, "tool/platform": toolPlatform, "tool/blog": toolBlog, "tool/video": toolVideo, "tool/kakao": toolKakao, "tool/review": toolReview };
  async function go() {
    const key = location.hash.slice(1) || "home";
    const fn = ROUTES[key] || window.MAKE[key] || home;
    app.onclick = null; app.oninput = null; app.onchange = null;
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", key === a.dataset.tab || (a.dataset.tab === "tools" && key.startsWith("tool/")) || (a.dataset.tab === "make" && key.startsWith("make/"))));
    app.innerHTML = `<p class="muted">불러오는 중…</p>`;
    try { await fn(); } catch (e) { app.innerHTML = `<p class="warn">${esc(e.message)}</p><p><a href="#home">처음으로</a></p>`; }
    window.scrollTo(0, 0);
  }
  addEventListener("hashchange", go);
  document.getElementById("logout").onclick = async () => { await api("logout", { body: {} }); location.reload(); };
  fetch("site-data.json", { cache: "no-store" }).then((r) => r.json()).then((d) => { SITE = d; document.getElementById("shopName").textContent = d.name || "작업실"; }).finally(go);
})();
