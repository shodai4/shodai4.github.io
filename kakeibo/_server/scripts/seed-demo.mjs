// スクリーンショット用のデモデータ投入（撮影後にSQLで全削除する）
// 使い方: KAKEIBO_PIN=... node scripts/seed-demo.mjs
const API = 'https://xxzmrdfroqeflfgszgls.supabase.co/functions/v1/kakeibo';
const PIN = process.env.KAKEIBO_PIN;
let token = '';

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${path} ${res.status} ${JSON.stringify(data)}`);
  return data;
}

const YM = '2026-12';
const PREV = '2026-11';

async function main() {
  token = (await api('/login', { method: 'POST', body: { pin: PIN } })).token;

  await api('/salary', { method: 'POST', body: { ym: PREV, salary: 300000 } });
  for (const [label, amount] of [['通勤交通費', 12000], ['保険料', 8500], ['サブスク', 1200]]) {
    await api('/fixed', { method: 'POST', body: { ym: PREV, label, amount } });
  }
  for (const [person, amount, memo] of [
    ['sho', -2200, '画材'], ['moe', -1500, 'ランチ'], ['moe', -4800, 'コスメ'],
  ]) {
    await api('/entry', { method: 'POST', body: { ym: PREV, person, amount, memo } });
  }

  await api('/salary', { method: 'POST', body: { ym: YM, salary: 320000 } });
  await api('/fixed/copy', { method: 'POST', body: { from: PREV, to: YM } });
  for (const [person, amount, memo] of [
    ['sho', -1500, 'コーナン'],
    ['moe', -800, 'カフェ'],
    ['sho', 2400, 'スーパー'],
    ['moe', -3200, 'ドラッグストア'],
    ['sho', -980, 'ユザワヤ'],
  ]) {
    await api('/entry', { method: 'POST', body: { ym: YM, person, amount, memo } });
  }

  const state = await api(`/state?ym=${YM}`);
  console.log(JSON.stringify({
    ym: YM,
    salary: state.salary,
    fixedTotal: state.calc.fixedTotal,
    allowance: state.calc.allowance,
    sho: state.calc.people.sho,
    moe: state.calc.people.moe,
    entries: state.entries.length,
  }, null, 2));
}

main().catch((error) => { console.error(error); process.exit(1); });
