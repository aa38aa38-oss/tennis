# 把 art_src 的 Gemini 原圖轉成遊戲素材:python tools/prep.py(只換圖卡時加 cards,幾秒就好)
# art_src/角色動作表/<id>_sheet.png(2x2:正面待機、正面揮拍、背面待機、背面揮拍)
# art_src/跑步動作表/<id>_run.png(2x2,側面向右:騰空、落地、過膝、蹬地)
# art_src/殺球動作表/<id>_smash.png(2x2,背面:跑步右腳、跑步左腳、跳起舉拍、揮拍砸下)
# art_src/大絕特寫/<id>_ult.png、art_src/劇情圖卡/story1..5.png、art_src/過關圖卡/clear<第幾關>a|b.png、art_src/球場/court_<場地>.png
import json, re, sys
from concurrent.futures import ProcessPoolExecutor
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

# 跑步 r0-r3、背面跑 b0-b1、殺球 j0-j1 合成一張 assets/<id>_move.webp
FLIP = {'egg': 'b', 'turkey': 'bj', 'chick': 'i', 'roast': 'i'} # 左右翻轉,讓每個動作的球拍在同一手(i 站立背面、b 背面跑、j 殺球)
LEGSWAP = {'fat': (356, -6)}          # 兩格抬同一隻腳:第二格從這個高度以下改用第一格的鏡像(高度, 左右對齊)
CELL, MS = 512, .8

def cells(path):
    im = key(Image.open(path).convert('RGB').resize((CELL * 2, CELL * 2)) if Image.open(path).size != (CELL * 2, CELL * 2) else Image.open(path))
    return [im.crop((x, y, x + CELL, y + CELL)) for y in (0, CELL) for x in (0, CELL)]

def solid(q): return np.asarray(q)[..., 3] > 200
def midx(q): return float(np.nonzero(solid(q))[1].mean())
def foot(q): return int(np.nonzero(solid(q).any(1))[0].max()) + 1

def moves(i):
    run, sm = SRC / '跑步動作表' / f'{i}_run.png', SRC / '殺球動作表' / f'{i}_smash.png'
    if not (run.exists() and sm.exists()): return None
    r, t = cells(run), cells(sm); b, j = t[:2], t[2:]
    if i in LEGSWAP:
        y, dx = LEGSWAP[i]; ax = round(midx(b[1].crop((0, 0, CELL, y)))); src = b[0].crop((0, y, CELL, CELL)); sx = round(midx(b[0].crop((0, 0, CELL, y))))
        m = Image.new('RGBA', (CELL, CELL)); m.paste(b[1].crop((0, 0, CELL, y)), (0, 0)); fl = src.transpose(Image.FLIP_LEFT_RIGHT); m.paste(fl, (ax - (CELL - sx) + dx, y)); b[1] = m
    for g, L in (('b', b), ('j', j)):
        if g in FLIP.get(i, ''): L[:] = [q.transpose(Image.FLIP_LEFT_RIGHT) for q in L]
    F = {}
    for g, L, ax, ay in (('r', r, np.mean([midx(q) for q in r]), max(foot(q) for q in r[1:])), ('b', b, np.mean([midx(q) for q in b]), max(foot(q) for q in b)), ('j', j, None, None)):
        for n, q in enumerate(L):
            x0, y0, x1, y1 = q.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
            F[f'{g}{n}'] = (q.crop((x0, y0, x1, y1)), (ax if ax is not None else midx(q)) - x0, (ay if ay is not None else foot(q)) - y0)
    rows = [['r0', 'r1', 'r2', 'r3'], ['b0', 'b1', 'j0', 'j1']]; out = {}; y = 0; parts = []
    for row in rows:
        x = 0; hmax = 0
        for k in row:
            q, ax, ay = F[k]; w, h = max(1, round(q.width * MS)), max(1, round(q.height * MS)); parts.append((q.resize((w, h), Image.LANCZOS), x, y))
            out[k] = [x, y, w, h, round(ax * MS, 1), round(ay * MS, 1)]; x += w + 4; hmax = max(hmax, h)
        y += hmax + 4
    W = max(v[0] + v[2] for v in out.values()); sheet = Image.new('RGBA', (W, y))
    for q, px, py in parts: sheet.paste(q, (px, py))
    sheet.save(OUT / f'{i}_move.webp', quality=84, method=6)
    return {'src': f'assets/{i}_move.webp', 'k': MS, 'f': out}

# 大絕小圖:從整張特寫裁出臉和球拍(中心 x、中心 y、寬度,都是佔原圖的比例)
CUT = {'rooster': (.5, .26, .84), 'hen': (.52, .4, .92), 'egg': (.55, .235, .72), 'turkey': (.6, .26, .76), 'chick': (.42, .54, .84), 'fried': (.46, .3, .84), 'roast': (.5, .3, .96), 'muscle': (.48, .31, .94), 'fat': (.48, .35, .92)}

def one(i):
    e = {}
    sheet = SRC / '角色動作表' / f'{i}_sheet.png'
    if sheet.exists():
        im = Image.open(sheet); w, h = im.size
        for n, (cx, cy) in {'fi': (0, 0), 'fs': (1, 0), 'bi': (0, 1), 'bs': (1, 1)}.items():
            q = key(im.crop((cx * w // 2, cy * h // 2, (cx + 1) * w // 2, (cy + 1) * h // 2)))
            mask = q.getchannel('A').point(lambda v: 255 if v > 60 else 0)
            q = q.crop(mask.getbbox())
            if n == 'bi' and 'i' in FLIP.get(i, ''): q = q.transpose(Image.FLIP_LEFT_RIGHT)
            A = np.asarray(q)[..., 3] > 60
            legs = np.nonzero(A[int(A.shape[0] * .72):].any(0))[0]
            q.save(OUT / f'{i}_{n}.webp', quality=90)
            e[n] = {'src': f'assets/{i}_{n}.webp', 'w': q.width, 'h': q.height, 'ax': round(float(legs.min() + legs.max()) / 2, 1)}
    if (SRC / '大絕特寫' / f'{i}_ult.png').exists():
        im = Image.open(SRC / '大絕特寫' / f'{i}_ult.png').convert('RGB'); cx, cy, k = CUT[i]; r = im.width * k / 2; x = min(max(cx * im.width, r), im.width - r); y = min(max(cy * im.height, r), im.height - r)
        im.crop((round(x - r), round(y - r), round(x + r), round(y + r))).resize((360, 360), Image.LANCZOS).save(OUT / f'{i}_cut.webp', quality=82)
        e['cut'] = f'assets/{i}_cut.webp'
    mv = moves(i)
    if mv: e['mv'] = mv
    return i, e

def cards(fresh=False): # 劇情和過關圖卡;fresh 只轉比較新的
    story = {}
    for f in sorted((SRC / '劇情圖卡').glob('story*.png')) + sorted((SRC / '過關圖卡').glob('clear*.png')):
        o = OUT / f'{f.stem}.webp'; story[f.stem] = f'assets/{f.stem}.webp'
        if not (fresh and o.exists() and o.stat().st_mtime > f.stat().st_mtime): Image.open(f).convert('RGB').save(o, quality=82)
    return story

if __name__ == '__main__':
    if 'cards' in sys.argv:
        story = cards(True); j = OUT / 'art.js'; s = re.sub(r'window\.STORY_ART=.*?;\n', lambda _: 'window.STORY_ART=' + json.dumps(story) + ';\n', j.read_text('utf-8')); j.write_text(s, encoding='utf-8'); print(list(story)); sys.exit()
    with ProcessPoolExecutor(4) as ex: art = {i: e for i, e in ex.map(one, IDS) if e}
    story = cards()
    court = {}
    for f in sorted((SRC / '球場').glob('court_*.png')):
        Image.open(f).convert('RGB').save(OUT / f'{f.stem}.webp', quality=84); court[f.stem[6:]] = f'assets/{f.stem}.webp'
    # 傳連結時顯示的預覽圖(1200x630)
    im = Image.open(SRC / '劇情圖卡' / 'story4.png').convert('RGB'); w = im.width; h = round(w * 630 / 1200); im.crop((0, 150, w, 150 + h)).resize((1200, 630), Image.LANCZOS).save(OUT / 'share.jpg', quality=84)
    (OUT / 'art.js').write_text('window.ART=' + json.dumps(art) + ';\nwindow.STORY_ART=' + json.dumps(story) + ';\nwindow.COURT_ART=' + json.dumps(court) + ';\n', encoding='utf-8')
    print({k: list(v) for k, v in art.items()}, list(story), list(court))
