import { useEffect, useState } from 'react';
import ForcedRecall from './ForcedRecall.jsx';
import Builder from './Builder.jsx';
import { loadParts } from './data.js';
import { targetOf, toLesson, hashText } from './logic.js';
import { loadLists, getList, deleteList } from './store.js';
import { encodeList, decodeList } from './share.js';

const BASE = import.meta.env.BASE_URL;

// 網址：#/（老師首頁）、#/edit/<id>（編輯練習單）、#/p/<分享碼>（學生練習）
function parseRoute() {
  const [page, arg, extra] = window.location.hash.replace(/^#\/?/, '').split('/');
  if (page === 'edit') return { page: 'edit', id: arg || 'new' };
  if (page === 'p' && arg) return { page: 'practice', code: arg, fromTeacher: extra === 't' };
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
  goto(`#/p/${await encodeList(list)}/t`);
}

function Home() {
  const [lists, setLists] = useState(loadLists);
  function remove(l) {
    if (!window.confirm(`刪除練習單「${l.title || '未命名'}」？`)) return;
    deleteList(l.id);
    setLists(loadLists());
  }
  return (
    <div className="home">
      <section className="box intro">
        <img className="home-stepcard" src={`${BASE}steps/step-card.jpg`} alt="寫字五大步驟：讀、拆、看、蓋、對" />
        <div>
          <p>老師選課本生字或自己輸入字，就能做成強制回憶寫字練習：讀 → 拆 → 看 → 蓋（遮住寫 4 遍）→ 對。</p>
          <p className="hint">依陳淑麗、陳思涵、曾世杰（2023）強制回憶寫字教學法設計。不需登入，練習單與進度只存在各自的裝置。</p>
          <button type="button" className="primary big" onClick={() => goto('#/edit/new')}>＋ 建立練習單</button>
        </div>
      </section>
      {lists.length > 0 && (
        <section className="box">
          <h2>我的練習單（這台裝置）</h2>
          <div className="home-grid">
            {lists.map((l) => (
              <article key={l.id} className="home-card">
                <h3>{l.title || '未命名練習單'}</h3>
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
        <nav aria-label="相關網站">
          相關網站：
          <a href="https://sesns365.github.io/forced-recall-writing/" target="_blank" rel="noreferrer">「字」從心生</a>・
          <a href="https://sesns365.github.io/hanzi-free-practice/" target="_blank" rel="noreferrer">自由練字板</a>・
          <a href="https://sesns365.github.io/copybook/" target="_blank" rel="noreferrer">直式生字學習單製作工具</a>・
          <a href="https://character-writing-support.sesns365.chatgpt.site/" target="_blank" rel="noreferrer">生字書寫練習網</a>
        </nav>
        <p>由特工 365 製作・<a href={`${BASE}licenses/moe-standard-kai.txt`} target="_blank" rel="noreferrer">字型與筆順資料：中華民國教育部</a>・僅供教學，非營利使用</p>
      </footer>
    </div>
  );
}

function PracticePage({ code, fromTeacher }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    Promise.all([decodeList(code), loadParts()])
      .then(([list, auto]) => {
        if (!live) return;
        setState({ list, ...toLesson(list, auto) });
        document.title = `${list.title || '強制回憶寫字'}｜練習`;
      })
      .catch(() => live && setError('這個練習連結無法開啟，請向老師再要一次連結。'));
    return () => { live = false; };
  }, [code]);
  return (
    <main>
      <header>
        <div className="head-left">
          {fromTeacher && <button type="button" className="back" onClick={() => window.history.back()}>返回</button>}
          <h1>{state?.list.title || '強制回憶寫字'}</h1>
        </div>
        <div className="head-tools"><FullscreenButton /></div>
      </header>
      {error && <p className="warn" role="alert">{error}</p>}
      {!error && !state && <p role="status">正在載入練習…</p>}
      {state && <ForcedRecall key={code} lesson={state.lesson} parts={state.parts} progressKey={hashText(code)} />}
    </main>
  );
}

export default function App() {
  const route = useRoute();
  if (route.page === 'practice') return <PracticePage key={route.code} code={route.code} fromTeacher={route.fromTeacher} />;

  const editing = route.page === 'edit';
  const initial = editing ? (getList(route.id) ?? newList()) : null;
  return (
    <main className="teacher">
      <header>
        <div className="head-left">
          {editing && <button type="button" className="back" onClick={() => goto('#/')}>首頁</button>}
          <img src={`${BASE}icon.svg`} alt="" width="30" height="30" />
          <h1>{editing ? (route.id === 'new' ? '建立練習單' : '編輯練習單') : '強制回憶寫字・自選生字'}</h1>
        </div>
        <img className="se365-logo" src={`${BASE}se365-logo.png`} alt="特工365" width="44" height="44" />
      </header>
      <div className="panel">
        {editing ? <Builder key={initial.id} initial={initial} onPractice={practiceOnThisDevice} /> : <Home />}
      </div>
    </main>
  );
}
