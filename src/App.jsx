import { useEffect, useState } from 'react';
import ForcedRecall from './ForcedRecall.jsx';
import Builder from './Builder.jsx';
import Teacher from './Teacher.jsx';
import { TestRunner } from './Test.jsx';
import { loadParts } from './data.js';
import { DEFAULT_SETTINGS, DELAYS, TEST_MODES, targetOf, toLesson, hashText } from './logic.js';
import { loadLists, getList, deleteList, loadSettings, loadSeat, saveSeat, rememberLesson, loadSeen, forgetLesson, loadDone } from './store.js';
import { getActiveTest, setActiveTest } from './records.js';
import { encodeList, decodeList } from './share.js';
import { embedded } from './embedded.js';
import QuickSettings from './QuickSettings.jsx';
import PrintSheet from './PrintSheet.jsx';
import LibPage from './LibPage.jsx';
import { CollectPage } from './TurnIn.jsx';
import { ParentGuide } from './Encourage.jsx';

const BASE = import.meta.env.BASE_URL;
const GATE_KEY = 'recall-custom:gate'; // 學生裝置記住連結裡的老師密碼
const GATE_OK = 'recall-custom:gateOk'; // 這次開啟已輸入過密碼

// 網址：#/（老師首頁）、#/edit/<id>（編輯練習頁）、#/t（老師專區）
// 學生：#/p/<分享碼>（練習）、#/x/<分享碼>/<類型>/<方式>（保留／追蹤測驗）
// 下載的 HTML 檔：只有練習與老師專區（批改、匯出），沒有建立練習頁。
function parseRoute() {
  const [page, arg, a2, a3] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (page === 't') return { page: 'teacher' };
  if (page === 'lib') return { page: 'lib' };
  if (page === 'c' && arg) return { page: 'collect', code: arg };
  if (page === 'fin') return { page: 'fin' };
  if (page === 'print' && arg) return { page: 'print', id: arg, mode: a2 === 'zhuyin' ? 'zhuyin' : 'listen' };
  if (embedded()) return { page: 'practice', code: embedded().code, fromTeacher: false };
  if (page === 'edit') return { page: 'edit', id: arg || 'new' };
  if (page === 'p' && arg) return { page: 'practice', code: arg, fromTeacher: a2 === 't' };
  if (page === 'x' && arg) {
    return { page: 'test', code: arg, delay: DELAYS.some(([d]) => d === a2) ? a2 : 'week1', mode: TEST_MODES.some(([m]) => m === a3) ? a3 : 'teacher' };
  }
  return { page: 'home' };
}

function useRoute() {
  const [route, setRoute] = useState(parseRoute);
  useEffect(() => {
    const on = () => setRoute(parseRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

const goto = (hash) => { window.location.hash = hash; };
const newList = () => ({ id: crypto.randomUUID?.() ?? String(Date.now()), title: '', items: [] });
const teacherSettings = () => loadSettings(DEFAULT_SETTINGS);

// 全螢幕按鈕：瀏覽器不支援（例如 iPhone）就不顯示。
function FullscreenButton() {
  const [on, setOn] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  if (!document.documentElement.requestFullscreen) return null;
  return (
    <button type="button" className="fullscreen" onClick={() => (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
      {on ? '結束全螢幕' : '全螢幕'}
    </button>
  );
}

async function practiceOnThisDevice(list) {
  goto(`#/p/${await encodeList(list, teacherSettings())}/t`);
}

// 老師密碼：老師在這台設定的，或學生裝置從連結記住的。設了密碼，建立／編輯練習頁與老師專區都要先輸入（這次開啟只要輸入一次）
const pinOf = () => teacherSettings().pin || localStorage.getItem(GATE_KEY) || '';
const locked = () => Boolean(pinOf()) && sessionStorage.getItem(GATE_OK) !== '1';
const enterTeacher = () => goto('#/t');

function PinGate({ onOk }) {
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  function check() {
    if (typed === pinOf()) { sessionStorage.setItem(GATE_OK, '1'); onOk(); } else setWrong(true);
  }
  return (
    <section className="box pin-gate">
      <h2>老師功能</h2>
      <p className="hint">建立、編輯練習頁與老師專區需要老師密碼。</p>
      <div className="row left">
        <input type="password" inputMode="numeric" autoComplete="off" value={typed} placeholder="老師密碼" aria-label="老師密碼" onChange={(e) => { setTyped(e.target.value); setWrong(false); }} onKeyDown={(e) => e.key === 'Enter' && check()} />
        <button type="button" className="primary" onClick={check}>確定</button>
        <button type="button" onClick={() => goto('#/')}>回首頁</button>
      </div>
      {wrong && <p className="warn">密碼不正確</p>}
    </section>
  );
}

function SeatInput({ seat, onChange }) {
  return (
    <label className="seat">
      代號
      <input value={seat} onChange={(e) => onChange(e.target.value)} placeholder="例如 7" />
    </label>
  );
}

// 代號會用在檔名與資料夾名稱，所以去掉斜線、反斜線、底線與空白。
const cleanSeat = (v) => v.replace(/[\\/_\s]/g, '').slice(0, 12);

function AskSeat({ label, onDone }) {
  const [draft, setDraft] = useState('');
  return (
    <section className="panel stage">
      <h2>請先輸入你的代號</h2>
      <input className="code-big" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="例如 7" />
      <button type="button" className="primary big" disabled={!cleanSeat(draft)} onClick={() => onDone(cleanSeat(draft))}>{label}</button>
      <ParentGuide />
    </section>
  );
}

// 這台裝置最近練過的練習頁（學生從連結開過的），可以直接接著練
function Recent({ seat }) {
  const [seen, setSeen] = useState(() => loadSeen().filter((l) => l.code));
  if (!seen.length) return null;
  return (
    <section className="box">
      <h2>最近練習（這台裝置{seat ? `・代號 ${seat}` : ''}）</h2>
      <div className="home-grid">
        {seen.map((l) => {
          const done = seat ? loadDone(`${l.key}:${seat}`) : new Set();
          const chars = l.entries.map(targetOf);
          const n = chars.filter((c) => done.has(c)).length;
          return (
            <article key={l.key} className="home-card">
              <h3>{l.label}</h3>
              <p className="home-chars kai">{chars.map((c) => (done.has(c) ? `${c}✓` : c)).join(' ')}</p>
              {seat && <p className="hint">已完成 {n}／{chars.length} 字</p>}
              <div className="row left">
                <button type="button" className="primary" onClick={() => goto(`#/p/${l.code}`)}>{n && n < chars.length ? '接著練' : '練習'}</button>
                <button type="button" className="small" onClick={() => { forgetLesson(l.key); setSeen(loadSeen().filter((x) => x.code)); }}>從清單移除</button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Home({ seat }) {
  const [lists, setLists] = useState(loadLists);
  const [unlocked, setUnlocked] = useState(() => !locked());
  function remove(l) {
    if (!window.confirm(`刪除練習頁「${l.title || '未命名'}」？`)) return;
    deleteList(l.id);
    setLists(loadLists());
  }
  return (
    <div className="home">
      <section className="box intro">
        <img className="home-stepcard" src={`${BASE}steps/step-card.jpg`} alt="寫字五大步驟：讀、拆、看、蓋、對" />
        <div>
          <p>老師選課本生字或自己輸入字，就能做成強制回憶寫字練習：讀 → 拆 → 看 → 蓋（遮住寫 4 遍）→ 對。</p>
          <p className="hint">依陳淑麗、陳思涵、曾世杰（2023）強制回憶寫字教學法設計。不需登入，練習頁與紀錄只存在各自的裝置。</p>
          <div className="row left">
            <button type="button" className="primary big" onClick={() => goto('#/edit/new')}>＋ 建立練習頁</button>
            <button type="button" className="big" onClick={enterTeacher}>老師專區</button>
            <button type="button" className="big" onClick={() => goto('#/lib')}>部件口訣庫</button>
          </div>
          {!pinOf() && <p className="hint">這台裝置也給學生用的話，建議到「老師專區 → 老師設定」設老師密碼，學生就不能建立、編輯或刪除練習頁。</p>}
        </div>
      </section>
      <Recent seat={seat} />
      {lists.length > 0 && !unlocked && (
        <section className="box">
          <h2>老師的練習頁（這台裝置）</h2>
          <div className="home-grid">
            {lists.map((l) => (
              <article key={l.id} className="home-card">
                <h3>{l.title || '未命名練習頁'}</h3>
                <p className="home-chars kai">{l.items.map(targetOf).join(' ')}</p>
                <div className="row left"><button type="button" className="primary" onClick={() => practiceOnThisDevice(l)}>練習</button></div>
              </article>
            ))}
          </div>
          <PinGate onOk={() => setUnlocked(true)} />
        </section>
      )}
      {lists.length > 0 && unlocked && (
        <section className="box">
          <h2>我的練習頁（這台裝置）</h2>
          <div className="home-grid">
            {lists.map((l) => (
              <article key={l.id} className="home-card">
                <h3>{l.title || '未命名練習頁'}</h3>
                <p className="home-chars kai">{l.items.map(targetOf).join(' ')}</p>
                <div className="row left">
                  <button type="button" className="primary" onClick={() => goto(`#/edit/${l.id}`)}>編輯／分享</button>
                  <button type="button" onClick={() => practiceOnThisDevice(l)}>練習</button>
                  <button type="button" className="small" onClick={() => remove(l)}>刪除</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      <footer className="site-footer">
        <details className="related">
          <summary>相關網站</summary>
          <ul>
            <li><a href="https://sesns365.github.io/forced-recall-writing/" target="_blank" rel="noreferrer">「字」從心生</a></li>
            <li><a href="https://sesns365.github.io/hanzi-free-practice/" target="_blank" rel="noreferrer">自由練字板</a></li>
            <li><a href="https://sesns365.github.io/copybook/" target="_blank" rel="noreferrer">直式生字學習單製作工具</a></li>
            <li><a href="https://character-writing-support.sesns365.chatgpt.site/" target="_blank" rel="noreferrer">生字書寫練習網</a></li>
            <li><a href="https://www.facebook.com/permalink.php?story_fbid=pfbid02zpJqL52RJ2F4FfZDu5auKUDYhYcJiAZyfrMksfRbEB8EFFH73ZYPNR8gAWad9qbCl&id=100064580897994" target="_blank" rel="noreferrer">MSJ生字書寫計畫程序作業本</a></li>
            <li><a href="https://shengzi-resource-map.chiutzu.chatgpt.site/" target="_blank" rel="noreferrer">國字生字資源地圖</a></li>
            <li><a href="https://courses.dale.nthu.edu.tw/repo/14218" target="_blank" rel="noreferrer">識字方舟-備課表單</a></li>
          </ul>
        </details>
        <p>由特工 365 製作・<a href={`${BASE}licenses/moe-standard-kai.txt`} target="_blank" rel="noreferrer">字型與筆順資料：中華民國教育部</a>・僅供教學，非營利使用</p>
      </footer>
    </div>
  );
}

// 學生練習：連結裡有練習頁與老師設定（筆畫報讀、隨堂測驗、密碼）
const ZY_KEY = 'recall-custom:zhuyin'; // 這台裝置的注音開關（沒設定時用老師設定）
const loadZy = () => { try { return localStorage.getItem(ZY_KEY); } catch { return null; } };

function PracticePage({ code, fromTeacher, seat, onSeat, onStartTest }) {
  const [state, setState] = useState(null);
  const [zyChoice, setZyChoice] = useState(loadZy);
  const chooseZy = (on) => { setZyChoice(on ? 'on' : 'off'); try { localStorage.setItem(ZY_KEY, on ? 'on' : 'off'); } catch { /* 略過 */ } };
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all([decodeList(code), loadParts()])
      .then(([list, auto]) => {
        if (!live) return;
        const built = toLesson(list, auto);
        setState({ list, ...built });
        document.title = `${list.title || '強制回憶寫字'}｜練習`;
        if (!fromTeacher) {
          rememberLesson(hashText(code), built.lesson.label, built.lesson.entries, code);
          if (list.settings.pin) localStorage.setItem(GATE_KEY, list.settings.pin);
        }
      })
      .catch(() => live && setError('這個練習連結無法開啟，請向老師再要一次連結。'));
    return () => { live = false; };
  }, [code, fromTeacher]);

  const st = state?.list.settings;
  const zyOn = zyChoice ? zyChoice === 'on' : st?.zhuyin !== false;
  return (
    <main>
      <header>
        <div className="head-left">
          {!embedded() && <button type="button" className="back" onClick={() => goto('#/')}>首頁</button>}
          <h1>{state?.list.title || '強制回憶寫字'}</h1>
        </div>
        <div className="head-tools">
          {seat && <SeatInput seat={seat} onChange={(v) => onSeat(cleanSeat(v))} />}
          <FullscreenButton />
          <QuickSettings zhuyin={zyOn} onZhuyin={chooseZy}><ParentGuide /></QuickSettings>
          <button type="button" className="teacher-link" onClick={enterTeacher}>老師</button>
        </div>
      </header>
      {error && <p className="warn" role="alert">{error}</p>}
      {!error && !state && <p role="status">正在載入練習…</p>}
      {state && !seat && <AskSeat label="開始練習" onDone={onSeat} />}
      {state && seat && (
        <ForcedRecall
          key={`${code}:${seat}`}
          lesson={state.lesson}
          parts={state.parts}
          seat={seat}
          narrate={st.narrate}
          speed={st.speed}
          zhuyin={zyOn}
          order={st.order}
          relearn={st.relearn}
          lite={st.lite}
          progressKey={`${hashText(code)}:${seat}`}
          onFinished={st.quiz ? () => onStartTest({ lesson: { label: state.lesson.label, entries: state.lesson.entries }, mode: st.quizMode, delay: 'immediate', entryIndex: 0, startedAt: new Date().toISOString() }) : null}
        />
      )}
    </main>
  );
}

// 保留／追蹤測驗連結：輸入代號後開始（畫面鎖定）
function TestLinkPage({ code, delay, mode, seat, onSeat, onStartTest }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    decodeList(code).then((l) => {
      setList(l);
      if (l.settings.pin) localStorage.setItem(GATE_KEY, l.settings.pin);
    }).catch(() => setError('這個測驗連結無法開啟，請向老師再要一次連結。'));
  }, [code]);
  const start = (s) => {
    onSeat(s);
    const { lesson } = toLesson(list, {});
    onStartTest({ lesson: { label: lesson.label, entries: lesson.entries }, mode, delay, entryIndex: 0, startedAt: new Date().toISOString() });
  };
  return (
    <main>
      <header><h1>{(DELAYS.find(([d]) => d === delay) ?? [])[1] ?? ''}測驗</h1></header>
      {error && <p className="warn" role="alert">{error}</p>}
      {list && (
        seat ? (
          <section className="panel stage">
            <h2>代號 {seat}</h2>
            <p className="hint">開始後不能回去看字。{mode === 'teacher' ? '請聽老師唸題目。' : ''}</p>
            <div className="row">
              <button type="button" className="primary big" onClick={() => start(seat)}>開始測驗</button>
              <button type="button" onClick={() => onSeat('')}>換代號</button>
            </div>
          </section>
        ) : <AskSeat label="開始測驗" onDone={start} />
      )}
    </main>
  );
}

export default function App() {
  const route = useRoute();
  const [seat, setSeat] = useState(loadSeat);
  const [activeTest, setActive] = useState(getActiveTest);
  const [, setGateTick] = useState(0);

  const changeSeat = (v) => { setSeat(v); saveSeat(v); };
  function startTest(test) { setActiveTest(test); setActive(test); }
  function endTest() {
    setActiveTest(null);
    setActive(null);
    if (route.page === 'test') goto('#/fin');
  }

  // 測驗進行中：整個畫面只剩作答，沒有切換頁面、匯出或任何範字。
  if (activeTest) {
    return (
      <main>
        <header>
          <h1>測驗</h1>
          <div className="head-tools"><span className="seat">代號 {seat || '未填'}</span><FullscreenButton /></div>
        </header>
        <TestRunner seat={seat} test={activeTest} onExit={endTest} />
      </main>
    );
  }

  if (route.page === 'practice') {
    return <PracticePage key={route.code} code={route.code} fromTeacher={route.fromTeacher} seat={seat} onSeat={changeSeat} onStartTest={startTest} />;
  }
  if (route.page === 'print') {
    const list = getList(route.id);
    if (!list) return <main><p className="warn">找不到這個練習頁。</p></main>;
    return <PrintSheet list={list} mode={route.mode} onBack={() => window.history.back()} />;
  }
  if (route.page === 'collect') {
    return <main className="teacher"><header><h1>收交件</h1></header><div className="panel"><CollectPage code={route.code} /></div></main>;
  }
  if (route.page === 'fin') {
    return (
      <main>
        <section className="panel stage">
          <h2>測驗完成！</h2>
          <p className="hint">請交給老師。</p>
        </section>
      </main>
    );
  }
  if (route.page === 'test') {
    return <TestLinkPage key={route.code} {...route} seat={seat} onSeat={changeSeat} onStartTest={startTest} />;
  }

  const editing = route.page === 'edit';
  const teacher = route.page === 'teacher';
  const library = route.page === 'lib';
  const gated = (editing || teacher || library) && locked();
  const initial = editing && !gated ? (getList(route.id) ?? newList()) : null;
  const title = editing ? (route.id === 'new' ? '建立練習頁' : '編輯練習頁') : teacher ? '老師專區' : library ? '部件口訣庫' : '強制回憶寫字・自選生字';
  return (
    <main className="teacher">
      <header>
        <div className="head-left">
          {(editing || teacher || library) && <button type="button" className="back" onClick={() => goto('#/')}>{embedded() ? '回到練習' : '首頁'}</button>}
          {!embedded() && <img src={`${BASE}icon.svg`} alt="" width="30" height="30" />}
          <h1>{title}</h1>
        </div>
        <div className="head-tools">
          {teacher && <SeatInput seat={seat} onChange={(v) => changeSeat(cleanSeat(v))} />}
          <QuickSettings />
          <img className="se365-logo" src={embedded()?.images?.logo ?? `${BASE}se365-logo.png`} alt="特工365" width="44" height="44" />
        </div>
      </header>
      <div className="panel">
        {gated && <PinGate onOk={() => setGateTick((n) => n + 1)} />}
        {!gated && editing && <Builder key={initial.id} initial={initial} onPractice={practiceOnThisDevice} />}
        {!gated && teacher && <Teacher onStartTest={startTest} offline={Boolean(embedded())} />}
        {!gated && library && <LibPage />}
        {!editing && !teacher && !library && <Home seat={seat} />}
      </div>
    </main>
  );
}
