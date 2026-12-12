// 本機儲存：老師的練習頁、學生的練習進度（只存在這台裝置）
const LISTS = 'recall-custom:lists';
const DONE = 'recall-custom:done:';

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};

export const loadLists = () => read(LISTS, []).filter((l) => l && l.id && Array.isArray(l.items));
export function saveList(list) {
  const lists = loadLists().filter((l) => l.id !== list.id);
  return write(LISTS, [{ ...list, updatedAt: new Date().toISOString() }, ...lists]);
}
export const deleteList = (id) => write(LISTS, loadLists().filter((l) => l.id !== id));
export const getList = (id) => loadLists().find((l) => l.id === id);
export function patchList(id, patch) {
  const lists = loadLists();
  const i = lists.findIndex((l) => l.id === id);
  if (i < 0) return false;
  lists[i] = { ...lists[i], ...patch };
  return write(LISTS, lists);
}
// 教學日期（第一次分享、下載或在這台練習的那天），保留測驗提醒依這天計算
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const loadDone = (key) => new Set(read(DONE + key, []));
export const saveDone = (key, set) => write(DONE + key, [...set]);
export const clearDone = (key) => localStorage.removeItem(DONE + key);

// 這台裝置練過的練習頁（保留／追蹤測驗可以直接選）
const SEEN = 'recall-custom:seen';
export const loadSeen = () => read(SEEN, []).filter((l) => l && l.key && Array.isArray(l.entries));
export function rememberLesson(key, label, entries, code) {
  const rest = loadSeen().filter((l) => l.key !== key);
  write(SEEN, [{ key, label, entries, code, at: new Date().toISOString() }, ...rest].slice(0, 40));
}
export const forgetLesson = (key) => write(SEEN, loadSeen().filter((l) => l.key !== key));

// 練習到一半的狀態（每個練習頁、每個代號各自一份），回首頁或關掉再開都能接著練
const STATE = 'recall-custom:state:';
export const loadPracticeState = (key) => read(STATE + key, null);
export const savePracticeState = (key, state) => write(STATE + key, state);
export const clearPracticeState = (key) => { try { localStorage.removeItem(STATE + key); } catch { /* 略過 */ } };

// 老師設定（這台裝置）：分享練習頁時一起放進連結
const SETTINGS = 'recall-custom:settings';
export const loadSettings = (defaults) => ({ ...defaults, ...read(SETTINGS, {}) });
export const saveSettings = (s) => write(SETTINGS, s);

// 代號：這台裝置目前的學生代號
const CODE = 'recall-custom:code';
export const loadSeat = () => localStorage.getItem(CODE) || '';
export const saveSeat = (v) => { try { localStorage.setItem(CODE, v); } catch { /* 略過 */ } };
