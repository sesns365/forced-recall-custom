// 資料讀取：課本語詞、自動部件、筆順（public/ 底下的靜態檔）
import { embedded } from './embedded.js';
import { validLib, loadLocalLib, libToParts } from './lib.js';

const BASE = import.meta.env.BASE_URL;

async function getJson(path) {
  const response = await fetch(BASE + path);
  if (!response.ok) throw new Error(`讀取 ${path} 失敗`);
  return response.json();
}

let curriculum;
export const loadCurriculum = () => (curriculum ??= getJson('data/curriculum.json').catch((e) => { curriculum = undefined; throw e; }));

let parts;
// 自動部件 ← 全站口訣庫（public/data/parts-lib.json）← 這台裝置的口訣庫
let base;
// 自動部件＋全站口訣庫（不含這台裝置的口訣庫）
export const loadBaseParts = () => (base ??= Promise.all([getJson('data/parts.json'), getJson('data/parts-lib.json').catch(() => ({}))]).then(([auto, site]) => {
  const merged = { ...auto };
  for (const [c, e] of Object.entries(validLib(site))) merged[c] = { ...(auto[c] || {}), ...libToParts(e) };
  return merged;
}).catch((e) => { base = undefined; throw e; }));

async function buildParts() {
  if (embedded()) return embedded().parts;
  const merged = { ...(await loadBaseParts()) };
  for (const [c, e] of Object.entries(loadLocalLib())) merged[c] = { ...(merged[c] || {}), ...libToParts(e) };
  return merged;
}
export const loadParts = () => (parts ??= buildParts().catch((e) => { parts = undefined; throw e; }));
export const resetParts = () => { parts = undefined; };

const strokeCache = new Map();
export function loadStrokes(char) {
  if (strokeCache.has(char)) return strokeCache.get(char);
  const pending = (async () => {
    const emb = embedded();
    if (emb) {
      if (!emb.strokes?.[char]) throw new Error(`「${char}」沒有筆順資料`);
      return emb.strokes[char];
    }
    const hex = char.codePointAt(0).toString(16).toUpperCase();
    let data;
    try {
      data = await getJson(`strokes/${hex}.json`);
    } catch {
      throw new Error(`「${char}」沒有筆順資料`);
    }
    if (!Array.isArray(data.strokes) || !data.strokes.length) throw new Error('筆順資料格式不正確');
    return data;
  })();
  strokeCache.set(char, pending);
  pending.catch(() => strokeCache.delete(char));
  return pending;
}

// 哪些字有筆順資料：用 HEAD 檢查，結果快取
const hasCache = new Map();
export function hasStrokes(char) {
  if (!hasCache.has(char)) hasCache.set(char, loadStrokes(char).then(() => true, () => false));
  return hasCache.get(char);
}

// 破音字資料（句子注音用）
let poyin;
export const loadPoyin = () => (poyin ??= (embedded()?.poyin ? Promise.resolve(embedded().poyin) : getJson('data/poyin.json')).catch((e) => { poyin = undefined; throw e; }));
