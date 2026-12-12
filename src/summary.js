// 成績總表：從匯出的 CSV（這台裝置或多台合併）整理出每位學生、每個字的練習與測驗結果。純函式，可測試。
import { CSV_HEADER } from './logic.js';

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = CSV_HEADER.split(',');
  return rows.filter((r) => r.length >= 6 && r[0] !== 'type').map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const RESULT_MARK = { correct: '○', partial: '△', wrong: '×', blank: '空白' };
export const DELAY_KEYS = ['immediate', 'week1', 'week2'];

// 回傳 { items: [{ code, lesson, char, word, rounds, selfSame, selfTotal, peeks, finalSelf, tests: {immediate, week1, week2} }], students: [...] }
export function summarize(rowsList) {
  const seen = new Set();
  const map = new Map();
  const keyOf = (r) => `${r.code}\u0000${r.lesson}\u0000${r.char}`;
  const get = (r) => {
    const k = keyOf(r);
    if (!map.has(k)) map.set(k, { code: r.code || '未填', lesson: r.lesson, char: r.char, word: r.word, rounds: 0, attempts: new Map(), tests: {} });
    return map.get(k);
  };
  for (const r of rowsList) {
    const line = Object.values(r).join(',');
    if (seen.has(line)) continue; // 同一台裝置重複匯出
    seen.add(line);
    if (r.type === 'recall') {
      const it = get(r);
      const m = /^(?:r(\d+)-)?attempt(\d+)$/.exec(r.detail1);
      if (!m) continue;
      const round = Number(m[1] || 1);
      it.rounds = Math.max(it.rounds, round);
      it.attempts.set(`${r.at}|${round}|${m[2]}`, { round, n: Number(m[2]), at: r.at, self: r.detail3, blank: r.detail2 === 'blank', peeks: Number(r.detail4) || 0 });
    } else if (r.type === 'retention') {
      const it = get(r);
      const prev = it.tests[r.detail1];
      if (!prev || prev.at < r.at) it.tests[r.detail1] = { at: r.at, mode: r.detail2, result: r.detail3 };
    }
  }
  const items = [...map.values()].map((it) => {
    const all = [...it.attempts.values()];
    // 最後一輪：同一輪最晚的那次練習
    const lastRound = all.filter((a) => a.round === it.rounds);
    const lastAt = lastRound.reduce((m, a) => (a.at > m ? a.at : m), '');
    const final = lastRound.filter((a) => a.at === lastAt).sort((a, b) => a.n - b.n);
    const tests = Object.fromEntries(DELAY_KEYS.map((d) => [d, it.tests[d]?.result ? RESULT_MARK[it.tests[d].result] ?? '' : it.tests[d] ? '待批改' : '']));
    return {
      code: it.code, lesson: it.lesson, char: it.char, word: it.word,
      rounds: it.rounds,
      selfSame: final.filter((a) => a.self === 'same').length,
      selfTotal: final.length,
      peeks: final.reduce((s, a) => s + a.peeks, 0),
      finalSelf: final.length ? final[final.length - 1].self : '',
      tests,
    };
  }).sort((a, b) => a.lesson.localeCompare(b.lesson) || a.code.localeCompare(b.code, 'zh-Hant', { numeric: true }) || a.char.localeCompare(b.char));

  const byCode = new Map();
  for (const it of items) {
    if (!byCode.has(it.code)) byCode.set(it.code, []);
    byCode.get(it.code).push(it);
  }
  const rate = (list, d) => {
    const graded = list.filter((x) => ['○', '△', '×', '空白'].includes(x.tests[d]));
    return graded.length ? { ok: graded.filter((x) => x.tests[d] === '○').length, n: graded.length } : null;
  };
  const students = [...byCode.entries()].map(([code, list]) => {
    // 自評與立即測驗一致：最後一遍自評「一樣」且立即測驗 ○，或自評「不一樣」且不是 ○
    const both = list.filter((x) => x.finalSelf && ['○', '△', '×', '空白'].includes(x.tests.immediate));
    const agree = both.filter((x) => (x.finalSelf === 'same') === (x.tests.immediate === '○')).length;
    return {
      code,
      chars: list.filter((x) => x.rounds > 0).length,
      relearned: list.filter((x) => x.rounds > 1).length,
      immediate: rate(list, 'immediate'),
      week1: rate(list, 'week1'),
      week2: rate(list, 'week2'),
      agreement: both.length ? { ok: agree, n: both.length } : null,
    };
  }).sort((a, b) => a.code.localeCompare(b.code, 'zh-Hant', { numeric: true }));
  return { items, students };
}

const cell = (v) => {
  const t = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const pct = (x) => (x ? `${Math.round((x.ok / x.n) * 100)}%（${x.ok}/${x.n}）` : '');

export function summaryCsv({ items, students }) {
  const lines = [['代號', '練習頁', '字', '語詞', '練習輪數', '最後一輪自評一樣', '最後一輪看範字次數', '立即', '一週後', '兩週後']];
  for (const it of items) lines.push([it.code, it.lesson, it.char, it.word, it.rounds, it.selfTotal ? `${it.selfSame}/${it.selfTotal}` : '', it.peeks, it.tests.immediate, it.tests.week1, it.tests.week2]);
  lines.push([]);
  lines.push(['代號', '練習字數', '重練字數', '立即正確率', '一週後正確率', '兩週後正確率', '自評與立即測驗一致率']);
  for (const s of students) lines.push([s.code, s.chars, s.relearned, pct(s.immediate), pct(s.week1), pct(s.week2), pct(s.agreement)]);
  return '﻿' + lines.map((l) => l.map(cell).join(',')).join('\n');
}

export const percent = pct;
