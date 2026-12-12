// 資料讀取：課本語詞、自動部件、筆順（public/ 底下的靜態檔）
const BASE = import.meta.env.BASE_URL;

async function getJson(path) {
  const response = await fetch(BASE + path);
  if (!response.ok) throw new Error(`讀取 ${path} 失敗`);
  return response.json();
}

let curriculum;
export const loadCurriculum = () => (curriculum ??= getJson('data/curriculum.json').catch((e) => { curriculum = undefined; throw e; }));

let parts;
export const loadParts = () => (parts ??= getJson('data/parts.json').catch((e) => { parts = undefined; throw e; }));

const strokeCache = new Map();
export function loadStrokes(char) {
  if (strokeCache.has(char)) return strokeCache.get(char);
  const pending = (async () => {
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
