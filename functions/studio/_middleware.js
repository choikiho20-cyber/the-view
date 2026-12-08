// /studio/* 화면 문지기 — 로그인 전에는 작업실 화면·가게 데이터(site-data.json)를 하나도 내주지 않고 비밀번호 화면만 보여 준다.
import { isAuthed, SEC } from "../../lib/studio.js";

const LOGIN = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>사장님 작업실</title>
<style>:root{--ivory:#f6f2ea;--ink:#211C19;--ink2:#6B6158;--rose:#5f6b45}*{box-sizing:border-box;margin:0}
body{background:var(--ivory);color:var(--ink);font-family:"Pretendard",system-ui,sans-serif;min-height:100svh;display:grid;place-items:center;padding:24px;word-break:keep-all}
main{width:min(380px,100%)}h1{font-family:"Noto Serif KR",serif;font-weight:400;font-size:26px;margin:10px 0 8px}
p{color:var(--ink2);font-size:15px;line-height:1.7}.l{font-size:12px;letter-spacing:.3em;color:var(--rose)}
label{display:block;margin:28px 0 6px;font-size:13px;color:var(--ink2)}input{width:100%;min-height:54px;padding:0 14px;font:inherit;font-size:17px;border:1px solid #cfc6bb;background:#fff;border-radius:4px}
button{width:100%;min-height:56px;margin-top:14px;border:0;border-radius:4px;background:var(--ink);color:var(--ivory);font:inherit;font-size:16px;letter-spacing:.08em}
.err{color:#A23B3B;margin-top:12px;min-height:1.5em}
.sv{display:block;width:auto;min-height:44px;margin:4px 0 0 auto;padding:0 4px;background:none;color:var(--ink2);font-size:14px;letter-spacing:0;text-decoration:underline}</style></head>
<body><main><p class="l">The뷰 STUDIO</p><h1>사장님 작업실</h1><p>비밀번호를 넣어 주세요. 이 기기에서는 30일 동안 다시 묻지 않습니다.</p>
<form id="f"><label for="pw">비밀번호</label><input id="pw" type="password" autocomplete="current-password" required autofocus>
<button type="button" class="sv" id="sv" aria-controls="pw">비밀번호 보기</button>
<button>들어가기</button><p class="err" id="e" role="alert"></p></form></main>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const el=document.getElementById('e');el.textContent='';
try{const r=await fetch('/api/studio/login',{method:'POST',headers:{'content-type':'application/json','x-studio':'1'},body:JSON.stringify({password:document.getElementById('pw').value})});
const j=await r.json();if(r.ok){location.reload();return}el.textContent=j.error||'들어가지 못했습니다.'}catch(_){el.textContent='인터넷 연결을 확인해 주세요.'}}
document.getElementById('sv').onclick=e=>{const p=document.getElementById('pw'),on=p.type==='password';p.type=on?'text':'password';e.target.textContent=on?'비밀번호 숨기기':'비밀번호 보기';p.focus()}</script></body></html>`;

export async function onRequest({ request, env, next }) {
  if (!(await isAuthed(request, env))) {
    return new Response(LOGIN, { status: 401, headers: {
      "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...SEC,  // 로그인 화면은 고정 글이라 인라인 허용, 밖으로는 나가지 못하게
      "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    } });
  }
  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  out.headers.set("x-robots-tag", "noindex, nofollow");
  return out;
}
