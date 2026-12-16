// 작업실 평점 칸 점검 — node tests/ratings_check.mjs  (서버 함수의 pick·mergeEditable 을 그대로 불러 시험)
import fs from "node:fs"; import { fileURLToPath } from "node:url";
const dir = new URL("../functions/api/studio/", import.meta.url);  // 복사본을 같은 폴더에 둬야 옆 파일(import)을 찾는다
const src = fs.readFileSync(new URL("[[path]].js", dir), "utf8"), tmp = new URL("_ratings_check_tmp.mjs", dir);
fs.writeFileSync(tmp, src + "\nexport { pick, mergeEditable };\n");
let pick, mergeEditable;
try { ({ pick, mergeEditable } = await import(tmp.href)); } finally { fs.unlinkSync(fileURLToPath(tmp)); }
const cfg = JSON.parse(fs.readFileSync(new URL("../site.config.json", import.meta.url), "utf8"));
let n = 0; const ok = (name, cond) => { n++; if (!cond) { console.error("실패:", name); process.exitCode = 1; } else console.log("통과:", name); };
const today = new Date().toISOString().slice(0, 10), clone = (o) => JSON.parse(JSON.stringify(o));
const bad = (name, edit) => { const inc = pick(cfg); edit(inc.ratings); let msg = ""; try { mergeEditable(cfg, inc); } catch (e) { msg = e.message; } ok("거부: " + name + " → " + (msg || "(통과해 버림)"), !!msg); };

const v = pick(cfg).ratings;
ok("읽기: 더뷰동 평점·개수·날짜", v.tv.score === cfg.ratings[0][1] && /^\d+$/.test(v.tv.count) && v.tv.date === cfg.ratings[0][4]);
ok("읽기: 힐뷰동 평점·개수·날짜", v.hv.score === cfg.hillview.rating[0] && /^\d+$/.test(v.hv.count) && v.hv.date === cfg.hillview.rating[2]);

const same = mergeEditable(cfg, pick(cfg));
ok("안 바꾸면 그대로", JSON.stringify(same.ratings) === JSON.stringify(cfg.ratings) && JSON.stringify(same.hillview) === JSON.stringify(cfg.hillview));

let inc = pick(cfg); inc.ratings.tv.count = "350"; inc.ratings.tv.date = today;
let out = mergeEditable(cfg, inc);
ok("더뷰동 개수만 바뀜, 표시 문구·주소 유지", out.ratings[0][2] === cfg.ratings[0][2].replace(/후기 \d+개/, "후기 350개") && out.ratings[0][3] === cfg.ratings[0][3] && out.ratings[0][4] === today && out.ratings[0][1] === cfg.ratings[0][1]);
ok("힐뷰동은 그대로", JSON.stringify(out.hillview) === JSON.stringify(cfg.hillview));

inc = pick(cfg); inc.ratings.hv.score = "4.97"; inc.ratings.hv.count = "70";
out = mergeEditable(cfg, inc);
ok("힐뷰동 평점·개수 바뀜", out.hillview.rating[0] === "4.97" && out.hillview.rating[1].startsWith("후기 70개") && out.hillview.airbnb === cfg.hillview.airbnb);
ok("더뷰동은 그대로", JSON.stringify(out.ratings) === JSON.stringify(cfg.ratings));

bad("평점 6", (r) => { r.tv.score = "6"; });
bad("평점 5.5", (r) => { r.tv.score = "5.5"; });
bad("평점 글자", (r) => { r.tv.score = "최고"; });
bad("평점 소수 셋째 자리", (r) => { r.hv.score = "4.999"; });
bad("개수에 글자", (r) => { r.tv.count = "344개"; });
bad("개수 빈칸", (r) => { r.hv.count = ""; });
bad("미래 날짜", (r) => { r.tv.date = "2099-01-01"; });
bad("날짜 모양", (r) => { r.tv.date = "2026/12/16"; });
bad("태그 넣기", (r) => { r.tv.count = "<b>9</b>"; });

const old = clone(cfg); old.ratings[0][2] = old.ratings[0][2].replace(/후기 \d+개/, "후기 300개"); old.ratings[0][4] = "2026-11-01";
out = mergeEditable(cfg, pick(old));
ok("되돌리기: 옛 값으로 돌아감", out.ratings[0][2].startsWith("후기 300개") && out.ratings[0][4] === "2026-11-01");
console.log(process.exitCode ? "실패 있음" : `전부 통과 (${n}건)`);
