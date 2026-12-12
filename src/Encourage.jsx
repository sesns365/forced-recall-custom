import { useState } from 'react';
import { loadRecords } from './records.js';
import { targetOf } from './logic.js';

// 練完一頁：星星、完成徽章、進步之星，以及「今天的成果」卡（家長可以截圖給老師）
export function DoneRewards({ seat, label, entries }) {
  const sessions = loadRecords().sessions.filter((s) => s.seat === seat && s.lesson === label);
  const latest = new Map();
  for (const s of sessions) {
    const prev = latest.get(s.char);
    if (!prev || prev.at < s.at) latest.set(s.char, s);
  }
  const chars = entries.map(targetOf);
  const improved = chars.filter((c) => sessions.some((s) => s.char === c && (s.round || 1) > 1));
  const date = new Date().toLocaleDateString('zh-TW');
  return (
    <div className="rewards">
      <div className="stars" aria-label={`得到 ${chars.length} 顆星`}>
        {chars.map((c) => <span key={c} className="star"><span className="star-icon">★</span><span className="kai">{c}</span></span>)}
      </div>
      <p className="badge">完成徽章：《{label}》</p>
      {improved.length > 0 && <p className="improved">進步之星：{improved.join('、')}（多練一次就學會了！）</p>}
      <div className="result-card">
        <h3>今天的成果　{date}{seat ? `　代號 ${seat}` : ''}</h3>
        <table>
          <thead><tr><th>字</th><th>練了幾輪</th><th>最後自評一樣</th><th>看範字</th></tr></thead>
          <tbody>
            {chars.map((c) => {
              const s = latest.get(c);
              return (
                <tr key={c}>
                  <td className="kai">{c}</td>
                  <td>{s ? s.round || 1 : ''}</td>
                  <td>{s ? `${s.attempts.filter((a) => a.self === 'same').length}／${s.attempts.length}` : ''}</td>
                  <td>{s ? `${s.attempts.reduce((n, a) => n + (a.peeks || 0), 0)} 次` : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="hint">可以截圖傳給老師。</p>
      </div>
    </div>
  );
}

// 給陪練家長的說明
export function ParentGuide() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="small link-like" onClick={() => setOpen(true)}>家長怎麼陪？</button>
      {open && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="家長怎麼陪">
          <div className="modal-card">
            <h2>家長怎麼陪孩子練</h2>
            <ol>
              <li><b>讀、拆、看</b>：可以陪孩子一起唸語詞、唸口訣，說說這個字由哪些部件組成。</li>
              <li><b>蓋（遮住寫 4 遍）</b>：請不要提示，也不要讓孩子偷看。想不起來可以按「忘記了」看 3 秒，這是練習的一部分。</li>
              <li><b>對</b>：讓孩子自己一筆一筆對照範字，自己按「一樣」或「不一樣」。大人只陪著看，不替他判斷。</li>
              <li><b>寫錯沒關係</b>：系統會帶孩子回去再練一次。請稱讚孩子願意再練，不要責備。</li>
              <li>一次練 4 個字左右就好，累了可以按「首頁」休息，下次會接著練。</li>
            </ol>
            <button type="button" className="primary big" onClick={() => setOpen(false)}>知道了</button>
          </div>
        </div>
      )}
    </>
  );
}
