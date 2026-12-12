import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import Grade from './Grade.jsx';
import Merge from './Merge.jsx';
import { TestSetup } from './Test.jsx';
import { DEFAULT_SETTINGS, SPEEDS, ORDERS, MAX_ROUNDS, DELAYS, TEST_MODES, EXPORT_REMIND_EVERY, exportFiles, targetOf } from './logic.js';
import { loadRecords, getUnexported, getExportedAt, markExported, CHANGED_EVENT } from './records.js';
import { loadLists, loadSeen, loadSettings, saveSettings, loadSeat, patchList, today } from './store.js';
import Summary from './Summary.jsx';
import { Scanner } from './TurnIn.jsx';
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
      <div className="field">
        「蓋」的寫法
        <div className="row left" role="radiogroup" aria-label="蓋的寫法">
          {ORDERS.map(([k, t]) => (
            <button key={k} type="button" role="radio" aria-checked={(s.order || 'each') === k} className={(s.order || 'each') === k ? 'primary' : ''} onClick={() => change({ order: k })}>{t}</button>
          ))}
        </div>
        <span className="hint">輪流寫：全部的字先讀、拆、看，再每個字輪流寫 1 遍、共寫 4 輪，最後逐字核對。每一遍之間隔比較久，更需要從記憶裡把字想出來。</span>
      </div>
      <label className="check">
        <input type="checkbox" checked={Boolean(s.lite)} onChange={(e) => change({ lite: e.target.checked })} />
        精簡模式：「拆」跳過拆部件、組部件，只看筆順（同時顯示部件與口訣）和練習寫（適合一般學生、時間較少時）
      </label>
      <label className="check">
        <input type="checkbox" checked={s.relearn !== false} onChange={(e) => change({ relearn: e.target.checked })} />
        4 遍裡有 2 遍以上「不一樣」，回到「拆」再練一輪（每個字最多練 {MAX_ROUNDS} 輪）
      </label>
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
        <input inputMode="numeric" value={s.pin} placeholder="不設定" onChange={(e) => { sessionStorage.setItem('recall-custom:gateOk', '1'); change({ pin: e.target.value.replace(/\D/g, '').slice(0, 8) }); }} />
      </label>
      <p className="hint">設定存在這台裝置，分享練習頁時會一起放進連結。學生裝置要從練習畫面進「老師專區」（匯出、批改）時，需輸入這組密碼。改了設定要重新分享連結。</p>
      {saved && <p className="message" role="status">已儲存</p>}
    </div>
  );
}

// 全班保留／追蹤測驗：產生測驗連結，學生掃 QR code 直接進入鎖定的測驗畫面
function TestLink({ preset, onMarked }) {
  const [lists] = useState(loadLists);
  const [index, setIndex] = useState(() => Math.max(0, lists.findIndex((l) => l.id === preset?.id)));
  const [delay, setDelay] = useState(preset?.delay || 'week1');
  const [marked, setMarked] = useState('');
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
            <button type="button" onClick={() => { window.location.hash = `#/print/${list.id}/listen`; }}>列印紙本：聽寫</button>
            <button type="button" onClick={() => { window.location.hash = `#/print/${list.id}/zhuyin`; }}>列印紙本：看注音寫國字</button>
            {delay !== 'immediate' && (
              <button type="button" onClick={() => { patchList(list.id, { testsDone: { ...(list.testsDone || {}), [delay]: today() } }); setMarked(delay); onMarked?.(); }}>
                {marked === delay || list.testsDone?.[delay] ? '已標記完成' : `標記${delay === 'week1' ? '一週後' : '兩週後'}測驗已做`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const DAY = 86400000;
const daysSince = (date) => Math.floor((Date.parse(today()) - Date.parse(date)) / DAY);

// 保留測驗提醒：依練習頁的教學日期，提醒一週後（第 7 天起）、兩週後（第 14 天起）測驗
function Reminders({ onOpen, version }) {
  const lists = loadLists().filter((l) => l.taughtAt);
  const due = [];
  for (const l of lists) {
    const d = daysSince(l.taughtAt);
    for (const [key, label, day] of [['week1', '一週後', 7], ['week2', '兩週後', 14]]) {
      if (l.testsDone?.[key]) continue;
      if (d >= day) due.push({ l, key, label, d, soon: false });
      else if (d >= day - 2) due.push({ l, key, label, d, soon: true, left: day - d });
    }
  }
  if (!due.length) return null;
  return (
    <div className="reminders" data-v={version}>
      {due.map(({ l, key, label, d, soon, left }) => (
        <div key={l.id + key} className={'reminder-item' + (soon ? ' soon' : '')}>
          <span>《{l.title || '未命名'}》教學後第 {d} 天：{soon ? `再 ${left} 天要做${label}測驗` : `該做${label}測驗了`}</span>
          <button type="button" className="small" onClick={() => onOpen({ id: l.id, delay: key })}>產生測驗連結／紙本</button>
          {!soon && (
            <button type="button" className="small" onClick={() => { patchList(l.id, { testsDone: { ...(l.testsDone || {}), [key]: today() } }); onOpen(null); }}>已做完</button>
          )}
        </div>
      ))}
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
  const [preset, setPreset] = useState(null);
  const [version, setVersion] = useState(0);
  const open = (p) => { setPreset(p); setVersion((v) => v + 1); };
  const unexported = getUnexported();
  const mine = loadLists().map((l) => ({ key: `mine:${l.id}`, label: l.title || '未命名', entries: l.items.map(({ word, pinyin, targetIdx, sentence }) => ({ word, pinyin, targetIdx, sentence })) }));
  const seen = loadSeen().filter((s) => !mine.some((m) => m.label === s.label && m.entries.map(targetOf).join('') === s.entries.map(targetOf).join('')));
  return (
    <div className="teacher-area">
      {unexported >= EXPORT_REMIND_EVERY && (
        <p role="status" className="reminder">已有 {unexported} 筆紀錄尚未匯出，建議展開「匯出紀錄」備份。</p>
      )}
      {!offline && <Reminders onOpen={open} version={version} />}
      {!offline && (
        <div className="row left">
          <button type="button" onClick={() => { window.location.hash = '#/lib'; }}>部件口訣庫：審核部件、口訣、易錯提醒</button>
        </div>
      )}
      {!offline && <Fold title="老師設定（寫法、注音、筆順、隨堂測驗、密碼）"><Settings /></Fold>}
      {!offline && (
        <Fold key={`t${version}`} title="保留／追蹤測驗：全班測驗連結、紙本測驗單" open={Boolean(preset)}>
          <TestLink preset={preset} onMarked={() => setVersion((v) => v + 1)} />
        </Fold>
      )}
      <Fold title="保留／追蹤測驗：在這台裝置開始"><TestSetup lessons={[...seen, ...mine]} onStart={onStartTest} /></Fold>
      <Fold title="批改測驗"><Grade /></Fold>
      {!offline && <Fold title="掃描交件 QR code"><Scanner onCollected={() => setVersion((v) => v + 1)} /></Fold>}
      <Fold title="成績總表（每位學生、每個字）"><Summary refresh={version} /></Fold>
      <Fold title="匯出紀錄"><ExportBox /></Fold>
      <Fold title="匯入合併多台裝置"><Merge /></Fold>
    </div>
  );
}
