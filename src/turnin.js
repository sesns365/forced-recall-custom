// 交件：學生裝置把這個練習頁、這個代號的紀錄（不含字跡）做成 QR code，老師掃描收進成績總表。
import { loadRecords } from './records.js';

const shortAt = (iso) => String(iso || '').slice(0, 16);

export function packTurnIn(seat, label, records = loadRecords()) {
  const mine = (r) => r.seat === seat && r.lesson === label;
  return {
    v: 1,
    s: seat,
    l: label,
    p: records.sessions.filter(mine).map((x) => [
      shortAt(x.at), x.char, x.word, x.round || 1,
      x.attempts.map((a) => (a.self === 'same' ? 's' : a.self === 'diff' ? 'd' : '-')).join(''),
      x.attempts.map((a) => (a.blank ? '1' : '0')).join(''),
      x.attempts.map((a) => Math.min(9, a.peeks || 0)).join(''),
    ]),
    t: records.retention.filter(mine).map((x) => [shortAt(x.at), x.char, x.word, x.delay, x.mode, x.result || '']),
  };
}

// 交件資料 → 成績總表的資料列（與匯出 CSV 相同的欄位）
export function turnInRows(data) {
  if (!data || data.v !== 1 || !Array.isArray(data.p) || !Array.isArray(data.t)) throw new Error('交件格式不正確');
  const code = String(data.s || '');
  const lesson = String(data.l || '');
  const rows = [];
  for (const [at, char, word, round, selfs, blanks, peeks] of data.p) {
    [...String(selfs)].forEach((s, i) => {
      rows.push({
        type: 'recall', at, code, lesson, char, word,
        detail1: `${round > 1 ? `r${round}-` : ''}attempt${i + 1}`,
        detail2: String(blanks)[i] === '1' ? 'blank' : 'written',
        detail3: s === 's' ? 'same' : s === 'd' ? 'diff' : '',
        detail4: String(String(peeks)[i] ?? 0),
      });
    });
  }
  for (const [at, char, word, delay, mode, result] of data.t) {
    rows.push({ type: 'retention', at, code, lesson, char, word, detail1: delay, detail2: mode, detail3: result, detail4: '' });
  }
  return rows;
}

const KEY = 'recall-custom:collected';
export function loadCollected() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
// 加進收到的交件；同一筆（同一學生、同一練習頁）用新的取代舊的
export function addCollected(data) {
  const rows = turnInRows(data);
  const others = loadCollected().filter((r) => !(r.code === String(data.s) && r.lesson === String(data.l)));
  try { localStorage.setItem(KEY, JSON.stringify([...others, ...rows])); } catch { return false; }
  return rows;
}
export function clearCollected() { try { localStorage.removeItem(KEY); } catch { /* 略過 */ } }
