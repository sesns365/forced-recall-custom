import { useEffect, useState } from 'react';

// 外觀（主題）：存在這台裝置。白底預設、米黃護眼、深色、高對比。
export const THEMES = [
  ['default', '預設'],
  ['warm', '護眼米黃'],
  ['dark', '深色'],
  ['contrast', '高對比'],
];
const THEME_KEY = 'recall-custom:theme';

export function loadTheme() {
  try { return localStorage.getItem(THEME_KEY) || 'default'; } catch { return 'default'; }
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* 略過 */ }
}

// 標題列右上角的「⚙ 設定」：外觀；練習畫面另外有注音開關
export default function QuickSettings({ zhuyin, onZhuyin, children }) {
  const [theme, setTheme] = useState(loadTheme);
  useEffect(() => { applyTheme(theme); }, [theme]);
  return (
    <details className="quick-set">
      <summary aria-label="外觀與注音設定">⚙</summary>
      <div className="quick-panel">
        {onZhuyin && (
          <div className="quick-group">
            <span>句子注音</span>
            <div className="row left">
              <button type="button" className="small" aria-pressed={zhuyin} onClick={() => onZhuyin(true)}>開</button>
              <button type="button" className="small" aria-pressed={!zhuyin} onClick={() => onZhuyin(false)}>關</button>
            </div>
          </div>
        )}
        {children}
        <div className="quick-group">
          <span>外觀</span>
          <div className="row left">
            {THEMES.map(([k, t]) => (
              <button key={k} type="button" className="small" aria-pressed={theme === k} onClick={() => setTheme(k)}>{t}</button>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
}
