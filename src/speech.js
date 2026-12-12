// 報讀：使用瀏覽器內建的中文語音，優先選臺灣華語（zh-TW）。沒有語音時靜默略過。
function pickVoice() {
  const voices = window.speechSynthesis.getVoices().filter((v) => /^(zh|cmn)([-_]|$)/i.test(v.lang));
  return voices.find((v) => /TW/i.test(v.lang)) || voices.find((v) => !/(HK|MO|yue)/i.test(v.lang));
}

// 預錄語音（曉臻，建置時產生）：public/audio/manifest.json 對照「文字 → 檔名」，有就播放錄音
let manifest = null;
let current = null;
if (typeof window !== 'undefined' && !document.getElementById('emb-data')) {
  fetch(`${import.meta.env.BASE_URL}audio/manifest.json`).then((r) => (r.ok ? r.json() : null)).then((m) => { manifest = m; }).catch(() => {});
}

function playRecorded(text, onEnd) {
  const file = manifest?.[text];
  if (!file) return false;
  stopSpeaking();
  const audio = new Audio(`${import.meta.env.BASE_URL}audio/${file}`);
  current = audio;
  let done = false;
  const finish = () => { if (!done) { done = true; onEnd?.(); } };
  audio.onended = finish;
  audio.onerror = () => { if (current === audio) { current = null; speakTts(text, finish); } };
  audio.play().catch(() => { if (current === audio) { current = null; speakTts(text, finish); } });
  return true;
}

// onEnd：念完、出錯或被打斷時呼叫一次（最多等 5 秒，避免卡住）。
export function speak(text, onEnd) {
  if (playRecorded(text, onEnd)) return true;
  return speakTts(text, onEnd);
}

function speakTts(text, onEnd) {
  if (typeof window === 'undefined' || !window.speechSynthesis) { onEnd?.(); return false; }
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  utterance.lang = voice?.lang || 'zh-TW';
  if (voice) utterance.voice = voice;
  utterance.rate = 0.9;
  let done = false;
  const finish = () => { if (!done) { done = true; clearTimeout(timer); onEnd?.(); } };
  const timer = setTimeout(finish, 5000);
  utterance.onend = finish;
  utterance.onerror = finish;
  stopSpeaking();
  window.speechSynthesis.speak(utterance);
  return true;
}

export const speakAsync = (text) => new Promise((resolve) => { speak(text, resolve); });

export function stopSpeaking() {
  if (current) { current.onended = null; current.onerror = null; current.pause(); current = null; }
  if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
}
