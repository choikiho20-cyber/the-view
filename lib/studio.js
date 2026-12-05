// 사장님 작업실 서버 공통 — Cloudflare Pages Functions 에서 import.
// 비밀값(Pages secret): STUDIO_PASSWORD(들어가는 비밀번호), APP_SECRET(세션 서명·AI 키 암호화), GITHUB_TOKEN(홈페이지 수정, 선택)
// 가게 정보는 build.py 가 만든 /studio/site-data.json 한 곳에서 읽는다(홈페이지와 같은 원천).

const enc = new TextEncoder(), dec = new TextDecoder();
// Pages 의 _headers 는 정적 파일에만 붙는다 — 함수가 직접 만드는 응답(로그인 화면·API)은 여기서 붙인다.
export const SEC = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "strict-transport-security": "max-age=31536000; includeSubDomains", "x-robots-tag": "noindex, nofollow" };
export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SEC, ...headers } });
export const fail = (msg, status = 400) => json({ error: msg }, status);
export const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const nowKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().replace("T", " ").slice(0, 16);

// ── 비밀번호·세션 ─────────────────────────────────────────────
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function same(a, b) {  // 길이·내용을 끝까지 비교(시간으로 새지 않게)
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const COOKIE = "studio";
const DAYS = 30;  // 이 기기에서는 30일 동안 다시 묻지 않음

// 열쇠: 사장님이 바꾼 비밀번호(KV "pw" — 지문만 보관)가 있으면 그것, 없으면 처음 비밀번호(STUDIO_PASSWORD).
// 바꾼 뒤 잊으면 제작사가 KV "pw" 를 지워 처음 비밀번호로 되돌린다(인수인계.md).
async function pbkdf2(pw, saltHex) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(saltHex.match(/../g), (h) => parseInt(h, 16));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, k, 256));  // 100000 = Workers 상한
}
async function version(env) {  // 비밀번호를 바꾸면 값이 달라져 모든 기기가 다시 로그인
  const box = await env.KV.get("pw", "json");
  return box ? box.hash.slice(0, 12) : (await sha256(env.STUDIO_PASSWORD)).slice(0, 12);
}
export async function checkPassword(env, pw) {
  if (!env.STUDIO_PASSWORD || !env.APP_SECRET) return false;
  const p = String(pw || "").normalize("NFC"), box = await env.KV.get("pw", "json");
  if (box) return same(await pbkdf2(p, box.salt), box.hash);
  return same(await sha256(p), await sha256(env.STUDIO_PASSWORD.normalize("NFC")));
}
export async function setPassword(env, pw) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await env.KV.put("pw", JSON.stringify({ salt, hash: await pbkdf2(pw, salt) }));
}
export function weakPassword(pw, site, env) {  // 문제가 있으면 사장님께 보일 말, 없으면 ""
  if (pw === String(env.STUDIO_PASSWORD || "").normalize("NFC")) return "처음 받은 비밀번호와 다른 것으로 정해 주세요.";
  if ([...pw].length < 10) return "10자 이상으로 정해 주세요.";
  if (pw.length > 100) return "너무 깁니다. 100자 이내로 정해 주세요.";
  if (!/[A-Za-z가-힣]/.test(pw) || !/\d/.test(pw)) return "글자와 숫자를 섞어 주세요.";
  const tel = String(site.phone || "").replace(/\D/g, "").slice(-8);
  if ((site.name && pw.toLowerCase().includes(site.name.toLowerCase())) || (tel.length === 8 && pw.replace(/\D/g, "").includes(tel))) return "가게 이름이나 전화번호는 비밀번호로 쓸 수 없습니다.";
  if (/(.)\1{3}|0123|1234|2345|abcd|qwer|password|비밀번호|qlalf/i.test(pw)) return "너무 흔한 모양(1234 · abcd · 비밀번호 등)이 들어 있습니다.";
  return "";
}
export async function makeSession(env) {
  const exp = Date.now() + DAYS * 86400e3;
  const ver = await version(env);
  const sig = await hmac(env.APP_SECRET, `session:${exp}:${ver}`);
  return `${COOKIE}=${exp}.${sig}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`;
}
export const clearSession = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
export async function isAuthed(request, env) {
  if (!env.STUDIO_PASSWORD || !env.APP_SECRET) return false;
  const m = (request.headers.get("cookie") || "").match(new RegExp(`(?:^|; )${COOKIE}=(\\d+)\\.([0-9a-f]{64})`));
  if (!m || Number(m[1]) < Date.now()) return false;
  const ver = await version(env);
  return same(m[2], await hmac(env.APP_SECRET, `session:${m[1]}:${ver}`));
}
// 비밀번호 대입 막기 — 확인하기 *전에* D1 한 줄 갱신(원자적)으로 먼저 세고, 맞히면 한 번 돌려준다. 같은 IP 15분에 10번을 넘으면 잠금.
// 예전 KV 방식(읽고 → 더해서 쓰기)은 동시 요청이 사이에 끼고 지역마다 늦게 맞춰져 제한이 샜다(12/5 보안 점검).
// 전체(모든 IP 합산) 잠금은 두지 않는다 — 남이 일부러 틀려 사장님까지 못 들어오게 만들 수 있어서. 여러 IP 로 나눠 넣는 대입은
// 긴 비밀번호(설정 › 비밀번호 바꾸기가 강도 검사)로 막는다. ponytail: 더 필요하면 Cloudflare 속도 제한 규칙을 /api/studio/login 에.
const WIN = 900e3, PER_IP = 10;
export async function guard(env, ip, check) {
  const now = Date.now(), k = `ip:${ip}`;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS login_fail (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)").run();
  const n = await env.DB.prepare("INSERT INTO login_fail (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET "
    + "n = CASE WHEN until < ?3 THEN 1 WHEN n > ?4 THEN n ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n")
    .bind(k, now + WIN, now, PER_IP).first("n");  // 잠긴 뒤로는 더 올리지 않는다(잠금 시간도 늘지 않음)
  if (n > PER_IP) return "locked";
  const ok = await check();
  if (ok) await env.DB.prepare("UPDATE login_fail SET n = n - 1 WHERE k = ?1 AND n > 0").bind(k).run();
  return ok;
}

// ── AI 키: APP_SECRET 에서 만든 열쇠로 AES-GCM 암호화해 KV 에 보관(브라우저로는 절대 안 내려감) ──
async function aesKey(env) {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode("ai-key:" + env.APP_SECRET));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function saveAiKey(env, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), enc.encode(key));
  await env.KV.put("ai_key", JSON.stringify({ iv: btoa(String.fromCharCode(...iv)), ct: btoa(String.fromCharCode(...new Uint8Array(ct))) }));
}
export async function loadAiKey(env) {
  const box = await env.KV.get("ai_key", "json");
  if (!box) return "";
  const b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b(box.iv) }, await aesKey(env), b(box.ct)));
}

// ── 설정: 가게 정보(site-data.json, 읽기 전용) + AI 설정(KV, 사장님이 고침) ──
export async function siteData(env, request) {
  const r = await env.ASSETS.fetch(new URL("/studio/site-data.json", request.url));
  return r.ok ? r.json() : {};
}
export async function aiSettings(env, site) {
  const saved = (await env.KV.get("ai_settings", "json")) || {};
  return { ...(site.ai || {}), ...saved };
}
export function shopContext(s) {
  const rows = [
    ["상호", s.name], ["한 줄 소개", s.tagline], ["지역", s.region], ["주소", s.address], ["전화번호", s.phone],
    ["입실 · 퇴실 시간", s.hours], ["운영", s.closed_days], ["찾아오는 길 · 주차", s.directions], ["숙소 소개", s.signature],
    ["공간", s.menu], ["요금 안내", s.prices], ["우리 강점", s.strengths], ["예약 규칙", s.rules], ["예약 · 문의 방법", s.booking],
    ["카카오톡 채널", s.kakao], ["인스타그램", s.instagram], ["홈페이지", s.homepage], ["공간 안내 링크", s.menu_url],
  ];
  return rows.filter(([, v]) => v).map(([k, v]) => `- ${k}: ${v}`).join("\n");
}
// 카톡 · 문자로 보내는 문구는 한 덩어리로 가면 읽기 힘들다 — 문장 끝에서 끊어 빈 줄로 문단을 나눈다.
// 번호·기호로 시작하는 줄(메뉴 목록)은 앞 줄에 붙여 둔다. 한 문단은 대략 60자까지.
export const PHONE_RULE = "- 휴대폰 카톡 · 문자로 읽습니다. 한 문단은 1~2문장, 문단 사이는 빈 줄 한 줄로 나누고, 한 덩어리로 쓰지 않습니다.";
export function paragraphs(text, max = 60) {
  const isList = (s) => /^(\d+[.)]|[①-⑩▶▷•·\-*])/.test(s);
  const out = [];
  for (const line of String(text ?? "").replace(/\r/g, "").split("\n").map((s) => s.trim()).filter(Boolean)) {
    if (isList(line)) { out.push({ t: line, list: true }); continue; }
    let cur = "";
    for (const s of line.split(/(?<=[^\d\s][.!?])\s+/)) {
      if (cur && [...cur].length + [...s].length > max) { out.push({ t: cur }); cur = s; } else cur = cur ? cur + " " + s : s;
    }
    if (cur) out.push({ t: cur });
  }
  return out.map((b, i) => (i ? (b.list && (out[i - 1].list || /[:：]$/.test(out[i - 1].t)) ? "\n" : "\n\n") : "") + b.t).join("");
}
export function rules(ai) {
  return [
    "[지켜야 할 규칙]",
    "- 위 가게 정보에 있는 사실만 씁니다. 가격 · 수량 · 수상 · 경력 · 효능을 지어내지 않습니다. 필요한데 정보가 없으면 [확인]이라고 표시합니다.",
    "- 말투: " + (ai.tone || "따뜻하고 정중한 존댓말"),
    "- 쓰면 안 되는 표현: " + (ai.banned || "과장, 효능 주장, 다른 가게 비교"),
    "- 건강 · 다이어트 효과처럼 식품 광고에서 금지된 표현을 쓰지 않습니다.",
    "- 지역명은 문장 흐름 속에 자연스럽게 한두 번만 씁니다. 한 문장 안에서 지역명이나 키워드를 되풀이하거나 이어 붙여 광고 문구처럼 만들지 않습니다.",
    "- 이모지는 쓰지 않거나 아주 적게 씁니다.",
  ].join("\n");
}

// ── 제미나이 REST (모델명은 설정값, 429·5xx 재시도, 사장님이 알아듣는 오류 문구) ──
export const GEMINI = "https://generativelanguage.googleapis.com";
export class Friendly extends Error {}
export async function gemini(env, ai, parts, asJson = true) {
  const key = await loadAiKey(env);
  if (!key) throw new Friendly("AI 키가 아직 없습니다. 설정에서 AI 키를 먼저 등록해 주세요.");
  const model = (ai.model || "gemini-3.6-flash").trim();
  const base = env.GEMINI_BASE || GEMINI;  // 로컬 시험 때만 가짜 서버로 바꿈
  const body = { contents: [{ role: "user", parts: typeof parts === "string" ? [{ text: parts }] : parts }], generationConfig: { temperature: 0.8 } };
  if (asJson) body.generationConfig.responseMimeType = "application/json";
  let res, code = 0;
  for (let i = 0; i < 3; i++) {
    res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body),
    });
    code = res.status;
    if (code === 429 || code >= 500) { await new Promise((r) => setTimeout(r, 2000 * (i + 1))); continue; }
    break;
  }
  if (code !== 200) {
    if (code === 400 || code === 401 || code === 403) throw new Friendly("AI 키를 확인해 주세요. 키가 틀렸거나 사용이 막혀 있습니다.");
    if (code === 404) throw new Friendly(`설정의 AI 모델 이름이 맞지 않습니다: ${model}`);
    if (code === 429) throw new Friendly("AI 사용량이 잠시 초과되었습니다. 1~2분 뒤 다시 눌러 주세요.");
    throw new Friendly(`AI가 잠시 응답하지 않습니다. 잠시 뒤 다시 눌러 주세요. (코드 ${code})`);
  }
  const data = await res.json();
  const cand = data.candidates && data.candidates[0];
  if (!cand || !cand.content || !cand.content.parts) throw new Friendly("AI가 답을 주지 않았습니다. 내용을 조금 바꿔 다시 눌러 주세요.");
  const out = cand.content.parts.map((p) => p.text || "").join("").trim();
  return asJson ? parseJson(out) : out;
}
export function parseJson(s) {
  try { return JSON.parse(s); } catch (_) { /* 아래에서 한 번 더 */ }
  const m = s.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (m) { try { return JSON.parse(m[0]); } catch (_) { /* 아래 */ } }
  throw new Friendly("AI 답을 읽지 못했습니다. 한 번 더 눌러 주세요.");
}

// ── 기념일: 다음 기념일 - 30일 (시험판 nextAlertDate_ 기반) ──
// 시험판과 다른 점(11/9): 기념일이 30일 안으로 남았으면 내년으로 넘기지 않고 오늘 바로 띄움(올해 안부를 놓치지 않게)
const D = (s) => new Date(s + "T00:00:00Z");
const S = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => S(new Date(D(s).getTime() + n * 86400e3));
// after 날짜 당일이나 그 뒤에 오는 첫 기념일(백일 손님은 첫 돌 = 백일 + 265일, 그 뒤로는 해마다 같은 날)
export function nextOccurrence(type, evDate, after) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(evDate || "")) return "";
  let d = D(evDate);
  if (String(type).includes("백일")) d = new Date(d.getTime() + 265 * 86400e3);
  const a = D(after);
  while (d < a) d = new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
  return S(d);
}
const alertFor = (occ, today) => { const a = addDays(occ, -30); return a < today ? today : a; };
// 새로 넣을 때: 아직 안 지난 첫 기념일의 30일 전(이미 30일 안이면 오늘)
export function nextAlertDate(type, evDate, today) {
  const occ = nextOccurrence(type, evDate, today);
  return occ ? alertFor(occ, today) : "";
}
// 「보냈어요」: 이번에 안부를 전한 기념일(알림일 당일이나 그 뒤 첫 기념일) 다음 해의 30일 전 — 늦게 눌러도 한 해를 건너뛰지 않음
export function alertAfterSent(type, evDate, alertDate, today) {
  const told = nextOccurrence(type, evDate, alertDate);
  return alertFor(nextOccurrence(type, evDate, addDays(told, 1)), today);
}

// ── GitHub (홈페이지 수정) ──
export async function gh(env, path, opts = {}) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) throw new Friendly("홈페이지 저장소가 아직 연결되지 않았습니다. 제작사에 연결을 요청해 주세요.");
  const base = env.GITHUB_API || "https://api.github.com";
  const r = await fetch(`${base}/repos/${env.GITHUB_REPO}/${path}`, {
    ...opts,
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "sotong-studio", ...(opts.body ? { "content-type": "application/json" } : {}) },
  });
  if (r.status === 409 || r.status === 422) throw new Friendly("다른 곳에서 먼저 저장했습니다. 화면을 새로 고친 뒤 다시 저장해 주세요.");
  if (!r.ok) throw new Friendly(`홈페이지 저장소에 닿지 못했습니다. (코드 ${r.status})`);
  return r.json();
}
export const b64 = (s) => btoa(String.fromCharCode(...enc.encode(s)));
export const unb64 = (s) => dec.decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
