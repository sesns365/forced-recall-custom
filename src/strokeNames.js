// 筆畫名稱（報讀用）：public/stroke-names.json 每個字一串代碼，一個字母代表一筆（資料來自自由練字板）。
// 名稱依教育部筆順資料的筆形判斷，少數字可能與課本用語略有不同。
import { embedded } from './embedded.js';

export const STROKE_NAMES = ['橫', '豎', '撇', '捺', '點', '挑', '橫折', '橫撇', '橫鉤', '豎折', '豎挑', '豎鉤', '豎彎', '豎彎鉤', '撇折', '撇點', '斜鉤', '臥鉤', '彎鉤', '橫折鉤', '橫折彎鉤', '橫斜鉤', '橫折折撇', '橫撇彎鉤', '豎折折鉤', '橫折折', '橫折折折', '橫折折折鉤', '橫折挑', '豎折折', '橫折彎', '撇挑', '豎撇', '橫折折鉤'];
const CODE = 'abcdefghijklmnopqrstuvwxyzABCDEFGH';
const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function chineseNumber(n) {
  if (!Number.isInteger(n) || n < 0 || n > 99) return String(n);
  if (n < 10) return DIGITS[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return (tens === 1 ? '' : DIGITS[tens]) + '十' + (ones ? DIGITS[ones] : '');
}

// 裝置語音容易把「撇」「挑」念錯聲調，改用同音字代讀，畫面仍顯示原字。
export const strokeSpeech = (n, name) => chineseNumber(n) + (name ? '，' + name.replaceAll('撇', '苤').replaceAll('挑', '窕') : '');
export const strokeLabel = (n, name) => `第 ${n} 筆${name ? `：${name}` : ''}`;

export function decodeStrokeNames(code, count) {
  if (typeof code !== 'string' || code.length !== count) return null;
  const names = [...code].map((letter) => STROKE_NAMES[CODE.indexOf(letter)]);
  return names.every(Boolean) ? names : null;
}

let cache;
export function strokeNamesFor(char, count) {
  if (embedded()) return Promise.resolve(decodeStrokeNames(embedded().names?.[char], count));
  cache ??= fetch(`${import.meta.env.BASE_URL}stroke-names.json`).then((r) => (r.ok ? r.json() : {})).catch(() => { cache = undefined; return {}; });
  return cache.then((all) => decodeStrokeNames(all[char], count));
}
