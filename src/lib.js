// 部件口訣庫：老師審過的部件、口訣、易錯提醒。
// 這台裝置的口訣庫存在瀏覽器；匯出的 JSON 上傳成網站的 public/data/parts-lib.json，就變成全站共用。
// 格式：{ 字: { parts: [{label, strokes}] | null（不拆）, mnemonic, tips, reviewed: 日期 } }
import { targetOf } from './logic.js';

const KEY = 'recall-custom:lib';

export function loadLocalLib() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
export function saveLocalLib(lib) {
  try { localStorage.setItem(KEY, JSON.stringify(lib)); return true; } catch { return false; }
}

// 口訣庫的一筆 → 練習用的部件資料
export function libToParts(entry) {
  if (!entry) return undefined;
  return { parts: entry.parts || [], mnemonic: entry.parts ? entry.mnemonic || '' : '', ...(entry.tips ? { tips: entry.tips } : {}), reviewed: true };
}

export function validLib(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out = {};
  for (const [c, e] of Object.entries(data)) {
    if (Array.from(c).length !== 1 || !e || typeof e !== 'object') continue;
    const parts = Array.isArray(e.parts) ? e.parts.filter((p) => p && typeof p.label === 'string' && Array.isArray(p.strokes)).map((p) => ({ label: p.label.slice(0, 4), strokes: p.strokes.filter(Number.isInteger) })) : null;
    out[c] = { parts, mnemonic: String(e.mnemonic || '').slice(0, 30), tips: String(e.tips || '').slice(0, 80), reviewed: String(e.reviewed || '') };
  }
  return out;
}

// 分享前把這台的口訣庫放進練習頁（學生裝置沒有老師的口訣庫）。老師在練習頁裡個別改過的優先。
export function applyLocalLib(list) {
  const lib = loadLocalLib();
  if (!Object.keys(lib).length) return list;
  return {
    ...list,
    items: list.items.map((it) => {
      const e = lib[targetOf(it)];
      if (!e) return it;
      const next = { ...it };
      if (it.parts === undefined) { next.parts = e.parts; next.mnemonic = e.mnemonic || ''; }
      if (!it.tips && e.tips) next.tips = e.tips;
      return next;
    }),
  };
}
