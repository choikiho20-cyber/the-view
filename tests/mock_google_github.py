"""로컬 시험용 가짜 서버 — 제미나이 REST·파일 업로드와 GitHub Contents API 흉내. (프로젝트에 넣지 않음)
python -X utf8 mock_google_github.py <site.config.json 경로> [port]"""
import base64, hashlib, json, sys, re, datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CFG_PATH = sys.argv[1]
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8899
files = {"site.config.json": open(CFG_PATH, "rb").read()}
import os
_pj = os.path.join(os.path.dirname(os.path.abspath(CFG_PATH)), "posts.json")
if os.path.exists(_pj):
    files["posts.json"] = open(_pj, "rb").read()
history = []  # (sha, message, content)
sha = lambda b: hashlib.sha1(b).hexdigest()
history.append((sha(files["site.config.json"]), "처음", files["site.config.json"]))
LOG = []


def answer(prompt):
    if '자막으로 받아 적으세요' in prompt:
        return {'cues': [{'start': 0.0, 'end': 1.5, 'text': '피스타치오 페이스트도'}, {'start': 1.5, 'end': 99, 'text': '직접 만듭니다'}, {'start': 2, 'end': 1, 'text': '거꾸로'}]}
    if '썸네일로 가장 좋은 장면' in prompt:
        return {'best': 9, 'why': '상품이 크게 보임', 'titles': ['송년회 답례품\n100개 포장', '두쫀쿠\n직접 만들어요', '세 번째']}
    if '"hashtags"' in prompt:
        return {'titles': ['안양 단체답례품 포장', '두번째', '세번째'], 'youtube': '설명 최고', 'instagram': '캡션', 'hashtags': '#안양 #답례품'}
    if '「소식」 글을 써 주세요' in prompt:
        return {'title': '안양 송년회 답례품 예약', 'summary': '요약', 'tags': ['#안양답례품', '송년회'], 'content': '<p class="x" onclick="alert(1)">12월 단체답례품 예약을 받습니다. 2주 전까지 예약해 주세요.</p><script>alert(2)</script><h2 style="c">언제까지?</h2><p>2주 전 <a href="http://evil">링크</a></p>'}
    if "연결 시험" in prompt:
        return {"ok": True}
    if "[만들 항목]" in prompt:
        return ["고은떡공방은 제천 청전동의 100% 예약제 앙금플라워 떡케이크 공방입니다. " * 15, "제천떡케이크, 제천답례떡, 앙금플라워, 돌떡, 칠순떡케이크",
                "카카오맵 소개 " * 20, "구글 소개 " * 40, "Goeun is a reservation-only rice cake studio in Jecheon. " * 5, "당근 소개 " * 25,
                "인스타 소개 최고의 떡", "블로그 소개 " * 25, "유튜브 소개 " * 50]
    if '"structure"' in prompt:
        ref = prompt.split("[참고 글]\n", 1)[1][:300] if "[참고 글]\n" in prompt else ""
        return {"structure": "제목: 지역+상품\n도입: 사연", "draft": "제천 칠순 떡케이크 이야기\n\n" + ref + " [사장님 경험] [사진1]", "photos": "[사진1] 완성 케이크 정면"}
    if '"analysis"' in prompt:
        return {"analysis": "첫 3초에 완성품", "shots": "1 | 0-2초 | 완성 꽃 | 위에서 | 짜는 소리", "hooks": "이게 떡이라고?\n꽃잎 하나씩\n칠순 선물", "caption": "캡션\n#제천 #떡케이크"}
    if "키워드 자동응답" in prompt:
        return [{"keyword": "웰컴 메시지", "answer": "안녕하세요 고은떡공방입니다."}, {"keyword": "주문, 예약", "answer": "예약은 [확인] 으로 해 주세요."}]
    if '{"a": "...", "b": "..."}' in prompt:
        return {"a": "다정한 답글입니다. 칠순 축하드려요.", "b": "담백한 답글입니다."}
    if "안부 메시지" in prompt:
        return "안녕하세요, 고은떡공방입니다. 곧 첫 돌이네요. 안부 전합니다."
    return {"ok": True}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def send(self, code, obj=None, headers=None):
        b = json.dumps(obj, ensure_ascii=False).encode() if obj is not None else b""
        self.send_response(code)
        self.send_header("content-type", "application/json")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.send_header("content-length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def body(self):
        n = int(self.headers.get("content-length") or 0)
        return self.rfile.read(n) if n else b""

    def do_GET(self):
        p = self.path
        LOG.append(("GET", p))
        if p.startswith("/v1beta/files/"):
            return self.send(200, {"name": p[8:], "uri": "https://mock/" + p[8:], "mimeType": "video/mp4", "state": "ACTIVE"})
        m = re.match(r"/repos/[^/]+/[^/]+/contents/site\.config\.json\?ref=(\w+)", p)
        if m:
            ref = m.group(1)
            content = files["site.config.json"] if ref == "main" else next(c for s, _, c in history if s == ref)
            return self.send(200, {"sha": sha(content), "content": base64.b64encode(content).decode()})
        m2 = re.match(r"/repos/[^/]+/[^/]+/contents/(.+?)\?ref=main", p)
        if m2 and m2.group(1) in files:
            c = files[m2.group(1)]
            return self.send(200, {"sha": sha(c), "content": base64.b64encode(c).decode()})
        if p == "/__posts":
            return self.send(200, json.loads(files.get("posts.json", b"[]")))
        if "/commits?" in p:
            return self.send(200, [{"sha": s, "commit": {"message": msg, "author": {"date": "2026-11-09T10:00:00Z"}}} for s, msg, _ in reversed(history)])
        if p == "/__log":
            return self.send(200, LOG[-40:])
        self.send(404, {})

    def do_DELETE(self):
        LOG.append(("DELETE", self.path))
        self.send(200, {})

    def do_POST(self):
        p = self.path
        b = self.body()
        LOG.append(("POST", p, len(b)))
        if ":generateContent" in p:
            if (self.headers.get("x-goog-api-key") or "").startswith("BAD"):
                return self.send(400, {"error": {"message": "API key not valid"}})
            req = json.loads(b)
            prompt = "".join(x.get("text", "") for x in req["contents"][0]["parts"])
            ans = answer(prompt)
            text = ans if isinstance(ans, str) else json.dumps(ans, ensure_ascii=False)
            return self.send(200, {"candidates": [{"content": {"parts": [{"text": text}]}}]})
        if p == "/upload/v1beta/files":
            return self.send(200, {}, {"x-goog-upload-url": f"http://127.0.0.1:{PORT}/upload-session"})
        if p == "/upload-session":
            return self.send(200, {"file": {"name": "files/abc123", "uri": "https://mock/files/abc123", "mimeType": "video/mp4", "state": "PROCESSING"}})
        self.send(404, {})

    def do_PUT(self):
        p = self.path
        req = json.loads(self.body())
        LOG.append(("PUT", p, req.get("message")))
        m = re.match(r"/repos/[^/]+/[^/]+/contents/(.+)", p)
        name = m.group(1)
        content = base64.b64decode(req["content"])
        if name == "site.config.json":
            if req.get("sha") != sha(files[name]):
                return self.send(409, {"message": "sha mismatch"})
            files[name] = content
            history.append((sha(content), req["message"], content))
        else:
            files[name] = content
        self.send(200, {"content": {"sha": sha(content)}})


ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
