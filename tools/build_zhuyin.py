"""句子注音：產生字嗨注音標楷的分段字型與破音字資料。

用法：python3 tools/build_zhuyin.py（在 build_data.py 之後執行；需要 fonttools、brotli）
- public/fonts/zihi-*.woff2、public/fonts/zihi.css：字嗨注音標楷（Bpmf Zihi Kai Std，OFL），依字碼分段
- public/data/poyin.json：破音字讀音、bpmfvs 詞庫（Apache 2.0）、特工365補充詞庫（MIT）、
  一般字的聲調（給「一」「不」變調用）
破音字規則與 zhuyin-font-embed（sesns365/zhuyin-font-embed）相同，網頁端由 src/zhuyin.js 執行。
"""
import io
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import zhuyin_ref  # noqa: E402  zhuyin-font-embed 的 zhuyin.py（讀字型的讀音）

FONT = ROOT / 'resources' / 'fonts' / 'BpmfZihiKaiStd-Regular.ttf'
SRC = ROOT / 'resources' / 'zhuyin'
PUBLIC = ROOT / 'public'
VS_BASE = 0xE01E0
VS = list(range(VS_BASE, VS_BASE + 16))


def common_text():
    text = (PUBLIC / 'data' / 'curriculum.json').read_text(encoding='utf-8')
    text += ''.join(chr(int(f.stem, 16)) for f in (PUBLIC / 'strokes').glob('*.json'))
    return text


def build_fonts(chunk=700):
    cmap = TTFont(FONT).getBestCmap()
    codes = sorted(c for c in cmap if c >= 0x20 and c not in VS)
    common = sorted({ord(c) for c in common_text()} & set(codes) | {c for c in codes if c < 0x3400})
    common_set = set(common)
    rest = [c for c in codes if c not in common_set]
    groups = [common[i:i + chunk] for i in range(0, len(common), chunk)]
    groups += [rest[i:i + chunk * 2] for i in range(0, len(rest), chunk * 2)]
    out = PUBLIC / 'fonts'
    for old in out.glob('zihi-*.woff2'):
        old.unlink()
    css, total = [], 0
    vs_range = f'U+{VS[0]:X}-{VS[-1]:X}'
    for n, group in enumerate(groups):
        font = TTFont(FONT)
        opt = subset.Options()
        opt.layout_features = ['*']
        opt.flavor = 'woff2'
        sub = subset.Subsetter(opt)
        sub.populate(unicodes=group + VS)
        sub.subset(font)
        buf = io.BytesIO()
        font.flavor = 'woff2'
        font.save(buf)
        name = f'zihi-{n:02d}.woff2'
        (out / name).write_bytes(buf.getvalue())
        total += len(buf.getvalue())
        ranges, start, prev = [], group[0], group[0]
        for c in group[1:] + [None]:
            if c is not None and c == prev + 1:
                prev = c
                continue
            ranges.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
            if c is not None:
                start = prev = c
        # 每一段都含讀音選擇符（U+E01E0～E01EF），讓「字＋選擇符」在同一段字型裡排版
        css.append("@font-face{font-family:'ZihiKai';font-display:swap;"
                   f"src:url('./{name}') format('woff2');unicode-range:{','.join(ranges)},{vs_range};}}")
    (out / 'zihi.css').write_text('\n'.join(css) + '\n', encoding='utf-8')
    return len(groups), total


def build_data():
    zf = zhuyin_ref.ZhuyinFont(str(FONT))
    readings = json.loads((SRC / 'readings.json').read_text(encoding='utf-8'))
    db = json.loads((SRC / 'poyin_db.json').read_text(encoding='utf-8'))
    extra = json.loads((SRC / 'extra_phrases.json').read_text(encoding='utf-8'))
    # 一般字（只有一個讀音）的聲調：1～4、5 輕聲；給「一」「不」依後字聲調變調
    tones = {str(t): [] for t in range(1, 6)}
    for c in sorted(set(common_text())):
        if not ('㐀' <= c <= '鿿') or c in readings:
            continue
        r = zf.reading(c, 0)
        if not r:
            continue
        t = 5 if r.startswith('˙') else {'ˊ': 2, 'ˇ': 3, 'ˋ': 4}.get(r[-1], 1)
        tones[str(t)].append(c)
    data = {
        'readings': readings,
        'db': {c: {'v': d.get('v', []), **({'f': 1} if d.get('f') else {})} for c, d in db.items() if d.get('v')},
        'extra': {c: d for c, d in extra.items() if not c.startswith('_')},
        'disabled': extra.get('_停用bpmfvs規則', {}),
        'tones': {t: ''.join(cs) for t, cs in tones.items()},
    }
    (PUBLIC / 'data' / 'poyin.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    return len(readings), sum(len(v) for v in tones.values())


def main():
    n, size = build_fonts()
    r, t = build_data()
    print(f'注音字型：{n} 段，共 {size / 1e6:.1f} MB；破音字 {r} 個，聲調表 {t} 字')


if __name__ == '__main__':
    main()
