// 下載的單一 HTML 檔：練習資料放在 <script id="emb-data" type="application/json">，離線也能用。
let cached;
export function embedded() {
  if (cached === undefined) {
    const el = typeof document !== 'undefined' && document.getElementById('emb-data');
    try { cached = el ? JSON.parse(el.textContent) : null; } catch { cached = null; }
  }
  return cached;
}
