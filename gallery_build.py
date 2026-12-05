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


def render(ROOT, DIST, cfg, base, name, prep):
    """→ (본문 HTML, ImageGallery JSON-LD, 사진 수, 묶음 이름들). config 에 gallery 가 없으면 None."""
    gc = cfg.get("gallery")
    if not gc:
        return None
    groups = [{"label": g["label"], "building": g.get("building", ""), "text": g.get("text", ""),
               "items": [(f"images/{s}", prep(s)) for s in g.get("photos", [])]} for g in gc["groups"]]
    src_root = ROOT / "gallery"
    if src_root.exists():
        cache, out = ROOT / "_gallery_cache", DIST / "images" / "g"
        cache.mkdir(exist_ok=True)
        out.mkdir(parents=True, exist_ok=True)
        for f in sorted(p for p in src_root.rglob("*") if p.suffix.lower() in EXT):
            parts = [_num(x) for x in f.relative_to(src_root).parts[:-1]]
            if not parts:
                print(f"  사진첩: 묶음 폴더 밖이라 건너뜀 — {f.name}")
                continue
            building, label = (parts[0], parts[1]) if len(parts) > 1 else ("", parts[0])
            g = next((x for x in groups if x["label"] == label and x["building"] == building), None)
            if g is None:
                g = {"label": label, "building": building, "text": "", "items": []}
                groups.append(g)
            stem, size = _web(f, out, cache)
            g["items"].append((f"images/g/{stem}", size))
    groups = [g for g in groups if g["items"]]
    if not groups:
        return None

    title = lambda g: f'{g["building"]} · {g["label"]}' if g["building"] else g["label"]
    # 위쪽 고르는 띠: 동이 있으면 동 이름 뒤에 그 동의 묶음들
    chips, last = "", None
    for i, g in enumerate(groups):
        if g["building"] and g["building"] != last:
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

    body = (f'<div class="wrap phead"><h1>{escape(gc["title"])}</h1><p class="lead">{escape(gc["lead"])}</p></div>'
            f'<nav class="chips" aria-label="사진 묶음"><div class="wrap">{chips}</div></nav>{secs}')
    ld = {"@context": "https://schema.org", "@type": "ImageGallery", "name": f"{name} 사진첩", "url": f"{base}/gallery.html", "image": objs[:200]}
    return body, ld, n, [title(g) for g in groups]
