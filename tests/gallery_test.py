"""사진첩 시험 — USB 원본 폴더 규칙·방향·위치정보 제거·캐시. python -X utf8 tests/gallery_test.py (실패하면 assert 로 멈춤)"""
import sys, tempfile
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import gallery_build

with tempfile.TemporaryDirectory() as t:
    root, dist = Path(t) / "site", Path(t) / "dist"
    (dist / "images").mkdir(parents=True)
    src = root / "gallery" / "02 거실"
    src.mkdir(parents=True)
    # 폰 사진 흉내: 가로로 저장 + 「90도 돌려서 보라」 표시 + 촬영 위치(GPS)
    ex = Image.Exif()
    ex[0x0112] = 6
    ex.get_ifd(0x8825)[2] = (37.0, 0.0, 0.0)
    Image.new("RGB", (400, 300), "white").save(src / "a.jpg", exif=ex)
    (root / "gallery" / "더뷰동" / "01 침실").mkdir(parents=True)
    Image.new("RGB", (300, 300), "gray").save(root / "gallery" / "더뷰동" / "01 침실" / "b.png")
    (root / "gallery" / "묶음밖.jpg").write_bytes((src / "a.jpg").read_bytes())

    cfg = {"gallery": {"title": "t", "lead": "l", "groups": [{"label": "거실", "text": "x", "photos": ["front"]}]}}
    body, ld, n, labels = gallery_build.render(root, dist, cfg, "https://ex", "집", lambda s: (1600, 1067))

    assert n == 3, n                                   # config 1장 + 원본 2장(묶음 밖 사진은 건너뜀)
    assert labels == ["거실", "더뷰동 · 침실"], labels   # 번호 떼고, 같은 이름은 config 묶음에 합치고, 동 폴더는 「동 · 묶음」
    out = sorted((dist / "images" / "g").glob("*.webp"))
    assert len(out) == 6, out                          # 원본 2장 × 3크기
    with Image.open([p for p in out if not p.stem.endswith(("-400", "-800"))][0]) as big:
        assert not big.getexif(), "위치정보가 남음"
    assert 'width="300" height="400"' in body, "폰 방향대로 세로로 안 돌아감"
    assert body.count("data-full") == 3 and 'fetchpriority="high"' in body and 'loading="lazy"' not in body.split("data-full")[1]
    assert ld["@type"] == "ImageGallery" and len(ld["image"]) == 3
    before = {p.name: p.stat().st_mtime for p in (root / "_gallery_cache").glob("*.webp")}
    gallery_build.render(root, dist, cfg, "https://ex", "집", lambda s: (1600, 1067))
    assert before == {p.name: p.stat().st_mtime for p in (root / "_gallery_cache").glob("*.webp")}, "두 번째 빌드에서 다시 줄임(캐시 안 씀)"
    assert gallery_build.render(root, dist, {}, "https://ex", "집", None) is None

print("사진첩 시험 전부 통과")
