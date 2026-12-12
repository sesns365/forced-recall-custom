import { useEffect, useMemo, useState } from 'react';
import { toCsv } from './logic.js';
import { loadRecords, CHANGED_EVENT } from './records.js';
import { readZip } from './zip.js';
import { parseCsv, summarize, summaryCsv, percent } from './summary.js';
import { loadCollected, clearCollected } from './turnin.js';

// 成績總表：這台裝置的紀錄，或一次選取多台裝置匯出的 ZIP（也可以選「匯入合併」產生的 ZIP）
export default function Summary({ refresh = 0 }) {
  const [source, setSource] = useState('local');
  const [imported, setImported] = useState(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  // 批改或練習後重新整理
  useEffect(() => {
    const on = () => setTick((n) => n + 1);
    window.addEventListener(CHANGED_EVENT, on);
    return () => window.removeEventListener(CHANGED_EVENT, on);
  }, []);
  const rows = useMemo(() => {
    if (source === 'local') return parseCsv(toCsv(loadRecords()));
    if (source === 'collected') return loadCollected();
    return imported?.rows ?? [];
  }, [source, imported, tick, refresh]);
  const collectedCount = useMemo(() => new Set(loadCollected().map((r) => r.code + r.lesson)).size, [tick]);
  const sum = useMemo(() => summarize(rows), [rows]);

  async function pick(event) {
    const files = [...event.target.files];
    if (!files.length) return;
    setError('');
    try {
      const all = [];
      for (const f of files) {
        const entries = readZip(new Uint8Array(await f.arrayBuffer()));
        const csv = entries.find((e) => e.name === 'records.csv' || e.name === '總表.csv');
        if (csv) all.push(...parseCsv(new TextDecoder().decode(csv.data)));
      }
      if (!all.length) throw new Error('沒有找到紀錄，請選匯出的 ZIP 檔。');
      setImported({ rows: all, files: files.length });
      setSource('import');
    } catch (e) {
      setError(e.message || '讀取失敗');
    } finally {
      event.target.value = '';
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([summaryCsv(sum)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `強制回憶成績總表-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="summary">
      <div className="row left">
        <button type="button" aria-pressed={source === 'local'} onClick={() => setSource('local')}>這台裝置</button>
        <button type="button" aria-pressed={source === 'collected'} onClick={() => setSource('collected')}>收到的交件（{collectedCount}）</button>
        <label className="button-link">
          選多台裝置的 ZIP
          <input type="file" accept=".zip,application/zip" multiple hidden onChange={pick} />
        </label>
        {imported && <button type="button" aria-pressed={source === 'import'} onClick={() => setSource('import')}>已匯入 {imported.files} 個檔</button>}
        <button type="button" className="primary" disabled={!sum.items.length} onClick={download}>下載總表（CSV）</button>
      </div>
      {error && <p className="warn">{error}</p>}
      {source === 'collected' && (
        <p className="hint">學生用 QR code 交件的紀錄（不含字跡）。測驗要在學生裝置批改後再交件，才會有 ○△×。
          {collectedCount > 0 && <button type="button" className="small" onClick={() => { if (window.confirm('清除收到的交件？')) { clearCollected(); setTick((n) => n + 1); } }}>清除收到的交件</button>}
        </p>
      )}
      {!sum.items.length ? <p className="hint">還沒有紀錄。</p> : (
        <>
          <h3>每位學生</h3>
          <div className="table-wrap">
            <table className="sum-table">
              <thead><tr><th>代號</th><th>練習字數</th><th>重練字數</th><th>立即</th><th>一週後</th><th>兩週後</th><th>自評與立即測驗一致</th></tr></thead>
              <tbody>
                {sum.students.map((s) => (
                  <tr key={s.code}><td>{s.code}</td><td>{s.chars}</td><td>{s.relearned}</td><td>{percent(s.immediate)}</td><td>{percent(s.week1)}</td><td>{percent(s.week2)}</td><td>{percent(s.agreement)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">正確率只算 ○；自評與立即測驗一致＝最後一遍自評「一樣」且立即測驗 ○，或自評「不一樣」且立即測驗不是 ○（學生自我監控是否準確）。測驗要先批改才會列入。</p>
          <h3>每個字</h3>
          <div className="table-wrap">
            <table className="sum-table">
              <thead><tr><th>代號</th><th>練習頁</th><th>字</th><th>練習輪數</th><th>自評一樣</th><th>看範字</th><th>立即</th><th>一週後</th><th>兩週後</th></tr></thead>
              <tbody>
                {sum.items.map((it) => (
                  <tr key={`${it.code}|${it.lesson}|${it.char}`}>
                    <td>{it.code}</td><td>{it.lesson}</td><td className="kai sum-char">{it.char}</td><td>{it.rounds || ''}</td>
                    <td>{it.selfTotal ? `${it.selfSame}/${it.selfTotal}` : ''}</td><td>{it.selfTotal ? it.peeks : ''}</td>
                    <td>{it.tests.immediate}</td><td>{it.tests.week1}</td><td>{it.tests.week2}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
