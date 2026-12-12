// 下載單一 HTML 檔：把練習頁、老師設定、這幾個字的筆順／部件／筆畫名稱、步驟圖與網站文字字型
// 放進同一個檔案，離線也能練習。課文句子的字型在連網時會從網站載入，離線時改用電腦內建的標楷體。
import { loadParts, loadStrokes } from './data.js';
import { targetOf } from './logic.js';
import { encodeList } from './share.js';

const BASE = import.meta.env.BASE_URL;

async function asDataUrl(path) {
  const res = await fetch(BASE + path);
  if (!res.ok) throw new Error(`讀取 ${path} 失敗`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// 檔名只留國字、英數、空白、. _ -
export const safeFileName = (title) => (title || '強制回憶寫字').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 40) || '強制回憶寫字';

export async function buildOfflineHtml(list, settings) {
  const chars = list.items.map(targetOf);
  const [template, allParts, names, code, font, logo, ...steps] = await Promise.all([
    fetch(`${BASE}offline/offline.html`).then((r) => { if (!r.ok) throw new Error('讀取離線版樣板失敗'); return r.text(); }),
    loadParts(),
    fetch(`${BASE}stroke-names.json`).then((r) => r.json()),
    encodeList(list, settings),
    asDataUrl('fonts/kai-ui.woff2'),
    asDataUrl('se365-logo.png'),
    ...[1, 2, 3, 4, 5].map((n) => asDataUrl(`steps/step-${n}.jpg`)),
  ]);
  const strokes = {};
  for (const c of chars) strokes[c] = await loadStrokes(c);
  const pick = (obj) => Object.fromEntries(chars.filter((c) => obj[c] !== undefined).map((c) => [c, obj[c]]));
  const data = {
    code,
    parts: pick(allParts),
    strokes,
    names: pick(names),
    images: { logo, ...Object.fromEntries(steps.map((s, i) => [`step-${i + 1}`, s])) },
  };
  const site = new URL(BASE, window.location.href).href;
  const head = [
    `<title>${(list.title || '強制回憶寫字').replace(/[<&>]/g, '')}｜練習</title>`,
    `<style>@font-face{font-family:'MOEKaiUI';src:url(${font}) format('woff2');}</style>`,
    `<link rel="stylesheet" href="${site}fonts/kai.css" />`,
    `<script id="emb-data" type="application/json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
  ].join('\n');
  // 程式碼裡也可能出現「</head>」字樣，所以找最後一個（真正的 head 結尾），用切片插入，避免 replace 的 $ 特殊字元
  const page = template.replace(/<title>[^<]*<\/title>/, () => '');
  const at = page.lastIndexOf('</head>');
  if (at < 0) throw new Error('離線版樣板格式不正確');
  return `${page.slice(0, at)}${head}\n${page.slice(at)}`;
}

export async function downloadOfflineHtml(list, settings) {
  const html = await buildOfflineHtml(list, settings);
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeFileName(list.title)}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
