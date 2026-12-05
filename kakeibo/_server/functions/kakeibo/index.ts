// お小遣い家計簿 — Supabase Edge Function
// 役割:
//   1) Web画面用API（PINログイン／給料・諸経費・記録のCRUD／月別集計）
//   2) LINE Messaging API Webhook（署名検証・記録・残高・取り消し・Flexメニュー）
// 依存はSupabaseのREST APIのみ（npm importなし）。テーブルは kakeibo_ プレフィックス。

import {
  PEOPLE,
  PERSON_KEYS,
  SITE_URL,
  computeMonth,
  buildBalanceFlex,
  formatYen,
  isYm,
  jstToday,
  prevMonth,
  parseMessage,
  recordReply,
  undoReply,
  verifySignature,
} from './lib.js';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const LINE_SECRET = Deno.env.get('KAKEIBO_LINE_CHANNEL_SECRET') ?? '';
const LINE_TOKEN = Deno.env.get('KAKEIBO_LINE_ACCESS_TOKEN') ?? '';
const SITE = Deno.env.get('KAKEIBO_SITE_URL') ?? SITE_URL;
const RATE = Number(Deno.env.get('KAKEIBO_ALLOWANCE_RATE') ?? '0.1') || 0.1;

const ALLOWED_ORIGINS = new Set([
  'https://shodai4.com',
  'https://www.shodai4.com',
  'https://shodai4.github.io',
  'http://localhost:8000',
  'http://localhost:8080',
  'http://127.0.0.1:8000',
]);

function corsHeaders(origin: string | null): Record<string, string> {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://shodai4.com';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type, x-client-info, apikey',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(origin),
    },
  });
}

// ---------------------------------------------------------------- Supabase REST

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
  };
  if (init.headers) Object.assign(headers, init.headers as Record<string, string>);
  return await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers });
}

async function restJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await rest(path, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`supabase ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const res = await rest(`rpc/${name}`, { method: 'POST', body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) throw new Error(`rpc ${name} ${res.status}: ${text.slice(0, 300)}`);
  return (text ? JSON.parse(text) : null) as T;
}

// ---------------------------------------------------------------- データ読み書き

type Entry = {
  id: number;
  ym: string;
  person: 'sho' | 'moe';
  amount: number;
  memo: string;
  source: 'line' | 'web';
  entry_date: string;
  created_at: string;
};

type FixedCost = { id: string; ym: string; label: string; amount: number; sort: number };

async function ensureMonth(ym: string) {
  await rest('kakeibo_months?on_conflict=ym', {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ ym, salary: 0 }),
  });
}

async function loadMonth(ym: string) {
  const [months, fixed, entries] = await Promise.all([
    restJson<any[]>(`kakeibo_months?ym=eq.${ym}&select=*`),
    restJson<FixedCost[]>(`kakeibo_fixed_costs?ym=eq.${ym}&select=*&order=sort.asc,created_at.asc`),
    restJson<Entry[]>(`kakeibo_entries?ym=eq.${ym}&deleted_at=is.null&select=*&order=created_at.desc,id.desc`),
  ]);
  const salary = months?.[0]?.salary ?? null;
  const calc = computeMonth({ salary, fixedCosts: fixed ?? [], entries: entries ?? [] }, RATE);
  return { ym, salary, fixedCosts: fixed ?? [], entries: entries ?? [], calc };
}

async function monthList(): Promise<string[]> {
  const [months, entries] = await Promise.all([
    restJson<{ ym: string }[]>('kakeibo_months?select=ym'),
    restJson<{ ym: string }[]>('kakeibo_entries?deleted_at=is.null&select=ym'),
  ]);
  const set = new Set<string>();
  for (const m of months ?? []) set.add(m.ym);
  for (const e of entries ?? []) set.add(e.ym);
  set.add(jstToday().ym);
  return [...set].sort().reverse();
}

function validateEntry(input: any): { person: 'sho' | 'moe'; amount: number; memo: string } {
  const person = input?.person;
  if (!PERSON_KEYS.includes(person)) throw new HttpError(400, 'person は sho / moe');
  const raw = Math.trunc(Number(input?.amount));
  if (!Number.isFinite(raw) || raw === 0) throw new HttpError(400, '金額を入れてください');
  if (Math.abs(raw) > 9999999) throw new HttpError(400, '金額が大きすぎます');
  const memo = String(input?.memo ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { person, amount: raw, memo };
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------- 認証

async function authToken(req: Request): Promise<string> {
  const header = req.headers.get('Authorization') ?? '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : '';
}

async function requireSession(req: Request): Promise<string> {
  const token = await authToken(req);
  if (!token) throw new HttpError(401, 'ログインしてください');
  const ok = await rpc<boolean>('kakeibo_session_ok', { p_token: token });
  if (!ok) throw new HttpError(401, 'ログインの有効期限が切れました');
  return token;
}

// ---------------------------------------------------------------- LINE

async function lineReply(replyToken: string, messages: unknown[]) {
  console.log('LINE reply', JSON.stringify(messages).slice(0, 600));
  if (!LINE_TOKEN) {
    console.log('LINE access token 未設定のため返信をスキップ', replyToken);
    return;
  }
  const res = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${LINE_TOKEN}`,
    },
    body: JSON.stringify({ replyToken, messages }),
  });
  if (!res.ok) {
    console.error('LINE reply failed', res.status, (await res.text()).slice(0, 300));
  }
}

async function latestEntry(): Promise<Entry | null> {
  const rows = await restJson<Entry[]>(
    'kakeibo_entries?deleted_at=is.null&select=*&order=created_at.desc,id.desc&limit=1',
  );
  return rows?.[0] ?? null;
}

async function handleLineEvent(ev: any) {
  if (ev?.type !== 'message' || ev?.message?.type !== 'text') return;
  const replyToken = ev.replyToken;
  if (!replyToken) return;

  const text = String(ev.message.text ?? '');
  const parsed = parseMessage(text);

  if (!parsed) return; // 関係ない雑談には一切返信しない

  if (parsed.type === 'record') {
    const { ym, date } = jstToday();
    await ensureMonth(ym);
    const inserted = await restJson<Entry[]>('kakeibo_entries', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        ym,
        person: parsed.person,
        amount: parsed.amount,
        memo: parsed.memo,
        source: 'line',
        entry_date: date,
      }),
    });
    const state = await loadMonth(ym);
    const remaining = state.calc.people[parsed.person].remaining;
    const reply = recordReply({
      person: parsed.person,
      amount: parsed.amount,
      memo: parsed.memo,
      remaining,
      salarySet: state.calc.salarySet,
    });
    console.log('record', parsed.person, parsed.amount, inserted?.[0]?.id ?? null);
    await lineReply(replyToken, [{ type: 'text', text: reply }]);
    return;
  }

  if (parsed.type === 'undo') {
    const entry = await latestEntry();
    if (!entry) {
      await lineReply(replyToken, [{ type: 'text', text: '取り消せる記録がありません' }]);
      return;
    }
    await rest(`kakeibo_entries?id=eq.${entry.id}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ deleted_at: new Date().toISOString() }),
    });
    const state = await loadMonth(entry.ym);
    const reply = undoReply({ entry, people: state.calc.people });
    await lineReply(replyToken, [{ type: 'text', text: reply }]);
    return;
  }

  if (parsed.type === 'balance') {
    const { ym } = jstToday();
    const state = await loadMonth(ym);
    const flex = buildBalanceFlex({
      ym,
      people: state.calc.people,
      salarySet: state.calc.salarySet,
      url: SITE,
    });
    await lineReply(replyToken, [flex]);
  }
}

async function handleLine(req: Request, bodyText: string, origin: string | null) {
  if (!LINE_SECRET) {
    return json({ ok: true, line: 'unconfigured', hint: 'KAKEIBO_LINE_CHANNEL_SECRET を設定してください' }, 200, origin);
  }
  const signature = req.headers.get('X-Line-Signature') ?? '';
  const valid = await verifySignature(bodyText, signature, LINE_SECRET);
  if (!valid) return json({ error: 'bad_signature' }, 401, origin);

  let body: any;
  try {
    body = JSON.parse(bodyText);
  } catch {
    return json({ error: 'bad_json' }, 400, origin);
  }

  const events = Array.isArray(body?.events) ? body.events : [];
  for (const ev of events) {
    try {
      await handleLineEvent(ev);
    } catch (error) {
      console.error('event failed', (error as Error).message);
    }
  }
  return json({ ok: true, processed: events.length }, 200, origin);
}

// ---------------------------------------------------------------- ルーティング

function parseBody(text: string): any {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'JSONが不正です');
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  const url = new URL(req.url);
  // /functions/v1/kakeibo/api/... の「/kakeibo」以降をルートとして扱う
  const path = url.pathname.replace(/^.*\/kakeibo/, '') || '/';
  const method = req.method;

  try {
    if (path === '/' || path === '/health') {
      return json({
        ok: true,
        name: 'kakeibo',
        time: new Date().toISOString(),
        line: LINE_SECRET ? 'configured' : 'unconfigured',
        reply: LINE_TOKEN ? 'configured' : 'unconfigured',
      }, 200, origin);
    }

    if (path === '/line' && method === 'POST') {
      const bodyText = await req.text();
      return await handleLine(req, bodyText, origin);
    }

    if (path === '/login' && method === 'POST') {
      const body = parseBody(await req.text());
      const pin = String(body.pin ?? '').trim();
      if (!/^[0-9]{4,12}$/.test(pin)) return json({ error: 'PINは4〜12桁の数字です' }, 400, origin);
      const result = await rpc<any>('kakeibo_login', { p_pin: pin });
      if (result?.error === 'invalid') return json({ error: 'PINが違います' }, 401, origin);
      if (result?.error === 'locked') {
        return json({ error: 'しばらく待ってから、もう一度お試しください' }, 429, origin);
      }
      if (result?.error) return json({ error: result.error }, 500, origin);
      return json({ token: result.token, expires_at: result.expires_at }, 200, origin);
    }

    if (path === '/logout' && method === 'POST') {
      const token = await authToken(req);
      if (token) await rpc('kakeibo_logout', { p_token: token });
      return json({ ok: true }, 200, origin);
    }

    if (path === '/pin' && method === 'POST') {
      const token = await requireSession(req);
      const body = parseBody(await req.text());
      const next = String(body.newPin ?? '').trim();
      if (!/^[0-9]{4,12}$/.test(next)) return json({ error: 'PINは4〜12桁の数字です' }, 400, origin);
      const ok = await rpc<boolean>('kakeibo_change_pin', { p_token: token, p_new_pin: next });
      if (!ok) return json({ error: 'PINを変更できませんでした' }, 401, origin);
      const login = await rpc<any>('kakeibo_login', { p_pin: next });
      return json({ ok: true, token: login?.token ?? null }, 200, origin);
    }

    // ここから下はログイン必須
    await requireSession(req);

    if (path === '/state' && method === 'GET') {
      const ym = isYm(url.searchParams.get('ym')) ? String(url.searchParams.get('ym')) : jstToday().ym;
      const [state, months] = await Promise.all([loadMonth(ym), monthList()]);
      return json({ ...state, months, people: PEOPLE, site: SITE }, 200, origin);
    }

    if (path === '/salary' && method === 'POST') {
      const body = parseBody(await req.text());
      const ym = isYm(body.ym) ? body.ym : jstToday().ym;
      const salary = Math.trunc(Number(body.salary));
      if (!Number.isFinite(salary) || salary < 0 || salary > 99999999) {
        return json({ error: '給料の金額が不正です' }, 400, origin);
      }
      await ensureMonth(ym);
      await rest(`kakeibo_months?ym=eq.${ym}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ salary, updated_at: new Date().toISOString() }),
      });
      return json(await loadMonth(ym), 200, origin);
    }

    if (path === '/fixed' && method === 'POST') {
      const body = parseBody(await req.text());
      const ym = isYm(body.ym) ? body.ym : jstToday().ym;
      const label = String(body.label ?? '').trim().slice(0, 40);
      const amount = Math.trunc(Number(body.amount));
      if (!label) return json({ error: '項目名を入れてください' }, 400, origin);
      if (!Number.isFinite(amount) || amount < 0 || amount > 99999999) {
        return json({ error: '金額が不正です' }, 400, origin);
      }
      await ensureMonth(ym);
      await restJson('kakeibo_fixed_costs', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ ym, label, amount }),
      });
      return json(await loadMonth(ym), 200, origin);
    }

    const fixedId = path.match(/^\/fixed\/([0-9a-fA-F-]{36})$/);
    if (fixedId && method === 'PATCH') {
      const body = parseBody(await req.text());
      const patch: Record<string, unknown> = {};
      if (body.label != null) {
        const label = String(body.label).trim().slice(0, 40);
        if (!label) return json({ error: '項目名を入れてください' }, 400, origin);
        patch.label = label;
      }
      if (body.amount != null) {
        const amount = Math.trunc(Number(body.amount));
        if (!Number.isFinite(amount) || amount < 0 || amount > 99999999) {
          return json({ error: '金額が不正です' }, 400, origin);
        }
        patch.amount = amount;
      }
      await rest(`kakeibo_fixed_costs?id=eq.${fixedId[1]}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      const ym = isYm(body.ym) ? body.ym : jstToday().ym;
      return json(await loadMonth(ym), 200, origin);
    }
    if (fixedId && method === 'DELETE') {
      await rest(`kakeibo_fixed_costs?id=eq.${fixedId[1]}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      const ym = isYm(url.searchParams.get('ym')) ? String(url.searchParams.get('ym')) : jstToday().ym;
      return json(await loadMonth(ym), 200, origin);
    }

    if (path === '/fixed/copy' && method === 'POST') {
      const body = parseBody(await req.text());
      const to = isYm(body.to) ? body.to : jstToday().ym;
      const from = isYm(body.from) ? body.from : prevMonth(to);
      const [source, target] = await Promise.all([
        restJson<FixedCost[]>(`kakeibo_fixed_costs?ym=eq.${from}&select=*&order=sort.asc,created_at.asc`),
        restJson<FixedCost[]>(`kakeibo_fixed_costs?ym=eq.${to}&select=*`),
      ]);
      if (!source?.length) return json({ error: `${from} の諸経費がありません`, added: 0 }, 400, origin);
      const existing = new Set((target ?? []).map((t) => t.label));
      const rows = source.filter((s) => !existing.has(s.label));
      if (rows.length) {
        await ensureMonth(to);
        await restJson('kakeibo_fixed_costs', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(rows.map((s) => ({ ym: to, label: s.label, amount: s.amount, sort: s.sort }))),
        });
      }
      return json({ ...(await loadMonth(to)), added: rows.length, skipped: source.length - rows.length }, 200, origin);
    }

    if (path === '/entry' && method === 'POST') {
      const body = parseBody(await req.text());
      const ym = isYm(body.ym) ? body.ym : jstToday().ym;
      const { person, amount, memo } = validateEntry(body);
      await ensureMonth(ym);
      const entryDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date ?? '')) ? body.date : jstToday().date;
      await restJson('kakeibo_entries', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ ym, person, amount, memo, source: 'web', entry_date: entryDate }),
      });
      return json(await loadMonth(ym), 200, origin);
    }

    const entryId = path.match(/^\/entry\/(\d+)$/);
    if (entryId && method === 'PATCH') {
      const body = parseBody(await req.text());
      const patch: Record<string, unknown> = {};
      if (body.person != null) {
        if (!PERSON_KEYS.includes(body.person)) return json({ error: 'person が不正です' }, 400, origin);
        patch.person = body.person;
      }
      if (body.amount != null) {
        const amount = Math.trunc(Number(body.amount));
        if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 9999999) {
          return json({ error: '金額が不正です' }, 400, origin);
        }
        patch.amount = amount;
      }
      if (body.memo != null) patch.memo = String(body.memo).replace(/\s+/g, ' ').trim().slice(0, 60);
      patch.updated_at = new Date().toISOString();
      await rest(`kakeibo_entries?id=eq.${entryId[1]}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      const ym = isYm(body.ym) ? body.ym : jstToday().ym;
      return json(await loadMonth(ym), 200, origin);
    }
    if (entryId && method === 'DELETE') {
      const ym = isYm(url.searchParams.get('ym')) ? String(url.searchParams.get('ym')) : jstToday().ym;
      await rest(`kakeibo_entries?id=eq.${entryId[1]}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ deleted_at: new Date().toISOString() }),
      });
      return json(await loadMonth(ym), 200, origin);
    }

    return json({ error: 'not_found' }, 404, origin);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status, origin);
    console.error('unhandled', (error as Error).stack ?? String(error));
    return json({ error: 'server_error' }, 500, origin);
  }
});
