"""產生網站 public/ 的資料：課本生字、自動部件、分段字型。

用法：python3 tools/build_data.py（需要 fontTools、brotli）
- public/data/curriculum.json：南一、康軒、翰林各年級上學期課次與語詞（來自自由練字板）、115 下學期（來自錯字搜查隊題庫）
- public/data/parts.json：每個有筆順資料的字的部件（自動拆分），手工部件優先
- public/fonts/kai-*.woff2 與 public/fonts/kai.css：教育部標準楷書，依字碼分段，瀏覽器只下載用到的段落
"""
import io
import json
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'resources' / 'source'
PUBLIC = ROOT / 'public'
STROKES = PUBLIC / 'strokes'

PUBLISHERS = {'nanyi': '南一', 'kangxuan': '康軒', 'hanlin': '翰林'}
GRADES = '一二三四五六'
SEMESTERS = {'a': '上', 'b': '下'}

# 康熙部首補充區的寫法換成小朋友熟悉的字
LABEL_MAP = {'⺼': '月', '⺮': '竹', '⺊': '卜', '⺗': '㣺', '⻌': '辶', '⻏': '阝', '⻖': '阝', '⺍': '⺌', '吕': '呂'}
BAD_LABELS = set('⺀⺳⺈？')
SINGLE_STROKES = set('一丨丿丶乙亅乚𠃊㇀')
# 偏旁的筆畫數（教育部寫法），用來切開兩個部件
COMPONENT_COUNTS = {'艹': 4, '辶': 4, '廴': 3, '阝': 3, '氵': 3, '亻': 2, '扌': 3, '忄': 3, '犭': 3, '礻': 4,
                    '衤': 5, '刂': 2, '宀': 3, '冖': 2, '罒': 5, '灬': 4, '彳': 3, '纟': 3, '⺮': 6, '⺼': 4,
                    '𧾷': 7, '覀': 6, '耂': 4, '⺌': 3, '癶': 5, '疒': 5, '广': 3, '厂': 2, '尸': 3, '户': 4,
                    '攵': 4, '殳': 4, '彡': 3, '卩': 2, '夂': 3, '丷': 2, '亠': 2, '冫': 2, '讠': 2}
IDC = set('⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻')


def blank_sentence(entry):
    """自由練字板的 [  ] 代表整個語詞；這裡改成只挖掉目標字。"""
    sentence = entry.get('sentence') or ''
    if '[' not in sentence:
        return ''
    if entry.get('blankChar'):  # 下學期資料已經只挖目標字
        return sentence
    word = list(entry['word'])
    word[entry['targetIdx']] = '[  ]'
    return re.sub(r'\[\s*\]', ''.join(word), sentence, count=1)


def entry_out(e):
    return {'word': e['word'], 'pinyin': e['pinyin'], 'targetIdx': e['targetIdx'],
            'sentence': blank_sentence(e), 'meaning': e.get('meaning', '')}


def build_curriculum():
    books = {}
    nanyi = json.loads((SRC / 'nanyi-data.json').read_text(encoding='utf-8'))
    lessons = [{'bookId': 'nanyi-5a', 'number': i + 1, 'title': re.sub(r'^五上_\d+\s*', '', k), 'entries': v}
               for i, (k, v) in enumerate(nanyi.items())]
    lessons += json.loads((SRC / 'multi-curriculum.json').read_text(encoding='utf-8'))
    down = json.loads((SRC / 'down115-curriculum.json').read_text(encoding='utf-8'))
    lessons += [{**l, 'entries': [{**e, 'blankChar': True} for e in l['entries']]} for l in down]
    for lesson in lessons:
        pub, grade, sem = re.match(r'(\w+)-(\d)([ab])', lesson['bookId']).groups()
        book = books.setdefault(lesson['bookId'], {
            'id': lesson['bookId'], 'publisher': PUBLISHERS[pub], 'grade': int(grade), 'semester': SEMESTERS[sem],
            'label': f'{PUBLISHERS[pub]}・{GRADES[int(grade) - 1]}{SEMESTERS[sem]}', 'lessons': []})
        seen = set()
        entries = []
        for e in lesson['entries']:
            key = (e['word'], e['targetIdx'])
            if key in seen or len(e['pinyin'].split()) != len(e['word']):
                continue
            seen.add(key)
            entries.append(entry_out(e))
        book['lessons'].append({'number': lesson['number'], 'title': lesson['title'], 'entries': entries})
    order = [f'{p}-{g}{s}' for s in SEMESTERS for p in PUBLISHERS for g in range(1, 7)]
    out = [books[i] for i in order if i in books]
    for b in out:
        b['lessons'].sort(key=lambda l: l['number'])
    return out


def top_components(ids):
    """把 IDS 最上層拆成各個部件字串。"""
    if not ids or ids[0] not in IDC:
        return None
    count = 3 if ids[0] in '⿲⿳' else 2

    def skip(i):
        c = ids[i]
        if c in IDC:
            j = i + 1
            for _ in range(3 if c in '⿲⿳' else 2):
                j = skip(j)
            return j
        return i + 1

    out, i = [], 1
    for _ in range(count):
        j = skip(i)
        out.append(ids[i:j])
        i = j
    return out


def clean_label(comp):
    if len(comp) != 1:
        return None
    comp = LABEL_MAP.get(comp, comp)
    return None if comp in BAD_LABELS else comp


def auto_parts(char, strokes, mm, counts):
    n = len(strokes['strokes'])
    d = mm.get(char) or {}
    comps = top_components(d.get('decomposition', ''))
    if not comps:
        return None
    # 1. makemeahanzi 每一筆屬於哪個部件（筆數相同時才可信）
    matches = d.get('matches') or []
    if len(matches) == n and all(matches):
        groups = [[] for _ in comps]
        for i, path in enumerate(matches):
            groups[path[0]].append(i)
        if all(groups):
            return [{'label': clean_label(c), 'strokes': g} for c, g in zip(comps, groups)]
    if len(comps) != 2:
        return None
    a, b = comps
    # 2. 兩個部件的筆畫數相加剛好等於總筆畫：依書寫先後切開（辶、廴半包圍最後寫）
    first, second = (b, a) if d['decomposition'][0] == '⿺' and a in '辶廴⻌' else (a, b)
    ca, cb = counts.get(first) or counts.get(LABEL_MAP.get(first, first)), counts.get(second) or counts.get(LABEL_MAP.get(second, second))
    if ca and cb and ca + cb == n:
        parts = [{'label': clean_label(first), 'strokes': list(range(ca))},
                 {'label': clean_label(second), 'strokes': list(range(ca, n))}]
        return parts
    # 3. 部首筆畫（連續的一段）＋其餘
    rad = strokes.get('radStrokes')
    if rad and 0 < len(rad) < n and rad == list(range(rad[0], rad[0] + len(rad))):
        rest = [i for i in range(n) if i not in rad]
        if rest == list(range(rest[0], rest[0] + len(rest))):
            radical = d.get('radical')
            rad_comp = next((c for c in comps if c == radical or LABEL_MAP.get(c) == radical), None)
            other = next((c for c in comps if c != rad_comp), None) if rad_comp else None
            p_rad = {'label': clean_label(rad_comp) if rad_comp else None, 'strokes': rad}
            p_rest = {'label': clean_label(other) if other else None, 'strokes': rest}
            return [p_rad, p_rest] if rad[0] == 0 else [p_rest, p_rad]
    return None


def build_parts():
    mm = {}
    for line in (SRC / 'makemeahanzi-dictionary.txt').read_text(encoding='utf-8').splitlines():
        d = json.loads(line)
        mm[d['character']] = d
    stroke_files = {chr(int(f.stem, 16)): f for f in STROKES.glob('*.json')}
    counts = json.loads((SRC / 'stroke-counts.json').read_text(encoding='utf-8'))
    counts.update(COMPONENT_COUNTS)
    for c, f in stroke_files.items():
        counts.setdefault(c, len(json.loads(f.read_text())['strokes']))
    handmade = json.loads((SRC / 'parts-handmade.json').read_text(encoding='utf-8'))
    out, stats = {}, {'handmade': 0, 'auto': 0, 'auto_unlabeled': 0, 'none': 0}
    for char, f in sorted(stroke_files.items()):
        if char in handmade:
            h = handmade[char]
            out[char] = {'parts': h['parts'], 'mnemonic': h.get('mnemonic'), 'tips': h.get('tips')}
            stats['handmade'] += 1
            continue
        data = json.loads(f.read_text())
        parts = auto_parts(char, data, mm, counts)
        # 筆畫少或拆出單一筆畫（例如「山」拆成凵＋丨）的字，當作獨體字不拆
        if parts and (len(data['strokes']) <= 4 or any(len(p['strokes']) == 1 and p['label'] in SINGLE_STROKES for p in parts)):
            parts = None
        if not parts:
            stats['none'] += 1
            continue
        entry = {'parts': parts}
        if all(p['label'] for p in parts):
            entry['mnemonic'] = '＋'.join(p['label'] for p in parts) + '是' + char
            stats['auto'] += 1
        else:
            stats['auto_unlabeled'] += 1
        entry['auto'] = True
        out[char] = entry
    return out, stats


def build_fonts(common_text, chunk=800):
    """把字型切成數段（unicode-range），瀏覽器只下載畫面用到的段落。
    常用段：課本、部件與網站文字會用到的字；其餘的字依字碼分段，老師輸入少見字時才下載。"""
    font_path = ROOT / 'resources' / 'fonts' / 'moe-standard-kai-5.1.ttf'
    cmap = TTFont(font_path).getBestCmap()
    codes = sorted(c for c in cmap if c >= 0x20)
    common = sorted({ord(c) for c in common_text} & set(codes) | {c for c in codes if c < 0x3400})
    common_set = set(common)
    rest = [c for c in codes if c not in common_set]
    fonts = PUBLIC / 'fonts'
    fonts.mkdir(exist_ok=True)
    for old in fonts.glob('kai-*.woff2'):
        old.unlink()
    groups = [common[i:i + chunk] for i in range(0, len(common), chunk)]
    groups += [rest[i:i + chunk * 2] for i in range(0, len(rest), chunk * 2)]
    css, total = [], 0
    for n, group in enumerate(groups):
        font = TTFont(font_path)
        options = subset.Options()
        options.flavor = 'woff2'
        options.layout_features = ['*']
        sub = subset.Subsetter(options)
        sub.populate(unicodes=group)
        sub.subset(font)
        buf = io.BytesIO()
        font.flavor = 'woff2'
        font.save(buf)
        name = f'kai-{n:02d}.woff2'
        (fonts / name).write_bytes(buf.getvalue())
        total += len(buf.getvalue())
        ranges = []
        start = prev = group[0]
        for c in group[1:] + [None]:
            if c is not None and c == prev + 1:
                prev = c
                continue
            ranges.append(f'U+{start:X}' if start == prev else f'U+{start:X}-{prev:X}')
            if c is not None:
                start = prev = c
        css.append("@font-face{font-family:'MOEKai';font-display:swap;"
                   f"src:url('./{name}') format('woff2');unicode-range:{','.join(ranges)};}}")
    (fonts / 'kai.css').write_text('\n'.join(css) + '\n', encoding='utf-8')
    return len(groups), total, len(common)


def build_ui_font(text):
    """網站文字（按鈕、說明）用的小字型，放進下載的 HTML 檔，離線也是標準楷書。"""
    font_path = ROOT / 'resources' / 'fonts' / 'moe-standard-kai-5.1.ttf'
    chars = set(text) | set(chr(c) for c in range(0x20, 0x7F))
    chars |= set('，。、；：？！「」『』（）《》〈〉…—～・□＿　①②③④⑤⭐✓✗○△×＋')
    chars |= set('ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦˊˇˋ˙')
    chars = {c for c in chars if not c.isspace() or c == ' '}
    font = TTFont(font_path)
    options = subset.Options()
    options.flavor = 'woff2'
    sub = subset.Subsetter(options)
    sub.populate(text=''.join(sorted(chars)))
    sub.subset(font)
    buf = io.BytesIO()
    font.flavor = 'woff2'
    font.save(buf)
    (PUBLIC / 'fonts' / 'kai-ui.woff2').write_bytes(buf.getvalue())
    return len(buf.getvalue())


def main():
    data = PUBLIC / 'data'
    data.mkdir(parents=True, exist_ok=True)
    books = build_curriculum()
    (data / 'curriculum.json').write_text(json.dumps(books, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    parts, stats = build_parts()
    (data / 'parts.json').write_text(json.dumps(parts, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    text = (data / 'curriculum.json').read_text(encoding='utf-8') + (data / 'parts.json').read_text(encoding='utf-8')
    text += ''.join(chr(int(f.stem, 16)) for f in STROKES.glob('*.json'))
    for f in list((ROOT / 'src').glob('*.js*')) + [ROOT / 'index.html']:
        text += f.read_text(encoding='utf-8')
    n, size, common = build_fonts(text)
    ui_text = ''
    for f in list((ROOT / 'src').glob('*.js*')) + [ROOT / 'index.html']:
        ui_text += ''.join(re.findall(r'[\u3000-\u9fff\uff00-\uffef]', f.read_text(encoding='utf-8')))
    ui_size = build_ui_font(ui_text)
    print(f'課本：{len(books)} 冊、{sum(len(b["lessons"]) for b in books)} 課')
    print(f'部件：{stats}')
    print(f'字型：{n} 段，共 {size / 1e6:.1f} MB（常用 {common} 字）；離線介面字型 {ui_size / 1e3:.0f} KB')


if __name__ == '__main__':
    main()
