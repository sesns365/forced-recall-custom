import { useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { speak, speakAsync, stopSpeaking } from './speech.js';
import { SPEEDS } from './logic.js';
import { strokeNamesFor, strokeSpeech, strokeLabel } from './strokeNames.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

// 看筆順（mode="watch"）與跟著筆順寫（mode="guided"：沒有範字輪廓，寫對一筆才出現標準筆畫，連錯兩次才提示）。
// 筆順資料由呼叫端提供（data: { strokes, medians }），不連網。
// narrate：筆畫報讀（老師在後台開啟，預設關閉）。看筆順時一筆一筆播放並念「一，橫」；
// 跟著寫時念出下一筆的名稱。
export default function StrokeWriter({ data, mode, onDone, narrate = false, char = '', speed = 'normal' }) {
  // 老師設定的速度為預設，看筆順時學生也可以自己改慢或快
  const [mySpeed, setMySpeed] = useState(speed);
  const pace = SPEEDS[mySpeed] ?? SPEEDS.normal;
  const box = useRef(null);
  const writer = useRef(null);
  const [run, setRun] = useState(0);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!data || !box.current) return undefined;
    box.current.innerHTML = '';
    const size = 320;
    const w = HanziWriter.create(box.current, 'X', {
      width: size,
      height: size,
      padding: 16,
      charDataLoader: (_c, ok) => ok(data),
      showCharacter: false,
      showOutline: false,
      outlineColor: '#cbd5e1',
      strokeColor: '#183f86',
      radicalColor: null,
      highlightColor: '#f97316',
      drawingColor: '#183f86',
      drawingWidth: 22,
      strokeAnimationSpeed: pace.stroke,
      delayBetweenStrokes: pace.gap,
      showHintAfterMisses: 2,
      highlightOnComplete: true,
    });
    box.current.querySelector('svg')?.setAttribute('viewBox', `0 0 ${size} ${size}`);
    writer.current = w;
    let live = true;
    const count = data.strokes.length;
    if (mode === 'watch' && !narrate) {
      setStatus('看清楚起筆、方向和順序。');
      w.animateCharacter({ onComplete: () => { if (live) { setStatus('播放完成。'); onDone?.(); } } });
    } else if (mode === 'watch') {
      // 筆畫報讀：念完且畫完這一筆，才換下一筆
      (async () => {
        const names = await strokeNamesFor(char, count);
        if (!live) return;
        try { await w.hideCharacter({ duration: 0 }); } catch { /* 略過 */ }
        for (let i = 0; i < count; i += 1) {
          if (!live) return;
          setStatus(strokeLabel(i + 1, names?.[i]));
          const stroke = new Promise((resolve) => {
            try { Promise.resolve(w.animateStroke(i, { onComplete: () => resolve() })).catch(() => resolve()); } catch { resolve(); }
          });
          await Promise.all([speakAsync(strokeSpeech(i + 1, names?.[i])), stroke]);
          await wait(Math.round(pace.gap / 2));
        }
        if (live) { setStatus('播放完成。'); onDone?.(); }
      })();
    } else {
      let names = null;
      const say = (i) => {
        if (!narrate || !live || i >= count) return;
        setStatus(strokeLabel(i + 1, names?.[i]));
        speak(strokeSpeech(i + 1, names?.[i]));
      };
      setStatus('從第一筆開始寫，寫對了筆畫才會出現。');
      if (narrate) strokeNamesFor(char, count).then((n) => { names = n; say(0); });
      w.quiz({
        onMistake: (s) => live && setStatus(s.mistakesOnStroke >= 2 ? '看橘色提示，再寫一次。' : '再想想起筆和方向。'),
        onCorrectStroke: (s) => {
          if (!live) return;
          if (narrate && s.strokeNum + 1 < count) say(s.strokeNum + 1);
          else setStatus(`第 ${s.strokeNum + 1} 筆正確！`);
        },
        onComplete: () => { if (live) { setStatus('⭐ 寫完了！'); onDone?.(); } },
      });
    }
    return () => {
      live = false;
      if (narrate) stopSpeaking();
      try { w.cancelQuiz(); } catch { /* 沒有進行中的描寫 */ }
      try { w.pauseAnimation(); } catch { /* 沒有進行中的動畫 */ }
      writer.current = null;
    };
  }, [data, mode, run, narrate, mySpeed]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="writer">
      <div className="writer-box visual">
        <svg viewBox="0 0 320 320" className="grid-bg" aria-hidden="true">
          <path d="M160 0V320M0 160H320" stroke="#b91c1c" strokeOpacity=".4" strokeDasharray="6 6" />
        </svg>
        <div ref={box} className="writer-layer" />
      </div>
      <p role="status" className="countdown">{status}</p>
      {mode === 'watch' && (
        <div className="row speed-row">
          <button type="button" onClick={() => setRun((v) => v + 1)}>再看一次</button>
          <span className="speed-label">速度</span>
          {Object.entries(SPEEDS).map(([k, v]) => (
            <button key={k} type="button" className="small" aria-pressed={mySpeed === k} onClick={() => { setMySpeed(k); }}>{v.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}
