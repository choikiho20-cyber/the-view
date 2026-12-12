# -*- coding: utf-8 -*-
"""사장님 작업실(/studio/) 조립 — build.py 끝에서 STUDIO=1 일 때만 부른다(Cloudflare 배포용 빌드).
dist/studio 복사 + 가게 정보 한 장(site-data.json: 홈페이지와 같은 site.config.json 이 원천) + 보안 머리글(_headers).
GitHub Pages 견본 빌드에는 작업실을 올리지 않는다(Pages 는 서버 기능이 없어 화면만 덩그러니 노출되기 때문)."""
import json
import re
import shutil

import sec_headers

STUDIO_HEADERS = """
/studio/*
  ! Content-Security-Policy
  ! Referrer-Policy
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-store
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
/api/*
  X-Robots-Tag: noindex, nofollow
"""
EVENT_TYPES = ["생신 · 칠순 · 환갑", "돌", "생일", "결혼기념일", "동창회 · 친목 모임", "가족 여행", "기타"]
SKIP_TODO = ("도메인", "GA4", "구글 서치콘솔", "네이버 서치어드바이저", "위도", "지번", "사진")  # 제작사 몫 — 사장님 화면에는 안 보임


def _won(s):
    """'1명당 30,000원 (현장 결제)' → '30,000원'. 금액이 없고 '무료'면 '무료'."""
    m = re.search(r"\d{1,3}(?:,\d{3})+\s*원", s or "")
    return m.group(0).replace(" ", "") if m else ("무료" if "무료" in (s or "") else "")


def _gallery_counts(root, cfg):
    lock = root / "gallery.lock.json"
    if not lock.exists() or not cfg.get("gallery"):
        return []
    n = {(b, l): len(stems) for b, l, stems in json.loads(lock.read_text(encoding="utf-8"))}
    return [n.get((g.get("building", ""), g["label"]), 0) for g in cfg["gallery"]["groups"]]


def build(root, dist, cfg, base, todo_list, menu_pages):
    a, cap, name, phone = cfg["address"], cfg["capacity"], cfg["name"], cfg["phone"]
    addr = f"{a['region']} {a['city']} {a['street']}"
    chans = [{"name": c["name"], "label": c.get("label", c["name"]), "url": c["url"]} for c in cfg["channels"] if c["url"]]
    book = [b for b in cfg.get("booking", []) if b["url"]]  # 예약 사이트(에어비앤비·야놀자 등)가 있는 집만
    insta = next((c["url"] for c in chans if c["name"] == "인스타그램"), "")
    hours = f"입실 {cfg['checkin']} · 퇴실 {cfg['checkout']}"
    rooms = ", ".join(r[0] for r in cfg["house_rooms"])
    hv = cfg.get("hillview")  # 힐뷰동 — 따로 예약하는 다른 건물. 글 쓰는 AI가 섞지 않게 동 이름을 붙여 넘긴다
    if hv:
        rooms = f"더뷰동: {rooms} / 힐뷰동: " + ", ".join(r[0] for r in hv["rooms"])
    prices = ", ".join(f"{k} {v}" for k, v in cfg["rates"] if v) + ("; " if any(v for _, v in cfg["rates"]) else "") + ", ".join(f"{k} {v}" for k, v in cfg["extras"])
    booking = " · ".join([f"{b['name']} {b['url']}" for b in book] + ([f"전화 {phone}"] if phone else []))
    if hv:
        prices = f"더뷰동 — {prices} / 힐뷰동 — " + ", ".join(f"{k} {v}" for k, v in hv["extras"])
        booking = f"더뷰동: {booking} / 힐뷰동: 에어비앤비 {hv['airbnb']}"
    shop = {
        "name": name, "tagline": cfg.get("hero_sub") or cfg["tagline"].replace("|", " "), "region": f"{a['region']} {a['city']} {a['street'].split()[0]}",
        "address": addr, "phone": phone, "hours": hours, "closed_days": "예약제 (하루 한 팀)", "directions": addr,
        "signature": f"더뷰동: 대지 {cfg['site_area']} · 집 {cfg['house_area']} 독채, 기준 {cap['base']}명 · 최대 {cap['max']}명"
                     + (f" / 힐뷰동: 이벤트룸이 있는 독채, 기준 {hv['base']}명 · 최대 {hv['max']}명, 침실 {hv['bedrooms']}개 · 욕실 {hv['baths']}개 (두 동은 따로 예약)" if hv else ""),
        "menu": rooms, "prices": prices, "strengths": ", ".join(k for k, _ in cfg["extras"]),
        "rules": ("더뷰동 — " if hv else "") + " · ".join(f"{k}: {v}" for k, v in cfg["rules"]) + (" / 힐뷰동 — " + " · ".join(f"{k}: {v}" for k, v in hv["rules"] + hv["pet"]) if hv else ""), "booking": booking, "booking_url": book[0]["url"] if book else "",
        "kakao": "", "instagram": insta, "homepage": cfg["domain"].rstrip("/"), "menu_url": f"{base}/house.html",
    }
    data = {
        **shop, "ai": cfg["ai"], "base": base, "admin_url": f"{base}/admin.html" if (dist / "admin.html").exists() else "",
        "todo": [t for t in dict.fromkeys(todo_list) if not t.startswith(SKIP_TODO)],
        "shop_rows": [[k, v] for k, v in (("상호", name), ("한 줄 소개", shop["tagline"]), ("주소", addr), ("전화", phone), ("입실 · 퇴실", hours),
                                          ("운영", shop["closed_days"]), ("공간", rooms), ("요금", prices), ("예약 · 문의", booking), ("인스타그램", insta))],
        "menu_items": [{"id": f"x{i}", "name": k} for i, (k, _) in enumerate(cfg["extras"])],
        "products": [{"id": f"r{i}", "name": k, "desc": f"1박 기준 · 기준 {cap['base']}명 포함", "price": v} for i, (k, v) in enumerate(cfg["rates"])]
                    + [{"id": f"x{i}", "name": k, "desc": v, "price": _won(v)} for i, (k, v) in enumerate(cfg["extras"])],
        "pages": [{"label": label, "url": f"{base}/{f}"} for f, label in menu_pages],
        "channels": chans,
        "event_types": EVENT_TYPES,
        # 사진첩 묶음마다 제작사가 넣어 둔(gallery/ 폴더) 사진 수 — 편집기는 사장님이 넣는 사진만 보여 주므로 「이미 N장」으로 안심시킨다
        "gallery_counts": _gallery_counts(root, cfg),
    }
    admin = ("admin.html",) if (dist / "admin.html").exists() else ()  # 관리 화면이 있으면 사이트 CSP 에서 빼고 관리 전용 CSP 를 준다
    shutil.copytree(root / "studio", dist / "studio")
    (dist / "studio" / "site-data.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    # 보안 머리글 A+: 바깥 화면 전체(/*)는 지문 CSP, 작업실(/studio/*)·api 는 따로 — sec_headers 가 _headers 를 새로 쓰므로 뒤에 붙인다.
    sec_headers.write(dist, style="https://fonts.googleapis.com https://cdn.jsdelivr.net", font="https://fonts.gstatic.com https://cdn.jsdelivr.net", admin=admin,
                      handler_allow={"this.media='all'"})  # 템플릿의 인라인 이벤트는 글꼴 지연 로딩 한 줄뿐 — 다른 on…= 은 막힌다
    with open(dist / "_headers", "a", encoding="utf-8") as fh:
        fh.write(STUDIO_HEADERS)
    robots = dist / "robots.txt"
    robots.write_text(robots.read_text(encoding="utf-8").replace("Disallow: /admin.html\n", "Disallow: /admin.html\nDisallow: /studio/\nDisallow: /api/\n", 1), encoding="utf-8")
    print("작업실: dist/studio + site-data.json + _headers (STUDIO=1)")
