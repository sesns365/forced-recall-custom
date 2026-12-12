import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { packTurnIn, addCollected } from './turnin.js';
import { encodeJson, decodeJson, turnInUrl } from './share.js';

// 學生：顯示交件 QR code（這個練習頁、這個代號的練習與測驗紀錄，不含字跡）
export function TurnInButton({ seat, label }) {
  const [qr, setQr] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    encodeJson(packTurnIn(seat, label)).then((code) => QRCode.toString(turnInUrl(code), { type: 'svg', margin: 2, errorCorrectionLevel: 'L' })).then((svg) => live && setQr(svg));
    return () => { live = false; };
  }, [open, seat, label]);
  if (!seat) return null;
  return (
    <div className="turnin">
      <button type="button" className="big" onClick={() => setOpen(!open)}>{open ? '收起交件 QR code' : '交給老師（顯示 QR code）'}</button>
      {open && (
        <div className="turnin-qr">
          {/* QR code 由 qrcode 套件產生的 SVG */}
          {qr ? <div className="qr qr-turnin" dangerouslySetInnerHTML={{ __html: qr }} /> : <p role="status">產生中…</p>}
          <p className="hint">請老師用手機相機或「老師專區 → 掃描交件」掃描。代號 {seat}</p>
        </div>
      )}
    </div>
  );
}

// 老師：用這台裝置的相機連續掃描學生的交件 QR code
export function Scanner({ onCollected }) {
  const video = useRef(null);
  const canvas = useRef(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  const [got, setGot] = useState([]);
  const seen = useRef(new Set());

  useEffect(() => {
    if (!on) return undefined;
    let stream;
    let timer;
    let live = true;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => {
      stream = s;
      if (!live) { s.getTracks().forEach((t) => t.stop()); return; }
      video.current.srcObject = s;
      video.current.play().catch(() => {});
      const tick = () => {
        const v = video.current;
        if (v && v.videoWidth) {
          const c = canvas.current;
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(v, 0, 0);
          const hit = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
          const m = hit && /#\/c\/([A-Za-z0-9_-]+)/.exec(hit.data);
          if (m && !seen.current.has(m[1])) {
            seen.current.add(m[1]);
            decodeJson(m[1]).then((data) => {
              const rows = addCollected(data);
              setGot((g) => [`代號 ${data.s}《${data.l}》：${rows ? rows.length : 0} 筆`, ...g]);
              onCollected?.();
            }).catch(() => setGot((g) => ['讀不懂這個 QR code', ...g]));
          }
        }
        timer = setTimeout(tick, 250);
      };
      tick();
    }).catch(() => setError('無法使用相機。請允許瀏覽器使用相機，或改用手機相機掃描學生的 QR code。'));
    if (!navigator.mediaDevices) setError('這個瀏覽器不能使用相機。');
    return () => {
      live = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="scanner">
      <div className="row left">
        <button type="button" className="primary" onClick={() => setOn(!on)}>{on ? '停止掃描' : '開始掃描'}</button>
        <span className="hint">學生在練習完成畫面按「交給老師」，把 QR code 對著鏡頭；可以一個接一個掃。</span>
      </div>
      {error && <p className="warn">{error}</p>}
      {on && <video ref={video} className="scan-video" muted playsInline />}
      <canvas ref={canvas} hidden />
      {got.length > 0 && <ul className="scan-list">{got.map((g, i) => <li key={i}>{g}</li>)}</ul>}
    </div>
  );
}

// 老師用手機相機掃描後打開的頁面：收進這台裝置的成績總表
export function CollectPage({ code }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    decodeJson(code).then((data) => {
      const rows = addCollected(data);
      setState({ data, rows });
    }).catch(() => setState({ error: '這個交件 QR code 讀不懂，請學生重新顯示一次。' }));
  }, [code]);
  if (!state) return <p role="status">讀取中…</p>;
  if (state.error) return <p className="warn">{state.error}</p>;
  const chars = [...new Set(state.data.p.map((p) => p[1]))];
  return (
    <section className="box">
      <h2>已收到交件</h2>
      <p>代號 {state.data.s}《{state.data.l}》：練習 {chars.length} 個字（{chars.join('、')}）、測驗 {state.data.t.length} 題。</p>
      <p className="hint">已存進這台裝置的「老師專區 → 成績總表 → 收到的交件」。同一位學生、同一個練習頁再交一次，會用新的取代舊的。</p>
      <div className="row left"><button type="button" className="primary" onClick={() => { window.location.hash = '#/t'; }}>到老師專區</button></div>
    </section>
  );
}
