import { useRef, useState } from 'react';
import { segmentDistance } from './geometry.js';
import { PALETTE } from './StrokeView.jsx';
import { autoMnemonic, partsProblem } from './logic.js';

const clone = (list) => (list ? list.map((p) => ({ label: p.label || '', strokes: [...p.strokes] })) : null);

// 老師調整部件：先點下方的部件，再點字上的筆畫，把那一筆分給這個部件。
export default function PartsEditor({ char, data, value, autoValue, onSave, onCancel }) {
  const start = value.parts === undefined ? autoValue.parts : value.parts;
  const [parts, setParts] = useState(() => clone(start?.length ? start : null) ?? [{ label: '', strokes: [] }, { label: '', strokes: [] }]);
  const [noSplit, setNoSplit] = useState(value.parts === null || (value.parts === undefined && !autoValue.parts?.length));
  const [active, setActive] = useState(0);
  const [mnemonic, setMnemonic] = useState(value.parts === undefined ? autoValue.mnemonic || '' : value.mnemonic || '');
  const n = data.strokes.length;
  const problem = noSplit ? '' : partsProblem(parts, n);
  const glyph = useRef(null);

  // 點擊位置換成字形座標，選最近的一筆（依筆畫中線距離），細筆畫也點得到
  function pick(event) {
    const g = glyph.current;
    const m = g?.getScreenCTM();
    if (!m) return;
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.inverse());
    let best = -1;
    let bestD = 90;
    data.medians.forEach((line, i) => {
      const d = line.length === 1 ? Math.hypot(pt.x - line[0][0], pt.y - line[0][1])
        : Math.min(...line.slice(1).map((b, k) => segmentDistance([pt.x, pt.y], line[k], b)));
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best >= 0) tapStroke(best);
  }

  const groupOf = (i) => parts.findIndex((p) => p.strokes.includes(i));

  function tapStroke(i) {
    if (noSplit) return;
    setParts((list) => list.map((p, g) => {
      const has = p.strokes.includes(i);
      if (g === active) return { ...p, strokes: has ? p.strokes.filter((s) => s !== i) : [...p.strokes, i].sort((a, b) => a - b) };
      return has ? { ...p, strokes: p.strokes.filter((s) => s !== i) } : p;
    }));
  }

  const setLabel = (g, label) => setParts((list) => list.map((p, k) => (k === g ? { ...p, label: label.trim().slice(0, 4) } : p)));
  function removePart(g) {
    setParts((list) => list.filter((_, k) => k !== g));
    setActive(0);
  }
  function resetAuto() {
    setParts(clone(autoValue.parts?.length ? autoValue.parts : null) ?? [{ label: '', strokes: [] }, { label: '', strokes: [] }]);
    setNoSplit(!autoValue.parts?.length);
    setMnemonic(autoValue.mnemonic || '');
    setActive(0);
  }

  function save() {
    if (noSplit) onSave({ parts: null, mnemonic: '' });
    else onSave({ parts, mnemonic: mnemonic.trim() || autoMnemonic(parts, char) });
  }

  return (
    <div className="parts-editor">
      <label className="check">
        <input type="checkbox" checked={noSplit} onChange={(e) => setNoSplit(e.target.checked)} />
        不拆部件（獨體字，「拆」只看筆順、練習寫）
      </label>
      {!noSplit && (
        <>
          <p className="hint">先點下面的部件，再點字上的筆畫（再點一次取消）。</p>
          <svg viewBox="0 0 1024 1024" className="strokes editor-glyph" role="img" aria-label={`${char} 的筆畫`} onClick={pick} style={{ cursor: 'pointer' }}>
            <g ref={glyph} transform="translate(0,900) scale(1,-1)">
              {data.strokes.map((d, i) => {
                const g = groupOf(i);
                return <path key={i} d={d} fill={g < 0 ? '#cbd5e1' : PALETTE[g % PALETTE.length]} />;
              })}
            </g>
          </svg>
          <div className="part-rows">
            {parts.map((p, g) => (
              <div key={g} className={'part-row' + (g === active ? ' on' : '')} style={{ '--c': PALETTE[g % PALETTE.length] }}>
                <button type="button" aria-pressed={g === active} onClick={() => setActive(g)}>部件 {g + 1}</button>
                <input className="kai part-label" value={p.label} maxLength={4} placeholder="名稱" aria-label={`部件 ${g + 1} 名稱`} onChange={(e) => setLabel(g, e.target.value)} />
                <span className="hint">{p.strokes.length} 筆</span>
                {parts.length > 2 && <button type="button" className="small" aria-label={`刪除部件 ${g + 1}`} onClick={() => removePart(g)}>✕</button>}
              </div>
            ))}
            {parts.length < 6 && (
              <button type="button" className="small" onClick={() => { setParts([...parts, { label: '', strokes: [] }]); setActive(parts.length); }}>＋ 新增部件</button>
            )}
          </div>
          <label className="field">
            口訣
            <input className="kai" value={mnemonic} placeholder={autoMnemonic(parts, char) || '例如：扌＋殳是投'} onChange={(e) => setMnemonic(e.target.value.slice(0, 30))} />
          </label>
          <button type="button" className="small" onClick={() => setMnemonic(autoMnemonic(parts, char))} disabled={!autoMnemonic(parts, char)}>依部件產生口訣</button>
        </>
      )}
      {problem && <p className="warn">{problem}</p>}
      <div className="row">
        <button type="button" className="primary" disabled={Boolean(problem)} onClick={save}>完成</button>
        <button type="button" onClick={resetAuto}>恢復自動拆法</button>
        <button type="button" onClick={onCancel}>取消</button>
      </div>
    </div>
  );
}
