"""AI 도구 ⑦~⑩ + 소식 올리기 시험(로컬 wrangler pages dev :8814 + 가짜 서버 :8899). 실패하면 멈춤.
python -X utf8 tests/ai_tools_test.py <.dev.vars 비밀번호>"""
import base64, json, sys, struct, urllib.request, http.cookiejar

B = "http://127.0.0.1:8813/api/studio/"
cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))


def call(path, body=None):
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    req = urllib.request.Request(B + path, data=data, method="POST" if data else "GET", headers={"x-studio": "1", "content-type": "application/json"})
    try:
        r = op.open(req); return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")


def ok(name, cond, extra=""):
    print(("  통과 " if cond else "  실패 ") + name, extra)
    if not cond:
        sys.exit(1)


call("login", {"password": sys.argv[1]})
for c in cj:
    c.secure = False
call("key", {"key": "AIzaTEST-mock-key-0123456789"})

# 1초짜리 무음 WAV
pcm = b"\x00\x00" * 16000
wav = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, 16000, 32000, 2, 16) + b"data" + struct.pack("<I", len(pcm)) + pcm
a64 = base64.b64encode(wav).decode()

print("[⑦ 자막]")
s, r = call("tool/subtitle", {"audio": a64, "dur": 2.2})
ok("200", s == 200, r)
ok("끝 < 시작인 줄은 버림", len(r["cues"]) == 2, r["cues"])
ok("끝 시각은 장면 길이로 자름", r["cues"][1]["end"] == 2.2, r["cues"][1])
s, r = call("tool/subtitle", {"audio": "<script>", "dur": 2})
ok("이상한 소리 데이터는 거절", s == 400, r)

print("[⑧ 썸네일]")
s, r = call("tool/thumb", {"frames": [a64[:100]] * 3, "topic": ""})
ok("best는 장면 수 안으로", s == 200 and r["best"] == 2, r)
ok("큰 글씨 3안", len(r["titles"]) == 3)
s, r = call("tool/thumb", {"frames": []})
ok("장면 없으면 거절", s == 400)

print("[⑨ 올릴 글]")
s, r = call("tool/upload-text", {"topic": "답례품 포장"})
ok("제목 3안", s == 200 and len(r["titles"]) == 3, r)
ok("금지어 '최고' 경고", "최고" in r["banned"], r["banned"])

print("[⑩ 소식 글]")
s, r = call("tool/news", {"memo": "12월 단체답례품 예약 시작"})
c = r["content"]
ok("스크립트 · 속성 · 링크 제거", "script" not in c and "onclick" not in c and "class=" not in c and "<a" not in c and "style" not in c, c)
ok("허용 태그는 남음", "<p>" in c and "<h2>" in c, c)
ok("태그의 # 제거", r["tags"][0] == "안양답례품", r["tags"])

print("[소식 → 홈페이지]")
before = json.loads(urllib.request.urlopen("http://127.0.0.1:8899/__posts").read())
s, r = call("site/post", {"title": "안양 송년회 답례품 예약", "summary": "요약", "tags": ["안양답례품"],
                          "content": c + '<p onclick="x">추가 <img src=x onerror=alert(1)></p>', "photos": [base64.b64encode(b"\xff\xd8fakejpg").decode()]})
ok("200 · 다음 번호", s == 200 and r["id"] == str(max(int(x["id"]) for x in before) + 1), r)
after = json.loads(urllib.request.urlopen("http://127.0.0.1:8899/__posts").read())
new = next(x for x in after if x["id"] == r["id"])
ok("한 편 늘어남", len(after) == len(before) + 1)
ok("사진은 첫 문단 뒤", new["content"].index("</p>") + 4 == new["content"].index('<p><img src="../images/posts/n'), new["content"][:200])
ok("짧은 요약은 본문 앞부분으로", len(new["summary"]) >= 40, new["summary"])
ok("본문 이미지 꼼수 제거", "onerror" not in new["content"] and new["content"].count("<img") == 1, new["content"])
import re
s, r = call("site/post", {"title": "닫히지 않은 태그 시험", "content": "<p>" + "가" * 40 + '</p><img src=x onerror=alert(1) <a title=">" onclick="y">링크</a><!--<svg onload=z>-->'})
nw = next(x for x in json.loads(urllib.request.urlopen("http://127.0.0.1:8899/__posts").read()) if x["id"] == r["id"])
ok("닫히지 않은 태그 · 따옴표 꼼수는 글자로(속성 달린 태그 0)", re.search(r"<[a-zA-Z][^<>]*=", nw["content"]) is None and "&lt;img" in nw["content"], nw["content"])
s, r = call("site/post", {"title": "", "content": "<p>짧음</p>"})
ok("제목 · 본문 없으면 거절", s == 400)
print("모두 통과")
