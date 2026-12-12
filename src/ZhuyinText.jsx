import { useEffect, useState } from 'react';
import { loadPoyin } from './data.js';
import { makeZhuyin, withSelector } from './zhuyin.js';

// 字嗨注音標楷：字旁直接帶注音。engine 載入前先顯示一般文字。
let enginePromise;
export function useZhuyinEngine(enabled = true) {
  const [engine, setEngine] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    enginePromise ??= loadPoyin().then(makeZhuyin);
    enginePromise.then((e) => live && setEngine(e)).catch(() => { enginePromise = undefined; });
    return () => { live = false; };
  }, [enabled]);
  return enabled ? engine : null;
}

// 練習語詞的讀音（課本／老師給的注音）鎖定在句子裡語詞的位置
function wordLocks(engine, entry, start) {
  const locks = {};
  const chars = Array.from(entry.word);
  const syl = (entry.pinyin || '').trim().split(/\s+/);
  if (syl.length !== chars.length) return locks;
  chars.forEach((c, k) => {
    const j = engine.readingIndex(c, syl[k]);
    if (j !== undefined) locks[start + k] = j;
  });
  return locks;
}

// 句子（已填入目標字）的注音單位，以及目標字的位置；沒有例句時用語詞
export function sentenceUnits(engine, entry) {
  const raw = entry.sentence && /\[\s*\]/.test(entry.sentence) ? entry.sentence : null;
  let chars;
  let at;
  if (raw) {
    const [before, after] = raw.split(/\[\s*\]/);
    chars = [...Array.from(before), Array.from(entry.word)[entry.targetIdx], ...Array.from(after)];
    at = Array.from(before).length;
  } else {
    chars = Array.from(entry.word);
    at = entry.targetIdx;
  }
  const start = at - entry.targetIdx;
  return { units: engine.annotate(chars.join(''), wordLocks(engine, entry, start)), at };
}

export function wordUnits(engine, entry) {
  return engine.annotate(entry.word, wordLocks(engine, entry, 0));
}

// units → 畫面。mask：回想階段，目標字換成「＿＿」、句中其他相同的字換成「○」（都不帶注音）
export function ZhuyinUnits({ units, at = -1, mask = false, className = '' }) {
  const target = at >= 0 ? units[at]?.c : '';
  const parts = [];
  let buf = '';
  const flush = () => { if (buf) { parts.push(buf); buf = ''; } };
  units.forEach((u, i) => {
    if (i === at) {
      flush();
      parts.push(mask ? <span key={i} className="zy-blank">＿＿</span> : <span key={i} className="target">{withSelector(u)}</span>);
    } else if (mask && u.c === target) {
      flush();
      parts.push(<span key={i} className="zy-plain">○</span>);
    } else {
      buf += withSelector(u);
    }
  });
  flush();
  return <span className={`zy-text ${className}`}>{parts}</span>;
}
