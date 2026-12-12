// 本機儲存：老師的練習單、學生的練習進度（只存在這台裝置）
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

export const loadDone = (key) => new Set(read(DONE + key, []));
export const saveDone = (key, set) => write(DONE + key, [...set]);
export const clearDone = (key) => localStorage.removeItem(DONE + key);
