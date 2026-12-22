# 把 art_src 的 Gemini 原圖轉成遊戲素材:python tools/prep.py
# art_src/角色動作表/<id>_sheet.png(2x2:正面待機、正面揮拍、背面待機、背面揮拍)
# art_src/大絕特寫/<id>_ult.png、art_src/劇情圖卡/story1..5.png、art_src/球場/court_<場地>.png
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'art_src', ROOT / 'assets'
IDS = 'rooster hen egg turkey chick fried roast muscle fat'.split()

def key(im):
    a = np.asarray(im.convert('RGB')).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.maximum(r, b); dom = g - m
    alpha = np.clip((90 - dom) / 50, 0, 1)
    a[..., 1] = np.where(dom > 0, m + np.minimum(dom, 12) * .3, g)
    return Image.fromarray(np.dstack([a, alpha * 255]).clip(0, 255).astype(np.uint8), 'RGBA')

art = {}
for i in IDS:
    e = {}
    sheet = SRC / '角色動作表' / f'{i}_sheet.png'
    if sheet.exists():
        im = Image.open(sheet); w, h = im.size
        for n, (cx, cy) in {'fi': (0, 0), 'fs': (1, 0), 'bi': (0, 1), 'bs': (1, 1)}.items():
            q = key(im.crop((cx * w // 2, cy * h // 2, (cx + 1) * w // 2, (cy + 1) * h // 2)))
            mask = q.getchannel('A').point(lambda v: 255 if v > 60 else 0)
            q = q.crop(mask.getbbox())
            A = np.asarray(q)[..., 3] > 60
            legs = np.nonzero(A[int(A.shape[0] * .72):].any(0))[0]
            q.save(OUT / f'{i}_{n}.webp', quality=90)
            e[n] = {'src': f'assets/{i}_{n}.webp', 'w': q.width, 'h': q.height, 'ax': round(float(legs.min() + legs.max()) / 2, 1)}
    if (SRC / '大絕特寫' / f'{i}_ult.png').exists():
        Image.open(SRC / '大絕特寫' / f'{i}_ult.png').convert('RGB').save(OUT / f'{i}_ult.webp', quality=82)
        e['ult'] = f'assets/{i}_ult.webp'
    if e: art[i] = e
story = {}
for f in sorted((SRC / '劇情圖卡').glob('story*.png')):
    Image.open(f).convert('RGB').save(OUT / f'{f.stem}.webp', quality=82); story[f.stem] = f'assets/{f.stem}.webp'
court = {}
for f in sorted((SRC / '球場').glob('court_*.png')):
    Image.open(f).convert('RGB').save(OUT / f'{f.stem}.webp', quality=84); court[f.stem[6:]] = f'assets/{f.stem}.webp'
(OUT / 'art.js').write_text('window.ART=' + json.dumps(art) + ';\nwindow.STORY_ART=' + json.dumps(story) + ';\nwindow.COURT_ART=' + json.dumps(court) + ';\n', encoding='utf-8')
print({k: list(v) for k, v in art.items()}, list(story), list(court))
