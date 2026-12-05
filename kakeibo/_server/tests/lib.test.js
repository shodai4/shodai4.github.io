import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

import {
  parseMessage,
  allowanceFor,
  computeMonth,
  recordReply,
  undoReply,
  buildBalanceFlex,
  verifySignature,
  prevMonth,
  jstToday,
  isYm,
  formatYen,
  normalizeText,
} from '../supabase/functions/kakeibo/lib.js';

test('LINE記録: 半角の基本形', () => {
  assert.deepEqual(parseMessage('翔 -1500 コーナン'), {
    type: 'record', person: 'sho', amount: -1500, memo: 'コーナン',
  });
  assert.deepEqual(parseMessage('萌 +2000 スーパー'), {
    type: 'record', person: 'moe', amount: 2000, memo: 'スーパー',
  });
});

test('LINE記録: 全角・カンマ・円・空白なしを吸収', () => {
  assert.deepEqual(parseMessage('翔　－１，５００円　コーナン'), {
    type: 'record', person: 'sho', amount: -1500, memo: 'コーナン',
  });
  assert.deepEqual(parseMessage('萌＋８００カフェ'), {
    type: 'record', person: 'moe', amount: 800, memo: 'カフェ',
  });
  assert.deepEqual(parseMessage('翔 −1,500円 スーパー'), {
    type: 'record', person: 'sho', amount: -1500, memo: 'スーパー',
  });
  assert.deepEqual(parseMessage('  萌　+2,000 ドラッグストア  '), {
    type: 'record', person: 'moe', amount: 2000, memo: 'ドラッグストア',
  });
});

test('LINE記録: メモなし・長すぎるメモ', () => {
  assert.deepEqual(parseMessage('翔 -500'), { type: 'record', person: 'sho', amount: -500, memo: '' });
  const long = 'あ'.repeat(80);
  assert.equal(parseMessage(`翔 -500 ${long}`).memo.length, 60);
});

test('LINE記録: 関係ない文・符号なし・ゼロは反応しない', () => {
  assert.equal(parseMessage('今日は寒いね'), null);
  assert.equal(parseMessage('翔 1500 コーナン'), null);
  assert.equal(parseMessage('翔 -0 コーナン'), null);
  assert.equal(parseMessage('翔 -12345678'), null);
  assert.equal(parseMessage(''), null);
  assert.equal(parseMessage('コーナン 翔 -1500'), null);
});

test('コマンド: 残高・メニュー', () => {
  for (const text of ['残高', 'いまいくら', '今いくら？', 'お小遣い', 'メニュー', '入力', '残高？', 'お小遣い残高', '翔の残高']) {
    assert.equal(parseMessage(text)?.type, 'balance', text);
  }
  assert.equal(parseMessage('いくらで買ったっけ'), null);
});

test('コマンド: 取り消し', () => {
  for (const text of ['取り消し', '取消', '取り消して', '戻す', 'もどす']) {
    assert.equal(parseMessage(text)?.type, 'undo', text);
  }
});

test('お小遣い枠: 10%・切り捨て・マイナスは0', () => {
  assert.equal(allowanceFor(300000, 50000), 25000);
  assert.equal(allowanceFor(250001, 0), 25000);
  assert.equal(allowanceFor(250019, 0), 25001);
  assert.equal(allowanceFor(10000, 30000), 0);
  assert.equal(allowanceFor(0, 0), 0);
});

test('月の集計: 残り＝枠＋増減', () => {
  const calc = computeMonth({
    salary: 300000,
    fixedCosts: [{ amount: 30000 }, { amount: 20000 }],
    entries: [
      { person: 'sho', amount: -1500 },
      { person: 'sho', amount: 2000 },
      { person: 'moe', amount: -800 },
    ],
  });
  assert.equal(calc.fixedTotal, 50000);
  assert.equal(calc.allowance, 25000);
  assert.equal(calc.salarySet, true);
  assert.equal(calc.people.sho.remaining, 25500);
  assert.equal(calc.people.sho.spent, 1500);
  assert.equal(calc.people.sho.returned, 2000);
  assert.equal(calc.people.sho.count, 2);
  assert.equal(calc.people.moe.remaining, 24200);
});

test('月の集計: 給料未入力でも記録は反映される', () => {
  const calc = computeMonth({ salary: null, fixedCosts: [], entries: [{ person: 'moe', amount: -300 }] });
  assert.equal(calc.salarySet, false);
  assert.equal(calc.people.moe.remaining, -300);
});

test('返信文: 記録', () => {
  assert.equal(
    recordReply({ person: 'sho', amount: -1500, memo: 'コーナン', remaining: 13500, salarySet: true }),
    '翔 残り 13,500円（コーナン -1,500円）',
  );
  assert.equal(
    recordReply({ person: 'moe', amount: 2000, memo: '', remaining: 27000, salarySet: true }),
    '萌 残り 27,000円（+2,000円）',
  );
  assert.equal(
    recordReply({ person: 'sho', amount: -1500, memo: 'コーナン', remaining: -500, salarySet: false }),
    '翔 残り -500円（コーナン -1,500円）※給料未入力',
  );
});

test('返信文: 取り消し', () => {
  const people = { sho: { remaining: 15000 }, moe: { remaining: 8000 } };
  assert.equal(
    undoReply({ entry: { person: 'sho', amount: -1500, memo: 'コーナン' }, people }),
    '取り消しました（翔 -1,500 コーナン）\n翔 残り 15,000円\n萌 残り 8,000円',
  );
});

test('Flexメニュー: 残高2人とWebボタン', () => {
  const people = {
    sho: { name: '翔', allowance: 25000, spent: 1500, returned: 0, net: -1500, remaining: 23500, count: 1 },
    moe: { name: '萌', allowance: 25000, spent: 800, returned: 2000, net: 1200, remaining: 26200, count: 2 },
  };
  const flex = buildBalanceFlex({ ym: '2026-12', people, salarySet: true });
  assert.equal(flex.type, 'flex');
  assert.match(flex.altText, /翔 23,500円/);
  assert.match(flex.altText, /萌 26,200円/);
  const flat = JSON.stringify(flex);
  assert.ok(flat.includes('お小遣い 12月'));
  assert.ok(flat.includes('23,500円'));
  assert.ok(flat.includes('26,200円'));
  assert.ok(flat.includes('https://shodai4.com/kakeibo/'));
  assert.equal(flex.contents.footer.contents[0].action.uri, 'https://shodai4.com/kakeibo/');
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(flat), '絵文字なし');
});

test('Flexメニュー: 給料未入力の案内', () => {
  const people = {
    sho: { name: '翔', allowance: 0, spent: 0, returned: 0, net: 0, remaining: 0, count: 0 },
    moe: { name: '萌', allowance: 0, spent: 0, returned: 0, net: 0, remaining: 0, count: 0 },
  };
  const flex = buildBalanceFlex({ ym: '2026-12', people, salarySet: false });
  assert.ok(JSON.stringify(flex).includes('今月の給料が未入力です'));
});

test('署名検証: 正しい署名だけ通す', async () => {
  const secret = 'test-secret-value';
  const body = JSON.stringify({ events: [{ type: 'message' }] });
  const good = createHmac('sha256', secret).update(body).digest('base64');
  assert.equal(await verifySignature(body, good, secret), true);
  assert.equal(await verifySignature(body + ' ', good, secret), false);
  assert.equal(await verifySignature(body, good, 'other-secret'), false);
  assert.equal(await verifySignature(body, '', secret), false);
  assert.equal(await verifySignature(body, good, ''), false);
});

test('月ユーティリティ', () => {
  assert.equal(prevMonth('2026-01'), '2025-12');
  assert.equal(prevMonth('2026-12'), '2026-11');
  assert.equal(isYm('2026-12'), true);
  assert.equal(isYm('2026-13'), false);
  assert.equal(isYm('2026-1'), false);
  assert.equal(jstToday(Date.UTC(2026, 11, 31, 15, 30)).ym, '2027-01');
  assert.equal(jstToday(Date.UTC(2026, 11, 31, 14, 30)).ym, '2026-12');
  assert.equal(formatYen(-1234567), '-1,234,567');
  assert.equal(normalizeText('１，５００'), '1,500');
});
