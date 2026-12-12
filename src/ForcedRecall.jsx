import { useEffect, useState } from 'react';
import StepStrip from './StepStrip.jsx';
import { useZhuyinEngine } from './ZhuyinText.jsx';
import { LearnStep, PartsStep, ObserveStep, RecallStep, CheckStep, useStroke } from './Steps.jsx';
import { ATTEMPTS, MAX_ROUNDS, targetOf, partsFor } from './logic.js';
import { loadDone, saveDone, clearDone, loadPracticeState, savePracticeState, clearPracticeState } from './store.js';
import { addSession } from './records.js';
import { TurnInButton } from './TurnIn.jsx';
import { DoneRewards } from './Encourage.jsx';

// 五大步驟：① 讀 → ② 拆（部件＋口訣）→ ③ 看（記住字形）→ ④ 蓋（遮住寫 4 遍，中間不回饋）→ ⑤ 對（核對、訂正）
// order：'each' 一個字連寫 4 遍；'rotate' 輪流寫（全部的字先讀拆看，再每個字輪流寫 1 遍，共 4 輪，最後逐字核對）
// relearn：4 遍裡有 2 遍以上「不一樣」，回到「拆」再練一輪（最多 MAX_ROUNDS 輪）
// 進度：這台裝置、這個代號在這個練習頁已完成的字（progressKey）。每個字每一輪存一筆紀錄，老師在後台匯出。
const PHASE_STEP = { learn: 0, parts: 1, observe: 2, recall: 3, check: 4 };

export default function ForcedRecall({
  lesson, parts, progressKey, seat, narrate = false, speed = 'normal', zhuyin: zhuyinOn = true,
  order = 'each', relearn = true, lite = false, onFinished,
}) {
  const engine = useZhuyinEngine(zhuyinOn);
  const entries = lesson.entries;
  const charOf = (i) => targetOf(entries[i]);
  const [done, setDone] = useState(() => loadDone(progressKey));
  const pending = (d) => entries.map((_, i) => i).filter((i) => !d.has(charOf(i)));
  const firstBatch = (d) => {
    const p = pending(d);
    if (!p.length) return [];
    return order === 'rotate' ? p : [p[0]];
  };
  // 練到一半的狀態：同一個練習頁、同一個代號接著練（寫法改了就重新開始這一批）
  const [saved] = useState(() => {
    const st = loadPracticeState(progressKey);
    const d = loadDone(progressKey);
    const ok = st && st.order === order && Array.isArray(st.batch) && st.batch.length
      && st.batch.every((i) => Number.isInteger(i) && i >= 0 && i < entries.length && !d.has(charOf(i)))
      && ['learn', 'parts', 'observe', 'recall', 'check'].includes(st.phase) && st.pos < st.batch.length;
    return ok ? st : null;
  });
  // 目前這一批的字（逐字：1 個；輪流寫：全部未完成的字）
  const [batch, setBatch] = useState(() => saved?.batch ?? firstBatch(loadDone(progressKey)));
  const [phase, setPhase] = useState(() => saved?.phase ?? (firstBatch(loadDone(progressKey)).length ? 'learn' : 'done'));
  const [pos, setPos] = useState(saved?.pos ?? 0); // 在這一批的第幾個字
  const [r, setR] = useState(saved?.r ?? 0); // 輪流寫：第幾輪（0～3）
  const [attempts, setAttempts] = useState(saved?.attempts ?? {}); // 字 → 4 遍
  const [rounds, setRounds] = useState(saved?.rounds ?? {}); // 字 → 第幾輪練習（1 開始）
  const [relearnNext, setRelearnNext] = useState(saved?.relearnNext ?? []);

  // 每一步都存起來（字跡也存，回來時已寫的遍數不會不見）
  useEffect(() => {
    if (phase === 'done') clearPracticeState(progressKey);
    else savePracticeState(progressKey, { order, batch, phase, pos, r, attempts, rounds, relearnNext });
  }, [progressKey, order, batch, phase, pos, r, attempts, rounds, relearnNext]);
  const [message, setMessage] = useState('');

  const idx = batch[pos];
  const entry = entries[idx];
  const char = entry ? targetOf(entry) : '';
  const stroke = useStroke(char);
  const info = parts?.[char] ?? {};
  const partList = partsFor(parts, char);
  const roundOf = (c) => rounds[c] || 1;

  function startBatch(list, startPhase) {
    setBatch(list);
    setPos(0);
    setR(0);
    setAttempts({});
    setRelearnNext([]);
    setPhase(list.length ? startPhase : 'done');
  }

  // 讀拆看：一個字做完換下一個；整批做完進入「蓋」
  function nextStudy(currentPhase) {
    if (currentPhase === 'learn') { setPhase('parts'); return; }
    if (currentPhase === 'parts') { setPhase('observe'); return; }
    // observe 結束
    if (order === 'each' || pos + 1 >= batch.length) {
      setPos(0);
      setR(0);
      setPhase('recall');
      return;
    }
    setPos(pos + 1);
    setPhase(roundOf(charOf(batch[pos + 1])) > 1 ? 'parts' : 'learn');
  }

  function submitAttempt(a) {
    const list = [...(attempts[char] || []), a];
    setAttempts({ ...attempts, [char]: list });
    if (order === 'each') {
      if (list.length >= ATTEMPTS) setPhase('check');
      return;
    }
    if (pos + 1 < batch.length) { setPos(pos + 1); return; }
    if (r + 1 < ATTEMPTS) { setR(r + 1); setPos(0); return; }
    setPos(0);
    setPhase('check');
  }

  function finishCheck({ selfJudge, correction, relearn: again }) {
    const round = roundOf(char);
    try {
      addSession({
        id: crypto.randomUUID?.() ?? String(Date.now()),
        at: new Date().toISOString(),
        seat,
        lesson: lesson.label,
        char,
        word: entry.word,
        round,
        order,
        attempts: (attempts[char] || []).map((a, i) => ({ png: a.png, blank: a.blank, self: selfJudge[i], peeks: a.peeks ?? 0 })),
        correction,
      });
    } catch {
      setMessage('儲存失敗，瀏覽器儲存空間可能已滿，請老師到「老師專區」匯出紀錄。');
      return;
    }
    setMessage(again ? '這個字很重要，我們再練一次就會更熟！' : `⭐ 「${char}」得到一顆星！`);
    setTimeout(() => setMessage(''), 2200);
    let nextDone = done;
    let nextRelearn = relearnNext;
    if (again) {
      setRounds({ ...rounds, [char]: round + 1 });
      nextRelearn = [...relearnNext, idx];
      setRelearnNext(nextRelearn);
    } else {
      nextDone = new Set(done).add(char);
      saveDone(progressKey, nextDone);
      setDone(nextDone);
    }
    if (pos + 1 < batch.length) { setPos(pos + 1); return; }
    // 這一批核對完：要再練的字先回到「拆」；沒有就換下一批
    if (nextRelearn.length) { startBatch(nextRelearn, 'parts'); return; }
    startBatch(firstBatch(nextDone), 'learn');
  }

  function chooseChar(i) {
    if (order !== 'each' || phase !== 'learn' && phase !== 'done') return;
    startBatch([i], 'learn');
  }

  function restart() {
    clearDone(progressKey);
    clearPracticeState(progressKey);
    const fresh = new Set();
    setDone(fresh);
    setRounds({});
    startBatch(firstBatch(fresh), 'learn');
  }

  // 逐字練習：可以直接點選要練的字，已完成的打勾
  const charPicker = order === 'each' && (
    <div className="char-picker" role="group" aria-label="選擇要練習的字">
      {entries.map((e, i) => {
        const c = targetOf(e);
        return (
          <button key={c} type="button" aria-pressed={phase !== 'done' && i === idx} className={'kai' + (done.has(c) ? ' char-done' : '')} onClick={() => chooseChar(i)}>
            {c}{done.has(c) && <span className="char-check">✓</span>}
          </button>
        );
      })}
    </div>
  );

  const m = batch.length;
  let progress = '';
  if (phase !== 'done') {
    if (order === 'each') progress = `第 ${idx + 1} ／ ${entries.length} 字`;
    else if (phase === 'recall') progress = `第 ${r + 1} 輪・${pos + 1}／${m}`;
    else if (phase === 'check') progress = `核對 ${pos + 1}／${m}`;
    else progress = `第 ${pos + 1} ／ ${m} 字`;
  }
  const round = roundOf(char);
  const relearnNote = round > 1 ? `再練一次（第 ${round} 輪）：重新拆部件、唸口訣，再遮住寫 4 遍，你會越來越熟！` : '';

  return (
    <section className="panel">
      {phase !== 'done' && (
        <div className="progress-row">
          <p className="progress">{progress}</p>
          {/* 步驟名稱若剛好是目標字（例如「蓋」），回想時不顯示那個字，避免目標字出現在畫面上 */}
          <StepStrip current={PHASE_STEP[phase]} hideChar={phase === 'recall' ? char : ''} />
        </div>
      )}

      {phase === 'learn' && entry && <LearnStep key={`l${idx}`} entry={entry} engine={engine} picker={charPicker} onNext={() => nextStudy('learn')} />}
      {phase === 'parts' && entry && (
        <PartsStep key={`p${idx}-${round}`} char={char} stroke={stroke} partList={partList} info={info} narrate={narrate} speed={speed} lite={lite} note={relearnNote} onDone={() => nextStudy('parts')} />
      )}
      {phase === 'observe' && entry && <ObserveStep key={`o${idx}-${round}`} char={char} stroke={stroke} info={info} onDone={() => nextStudy('observe')} />}
      {phase === 'recall' && entry && (
        <RecallStep
          key={`r${idx}-${round}-${r}`}
          entry={entry}
          char={char}
          stroke={stroke}
          engine={engine}
          done={(attempts[char] || []).length}
          total={ATTEMPTS}
          label={order === 'rotate' ? `第 ${r + 1} 遍（輪流寫，第 ${pos + 1}／${m} 個字）` : ''}
          onSubmit={submitAttempt}
        />
      )}
      {phase === 'check' && entry && (
        <CheckStep
          key={`c${idx}-${round}`}
          char={char}
          attempts={attempts[char] || []}
          partList={partList}
          info={info}
          round={round}
          relearnAllowed={relearn && round < MAX_ROUNDS}
          onDone={finishCheck}
        />
      )}

      {phase === 'done' && (
        <div className="stage">
          <h2>這一頁的 {entries.length} 個字都完成了！</h2>
          <DoneRewards seat={seat} label={lesson.label} entries={entries} />
          {onFinished && (
            <>
              <p className="hint">接下來是隨堂測驗：開始後不能回來看字。</p>
              <button type="button" className="primary big" onClick={onFinished}>開始隨堂測驗</button>
            </>
          )}
          <TurnInButton seat={seat} label={lesson.label} />
          {order === 'each' && <p className="hint">想再練哪一個字？</p>}
          {charPicker}
          <button type="button" onClick={restart}>全部重新練習</button>
        </div>
      )}

      {message && <p role="status" className="toast">{message}</p>}
    </section>
  );
}
