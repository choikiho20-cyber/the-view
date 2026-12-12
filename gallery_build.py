# -*- coding: utf-8 -*-
"""사진첩(gallery.html) — 손님께 링크 하나만 보내면 쭉 둘러보고 고르게 하는 페이지. build.py 가 render() 를 부른다.

사진이 들어오는 곳 두 군데:
  1) site.config.json "gallery"."groups"[].photos — images/ 에 이미 있는 사진 이름(견본용)
  2) gallery/ 폴더의 원본(사장님 USB 사진). 폴더 이름이 곧 묶음 이름이다.
       gallery/거실/*.jpg              → 「거실」 묶음
       gallery/더뷰동/거실/*.jpg       → 「더뷰동 · 거실」 (동이 둘 이상인 집)
     앞에 붙인 번호(「01 풍경」)는 순서용이라 화면에서 뗀다. config 에 없는 이름이면 새 묶음으로 뒤에 붙는다.
원본은 저장소에 올리지 않는다(.gitignore) — 폰 사진에는 촬영 위치(GPS)가 들어 있고 용량이 크다.
화면에는 webp 1600·800·400 으로 줄인 것만 나간다(EXIF 를 옮기지 않으므로 위치 정보도 빠진다).
한 번 줄인 사진은 _gallery_cache/ 에 두고 다음 빌드부터는 복사만 한다(사진 수백 장이어도 빠르게)."""
import hashlib
import json
import re
import shutil
from html import escape

from PIL import Image, ImageOps

EXT = {".jpg", ".jpeg", ".png", ".webp"}
SIZES = ((1600, ""), (800, "-800"), (400, "-400"))
_num = lambda s: re.sub(r"^\d+[\s._-]*", "", s).strip()


def _web(src, out, cache):
    """원본 한 장 → webp 3종. (파일 이름, (가로, 세로))"""
    st = src.stat()
    stem = "g-" + hashlib.md5(f"{src.name}|{st.st_size}|{int(st.st_mtime)}".encode()).hexdigest()[:12]
    meta = cache / f"{stem}.json"
    if not meta.exists():
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")  # 폰 사진 세로·가로 방향 바로잡기
        for w, suf in SIZES:
            t = im.copy()
            t.thumbnail((w, w * 2))
            t.save(cache / f"{stem}{suf}.webp", quality=80, method=6)
        meta.write_text(json.dumps(im.size), encoding="utf-8")
    for _, suf in SIZES:
        shutil.copy(cache / f"{stem}{suf}.webp", out / f"{stem}{suf}.webp")
    return stem, tuple(json.loads(meta.read_text(encoding="utf-8")))


def render(ROOT, DIST, cfg, base, name, prep, only=None, path="gallery.html", share=None):
    """→ (본문 HTML, ImageGallery JSON-LD, 사진 수, 묶음 이름들, 첫 사진 경로). config 에 gallery 가 없으면 None.
    only="더뷰동" 이면 그 동 사진만 — 손님께 보내는 동별 페이지(링크를 열면 영화처럼 여는 첫 장면이 붙는다).
    share={"더뷰동": 주소, ...} 이면 제목 아래 「사진 보내기」 단추(폰은 공유 창, PC는 링크 복사)."""
    gc = cfg.get("gallery")
    if not gc:
        return None
    groups = [{"label": g["label"], "building": g.get("building", ""), "text": g.get("text", ""),
               "items": [(f"images/{s}", prep(s)) for s in g.get("photos", [])]} for g in gc["groups"]]
    src_root, lock = ROOT / "gallery", ROOT / "gallery.lock.json"
    cache, out = ROOT / "_gallery_cache", DIST / "images" / "g"

    def group(building, label):
        g = next((x for x in groups if x["label"] == label and x["building"] == building), None)
        if g is None:
            g = {"label": label, "building": building, "text": "", "items": []}
            groups.append(g)
        return g

    if src_root.exists():
        cache.mkdir(exist_ok=True)
        out.mkdir(parents=True, exist_ok=True)
        for f in sorted(p for p in src_root.rglob("*") if p.suffix.lower() in EXT):
            parts = [_num(x) for x in f.relative_to(src_root).parts[:-1]]
            if not parts:
                print(f"  사진첩: 묶음 폴더 밖이라 건너뜀 — {f.name}")
                continue
            building, label = (parts[0], parts[1]) if len(parts) > 1 else ("", parts[0])
            stem, size = _web(f, out, cache)
            group(building, label)["items"].append((f"images/g/{stem}", size))
        # 원본 폴더가 없는 곳(GitHub Actions — 작업실 저장 뒤 자동 배포)에서도 같은 사진첩을 짓도록 폴더 사진 목록을 남긴다.
        # 줄인 webp(_gallery_cache, 위치 정보 없음)는 저장소에 올리고, 원본(gallery/)은 계속 올리지 않는다. (파노라마뷰 12/8과 같음)
        lock.write_text(json.dumps([[g["building"], g["label"], [p[9:] for p, _ in g["items"] if p.startswith("images/g/")]]
                                    for g in groups if any(p.startswith("images/g/") for p, _ in g["items"])], ensure_ascii=False) + "\n", encoding="utf-8")
    elif lock.exists():
        out.mkdir(parents=True, exist_ok=True)
        for building, label, stems in json.loads(lock.read_text(encoding="utf-8")):
            for stem in stems:
                for _, suf in SIZES:
                    shutil.copy(cache / f"{stem}{suf}.webp", out / f"{stem}{suf}.webp")
                size = tuple(json.loads((cache / f"{stem}.json").read_text(encoding="utf-8")))
                group(building, label)["items"].append((f"images/g/{stem}", size))
    groups = [g for g in groups if g["items"] and (not only or g["building"] == only)]
    if not groups:
        return None

    title = lambda g: g["label"] if only else (f'{g["building"]} · {g["label"]}' if g["building"] else g["label"])
    # 위쪽 고르는 띠: 동이 있으면 동 이름 뒤에 그 동의 묶음들
    chips, last = "", None
    for i, g in enumerate(groups):
        if g["building"] and g["building"] != last and not only:
            chips += f'<b>{escape(g["building"])}</b>'
        last = g["building"]
        chips += f'<a href="#g{i + 1}">{escape(g["label"])}</a>'

    n, secs, objs = 0, "", []
    for i, g in enumerate(groups):
        btns = ""
        for path, (w, h) in g["items"]:
            n += 1
            alt = f"{name} {title(g)} 사진 {n}"
            load = 'fetchpriority="high"' if n == 1 else ('loading="eager"' if n <= 4 else 'loading="lazy"')  # 첫 화면 사진은 lazy 금지
            btns += (f'<button type="button" data-full="{base}/{path}.webp" aria-label="{escape(title(g))} 사진 크게 보기">'
                     f'<img src="{base}/{path}-400.webp" srcset="{base}/{path}-400.webp 400w, {base}/{path}-800.webp 800w" '
                     f'sizes="(min-width: 1024px) 25vw, 50vw" width="{w}" height="{h}" alt="{escape(alt)}" {load} decoding="async"></button>')
            objs.append({"@type": "ImageObject", "contentUrl": f"{base}/{path}.webp", "name": f"{name} {title(g)}"})
        lead = f'<p>{escape(g["text"])}</p>' if g["text"] else ""
        secs += (f'<section class="gal-sec" id="g{i + 1}"><div class="wrap"><div class="gal-head"><h2>{escape(title(g))} <small>{len(g["items"])}장</small></h2>{lead}</div>'
                 f'<div class="gal">{btns}</div></div></section>')

    first, (fw, fh) = groups[0]["items"][0]
    send = "".join(f'<button type="button" class="btn btn-line share" data-share="{escape(u)}" data-title="{escape(f"{name} {d} 사진")}">'
                   f'{escape(d) + " " if not only else ""}사진 보내기</button>'
                   for d, u in (share or {}).items() if not only or d == only)
    send = f'<div class="sends">{send}</div>' if send else ""
    if only:
        h1, lead = f"{only} 사진 {n}장", f"{name} {only}의 공간을 사진으로 먼저 둘러보세요. 사진을 누르면 크게 보이고, 옆으로 넘기면 다음 사진입니다."
        # 링크를 열면: 검은 화면 위아래 띠 사이로 첫 사진이 천천히 밝아지고 이름이 떠오른 뒤 걷힌다(누르면 바로 넘어감, CSS만으로 끝남)
        cine = (f'<div class="cine" aria-hidden="true"><img src="{base}/{first}-800.webp" srcset="{base}/{first}-800.webp 800w, {base}/{first}.webp 1600w" sizes="100vw" width="{fw}" height="{fh}" alt="" fetchpriority="high">'
                f'<p><small>{escape(name)}</small><b>{escape(only)}</b><span>사진 {n}장</span></p></div>')
    else:
        h1, lead, cine = gc["title"], gc["lead"], ""
    body = (f'{cine}<div class="wrap phead"><h1>{escape(h1)}</h1><p class="lead">{escape(lead)}</p>{send}</div>'
            f'<nav class="chips" aria-label="사진 묶음"><div class="wrap">{chips}</div></nav>{secs}')
    ld = {"@context": "https://schema.org", "@type": "ImageGallery", "name": f"{name} {only + ' ' if only else ''}사진첩", "url": f"{base}/{path}", "image": objs[:200]}
    return body, ld, n, [title(g) for g in groups], first
