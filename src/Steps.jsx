// 五大步驟的各個畫面（逐字練習與輪流寫共用）
import { useEffect, useRef, useState } from 'react';
import Pad from './Pad.jsx';
import StrokeView from './StrokeView.jsx';
import StrokeWriter from './StrokeWriter.jsx';
import PartsPaint from './PartsPaint.jsx';
import PartsAssemble from './PartsAssemble.jsx';
import PracticeWrite from './PracticeWrite.jsx';
import { WordZhuyin, ZhuyinColumn } from './Zhuyin.jsx';
import { sentenceUnits, wordUnits, ZhuyinUnits } from './ZhuyinText.jsx';
import { OBSERVE_SECONDS, zhuyinOf, sentenceText, speakableMnemonic } from './logic.js';
import { loadStrokes } from './data.js';
import { speak } from './speech.js';

export const PEEK_SECONDS = 3;

export function useStroke(char) {
  const [state, setState] = useState({ char: '', data: null, error: '' });
  useEffect(() => {
    if (!char) return undefined;
    let live = true;
    setState({ char, data: null, error: '' });
    loadStrokes(char).then((data) => live && setState({ char, data, error: '' })).catch((e) => live && setState({ char, data: null, error: e.message }));
    return () => { live = false; };
  }, [char]);
  return state.char === char ? state : { char, data: null, error: '' };
}

export function Mnemonic({ info }) {
  if (!info?.mnemonic) return null;
  return (
    <div className="row mnemonic">
      <p className="mnemonic-text">口訣：{info.mnemonic}</p>
      <button type="button" onClick={() => speak(speakableMnemonic(info.mnemonic))}>唸口訣</button>
    </div>
  );
}

const Tips = ({ info }) => (info?.tips ? <p className="tips">注意：{info.tips}</p> : null);

// ① 讀
export function LearnStep({ entry, engine, picker, onNext }) {
  return (
    <div className="stage">
      {picker}
      <h2>① 讀</h2>
      {engine ? (
        <p className="word word-zy"><ZhuyinUnits units={wordUnits(engine, entry)} at={entry.targetIdx} /></p>
      ) : (
        <p className="word"><WordZhuyin word={entry.word} pinyin={entry.pinyin} targetIdx={entry.targetIdx} /></p>
      )}
      <p className="sentence">{engine ? <ZhuyinUnits {...sentenceUnits(engine, entry)} /> : sentenceText(entry, true)}</p>
      <div className="row">
        <button type="button" onClick={() => speak(entry.word)}>報讀語詞</button>
        <button type="button" onClick={() => speak(sentenceText(entry, true))}>報讀句子</button>
      </div>
      <button type="button" className="primary big" onClick={onNext}>下一步</button>
    </div>
  );
}

// ② 拆：看筆順 →（有部件資料時）拆部件 → 組部件 → 練習寫（完成 1 次跟著筆順寫）
// lite：精簡模式，跳過拆部件、組部件（部件與口訣改在看筆順時顯示）
export function PartsStep({ char, stroke, partList, info, narrate, speed, note, lite = false, onDone }) {
  const SUBS = [['watch', '看筆順'], ...(partList && !lite ? [['paint', '拆部件'], ['assemble', '組部件']] : []), ['practice', '練習寫']];
  const [sub, setSub] = useState(0);
  const [maxSub, setMaxSub] = useState(0);
  const [subDone, setSubDone] = useState({});
  const subKey = SUBS[sub]?.[0];
  const practiceIdx = SUBS.findIndex(([k]) => k === 'practice');
  // 每個小步驟都要完成才能按「下一步」；進入練習寫後不能回到前面的小步驟
  const lockedBefore = sub >= practiceIdx ? practiceIdx : -1;
  const nextBlocked = !subDone[subKey];
  const mark = (k) => () => setSubDone((d) => ({ ...d, [k]: true }));
  const data = stroke.data;
  return (
    <div className="stage">
      <h2>② 拆</h2>
      {note && <p className="relearn-note">{note}</p>}
      <div className="row substeps" role="tablist" aria-label="拆的小步驟">
        {SUBS.map(([key, text], i) => (
          <button key={key} type="button" role="tab" aria-selected={i === sub} className={i === sub ? 'primary' : ''} disabled={i < lockedBefore || i > maxSub} onClick={() => setSub(i)}>
            {subDone[key] ? '⭐' : `${i + 1}.`} {text}
          </button>
        ))}
      </div>
      {stroke.error && <p role="alert" className="warn">{stroke.error}</p>}
      {!data && !stroke.error && <p role="status">正在載入筆順…</p>}
      {data && subKey === 'watch' && <StrokeWriter key="watch" data={data} mode="watch" narrate={narrate} char={char} speed={speed} onDone={mark('watch')} />}
      {data && subKey === 'practice' && <PracticeWrite data={data} char={char} onDone={mark('practice')} narrate={narrate} speed={speed} />}
      {data && subKey === 'paint' && <PartsPaint data={data} partList={partList} onDone={mark('paint')} />}
      {data && subKey === 'assemble' && <PartsAssemble data={data} partList={partList} onDone={mark('assemble')} />}
      {partList && (subKey === 'paint' || subKey === 'assemble') && <p className="parts-line">{partList.map((p) => p.label).join('　＋　')}</p>}
      {lite && partList && subKey === 'watch' && <p className="parts-line">{partList.map((p) => p.label).join('　＋　')}</p>}
      {(subKey === 'paint' || subKey === 'assemble' || (lite && subKey === 'watch')) && <Mnemonic info={info} />}
      {(subKey === 'paint' || (subKey === 'watch' && (!partList || lite))) && <Tips info={info} />}
      {subKey === 'paint' && <p className="hint">眼看部件、手寫部件、口唸口訣。</p>}
      <button
        type="button"
        className="primary big"
        disabled={nextBlocked}
        onClick={() => {
          if (sub + 1 < SUBS.length) {
            setSub(sub + 1);
            setMaxSub((m) => Math.max(m, sub + 1));
          } else onDone();
        }}
      >下一步</button>
      {nextBlocked && (
        <p className="hint">
          {{ watch: '看完筆順動畫', paint: '把部件都塗對（按「檢查」）', assemble: '把部件都組回去', practice: '完成 1 次「跟著筆順寫」' }[subKey]}，才能按「下一步」。
        </p>
      )}
      {subKey === 'practice' && <p className="hint">進入練習寫後，不能回到前面的步驟。</p>}
    </div>
  );
}

// ③ 看：記住字形，倒數後自動遮起來
export function ObserveStep({ char, stroke, info, onDone }) {
  const [left, setLeft] = useState(OBSERVE_SECONDS);
  const done = useRef(false);
  useEffect(() => {
    if (left <= 0) {
      if (!done.current) { done.current = true; onDone(); }
      return undefined;
    }
    const timer = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="stage">
      <h2>③ 看</h2>
      <p role="status" className="countdown">{left} 秒後遮起來</p>
      <div className="visual"><StrokeView data={stroke.data} fallbackChar={char} /></div>
      <Tips info={info} />
      <button type="button" className="primary big" onClick={() => setLeft(0)}>記住了，遮起來</button>
    </div>
  );
}

// ④ 蓋：遮住寫，中間不回饋。slots：已寫幾遍／共幾遍；label：例如「第 2 輪・第 3 個字」
export function RecallStep({ entry, char, stroke, engine, done, total, label, onSubmit }) {
  const padRef = useRef(null);
  const [hasInk, setHasInk] = useState(false);
  const [peekLeft, setPeekLeft] = useState(0);
  const [peeks, setPeeks] = useState(0);
  const zhuyin = zhuyinOf(entry);
  useEffect(() => {
    if (peekLeft <= 0) return undefined;
    const timer = setTimeout(() => setPeekLeft((v) => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [peekLeft]);
  function submit() {
    const pad = padRef.current;
    const blank = !pad.hasInk();
    onSubmit({ png: blank ? null : pad.png(), blank, peeks });
    setPeeks(0);
    setPeekLeft(0);
    pad.clear();
  }
  return (
    <div className="stage">
      {/* 步驟名「蓋」：練「蓋」字時改用「遮」，避免目標字出現在畫面上 */}
      <h2>{char === '蓋' ? '④ 遮' : '④ 蓋'}</h2>
      <p className="progress">{label || `第 ${done + 1} 遍，共 ${total} 遍`}</p>
      {/* 已寫的遍數只顯示打勾，不顯示字跡 */}
      <div className="practice-slots covered" aria-label={`已寫 ${done} 遍`}>
        {Array.from({ length: total }, (_, i) => (
          <div key={i} className={'slot' + (i < done ? ' slot-done' : i === done ? ' slot-now' : '')}>{i < done ? '✓' : i + 1}</div>
        ))}
      </div>
      <p className="cue">字音 <ZhuyinColumn text={zhuyin ?? entry.pinyin} className="zy-cue" /></p>
      <p className="sentence">
        {engine ? <ZhuyinUnits {...sentenceUnits(engine, entry)} mask /> : sentenceText(entry, false)}
        <button type="button" className="speak-icon" aria-label="報讀句子" onClick={() => speak(sentenceText(entry, true))}>🔊</button>
      </p>
      <div className="visual peek-wrap">
        <Pad padRef={padRef} onInkChange={setHasInk} />
        {peekLeft > 0 && (
          <div className="peek-over" aria-live="polite">
            <StrokeView data={stroke.data} fallbackChar={char} />
            <span className="peek-count">{peekLeft}</span>
          </div>
        )}
      </div>
      <div className="row">
        <button type="button" className="big primary" disabled={!hasInk || peekLeft > 0} onClick={submit}>寫好了，遮起來</button>
        <button type="button" disabled={peekLeft > 0} onClick={() => { setPeeks((n) => n + 1); setPeekLeft(PEEK_SECONDS); }}>忘記了（看 {PEEK_SECONDS} 秒）</button>
        <button type="button" onClick={() => padRef.current.clear()}>擦掉重寫</button>
      </div>
    </div>
  );
}

// ⑤ 對：每一遍自我檢核；錯 2 遍以上（relearn）回到「拆」再練一輪
export function CheckStep({ char, attempts, partList, info, relearnAllowed, round, onDone }) {
  const [selfJudge, setSelfJudge] = useState(() => attempts.map((a) => (a.blank ? 'diff' : null)));
  const [correction, setCorrection] = useState(null);
  const [correcting, setCorrecting] = useState(false);
  const padRef = useRef(null);
  const judgedAll = attempts.every((a, i) => a.blank || selfJudge[i]);
  const wrong = selfJudge.filter((v) => v === 'diff').length;
  const needsCorrection = wrong > 0;
  const relearn = judgedAll && relearnAllowed && wrong >= 2;
  const judge = (i, v) => setSelfJudge(selfJudge.map((x, j) => (j === i ? v : x)));

  if (correcting) {
    return (
      <div className="stage">
        <h2>訂正</h2>
        <div className="visual correct-pair">
          <p className="target-big kai">{char}</p>
          <Pad padRef={padRef} />
        </div>
        {partList && <p className="parts-line">{partList.map((p) => p.label).join('　＋　')}</p>}
        <Mnemonic info={info} />
        <p className="hint">重新拆部件、唸口訣，再寫一次。</p>
        <div className="row">
          <button type="button" className="primary big" onClick={() => { setCorrection(padRef.current.hasInk() ? padRef.current.png() : null); setCorrecting(false); }}>訂正好了</button>
          <button type="button" onClick={() => padRef.current.clear()}>擦掉重寫</button>
        </div>
      </div>
    );
  }

  return (
    <div className="stage">
      <h2>⑤ 對</h2>
      <div className="visual"><p className="target-big kai">{char}</p></div>
      <div className="attempts">
        {attempts.map((a, i) => (
          <figure key={i}>
            {a.blank ? <div className="blank">空白</div> : <img src={a.png} alt={`第 ${i + 1} 遍`} />}
            <figcaption>第 {i + 1} 遍{a.peeks ? `（看了 ${a.peeks} 次）` : ''}</figcaption>
            {!a.blank && (
              <div className="row">
                <button type="button" aria-pressed={selfJudge[i] === 'same'} onClick={() => judge(i, 'same')}>✓ 一樣</button>
                <button type="button" aria-pressed={selfJudge[i] === 'diff'} onClick={() => judge(i, 'diff')}>✗ 不一樣</button>
              </div>
            )}
          </figure>
        ))}
      </div>
      {correction && (
        <figure className="correction">
          <img src={correction} alt="訂正" />
          <figcaption>訂正</figcaption>
        </figure>
      )}
      {!judgedAll && <p className="hint">每一遍都要按「一樣」或「不一樣」，才能進入下一步。</p>}
      {judgedAll && !relearn && <p className="hint">一筆一筆對照範字。寫錯沒關係，訂正就好。</p>}
      {relearn && <p className="relearn-note">這個字很重要！有 {wrong} 遍和範字不一樣，我們回到「拆」再練一次，會更熟（第 {round + 1} 輪）。</p>}
      <div className="row">
        {needsCorrection && !correction && !relearn && <button type="button" className="big" onClick={() => setCorrecting(true)}>訂正</button>}
        {relearn ? (
          <button type="button" className="primary big" onClick={() => onDone({ selfJudge, correction, relearn: true })}>好，再練一次</button>
        ) : (
          <button type="button" className="primary big" disabled={!judgedAll} onClick={() => onDone({ selfJudge, correction, relearn: false })}>完成，下一個字</button>
        )}
      </div>
    </div>
  );
}
