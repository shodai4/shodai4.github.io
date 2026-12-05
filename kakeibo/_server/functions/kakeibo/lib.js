// お小遣い家計簿 — 共通ロジック（Edge Function とテストで共有）
// 依存なし。Deno / Node の両方で動く純粋関数だけを置く。

export const PEOPLE = { sho: '翔', moe: '萌' };
export const PERSON_KEYS = ['sho', 'moe'];
export const ALLOWANCE_RATE = 0.1;
export const SITE_URL = 'https://shodai4.com/kakeibo/';
export const MAX_AMOUNT = 9999999;

const PERSON_BY_CHAR = { '翔': 'sho', '萌': 'moe' };

/** 全角数字・全角記号・全角スペースなどを半角へ寄せる（表示用メモの破壊を最小限にする） */
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[\u2212\u2013\u2014\u2015]/g, '-') // − – — ―
    .replace(/，/g, ',')
    .trim();
}

const RECORD_RE = /^(翔|萌)\s*([+\-])\s*([0-9][0-9,]*)\s*円?\s*(.*)$/;

/**
 * グループLINEの1メッセージを解釈する。
 * @returns {{type:'record',person:'sho'|'moe',amount:number,memo:string}
 *          |{type:'balance'}|{type:'undo'}|null}
 */
export function parseMessage(rawText) {
  const text = normalizeText(rawText);
  if (!text) return null;

  const record = text.match(RECORD_RE);
  if (record) {
    const person = PERSON_BY_CHAR[record[1]];
    const sign = record[2] === '-' ? -1 : 1;
    const digits = record[3].replace(/,/g, '');
    if (digits.length > 7) return null; // 999万円を超える入力を弾く
    const value = Number(digits);
    if (!Number.isFinite(value) || value > MAX_AMOUNT) return null;
    const amount = sign * value;
    if (amount === 0) return null;
    const memo = record[4].replace(/\s+/g, ' ').trim().slice(0, 60);
    return { type: 'record', person, amount, memo };
  }

  const compact = text.replace(/[\s　]/g, '').replace(/[?？!！。、,.]+$/g, '');
  if (isBalanceCommand(compact)) return { type: 'balance' };
  if (isUndoCommand(compact)) return { type: 'undo' };
  return null;
}

const BALANCE_WORDS = new Set([
  '残高', '残り', 'いまいくら', '今いくら', 'いくら', 'お小遣い', 'おこづかい',
  'メニュー', 'めにゅー', '入力', '記録', '家計簿', 'かこけい', '確認', 'ヘルプ',
]);
const UNDO_WORDS = new Set([
  '取り消し', '取消', 'とりけし', '取り消して', 'とりけして', '戻す', 'もどす', 'undo',
]);

export function isBalanceCommand(compact) {
  if (BALANCE_WORDS.has(compact)) return true;
  // 「お小遣い残高」「お小遣いメニュー」のような複合語だけを許可する
  if (/^(お小遣い|おこづかい)(の)?(残高|メニュー|確認|一覧)$/.test(compact)) return true;
  if (/^(翔|萌)(の)?(残高|残り)$/.test(compact)) return true;
  return false;
}

export function isUndoCommand(compact) {
  return UNDO_WORDS.has(compact);
}

/** (給料 − 諸経費) × 10%（整数円・切り捨て・マイナスは0） */
export function allowanceFor(salary, fixedTotal, rate = ALLOWANCE_RATE) {
  const base = (Number(salary) || 0) - (Number(fixedTotal) || 0);
  const value = Math.floor(base * rate + 1e-9);
  return value > 0 ? value : 0;
}

/**
 * 1か月分の残高を計算する。
 * @param {{salary:number|null, fixedCosts:{amount:number}[], entries:{person:string,amount:number}[]}} input
 */
export function computeMonth(input, rate = ALLOWANCE_RATE) {
  const salary = input.salary == null ? null : Number(input.salary);
  const fixedCosts = Array.isArray(input.fixedCosts) ? input.fixedCosts : [];
  const entries = Array.isArray(input.entries) ? input.entries : [];
  const fixedTotal = fixedCosts.reduce((sum, c) => sum + Math.max(0, Math.trunc(Number(c.amount) || 0)), 0);
  const allowance = allowanceFor(salary ?? 0, fixedTotal, rate);

  const people = {};
  for (const key of PERSON_KEYS) {
    const own = entries.filter((e) => e.person === key);
    const spent = own.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0);
    const returned = own.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
    const net = own.reduce((s, e) => s + e.amount, 0);
    people[key] = {
      name: PEOPLE[key],
      allowance,
      spent,
      returned,
      net,
      remaining: allowance + net,
      count: own.length,
    };
  }

  return { salary, fixedTotal, allowance, salarySet: salary != null && salary > 0, people };
}

export function formatYen(value) {
  const n = Math.trunc(Number(value) || 0);
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(n).toLocaleString('en-US');
}

function memoSuffix(amount, memo) {
  const sign = amount < 0 ? '-' : '+';
  const head = `${sign}${formatYen(Math.abs(amount))}円`;
  return memo ? `（${memo} ${head}）` : `（${head}）`;
}

/** 記録できたときの返信文（例: 翔 残り 13,500円（コーナン -1,500円）） */
export function recordReply({ person, amount, memo, remaining, salarySet }) {
  const name = PEOPLE[person] ?? person;
  const note = salarySet ? '' : '※給料未入力';
  return `${name} 残り ${formatYen(remaining)}円${memoSuffix(amount, memo)}${note}`;
}

/** 取り消したときの返信文 */
export function undoReply({ entry, people }) {
  const name = PEOPLE[entry.person] ?? entry.person;
  const sign = entry.amount < 0 ? '-' : '+';
  const head = `${name} ${sign}${formatYen(Math.abs(entry.amount))}${entry.memo ? ' ' + entry.memo : ''}`;
  const lines = [`取り消しました（${head}）`];
  for (const key of PERSON_KEYS) {
    lines.push(`${PEOPLE[key]} 残り ${formatYen(people[key].remaining)}円`);
  }
  return lines.join('\n');
}

export function monthLabel(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return String(ym || '');
  return `${Number(m[2])}月`;
}

/** 残高照会・メニューの Flex メッセージ */
export function buildBalanceFlex({ ym, people, salarySet, url = SITE_URL }) {
  const rows = PERSON_KEYS.map((key) => {
    const p = people[key];
    const sub = salarySet
      ? `枠 ${formatYen(p.allowance)}円 ・ 使用 ${formatYen(p.spent)}円`
      : '今月の給料が未入力です';
    return {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      margin: key === 'sho' ? 'none' : 'lg',
      contents: [
        {
          type: 'box',
          layout: 'horizontal',
          contents: [
            { type: 'text', text: p.name, size: 'sm', color: '#6b6b66', flex: 0 },
            { type: 'text', text: `${p.count}件`, size: 'xxs', color: '#9a9a94', flex: 1, align: 'end', gravity: 'bottom' },
          ],
        },
        { type: 'text', text: `${formatYen(p.remaining)}円`, size: 'xxl', weight: 'bold', color: '#1c1c1a' },
        { type: 'text', text: sub, size: 'xs', color: '#6b6b66', wrap: true },
      ],
    };
  });

  return {
    type: 'flex',
    altText: `翔 ${formatYen(people.sho.remaining)}円／萌 ${formatYen(people.moe.remaining)}円`,
    contents: {
      type: 'bubble',
      header: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        backgroundColor: '#f6f4ef',
        contents: [
          { type: 'text', text: `お小遣い ${monthLabel(ym)}`, size: 'sm', color: '#6b6b66' },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        contents: rows,
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#2f4a6d',
            height: 'md',
            action: { type: 'uri', label: 'Web画面を開く', uri: url },
          },
        ],
      },
      styles: { body: { backgroundColor: '#ffffff' } },
    },
  };
}

/** X-Line-Signature の検証（HMAC-SHA256 / base64） */
export async function verifySignature(body, signature, secret) {
  if (!secret || !signature) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const expected = base64FromBytes(new Uint8Array(mac));
  return timingSafeEqual(expected, String(signature).trim());
}

function base64FromBytes(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** JST の YYYY-MM / YYYY-MM-DD */
export function jstToday(now = Date.now()) {
  const d = new Date(now + 9 * 3600 * 1000);
  const iso = d.toISOString();
  return { ym: iso.slice(0, 7), date: iso.slice(0, 10) };
}

export function prevMonth(ym) {
  const m = String(ym).match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  let y = Number(m[1]);
  let mo = Number(m[2]) - 1;
  if (mo === 0) { mo = 12; y -= 1; }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

export function isYm(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ''));
}
