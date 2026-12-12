/* 사장님 작업실 「만들기」 칸 — AI 키 없이, 서버 없이 사장님 폰 브라우저 안에서 끝나는 도구 7가지.
   결과물은 「저장」(내려받기) · 「공유」(폰 공유창 → 유튜브 · 인스타 앱)까지. 자동 업로드는 글해줌 몫이라 여기엔 없음.
   app.js 가 window.MAKE 의 화면들을 #make, #make/… 주소에 붙인다. */
(() => {
  const app = document.getElementById("app");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (msg) => { const t = document.getElementById("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2800); };
  const $ = (s) => app.querySelector(s);
  const $$ = (s) => [...app.querySelectorAll(s)];
  const INK = "#211C19", IVORY = "#F7F2EB", ACCENT = getComputedStyle(document.documentElement).getPropertyValue("--rose").trim() || "#8C6244";
  const SERIF = '"Noto Serif KR", serif', SANS = '"Pretendard Variable", Pretendard, system-ui, sans-serif';
  let SITE = null;
  const site = async () => SITE || (SITE = await fetch("site-data.json", { cache: "no-store" }).then((r) => r.json()));
  const today = () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`; };
  const fonts = () => Promise.all([`700 40px ${SANS}`, `400 40px ${SERIF}`].map((f) => document.fonts.load(f).catch(() => {})));
  const won = (n) => Math.round(n).toLocaleString("ko-KR") + "원";
  const num = (s) => { const m = String(s || "").replace(/,/g, "").match(/\d+/); return m ? +m[0] : 0; };  // "4,000~5,000원" → 4000

  // ── 서버(AI) — AI 키가 있을 때만. 영상 · 사진 원본은 안 보내고, 줄인 소리 · 작은 장면만 보냄 ──
  async function api(path, body) {
    const r = await fetch("/api/studio/" + path, { method: body ? "POST" : "GET", headers: { "x-studio": "1", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { location.reload(); throw new Error("다시 로그인해 주세요."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "문제가 생겼습니다. 다시 눌러 주세요.");
    return j;
  }
  let hasKey = false;
  async function needKey() {
    if (!hasKey) hasKey = !!(await api("home").catch(() => ({ steps: {} }))).steps.key;
    if (!hasKey) { toast("AI 키를 넣으면 켜집니다. 설정 › AI 키에서 등록해 주세요."); return false; }
    return true;
  }
  const aiBtn = (id, label) => `<button class="btn ai" type="button" id="${id}">✦ ${label}</button>`;
  // 큰 base64(소리 · 사진)는 한 번에 btoa 하면 멈추므로 조각내서
  const toB64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const jpgB64 = (cv, q = 0.72) => cv.toDataURL("image/jpeg", q).split(",")[1];
  async function shrinkPhoto(file, long = 1600) {
    const url = URL.createObjectURL(file), im = await loadImg(url); URL.revokeObjectURL(url);
    const k = Math.min(1, long / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement("canvas");
    cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k); cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
    return jpgB64(cv, 0.85);
  }
  // 올릴 글 결과(유튜브 제목 · 설명, 인스타 캡션, 해시태그) — 칸마다 복사
  function uploadText(el, r) {
    const c = (t) => `<button class="btn sm" type="button" data-cp="${esc(t)}">복사</button>`;
    el.innerHTML = `${r.banned && r.banned.length ? `<p class="notice">쓰지 않기로 한 말이 들어 있습니다: ${esc(r.banned.join(", "))} — 고쳐서 올려 주세요.</p>` : ""}
      <h3 class="sub">유튜브 제목 (하나 고르기)</h3>${r.titles.map((t) => `<div class="item head"><span>${esc(t)}</span>${c(t)}</div>`).join("")}
      <h3 class="sub">유튜브 설명</h3><div class="out">${esc(r.youtube)}</div><div class="btns">${c(r.youtube + "\n\n" + r.hashtags)}</div>
      <h3 class="sub">인스타 캡션 + 해시태그</h3><div class="out">${esc(r.instagram + "\n\n" + r.hashtags)}</div><div class="btns">${c(r.instagram + "\n\n" + r.hashtags)}</div>`;
    el.onclick = async (e) => { const b = e.target.closest("[data-cp]"); if (!b) return; try { await navigator.clipboard.writeText(b.dataset.cp); toast("복사했습니다."); } catch (_) { prompt("길게 눌러 복사하세요.", b.dataset.cp); } };
  }

  // ── 저장 · 공유 ─────────────────────────────────────
  function download(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function share(files) {
    files = [].concat(files);
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); } catch (e) { if (e.name !== "AbortError") toast("공유하지 못했습니다. 「저장」을 눌러 주세요."); }
    } else toast("이 기기는 공유창을 열 수 없습니다. 「저장」 후 앱에서 올려 주세요.");
  }
  const toBlob = (cv, type = "image/jpeg", q = 0.92) => new Promise((res) => cv.toBlob(res, type, q));
  const fileOf = (blob, name) => new File([blob], name, { type: blob.type });
  // 결과 아래 버튼 줄: 저장 · 공유 (+ 필요하면 인쇄)
  function outBtns(el, getFiles, extra = "") {
    el.innerHTML = `<div class="btns"><button class="btn main" type="button" data-o="save">저장</button><button class="btn" type="button" data-o="share">공유 (유튜브 · 인스타 앱으로)</button>${extra}</div><p class="small muted">「공유」는 폰의 공유창을 열어 유튜브 · 인스타 앱에 파일을 넘기는 단추입니다. 자동으로 올라가지는 않습니다. PC에서는 「저장」 뒤 올려 주세요.</p>`;
    el.querySelector('[data-o="save"]').onclick = async () => { for (const f of await getFiles()) download(f, f.name); };
    el.querySelector('[data-o="share"]').onclick = async () => share(await getFiles());
  }

  // ── 캔버스 그리기 도우미 ─────────────────────────────
  // 줄바꿈: 사장님이 친 엔터는 지키고, 넘치면 글자 단위로 접음(byWord 면 띄어쓰기에서 먼저 접어 한 글자만 외톨이로 남지 않게 — 썸네일용)
  function wrap(ctx, text, maxW, maxLines = 3, byWord = false) {
    const out = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const ch of para) {
        if (ctx.measureText(line + ch).width > maxW && line) { const sp = byWord ? line.lastIndexOf(" ") : -1; if (sp > 0 && ch !== " ") { out.push(line.slice(0, sp)); line = line.slice(sp + 1) + ch; } else { out.push(line); line = ch.trimStart(); } } else line += ch;
      }
      out.push(line);
    }
    if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + "…"; }
    return out;
  }
  // 사진·영상을 틀에 꽉 차게(넘치는 쪽은 가운데 기준으로 잘림)
  function cover(ctx, src, sw, sh, W, H, x = 0, y = 0) {
    const s = Math.max(W / sw, H / sh), dw = sw * s, dh = sh * s;
    ctx.drawImage(src, x + (W - dw) / 2, y + (H - dh) / 2, dw, dh);
  }
  const FILTER = (b = 1) => `brightness(${b}) contrast(1.05) saturate(1.1)`;
  const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => rej(new Error("사진을 열지 못했습니다.")); i.src = src; });

  // ── 화면마다 「이 화면 사용법」 + 「▶ 영상 보기」(2·10번) — 글은 여기 한 표, 영상은 올라간 화면에만 단추가 보임 ──
  const VIDEOS = {  // 화면 키 → 유튜브 주소(소통 견본 펜션으로 찍은 공용 사용법 영상, 일부 공개)
    "A4": "https://youtu.be/IIaamEon3dA", "A5": "https://youtu.be/0wQGKvO90Xs", "A6": "https://youtu.be/KqtgqI8BrxU",
    "A7": "https://youtu.be/7NqglDBQcsQ", "settings": "https://youtu.be/aGHFNx7bpro", "customers": "https://youtu.be/XrnPT6LznUo",
  };
  const HELP = {
    "A1": { w: "폰으로 찍은 영상을 세로 쇼츠 모양으로 맞추고 제목 · 자막 · 상호 · 음악을 얹어 한 편으로 만듭니다. 영상은 이 폰 안에서만 만들어지고 어디에도 올라가지 않습니다.", s: ["「영상 고르기」로 영상을 넣습니다(여러 개면 찍은 순서대로).", "장면마다 「보기」로 확인하고 시작 · 끝을 잡거나 자막을 적습니다.", "화면 모양 · 제목 · 음악을 정하고 「영상 만들기」를 누릅니다. 영상 길이만큼 기다립니다.", "다 되면 「저장」으로 폰에 받거나 「공유」로 유튜브 · 인스타 앱에 넘깁니다."], q: [["AI가 편집하나요?", "아닙니다. 정해진 틀에 맞춰 폰이 다시 그립니다. 「✦ AI 자막」만 AI 키가 있을 때 말을 받아 적습니다."], ["왜 오래 걸리나요?", "실시간으로 녹화하는 방식이라 1분 영상은 약 1분이 걸립니다. 그동안 화면을 끄지 마세요."]] },
    "A2": { w: "영상의 한 장면이나 사진 위에 큰 글씨를 얹어 유튜브 · 인스타 표지를 만듭니다.", s: ["영상이나 사진을 고릅니다. 영상이면 장면 막대를 움직여 장면을 고릅니다.", "큰 글씨를 적습니다. 줄을 나눌 곳에서 엔터, 크기는 「큰 글씨 크기」 바로.", "모양과 글씨 자리를 고르고 「저장」합니다."], q: [["「AI로 고르기」는 무엇인가요?", "AI 키가 있으면 좋은 장면 하나와 큰 글씨 3안을 골라 줍니다. 없어도 직접 고르면 됩니다."]] },
    "A3": { w: "여러 장을 한 번에 같은 크기 · 밝기로 맞추고 상호를 찍습니다. 원본 사진은 바뀌지 않습니다.", s: ["사진을 여러 장 고릅니다.", "모양 · 밝기 · 상호 표시를 정하고 미리보기를 봅니다.", "「저장」하면 다듬은 사진이 한 장씩 내려옵니다."], q: [["원본이 바뀌나요?", "아닙니다. 다듬은 사진이 새로 저장되고 원본은 그대로입니다."]] },
    "A4": { w: "홈페이지 요금 값으로 인스타용 · 매장 출력용 요금표 이미지를 만듭니다.", s: ["넣을 항목에 체크하고, 필요하면 옆 가격 칸을 고칩니다.", "제목을 바꾸고 미리보기를 확인합니다.", "「저장」(이미지) 또는 「A4 인쇄」."], q: [["여기서 바꾼 가격이 홈페이지에도 반영되나요?", "아닙니다. 이 이미지에만 쓰입니다. 홈페이지 요금은 「홈페이지 수정」에서 바꾸세요."]] },
    "A5": { w: "홈페이지 · 예약 · 공간 링크를 QR 스티커로 만듭니다. 폰 카메라로 비추면 바로 열립니다.", s: ["연결할 주소를 고르거나 적습니다.", "밑에 들어갈 글과 색을 정합니다.", "「저장」해서 스티커 · 명함 인쇄에 쓰거나 「공유」로 보냅니다."], q: [["주소가 바뀌면 붙인 스티커도 바뀌나요?", "아닙니다. QR 안에는 주소만 들어 있어 다시 만들어 붙여야 합니다."]] },
    "A6": { w: "박 수 · 인원 같은 수량만 넣으면 합계와 카톡으로 보낼 견적 문구가 나옵니다.", s: ["손님 · 모임 이름과 날짜를 적습니다.", "항목마다 수량을 넣습니다. 단가는 이번 견적에서만 고칠 수 있습니다.", "「문구 복사」로 카톡에 붙이거나 「저장」으로 이미지를 받습니다."], q: [["단가를 고치면 홈페이지도 바뀌나요?", "아닙니다. 이번 견적에만 쓰입니다. 기본 단가는 「홈페이지 수정」의 요금에서 옵니다."]] },
    "A7": { w: "네이버 · 카카오 · 구글 · 인스타 · 당근에 같은 가게 정보를 넣을 수 있게 칸마다 복사 단추를 둡니다. 정보가 같아야 검색에서 한 가게로 묶입니다.", s: ["플랫폼 칸의 「복사」를 누릅니다.", "그 앱의 같은 칸(소개 · 안내 · 영업시간 등)에 붙입니다.", "상호 · 주소 · 전화는 글자 하나까지 같게 둡니다."], q: [["정보가 틀리면 어디서 고치나요?", "「홈페이지 수정」에서 고치면 다음 배포 때 여기도 같이 바뀝니다."]] },
    "tool/platform": { w: "가게 정보를 바탕으로 네이버 · 카카오 · 구글 · 당근 · 인스타용 소개글 9종의 초안을 AI가 씁니다.", s: ["「만들기」를 누릅니다(AI 키 필요).", "플랫폼별 글을 읽고 틀린 곳을 고칩니다.", "「복사」해서 각 앱의 소개 칸에 붙입니다."], q: [["정보 복사판과 무엇이 다른가요?", "정보 복사판은 정보 그대로, 여기는 AI가 설명글로 다듬어 씁니다. 숫자 · 주소는 꼭 확인하세요."]] },
    "tool/blog": { w: "잘 쓴 블로그 글의 구조만 빌려 우리 가게 글 초안을 AI가 씁니다. 문장은 베끼지 않습니다.", s: ["참고할 글의 주소나 본문을 붙입니다.", "우리 가게에서 쓸 소재를 몇 줄 적고 「만들기」.", "초안을 읽고 사장님 말투로 다듬어 올립니다."], q: [["그대로 올려도 되나요?", "초안입니다. [확인] 표시와 숫자 · 날짜를 채우고 읽은 뒤 올리세요."]] },
    "tool/video": { w: "잘된 릴스 · 쇼츠를 보여 주면 우리 가게용 촬영 순서 · 첫 화면 자막 · 캡션을 AI가 만듭니다. 촬영 전에 씁니다.", s: ["참고 영상의 링크나 파일, 본 내용 메모를 넣습니다.", "「촬영 콘티 만들기」를 누릅니다.", "콘티대로 찍고, 찍은 영상은 「만들기 › 영상 자동 편집」에서 편집합니다."], q: [["영상 편집도 여기서 하나요?", "아닙니다. 여기는 찍기 전 계획이고, 편집은 「만들기 › 영상 자동 편집」입니다."]] },
    "tool/kakao": { w: "카카오톡 채널 자동응답에 넣을 환영 인사 · 질문별 답 · 만실 안내 문구를 AI가 씁니다.", s: ["「만들기」를 누르고 문구를 읽습니다.", "「복사」해서 카카오톡 채널 관리자센터 › 자동응답에 붙입니다.", "요금 · 시간이 바뀌면 다시 만들어 바꿔 넣습니다."], q: [["자동으로 카톡에 들어가나요?", "아닙니다. 복사해서 카카오톡 채널 관리자센터에 직접 붙여야 합니다."]] },
    "tool/review": { w: "손님 리뷰를 붙이면 다정한 답과 담백한 답 2안을 AI가 씁니다.", s: ["리뷰 글을 붙이고 「답글 만들기」.", "둘 중 하나를 골라 고칩니다.", "「복사」해서 네이버 · 카카오 · 구글 리뷰 답글 칸에 붙입니다."], q: [["나쁜 리뷰도 되나요?", "됩니다. 사과 · 확인 · 개선 순서로 씁니다. 사실과 다른 내용이면 직접 고쳐 쓰세요."]] },
    "customers": { w: "동의한 손님의 기념일을 기억해 두고 30일 전에 알려 줍니다. 문자는 사장님이 직접 보냅니다.", s: ["체크아웃 때 동의를 받은 손님만 「손님 넣기」에 넣습니다.", "「이번 주 연락할 손님」에 뜨면 「안부 문구 만들기」.", "「문자 열기」나 복사로 직접 보내고 「보냈어요」를 누릅니다."], q: [["자동으로 문자가 가나요?", "아닙니다. 사장님이 직접 보냅니다. 밤 9시~아침 8시는 피하세요."], ["손님이 그만 받겠다고 하면?", "「수신 거부」를 누르면 이름 · 연락처가 지워집니다."]] },
    "tool/upload": { w: "영상 내용 한 줄과 대본을 넣으면 유튜브 제목 · 설명, 인스타 캡션, 해시태그를 AI가 씁니다.", s: ["영상 내용을 한 줄 적습니다(대본이 있으면 붙입니다).", "「만들기」를 누르고 읽어 봅니다.", "「복사」해서 유튜브 · 인스타 올리기 화면에 붙입니다."], q: [["영상 편집에서 만든 영상이면?", "편집이 끝나면 그 자리에 「AI로 올릴 글 만들기」가 있어 자막을 대본으로 바로 씁니다."]] },
    "tool/news": { w: "메모 몇 줄과 사진을 넣으면 홈페이지 「소식」에 올릴 글을 AI가 쓰고, 확인 뒤 바로 올립니다.", s: ["무슨 소식인지 메모를 적고 「글 만들기」.", "제목 · 본문을 읽고 [확인] 표시를 채웁니다.", "사진을 넣고 「홈페이지에 올리기」."], q: [["올리면 바로 보이나요?", "1~2분 뒤 홈페이지 소식에 보입니다. 올린 글을 고치거나 내리는 것은 제작사에 말씀해 주세요."]] },
    "site": { w: "공지 · 첫 화면 · 연락처 · 예약처 · 요금 · 사진첩 · 자주 묻는 질문 · 이용 규칙을 바꾸고 「저장」하면 1~2분 뒤 홈페이지에 반영됩니다.", s: ["바꿀 칸을 고칩니다. 「저장 전 확인」에 바뀐 것이 모입니다.", "맨 아래 「저장」을 누릅니다.", "1~2분 뒤 홈페이지를 새로 고쳐 확인합니다. 잘못 바꿨으면 「되돌리기」."], q: [["연락처는 왜 네이버와 같아야 하나요?", "상호 · 주소 · 전화가 글자 하나까지 같아야 검색이 한 가게로 묶습니다."], ["저장했는데 안 바뀌어요", "2분 넘게 안 바뀌면 제작사에 말씀해 주세요."]] },
    "settings": { w: "가게 정보, AI 키, 비밀번호, 글쓰기 말투를 관리합니다.", s: ["가게 정보를 확인합니다(홈페이지와 같은 값).", "구글 AI 스튜디오에서 받은 키를 넣고 「AI 연결 테스트」.", "처음 받은 비밀번호는 「비밀번호 바꾸기」로 바꿉니다."], q: [["AI 키는 어디서 받나요?", "aistudio.google.com 에서 구글 계정으로 무료로 만들 수 있습니다. 키는 남에게 보여 주지 마세요."], ["돈이 드나요?", "무료 한도 안에서는 0원입니다. 한도가 넘으면 「사용량 초과」로 잠시 멈춥니다."]] },
  };
  const help = (k) => { const h = HELP[k]; if (!h) return ""; const v = VIDEOS[k]; return `<div class="guide">${v ? `<a class="btn sm vbtn" href="${v}" target="_blank" rel="noopener">▶ 영상 보기</a>` : ""}<details><summary>이 화면 사용법</summary><div class="in"><p>${h.w}</p><ol>${h.s.map((x) => `<li>${x}</li>`).join("")}</ol>${h.q.map(([q, a]) => `<p><b>${q}</b><br>${a}</p>`).join("")}</div></details></div>`; };

  const head = (no, title, lead) => `<a class="back" href="#make">‹ 만들기</a><p class="en">${no}</p><h1>${title}</h1><p class="lead">${lead}</p>${help(no)}`;

  // ── 만들기 첫 화면 ───────────────────────────────────
  const TOOLS = [["video", "A1", "영상 자동 편집", "폰 영상 → 세로 쇼츠 · 자막 · 음악"], ["thumb", "A2", "썸네일", "장면 고르고 글씨 얹기"],
    ["photo", "A3", "사진 다듬기", "크기 · 밝기 · 자르기 · 상호 표시 한 번에"], ["price", "A4", "요금표", "인스타용 이미지 · 매장 출력용"],
    ["qr", "A5", "QR 코드", "홈페이지 · 공간 · 예약 링크 스티커"], ["quote", "A6", "모임 견적", "박 수 · 인원 넣으면 합계 · 카톡 문구"],
    ["info", "A7", "정보 복사판", "플랫폼별 칸마다 복사 버튼"]];
  const grid = () => `<div class="grid">${TOOLS.map(([k, n, t, d]) => `<a class="tile" href="#make/${k}"><span class="no">${n}</span><h3>${t}</h3><p>${d}</p></a>`).join("")}</div>`;
  // 내 가게 관리 바로가기 — 사장님이 언제든 눌러서 로그인해 보는 곳(공식 관리 화면 주소, 2026-11-19 접속 확인)
  const MANAGE = [["네이버 플레이스", "스마트플레이스 · 정보 · 소식 · 리뷰 답글", "https://new.smartplace.naver.com/"],
    ["카카오맵", "카카오비즈니스 › 매장 · 정보 · 소식", "https://business.kakao.com/"],
    ["구글 지도", "비즈니스 프로필 · 정보 · 리뷰", "https://business.google.com/kr/business-profile/"],
    ["당근", "당근 비즈니스 · 소식 · 쿠폰", "https://business.daangn.com/"]];
  const manage = () => `<div class="grid">${MANAGE.map(([t, d, u]) => `<a class="tile" href="${u}" target="_blank" rel="noopener"><h3>${t} <span class="muted" style="font-size:14px">↗</span></h3><p>${d}</p></a>`).join("")}</div>`;
  function make() {
    app.innerHTML = `<h1>만들기</h1><p class="lead">AI 키 없이 바로 쓰는 도구입니다. 사진과 영상은 이 폰 안에서만 다듬고, 어디에도 올라가지 않습니다.</p>${grid()}
      <section class="card" style="margin-top:14px"><h2>자동 올리기 <span class="small muted">준비 중</span></h2>
        <p class="small muted">다 만든 결과는 「저장」하거나 「공유」로 유튜브 · 인스타 앱에 넘기세요. 앱을 거치지 않고 한 번에 올려 주는 기능은 준비하고 있습니다.</p>
        <div class="btns"><button class="btn" type="button" disabled>유튜브 쇼츠</button><button class="btn" type="button" disabled>인스타 릴스</button><button class="btn" type="button" disabled>스레드</button></div></section>`;
  }

  // ── A5 QR 코드 ──────────────────────────────────────
  let qrLib;
  const loadQr = () => qrLib || (qrLib = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "qrcode.min.js";  // qrcode-generator 1.4.4 — 작업실 보안 정책(script-src self)이라 같은 곳에 둠
    s.onload = () => res(window.qrcode); s.onerror = () => rej(new Error("QR 도구를 불러오지 못했습니다. 인터넷을 확인해 주세요.")); document.head.appendChild(s);
  }));
  async function qr() {
    const S = await site(), base = S.base;
    const targets = [["홈페이지", base + "/", `${S.name} 홈페이지`], ...S.pages.map((p) => [p.label, p.url, p.label]),
      ...S.channels.map((c) => [c.label, c.url, c.label]), ["직접 넣기", "", ""]];
    app.innerHTML = head("A5", "QR 코드", "스티커 · 명함 · 포장 박스에 붙일 QR을 만듭니다. 폰 카메라로 비추면 바로 열립니다.") + `
      ${/pages\.dev/.test(base) ? `<p class="notice">지금 홈페이지는 미리보기 주소입니다. 정식 도메인이 연결되면 홈페이지 · 공간 QR은 다시 만들어 주세요. 인스타 · 네이버 QR은 그대로 쓰셔도 됩니다.</p>` : ""}
      <section class="card"><label class="f">어디로 보낼까요</label><select id="qT">${targets.map(([l], i) => `<option value="${i}">${esc(l)}</option>`).join("")}</select>
        <label class="f">주소</label><input type="url" id="qU"><label class="f">QR 아래 글씨</label><input type="text" id="qL" maxlength="30">
        <canvas id="qC" class="pv" width="1000" height="1200"></canvas><div id="qO"></div></section>`;
    const lib = await loadQr(); await fonts();
    const cv = $("#qC"), ctx = cv.getContext("2d");
    const pick = () => { const t = targets[+$("#qT").value]; $("#qU").value = t[1]; $("#qL").value = t[2]; draw(); };
    function draw() {
      const url = $("#qU").value.trim();
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 1000, 1200);
      if (!url) { ctx.fillStyle = "#999"; ctx.font = `400 36px ${SANS}`; ctx.textAlign = "center"; ctx.fillText("주소를 넣어 주세요", 500, 520); return; }
      const q = lib(0, "M"); q.addData(url); q.make();
      const n = q.getModuleCount(), cell = Math.floor(760 / n), size = cell * n, ox = (1000 - size) / 2, oy = 90;
      ctx.fillStyle = INK;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      ctx.textAlign = "center"; ctx.fillStyle = INK; ctx.font = `400 54px ${SERIF}`;
      ctx.fillText($("#qL").value || "", 500, oy + size + 110);
      ctx.fillStyle = ACCENT; ctx.font = `600 30px ${SANS}`; ctx.fillText(S.name, 500, oy + size + 165);
    }
    $("#qT").onchange = pick; $("#qU").oninput = draw; $("#qL").oninput = draw; pick();
    outBtns($("#qO"), async () => [fileOf(await toBlob(cv, "image/png"), `${S.name}_QR_${today()}.png`)]);
  }

  // ── A4 가격표 ───────────────────────────────────────
  async function price() {
    const S = await site();
    app.innerHTML = head("A4", "요금표", "홈페이지 요금 값으로 인스타용 · 매장 출력용 요금표 이미지를 만듭니다. 가격은 이 이미지에서만 고칠 수 있고, 홈페이지 요금은 「홈페이지 수정」에서 바꿉니다.") + `
      <section class="card"><label class="f">제목</label><input type="text" id="pT" value="요금 안내" maxlength="20">
        <p class="f small muted" style="margin-top:14px">넣을 항목</p>
        ${S.products.map((p, i) => `<div class="prow"><label class="check"><input type="checkbox" data-i="${i}" ${p.price ? "checked" : ""}> ${esc(p.name)}</label><input type="text" data-p="${i}" value="${esc(p.price || "")}" placeholder="상담 후 안내" maxlength="20"></div>`).join("")}
        <p class="small muted">여기서 바꾼 가격은 이 이미지에만 쓰입니다. 홈페이지 요금은 <a href="#site">홈페이지 수정</a>에서 바꾸세요.</p>
        <canvas id="pC" class="pv" width="1080" height="1350"></canvas><div id="pO"></div></section>`;
    await fonts();
    const cv = $("#pC"), ctx = cv.getContext("2d");
    function draw() {
      const items = $$("[data-i]").filter((x) => x.checked).map((x) => ({ ...S.products[+x.dataset.i], price: $(`[data-p="${x.dataset.i}"]`).value.trim() }));
      ctx.fillStyle = IVORY; ctx.fillRect(0, 0, 1080, 1350);
      ctx.textAlign = "center"; ctx.fillStyle = ACCENT; ctx.font = `italic 400 30px "Cormorant Garamond", serif`; ctx.fillText("RATES", 540, 120);
      ctx.fillStyle = INK; ctx.font = `400 64px ${SERIF}`; ctx.fillText($("#pT").value, 540, 205);
      ctx.font = `500 30px ${SANS}`; ctx.fillStyle = ACCENT; ctx.fillText(S.name, 540, 255);
      ctx.fillStyle = "rgba(33,28,25,.2)"; ctx.fillRect(140, 300, 800, 2);
      const room = 1350 - 330 - 200, rowH = Math.min(118, room / Math.max(items.length, 1)), big = Math.min(40, rowH * 0.36);
      items.forEach((p, i) => {
        const y = 330 + rowH * i + rowH * 0.5;
        ctx.textAlign = "left"; ctx.fillStyle = INK; ctx.font = `500 ${big}px ${SANS}`; ctx.fillText(p.name, 140, y);
        const pr = p.price || "상담 후 안내";
        ctx.textAlign = "right"; ctx.font = `600 ${big}px ${SANS}`; ctx.fillStyle = p.price ? INK : ACCENT; ctx.fillText(pr, 940, y);
        const nw = (ctx.font = `500 ${big}px ${SANS}`, ctx.measureText(p.name).width), pw = (ctx.font = `600 ${big}px ${SANS}`, ctx.measureText(pr).width);
        ctx.fillStyle = "rgba(33,28,25,.25)"; for (let x = 160 + nw; x < 920 - pw; x += 14) ctx.fillRect(x, y - 6, 4, 4);
        if (p.desc && rowH > 80) { ctx.textAlign = "left"; ctx.fillStyle = "#6B6158"; ctx.font = `400 ${big * 0.62}px ${SANS}`; ctx.fillText(wrap(ctx, p.desc, 780, 1)[0], 140, y + big * 1.05); }
      });
      ctx.textAlign = "center"; ctx.fillStyle = INK; ctx.font = `500 32px ${SANS}`; ctx.fillText(S.phone ? `예약 · 문의 ${S.phone}` : S.name, 540, 1225);
      ctx.fillStyle = "#6B6158"; ctx.font = `400 26px ${SANS}`; ctx.fillText(S.address, 540, 1272);
    }
    app.querySelector(".card").oninput = draw; draw();
    outBtns($("#pO"), async () => [fileOf(await toBlob(cv), `${S.name}_요금표_${today()}.jpg`)], `<button class="btn" type="button" id="pP">A4 인쇄</button>`);
    $("#pP").onclick = () => {
      const w = window.open(""); if (!w) return toast("팝업이 막혔습니다. 「저장」 후 인쇄해 주세요.");
      // 인쇄 창 — 작업실 보안 정책상 창 안의 인라인 스크립트(onload)는 막히므로 여기서 인쇄를 부름
      w.document.write(`<title>요금표</title><style>@page{size:A4;margin:12mm}body{margin:0;display:grid;place-items:center}img{max-width:100%;max-height:270mm}</style><img src="${cv.toDataURL("image/jpeg", 0.95)}">`);
      w.document.close();
      const im = w.document.querySelector("img"), go = () => { w.focus(); w.print(); };
      im.complete ? go() : (im.onload = go);
    };
  }

  // ── A6 단체 견적 ─────────────────────────────────────
  async function quote() {
    const S = await site();
    app.innerHTML = head("A6", "모임 견적", "박 수 · 인원 수량만 넣으면 합계와 카톡으로 보낼 견적 문구가 나옵니다. 단가는 이번 견적에서만 바꿀 수 있습니다.") + `
      <section class="card"><div class="row"><div><label class="f">손님 · 모임</label><input type="text" id="qN" placeholder="예: ○○ 가족 · ○○ 동창회"></div>
        <div><label class="f">행사</label><input type="text" id="qE" placeholder="예: 칠순 가족 모임"></div><div><label class="f">입실 날</label><input type="date" id="qD"></div></div>
        <table class="qt"><thead><tr><th>항목</th><th>단가</th><th>수량</th><th>금액</th></tr></thead><tbody>
        ${S.products.map((p, i) => `<tr data-r="${i}"><td>${esc(p.name)}</td><td><input type="number" inputmode="numeric" min="0" step="100" class="u" value="${num(p.price) || ""}" placeholder="단가"></td><td><input type="number" inputmode="numeric" min="0" class="q" placeholder="0"></td><td class="a">-</td></tr>`).join("")}
        <tr><td>기타 추가 비용</td><td colspan="2"><input type="number" inputmode="numeric" min="0" step="100" id="qX" placeholder="0"></td><td class="a" id="qXa">-</td></tr>
        <tr><td>할인</td><td colspan="2"><input type="number" inputmode="numeric" min="0" step="100" id="qS" placeholder="0"></td><td class="a" id="qSa">-</td></tr>
        </tbody><tfoot><tr><th colspan="3">합계</th><th id="qTot">0원</th></tr></tfoot></table>
        <label class="f">견적 문구 (고쳐서 보내셔도 됩니다)</label><textarea id="qM" style="min-height:220px"></textarea>
        <div class="btns"><button class="btn main" type="button" id="qCp">문구 복사</button><button class="btn" type="button" id="qImg">이미지로 저장</button></div></section>`;
    let lines = [], total = 0;
    function calc() {
      lines = []; total = 0;
      $$("[data-r]").forEach((tr) => {
        const p = S.products[+tr.dataset.r], u = +tr.querySelector(".u").value || 0, q = +tr.querySelector(".q").value || 0, a = u * q;
        tr.querySelector(".a").textContent = q ? won(a) : "-";
        if (q) { lines.push(`${p.name} ${won(u)} × ${q} = ${won(a)}`); total += a; }
      });
      const x = +$("#qX").value || 0, s = +$("#qS").value || 0;
      $("#qXa").textContent = x ? won(x) : "-"; $("#qSa").textContent = s ? "-" + won(s) : "-";
      if (x) lines.push(`기타 추가 비용 ${won(x)}`); if (s) lines.push(`할인 -${won(s)}`);
      total += x - s; $("#qTot").textContent = won(total);
      const d = $("#qD").value ? (([, m, dd]) => `${+m}월 ${+dd}일`)($("#qD").value.split("-")) : "";
      const opt = (v, t) => (v ? t : null);  // 빈 칸은 줄째로 뺌
      $("#qM").value = [`[${S.name} 견적]`, opt($("#qN").value, `손님: ${$("#qN").value}`), opt($("#qE").value, `행사: ${$("#qE").value}`), opt(d, `입실: ${d}`), "",
        ...lines.map((l) => "· " + l), "", `합계 ${won(total)}`, "",
        `※ 구성과 금액은 상담 후 확정됩니다. 예약 가능 여부는 날짜 확인 후 안내드립니다.`, S.phone ? `문의 ${S.phone}` : null].filter((l) => l !== null).join("\n");
    }
    app.querySelector(".card").addEventListener("input", (e) => { if (e.target.id !== "qM") calc(); });
    calc();
    $("#qCp").onclick = async () => { try { await navigator.clipboard.writeText($("#qM").value); toast("복사했습니다. 카톡에 붙여넣으세요."); } catch (_) { prompt("길게 눌러 복사하세요.", $("#qM").value); } };
    $("#qImg").onclick = async () => {
      if (!lines.length) return toast("수량을 먼저 넣어 주세요.");
      await fonts();
      const text = $("#qM").value.split("\n"), cv = document.createElement("canvas"), W = 1080, H = Math.max(1080, 260 + text.length * 54 + 120);
      cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
      ctx.fillStyle = IVORY; ctx.fillRect(0, 0, W, H); ctx.fillStyle = ACCENT; ctx.fillRect(0, 0, W, 14);
      ctx.fillStyle = INK; ctx.font = `400 56px ${SERIF}`; ctx.fillText("견적서", 90, 150);
      ctx.font = `500 30px ${SANS}`; ctx.fillStyle = ACCENT; ctx.fillText(S.name, 90, 200);
      text.slice(1).forEach((l, i) => { ctx.fillStyle = /^합계/.test(l) ? INK : "#3b332e"; ctx.font = /^합계/.test(l) ? `700 40px ${SANS}` : `400 32px ${SANS}`; ctx.fillText(l, 90, 280 + i * 54); });
      download(fileOf(await toBlob(cv), `${S.name}_견적_${today()}.jpg`), `${S.name}_견적_${today()}.jpg`);
    };
  }

  // ── A7 정보 복사판 ────────────────────────────────────
  async function info() {
    const S = await site(), rows = S.shop_rows;
    const home = S.homepage || S.base;
    const first = (s) => String(s || "").split(",")[0].trim();
    const blocks = [
      ["네이버 플레이스 · 상세 설명", `${S.tagline}.\n\n${S.signature}\n\n공간: ${S.menu}\n\n${S.rules}.\n\n${S.directions}.\n\n예약 · 문의: ${S.booking}\n홈페이지: ${home}`, 0],
      ["카카오맵 · 매장 소개", `${S.tagline}. ${S.signature} ${S.rules}. 예약 · 문의 ${S.phone}`, 0],
      ["구글 비즈니스 프로필 · 설명", `${S.tagline}. ${S.signature} 공간: ${S.menu}. ${S.rules}. ${S.directions}.`, 750],
      ["인스타그램 · 프로필 소개", `${S.tagline}\n${first(S.rules)}\n📍 ${S.region}\n☎ ${S.phone}`, 150],
      ["당근 비즈프로필 · 소개", `${S.region} ${S.name}입니다. ${S.tagline}.\n${S.signature}\n${S.rules}.\n문의 ${S.phone}`, 0],
    ];
    app.innerHTML = head("A7", "정보 복사판", "모든 플랫폼에 같은 정보를 넣어야 검색에서 같은 가게로 묶입니다. 칸마다 「복사」를 눌러 각 앱의 같은 칸에 붙여넣으세요.") + `
      <section class="card"><h2>기본 정보 — 어디서나 똑같이</h2>${rows.map(([k, val]) => `<div class="item head"><span><span class="muted small">${esc(k)}</span><br>${val ? esc(val) : `<span class="warn small">비어 있음 — 「홈페이지」 칸에서 채워 주세요</span>`}</span>${val ? `<button class="btn sm" type="button" data-copy="${esc(val)}">복사</button>` : ""}</div>`).join("")}
        <div class="item head"><span><span class="muted small">홈페이지 주소</span><br>${esc(home)}</span><button class="btn sm" type="button" data-copy="${esc(home)}">복사</button></div></section>
      ${blocks.map(([t, txt, lim]) => `<section class="card"><h2>${esc(t)}</h2><div class="out">${esc(txt)}</div>
        <p class="small ${lim && txt.length > lim ? "warn" : "muted"}" style="margin-top:6px">${txt.length}자${lim ? ` / 최대 ${lim}자${txt.length > lim ? " — 넘칩니다. 붙여넣은 뒤 줄여 주세요" : ""}` : ""}</p>
        <div class="btns"><button class="btn sm" type="button" data-copy="${esc(txt)}">복사</button></div></section>`).join("")}
      <p class="small muted">문장을 더 매끄럽게 다듬고 싶으면 「AI 도구 › 플랫폼 정보」에서 AI가 플랫폼마다 따로 써 드립니다.</p>`;
  }

  // ── A3 사진 다듬기 ───────────────────────────────────
  async function photo() {
    const S = await site();
    app.innerHTML = head("A3", "사진 다듬기", "여러 장을 한 번에 같은 모양으로 맞춥니다. 원본 사진은 바뀌지 않습니다.") + `
      <section class="card"><label class="btn main full" style="cursor:pointer">사진 고르기 (여러 장)<input type="file" id="fF" accept="image/*" multiple hidden></label>
        <label class="f">모양</label><div class="seg" id="fR">${[["원본", 0], ["정사각 1:1", 1], ["인스타 4:5", 0.8], ["세로 9:16", 9 / 16], ["가로 16:9", 16 / 9]].map(([t, r], i) => `<button type="button" data-r="${r}" class="${i === 2 ? "on" : ""}">${t}</button>`).join("")}</div>
        <label class="f">크기 (긴 쪽)</label><div class="seg" id="fS">${[1080, 1600, 2048].map((n, i) => `<button type="button" data-s="${n}" class="${i === 0 ? "on" : ""}">${n}px${n === 1080 ? " · SNS" : n === 1600 ? " · 홈페이지" : " · 크게"}</button>`).join("")}</div>
        <label class="f">밝기 <span id="fBv">1.06</span></label><input type="range" id="fB" min="0.8" max="1.4" step="0.02" value="1.06">
        <label class="check"><input type="checkbox" id="fW" checked> 오른쪽 아래에 「${esc(S.name)}」 작게 넣기</label>
        <div class="thumbs" id="fP"></div><div id="fO"></div></section>`;
    let files = [], outs = [];
    const segVal = (id, k) => +app.querySelector(`#${id} .on`).dataset[k];
    app.querySelectorAll(".seg").forEach((g) => g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); run(); });
    $("#fB").oninput = () => { $("#fBv").textContent = $("#fB").value; run(); };
    $("#fW").onchange = run;
    $("#fF").onchange = (e) => { files = [...e.target.files]; run(); };
    let tk = 0;
    async function run() {
      if (!files.length) return;
      const my = ++tk; await fonts();
      const ratio = segVal("fR", "r"), long = segVal("fS", "s"), b = +$("#fB").value, mark = $("#fW").checked;
      outs = [];
      for (const f of files) {
        const url = URL.createObjectURL(f), im = await loadImg(url); URL.revokeObjectURL(url);
        if (my !== tk) return;
        const r = ratio || im.naturalWidth / im.naturalHeight, W = r >= 1 ? long : Math.round(long * r), H = r >= 1 ? Math.round(long / r) : long;
        const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
        ctx.filter = FILTER(b); cover(ctx, im, im.naturalWidth, im.naturalHeight, W, H); ctx.filter = "none";
        if (mark) { const fs = Math.round(Math.min(W, H) * 0.032); ctx.font = `600 ${fs}px ${SANS}`; ctx.textAlign = "right"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = fs * 0.4; ctx.fillText(S.name, W - fs, H - fs); ctx.shadowBlur = 0; }
        outs.push({ cv, name: f.name.replace(/\.[^.]+$/, "") + "_다듬음.jpg" });
      }
      $("#fP").innerHTML = ""; outs.forEach((o) => { o.cv.className = "pv sm"; $("#fP").appendChild(o.cv); });
      outBtns($("#fO"), () => Promise.all(outs.map(async (o) => fileOf(await toBlob(o.cv, "image/jpeg", 0.9), o.name))));
    }
  }

  // ── A2 썸네일 ───────────────────────────────────────
  async function thumb() {
    const S = await site();
    app.innerHTML = head("A2", "썸네일", "영상에서 장면을 고르거나 사진을 넣고, 글씨를 얹습니다. 첫눈에 무슨 영상인지 보이게 짧게 쓰세요.") + `
      <section class="card"><label class="btn main full" style="cursor:pointer">영상이나 사진 고르기<input type="file" id="tF" accept="video/*,image/*" hidden></label>
        <div class="stick"><canvas id="tC" class="pv"></canvas></div>
        <div id="tV" hidden><label class="f">장면 고르기 (밀어서)</label><input type="range" id="tR" min="0" max="1" step="0.01" value="0.3"><video id="tVid" muted playsinline preload="auto" hidden></video></div>
        <label class="f">모양</label><div class="seg" id="tS">${[["유튜브 가로", "1280x720"], ["쇼츠 · 릴스 세로", "1080x1920"], ["정사각", "1080x1080"]].map(([t, s], i) => `<button type="button" data-s="${s}" class="${i === 0 ? "on" : ""}">${t}</button>`).join("")}</div>
        <div class="btns">${aiBtn("tAi", "AI로 장면 · 큰 글씨 고르기")}</div><div id="tAiOut"></div>
        <label class="f">큰 글씨 (줄을 나눌 곳에서 엔터 · 두 줄까지)</label><textarea id="tT" style="min-height:76px" placeholder="예: 회사 송년회 답례품\n100개 포장하는 날"></textarea>
        <label class="f">큰 글씨 크기 <span id="tZv">100</span>%</label><input type="range" id="tZ" min="60" max="160" step="5" value="100">
        <label class="f">작은 글씨</label><input type="text" id="tU" value="${esc(S.name)}">
        <label class="f">글씨 모양</label><div class="seg" id="tK">${[["아래 띠", "band"], ["가운데 크게", "center"], ["왼쪽 위 라벨", "label"]].map(([t, k], i) => `<button type="button" data-k="${k}" class="${i === 0 ? "on" : ""}">${t}</button>`).join("")}</div>
        <div id="tO"></div></section>`;
    let src = null, sw = 0, sh = 0;
    const vid = $("#tVid"), cv = $("#tC"), ctx = cv.getContext("2d");
    const seg = (id, k) => app.querySelector(`#${id} .on`).dataset[k];
    app.querySelectorAll(".seg").forEach((g) => g.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); draw(); });
    $("#tT").oninput = draw; $("#tU").oninput = draw; $("#tZ").oninput = () => { $("#tZv").textContent = $("#tZ").value; draw(); };
    $("#tF").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f);
      if (f.type.startsWith("video")) {
        vid.src = url; await new Promise((r) => vid.onloadedmetadata = r);
        $("#tV").hidden = false; src = vid; sw = vid.videoWidth; sh = vid.videoHeight; await seek();
      } else { const im = await loadImg(url); $("#tV").hidden = true; src = im; sw = im.naturalWidth; sh = im.naturalHeight; draw(); }
    };
    async function seek() { vid.currentTime = vid.duration * +$("#tR").value; await new Promise((r) => vid.onseeked = r); draw(); }
    $("#tR").oninput = seek;
    // AI: 영상이면 고르게 8장면을 작게 뽑아 보내 가장 좋은 장면 + 큰 글씨 3안을 받음
    $("#tAi").onclick = async () => {
      if (!src) return toast("영상이나 사진을 먼저 골라 주세요.");
      if (!(await needKey())) return;
      const b = $("#tAi"); b.disabled = true; b.textContent = "고르는 중…";
      try {
        const frames = [], small = document.createElement("canvas"), sctx = small.getContext("2d"), k = 480 / Math.max(sw, sh);
        small.width = Math.round(sw * k); small.height = Math.round(sh * k);
        const n = src === vid ? 8 : 1;
        for (let i = 0; i < n; i++) {
          if (src === vid) { vid.currentTime = vid.duration * (i + 0.5) / n; await new Promise((r) => vid.onseeked = r); }
          sctx.drawImage(src, 0, 0, small.width, small.height); frames.push(jpgB64(small));
        }
        const r = await api("tool/thumb", { frames, topic: $("#tT").value.trim() });
        if (src === vid) { $("#tR").value = (r.best + 0.5) / n; await seek(); }
        $("#tAiOut").innerHTML = `<p class="small muted" style="margin-top:8px">${src === vid ? `${r.best + 1}번째 장면을 골랐습니다. ` : ""}${esc(r.why)} — 큰 글씨를 눌러 넣으세요.</p>
          <div class="seg">${r.titles.map((t) => `<button type="button" data-t="${esc(t)}">${esc(t.replace(/\n/g, " / "))}</button>`).join("")}</div>`;
        $("#tAiOut").onclick = (e) => { const x = e.target.closest("[data-t]"); if (x) { $("#tT").value = x.dataset.t; draw(); } };
        if (r.titles[0]) { $("#tT").value = r.titles[0]; } draw();
      } catch (er) { toast(er.message); } finally { b.disabled = false; b.textContent = "✦ AI로 장면 · 큰 글씨 고르기"; }
    };
    async function draw() {
      await fonts();
      const [W, H] = seg("tS", "s").split("x").map(Number), kind = seg("tK", "k"); cv.width = W; cv.height = H;
      ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);
      if (src) { ctx.filter = FILTER(1.06); cover(ctx, src, sw, sh, W, H); ctx.filter = "none"; }
      const title = $("#tT").value.trim(), sub = $("#tU").value.trim(), U = Math.min(W, H), Z = +$("#tZ").value / 100;
      if (kind === "band") {
        const g = ctx.createLinearGradient(0, H * 0.45, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.78)"); ctx.fillStyle = g; ctx.fillRect(0, H * 0.45, W, H * 0.55);
        ctx.font = `700 ${U * 0.1 * Z}px ${SANS}`; const L = wrap(ctx, title, W * 0.88, 2, true);
        ctx.fillStyle = "#fff"; ctx.textAlign = "left"; L.forEach((l, i) => ctx.fillText(l, W * 0.06, H - U * 0.14 - (L.length - 1 - i) * U * 0.12 * Z));
        ctx.fillStyle = "#F0D9C4"; ctx.font = `600 ${U * 0.045}px ${SANS}`; ctx.fillText(sub, W * 0.06, H - U * 0.06);
      } else if (kind === "center") {
        ctx.fillStyle = "rgba(0,0,0,.42)"; ctx.fillRect(0, 0, W, H);
        ctx.font = `800 ${U * 0.12 * Z}px ${SANS}`; const L = wrap(ctx, title, W * 0.86, 2, true), lh = U * 0.145 * Z;
        ctx.textAlign = "center"; ctx.lineJoin = "round"; ctx.lineWidth = U * 0.018 * Z; ctx.strokeStyle = "rgba(0,0,0,.6)";
        L.forEach((l, i) => { const y = H / 2 + (i - (L.length - 1) / 2) * lh; ctx.strokeText(l, W / 2, y); ctx.fillStyle = i === 0 ? "#fff" : "#F6C98B"; ctx.fillText(l, W / 2, y); });
        ctx.fillStyle = "#fff"; ctx.font = `600 ${U * 0.045}px ${SANS}`; ctx.fillText(sub, W / 2, H / 2 + (L.length / 2) * lh + U * 0.06);
      } else {
        // 큰 글씨가 비어 있으면 글자 없는 색 사각형(기둥)이 남지 않게 건너뛰고, 작은 글씨만 맨 위에 둔다
        ctx.font = `700 ${U * 0.085 * Z}px ${SANS}`; const L = wrap(ctx, title, W * 0.7, 2, true).filter(Boolean), lh = U * 0.105 * Z, pad = U * 0.04;
        const top = L.length ? U * 0.06 + lh * L.length + pad : U * 0.06;
        if (L.length) {
          const bw = Math.max(...L.map((l) => ctx.measureText(l).width), 10) + pad * 2;
          ctx.fillStyle = ACCENT; ctx.fillRect(U * 0.05, U * 0.06, bw, lh * L.length + pad);
          ctx.fillStyle = "#fff"; ctx.textAlign = "left"; L.forEach((l, i) => ctx.fillText(l, U * 0.05 + pad, U * 0.06 + pad * 0.4 + lh * (i + 0.8)));
        }
        ctx.font = `600 ${U * 0.04}px ${SANS}`; ctx.fillStyle = INK; ctx.fillRect(U * 0.05, top, ctx.measureText(sub).width + pad * 2, U * 0.075);
        ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(sub, U * 0.05 + pad, top + U * 0.052);
      }
    }
    draw();
    outBtns($("#tO"), async () => [fileOf(await toBlob(cv), `${S.name}_썸네일_${today()}.jpg`)]);
  }

  // ── A1 영상 자동 편집 ─────────────────────────────────
  // 폰 브라우저가 영상을 캔버스에 다시 그리면서 실시간으로 녹화한다(1분 영상 → 약 1분). 서버 · 설치 없음.
  const pickMime = () => ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  // 말 없는 구간 찾기: 50ms마다 소리 크기를 재서, 조용한 구간이 0.6초 넘으면 자른다
  const decodedCache = new Map();  // 같은 영상 소리는 한 번만 풀기(말 없는 구간 · AI 자막이 같이 씀)
  function decoded(file) {
    if (file.size > 400e6) return Promise.reject(new Error("영상이 너무 커서(400MB 넘음) 소리를 분석하지 못했습니다. 짧게 나눠 찍어 주세요."));
    if (!decodedCache.has(file)) decodedCache.set(file, (async () => {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      try { return await ac.decodeAudioData(await file.arrayBuffer()); } catch (_) { decodedCache.delete(file); throw new Error("이 영상의 소리를 읽지 못했습니다."); } finally { ac.close(); }
    })());
    return decodedCache.get(file);
  }
  // 장면 소리만 16kHz 한 채널 WAV로(1분 ≈ 1.9MB) — AI 자막용
  async function segWav(s) {
    const buf = await decoded(s.file), len = Math.ceil((s.b - s.a) * 16000), oc = new OfflineAudioContext(1, len, 16000);
    const src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start(0, s.a, s.b - s.a);
    const pcm = (await oc.startRendering()).getChannelData(0), out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const w = (o, t) => [...t].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); out.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE"); w(12, "fmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, 16000, true); out.setUint32(28, 32000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, "data"); out.setUint32(40, pcm.length * 2, true);
    pcm.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
    return toB64(new Uint8Array(out.buffer));
  }
  const cueText = (cues) => cues.map((c) => `${c.start.toFixed(1)}-${c.end.toFixed(1)} | ${c.text}`).join("\n");
  const parseCues = (t) => t.split("\n").map((l) => l.match(/^\s*([\d.]+)\s*-\s*([\d.]+)\s*\|\s*(.+)$/)).filter(Boolean).map(([, a, b, x]) => ({ start: +a, end: +b, text: x.trim() }));
  async function speechParts(file, from, to) {
    const buf = await decoded(file);
    const d = buf.getChannelData(0), sr = buf.sampleRate, win = Math.round(sr * 0.05), rms = [];
    for (let i = Math.floor(from * sr); i + win < Math.min(d.length, to * sr); i += win) { let s = 0; for (let j = i; j < i + win; j++) s += d[j] * d[j]; rms.push(Math.sqrt(s / win)); }
    if (rms.length < 10) return [[from, to]];
    const sorted = [...rms].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.2)], top = sorted[Math.floor(sorted.length * 0.95)];
    if (top < 0.01 || top < floor * 2) return null;  // 처음부터 끝까지 비슷한 소리 → 자를 곳 없음
    const th = floor + (top - floor) * 0.22, parts = [];
    let st = -1, quiet = 0;
    rms.forEach((v, i) => {
      if (v > th) { if (st < 0) st = i; quiet = 0; } else if (st >= 0 && ++quiet > 12) { parts.push([st, i - quiet]); st = -1; quiet = 0; }
    });
    if (st >= 0) parts.push([st, rms.length - 1]);
    return parts.map(([a, b]) => [Math.max(from, from + a * 0.05 - 0.15), Math.min(to, from + (b + 1) * 0.05 + 0.15)]).filter(([a, b]) => b - a >= 0.4);
  }
  async function video() {
    const S = await site(), mime = pickMime();
    if (!mime || !HTMLCanvasElement.prototype.captureStream) {
      app.innerHTML = head("A1", "영상 자동 편집", "") + `<p class="notice">이 브라우저는 영상 만들기를 지원하지 않습니다. 휴대폰의 크롬(안드로이드)이나 사파리(아이폰)를 최신으로 업데이트한 뒤 열어 주세요.</p>`; return;
    }
    app.innerHTML = head("A1", "영상 자동 편집", "찍은 영상을 넣으면 세로 쇼츠로 맞추고, 밝기 · 자막 · 상호 · 음악을 얹어 한 편으로 만듭니다. 영상은 이 폰 안에서만 만들어지고 어디에도 올라가지 않습니다.") + `
      <section class="card"><h2>1. 영상 넣기</h2><label class="btn main full" style="cursor:pointer">영상 고르기 (여러 개면 찍은 순서대로)<input type="file" id="vF" accept="video/*" multiple hidden></label>
        <video id="vPv" class="pvv" playsinline controls hidden></video>
        <div id="vL"></div><p class="small muted" id="vSum"></p>
        <div class="btns"><button class="btn" type="button" id="vFit">60초로 맞추기</button>${aiBtn("vSubAll", "모든 장면 AI 자막")}</div></section>
      <section class="card"><h2>2. 꾸미기</h2>
        <label class="f">화면 모양</label><div class="seg" id="vS">${[["세로 쇼츠 · 릴스", "1080x1920"], ["정사각", "1080x1080"], ["가로 유튜브", "1920x1080"]].map(([t, s], i) => `<button type="button" data-s="${s}" class="${i === 0 ? "on" : ""}">${t}</button>`).join("")}</div>
        <label class="check"><input type="checkbox" id="vA" checked> 밝기 · 색 자동 보정</label>
        <label class="f">위쪽 제목 (영상 내내 · 비우면 없음)</label><input type="text" id="vT" maxlength="30" placeholder="예: 단체답례품 100개 포장하는 날">
        <label class="check"><input type="checkbox" id="vN" checked> 아래에 「${esc(S.name)}」 넣기</label>
        <label class="f">배경 음악 (휴대폰에 있는 음악 파일 · 저작권 없는 음악만)</label><input type="file" id="vM" accept="audio/*">
        <div class="row"><div><label class="f">원래 소리 <span id="vOv">100</span>%</label><input type="range" id="vO" min="0" max="100" value="100"></div>
          <div><label class="f">음악 <span id="vMv">25</span>%</label><input type="range" id="vMV" min="0" max="100" value="25"></div></div>
        <p class="small muted">무료 음악은 유튜브 스튜디오 › 오디오 보관함에서 내려받을 수 있습니다.</p></section>
      <section class="card"><h2>3. 만들기</h2><p class="small muted">영상 길이만큼 걸립니다(1분 영상 → 약 1분). 그동안 화면을 끄거나 다른 앱으로 넘어가지 마세요.</p>
        <canvas id="vC" class="pv" hidden></canvas><div class="bar-p" hidden><i id="vBar"></i></div>
        <div class="btns"><button class="btn main full" type="button" id="vGo">영상 만들기</button></div><div id="vRes"></div></section>`;
    let segs = [];  // { file, url, dur, a, b, cap }
    const pv = $("#vPv"), total = () => segs.reduce((s, x) => s + (x.b - x.a), 0);
    const t1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
    function list() {
      $("#vL").innerHTML = segs.map((s, i) => `<div class="vseg" data-i="${i}"><div class="item head"><b>${i + 1}. ${esc(s.file.name.slice(0, 24))}</b><span class="small muted">${t1(s.b - s.a)}초</span></div>
        <div class="row"><div><label class="f">시작(초)</label><input type="number" step="0.1" min="0" class="a" value="${t1(s.a)}"></div><div><label class="f">끝(초)</label><input type="number" step="0.1" min="0" class="b" value="${t1(s.b)}"></div></div>
        ${s.cues ? `<label class="f">AI 자막 — 「시작-끝 | 글」 한 줄씩, 틀린 글자는 고쳐 주세요</label><textarea class="cues" style="min-height:96px">${esc(cueText(s.cues))}</textarea>`
          : `<label class="f">이 장면 자막 (비우면 없음)</label><input type="text" class="cap" maxlength="40" value="${esc(s.cap)}" placeholder="예: 피스타치오 페이스트도 직접 만듭니다">`}
        <div class="btns"><button class="btn sm ai" type="button" data-v="sub">✦ AI 자막</button><button class="btn sm" type="button" data-v="see">보기</button><button class="btn sm" type="button" data-v="in">지금 위치를 시작으로</button><button class="btn sm" type="button" data-v="out">지금 위치를 끝으로</button>
        <button class="btn sm" type="button" data-v="talk">말 없는 구간 자르기</button><button class="btn sm" type="button" data-v="up">위로</button><button class="btn sm" type="button" data-v="del">빼기</button></div></div>`).join("");
      $("#vSum").textContent = segs.length ? `모두 ${segs.length}장면 · ${t1(total())}초${total() > 60 ? " — 쇼츠 · 릴스는 짧을수록 끝까지 봅니다. 「60초로 맞추기」를 눌러 보세요." : ""}` : "";
    }
    $("#vF").onchange = async (e) => {
      for (const f of e.target.files) {
        const url = URL.createObjectURL(f), v = document.createElement("video"); v.preload = "metadata"; v.src = url;
        await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error(`${f.name}을 열지 못했습니다.`)); }).catch((er) => toast(er.message));
        if (v.duration) segs.push({ file: f, url, dur: v.duration, a: 0, b: v.duration, cap: "" });
      }
      e.target.value = ""; list();
    };
    $("#vL").addEventListener("input", (e) => {
      const box = e.target.closest(".vseg"); if (!box) return; const s = segs[+box.dataset.i];
      if (e.target.classList.contains("cap")) s.cap = e.target.value;
      else if (e.target.classList.contains("cues")) s.cues = parseCues(e.target.value);
      else { s.a = Math.max(0, Math.min(+box.querySelector(".a").value || 0, s.dur)); s.b = Math.max(s.a + 0.3, Math.min(+box.querySelector(".b").value || s.dur, s.dur)); box.querySelector(".small").textContent = t1(s.b - s.a) + "초"; $("#vSum").textContent = `모두 ${segs.length}장면 · ${t1(total())}초`; }
    });
    $("#vL").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-v]"); if (!b) return; const i = +b.closest(".vseg").dataset.i, s = segs[i], act = b.dataset.v;
      if (act === "see") { pv.hidden = false; if (pv.src !== s.url) pv.src = s.url; pv.currentTime = s.a; pv.dataset.i = i; pv.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
      if (act === "in" || act === "out") {
        if (+pv.dataset.i !== i || pv.hidden) return toast("먼저 「보기」를 누르고, 원하는 곳에서 멈춘 뒤 눌러 주세요.");
        if (act === "in") s.a = Math.min(pv.currentTime, s.b - 0.3); else s.b = Math.max(pv.currentTime, s.a + 0.3);
      }
      if (act === "sub") {
        if (!(await needKey())) return;
        if (s.b - s.a > 120) return toast("2분이 넘는 장면은 시작 · 끝을 줄인 뒤 눌러 주세요.");
        b.disabled = true; b.textContent = "받아쓰는 중…";
        try { const r = await api("tool/subtitle", { audio: await segWav(s), dur: s.b - s.a }); s.cues = r.cues; toast(r.cues.length ? `자막 ${r.cues.length}줄을 넣었습니다. 틀린 글자는 고쳐 주세요.` : "말소리를 찾지 못했습니다."); if (!r.cues.length) delete s.cues; }
        catch (er) { toast(er.message); }
      }
      if (act === "talk") {
        b.disabled = true; b.textContent = "소리 분석 중…";
        try {
          const parts = await speechParts(s.file, s.a, s.b);
          if (!parts) toast("말소리와 배경 소리 차이가 작아서 자를 곳을 못 찾았습니다.");
          else if (!parts.length || parts.reduce((x, [p, q]) => x + q - p, 0) < (s.b - s.a) * 0.2) toast("거의 다 잘려 나가서 적용하지 않았습니다. 시작 · 끝을 직접 정해 주세요.");
          else { segs.splice(i, 1, ...parts.map(([p, q], k) => ({ ...s, a: p, b: q, cap: k === 0 ? s.cap : "", cues: undefined }))); toast(`${parts.length}조각으로 나눴습니다. 말 없는 곳 ${t1(s.b - s.a - parts.reduce((x, [p, q]) => x + q - p, 0))}초를 뺐습니다.`); }
        } catch (er) { toast(er.message); }
      }
      if (act === "up" && i > 0) [segs[i - 1], segs[i]] = [segs[i], segs[i - 1]];
      if (act === "del") segs.splice(i, 1);
      list();
    });
    // 60초로 맞추기: 장면마다 같은 비율로 뒤쪽을 줄임
    $("#vFit").onclick = () => { const t = total(); if (t <= 60) return toast("이미 60초 안입니다."); const k = 59.5 / t; segs.forEach((s) => { s.b = s.a + (s.b - s.a) * k; }); list(); toast("장면마다 뒤쪽을 조금씩 줄여 60초로 맞췄습니다."); };
    $("#vSubAll").onclick = async () => {
      if (!segs.length) return toast("영상을 먼저 넣어 주세요.");
      if (!(await needKey())) return;
      const b = $("#vSubAll"); b.disabled = true;
      try {
        for (const [i, s] of segs.entries()) {
          if (s.b - s.a > 120) continue;
          b.textContent = `받아쓰는 중… ${i + 1}/${segs.length}`;
          const r = await api("tool/subtitle", { audio: await segWav(s), dur: s.b - s.a });
          if (r.cues.length) s.cues = r.cues;
        }
        list(); toast("자막을 넣었습니다. 장면마다 틀린 글자를 확인해 주세요.");
      } catch (er) { toast(er.message); } finally { b.disabled = false; b.textContent = "✦ 모든 장면 AI 자막"; }
    };
    $("#vO").oninput = () => { $("#vOv").textContent = $("#vO").value; }; $("#vMV").oninput = () => { $("#vMv").textContent = $("#vMV").value; };
    app.querySelectorAll(".seg").forEach((g) => g.onclick = (e) => { const b = e.target.closest("button"); if (b) g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); });

    $("#vGo").onclick = async () => {
      if (!segs.length) return toast("영상을 먼저 넣어 주세요.");
      const go = $("#vGo"); go.disabled = true; go.textContent = "만드는 중… 화면을 켜 두세요";
      // 만드는 동안 화면이 꺼지지 않게, 다른 앱으로 넘어가면 표시(그 사이 화면이 멈춰 녹화됨)
      const lock = await navigator.wakeLock?.request("screen").catch(() => null);
      let left = false; const onHide = () => { if (document.hidden) left = true; };
      document.addEventListener("visibilitychange", onHide);
      try { const blob = await render(); showResult(blob); if (left) toast("만드는 중에 화면을 벗어나서 일부가 멈춰 보일 수 있습니다. 이상하면 다시 만들어 주세요."); }
      catch (er) { toast(er.message || "영상을 만들지 못했습니다."); }
      finally { go.disabled = false; go.textContent = "영상 만들기"; $(".bar-p").hidden = true; lock?.release(); document.removeEventListener("visibilitychange", onHide); }
    };

    async function render() {
      await fonts();
      const [W, H] = app.querySelector("#vS .on").dataset.s.split("x").map(Number), U = Math.min(W, H);
      const cv = $("#vC"); cv.width = W; cv.height = H; cv.hidden = false; $(".bar-p").hidden = false;
      const ctx = cv.getContext("2d"), auto = $("#vA").checked, title = $("#vT").value.trim(), shop = $("#vN").checked ? S.name : "";
      const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
      const dest = ac.createMediaStreamDestination();
      // 원본 영상은 화면에 작게 보이게 둠 — 화면 밖(DOM 밖) 영상은 브라우저가 그림 해독을 멈춰 첫 장면이 굳는 일이 있음
      const v = document.createElement("video"); v.playsInline = true; v.preload = "auto"; v.className = "src-mini";
      $(".bar-p").before(v);
      const vg = ac.createGain(); vg.gain.value = +$("#vO").value / 100; ac.createMediaElementSource(v).connect(vg).connect(dest);
      let music = null;
      if ($("#vM").files[0]) { music = new Audio(URL.createObjectURL($("#vM").files[0])); music.loop = true; const mg = ac.createGain(); mg.gain.value = +$("#vMV").value / 100; ac.createMediaElementSource(music).connect(mg).connect(dest); }
      const stream = cv.captureStream(30); stream.addTrack(dest.stream.getAudioTracks()[0]);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: W * H > 1.5e6 ? 8e6 : 5e6 }), chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      let cur = null, live = true, done = 0;
      const all = total();
      // 매 화면: 영상(꽉 차게) → 보정 → 제목 · 자막 · 상호
      (function frame() {
        if (!live) return;
        ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
        if (v.videoWidth) { ctx.filter = auto ? FILTER(1.06) : "none"; cover(ctx, v, v.videoWidth, v.videoHeight, W, H); ctx.filter = "none"; }
        ctx.textAlign = "center"; ctx.lineJoin = "round";
        if (title) {
          ctx.font = `800 ${U * 0.062}px ${SANS}`; const L = wrap(ctx, title, W * 0.88, 2, true), y0 = H * (H > W ? 0.13 : 0.12);
          ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(0, y0 - U * 0.075, W, L.length * U * 0.08 + U * 0.05);
          ctx.fillStyle = "#fff"; L.forEach((l, i) => ctx.fillText(l, W / 2, y0 + i * U * 0.08));
        }
        const t = cur ? v.currentTime - cur.a : 0, sub = !cur ? "" : cur.cues ? (cur.cues.find((c) => t >= c.start && t < c.end) || {}).text : cur.cap;
        if (sub) {
          ctx.font = `700 ${U * 0.056}px ${SANS}`; const L = wrap(ctx, sub, W * 0.86, 2, true), y0 = H * (H > W ? 0.76 : 0.82);
          ctx.lineWidth = U * 0.012; ctx.strokeStyle = "rgba(0,0,0,.85)"; ctx.fillStyle = "#fff";
          L.forEach((l, i) => { ctx.strokeText(l, W / 2, y0 + i * U * 0.072); ctx.fillText(l, W / 2, y0 + i * U * 0.072); });
        }
        if (shop) { ctx.font = `600 ${U * 0.034}px ${SANS}`; ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.shadowColor = "rgba(0,0,0,.5)"; ctx.shadowBlur = U * 0.012; ctx.fillText(shop, W / 2, H - U * 0.06); ctx.shadowBlur = 0; }
        if (cur) $("#vBar").style.width = Math.min(100, ((done + Math.max(0, v.currentTime - cur.a)) / all) * 100) + "%";
        requestAnimationFrame(frame);
      })();
      try {
        for (const s of segs) {
          cur = s;
          if (v.src !== s.url) { v.src = s.url; await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error("영상을 읽지 못했습니다.")); }); }
          v.currentTime = s.a; await new Promise((r) => { v.onseeked = r; });
          await new Promise((r) => requestAnimationFrame(r));
          if (rec.state === "inactive") rec.start(500); else rec.resume();
          if (music) music.play();
          await v.play();
          await new Promise((r) => { const t = () => (v.currentTime >= s.b - 0.03 || v.ended || v.paused ? r() : setTimeout(t, 25)); t(); });
          v.pause(); if (music) music.pause(); rec.pause(); done += s.b - s.a;
        }
        await new Promise((r) => { rec.onstop = r; rec.stop(); });
      } finally {
        live = false; ac.close(); stream.getTracks().forEach((t) => t.stop()); v.remove();
      }
      return new Blob(chunks, { type: mime.split(";")[0] });
    }
    function showResult(blob) {
      const ext = blob.type.includes("mp4") ? "mp4" : "webm", name = `${S.name}_영상_${today()}.${ext}`, url = URL.createObjectURL(blob);
      $("#vRes").innerHTML = `<video class="pvv" src="${url}" controls playsinline></video>
        <p class="small muted">${(blob.size / 1e6).toFixed(1)}MB · ${ext.toUpperCase()}${ext === "webm" ? " — 이 폰은 WEBM으로만 저장됩니다. 유튜브는 올라가지만 인스타는 안 될 수 있습니다. 크롬을 최신으로 업데이트해 주세요." : ""}</p>
        <p class="small muted">썸네일은 「만들기 › 썸네일」에서 이 영상을 넣고 장면을 고르면 됩니다.</p><div id="vOut"></div>
        <div class="btns">${aiBtn("vTxt", "AI로 올릴 글 만들기 (제목 · 설명 · 해시태그)")}</div><div id="vTxtOut"></div>`;
      outBtns($("#vOut"), async () => [fileOf(blob, name)]);
      $("#vTxt").onclick = async () => {
        if (!(await needKey())) return;
        const b = $("#vTxt"); b.disabled = true; b.textContent = "쓰는 중…";
        const script = segs.map((s) => (s.cues ? s.cues.map((c) => c.text).join(" ") : s.cap)).filter(Boolean).join("\n");
        try { uploadText($("#vTxtOut"), await api("tool/upload-text", { topic: $("#vT").value.trim(), script })); }
        catch (er) { toast(er.message); } finally { b.disabled = false; b.textContent = "✦ AI로 올릴 글 다시 만들기"; }
      };
      $("#vRes").scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  // ── AI 도구 ⑨ 올릴 글 ───────────────────────────────
  async function upload() {
    app.innerHTML = `<a class="back" href="#tools">‹ AI 도구</a><p class="en">07</p><h1>올릴 글</h1><p class="lead">영상 내용을 한 줄 적으면 유튜브 제목 · 설명, 인스타 캡션, 해시태그를 써 드립니다. 「만들기 › 영상 편집」에서 영상을 다 만든 뒤에도 같은 버튼이 있습니다.</p>${help("tool/upload")}
      <section class="card"><label class="f">영상 내용 한 줄</label><input type="text" id="uT" placeholder="예: 송년회 단체답례품 100개 포장하는 과정">
        <label class="f">영상 속 말 · 자막 (있으면)</label><textarea id="uS" placeholder="영상에서 한 말이나 자막을 붙여넣으세요"></textarea>
        <div class="btns">${aiBtn("uGo", "올릴 글 만들기")}</div><div id="uOut"></div></section>`;
    $("#uGo").onclick = async () => {
      if (!(await needKey())) return;
      const b = $("#uGo"); b.disabled = true; b.textContent = "쓰는 중…";
      try { uploadText($("#uOut"), await api("tool/upload-text", { topic: $("#uT").value.trim(), script: $("#uS").value.trim() })); }
      catch (er) { toast(er.message); } finally { b.disabled = false; b.textContent = "✦ 다시 만들기"; }
    };
  }

  // ── AI 도구 ⑩ 소식 글 → 홈페이지 ────────────────────────
  async function news() {
    app.innerHTML = `<a class="back" href="#tools">‹ AI 도구</a><p class="en">08</p><h1>소식 글</h1><p class="lead">메모 몇 줄과 사진을 넣으면 홈페이지 「소식」에 올릴 글을 써 드립니다. 읽고 고친 뒤 「홈페이지에 올리기」를 누르면 1~2분 뒤 홈페이지에 나옵니다.</p>${help("tool/news")}
      <section class="card"><label class="f">무슨 소식인가요 (메모)</label><textarea id="nM" placeholder="예: 12월 단체답례품 예약 받기 시작. 송년회 · 졸업식용. 2주 전 예약, 30개부터 개별 포장 가능."></textarea>
        <label class="f">검색되고 싶은 말 (비워도 됩니다)</label><input type="text" id="nK" placeholder="예: 안양 송년회 답례품">
        <label class="f">사진 (5장까지 · 첫 문단 뒤에 들어감)</label><input type="file" id="nP" accept="image/*" multiple>
        <div class="btns">${aiBtn("nGo", "글 만들기")}</div></section><div id="nOut"></div>`;
    $("#nGo").onclick = async () => {
      if (!(await needKey())) return;
      const b = $("#nGo"); b.disabled = true; b.textContent = "쓰는 중…";
      try {
        const r = await api("tool/news", { memo: $("#nM").value.trim(), keywords: $("#nK").value.trim() });
        $("#nOut").innerHTML = `<section class="card">${r.banned && r.banned.length ? `<p class="notice">쓰지 않기로 한 말이 들어 있습니다: ${esc(r.banned.join(", "))}</p>` : ""}
          <p class="notice">[확인]이라고 나온 곳은 AI가 모르는 정보입니다. 지우거나 맞는 값으로 고친 뒤 올려 주세요.</p>
          <label class="f">제목</label><input type="text" id="nT" value="${esc(r.title)}"><label class="f">한 줄 요약 (검색 결과에 보이는 글)</label><input type="text" id="nS" value="${esc(r.summary)}">
          <label class="f">태그 (쉼표로)</label><input type="text" id="nG" value="${esc(r.tags.join(", "))}">
          <label class="f">본문 — 눌러서 바로 고칠 수 있습니다</label><div class="out news" id="nC" contenteditable="true"></div>
          <div class="btns"><button class="btn main" type="button" id="nUp">홈페이지에 올리기</button><button class="btn" type="button" id="nCp">글 복사</button></div></section>`;
        $("#nC").innerHTML = r.content;  // 서버가 허용한 태그(p · h2 · ul …)만 남기고 속성을 모두 뗀 HTML
        $("#nCp").onclick = async () => { const t = $("#nT").value + "\n\n" + $("#nC").innerText; try { await navigator.clipboard.writeText(t); toast("복사했습니다."); } catch (_) { prompt("길게 눌러 복사하세요.", t); } };
        $("#nUp").onclick = async () => {
          if (/\[확인\]/.test($("#nC").innerText + $("#nT").value)) return toast("[확인] 표시가 남아 있습니다. 고친 뒤 올려 주세요.");
          if (!confirm("홈페이지 「소식」에 올릴까요? 1~2분 뒤 손님에게 보입니다.")) return;
          const u = $("#nUp"); u.disabled = true; u.textContent = "올리는 중…";
          try {
            const photos = []; for (const f of [...$("#nP").files].slice(0, 5)) photos.push(await shrinkPhoto(f));
            const res = await api("site/post", { title: $("#nT").value.trim(), summary: $("#nS").value.trim(), tags: $("#nG").value.split(",").map((t) => t.trim()).filter(Boolean), content: $("#nC").innerHTML, photos });
            $("#nUp").outerHTML = `<p class="ok">올렸습니다. 1~2분 뒤 <a href="${esc(res.url)}" target="_blank" rel="noopener">여기</a>에서 보입니다.</p>`;
          } catch (er) { toast(er.message); u.disabled = false; u.textContent = "홈페이지에 올리기"; }
        };
        $("#nOut").scrollIntoView({ block: "start", behavior: "smooth" });
      } catch (er) { toast(er.message); } finally { b.disabled = false; b.textContent = "✦ 다시 만들기"; }
    };
  }

  window.MAKE = { make, grid, manage, help, "tool/upload": upload, "tool/news": news,"make/qr": qr, "make/price": price, "make/quote": quote, "make/info": info, "make/photo": photo, "make/thumb": thumb, "make/video": video };
})();
