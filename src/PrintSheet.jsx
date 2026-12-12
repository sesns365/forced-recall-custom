import { useEffect } from 'react';
import { targetOf, zhuyinOf } from './logic.js';
import { useZhuyinEngine, sentenceUnits } from './ZhuyinText.jsx';
import { withSelector } from './zhuyin.js';
import { ZhuyinColumn } from './Zhuyin.jsx';

// 紙本測驗單（A4 直式）：listen 聽寫（老師唸題，附老師用題目單）；zhuyin 看注音寫國字（句子帶注音，目標字留田字格）
const Box = ({ zy }) => (
  <span className="p-box-wrap">
    <span className="p-box" />
    {zy && <ZhuyinColumn text={zy} className="p-zy" />}
  </span>
);

export default function PrintSheet({ list, mode, onBack }) {
  const engine = useZhuyinEngine(mode === 'zhuyin');
  useEffect(() => {
    document.title = `${list.title || '練習頁'}｜紙本測驗單`;
  }, [list]);
  const head = (
    <div className="p-head">
      <h1>{list.title || '強制回憶寫字'}｜{mode === 'zhuyin' ? '看注音寫國字' : '聽寫'}</h1>
      <p>班級＿＿＿＿　座號＿＿＿＿　姓名＿＿＿＿＿＿　日期＿＿＿＿＿＿</p>
    </div>
  );
  return (
    <div className="print-page">
      <div className="no-print row left">
        <button type="button" onClick={onBack}>返回</button>
        <button type="button" className="primary" onClick={() => window.print()}>列印</button>
        <span className="hint">列印時請選 A4、直向；{mode === 'listen' ? '第 2 頁是老師唸題用的題目單。' : '句子注音用字嗨注音標楷，請等注音出現後再列印。'}</span>
      </div>
      <section className="sheet">
        {head}
        {mode === 'listen' ? (
          <ol className="p-grid">
            {list.items.map((it, i) => <li key={i}><span className="p-no">{i + 1}</span><span className="p-box" /></li>)}
          </ol>
        ) : (
          <ol className="p-lines">
            {list.items.map((it, i) => {
              const zy = zhuyinOf(it);
              if (!engine) return <li key={i}>…</li>;
              const { units, at } = sentenceUnits(engine, it);
              return (
                <li key={i}>
                  <span className="p-no">{i + 1}</span>
                  <span className="zy-text p-sentence">
                    {units.slice(0, at).map(withSelector).join('')}
                    <Box zy={zy} />
                    {units.slice(at + 1).map((u) => (u.c === targetOf(it) ? '○' : withSelector(u))).join('')}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      {mode === 'listen' && (
        <section className="sheet">
          <div className="p-head"><h1>{list.title || '強制回憶寫字'}｜聽寫題目（老師用）</h1></div>
          <ol className="p-key">
            {list.items.map((it, i) => (
              <li key={i}><b>{i + 1}.</b>　<span className="kai">{targetOf(it)}</span>　{it.word}（{zhuyinOf(it) ?? it.pinyin}）　{it.sentence ? it.sentence.replace(/\[\s*\]/, targetOf(it)) : ''}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
