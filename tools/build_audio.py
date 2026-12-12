"""預錄報讀語音：課本語詞與句子用微軟 Edge 語音合成（edge-tts，zh-TW-HsiaoChenNeural 曉臻）產生 mp3。

在 GitHub Actions 建置時執行（.github/workflows/deploy.yml），產生的檔案用 actions/cache 保存，
下次只補新的。網站報讀時有預錄檔就播放，沒有（例如老師自己輸入的句子）才用裝置內建語音。

用法：python3 tools/build_audio.py --out dist/audio --cache .audio-cache [--max-minutes 25]
容易念錯的字詞：resources/audio/replacements.json（同音字代念）
"""
import argparse
import asyncio
import hashlib
import json
import re
import shutil
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICE = 'zh-TW-HsiaoChenNeural'


def texts():
    books = json.loads((ROOT / 'public' / 'data' / 'curriculum.json').read_text(encoding='utf-8'))
    out = []
    for b in books:
        for lesson in b['lessons']:
            for e in lesson['entries']:
                out.append(e['word'])
                if e.get('sentence'):
                    out.append(re.sub(r'\[\s*\]', e['word'][e['targetIdx']], e['sentence'], count=1))
    seen, uniq = set(), []
    for t in out:
        if t not in seen:
            seen.add(t)
            uniq.append(t)
    return uniq


def spoken(text, rep):
    for k, v in rep.items():
        if not k.startswith('_'):
            text = text.replace(k, v)
    return text


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--cache', required=True)
    ap.add_argument('--max-minutes', type=float, default=25)
    ap.add_argument('--jobs', type=int, default=6)
    a = ap.parse_args()
    import edge_tts

    rep = json.loads((ROOT / 'resources' / 'audio' / 'replacements.json').read_text(encoding='utf-8'))
    cache = Path(a.cache)
    cache.mkdir(parents=True, exist_ok=True)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    deadline = time.time() + a.max_minutes * 60
    items = texts()
    names = {}
    for t in items:
        say = spoken(t, rep)
        names[t] = hashlib.sha1(f'{VOICE}|{say}'.encode()).hexdigest()[:14] + '.mp3'
    todo = [t for t in items if not (cache / names[t]).exists()]
    print(f'報讀語音：共 {len(items)} 筆，已有 {len(items) - len(todo)} 筆，要產生 {len(todo)} 筆')
    sem = asyncio.Semaphore(a.jobs)
    made = failed = 0

    async def one(t):
        nonlocal made, failed
        if time.time() > deadline:
            return
        async with sem:
            tmp = cache / (names[t] + '.part')
            for attempt in range(3):
                try:
                    await edge_tts.Communicate(spoken(t, rep), VOICE).save(str(tmp))
                    if tmp.stat().st_size > 500:
                        tmp.rename(cache / names[t])
                        made += 1
                        return
                except Exception:  # noqa: BLE001  網路不穩時重試
                    await asyncio.sleep(2 * (attempt + 1))
            failed += 1
            tmp.unlink(missing_ok=True)

    await asyncio.gather(*(one(t) for t in todo))
    manifest = {}
    for t in items:
        f = cache / names[t]
        if f.exists():
            shutil.copy(f, out / names[t])
            manifest[t] = names[t]
    (out / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'這次產生 {made} 筆，失敗 {failed} 筆；網站共有 {len(manifest)} 筆預錄語音')


if __name__ == '__main__':
    asyncio.run(main())
