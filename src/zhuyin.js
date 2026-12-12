// 句子注音：字嗨注音標楷（Bpmf Zihi Kai Std）用「字＋讀音選擇符」選破音字讀音。
// 判斷規則移植自 zhuyin-font-embed（sesns365/zhuyin-font-embed）：bpmfvs 詞庫＋特工365補充詞庫，
// 取最長的規則；一樣長時補充詞庫優先，再以右側詞語優先；「一」「不」依教育部規則變調。
// 練習的語詞本身用課本／老師給的注音鎖定讀音。

export const VS_BASE = 0xE01E0;
const NUM_CH = new Set('〇零一二三四五六七八九十百千萬億0123456789０１２３４５６７８９');
const ORD_AFTER = new Set(['年級']);
const ORD_AFTER1 = new Set('樓號');
const isHan = (c) => c.length === 1 && c >= '㐀' && c <= '鿿';

// 注音寫法統一：輕聲「˙」放最前面
export const normSyllable = (s) => (s.includes('˙') ? `˙${s.replace('˙', '')}` : s);

export function makeZhuyin(data) {
  const { readings, db, extra, disabled = {} } = data;
  const tone = new Map();
  for (const [t, cs] of Object.entries(data.tones || {})) for (const c of cs) tone.set(c, Number(t));
  const extraRules = {};
  for (const [c, d] of Object.entries(extra || {})) extraRules[c] = Object.entries(d).map(([j, pats]) => [Number(j), pats]);

  function* rules(c) {
    for (const [j, pats] of extraRules[c] || []) for (const p of pats) yield [j, p, 1];
    const off = new Set(disabled[c] || []);
    const groups = db[c]?.v || [];
    for (let j = 0; j < groups.length; j += 1) {
      for (const p of groups[j].split('/')) if (p && !off.has(p)) yield [j, p, 0];
    }
  }

  function toneOf(u) {
    if (u.vs === -1) return 0;
    let r = '';
    if (readings[u.c]) r = readings[u.c][u.vs || 0] || '';
    else if (tone.has(u.c)) return tone.get(u.c);
    if (!r) return 0;
    if (r.startsWith('˙')) return 5;
    return { 'ˊ': 2, 'ˇ': 3, 'ˋ': 4 }[r[r.length - 1]] || 1;
  }

  function rule0(units, i) {
    const n = units.length;
    for (const p of (db['一']?.v?.[0] || '').split('/')) {
      if (!p || !p.includes('*')) continue;
      for (let pos = 0; pos < p.length; pos += 1) {
        if (p[pos] !== '*') continue;
        const st = i - pos;
        if (st < 0 || st + p.length > n) continue;
        if ([...p].every((ch, k) => (ch === '*' ? units[st + k].c === '一' : units[st + k].c === ch))) return p.replaceAll('*', '一');
      }
    }
    return null;
  }

  function sandhi(units) {
    const n = units.length;
    for (let i = n - 1; i >= 0; i -= 1) {
      const u = units[i];
      if (!'一不'.includes(u.c) || u.vs !== undefined || u.lock) continue;
      const prev = i > 0 ? units[i - 1].c : '';
      const nxt = i + 1 < n ? units[i + 1] : null;
      if (!nxt || !isHan(nxt.c)) { u.vs = 0; continue; }
      if (u.c === '一') {
        if (prev === '第' || rule0(units, i)) { u.vs = 0; continue; }
        const two = units.slice(i + 1, i + 3).map((x) => x.c).join('');
        if (NUM_CH.has(prev) || NUM_CH.has(nxt.c) || ORD_AFTER.has(two) || ORD_AFTER1.has(nxt.c)) { u.vs = 0; continue; }
      }
      const t = toneOf(nxt);
      if (!t) continue;
      const four = t === 4 || t === 5;
      u.vs = u.c === '一' ? (four ? 1 : 2) : (four ? 1 : 0);
    }
  }

  // text：句子；locks：{ 位置: 讀音編號 }（老師／課本指定的讀音）
  function annotate(text, locks = {}) {
    const units = Array.from(text).map((c, i) => (locks[i] !== undefined ? { c, vs: locks[i], lock: true } : { c }));
    const n = units.length;
    units.forEach((u, i) => {
      const c = u.c;
      if (!(db[c] || extraRules[c]) || u.vs !== undefined || u.lock || '一不'.includes(c)) return;
      let best = null;
      for (const [j, raw, isExtra] of rules(c)) {
        const strong = raw.startsWith('!');
        const p = raw.replace(/^!+/, '');
        const pos = p.indexOf('*');
        const st = i - pos;
        if (pos < 0 || st < 0 || st + p.length > n) continue;
        const want = p.replaceAll('*', c);
        let ok = true;
        for (let k = 0; k < p.length; k += 1) if (units[st + k].c !== want[k]) { ok = false; break; }
        if (!ok) continue;
        const score = [p.length + (strong ? 10 : 0), isExtra, -pos];
        if (!best || score[0] > best.score[0] || (score[0] === best.score[0] && (score[1] > best.score[1] || (score[1] === best.score[1] && score[2] > best.score[2])))) {
          best = { score, j, p, st };
        }
      }
      if (!best) return;
      [...best.p].forEach((pc, x) => {
        const t = units[best.st + x];
        if (pc === '*' && t.vs === undefined && !t.lock) t.vs = best.j;
      });
    });
    sandhi(units);
    return units;
  }

  // 讀音編號：字型裡這個字的第幾個讀音（0 = 預設）；找不到回傳 undefined
  const readingIndex = (c, syllable) => {
    const list = readings[c];
    if (!list) return undefined;
    const j = list.indexOf(normSyllable(syllable));
    return j < 0 ? undefined : j;
  };

  const readingsOf = (c) => readings[c] || null;
  return { annotate, readingIndex, readingsOf };
}

export const withSelector = (u) => u.c + (u.vs === -1 ? String.fromCodePoint(VS_BASE) : u.vs > 0 ? String.fromCodePoint(VS_BASE + u.vs) : '');
export const unitsToText = (units) => units.map(withSelector).join('');
