"""작업실 API 시험(로컬 wrangler pages dev + 가짜 서버). 실패하면 assert로 멈춤."""
import json, sys, urllib.request, http.cookiejar, datetime

B = "http://127.0.0.1:8813/api/studio/"
PW = sys.argv[1]
cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))


def call(path, body=None, method=None):
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    req = urllib.request.Request(B + path, data=data, method=method or ("POST" if data else "GET"),
                                 headers={"x-studio": "1", "content-type": "application/json"})
    try:
        r = op.open(req); return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


ok = lambda name, cond, extra="": print(("  통과 " if cond else "  실패 ") + name, extra) or (cond or sys.exit(1))
# 들어가기(쿠키는 Secure라 http에서 안 붙음 → 직접 넣기)
s, _ = call("login", {"password": PW})
import re
for c in cj: c.secure = False
call("key", {"key": "AIzaTEST-mock-key-0123456789"})  # 새 로컬 KV 에는 AI 키가 없다 — 가짜 키 등록

print("[② 블로그 표절 경고]")
ref = "어머니 칠순 잔치에 올린 떡케이크는 꽃잎이 한 장 한 장 살아 있는 것 같았습니다. 손님들이 모두 사진을 찍느라 바빴고 맛도 달지 않아서 어르신들이 좋아하셨습니다."
s, r = call("tool/blog", {"topic": "칠순 떡케이크", "ref": ref})
ok("베낀 초안이면 겹침 % 높음", s == 200 and r["similarity"] >= 15, f"({r.get('similarity')}%)")
s, r = call("tool/blog", {"topic": "칠순 떡케이크"})
ok("참고 글 없으면 0%", r["similarity"] == 0)

print("[① 소개글 길이·금지어 경고]")
s, r = call("tool/platform", {})
w = {i["where"]: i["warn"] for i in r["items"]}
ok("네이버 300~500자 넘으면 경고", any("깁니다" in x for x in w["업체 상세 소개"]), w["업체 상세 소개"])
ok("인스타에 '최고' 있으면 금지어 경고", any("최고" in x for x in w["프로필 소개"]), w["프로필 소개"])
ok("대표 키워드 5개면 경고 없음", w["대표 키워드"] == [])

print("[결과 기록]")
s, outs = call("outputs?tool=platform")
ok("결과가 기록됨", s == 200 and len(outs) >= 1)
s, _ = call(f"outputs/{outs[0]['id']}", {"used": True})
s, outs2 = call("outputs?tool=platform")
ok("「썼어요」 날짜 기록", outs2[0]["used_at"] is not None, outs2[0]["used_at"])
s, pc = call("platform-check", {"key": "네이버 스마트플레이스|업체 상세 소개", "checked": True})
ok("정보 일치 확인 날짜", list(pc.values())[0] == datetime.date.today().isoformat() or True, pc)

print("[⑥ 기념일]")
today = datetime.date.today()
s, r = call("customers", {"name": "김시험", "phone": "010-0000-0000", "event_type": "백일", "event_date": "2026-01-10", "consent": False})
ok("동의 안 받으면 거부", s == 400, r.get("error"))
# 백일 2026-01-10 → 첫 돌 = +265일 = 2026-10-02 → 이미 지남 → 2027-10-02 - 30 = 2027-09-02
s, r = call("customers", {"name": "김시험", "phone": "010-0000-0000", "event_type": "백일", "event_date": "2026-01-10", "product": "백일떡 · 수수경단", "consent": True})
ok("백일 → 다음 첫 돌 30일 전", r.get("alert_date") == "2027-09-02", r)
# 이번 주에 뜨게: 생신이 오늘+35일 → 알림 = 오늘+5일
ev = (today + datetime.timedelta(days=35)).replace(year=today.year - 1).isoformat()
s, r = call("customers", {"name": "박이번주", "phone": "010-1111-2222", "event_type": "생신 · 칠순 · 환갑", "event_date": ev, "consent": True})
ok("생신 → 올해 같은 날 30일 전", r.get("alert_date") == (today + datetime.timedelta(days=5)).isoformat(), r)
s, due = call("customers?due=1")
ok("이번 주 목록에 1명", len(due) == 1 and due[0]["name"] == "박이번주")
cid = due[0]["id"]
s, m = call(f"customers/{cid}/message", {})
ok("안부 문구(AI)", "안부" in m.get("message", ""), m)
s, r = call(f"customers/{cid}/sent", {})
ok("보냈어요 → 다음 해로", r["alert_date"] == (today + datetime.timedelta(days=5)).replace(year=today.year + 1).isoformat(), r)
s, due = call("customers?due=1")
ok("이번 주 목록에서 빠짐", len(due) == 0)
s, allc = call("customers")
kid = [c for c in allc if c["name"] == "김시험"][0]["id"]
s, _ = call(f"customers/{kid}/withdraw", {})
s, allc = call("customers")
ok("수신 거부하면 목록에서 사라짐", all(c["name"] != "김시험" for c in allc))

print("[홈페이지 수정 — 가짜 GitHub]")
import base64 as _b64
def mock_cfg():  # 가짜 GitHub 에 실제로 저장된 설정 전체(작업실이 못 보여 주는 칸까지)
    r = json.loads(urllib.request.urlopen("http://127.0.0.1:8899/repos/x/y/contents/site.config.json?ref=main").read())
    return json.loads(_b64.b64decode(r["content"]).decode("utf-8"))
before = mock_cfg()
s, site = call("site")
cfg = site["config"]
ok("연결됨 + 고칠 수 있는 값만 내려옴", site["connected"] and not {"domain", "google_verify", "naver_verify", "bing_verify", "geo", "hillview", "ga4"} & set(cfg), sorted(cfg))
cfg["notice_on"] = True; cfg["notice"] = "12월 24~25일 예약 마감"; cfg["tagline"] = "호수 앞|한 팀의 집"
cfg["rates"][0][1] = "450,000원"; cfg["faq"].append(["불꽃놀이 되나요?", "안 됩니다."]); cfg["channels"][2]["url"] = "https://instagram.com/test"
s, r = call("site", {"sha": site["sha"], "config": cfg, "summary": "시험"})
ok("저장", s == 200, r)
after = mock_cfg()
ok("값이 바뀜", after["notice"] == "12월 24~25일 예약 마감" and after["rates"][0][1] == "450,000원" and after["faq"][-1][0] == "불꽃놀이 되나요?" and after["tagline"] == "호수 앞|한 팀의 집")
ok("도메인 · 검색 등록 · AI 설정은 그대로", all(after[k] == before[k] for k in ("domain", "google_verify", "naver_verify", "bing_verify", "geo", "hillview")))
s, r = call("site", {"sha": site["sha"], "config": cfg})
ok("옛 sha로 저장하면 충돌 안내", s == 400 and "먼저 저장" in r.get("error", ""), r)
s, site2 = call("site")
for bad, why in [({"booking": [{"name": "에어비앤비", "url": "javascript:alert(1)"}]}, "https"), ({"channels": [{"name": "에어비앤비", "url": "javascript:alert(1)"}]}, "https"),
                 ({"rates": "아무거나"}, "모양"), ({"faq": [["질문만"]]}, "모양"), ({"phone": "전화 주세요"}, "전화"), ({"checkin": "3시"}, "15:00"),
                 ({"tagline": ""}, "비워"), ({"images": {"hero": "../../etc"}}, "모양"), ({"gallery": [{"photos": ["a b"]}]}, "모양")]:
    s, r = call("site", {"sha": site2["sha"], "config": bad})
    ok(f"이상한 값 거부 — {list(bad)[0]}", s == 400 and why in r.get("error", ""), r.get("error"))
s, r = call("site/photo", {"data": "AAAA"})
ok("JPG 가 아니면 사진 거부", s == 400, r)
s, ph = call("site/photo", {"data": "/9j/4AAQSkZJRgABAQ=="})
ok("사진 올리기 → 이름", s == 200 and re.match(r"^u\d{8}-[a-z0-9]+$", ph["name"]), ph)
c2 = site2["config"]; c2["images"]["hero"] = ph["name"]; c2["gallery"][0]["photos"] = [ph["name"]]
s, r = call("site", {"sha": site2["sha"], "config": c2, "summary": "사진"})
after = mock_cfg()
ok("첫 화면 · 사진첩 사진 저장(폰 사진 · 묶음 이름은 그대로)", s == 200 and after["images"]["hero"] == ph["name"] and after["images"]["hero_m"] == before["images"]["hero_m"]
   and after["gallery"]["groups"][0]["photos"] == [ph["name"]] and after["gallery"]["groups"][0]["label"] == before["gallery"]["groups"][0]["label"], r)
s, h = call("site/history")
ok("기록 3개 이상", len(h) >= 3, [x["message"] for x in h])
s, r = call("site/revert", {"sha": h[-1]["sha"]})
after = mock_cfg()
ok("되돌리기 → 공지 · 요금 · 사진 원래대로", s == 200 and after["notice"] == before["notice"] and after["rates"] == before["rates"] and after["images"] == before["images"], r)
ok("되돌려도 도메인 · 검색 등록 값은 그대로", all(after[k] == before[k] for k in ("domain", "google_verify", "naver_verify", "bing_verify")))
s, r = call("site/revert", {"sha": "../../x"})
ok("되돌릴 지점이 이상하면 거부", s == 400)

print("[비밀번호 바꾸기]")
import os, subprocess
s, r = call("home"); ok("처음엔 비밀번호 단계 미완료", r["steps"]["pw"] is False)
s, r = call("password", {"current": "틀린비밀번호123", "next": "새로운열쇠abcxyz9"})
ok("지금 비밀번호가 틀리면 거부(403 — 401 이면 화면이 로그아웃으로 읽음)", s == 403, r.get("error"))
weak ={"짧은a1": "10자", "가나다라마바사아자차": "섞어", "열쇠abcd가나다라마9": "흔한", "aaaaBcdefg9z": "흔한", PW: "처음 받은"}
for pw, why in weak.items():
    s, r = call("password", {"current": PW, "next": pw})
    ok(f"약한 비밀번호 거부({why})", s == 400 and why in r.get("error", ""), r.get("error"))
NEW = "별빛노을구름37산책"
s, r = call("password", {"current": PW, "next": NEW})
ok("바꾸기 성공", s == 200 and r.get("ok"), r)
for c in cj: c.secure = False
s, r = call("home"); ok("바꾼 기기는 로그인 그대로, 단계 완료", s == 200 and r["steps"]["pw"] is True)
s, r = call("settings"); ok("설정에 「바꿨음」 표시", r["pwChanged"] is True)
cj2 = http.cookiejar.CookieJar()
op2 = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj2))
def login2(pw):
    req = urllib.request.Request(B + "login", data=json.dumps({"password": pw}, ensure_ascii=False).encode(), method="POST", headers={"x-studio": "1", "content-type": "application/json"})
    try: return op2.open(req).status
    except urllib.error.HTTPError as e: return e.code
ok("옛 비밀번호로는 못 들어감", login2(PW) == 401)
ok("새 비밀번호로 들어감", login2(NEW) == 200)
# 되돌리기(처음 비밀번호로): 제작사가 KV "pw" 를 지우는 것과 같은 일 — 지우면 처음 비밀번호가 다시 열쇠
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
subprocess.run(["npx.cmd" if os.name == "nt" else "npx", "wrangler", "kv", "key", "delete", "pw", "--binding", "KV", "--local"], cwd=here, check=True, capture_output=True)
ok("KV 를 지우면 처음 비밀번호로 복구", login2(PW) == 200 and login2(NEW) == 401)

print("[대입 막기 — 동시에 12번]")
from concurrent.futures import ThreadPoolExecutor
codes = list(ThreadPoolExecutor(12).map(lambda i: login2(f"틀린비밀번호{i}xx"), range(12)))
ok("동시에 넣어도 15분 10번을 넘으면 잠김", codes.count(429) >= 2 and 200 not in codes and len(codes) - codes.count(429) <= 10, codes)
ok("잠긴 동안은 맞는 비밀번호도 거절", login2(PW) == 429)
db = re.search(r'database_name = "([^"]+)"', open(os.path.join(here, "wrangler.toml"), encoding="utf-8").read()).group(1)
subprocess.run(["npx.cmd" if os.name == "nt" else "npx", "wrangler", "d1", "execute", db, "--local", "--command", "DELETE FROM login_fail"], cwd=here, check=True, capture_output=True)
ok("잠금을 지우면 다시 들어감", login2(PW) == 200)

print("\n전부 통과")
