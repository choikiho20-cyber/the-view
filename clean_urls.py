# 12/11 배포 직전 dist 안 절대주소에서 .html 을 뗀다 (house.html → house, index.html → /).
# 왜: Cloudflare Pages 가 .html 주소를 308 로 떼어 내서 canonical·사이트맵이 .html 이면 구글이 색인에서 뺀다.
# 왜 build 가 아니라 여기서: 글해줌 발행기가 견본 글을 'posts/\d+\.html' 정규식으로 복제한다(sotong-marketing/.github/clean_urls.py 와 같은 방식).
# 쓰는 법: python -X utf8 clean_urls.py dist https://theviewpension.co.kr
import pathlib
import re
import sys


def clean(text, domain):
    url = re.compile(re.escape(domain) + r"/[^\s\"'<>()]*?\.html(?![\w.])")
    return url.sub(lambda m: m.group(0)[:-10] if m.group(0).endswith("/index.html") else m.group(0)[:-5], text)


if __name__ == "__main__":
    d = "https://theviewpension.co.kr"
    assert clean(f'href="{d}/posts/1.html"', d) == f'href="{d}/posts/1"'
    assert clean(f"<loc>{d}/house.html</loc>", d) == f"<loc>{d}/house</loc>"
    assert clean(f"{d}/index.html", d) == f"{d}/"
    assert clean(f"{d}/studio/index.html", d) == f"{d}/studio/"
    assert clean(f"{d}/og.jpg", d) == f"{d}/og.jpg"
    root, domain = pathlib.Path(sys.argv[1]), sys.argv[2].rstrip("/")
    n = 0
    for f in root.rglob("*"):
        if f.suffix in (".html", ".xml", ".txt") and f.is_file():
            t = f.read_text(encoding="utf-8")
            c = clean(t, domain)
            if c != t:
                f.write_text(c, encoding="utf-8")
                n += 1
    print(f"clean_urls: {n} files")
