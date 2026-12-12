// 五大步驟進度列：讀 → 拆 → 看 → 蓋 → 對。做完的打勾，目前的步驟填滿顏色。
export const STEPS = [
  { name: '讀', color: '#2563eb', hint: '讀語詞和句子' },
  { name: '拆', color: '#ea580c', hint: '看筆順、拆部件' },
  { name: '看', color: '#16a34a', hint: '記住字形' },
  { name: '蓋', color: '#7c3aed', hint: '遮住寫 4 遍' },
  { name: '對', color: '#dc2626', hint: '核對、訂正' },
];

// hideChar：練習的字剛好是步驟名稱（例如練「蓋」）時，回想階段不顯示這個字
export default function StepStrip({ current, hideChar = '' }) {
  return (
    <ol className="stepper" aria-label="寫字五大步驟">
      {STEPS.map((s, i) => {
        const name = s.name === hideChar ? (s.name === '蓋' ? '遮' : '') : s.name;
        const state = i === current ? 'on' : i < current ? 'past' : '';
        return (
          <li key={s.name} className={state} style={{ '--c': s.color }} aria-current={i === current ? 'step' : undefined} title={s.hint}>
            <span className="step-num" aria-hidden="true">{i < current ? '✓' : i + 1}</span>
            {name && <span className="step-name kai">{name}</span>}
            {i === current && <span className="step-hint">{s.hint}</span>}
          </li>
        );
      })}
    </ol>
  );
}
