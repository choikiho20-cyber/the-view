// 사장님 작업실 API — 프롬프트는 시험판 마케팅도우미 Code.gs 원문을 옮기고 요청서 개선점(지역명 반복 금지·길이/금지어 점검·표절 경고)을 더함.
// 자동 발송 없음: 문구만 만들고, 사장님이 읽고 직접 보낸다.
import {
  json, fail, todayKST, nowKST, checkPassword, setPassword, weakPassword, makeSession, clearSession, guard,
  saveAiKey, loadAiKey, siteData, aiSettings, shopContext, rules, PHONE_RULE, paragraphs, gemini, GEMINI, Friendly,
  nextAlertDate, alertAfterSent, addDays, gh, b64, unb64,
} from "../../../lib/studio.js";

const PLATFORMS = [  // [플랫폼, 들어갈 곳, 길이 안내, 최소, 최대]  — 시험판 ① 표 그대로
  ["네이버 스마트플레이스", "업체 상세 소개", "300~500자", 300, 500],
  ["네이버 스마트플레이스", "대표 키워드", "5개", 0, 0],
  ["카카오맵", "업체 소개", "200자 안팎", 150, 250],
  ["구글 비즈니스 프로필", "비즈니스 설명 (한국어)", "750자 이내", 0, 750],
  ["구글 비즈니스 프로필", "비즈니스 설명 (영어, 관광객용)", "750자 이내", 0, 750],
  ["당근 비즈프로필", "소개 (동네 손님 말투)", "200자 안팎", 150, 250],
  ["인스타그램", "프로필 소개", "150자 이내", 0, 150],
  ["네이버 블로그", "블로그 소개", "200자 안팎", 150, 250],
  ["유튜브", "채널 설명", "300자 안팎", 250, 350],
];

const body = async (request) => { try { return await request.json(); } catch (_) { return {}; } };
const str = (v, n = 4000) => String(v ?? "").trim().slice(0, n);
const bannedIn = (text, ai) => String(ai.banned || "").split(/[,·]/).map((w) => w.trim()).filter((w) => w && text.includes(w));
const saveOutput = (env, tool, title, data, plan = null) =>
  env.DB.prepare("INSERT INTO outputs (tool, title, body, plan_date) VALUES (?, ?, ?, ?)").bind(tool, title.slice(0, 120), JSON.stringify(data), plan).run();

export async function onRequest(ctx) {
  const { request, env } = ctx;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/studio\/?/, "");
  const M = request.method;
  const route = (m, p) => M === m && (p instanceof RegExp ? p.test(path) : path === p);
  const id = (path.match(/\/(\d+)(?:\/|$)/) || [])[1];

  // ── 들어가기 ──
  if (route("POST", "login")) {
    const ip = request.headers.get("cf-connecting-ip") || "local";
    if (!env.STUDIO_PASSWORD || !env.APP_SECRET) return fail("작업실 비밀번호가 아직 정해지지 않았습니다. 제작사에 문의해 주세요.", 503);
    const pw = (await body(request)).password;
    const r = await guard(env, ip, () => checkPassword(env, pw));
    if (r === "locked") return fail("여러 번 틀려서 15분 동안 잠겼습니다. 잠시 뒤 다시 해 주세요.", 429);
    if (!r) return fail("비밀번호가 맞지 않습니다.", 401);
    return json({ ok: true }, 200, { "set-cookie": await makeSession(env) });
  }
  if (route("POST", "logout")) return json({ ok: true }, 200, { "set-cookie": clearSession() });

  const site = await siteData(env, request);
  const ai = await aiSettings(env, site);
  const today = todayKST();

  // ── 홈: 오늘 할 일 ──
  if (route("GET", "home")) {
    const due = await env.DB.prepare("SELECT COUNT(*) n FROM customers WHERE withdrawn_at IS NULL AND alert_date <= ?").bind(addDays(today, 7)).first();
    const video = await env.DB.prepare("SELECT COUNT(*) n FROM outputs WHERE tool='video' AND used_at IS NULL AND plan_date BETWEEN ? AND ?").bind(today, addDays(today, 7)).first();
    const intro = await env.DB.prepare("SELECT COUNT(*) n FROM outputs WHERE tool='platform'").first();
    const flags = (await env.KV.get("flags", "json")) || {};
    return json({
      name: site.name, today, due: due.n, video: video.n, todo: (site.todo || []).length, todoList: site.todo || [],
      steps: { info: !!flags.info, key: !!(await env.KV.get("ai_key")), test: !!flags.test, intro: intro.n > 0, pw: !!(await env.KV.get("pw")) },
    });
  }

  // ── 설정 ──
  if (route("GET", "settings")) {
    return json({ shop: site.shop_rows || [], ai: { tone: ai.tone, keywords: ai.keywords, banned: ai.banned, model: ai.model }, hasKey: !!(await env.KV.get("ai_key")), pwChanged: !!(await env.KV.get("pw")) });
  }
  if (route("POST", "password")) {  // 사장님이 직접 바꾸기 — 지금 비밀번호를 한 번 더 확인(맞지 않으면 로그인과 같은 횟수 제한)
    const b = await body(request), ip = request.headers.get("cf-connecting-ip") || "local";
    const r = await guard(env, ip, () => checkPassword(env, b.current));
    if (r === "locked") return fail("여러 번 틀려서 15분 동안 잠겼습니다. 잠시 뒤 다시 해 주세요.", 429);
    if (!r) return fail("지금 비밀번호가 맞지 않습니다.", 403);  // 401 은 화면이 「로그아웃됨」으로 읽고 새로고침하므로 403
    const next = String(b.next || "").normalize("NFC"), why = weakPassword(next, site, env);
    if (why) return fail(why);
    await setPassword(env, next);
    return json({ ok: true }, 200, { "set-cookie": await makeSession(env) });  // 바꾼 이 기기는 로그인 유지, 다른 기기는 다시 로그인
  }
  if (route("POST", "settings")) {
    const b = await body(request);
    const next = { tone: str(b.tone, 300), keywords: str(b.keywords, 500), banned: str(b.banned, 500), model: str(b.model, 60) || "gemini-3.6-flash" };
    await env.KV.put("ai_settings", JSON.stringify(next));
    return json({ ok: true });
  }
  if (route("POST", "info-checked")) {
    const flags = (await env.KV.get("flags", "json")) || {};
    await env.KV.put("flags", JSON.stringify({ ...flags, info: today }));
    return json({ ok: true });
  }
  if (route("POST", "key")) {
    const k = str((await body(request)).key, 200);
    if (!/^[\w.-]{20,}$/.test(k)) return fail("AI 키 모양이 아닙니다. 구글 AI 스튜디오에서 복사한 키를 그대로 붙여 넣어 주세요.");
    await saveAiKey(env, k);
    const flags = (await env.KV.get("flags", "json")) || {};
    delete flags.test;
    await env.KV.put("flags", JSON.stringify(flags));
    return json({ ok: true });
  }
  if (route("POST", "key/delete")) { await env.KV.delete("ai_key"); return json({ ok: true }); }
  if (route("POST", "test")) {
    const out = await gemini(env, ai, '연결 시험입니다. {"ok": true} 만 답하세요.', true);
    if (!out || out.ok !== true) throw new Friendly("AI 답이 이상합니다. 한 번 더 눌러 주세요.");
    const flags = (await env.KV.get("flags", "json")) || {};
    await env.KV.put("flags", JSON.stringify({ ...flags, test: today }));
    return json({ ok: true, message: "연결 성공" });
  }

  // ── ① 플랫폼 소개글 9종 ──
  if (route("POST", "tool/platform")) {
    const list = PLATFORMS.map((p, i) => `${i + 1}. ${p[0]} / ${p[1]} / 길이: ${p[2]}`).join("\n");
    const prompt = [
      "당신은 동네 가게의 온라인 정보를 정리해 주는 마케터입니다.",
      "아래 가게 정보로, 각 플랫폼에 그대로 붙여넣을 문구를 만들어 주세요.",
      "", "[가게 정보]", shopContext(site), "",
      "[꼭 자연스럽게 넣을 키워드] " + (ai.keywords || ""), "",
      rules(ai),
      "- 상호 · 주소 · 전화번호 · 영업시간은 모든 문구에서 글자 하나까지 똑같이 씁니다.",
      "- 키워드는 문장 속에 자연스럽게 녹이고, 나열하지 않습니다. 한 문구 안에서 같은 키워드를 두 번 넘게 쓰지 않습니다.",
      '- "대표 키워드" 항목은 쉼표로 구분한 키워드 5개만 씁니다.',
      '- "영어" 항목은 자연스러운 영어로 씁니다.',
      "- 각 항목의 길이를 지킵니다.", "",
      "[만들 항목]", list, "",
      '답은 JSON 배열로만 주세요. 항목 순서대로 문자열 하나씩: ["문구1", "문구2", ...]',
    ].join("\n");
    let out = await gemini(env, ai, prompt, true);
    if (!Array.isArray(out)) out = out.items || out.results || Object.values(out);
    const items = PLATFORMS.map((p, i) => {
      const text = str(out[i], 3000);
      const len = [...text].length;
      const warn = [];
      if (p[4] && len > p[4]) warn.push(`${len}자 — ${p[2]}보다 깁니다`);
      if (p[3] && len < p[3]) warn.push(`${len}자 — ${p[2]}보다 짧습니다`);
      if (p[1] === "대표 키워드" && text.split(",").filter((s) => s.trim()).length !== 5) warn.push("키워드가 5개가 아닙니다");
      const bad = bannedIn(text, ai);
      if (bad.length) warn.push(`쓰면 안 되는 표현: ${bad.join(", ")}`);
      return { platform: p[0], where: p[1], guide: p[2], text, len, warn };
    });
    await saveOutput(env, "platform", `플랫폼 소개글 9종 (${today})`, { items });
    return json({ items });
  }
  // 정보 일치 확인 체크 + 마지막 확인일
  if (route("GET", "platform-check")) return json((await env.KV.get("platform_check", "json")) || {});
  if (route("POST", "platform-check")) {
    const b = await body(request);
    const cur = (await env.KV.get("platform_check", "json")) || {};
    const k = str(b.key, 80);
    if (b.checked) cur[k] = today; else delete cur[k];
    await env.KV.put("platform_check", JSON.stringify(cur));
    return json(cur);
  }

  // ── ② 블로그 따라쓰기 ──
  if (route("POST", "tool/blog")) {
    const b = await body(request);
    const ref = str(b.ref, 6000), topic = str(b.topic, 200), kw = str(b.keywords, 300);
    if (!topic) return fail("우리 주제를 먼저 적어 주세요.");
    const prompt = [
      "당신은 네이버 블로그 글을 잘 쓰는 동네 가게 사장님의 글쓰기 도우미입니다.",
      ref ? '아래 [참고 글]은 반응이 좋았던 다른 사람의 블로그 글입니다. 이 글의 문장은 절대 베끼지 말고, "구조"만 분석해서 따라 하세요.' : "참고 글이 없으니, 반응이 좋은 동네 가게 블로그 글의 일반적인 구조로 쓰세요.",
      "", "[가게 정보]", shopContext(site), "",
      "[이번 글 주제] " + topic,
      "[넣을 키워드] " + (kw || ai.keywords || ""), "",
      ref ? "[참고 글]\n" + ref : "", "",
      rules(ai),
      "- 제목에 지역과 핵심 키워드를 넣습니다. 본문에서 핵심 키워드는 3~5번 자연스럽게 반복합니다.",
      "- 사장님이 직접 쓴 1인칭 글처럼, 경험과 과정 위주로 씁니다. 1,500~2,000자.",
      "- 지어낸 손님 사연 · 후기 · 숫자를 넣지 않습니다. 사장님이 채울 자리는 [사장님 경험]으로 둡니다.",
      "- 글 마지막에 예약 · 문의 방법을 안내합니다. 정보에 없으면 [예약 링크]로 둡니다.",
      "- 사진이 들어갈 자리는 본문에 [사진1], [사진2]처럼 표시합니다.", "",
      '답은 JSON으로만: {"structure": "참고 글 구조 분석 (제목 방식, 도입, 소제목 수, 문단 길이, 사진 위치, 마무리 방식) 5~7줄", "draft": "제목 한 줄 + 빈 줄 + 본문", "photos": "[사진1] 무엇을 찍을지 … 형태로 목록"}',
    ].join("\n");
    const out = await gemini(env, ai, prompt, true);
    const draft = str(out.draft, 12000);
    const res = { topic, structure: str(out.structure, 3000), draft, photos: str(out.photos, 2000), similarity: ref ? similarity(ref, draft) : 0, banned: bannedIn(draft, ai) };
    await saveOutput(env, "blog", topic, res);
    return json(res);
  }

  // ── ③ 영상 레퍼런스 → 촬영 콘티 (유튜브 링크 / mp4 파일 / 메모) ──
  if (route("POST", "tool/video/upload")) {  // 파일을 받아 제미나이 파일 기능에 올림(키는 서버에서만)
    const key = await loadAiKey(env);
    if (!key) throw new Friendly("AI 키가 아직 없습니다. 설정에서 AI 키를 먼저 등록해 주세요.");
    const size = Number(request.headers.get("content-length") || 0);
    const type = request.headers.get("x-file-type") || "video/mp4";
    if (!size) return fail("영상 파일이 비어 있습니다.");
    if (size > 50 * 1024 * 1024) return fail("50MB보다 큽니다. 앞부분 30초만 잘라서 올려 주세요.");
    const base = env.GEMINI_BASE || GEMINI;
    const start = await fetch(`${base}/upload/v1beta/files`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(size), "X-Goog-Upload-Header-Content-Type": type, "content-type": "application/json" },
      body: JSON.stringify({ file: { display_name: "reference-" + Date.now() } }),
    });
    const up = start.headers.get("x-goog-upload-url");
    if (!start.ok || !up) throw new Friendly(start.status === 400 || start.status === 403 ? "AI 키를 확인해 주세요." : "영상을 올리지 못했습니다. 잠시 뒤 다시 해 주세요.");
    const done = await fetch(up, { method: "POST", headers: { "Content-Length": String(size), "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" }, body: request.body });
    if (!done.ok) throw new Friendly("영상을 올리지 못했습니다. 파일이 너무 크거나 인터넷이 끊겼습니다.");
    const f = (await done.json()).file || {};
    return json({ name: f.name, uri: f.uri, mime: f.mimeType || type, state: f.state });
  }
  if (route("GET", "tool/video/file")) {  // 제미나이가 영상을 다 읽었는지(처리 대기)
    const name = str(url.searchParams.get("name"), 120);
    if (!/^files\/[\w-]+$/.test(name)) return fail("파일 이름이 이상합니다.");
    const r = await fetch(`${env.GEMINI_BASE || GEMINI}/v1beta/${name}`, { headers: { "x-goog-api-key": await loadAiKey(env) } });
    if (!r.ok) throw new Friendly("영상 상태를 확인하지 못했습니다.");
    const f = await r.json();
    return json({ state: f.state, uri: f.uri, mime: f.mimeType });
  }
  if (route("POST", "tool/video")) {
    const b = await body(request);
    const mode = ["youtube", "file", "memo"].includes(b.mode) ? b.mode : "memo";
    const link = str(b.url, 300), memo = str(b.memo, 3000), stats = str(b.stats, 100), topic = str(b.topic, 200);
    if (!topic) return fail("우리 주제를 먼저 적어 주세요.");
    if (mode === "youtube" && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(link)) return fail("유튜브 주소가 아닙니다. youtube.com 이나 youtu.be 주소를 넣어 주세요.");
    if (mode === "memo" && !memo) return fail("본 내용 메모를 적어 주세요. (첫 3초 · 컷 순서 · 자막 · 길이 · 음악)");
    if (mode === "file" && !/^files\/[\w-]+$/.test(b.fileName || "")) return fail("영상 파일을 먼저 올려 주세요.");
    const prompt = [
      "당신은 동네 독채 펜션의 인스타그램 릴스 · 유튜브 쇼츠를 기획하는 영상 PD입니다.",
      "사장님이 혼자 폰 하나로 찍을 수 있어야 합니다. 거창한 장비나 연기는 넣지 않습니다.",
      "", "[가게 정보]", shopContext(site), "",
      mode === "memo" ? `[반응 좋았던 레퍼런스 영상] 링크: ${link || "없음"} / 조회수·팔로워: ${stats || "모름"}` : `[반응 좋았던 레퍼런스 영상] 함께 보낸 영상을 직접 보고 분석하세요. 조회수·팔로워: ${stats || "모름"}`,
      memo ? "[사장님이 보고 적은 메모]\n" + memo : "", "",
      "[우리가 만들 영상 주제] " + topic, "",
      rules(ai),
      '- 레퍼런스의 "구조"(첫 3초 장면, 컷 순서, 길이, 자막 위치, 마지막 장면)를 따라 하되, 내용은 우리 펜션 이야기로 바꿉니다. 레퍼런스 장면을 그대로 베끼지 않습니다.',
      '- 촬영 콘티는 컷마다 "번호 | 초 | 화면 | 구도(위에서 · 45도 · 손 클로즈업) | 소리" 한 줄씩. 전체 15~30초.',
      "- 첫 화면 자막은 3초 안에 궁금하게 만드는 짧은 문장 3개 (각 15자 안팎).",
      "- 캡션은 3~4줄 + 예약 안내 한 줄 + 해시태그 9개 (지역 3, 모임 3, 공간 3).", "",
      '답은 JSON으로만: {"analysis": "레퍼런스가 잘된 이유 3~4줄", "shots": "촬영 콘티", "hooks": "자막1\\n자막2\\n자막3", "caption": "캡션과 해시태그"}',
    ].join("\n");
    const parts = [];
    if (mode === "youtube") parts.push({ file_data: { file_uri: link } });
    if (mode === "file") parts.push({ file_data: { mime_type: str(b.mime, 60) || "video/mp4", file_uri: str(b.fileUri, 300) } });
    parts.push({ text: prompt });
    let out;
    try {
      out = await gemini(env, ai, parts, true);
    } finally {
      if (mode === "file") {  // 남의 영상은 분석에만 쓰고 바로 지움
        await fetch(`${env.GEMINI_BASE || GEMINI}/v1beta/${b.fileName}`, { method: "DELETE", headers: { "x-goog-api-key": await loadAiKey(env) } }).catch(() => {});
      }
    }
    const plan = /^\d{4}-\d{2}-\d{2}$/.test(b.planDate || "") ? b.planDate : null;
    const res = { topic, analysis: str(out.analysis, 2000), shots: str(out.shots, 4000), hooks: str(out.hooks, 500), caption: str(out.caption, 2000) };
    await saveOutput(env, "video", topic, res, plan);
    return json(res);
  }

  // ── ④ 카톡 자동응답 ──
  if (route("POST", "tool/kakao")) {
    const prompt = [
      '카카오톡 채널 관리자센터의 "키워드 자동응답"과 "웰컴 메시지"에 붙여넣을 문구를 만들어 주세요.',
      "", "[가게 정보]", shopContext(site), "",
      rules(ai),
      "- 아래 순서대로 만듭니다: 웰컴 메시지(첫 인사, 번호 메뉴 포함), 예약 방법, 요금, 예약 가능 날짜, 만실 안내, 입실 · 퇴실 시간, 위치 · 주차, 인원 · 추가 요금, 바비큐 · 불멍, 반려견, 단체 · 모임 문의.",
      "- 만실 안내는 3단계로: ① 아쉬움을 전하고 ② 가장 가까운 예약 가능일을 대안으로 제시하고 ③ 채널 친구 추가 시 취소 자리를 먼저 알려 드린다고 안내.",
      "- 각 답변은 300자 이내, 마지막에 예약 · 문의 방법이나 홈페이지 링크를 안내합니다. 정보가 없으면 [확인].",
      "- 키워드는 손님이 실제로 칠 만한 짧은 말 2~4개를 쉼표로.", PHONE_RULE, "",
      '답은 JSON 배열로만: [{"keyword": "예약, 예약하고 싶어요, 날짜 문의", "answer": "..."}, ...] (웰컴 메시지의 keyword는 "웰컴 메시지")',
    ].join("\n");
    let out = await gemini(env, ai, prompt, true);
    if (!Array.isArray(out)) out = out.items || [];
    if (!out.length) throw new Friendly("문구를 받지 못했습니다. 다시 눌러 주세요.");
    const items = out.map((o) => ({ keyword: str(o.keyword, 100), answer: paragraphs(str(o.answer, 1000)), len: [...str(o.answer, 1000)].length, banned: bannedIn(str(o.answer), ai) }));
    await saveOutput(env, "kakao", `카톡 자동응답 ${items.length}개 (${today})`, { items });
    return json({ items });
  }

  // ── ⑤ 리뷰 답글 (한 번에 최대 10개) ──
  if (route("POST", "tool/review")) {
    const list = ((await body(request)).reviews || []).map((r) => ({ platform: str(r.platform, 20) || "네이버", tone: str(r.tone, 20), text: str(r.text, 2000) })).filter((r) => r.text).slice(0, 10);
    if (!list.length) return fail("리뷰를 하나 이상 붙여 넣어 주세요.");
    const results = [];
    for (const r of list) {
      const prompt = [
        "가게 사장님이 직접 다는 리뷰 답글 초안 2개를 써 주세요.",
        "", "[가게 정보]", shopContext(site), "",
        `[플랫폼] ${r.platform}  [리뷰 성격] ${r.tone || "판단해서"}`,
        "[리뷰 원문]\n" + r.text, "",
        rules(ai),
        "- 리뷰에 나온 구체적인 내용(모임, 공간, 칭찬한 점)을 한 가지 이상 짚어서 씁니다. 복사한 듯한 인사말만 쓰지 않습니다.",
        "- 120~200자. 손님 이름 · 연락처 같은 개인정보를 쓰지 않습니다.",
        "- 아쉬운 리뷰라면: 변명 없이 인정 → 무엇을 고칠지 → 카카오톡 채널로 따로 연락 주시면 챙기겠다는 안내.",
        "- 칭찬 리뷰라면: 감사 → 만들 때의 마음이나 과정 한 줄 → 다음 기념일도 함께하겠다는 한 줄.",
        "- A는 조금 더 다정하게, B는 조금 더 담백하게.", PHONE_RULE, "",
        '답은 JSON으로만: {"a": "...", "b": "..."}',
      ].join("\n");
      const out = await gemini(env, ai, prompt, true);
      results.push({ review: r.text, platform: r.platform, a: paragraphs(str(out.a, 600)), b: paragraphs(str(out.b, 600)) });
    }
    await saveOutput(env, "review", `리뷰 답글 ${results.length}개 (${today})`, { results });
    return json({ results });
  }

  // ── 결과 기록: 목록 · 「썼어요」 체크 · 예정일 ──
  if (route("GET", "outputs")) {
    const tool = str(url.searchParams.get("tool"), 20);
    const rows = await env.DB.prepare("SELECT id, tool, title, body, plan_date, used_at, created_at FROM outputs WHERE tool = ? ORDER BY id DESC LIMIT 30").bind(tool).all();
    return json(rows.results.map((r) => ({ ...r, body: JSON.parse(r.body) })));
  }
  if (route("POST", /^outputs\/\d+$/)) {
    const b = await body(request);
    if ("used" in b) await env.DB.prepare("UPDATE outputs SET used_at = ? WHERE id = ?").bind(b.used ? nowKST() : null, id).run();
    if ("plan_date" in b) await env.DB.prepare("UPDATE outputs SET plan_date = ? WHERE id = ?").bind(/^\d{4}-\d{2}-\d{2}$/.test(b.plan_date || "") ? b.plan_date : null, id).run();
    return json({ ok: true });
  }
  if (route("POST", /^outputs\/\d+\/delete$/)) {
    await env.DB.prepare("DELETE FROM outputs WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  // ── ⑥ 기념일 손님 (체크아웃 때 동의한 손님만, 사장님이 직접 입력) ──
  if (route("GET", "customers")) {
    const due = url.searchParams.get("due") === "1";
    const q = due
      ? env.DB.prepare("SELECT * FROM customers WHERE withdrawn_at IS NULL AND alert_date <= ? ORDER BY alert_date").bind(addDays(today, 7))
      : env.DB.prepare("SELECT * FROM customers WHERE withdrawn_at IS NULL ORDER BY alert_date LIMIT 300");
    return json((await q.all()).results);
  }
  if (route("POST", "customers")) {
    const b = await body(request);
    const c = { name: str(b.name, 30), phone: str(b.phone, 20), type: str(b.event_type, 30), date: str(b.event_date, 10), product: str(b.product, 60), note: str(b.note, 300) };
    if (!c.name || !c.phone || !c.type || !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) return fail("이름 · 연락처 · 행사 종류 · 행사 날짜를 모두 넣어 주세요.");
    if (b.consent !== true) return fail("손님께 안부 연락 동의를 받은 경우에만 넣을 수 있습니다.");
    const alert = nextAlertDate(c.type, c.date, today);
    await env.DB.prepare("INSERT INTO customers (name, phone, event_type, event_date, product, note, consent_at, alert_date) VALUES (?,?,?,?,?,?,?,?)")
      .bind(c.name, c.phone, c.type, c.date, c.product, c.note, nowKST(), alert).run();
    return json({ ok: true, alert_date: alert });
  }
  if (route("POST", /^customers\/\d+\/message$/)) {  // 안부 문구 — AI(없으면 기본 문구)
    const c = await env.DB.prepare("SELECT * FROM customers WHERE id = ? AND withdrawn_at IS NULL").bind(id).first();
    if (!c) return fail("손님을 찾지 못했습니다.", 404);
    let msg = template(site, c);
    if (await env.KV.get("ai_key")) {
      try {
        msg = await gemini(env, ai, [
          "작년에 묵었던 손님에게 보내는 기념일 안부 메시지를 써 주세요. 카카오톡 · 문자용, 150자 이내.",
          "", "[가게 정보]", shopContext(site), "",
          `[손님] 이름: ${c.name} / 지난 행사: ${c.event_type} (${c.event_date}) / 이용: ${c.product || "모름"}`,
          rules(ai),
          "- 판매보다 안부가 먼저. 할인 · 이벤트 문구는 넣지 않습니다(광고성 메시지가 되지 않게).",
          "- 돌 손님이면 다가오는 아기 생일을, 그 밖에는 같은 기념일을 언급합니다.",
          "- 마지막에 예약 · 문의 방법을 한 줄로 안내합니다.", PHONE_RULE,
          "메시지 본문만 답하세요.",
        ].join("\n"), false);
      } catch (_) { /* AI가 안 되면 기본 문구 */ }
    }
    msg = paragraphs(msg);
    await env.DB.prepare("UPDATE customers SET message = ? WHERE id = ?").bind(msg.slice(0, 500), id).run();
    return json({ message: msg });
  }
  if (route("POST", /^customers\/\d+\/sent$/)) {  // 보냄 → 알림일이 다음 해로
    const c = await env.DB.prepare("SELECT * FROM customers WHERE id = ?").bind(id).first();
    if (!c) return fail("손님을 찾지 못했습니다.", 404);
    const next = alertAfterSent(c.event_type, c.event_date, c.alert_date || today, today);
    await env.DB.prepare("UPDATE customers SET sent_at = ?, alert_date = ?, message = '' WHERE id = ?").bind(nowKST(), next, id).run();
    return json({ ok: true, alert_date: next });
  }
  if (route("POST", /^customers\/\d+\/withdraw$/)) {  // 수신 거부 — 이름·연락처는 지우고 철회 일시만 남김
    await env.DB.prepare("UPDATE customers SET withdrawn_at = ?, name = '(수신 거부)', phone = '', note = '', message = '', alert_date = NULL WHERE id = ?").bind(nowKST(), id).run();
    return json({ ok: true });
  }
  if (route("POST", /^customers\/\d+\/delete$/)) {
    await env.DB.prepare("DELETE FROM customers WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  // ── ⑦ 영상 자막 받아쓰기 — 「만들기 › 영상 편집」이 장면 소리만 16kHz WAV로 줄여 보냄(영상 자체는 안 올라옴) ──
  if (route("POST", "tool/subtitle")) {
    const b = await body(request);
    if (!B64.test(b.audio || "") || b.audio.length > 8_000_000) return fail("소리가 너무 길거나 읽을 수 없습니다. 장면을 2분 이하로 나눠 주세요.");
    const dur = clampN(b.dur, 0.5, 180);
    const prompt = [
      "함께 보낸 소리는 가게 사장님이 휴대폰으로 찍은 짧은 영상의 소리입니다. 사람이 한 말을 한국어 자막으로 받아 적으세요.",
      "", "[가게 정보 — 공간 이름 · 고유 명사 맞춤법 참고용]", shopContext(site), "",
      "- 들린 말만 적습니다. 들리지 않는 말을 지어내거나 내용을 덧붙이지 않습니다.",
      "- 맞춤법 · 띄어쓰기는 바로잡고, '어', '음' 같은 군말은 뺍니다.",
      "- 자막 한 줄은 18자 안팎. 길면 여러 개로 나눕니다.",
      `- start · end 는 이 소리의 처음을 0초로 한 초 단위(소수 한 자리). 전체 길이는 ${dur.toFixed(1)}초입니다.`,
      "- 사람 말이 없으면 빈 목록을 줍니다.", "",
      '답은 JSON으로만: {"cues": [{"start": 0.0, "end": 1.8, "text": "..."}]}',
    ].join("\n");
    const out = await gemini(env, ai, [{ inline_data: { mime_type: "audio/wav", data: b.audio } }, { text: prompt }], true);
    const cues = (Array.isArray(out.cues) ? out.cues : []).map((c) => ({ start: clampN(c.start, 0, dur), end: clampN(c.end, 0, dur), text: str(c.text, 40) }))
      .filter((c) => c.text && c.end > c.start).slice(0, 80);
    return json({ cues });
  }

  // ── ⑧ 썸네일 장면 · 큰 글씨 고르기 — 영상에서 뽑은 작은 사진 최대 8장 ──
  if (route("POST", "tool/thumb")) {
    const b = await body(request);
    const frames = (Array.isArray(b.frames) ? b.frames : []).slice(0, 8).filter((f) => B64.test(f) && f.length < 400_000);
    if (!frames.length) return fail("장면을 읽지 못했습니다. 영상을 다시 골라 주세요.");
    const topic = str(b.topic, 200);
    const prompt = [
      `함께 보낸 사진 ${frames.length}장은 가게 사장님 영상에서 뽑은 장면입니다(첫 사진이 0번).`,
      "", "[가게 정보]", shopContext(site), topic ? "\n[영상 내용] " + topic : "", "",
      "1) 유튜브 · 인스타 썸네일로 가장 좋은 장면 하나를 고르세요: 공간이 크고 선명하게 보이고, 흔들리지 않고, 밝은 장면.",
      "2) 썸네일에 얹을 큰 글씨 3안을 쓰세요: 두 줄(줄바꿈 \\n), 한 줄 12자 안팎, 보는 사람이 궁금해지게. 공간 · 상황 위주로.",
      rules(ai), "- 장면에 보이지 않는 것을 지어내지 않습니다.", "",
      '답은 JSON으로만: {"best": 0, "why": "고른 이유 한 줄", "titles": ["첫 줄\\n둘째 줄", "…", "…"]}',
    ].join("\n");
    const out = await gemini(env, ai, [...frames.map((f) => ({ inline_data: { mime_type: "image/jpeg", data: f } })), { text: prompt }], true);
    const titles = (Array.isArray(out.titles) ? out.titles : []).map((t) => str(t, 40)).filter(Boolean).slice(0, 3);
    return json({ best: Math.round(clampN(out.best, 0, frames.length - 1)), why: str(out.why, 200), titles });
  }

  // ── ⑨ 올릴 글 — 유튜브 제목 · 설명, 인스타 캡션, 해시태그 ──
  if (route("POST", "tool/upload-text")) {
    const b = await body(request);
    const topic = str(b.topic, 300), script = str(b.script, 3000);
    if (!topic && !script) return fail("영상 내용을 한 줄 적어 주세요.");
    const prompt = [
      "가게 사장님이 만든 짧은 영상(유튜브 쇼츠 · 인스타 릴스)을 올릴 때 쓸 글을 만들어 주세요.",
      "", "[가게 정보]", shopContext(site), `- 홈페이지: ${site.homepage || site.base || ""}`, "",
      "[영상 내용] " + topic, script ? "[영상 속 자막 · 말]\n" + script : "", "",
      rules(ai),
      "- 영상에 없는 내용 · 숫자 · 후기를 지어내지 않습니다.",
      "- 유튜브 제목 3안: 40자 이내, 검색될 말(지역 + 숙소 종류)을 앞쪽에.",
      "- 유튜브 설명: 3~5줄 + 예약 · 문의 안내 + 홈페이지 주소.",
      "- 인스타 캡션: 3~4줄 + 예약 · 문의 안내 한 줄.",
      "- 해시태그 9개: 지역 3 · 모임 3 · 공간 3.", "",
      '답은 JSON으로만: {"titles": ["…", "…", "…"], "youtube": "…", "instagram": "…", "hashtags": "#… #…"}',
    ].join("\n");
    const out = await gemini(env, ai, prompt, true);
    const res = { topic: topic || script.slice(0, 40), titles: (Array.isArray(out.titles) ? out.titles : []).map((t) => str(t, 100)).filter(Boolean).slice(0, 3),
      youtube: str(out.youtube, 3000), instagram: str(out.instagram, 2200), hashtags: str(out.hashtags, 500) };
    res.banned = bannedIn([...res.titles, res.youtube, res.instagram].join(" "), ai);
    await saveOutput(env, "upload", res.topic, res);
    return json(res);
  }

  // ── ⑩ 소식 글 — 메모 몇 줄 → 홈페이지 「소식」 글(정보형: AI 검색이 인용하기 좋게) ──
  if (route("POST", "tool/news")) {
    const b = await body(request);
    const memo = str(b.memo, 3000), kw = str(b.keywords, 200);
    if (!memo) return fail("무슨 소식인지 메모를 몇 줄 적어 주세요.");
    const prompt = [
      "가게 홈페이지의 「소식」 글을 써 주세요. 손님과 AI 검색(챗GPT · 네이버)이 그대로 인용할 수 있는 정보 글입니다.",
      "", "[가게 정보]", shopContext(site), "", "[사장님 메모]", memo, kw ? "[넣을 검색어] " + kw : "", "",
      rules(ai),
      "- 첫 문단 첫 문장이 이 글의 답(무엇을 · 언제 · 어떻게)입니다.",
      "- 소제목(h2)은 손님이 물을 만한 질문 2~3개, 바로 아래 첫 문장이 답.",
      "- 메모와 가게 정보에 없는 숫자 · 날짜 · 가격 · 후기는 지어내지 않고 [확인]으로 둡니다. 감성 표현은 조금만.",
      "- 600~1,000자. 마지막 문단에 예약 · 문의 방법.",
      "- HTML 태그는 p, h2, ul, ol, li, strong 만 씁니다. 속성(class · style 등)은 붙이지 않습니다.", "",
      '답은 JSON으로만: {"title": "검색어가 앞에 오는 제목", "summary": "한 줄 요약(80자 이내)", "tags": ["…", "…", "…", "…", "…"], "content": "<p>…</p>"}',
    ].join("\n");
    const out = await gemini(env, ai, prompt, true);
    const res = { title: str(out.title, 120), summary: str(out.summary, 160), tags: (Array.isArray(out.tags) ? out.tags : []).map((t) => str(t, 30).replace(/^#/, "")).filter(Boolean).slice(0, 6), content: cleanHtml(out.content) };
    res.banned = bannedIn(res.title + res.content, ai);
    await saveOutput(env, "news", res.title || memo.slice(0, 40), res);
    return json(res);
  }
  if (route("POST", "site/post")) {  // 소식 글을 홈페이지에 올림 — posts.json 에 한 편 더하고 사진은 images/posts/ 로(글해줌 없이도 됨)
    const b = await body(request);
    const title = str(b.title, 120), content = cleanHtml(b.content);
    if (!title || content.replace(/<[^>]+>/g, "").trim().length < 30) return fail("제목과 본문을 확인해 주세요.");
    const branch = env.GITHUB_BRANCH || "main";
    const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 5);
    if (photos.some((d) => !B64.test(d) || d.length > 4_000_000)) return fail("사진이 너무 크거나 읽을 수 없습니다.");
    const f = await gh(env, `contents/posts.json?ref=${branch}`);
    const list = JSON.parse(unb64(f.content));
    const id = String(Math.max(0, ...list.map((x) => +x.id || 0)) + 1);
    const imgs = [];
    for (const [i, data] of photos.entries()) {
      const name = `n${id}-${i + 1}-${Date.now().toString(36)}.jpg`;
      await gh(env, `contents/images/posts/${name}`, { method: "PUT", body: JSON.stringify({ message: `사장님 소식 사진: ${name}`, content: data, branch }) });
      imgs.push(`<p><img src="../images/posts/${name}" alt="${attr(title)} 사진 ${i + 1}"></p>`);
    }
    const cut = content.indexOf("</p>");  // 사진은 첫 문단 뒤에
    const html = cut < 0 ? imgs.join("") + content : content.slice(0, cut + 4) + imgs.join("") + content.slice(cut + 4);
    const tags = (Array.isArray(b.tags) ? b.tags : []).map((t) => str(t, 30)).filter(Boolean).slice(0, 6);
    // 요약이 짧으면 검색 결과 설명(meta description)이 비어 보이므로 본문 앞부분으로 채움
    const plain = content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const summary = str(b.summary, 160).length >= 40 ? str(b.summary, 160) : plain.slice(0, 150);
    list.push({ id, title, date: today, tags, summary, content: html });
    await gh(env, "contents/posts.json", { method: "PUT", body: JSON.stringify({
      message: `사장님 소식 글: ${title.slice(0, 50)}`, content: b64(JSON.stringify(list, null, 2) + "\n"), sha: f.sha, branch }) });
    return json({ id, url: `${site.base || ""}/posts/${id}.html` });
  }

  // ── 홈페이지 수정 (site.config.json 의 「값」만 — 모양은 템플릿이 지킴. 저장하면 GitHub Actions 가 지어 1~2분 뒤 반영) ──
  const branch = env.GITHUB_BRANCH || "main";
  if (route("GET", "site")) {
    if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return json({ connected: false });
    const f = await gh(env, `contents/site.config.json?ref=${branch}`);
    return json({ connected: true, sha: f.sha, config: pick(JSON.parse(unb64(f.content))) });
  }
  if (route("POST", "site")) {
    const b = await body(request);
    const f = await gh(env, `contents/site.config.json?ref=${branch}`);
    if (b.sha && b.sha !== f.sha) throw new Friendly("다른 곳에서 먼저 저장했습니다. 화면을 새로 고친 뒤 다시 저장해 주세요.");
    const merged = mergeEditable(JSON.parse(unb64(f.content)), b.config || {});
    await gh(env, "contents/site.config.json", { method: "PUT", body: JSON.stringify({
      message: "사장님 수정: " + (str(b.summary, 80) || "홈페이지 값"), content: b64(JSON.stringify(merged, null, 2) + "\n"), sha: f.sha, branch }) });
    return json({ ok: true });
  }
  if (route("POST", "site/photo")) {  // 브라우저가 1600px JPG로 줄여 보낸 사진 — JPG 머리(FFD8FF)가 아니면 받지 않는다
    const b = await body(request);
    if (!B64.test(b.data || "") || !b.data.startsWith("/9j/") || b.data.length > 4_000_000) return fail("사진이 너무 크거나 읽을 수 없습니다.");
    const name = `u${today.replace(/-/g, "")}-${Date.now().toString(36)}`;
    await gh(env, `contents/images/${name}.jpg`, { method: "PUT", body: JSON.stringify({ message: "사장님 사진 추가: " + name, content: b.data, branch }) });
    return json({ name });
  }
  if (route("GET", "site/history")) {
    const list = await gh(env, `commits?path=site.config.json&sha=${branch}&per_page=15`);
    return json(list.map((c) => ({ sha: c.sha, message: c.commit.message.split("\n")[0], date: c.commit.author.date })));
  }
  if (route("POST", "site/revert")) {  // 되돌리기: 그때의 「고칠 수 있는 값」만 지금 설정에 다시 얹는다(도메인 · 검색 등록 값 같은 나머지는 지금 그대로)
    const sha = str((await body(request)).sha, 40);
    if (!/^[0-9a-f]{40}$/.test(sha)) return fail("되돌릴 지점을 다시 골라 주세요.");
    const old = await gh(env, `contents/site.config.json?ref=${sha}`);
    const cur = await gh(env, `contents/site.config.json?ref=${branch}`);
    const merged = mergeEditable(JSON.parse(unb64(cur.content)), pick(JSON.parse(unb64(old.content))));
    await gh(env, "contents/site.config.json", { method: "PUT", body: JSON.stringify({
      message: `사장님 되돌리기: ${sha.slice(0, 7)} 시점으로`, content: b64(JSON.stringify(merged, null, 2) + "\n"), sha: cur.sha, branch }) });
    return json({ ok: true });
  }

  return fail("없는 기능입니다.", 404);
}

// 소식 글 HTML — 허용한 태그만, 속성은 전부 뗌(스크립트 · 링크 · 스타일이 홈페이지에 들어가지 않게)
const ALLOWED = ["p", "h2", "h3", "ul", "ol", "li", "strong", "em", "br"];
// 공개 홈페이지에 나가는 글 — 허용 태그만 속성 없이 다시 쓰고, 온전한 태그가 아닌 < > 는 전부 글자로 바꾼다.
// (예전엔 닫히지 않은 「<img src=x onerror=…」가 그대로 남아 뒤의 HTML 과 붙어 실행될 수 있었다 — 12/5 보안 점검)
const lt = (s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");
function cleanHtml(h) {
  const s = String(h ?? "").slice(0, 20000).replace(/<(script|style)[\s\S]*?<\/\1>/gi, "");
  let out = "", at = 0;
  for (const m of s.matchAll(/<(\/?)([a-zA-Z0-9]+)[^<>]*>/g)) {
    const t = m[2].toLowerCase();
    out += lt(s.slice(at, m.index)) + (ALLOWED.includes(t) ? `<${m[1]}${t}>` : "");
    at = m.index + m[0].length;
  }
  return out + lt(s.slice(at));
}
const attr = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));
const B64 = /^[A-Za-z0-9+/=]+$/;

// 블로그 표절 경고: 초안의 12글자 조각 중 참고 글에 그대로 있는 비율
function similarity(ref, draft) {
  const norm = (s) => s.replace(/\s+/g, "");
  const r = norm(ref), d = norm(draft);
  if (d.length < 12) return 0;
  let hit = 0, total = 0;
  for (let i = 0; i + 12 <= d.length; i += 6) { total++; if (r.includes(d.slice(i, i + 12))) hit++; }
  return Math.round((hit / total) * 100);
}
function template(site, c) {
  const what = c.event_type.includes("돌") ? "아기 생일" : "기념일";
  return `안녕하세요, ${site.name || "저희 펜션"}입니다. 작년 이맘때 ${c.name}님과 ${c.event_type} 시간을 저희 집에서 함께했어요. 곧 ${what}이 다가와서 안부 전합니다. 올해도 계획이 있으시면 편하게 말씀 주세요.` + (site.booking_url ? `\n예약 · 문의: ${site.booking_url}` : "");
}

// ── 홈페이지 수정: 사장님이 고칠 수 있는 값만 (구조 · 저장소 · 도메인 · 검색 등록 값은 못 건드림) ──
const TEXT = { notice: 200, tagline: 60, hero_sub: 200, phone: 20, sms: 20, sms_body: 200, checkin: 5, checkout: 5, rate_note: 300 };
const PAIRS = { rates: 12, extras: 12, faq: 30, rules: 20 };  // [제목, 내용] 줄 목록 — 최대 줄 수
const PHOTO = /^[A-Za-z0-9_-]{1,60}$/;  // images/ 안의 사진 이름(확장자 없이)
function pick(cfg) {
  const o = { notice_on: !!cfg.notice_on, booking: (cfg.booking || []).map((b) => ({ name: b.name, url: b.url || "" })), channels: cfg.channels || [],
    images: { hero: cfg.images.hero, hero_m: cfg.images.hero_m },
    gallery: ((cfg.gallery || {}).groups || []).map((g) => ({ label: g.label, building: g.building || "", photos: g.photos || [] })) };
  for (const k of [...Object.keys(TEXT), ...Object.keys(PAIRS)]) o[k] = cfg[k] ?? (k in PAIRS ? [] : "");
  o.ratings = pickRatings(cfg);
  return o;
}
// 에어비앤비 평점: 사장님은 동마다 평점 · 후기 개수 · 기준일만 고친다. 「게스트 선호」 같은 표시 문구는 설명 줄에 그대로 둔다
const rateView = (score, desc, date) => ({ score: score || "", count: ((desc || "").match(/후기 (\d+)개/) || [])[1] || "", date: date || "" });
function pickRatings(cfg) {
  const r = (cfg.ratings || [])[0], h = (cfg.hillview || {}).rating;
  return { tv: r ? rateView(r[1], r[2], r[4]) : null, hv: h ? rateView(h[0], h[1], h[2]) : null };
}
function rateCheck(v) {
  const score = String(v.score ?? "").trim(), count = String(v.count ?? "").trim(), date = String(v.date ?? "").trim();
  if (!/^[0-5](\.\d{1,2})?$/.test(score) || Number(score) > 5) throw new Friendly("평점은 4.99 처럼 5점 만점 숫자로 적어 주세요.");
  if (!/^\d{1,5}$/.test(count)) throw new Friendly("후기 개수는 숫자만 적어 주세요.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) throw new Friendly("평점 기준일은 오늘까지의 날짜로 골라 주세요.");
  return { score, count, date };
}
const rateDesc = (old, n) => (/후기 \d+개/.test(old || "") ? old.replace(/후기 \d+개/, `후기 ${n}개`) : [`후기 ${n}개`, old].filter(Boolean).join(" · "));
function mergeEditable(cur, inc) {
  const out = { ...cur }, bad = (what) => new Friendly(`「${what}」 값 모양이 맞지 않아 저장하지 않았습니다.`);
  const https = (u) => {  // 홈페이지 링크로 나가는 주소 — https 만(javascript: 같은 것이 버튼에 들어가지 않게)
    u = str(u, 300);
    if (u && !/^https:\/\/[^\s"'<>]+$/.test(u)) throw new Friendly(`주소는 https:// 로 시작하는 것만 넣을 수 있습니다: ${u.slice(0, 40)}`);
    return u;
  };
  const photo = (n) => { if (!PHOTO.test(String(n))) throw bad("사진"); return String(n); };
  for (const [k, n] of Object.entries(TEXT)) {
    if (!(k in inc)) continue;
    if (typeof inc[k] !== "string") throw bad(k);
    out[k] = str(inc[k], n);
  }
  for (const [k, n] of Object.entries(PAIRS)) {
    if (!(k in inc)) continue;
    const v = inc[k];
    if (!Array.isArray(v) || v.length > n || v.some((r) => !Array.isArray(r) || r.length !== 2 || r.some((x) => typeof x !== "string"))) throw bad(k);
    out[k] = v.map(([a, b]) => [str(a, 100), str(b, 1000)]).filter(([a, b]) => a || b);
  }
  if (!/^[\d-]{9,14}$/.test(out.phone)) throw new Friendly("대표 전화는 010-1234-5678 처럼 숫자와 - 로 적어 주세요.");
  if (out.sms && !/^[\d-]{9,14}$/.test(out.sms)) throw new Friendly("문자 받을 번호는 010-1234-5678 처럼 적어 주세요.");  // 비우면 대표 전화로(build.py)
  if (!/^\d{2}:\d{2}$/.test(out.checkin) || !/^\d{2}:\d{2}$/.test(out.checkout)) throw new Friendly("입실 · 퇴실 시간은 15:00 처럼 적어 주세요.");
  if (!out.tagline) throw new Friendly("첫 화면 큰 제목은 비워 둘 수 없습니다.");
  if ("notice_on" in inc) out.notice_on = !!inc.notice_on;
  if (Array.isArray(inc.booking)) out.booking = (cur.booking || []).map((c) => ({ ...c, url: https((inc.booking.find((x) => x && x.name === c.name) || c).url) }));  // 예약처(에어비앤비·야놀자·여기어때) 주소만, 이름·순서는 그대로
  if (Array.isArray(inc.channels)) out.channels = (cur.channels || []).map((c) => ({ ...c, url: https((inc.channels.find((x) => x && x.name === c.name) || c).url) }));
  if (inc.ratings && typeof inc.ratings === "object") {  // 안 바꾼 동은 손대지 않는다(되돌리기 · 옛 값 보호)
    const was = pickRatings(cur), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (was.tv && inc.ratings.tv && !same(was.tv, inc.ratings.tv)) {
      const t = rateCheck(inc.ratings.tv), r = cur.ratings[0];
      out.ratings = [[r[0], t.score, rateDesc(r[2], t.count), r[3], t.date], ...cur.ratings.slice(1)];
    }
    if (was.hv && inc.ratings.hv && !same(was.hv, inc.ratings.hv)) {
      const h = rateCheck(inc.ratings.hv);
      out.hillview = { ...cur.hillview, rating: [h.score, rateDesc(cur.hillview.rating[1], h.count), h.date] };
    }
  }
  if (inc.images) out.images = { ...cur.images, hero: photo(inc.images.hero ?? cur.images.hero), hero_m: photo(inc.images.hero_m ?? cur.images.hero_m) };
  if (Array.isArray(inc.gallery) && cur.gallery) {  // 묶음 이름 · 순서는 그대로, 사장님이 넣은 사진 목록만
    out.gallery = { ...cur.gallery, groups: cur.gallery.groups.map((g, i) => {
      const v = (inc.gallery[i] || {}).photos ?? g.photos ?? [];
      if (!Array.isArray(v) || v.length > 60) throw bad("사진첩");
      return { ...g, photos: v.map(photo) };
    }) };
  }
  return out;
}
