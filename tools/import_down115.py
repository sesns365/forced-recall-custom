"""把錯字搜查隊 115 學年度下學期題庫轉成課本資料（一次性匯入，保留供日後更新）。

用法：python3 tools/import_down115.py <題庫資料夾>
- 讀 down.json（語詞、例句）、115.json（課名）、zcache.json（注音）
- 產生 resources/source/down115-curriculum.json，再執行 tools/build_data.py、tools/build_zhuyin.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBS = {'南': 'nanyi', '康': 'kangxuan', '翰': 'hanlin'}
# 語詞含標點時無法逐字標音，只取目標字
WORD_FIX = {'喂，你好': '喂'}


def syllable(char, reading):
    """與上學期資料同樣寫法：「一」「不」標本調（顯示時再變調）、輕聲點放後面。"""
    if char == '一':
        return 'ㄧ'
    if char == '不':
        return 'ㄅㄨˋ'
    return reading.replace('˙', '') + '˙' if '˙' in reading else reading


def main(folder):
    load = lambda name: json.loads((Path(folder) / name).read_text(encoding='utf-8'))
    bank, info, readings = load('down.json'), load('115.json'), load('zcache.json')['text']
    lessons = []
    for key, data in bank.items():
        pub, grade, number = re.match(r'(\D)(\d)B(\d+)', key).groups()
        entries = []
        for (pattern, target, *_), (wrong, right) in zip(data['w'], data['s'], strict=True):
            word, idx = pattern.replace('[]', target), pattern.index('[]')
            pinyin = [syllable(c, r) for c, r in zip(word, readings[word], strict=True)]
            if word in right:
                at = right.index(word) + idx
            else:  # 例句沒有整個語詞時，挖掉題庫改錯的那個字
                at = next(i for i, (a, b) in enumerate(zip(wrong, right)) if a != b)
            if word in WORD_FIX:
                pinyin, word, idx = [pinyin[idx]], WORD_FIX[word], 0
            assert right[at] == target == word[idx] and all(pinyin), (key, word)
            entries.append({'word': word, 'pinyin': ' '.join(pinyin), 'targetIdx': idx,
                            'sentence': right[:at] + '[  ]' + right[at + 1:], 'meaning': ''})
        assert set(info[key]['zi']) <= {e['word'][e['targetIdx']] for e in entries}, key
        order = {c: i for i, c in enumerate(info[key]['zi'])}
        entries.sort(key=lambda e: order.get(e['word'][e['targetIdx']], len(order)))
        lessons.append({'bookId': f'{PUBS[pub]}-{grade}b', 'number': int(number), 'title': info[key]['name'], 'entries': entries})
    out = ROOT / 'resources' / 'source' / 'down115-curriculum.json'
    out.write_text(json.dumps(lessons, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(lessons)} 課、{sum(len(l["entries"]) for l in lessons)} 個語詞')


if __name__ == '__main__':
    main(sys.argv[1])
