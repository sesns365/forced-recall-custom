import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Grade from './Grade.jsx';
import Merge from './Merge.jsx';
import { TestSetup } from './Test.jsx';
import { DEFAULT_SETTINGS, SPEEDS, DELAYS, TEST_MODES, EXPORT_REMIND_EVERY, exportFiles, targetOf } from './logic.js';
import { loadRecords, getUnexported, getExportedAt, markExported, CHANGED_EVENT } from './records.js';
import { loadLists, loadSeen, loadSettings, saveSettings, loadSeat } from './store.js';
import { encodeList, testUrl } from './share.js';
import { makeZip } from './zip.js';
import { speak } from './speech.js';

// 摺疊區塊：老師專區功能多，預設收起來，避免頁面太長
function Fold({ title, open = false, children }) {
  return (
    <details className="fold" open={open}>
      <summary>{title}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}

function Settings() {
  const [s, setS] = useState(() => loadSettings(DEFAULT_SETTINGS));
  const [saved, setSaved] = useState(false);
  const change = (patch) => {
    const next = { ...s, ...patch };
    setS(next);
    saveSettings(next);
    setSaved(true);
  };
  useEffect(() => { if (!saved) return undefined; const t = setTimeout(() => setSaved(false), 1200); return () => clearTimeout(t); }, [saved]);
  return (
    <div className="settings">
      <label className="check">
        <input type="checkbox" checked={s.narrate} onChange={(e) => change({ narrate: e.target.checked })} />
        筆畫報讀：看筆順時一筆一筆念「一，橫；二，豎……」，跟著寫時念出下一筆
      </label>
      {s.narrate && (
        <button type="button" className="small" onClick={() => speak('一，橫。二，豎鉤。三，窕。')}>試聽（以「扌」為例）</button>
      )}
      <div className="field">
        筆順動畫速度
        <div className="row left" role="radiogroup" aria-label="筆順動畫速度">
          {Object.entries(SPEEDS).map(([k, v]) => (
            <button key={k} type="button" role="radio" aria-checked={(s.speed || 'normal') === k} className={(s.speed || 'normal') === k ? 'primary' : ''} onClick={() => change({ speed: k })}>{v.label}</button>
          ))}
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={s.zhuyin !== false} onChange={(e) => change({ zhuyin: e.target.checked })} />
        語詞與句子加注音（字嗨注音標楷，破音字自動判斷；學生也可以在 ⚙ 自己開關）
      </label>
      <label className="check">
        <input type="checkbox" checked={s.quiz} onChange={(e) => change({ quiz: e.target.checked })} />
        練完全部的字，接著做隨堂測驗
      </label>
      {s.quiz && (
        <label className="field">
          隨堂測驗方式
          <select value={s.quizMode} onChange={(e) => change({ quizMode: e.target.value })}>
            {TEST_MODES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
      )}
      <label className="field">
        老師密碼（數字，可空白）
        <input inputMode="numeric" value={s.pin} placeholder="不設定" onChange={(e) => change({ pin: e.target.value.replace(/\D/g, '').slice(0, 8) })} />
      </label>
      <p className="hint">設定存在這台裝置，分享練習頁時會一起放進連結。學生裝置要從練習畫面進「老師專區」（匯出、批改）時，需輸入這組密碼。改了設定要重新分享連結。</p>
      {saved && <p className="message" role="status">已儲存</p>}
    </div>
  );
}

// 全班保留／追蹤測驗：產生測驗連結，學生掃 QR code 直接進入鎖定的測驗畫面
function TestLink() {
  const [lists] = useState(loadLists);
  const [index, setIndex] = useState(0);
  const [delay, setDelay] = useState('week1');
  const [mode, setMode] = useState('teacher');
  const [url, setUrl] = useState('');
  const [qr, setQr] = useState('');
  const list = lists[Math.min(index, lists.length - 1)];
  useEffect(() => {
    if (!list) return undefined;
    let live = true;
    encodeList(list, loadSettings(DEFAULT_SETTINGS)).then((code) => {
      if (!live) return;
      const u = testUrl(code, delay, mode);
      setUrl(u);
      QRCode.toString(u, { type: 'svg', margin: 1, errorCorrectionLevel: 'L' }).then((svg) => live && setQr(svg)).catch(() => setQr(''));
    });
    return () => { live = false; };
  }, [list, delay, mode]);
  if (!lists.length) return <p className="hint">先在首頁建立練習頁，才能產生測驗連結。</p>;
  return (
    <div className="test-link">
      <label className="field">
        練習頁
        <select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
          {lists.map((l, i) => <option key={l.id} value={i}>{l.title || '未命名'}（{l.items.map(targetOf).join('')}）</option>)}
        </select>
      </label>
      <div className="row left">
        <label className="field">
          類型
          <select value={delay} onChange={(e) => setDelay(e.target.value)}>{DELAYS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </label>
        <label className="field">
          方式
          <select value={mode} onChange={(e) => setMode(e.target.value)}>{TEST_MODES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </label>
      </div>
      <div className="share">
        {/* QR code 由 qrcode 套件產生的 SVG */}
        {qr && <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />}
        <div className="share-side">
          <p className="hint">學生掃描後輸入代號就進入測驗，畫面鎖定、看不到範字。測驗結果存在學生的裝置，請到各台的老師專區匯出。</p>
          <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="測驗連結" />
          <div className="row left">
            <button type="button" className="primary" onClick={() => navigator.clipboard?.writeText(url)}>複製連結</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ExportBox() {
  const [unexported, setUnexported] = useState(getUnexported);
  const [exportedAt, setExportedAt] = useState(getExportedAt);
  const records = loadRecords();
  useEffect(() => {
    const refresh = () => setUnexported(getUnexported());
    window.addEventListener(CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CHANGED_EVENT, refresh);
  }, []);
  // 紀錄只在本機；匯出為 ZIP（CSV＋全部字跡 PNG），由老師自行保存。
  function exportAll() {
    const zip = makeZip(exportFiles(loadRecords()));
    const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `強制回憶紀錄-${loadSeat() || '未填'}-${new Date().toISOString().slice(0, 10)}.zip`;
    link.click();
    URL.revokeObjectURL(url);
    markExported();
    setExportedAt(getExportedAt());
  }
  return (
    <div className="export-box">
      <p>這台裝置：練習 {records.sessions.length} 字次、測驗 {records.retention.length} 題。{unexported > 0 && `尚未匯出 ${unexported} 筆。`}</p>
      {exportedAt && <p className="hint">上次匯出：{new Date(exportedAt).toLocaleString('zh-TW')}</p>}
      <button type="button" className="primary" onClick={exportAll}>匯出這台裝置的紀錄（ZIP：CSV＋字跡）</button>
      <p className="hint">CSV 欄位：每一遍是否空白、自我檢核（一樣／不一樣）、看了幾次範字；測驗的類型、方式、批改結果、間隔天數。</p>
    </div>
  );
}

export default function Teacher({ onStartTest, offline = false }) {
  const unexported = getUnexported();
  const mine = loadLists().map((l) => ({ key: `mine:${l.id}`, label: l.title || '未命名', entries: l.items.map(({ word, pinyin, targetIdx, sentence }) => ({ word, pinyin, targetIdx, sentence })) }));
  const seen = loadSeen().filter((s) => !mine.some((m) => m.label === s.label && m.entries.map(targetOf).join('') === s.entries.map(targetOf).join('')));
  return (
    <div className="teacher-area">
      {unexported >= EXPORT_REMIND_EVERY && (
        <p role="status" className="reminder">已有 {unexported} 筆紀錄尚未匯出，建議展開「匯出紀錄」備份。</p>
      )}
      {!offline && <Fold title="老師設定（筆畫報讀、隨堂測驗、密碼）"><Settings /></Fold>}
      {!offline && <Fold title="保留／追蹤測驗：全班測驗連結"><TestLink /></Fold>}
      <Fold title="保留／追蹤測驗：在這台裝置開始"><TestSetup lessons={[...seen, ...mine]} onStart={onStartTest} /></Fold>
      <Fold title="批改測驗"><Grade /></Fold>
      <Fold title="匯出紀錄"><ExportBox /></Fold>
      <Fold title="匯入合併多台裝置"><Merge /></Fold>
    </div>
  );
}
