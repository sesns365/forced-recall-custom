import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  targetOf, zhuyinOf, sentenceText, checkCoverage, checkPaint, extractChars, indexCurriculum, suggestPinyin,
  defaultEntry, blankFromPlain, toCsv, mergeExports, CSV_HEADER, plainFromBlank, autoMnemonic, partsProblem, packList, unpackList, toLesson,
} from './logic.js';

const books = [{
  label: '南一・五上',
  lessons: [{ number: 1, title: '測試', entries: [
    { word: '投手', pinyin: 'ㄊㄡˊ ㄕㄡˇ', targetIdx: 0, sentence: '[  ]手站上投手丘。' },
    { word: '研究', pinyin: 'ㄧㄢˊ ㄐㄧㄡˋ', targetIdx: 1, sentence: '' },
  ] }],
}];

test('取出國字：去掉標點、英數與重複', () => {
  assert.deepEqual(extractChars('投、究 投 abc 12，股協'), ['投', '究', '股', '協']);
});

test('預設語詞：課本有就用課本，沒有就用單字並帶入讀音', () => {
  const index = indexCurriculum(books);
  assert.equal(defaultEntry('投', index).word, '投手');
  const solo = defaultEntry('手', index);
  assert.deepEqual([solo.word, solo.pinyin], ['手', 'ㄕㄡˇ']);
  assert.equal(defaultEntry('龘', index).pinyin, '');
  assert.equal(suggestPinyin('手研', index).pinyin, 'ㄕㄡˇ ㄧㄢˊ');
});

test('句子挖空：老師輸入一般句子，挖掉語詞裡的目標字', () => {
  assert.equal(blankFromPlain('王投手很厲害', '投手', 0), '王[  ]手很厲害');
  assert.equal(blankFromPlain('沒有語詞', '投手', 0), null);
  assert.equal(blankFromPlain('', '投手', 0), '');
  const entry = { word: '投手', targetIdx: 0, sentence: '王[  ]手很厲害' };
  assert.equal(plainFromBlank(entry), '王投手很厲害');
});

test('回想時句子裡其他目標字也遮住；沒有句子時用語詞', () => {
  const e = { word: '投手', targetIdx: 0, sentence: '[  ]手投球。', pinyin: 'ㄊㄡˊ ㄕㄡˇ' };
  assert.equal(sentenceText(e, true), '投手投球。');
  assert.equal(sentenceText(e, false), '＿＿手○球。');
  const bare = { word: '投手', targetIdx: 0, sentence: '', pinyin: '' };
  assert.equal(sentenceText(bare, false), '＿＿手');
  assert.equal(sentenceText(bare, true), '投手');
  assert.equal(targetOf(e), '投');
  assert.equal(zhuyinOf(e), 'ㄊㄡˊ');
});

test('自動口訣：同名部件合併', () => {
  assert.equal(autoMnemonic([{ label: '扌', strokes: [] }, { label: '殳', strokes: [] }], '投'), '扌＋殳是投');
  assert.equal(autoMnemonic([{ label: '火' }, { label: '火' }, { label: '冖' }, { label: '呂' }], '營'), '兩個火＋冖＋呂是營');
  assert.equal(autoMnemonic([{ label: '' }, { label: '殳' }], '投'), '');
});

test('部件檢查', () => {
  const ok = [{ label: '扌', strokes: [0, 1, 2] }, { label: '殳', strokes: [3, 4, 5, 6] }];
  assert.equal(partsProblem(ok, 7), '');
  assert.match(partsProblem([{ label: '扌', strokes: [0, 1, 2] }, { label: '殳', strokes: [3] }], 7), /沒有分配/);
  assert.match(partsProblem([{ label: '', strokes: [0] }, { label: '殳', strokes: [1] }], 2), /名稱/);
  assert.deepEqual(checkCoverage(ok, 7), { missing: [], duplicated: [] });
  assert.equal(checkPaint([0, 0, 0, 1, 1, 1, 1], ok).done, true);
});

test('分享碼：打包再解開內容不變；老師改的部件覆蓋自動部件', () => {
  const list = {
    title: '第一週',
    items: [
      { word: '投手', pinyin: 'ㄊㄡˊ ㄕㄡˇ', targetIdx: 0, sentence: '[  ]手' },
      { word: '研究', pinyin: 'ㄧㄢˊ ㄐㄧㄡˋ', targetIdx: 1, sentence: '', parts: [{ label: '穴', strokes: [0, 1, 2, 3, 4] }, { label: '九', strokes: [5, 6] }], mnemonic: '' },
      { word: '山', pinyin: 'ㄕㄢ', targetIdx: 0, sentence: '', parts: null, mnemonic: '' },
      { word: '長大', pinyin: 'ㄓㄤˇ ㄉㄚˋ', targetIdx: 0, sentence: '[  ]大了', tips: '右下不是衣', zy: { 3: 1 } },
    ],
  };
  const back = unpackList(JSON.parse(JSON.stringify(packList(list))));
  assert.deepEqual(back.settings, { narrate: false, quiz: true, quizMode: 'teacher', pin: '', speed: 'normal', zhuyin: true, order: 'each', relearn: true, lite: false });
  delete back.settings;
  assert.deepEqual(back, list);
  const withSettings = unpackList(JSON.parse(JSON.stringify(packList(list, { narrate: true, quiz: true, quizMode: 'zhuyin', pin: '1234', speed: 'slow', zhuyin: false, order: 'rotate', relearn: false, lite: true }))));
  assert.deepEqual(withSettings.settings, { narrate: true, quiz: true, quizMode: 'zhuyin', pin: '1234', speed: 'slow', zhuyin: false, order: 'rotate', relearn: false, lite: true });
  const auto = { 究: { parts: [{ label: 'x', strokes: [0] }], mnemonic: 'x' }, 山: { parts: [{ label: '凵', strokes: [1, 2] }] } };
  const { lesson, parts } = toLesson(back, auto);
  assert.equal(lesson.entries.length, 4);
  assert.equal(parts['長'].tips, '右下不是衣');
  assert.deepEqual(lesson.entries[3].zy, { 3: 1 });
  assert.equal(parts['究'].mnemonic, '穴＋九是究');
  assert.deepEqual(parts['山'].parts, []);
  assert.throws(() => unpackList({ v: 2 }));
});

test('匯出 CSV 與合併：同一筆紀錄不重複', () => {
  const records = { sessions: [{ at: 't', seat: '5', lesson: 'L', char: '投', word: '投手', attempts: [{ blank: false, self: 'same', peeks: 0 }] }], retention: [] };
  const csv = toCsv(records);
  assert.match(csv, /recall,t,5,L,投,投手,attempt1,written,same,0/);
  const file = [{ name: 'records.csv', data: new TextEncoder().encode(csv) }];
  const merged = mergeExports([file, file]);
  assert.equal(merged.rowCount, 1);
  assert.ok(CSV_HEADER.startsWith('type'));
});

import { makeZhuyin } from './zhuyin.js';
import { readFileSync } from 'node:fs';
test('句子注音：破音字依詞庫選讀音，語詞讀音可鎖定，一不變調', () => {
  const data = JSON.parse(readFileSync(new URL('../public/data/poyin.json', import.meta.url), 'utf8'));
  const z = makeZhuyin(data);
  const vs = (s, locks) => z.annotate(s, locks).map((u) => u.vs ?? '').join(',');
  assert.equal(z.annotate('小樹長大了')[2].vs, 1);
  assert.equal(z.annotate('頭髮很長')[3].vs, 0);
  assert.equal(z.annotate('一個人')[0].vs, 1);
  assert.equal(z.annotate('不要')[0].vs, 1);
  assert.equal(z.readingIndex('長', 'ㄓㄤˇ'), 1);
  assert.equal(z.annotate('長', { 0: 2 })[0].vs, 2);
  assert.ok(vs('今天天氣很好'));
});

import { parseCsv, summarize, summaryCsv } from './summary.js';
test('成績總表：練習輪數、自評、各次測驗與一致率', () => {
  const records = {
    sessions: [
      { at: '2026-12-01T01:00:00Z', seat: '5', lesson: 'L', char: '投', word: '投手', round: 1, attempts: [{ blank: false, self: 'diff' }, { blank: true, self: 'diff' }, { blank: false, self: 'same' }, { blank: false, self: 'diff' }] },
      { at: '2026-12-01T01:05:00Z', seat: '5', lesson: 'L', char: '投', word: '投手', round: 2, attempts: [{ blank: false, self: 'same' }, { blank: false, self: 'same' }, { blank: false, self: 'same' }, { blank: false, self: 'same', peeks: 1 }] },
    ],
    retention: [
      { at: '2026-12-01T02:00:00Z', seat: '5', lesson: 'L', char: '投', word: '投手', delay: 'immediate', mode: 'teacher', result: 'correct' },
      { at: '2026-12-08T02:00:00Z', seat: '5', lesson: 'L', char: '投', word: '投手', delay: 'week1', mode: 'teacher', result: 'wrong' },
    ],
  };
  const rows = parseCsv(toCsv(records));
  const sum = summarize([...rows, ...rows]);
  assert.equal(sum.items.length, 1);
  const it = sum.items[0];
  assert.deepEqual([it.rounds, it.selfSame, it.selfTotal, it.peeks, it.tests.immediate, it.tests.week1, it.tests.week2], [2, 4, 4, 1, '○', '×', '']);
  assert.deepEqual(sum.students[0].agreement, { ok: 1, n: 1 });
  assert.equal(sum.students[0].relearned, 1);
  assert.match(summaryCsv(sum), /5,L,投,投手,2,4\/4,1,○,×,/);
});
