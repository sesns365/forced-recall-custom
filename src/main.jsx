import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { applyTheme, loadTheme } from './QuickSettings.jsx';

applyTheme(loadTheme());

// 教育部標準楷書：public/fonts/kai.css 依字碼分段，瀏覽器只下載畫面用到的段落。
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
