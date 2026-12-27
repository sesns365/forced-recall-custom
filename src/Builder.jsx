import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import PartsEditor from './PartsEditor.jsx';
import { WordZhuyin } from './Zhuyin.jsx';
import { loadCurriculum, loadParts, loadStrokes, hasStrokes } from './data.js';
import {
  DEFAULT_SETTINGS, SPEEDS, TEST_MODES, ORDERS, targetOf, extractChars, indexCurriculum, suggestPinyin, defaultEntry, blankFromPlain, plainFromBlank, autoMnemonic,
} from './logic.js';
import { saveList, loadSettings, today } from './store.js';
import { encodeList, practiceUrl } from './share.js';
import { downloadOfflineHtml } from './exportHtml.js';
import { useZhuyinEngine, sentenceUnits, ZhuyinUnits } from './ZhuyinText.jsx';

const PUBLISHERS = ['南一', '康軒', '翰林'];
const GRADES = ['一', '二', '三', '四', '五', '六'];
const PICK_KEY = 'recall-custom:lastBook';

// 一課的目標字（不重複，依課本順序），每個字帶第一個語詞
function lessonChars(lesson) {
  const out = new Map();
  for (const e of lesson?.entries ?? []) {
    const c = targetOf(e);
    if (!out.has(c)) out.set(c, e);
  }
  return [...out.entries()];
}

export function BookPicker({ books, selected, onToggle, onAddAll }) {
  const [pick, setPick] = useState(() => {
    try { return JSON.parse(localStorage.getItem(PICK_KEY)) || { pub: '南一', grade: 5, lesson: 0 }; } catch { return { pub: '南一', grade: 5, lesson: 0 }; }
  });
  useEffect(() => { try { localStorage.setItem(PICK_KEY, JSON.stringify(pick)); } catch { /* 略過 */ } }, [pick]);
  const term = pick.term || 'a';
  const termOf = (b) => b.semester || 'a';
  const book = books.find((b) => b.publisher === pick.pub && b.grade === pick.grade && termOf(b) === term);
  const lesson = book?.lessons[pick.lesson] ?? book?.lessons[0];
  const chars = lessonChars(lesson);
  const grades = books.filter((b) => b.publisher === pick.pub && termOf(b) === term).map((b) => b.grade);
  const terms = new Set(books.filter((b) => b.publisher === pick.pub).map(termOf));
  return (
    <div className="book-picker">
      <div className="row left">
        <select aria-label="版本" value={pick.pub} onChange={(e) => { const pub = e.target.value; const has = books.some((b) => b.publisher === pub && termOf(b) === term); setPick({ ...pick, pub, term: has ? term : 'a', lesson: 0 }); }}>
          {PUBLISHERS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select aria-label="年級" value={pick.grade} onChange={(e) => setPick({ ...pick, grade: Number(e.target.value), lesson: 0 })}>
          {[1, 2, 3, 4, 5, 6].map((g) => <option key={g} value={g} disabled={!grades.includes(g)}>{GRADES[g - 1]}年級</option>)}
        </select>
        <select aria-label="學期" value={term} onChange={(e) => setPick({ ...pick, term: e.target.value, lesson: 0 })}>
          <option value="a" disabled={!terms.has('a')}>上學期</option>
          <option value="b" disabled={!terms.has('b')}>下學期</option>
        </select>
        <select aria-label="課次" value={book ? Math.min(pick.lesson, book.lessons.length - 1) : 0} onChange={(e) => setPick({ ...pick, lesson: Number(e.target.value) })} disabled={!book}>
          {book?.lessons.map((l, i) => <option key={i} value={i}>第 {l.number} 課　{l.title}</option>)}
        </select>
      </div>
      {!book && <p className="hint">這個版本年級目前沒有資料。</p>}
      {lesson && (
        <>
          <p className="hint">點字加入或取消（{chars.length} 個字）</p>
          <div className="pick-chars">
            {chars.map(([c, e]) => (
              <button key={c} type="button" className="kai" aria-pressed={selected.includes(c)} onClick={() => onToggle(c, e)}>{c}</button>
            ))}
          </div>
          <button type="button" className="small" onClick={() => onAddAll(chars)}>這一課全部加入</button>
        </>
      )}
    </div>
  );
}

function ItemCard({ item, index, total, curriculumIndex, autoParts, onChange, onMove, onRemove }) {
  const char = targetOf(item);
  const [stroke, setStroke] = useState(null);
  const [editingParts, setEditingParts] = useState(false);
  const [customWord, setCustomWord] = useState(null); // 自訂語詞輸入中
  const [plain, setPlain] = useState(() => plainFromBlank(item));
  const [sentenceError, setSentenceError] = useState('');
  const engine = useZhuyinEngine(true);
  useEffect(() => { loadStrokes(char).then(setStroke, () => setStroke(null)); }, [char]);
  useEffect(() => { setPlain(plainFromBlank(item)); setSentenceError(''); }, [item.word, item.targetIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  const candidates = curriculumIndex.byChar.get(char) ?? [];
  const inList = candidates.some((e) => e.word === item.word && e.targetIdx === item.targetIdx);
  const auto = autoParts[char] ?? {};
  const partList = item.parts === undefined ? auto.parts : item.parts;
  const mnemonic = item.parts === undefined ? auto.mnemonic : item.mnemonic || autoMnemonic(item.parts, char);
  const syllables = item.pinyin.trim().split(/\s+/).filter(Boolean);
  const pinyinWarn = syllables.length !== Array.from(item.word).length ? `注音要有 ${Array.from(item.word).length} 個音節，用空白分開。` : '';

  function chooseWord(value) {
    if (value === '__custom') { setCustomWord(item.word); return; }
    const e = candidates[Number(value)];
    setCustomWord(null);
    onChange({ ...item, word: e.word, pinyin: e.pinyin, targetIdx: e.targetIdx, sentence: e.sentence || '', zy: undefined });
  }

  function commitCustomWord(word) {
    const w = Array.from(word.trim()).filter((c) => /\S/.test(c)).join('');
    const idx = Array.from(w).indexOf(char);
    if (idx < 0) return;
    const { pinyin } = suggestPinyin(w, curriculumIndex);
    onChange({ ...item, word: w, targetIdx: idx, pinyin, sentence: '', zy: undefined });
  }

  function commitSentence(text) {
    const blanked = blankFromPlain(text, item.word, item.targetIdx);
    if (blanked === null) { setSentenceError(`句子裡要有語詞「${item.word}」。`); return; }
    setSentenceError('');
    if (blanked !== item.sentence) onChange({ ...item, sentence: blanked, zy: undefined });
  }

  const customOk = customWord !== null && Array.from(customWord).includes(char);
  const note = suggestPinyin(item.word, curriculumIndex).note;

  return (
    <article className="item-card">
      <div className="item-head">
        <span className="item-no">{index + 1}</span>
        <span className="kai item-char">{char}</span>
        <div className="row right">
          <button type="button" className="small" disabled={index === 0} aria-label="往前" onClick={() => onMove(-1)}>↑</button>
          <button type="button" className="small" disabled={index === total - 1} aria-label="往後" onClick={() => onMove(1)}>↓</button>
          <button type="button" className="small" aria-label={`移除 ${char}`} onClick={onRemove}>✕</button>
        </div>
      </div>
      <label className="field">
        語詞
        <select value={customWord !== null || !inList ? '__custom' : String(candidates.findIndex((e) => e.word === item.word && e.targetIdx === item.targetIdx))} onChange={(e) => chooseWord(e.target.value)}>
          {candidates.map((e, k) => <option key={k} value={k}>{e.word}（{e.from}）</option>)}
          <option value="__custom">{inList ? '自訂語詞…' : `自訂：${item.word}`}</option>
        </select>
      </label>
      {(customWord !== null || (!inList && candidates.length === 0)) && (
        <div className="field-row">
          <input className="kai" value={customWord ?? item.word} placeholder={`含「${char}」的語詞`} onChange={(e) => setCustomWord(e.target.value)} onBlur={(e) => customOk && commitCustomWord(e.target.value)} />
          {customWord !== null && !customOk && <span className="warn small-warn">語詞裡要有「{char}」</span>}
        </div>
      )}
      <label className="field">
        注音
        <input value={item.pinyin} placeholder="例如：ㄊㄡˊ ㄕㄡˇ" onChange={(e) => onChange({ ...item, pinyin: e.target.value })} />
      </label>
      <p className="word-preview"><WordZhuyin word={item.word} pinyin={item.pinyin} targetIdx={item.targetIdx} /></p>
      {pinyinWarn && <p className="warn">{pinyinWarn}</p>}
      {!pinyinWarn && note && <p className="hint">{note}</p>}
      <label className="field">
        句子（可空白）
        <input className="kai" value={plain} placeholder={`含「${item.word}」的句子；空白時只出現語詞`} onChange={(e) => setPlain(e.target.value)} onBlur={(e) => commitSentence(e.target.value)} />
      </label>
      {sentenceError && <p className="warn">{sentenceError}</p>}
      {engine && !pinyinWarn && (() => {
        const su = sentenceUnits(engine, item);
        const inWord = (i) => i >= su.wordStart && i < su.wordStart + su.wordLen;
        return (
          <div className="zy-preview-box">
            <p className="zy-preview"><ZhuyinUnits units={su.units} at={su.at} isPickable={(i, u) => !inWord(i) && (engine.readingsOf(u.c)?.length ?? 0) > 1} onPick={(i, u) => {
              const n = engine.readingsOf(u.c).length;
              const next = ((u.vs > 0 ? u.vs : 0) + 1) % n;
              onChange({ ...item, zy: { ...(item.zy || {}), [i]: next } });
            }} /></p>
            <p className="hint">學生看到的注音。破音字（虛線底）讀錯時點一下換讀音；練習的語詞改上面的「注音」。{item.zy && <button type="button" className="small" onClick={() => onChange({ ...item, zy: undefined })}>還原自動判斷</button>}</p>
          </div>
        );
      })()}
      <label className="field">
        易錯提醒（可空白）
        <input value={item.tips || ''} placeholder={auto.tips || '例如：下面是「九」，不是「丸」'} maxLength={80} onChange={(e) => onChange({ ...item, tips: e.target.value || undefined })} />
      </label>
      <div className="parts-summary">
        <span>部件：</span>
        {partList?.length ? <span className="kai">{partList.map((p) => p.label || '？').join('＋')}</span> : <span>不拆</span>}
        {mnemonic && partList?.length ? <span className="kai">｜口訣：{mnemonic}</span> : null}
        {item.parts !== undefined && <span className="tag">已調整</span>}
        {partList?.some((p) => !p.label) && <span className="warn small-warn">請補部件名稱</span>}
        <button type="button" className="small" disabled={!stroke} onClick={() => setEditingParts(!editingParts)}>{editingParts ? '收起' : '調整部件'}</button>
      </div>
      {editingParts && stroke && (
        <PartsEditor
          char={char}
          data={stroke}
          value={{ parts: item.parts, mnemonic: item.mnemonic }}
          autoValue={auto}
          onCancel={() => setEditingParts(false)}
          onSave={(v) => { onChange({ ...item, ...v }); setEditingParts(false); }}
        />
      )}
    </article>
  );
}

// 給個別學生的連結：只練其中幾個字、用不同的設定
function PersonalLink({ list, base }) {
  const all = list.items.map(targetOf);
  const [pick, setPick] = useState(all);
  const [who, setWho] = useState('');
  const [st, setSt] = useState(base);
  const [url, setUrl] = useState('');
  const [qr, setQr] = useState('');
  const chosen = pick.filter((c) => all.includes(c));
  useEffect(() => {
    if (!chosen.length) { setUrl(''); setQr(''); return undefined; }
    let live = true;
    const sub = { ...list, title: `${list.title || '練習頁'}${who ? `（${who}）` : ''}`, items: list.items.filter((it) => chosen.includes(targetOf(it))) };
    encodeList(sub, st).then((code) => {
      if (!live) return;
      const u = practiceUrl(code);
      setUrl(u);
      QRCode.toString(u, { type: 'svg', margin: 1, errorCorrectionLevel: 'L' }).then((svg) => live && setQr(svg));
    });
    return () => { live = false; };
  }, [list, who, st, chosen.join('')]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (k) => setSt({ ...st, [k]: !st[k] });
  return (
    <details className="personal">
      <summary>給個別學生的連結（只練部分的字、不同設定）</summary>
      <div className="personal-body">
        <label className="field field-inline">給誰<input value={who} maxLength={12} placeholder="例如 代號3" onChange={(e) => setWho(e.target.value)} /></label>
        <div className="pick-chars">
          {all.map((c) => (
            <button key={c} type="button" className="kai" aria-pressed={pick.includes(c)} onClick={() => setPick(pick.includes(c) ? pick.filter((x) => x !== c) : [...pick, c])}>{c}</button>
          ))}
        </div>
        <div className="row left">
          <button type="button" className="small" aria-pressed={Boolean(st.lite)} onClick={() => toggle('lite')}>精簡模式</button>
          <button type="button" className="small" aria-pressed={Boolean(st.narrate)} onClick={() => toggle('narrate')}>筆畫報讀</button>
          <button type="button" className="small" aria-pressed={st.zhuyin !== false} onClick={() => setSt({ ...st, zhuyin: st.zhuyin === false })}>注音</button>
          <button type="button" className="small" aria-pressed={st.order === 'rotate'} onClick={() => setSt({ ...st, order: st.order === 'rotate' ? 'each' : 'rotate' })}>輪流寫</button>
          <button type="button" className="small" aria-pressed={st.relearn !== false} onClick={() => setSt({ ...st, relearn: st.relearn === false })}>錯 2 遍重練</button>
          <button type="button" className="small" aria-pressed={Boolean(st.quiz)} onClick={() => toggle('quiz')}>隨堂測驗</button>
        </div>
        {url ? (
          <div className="share">
            {qr && <div className="qr qr-small" dangerouslySetInnerHTML={{ __html: qr }} />}
            <div className="share-side">
              <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="個別學生連結" />
              <div className="row left"><button type="button" className="primary" onClick={() => navigator.clipboard?.writeText(url)}>複製連結</button></div>
              <p className="hint">這份連結的進度和全班連結分開記。</p>
            </div>
          </div>
        ) : <p className="hint">至少選一個字。</p>}
      </div>
    </details>
  );
}

function SharePanel({ list }) {
  const [settings] = useState(() => loadSettings(DEFAULT_SETTINGS));
  const [url, setUrl] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    encodeList(list, settings).then((code) => {
      if (!live) return;
      const u = practiceUrl(code);
      setUrl(u);
      QRCode.toString(u, { type: 'svg', margin: 1, errorCorrectionLevel: 'L' }).then((svg) => live && setQr(svg)).catch(() => setQr(''));
    });
    return () => { live = false; };
  }, [list, settings]);
  function copy() {
    navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  }
  return (
    <div className="share">
      {/* QR code 由 qrcode 套件產生的 SVG */}
      {qr && <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />}
      <div className="share-side">
        <p className="hint">學生掃 QR code 或打開連結，輸入代號就能開始練習，不用登入。練習頁內容和老師設定都在連結裡，改了內容或設定要重新分享。</p>
        <p className="settings-line">
          寫法：{settings.order === 'rotate' ? '輪流寫' : '連寫 4 遍'}｜錯 2 遍重練：{settings.relearn === false ? '關' : '開'}｜{settings.lite ? '精簡模式｜' : ''}筆順速度：{(SPEEDS[settings.speed] ?? SPEEDS.normal).label}｜注音：{settings.zhuyin === false ? '關' : '開'}｜筆畫報讀：{settings.narrate ? '開' : '關'}｜隨堂測驗：{settings.quiz ? TEST_MODES.find(([m]) => m === settings.quizMode)?.[1] : '不做'}{settings.pin ? '｜有老師密碼' : ''}
          （到首頁「老師專區」修改）
        </p>
        <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="練習連結" />
        <div className="row left">
          <button type="button" className="primary" onClick={copy}>{copied ? '已複製' : '複製連結'}</button>
          <a className="button-link" href={url} target="_blank" rel="noopener noreferrer">新分頁開啟</a>
        </div>
      </div>
      <PersonalLink list={list} base={settings} />
    </div>
  );
}

export default function Builder({ initial, onPractice }) {
  const [books, setBooks] = useState(null);
  const [autoParts, setAutoParts] = useState({});
  const [error, setError] = useState('');
  const [list, setList] = useState(initial);
  const [mode, setMode] = useState('book');
  const [text, setText] = useState('');
  const [message, setMessage] = useState({ text: '', warn: false });
  const [sharing, setSharing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState({ text: '', warn: false });

  // 第一次分享、下載或練習時記下教學日期（保留測驗提醒用）
  const markTaught = () => { if (!list.taughtAt) setList((l) => ({ ...l, taughtAt: today() })); };

  async function exportHtml() {
    markTaught();
    setExporting(true);
    try {
      await downloadOfflineHtml(list, loadSettings(DEFAULT_SETTINGS));
      setExportMsg({ text: '已下載 HTML 檔。', warn: false });
    } catch (e) {
      setExportMsg({ text: `下載失敗：${e.message}`, warn: true });
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    Promise.all([loadCurriculum(), loadParts()]).then(([b, p]) => { setBooks(b); setAutoParts(p); }).catch((e) => setError(e.message));
  }, []);
  const index = useMemo(() => (books ? indexCurriculum(books) : null), [books]);

  // 自動存在這台裝置
  useEffect(() => {
    if (!list.items.length) return;
    saveList(list);
    if (window.location.hash === '#/edit/new') window.history.replaceState(null, '', `#/edit/${list.id}`);
  }, [list]);
  useEffect(() => { setSharing(false); }, [list.items, list.title]);

  const chars = list.items.map(targetOf);
  const update = (items) => setList((l) => ({ ...l, items }));

  async function addChars(pairs) {
    const fresh = pairs.filter(([c]) => !chars.includes(c));
    if (!fresh.length) { setMessage({ text: '這些字都已經在練習頁裡了。', warn: false }); return; }
    const ok = await Promise.all(fresh.map(([c]) => hasStrokes(c)));
    const missing = fresh.filter((_, k) => !ok[k]).map(([c]) => c);
    const add = fresh.filter((_, k) => ok[k]).map(([c, e]) => defaultEntry(c, index, e));
    setList((l) => ({ ...l, items: [...l.items, ...add.filter((it) => !l.items.some((x) => targetOf(x) === targetOf(it)))] }));
    setMessage(missing.length ? { text: `沒有筆順資料，無法練習：${missing.join('、')}`, warn: true } : { text: `已加入 ${add.length} 個字。`, warn: false });
  }

  function toggle(c, e) {
    if (chars.includes(c)) update(list.items.filter((it) => targetOf(it) !== c));
    else addChars([[c, e]]);
  }

  function move(k, d) {
    const items = [...list.items];
    [items[k], items[k + d]] = [items[k + d], items[k]];
    update(items);
  }

  if (error) return <p className="warn" role="alert">{error}</p>;
  if (!books) return <p role="status">正在載入課本生字…</p>;

  const pinyinBad = list.items.filter((it) => it.pinyin.trim().split(/\s+/).filter(Boolean).length !== Array.from(it.word).length).map(targetOf);

  return (
    <div className="builder">
      <section className="box">
        <label className="field">
          練習頁名稱
          <input value={list.title} placeholder="例如：五上第 3 課　第一次" onChange={(e) => setList({ ...list, title: e.target.value.slice(0, 40) })} />
        </label>
        <label className="field field-inline">
          教學日期
          <input type="date" value={list.taughtAt || ''} onChange={(e) => setList({ ...list, taughtAt: e.target.value || undefined, testsDone: undefined })} />
          <span className="hint">不用填：第一次分享、下載或練習時會自動填今天。只有實際上課日不是那天時才需要改；老師專區依這天提醒一週後、兩週後測驗。</span>
        </label>
      </section>

      <section className="box">
        <div className="row left tabs-mini" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'book'} className={mode === 'book' ? 'primary' : ''} onClick={() => setMode('book')}>從課本選字</button>
          <button type="button" role="tab" aria-selected={mode === 'text'} className={mode === 'text' ? 'primary' : ''} onClick={() => setMode('text')}>自己輸入</button>
        </div>
        {mode === 'book' ? (
          <BookPicker books={books} selected={chars} onToggle={toggle} onAddAll={(pairs) => addChars(pairs)} />
        ) : (
          <div className="text-input">
            <textarea className="kai" rows={3} value={text} placeholder="輸入要練的字，例如：投究股協（可直接貼上一段文字，會自動取出國字）" onChange={(e) => setText(e.target.value)} />
            <button type="button" className="primary" disabled={!extractChars(text).length} onClick={() => { addChars(extractChars(text).map((c) => [c, null])); setText(''); }}>
              加入 {extractChars(text).length || ''} 個字
            </button>
          </div>
        )}
        {message.text && <p className={message.warn ? 'warn' : 'message'} role="status">{message.text}</p>}
      </section>

      <section className="box">
        <h2>練習的字（{list.items.length}）</h2>
        {list.items.length > 6 && <p className="hint">強制回憶每個字都要寫 4 遍，一次練 4 個字左右比較剛好。</p>}
        {!list.items.length && <p className="hint">還沒有字。從課本點選，或切到「自己輸入」。</p>}
        <div className="item-list">
          {list.items.map((it, k) => (
            <ItemCard
              key={targetOf(it)}
              item={it}
              index={k}
              total={list.items.length}
              curriculumIndex={index}
              autoParts={autoParts}
              onChange={(next) => update(list.items.map((x, j) => (j === k ? next : x)))}
              onMove={(d) => move(k, d)}
              onRemove={() => update(list.items.filter((_, j) => j !== k))}
            />
          ))}
        </div>
      </section>

      {list.items.length > 0 && (
        <section className="box actions">
          {pinyinBad.length > 0 && <p className="warn">請先補好注音：{pinyinBad.join('、')}</p>}
          <div className="row left">
            <button type="button" className="primary big" disabled={pinyinBad.length > 0} onClick={() => { markTaught(); onPractice({ ...list, taughtAt: list.taughtAt || today() }); }}>在這台裝置開始練習</button>
            <button type="button" className="big" disabled={pinyinBad.length > 0} onClick={() => { if (!sharing) markTaught(); setSharing(!sharing); }}>{sharing ? '收起分享' : '分享給學生（連結／QR）'}</button>
            <button type="button" className="big" disabled={pinyinBad.length > 0} onClick={() => { saveList(list); window.location.hash = `#/print/${list.id}/listen`; }}>列印紙本測驗單</button>
            <button type="button" className="big" disabled={pinyinBad.length > 0 || exporting} onClick={exportHtml}>{exporting ? '準備中…' : '下載 HTML 檔'}</button>
          </div>
          <p className="hint">HTML 檔可以放進雲端硬碟、Classroom 或隨身碟，雙擊就能練習，不用連網。練習紀錄存在打開它的那台電腦，從右上角「老師」匯出。</p>
          {exportMsg.text && <p className={exportMsg.warn ? 'warn' : 'message'} role="status">{exportMsg.text}</p>}
          {sharing && <SharePanel list={list} />}
        </section>
      )}
    </div>
  );
}
