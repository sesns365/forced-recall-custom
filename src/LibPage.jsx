import { useEffect, useMemo, useState } from 'react';
import PartsEditor from './PartsEditor.jsx';
import StrokeView from './StrokeView.jsx';
import { BookPicker } from './Builder.jsx';
import { loadCurriculum, loadBaseParts, resetParts } from './data.js';
import { useStroke } from './Steps.jsx';
import { extractChars, autoMnemonic } from './logic.js';
import { loadLocalLib, saveLocalLib, validLib } from './lib.js';
import { today } from './store.js';

// 部件口訣庫：逐字審核自動拆好的部件與口訣，審過的字之後建立練習頁會直接套用
function LibItem({ char, auto, entry, onSave, onRemove }) {
  const stroke = useStroke(char);
  const [editing, setEditing] = useState(false);
  const [tips, setTips] = useState(entry?.tips ?? auto?.tips ?? '');
  const current = entry ? { parts: entry.parts, mnemonic: entry.mnemonic } : { parts: auto?.parts?.length ? auto.parts : null, mnemonic: auto?.mnemonic || '' };
  const groups = current.parts ? current.parts.map((p) => p.strokes) : null;
  const status = entry ? '已審' : auto?.parts?.some((p) => !p.label) ? '需補部件名稱' : auto?.parts?.length ? '自動' : '不拆';
  return (
    <article className={'lib-item' + (entry ? ' lib-done' : '')}>
      <div className="lib-head">
        <div className="lib-glyph">{stroke.data ? <StrokeView data={stroke.data} groups={groups} /> : <span className="kai big-char">{char}</span>}</div>
        <div className="lib-info">
          <span className={'tag' + (entry ? '' : ' tag-auto')}>{status}</span>
          <p className="kai lib-parts">{current.parts ? current.parts.map((p) => p.label || '？').join('＋') : '不拆部件'}</p>
          {current.parts && <p className="lib-mn">口訣：{current.mnemonic || autoMnemonic(current.parts, char) || '（無）'}</p>}
          {(entry?.tips || auto?.tips) && <p className="hint">易錯：{entry?.tips || auto?.tips}</p>}
        </div>
      </div>
      <div className="row left">
        {!entry && !current.parts?.some((p) => !p.label) && (
          <button type="button" className="small primary" onClick={() => onSave({ parts: current.parts, mnemonic: current.mnemonic || autoMnemonic(current.parts, char), tips: tips || '' })}>照這樣，標為已審</button>
        )}
        <button type="button" className="small" disabled={!stroke.data} onClick={() => setEditing(!editing)}>{editing ? '收起' : '修改'}</button>
        {entry && <button type="button" className="small" onClick={onRemove}>取消已審</button>}
      </div>
      {editing && stroke.data && (
        <>
          <label className="field">
            易錯提醒（可空白）
            <input value={tips} maxLength={80} placeholder="例如：下面是「九」，不是「丸」" onChange={(e) => setTips(e.target.value)} />
          </label>
          <PartsEditor
            char={char}
            data={stroke.data}
            value={{ parts: entry ? entry.parts : undefined, mnemonic: entry?.mnemonic }}
            autoValue={auto || {}}
            onCancel={() => setEditing(false)}
            onSave={(v) => { onSave({ parts: v.parts, mnemonic: v.mnemonic, tips }); setEditing(false); }}
          />
        </>
      )}
    </article>
  );
}

export default function LibPage() {
  const [books, setBooks] = useState(null);
  const [auto, setAuto] = useState({});
  const [lib, setLib] = useState(loadLocalLib);
  const [mode, setMode] = useState('book');
  const [chars, setChars] = useState([]);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    Promise.all([loadCurriculum(), loadBaseParts()]).then(([b, p]) => { setBooks(b); setAuto(p); });
  }, []);

  function update(next) {
    setLib(next);
    saveLocalLib(next);
    resetParts();
  }
  const save = (c, v) => update({ ...lib, [c]: { parts: v.parts ?? null, mnemonic: v.parts ? v.mnemonic || '' : '', tips: v.tips || '', reviewed: today() } });
  const remove = (c) => { const next = { ...lib }; delete next[c]; update(next); };

  function exportLib() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(lib, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'parts-lib.json';
    a.click();
    URL.revokeObjectURL(url);
  }
  async function importLib(event) {
    const f = event.target.files[0];
    event.target.value = '';
    if (!f) return;
    try {
      const data = validLib(JSON.parse(await f.text()));
      update({ ...lib, ...data });
      setMsg(`已匯入 ${Object.keys(data).length} 字。`);
    } catch {
      setMsg('檔案格式不正確。');
    }
  }

  // 「從課本」：點字加入下方清單；「輸入字」：直接列出
  const shown = useMemo(() => (mode === 'mine' ? Object.keys(lib) : chars), [mode, lib, chars]);
  if (!books) return <p role="status">正在載入…</p>;
  return (
    <div className="lib-page">
      <section className="box">
        <p>審過的字，之後建立練習頁會直接套用你的部件、口訣與易錯提醒（分享出去的連結也會帶著）。目前這台裝置已審 {Object.keys(lib).length} 字。</p>
        <div className="row left">
          <button type="button" className="primary" disabled={!Object.keys(lib).length} onClick={exportLib}>匯出口訣庫（parts-lib.json）</button>
          <label className="button-link">匯入口訣庫<input type="file" accept=".json,application/json" hidden onChange={importLib} /></label>
        </div>
        <p className="hint">要全站共用（其他老師、其他裝置也套用）：把匯出的 parts-lib.json 上傳到 GitHub 儲存庫的 public/data/ 資料夾，取代原本的同名檔案。</p>
        {msg && <p className="message">{msg}</p>}
      </section>
      <section className="box">
        <div className="row left tabs-mini" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'book'} className={mode === 'book' ? 'primary' : ''} onClick={() => setMode('book')}>從課本找字</button>
          <button type="button" role="tab" aria-selected={mode === 'text'} className={mode === 'text' ? 'primary' : ''} onClick={() => setMode('text')}>輸入字</button>
          <button type="button" role="tab" aria-selected={mode === 'mine'} className={mode === 'mine' ? 'primary' : ''} onClick={() => setMode('mine')}>已審的字</button>
        </div>
        {mode === 'book' && (
          <BookPicker
            books={books}
            selected={chars}
            onToggle={(c) => setChars(chars.includes(c) ? chars.filter((x) => x !== c) : [...chars, c])}
            onAddAll={(pairs) => setChars([...new Set([...chars, ...pairs.map(([c]) => c)])])}
          />
        )}
        {mode === 'text' && (
          <div className="text-input">
            <textarea className="kai" rows={2} value={text} placeholder="輸入要審的字" onChange={(e) => setText(e.target.value)} />
            <button type="button" className="primary" disabled={!extractChars(text).length} onClick={() => { setChars([...new Set([...chars, ...extractChars(text)])]); setText(''); setMode('book'); }}>列出這些字</button>
          </div>
        )}
      </section>
      <section className="lib-grid">
        {shown.map((c) => <LibItem key={c} char={c} auto={auto[c]} entry={lib[c]} onSave={(v) => save(c, v)} onRemove={() => remove(c)} />)}
        {!shown.length && <p className="hint">{mode === 'mine' ? '還沒有審過的字。' : '從課本點字，或輸入字，就會列在這裡。'}</p>}
      </section>
    </div>
  );
}
