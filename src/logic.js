// 純邏輯：不依賴瀏覽器與 import.meta，方便用 node --test 測試。

export const ATTEMPTS = 4;
// 錯 2 遍以上回到「拆」再練，最多練幾輪
export const MAX_ROUNDS = 3;
export const ORDERS = [['each', '一個字連寫 4 遍'], ['rotate', '輪流寫（每個字輪流寫 1 遍，共 4 輪）']];
export const OBSERVE_SECONDS = 5;
// 每累積這麼多筆未匯出的紀錄，就提醒老師匯出備份。
export const EXPORT_REMIND_EVERY = 5;
export const CSV_HEADER = 'type,at,code,lesson,char,word,detail1,detail2,detail3,detail4';
export const DELAYS = [
  ['immediate', '立即'],
  ['week1', '一週後'],
  ['week2', '兩週後'],
];
export const TEST_MODES = [
  ['teacher', '老師唸題（全班一起）'],
  ['listen', '平板唸題（個別施測）'],
  ['zhuyin', '看注音寫字'],
];

// 目標字：語詞中第 targetIdx 個字。
export function targetOf(entry) {
  return Array.from(entry.word)[entry.targetIdx];
}

// 目標字的注音：語詞注音以空白分隔，數量與字數相同時取第 targetIdx 個；否則回傳 null。
export function zhuyinOf(entry) {
  const parts = entry.pinyin.trim().split(/\s+/);
  const chars = Array.from(entry.word);
  return parts.length === chars.length ? parts[entry.targetIdx] : null;
}

// 例句：fill=true 時把挖空處填入目標字（教學階段）；false 時以「＿＿」遮住（回想階段），
// 句子其他地方出現目標字也遮成「○」，避免回想時看到字。沒有例句時，用語詞代替。
export function sentenceText(entry, fill) {
  const target = targetOf(entry);
  const sentence = entry.sentence && /\[\s*\]/.test(entry.sentence) ? entry.sentence : maskedWord(entry).replace('□', '[  ]');
  if (fill) return sentence.replace(/\[\s*\]/, target);
  return sentence.split(target).join('○').replace(/\[\s*\]/, '＿＿');
}

// 語詞遮字：目標字換成「□」，回想階段使用。
export function maskedWord(entry) {
  return Array.from(entry.word)
    .map((c, i) => (i === entry.targetIdx ? '□' : c))
    .join('');
}

// 取出某字的部件設定（老師在 parts.json 逐字輸入）；沒有就回傳 null。
export function partsFor(parts, char) {
  const list = parts?.[char]?.parts;
  return Array.isArray(list) && list.length ? list : null;
}

// 檢查部件是否涵蓋全部筆畫：每一筆都要恰好屬於一個部件。
export function checkCoverage(partList, strokeCount) {
  const seen = new Array(strokeCount).fill(0);
  for (const part of partList) {
    for (const i of part.strokes) {
      if (Number.isInteger(i) && i >= 0 && i < strokeCount) seen[i] += 1;
    }
  }
  const missing = [];
  const duplicated = [];
  seen.forEach((n, i) => {
    if (n === 0) missing.push(i);
    if (n > 1) duplicated.push(i);
  });
  return { missing, duplicated };
}

// 拆部件塗色檢查：mapping[i] 是第 i 筆塗的部件編號（-1 為未塗）。
// 同名部件（如「協」的三個「力」）可以互換，只要每一組筆畫正確即可。
// 回傳 { done, wrong }：wrong 是塗錯（或未塗）的筆畫編號。
export function checkPaint(mapping, partList) {
  const sameSet = (a, b) => a.length === b.length && a.every((v) => b.includes(v));
  const wrong = new Set();
  mapping.forEach((g, i) => {
    if (g < 0) { wrong.add(i); return; } // 沒塗
    const label = partList[g].label;
    if (!partList.some((p) => p.label === label && p.strokes.includes(i))) wrong.add(i); // 塗成別的部件
  });
  // 每一組都要剛好是一個正確部件（同名部件可以互換，但不能重複配對）
  const used = new Set();
  const inexact = [];
  partList.forEach((p, g) => {
    const mine = mapping.map((v, i) => (v === g ? i : -1)).filter((i) => i >= 0);
    const match = partList.findIndex((q, k) => !used.has(k) && q.label === p.label && sameSet(q.strokes, mine));
    if (match >= 0) used.add(match); else inexact.push(...mine);
  });
  if (wrong.size === 0) inexact.forEach((i) => wrong.add(i));
  return { done: wrong.size === 0, wrong: [...wrong].sort((a, b) => a - b) };
}

export function lessonLabel(lesson) {
  return lesson.label ?? `${lesson.bookId} 第${lesson.number}課 ${lesson.title}`;
}

// 報讀口訣時把「＋」唸成「加」。
export function speakableMnemonic(text) {
  return text.replace(/[＋+]/g, '加');
}


// 保留測驗的計分（依評量紀錄表）：○ 正確、△ 部分正確、× 錯誤、空白。只有 ○ 計 1 分。
export const RESULTS = [
  ['correct', '○ 正確'],
  ['partial', '△ 部分正確'],
  ['wrong', '× 錯誤'],
  ['blank', '空白'],
];

// 實際間隔天數：這台裝置最近一次練這個字（在測驗之前）到測驗時，相隔幾天。
export function intervalDays(sessions, char, at) {
  const t = Date.parse(at);
  const times = sessions.filter((s) => s.char === char && Date.parse(s.at) <= t).map((s) => Date.parse(s.at));
  if (!times.length) return null;
  return Math.floor((t - Math.max(...times)) / 86400000);
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// 把 data:image/png;base64 字串轉成位元組。
export function dataUrlBytes(dataUrl) {
  const binary = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// 匯出內容：records.csv 加上每一遍的字跡 PNG（檔名含代號、字、第幾遍）。
export function exportFiles(records) {
  const encoder = new TextEncoder();
  const files = [{ name: 'records.csv', data: encoder.encode(toCsv(records)) }];
  const seatOf = (seat) => `代號${seat || '未填'}`;
  records.sessions.forEach((s, si) => {
    s.attempts.forEach((a, i) => {
      if (a.png) {
        files.push({
          name: `強制回憶/${seatOf(s.seat)}_${s.char}_${si + 1}_第${i + 1}遍.png`,
          data: dataUrlBytes(a.png),
        });
      }
    });
    if (s.correction) {
      files.push({ name: `強制回憶/${seatOf(s.seat)}_${s.char}_${si + 1}_訂正.png`, data: dataUrlBytes(s.correction) });
    }
  });
  records.retention.forEach((r, ri) => {
    if (r.png) {
      files.push({
        name: `保留測驗/${seatOf(r.seat)}_${r.char}_${r.delay}_${ri + 1}.png`,
        data: dataUrlBytes(r.png),
      });
    }
  });
  return files;
}

// 合併多台裝置的匯出（每個輸入是一份 exportFiles 的結果）。
// 文字紀錄依整行去除重複（同一台裝置重複匯出時不會重複計算）；
// 字跡依檔名去除重複，並改放到「代號/強制回憶或保留測驗/」資料夾。
export function mergeExports(exportLists) {
  const decoder = new TextDecoder('utf-8');
  const seenRows = new Set();
  const rows = [];
  const seenImages = new Set();
  const images = [];
  for (const files of exportLists) {
    for (const file of files) {
      if (file.name === 'records.csv') {
        const text = decoder.decode(file.data).replace(/^﻿/, '');
        for (const line of text.split('\n')) {
          if (!line || line === CSV_HEADER) continue;
          if (!seenRows.has(line)) {
            seenRows.add(line);
            rows.push(line);
          }
        }
        continue;
      }
      const match = /^(強制回憶|保留測驗)\/(代號[^_]*)_(.+)$/.exec(file.name);
      if (!match || seenImages.has(file.name)) continue;
      seenImages.add(file.name);
      images.push({ name: `${match[2]}/${match[1]}/${match[2]}_${match[3]}`, data: file.data });
      // 資料夾名稱為「代號5」這種形式，方便老師直接辨識。
    }
  }
  const seats = [...new Set(rows.map((line) => line.split(',')[2] || '未填'))];
  const encoder = new TextEncoder();
  const csv = '﻿' + [CSV_HEADER, ...rows].join('\n');
  return {
    files: [{ name: '總表.csv', data: encoder.encode(csv) }, ...images],
    rowCount: rows.length,
    imageCount: images.length,
    seats,
  };
}

// 匯出 CSV：文字紀錄；字跡影像另外放在 exportFiles 的檔案中。
export function toCsv(records) {
  const rows = [CSV_HEADER.split(',')];
  for (const s of records.sessions) {
    const prefix = s.round > 1 ? `r${s.round}-` : '';
    s.attempts.forEach((a, i) => {
      rows.push(['recall', s.at, s.seat, s.lesson, s.char, s.word, `${prefix}attempt${i + 1}`, a.blank ? 'blank' : 'written', a.self ?? '', a.peeks ?? 0]);
    });
    if (s.correction) rows.push(['correction', s.at, s.seat, s.lesson, s.char, s.word, 'written', '', '', '']);
  }
  for (const r of records.retention) {
    rows.push(['retention', r.at, r.seat, r.lesson, r.char, r.word, r.delay, r.mode, r.result, r.intervalDays ?? '']);
  }
  return '﻿' + rows.map((row) => row.map(csvCell).join(',')).join('\n');
}

// ===== 老師建立練習頁 =====

export const isHan = (c) => /^[㐀-鿿豈-﫿\u{20000}-\u{2fa1f}]$/u.test(c);
const SYLLABLE = /^(?:˙?[ㄅ-ㄩ]{1,3}[ˊˇˋ]?|[ㄅ-ㄩ]{1,3}˙)$/;

// 從一段文字取出不重複的國字（保留順序）
export function extractChars(text) {
  const out = [];
  for (const c of Array.from(text || '')) if (isHan(c) && !out.includes(c)) out.push(c);
  return out;
}

// 課本資料索引：每個字可用的語詞（依課本順序）、每個字讀過的注音
export function indexCurriculum(books) {
  const byChar = new Map();
  const readings = new Map();
  for (const book of books) {
    for (const lesson of book.lessons) {
      for (const e of lesson.entries) {
        const chars = Array.from(e.word);
        const zy = e.pinyin.trim().split(/\s+/);
        const c = chars[e.targetIdx];
        if (!byChar.has(c)) byChar.set(c, []);
        const list = byChar.get(c);
        if (!list.some((x) => x.word === e.word && x.targetIdx === e.targetIdx)) {
          list.push({ ...e, from: `${book.label} 第${lesson.number}課` });
        }
        chars.forEach((ch, i) => {
          if (zy.length === chars.length && SYLLABLE.test(zy[i])) {
            if (!readings.has(ch)) readings.set(ch, new Set());
            readings.get(ch).add(zy[i]);
          }
        });
      }
    }
  }
  return { byChar, readings };
}

// 語詞注音建議：課本有同樣的語詞就沿用，否則逐字帶入讀音（多音字請老師確認）
export function suggestPinyin(word, index) {
  for (const list of index.byChar.values()) {
    const hit = list.find((e) => e.word === word);
    if (hit) return { pinyin: hit.pinyin, note: '' };
  }
  const chars = Array.from(word);
  const missing = chars.filter((c) => !index.readings.get(c)?.size);
  if (missing.length) return { pinyin: '', note: `請補上注音：${[...new Set(missing)].join('、')}` };
  const multi = chars.filter((c) => index.readings.get(c).size > 1);
  return {
    pinyin: chars.map((c) => [...index.readings.get(c)][0]).join(' '),
    note: multi.length ? `多音字請確認：${[...new Set(multi)].join('、')}` : '',
  };
}

// 新加入的字：優先用指定的課本語詞，其次課本裡第一個語詞，都沒有就用單字。
export function defaultEntry(char, index, preferred) {
  if (preferred && targetOf(preferred) === char) return pickEntry(preferred);
  const list = index.byChar.get(char);
  if (list?.length) return pickEntry(list[0]);
  const { pinyin } = suggestPinyin(char, index);
  return { word: char, pinyin, targetIdx: 0, sentence: '' };
}

function pickEntry(e) {
  return { word: e.word, pinyin: e.pinyin, targetIdx: e.targetIdx, sentence: e.sentence || '' };
}

// 老師輸入一般句子（含語詞）→ 挖掉第一個語詞裡的目標字；句子裡沒有語詞就回傳 null
export function blankFromPlain(plain, word, targetIdx) {
  const text = (plain || '').trim();
  if (!text) return '';
  const at = text.indexOf(word);
  if (at < 0) return null;
  const chars = Array.from(word);
  const before = text.slice(0, at);
  const blanked = chars.map((c, i) => (i === targetIdx ? '[  ]' : c)).join('');
  return before + blanked + text.slice(at + word.length);
}

// 挖空句 → 一般句子（給老師編輯用）
export function plainFromBlank(entry) {
  return entry.sentence ? entry.sentence.replace(/\[\s*\]/, targetOf(entry)) : '';
}

// 依部件自動產生口訣，例如「扌＋殳是投」；同名部件寫成「兩個火」
export function autoMnemonic(partList, char) {
  if (!partList?.length || partList.some((p) => !p.label)) return '';
  const counts = [];
  for (const p of partList) {
    const last = counts[counts.length - 1];
    if (last && last.label === p.label) last.n += 1;
    else counts.push({ label: p.label, n: 1 });
  }
  const NUM = ['', '', '兩', '三', '四', '五'];
  return counts.map((c) => (c.n > 1 ? `${NUM[c.n] ?? c.n}個${c.label}` : c.label)).join('＋') + '是' + char;
}

// 部件設定是否可用：每個部件有名稱、有筆畫，全部筆畫都分配到
export function partsProblem(partList, strokeCount) {
  if (!partList) return '';
  if (partList.length < 2) return '至少要有兩個部件（或選「不拆部件」）。';
  if (partList.some((p) => !p.label?.trim())) return '每個部件都要寫上名稱。';
  if (partList.some((p) => !p.strokes.length)) return '每個部件至少要有一筆。';
  const { missing, duplicated } = checkCoverage(partList, strokeCount);
  if (missing.length) return `還有 ${missing.length} 筆沒有分配到部件。`;
  if (duplicated.length) return '有筆畫重複分配。';
  return '';
}

// ===== 分享碼：練習頁 ⇄ 精簡陣列（再由瀏覽器壓縮成網址） =====
// 格式：{ v:1, t: 標題, e: [[語詞, 注音, 目標字位置, 挖空句, 部件?, 口訣?]], s: 練習設定 }
// 練習設定 s：{ n: 筆畫報讀 1/0, q: 隨堂測驗方式（'' 表示不測）, k: 老師密碼 }
// 部件只有老師改過才放進去：[[名稱, 筆畫...], ...]；null 代表不拆
export const DEFAULT_SETTINGS = { narrate: false, quiz: true, quizMode: 'teacher', pin: '', speed: 'normal', zhuyin: true, order: 'each', relearn: true, lite: false };
// 筆順動畫速度：每一筆的畫出速度、筆與筆之間的停頓（毫秒）
export const SPEEDS = { slow: { label: '慢', stroke: 0.4, gap: 1000 }, normal: { label: '正常', stroke: 0.8, gap: 600 }, fast: { label: '快', stroke: 1.4, gap: 300 } };

export function packSettings(st = DEFAULT_SETTINGS) {
  const out = {};
  if (st.narrate) out.n = 1;
  out.q = st.quiz ? st.quizMode || 'teacher' : '';
  if (st.pin) out.k = String(st.pin);
  if (st.speed && st.speed !== 'normal' && SPEEDS[st.speed]) out.p = st.speed;
  if (st.zhuyin === false) out.z = 0;
  if (st.order === 'rotate') out.o = 'r';
  if (st.relearn === false) out.r = 0;
  if (st.lite) out.l = 1;
  return out;
}

export function unpackSettings(s) {
  if (!s || typeof s !== 'object') return { ...DEFAULT_SETTINGS };
  const mode = TEST_MODES.some(([m]) => m === s.q) ? s.q : '';
  return { narrate: s.n === 1, quiz: Boolean(mode), quizMode: mode || 'teacher', pin: typeof s.k === 'string' ? s.k : '', speed: SPEEDS[s.p] ? s.p : 'normal', zhuyin: s.z !== 0, order: s.o === 'r' ? 'rotate' : 'each', relearn: s.r !== 0, lite: s.l === 1 };
}

export function packList(list, settings) {
  return {
    v: 1,
    t: list.title || '',
    ...(settings ? { s: packSettings(settings) } : {}),
    e: list.items.map((it) => {
      const row = [it.word, it.pinyin, it.targetIdx, it.sentence || ''];
      // 進階欄位：[部件（0=自動、null=不拆）, 口訣, 易錯提醒, 句子讀音修正]
      if (it.parts !== undefined || it.tips || it.zy) {
        row.push(it.parts === undefined ? 0 : it.parts && it.parts.map((p) => [p.label, ...p.strokes]), it.mnemonic || '', it.tips || '', it.zy || 0);
      }
      return row;
    }),
  };
}

export function unpackList(data) {
  if (!data || data.v !== 1 || !Array.isArray(data.e)) throw new Error('連結格式不正確');
  return {
    title: String(data.t || ''),
    settings: unpackSettings(data.s),
    items: data.e.map((row) => {
      const [word, pinyin, targetIdx, sentence, parts, mnemonic, tips, zy] = row;
      if (typeof word !== 'string' || !Number.isInteger(targetIdx) || !Array.from(word)[targetIdx]) throw new Error('連結內容不完整');
      const item = { word, pinyin: String(pinyin || ''), targetIdx, sentence: String(sentence || '') };
      if (row.length > 4) {
        if (parts !== 0) {
          item.parts = Array.isArray(parts) ? parts.map(([label, ...strokes]) => ({ label: String(label), strokes: strokes.filter(Number.isInteger) })) : null;
          item.mnemonic = String(mnemonic || '');
        }
        if (tips) item.tips = String(tips).slice(0, 80);
        if (zy && typeof zy === 'object') {
          item.zy = Object.fromEntries(Object.entries(zy).filter(([k, v]) => /^\d+$/.test(k) && Number.isInteger(v) && v >= -1 && v < 16));
        }
      }
      return item;
    }),
  };
}

// 練習頁 → 練習元件需要的課次與部件資料（老師改過的部件覆蓋自動部件）
export function toLesson(list, autoParts) {
  const parts = { ...autoParts };
  for (const it of list.items) {
    const c = targetOf(it);
    if (it.tips) parts[c] = { ...(parts[c] || {}), tips: it.tips };
    if (it.parts === null) parts[c] = { ...(autoParts[c] || {}), parts: [], mnemonic: '' };
    else if (it.parts) parts[c] = { ...(autoParts[c] || {}), parts: it.parts, mnemonic: it.mnemonic || autoMnemonic(it.parts, c) };
  }
  return {
    lesson: { id: 'custom', label: list.title || '自訂生字', title: list.title, entries: list.items.map(({ word, pinyin, targetIdx, sentence, zy }) => ({ word, pinyin, targetIdx, sentence, ...(zy ? { zy } : {}) })) },
    parts,
  };
}

// 簡短雜湊：用來區分不同練習頁的進度
export function hashText(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
