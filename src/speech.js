// 報讀：使用瀏覽器內建的中文語音，優先選臺灣華語（zh-TW）。沒有語音時靜默略過。
function pickVoice() {
  const voices = window.speechSynthesis.getVoices().filter((v) => /^(zh|cmn)([-_]|$)/i.test(v.lang));
  return voices.find((v) => /TW/i.test(v.lang)) || voices.find((v) => !/(HK|MO|yue)/i.test(v.lang));
}

// onEnd：念完、出錯或被打斷時呼叫一次（最多等 5 秒，避免卡住）。
export function speak(text, onEnd) {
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
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}

export const speakAsync = (text) => new Promise((resolve) => { speak(text, resolve); });

export function stopSpeaking() {
  if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
}
