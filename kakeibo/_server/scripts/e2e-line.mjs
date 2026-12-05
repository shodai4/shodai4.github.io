// LINE Webhook のE2E確認（デプロイ済みEdge Functionに対して、テスト用シークレットで署名して送る）
// 使い方: KAKEIBO_PIN=... KAKEIBO_LINE_TEST_SECRET=... node scripts/e2e-line.mjs
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';

const API = 'https://xxzmrdfroqeflfgszgls.supabase.co/functions/v1/kakeibo';
const PIN = process.env.KAKEIBO_PIN;
const SECRET = process.env.KAKEIBO_LINE_TEST_SECRET
  || readFileSync('/workspace/.secrets/.line_test_secret', 'utf8').trim();

let passed = 0;
const failures = [];
function check(name, condition, detail = '') {
  if (condition) { passed += 1; console.log(`PASS ${name}`); }
  else { failures.push(`${name} ${detail}`); console.log(`FAIL ${name} ${detail}`); }
}

let token = '';
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

let seq = 0;
function event(text, extra = {}) {
  seq += 1;
  return {
    type: 'message',
    replyToken: `test-reply-${Date.now()}-${seq}`,
    message: { type: 'text', id: `msg-${seq}`, text },
    timestamp: Date.now(),
    source: { type: 'group', groupId: 'Ctestgroup', userId: 'Utestuser' },
    mode: 'active',
    webhookEventId: `evt-${seq}`,
    deliveryContext: { isRedelivery: false },
    ...extra,
  };
}

async function sendLine(text, { signature } = {}) {
  const body = JSON.stringify({ destination: 'Utest', events: [event(text)] });
  const sig = signature ?? createHmac('sha256', SECRET).update(body).digest('base64');
  const res = await fetch(`${API}/line`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Line-Signature': sig },
    body,
  });
  const raw = await res.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  return { status: res.status, data };
}

async function main() {
  const login = await api('/login', { method: 'POST', body: { pin: PIN } });
  token = login.data.token;
  check('ログイン', login.status === 200);

  const ym = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
  await api('/salary', { method: 'POST', body: { ym, salary: 300000 } });
  const fixed = await api('/fixed', { method: 'POST', body: { ym, label: '通勤交通費', amount: 20000 } });
  check('テスト用の給料・諸経費', fixed.data.calc.allowance === 28000, String(fixed.data?.calc?.allowance));

  const before = await api(`/state?ym=${ym}`);
  const baseSho = before.data.calc.people.sho.remaining;
  const baseMoe = before.data.calc.people.moe.remaining;
  check('開始時の残高', baseSho === 28000 && baseMoe === 28000);

  const r1 = await sendLine('翔 -1500 コーナン');
  check('記録メッセージ受信 200', r1.status === 200 && r1.data.processed === 1, JSON.stringify(r1));
  const s1 = await api(`/state?ym=${ym}`);
  check('翔 −1,500 が反映', s1.data.calc.people.sho.remaining === baseSho - 1500, String(s1.data.calc.people.sho.remaining));
  check('LINE由来で記録される', s1.data.entries.some((e) => e.source === 'line' && e.amount === -1500 && e.memo === 'コーナン'));

  const r2 = await sendLine('残高');
  check('残高コマンド 200', r2.status === 200);
  const s2 = await api(`/state?ym=${ym}`);
  check('残高コマンドでは記録が増えない', s2.data.entries.length === s1.data.entries.length);

  const r3 = await sendLine('今日はいい天気だね');
  check('雑談も200（返信しない）', r3.status === 200);
  const s3 = await api(`/state?ym=${ym}`);
  check('雑談では記録が増えない', s3.data.entries.length === s2.data.entries.length);

  const r4 = await sendLine('萌　＋１，２００円　ドラッグストア');
  check('全角の記録 200', r4.status === 200);
  const s4 = await api(`/state?ym=${ym}`);
  check('萌 ＋1,200 が反映', s4.data.calc.people.moe.remaining === baseMoe + 1200, String(s4.data.calc.people.moe.remaining));

  const r5 = await sendLine('取り消し');
  check('取り消し 200', r5.status === 200);
  const s5 = await api(`/state?ym=${ym}`);
  check('直前の1件（萌）が消える', s5.data.calc.people.moe.remaining === baseMoe, String(s5.data.calc.people.moe.remaining));
  check('翔の記録は残る', s5.data.calc.people.sho.remaining === baseSho - 1500);

  const bad = await sendLine('翔 -100', { signature: 'invalid-signature' });
  check('署名が違うと401', bad.status === 401, String(bad.status));

  const badJson = await fetch(`${API}/line`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Line-Signature': createHmac('sha256', SECRET).update('{oops').digest('base64') },
    body: '{oops',
  });
  check('壊れたJSONは400', badJson.status === 400, String(badJson.status));

  console.log(`\n${passed} passed / ${failures.length} failed`);
  if (failures.length) {
    console.log('FAILURES:\n' + failures.join('\n'));
    process.exitCode = 1;
  }
  console.log('YM=' + ym);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
