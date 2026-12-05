// Web API のE2E確認（実デプロイ済みのEdge Functionに対して実行）
// 使い方: KAKEIBO_PIN=123456 node scripts/e2e-api.mjs
const API = 'https://xxzmrdfroqeflfgszgls.supabase.co/functions/v1/kakeibo';
const PIN = process.env.KAKEIBO_PIN;
const YM = process.env.KAKEIBO_YM || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);

let passed = 0;
const failures = [];
function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failures.push(`${name} ${detail}`);
    console.log(`FAIL ${name} ${detail}`);
  }
}

let token = '';
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

const created = { entries: [], fixed: [] };

async function main() {
  if (!PIN) throw new Error('KAKEIBO_PIN を渡してください');

  const health = await api('/health');
  check('health 200', health.status === 200 && health.data.ok === true);
  check('LINE未設定の明示', health.data.line === 'unconfigured', JSON.stringify(health.data.line));

  const badLogin = await api('/login', { method: 'POST', body: { pin: '0000' } });
  check('違うPINは401', badLogin.status === 401, String(badLogin.status));

  const login = await api('/login', { method: 'POST', body: { pin: PIN } });
  check('PINログイン成功', login.status === 200 && typeof login.data.token === 'string');
  token = login.data.token;

  token = '';
  const unauthorized = await api('/state');
  check('トークンなしは401', unauthorized.status === 401, String(unauthorized.data?.error));
  token = login.data.token;

  const state0 = await api(`/state?ym=${YM}`);
  check('state 200', state0.status === 200, String(state0.status));
  check('月一覧に今月が入る', Array.isArray(state0.data.months) && state0.data.months.includes(YM));

  const salaryRes = await api('/salary', { method: 'POST', body: { ym: YM, salary: 300000 } });
  check('給料保存', salaryRes.status === 200 && salaryRes.data.salary === 300000);

  const prevYm = (() => {
    const [y, m] = YM.split('-').map(Number);
    const idx = y * 12 + (m - 1) - 1;
    return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
  })();

  const copyEmpty = await api('/fixed/copy', { method: 'POST', body: { from: prevYm, to: YM } });
  check('前月データなしの引き継ぎは400', copyEmpty.status === 400, String(copyEmpty.status));

  await api('/salary', { method: 'POST', body: { ym: prevYm, salary: 280000 } });
  const prevFixed = await api('/fixed', { method: 'POST', body: { ym: prevYm, label: '通勤交通費', amount: 12000 } });
  check('前月の諸経費 追加', prevFixed.status === 200);
  const prevFixed2 = await api('/fixed', { method: 'POST', body: { ym: prevYm, label: '保険', amount: 8000 } });
  check('前月の諸経費 追加2', prevFixed2.status === 200);
  // 前月分のIDはstateから拾って後で掃除する
  for (const f of prevFixed2.data.fixedCosts || []) created.fixed.push(f.id);

  const copy = await api('/fixed/copy', { method: 'POST', body: { from: prevYm, to: YM } });
  check('先月から引き継ぎ', copy.status === 200 && copy.data.added === 2, JSON.stringify({ added: copy.data?.added }));
  check('引き継ぎ後の諸経費合計', copy.data.calc.fixedTotal === 20000, String(copy.data.calc.fixedTotal));
  check('お小遣い枠 = (300000-20000)*10%', copy.data.calc.allowance === 28000, String(copy.data.calc.allowance));

  const copyAgain = await api('/fixed/copy', { method: 'POST', body: { from: prevYm, to: YM } });
  check('同じ引き継ぎは重複しない', copyAgain.status === 200 && copyAgain.data.added === 0, JSON.stringify({ added: copyAgain.data?.added }));

  for (const f of copyAgain.data.fixedCosts || []) created.fixed.push(f.id);

  const addEntry = await api('/entry', { method: 'POST', body: { ym: YM, person: 'sho', amount: -1500, memo: 'コーナン' } });
  check('記録 追加（−1,500）', addEntry.status === 200 && addEntry.data.calc.people.sho.remaining === 26500,
    JSON.stringify(addEntry.data?.calc?.people?.sho?.remaining));
  const entryId = addEntry.data.entries[0].id;
  created.entries.push(entryId);

  const addPlus = await api('/entry', { method: 'POST', body: { ym: YM, person: 'moe', amount: 2000, memo: 'スーパー' } });
  check('記録 追加（＋2,000）', addPlus.status === 200 && addPlus.data.calc.people.moe.remaining === 30000,
    JSON.stringify(addPlus.data?.calc?.people?.moe?.remaining));
  created.entries.push(addPlus.data.entries.find((e) => e.person === 'moe').id);

  const patched = await api(`/entry/${entryId}`, { method: 'PATCH', body: { ym: YM, amount: -2000, memo: 'コーナン（修正）' } });
  check('記録 修正', patched.status === 200 && patched.data.calc.people.sho.remaining === 26000,
    JSON.stringify(patched.data?.calc?.people?.sho?.remaining));

  const deleted = await api(`/entry/${entryId}?ym=${YM}`, { method: 'DELETE' });
  check('記録 削除', deleted.status === 200 && deleted.data.calc.people.sho.remaining === 28000,
    JSON.stringify(deleted.data?.calc?.people?.sho?.remaining));

  const badEntry = await api('/entry', { method: 'POST', body: { ym: YM, person: 'sho', amount: 0, memo: '' } });
  check('0円の記録は400', badEntry.status === 400, String(badEntry.status));

  const changePin = await api('/pin', { method: 'POST', body: { newPin: '999999' } });
  check('PIN変更（テスト用に一時変更）', changePin.status === 200 && typeof changePin.data.token === 'string');
  token = changePin.data.token;
  const backPin = await api('/pin', { method: 'POST', body: { newPin: PIN } });
  check('PINを元に戻す', backPin.status === 200 && typeof backPin.data.token === 'string');
  token = backPin.data.token;

  const logout = await api('/logout', { method: 'POST' });
  check('ログアウト', logout.status === 200);
  token = '';
  const afterLogout = await api('/state');
  check('ログアウト後は401', afterLogout.status === 401);

  console.log(`\n${passed} passed / ${failures.length} failed`);
  if (failures.length) {
    console.log('FAILURES:\n' + failures.join('\n'));
    process.exitCode = 1;
  }
  console.log('CLEANUP_JSON=' + JSON.stringify({ YM, prevYm, ...created }));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
