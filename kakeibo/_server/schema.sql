-- お小遣い家計簿 — スキーマ（kakeibo_ プレフィックスで既存データと分離）
-- Supabase プロジェクト xxzmrdfroqeflfgszgls の public スキーマに適用する。
-- 既存テーブル（territory_* / date_plans / products / pro_access_codes）には触れない。

create extension if not exists pgcrypto;

-- 設定（PINハッシュなど）。1行だけ。
create table if not exists public.kakeibo_config (
  id smallint primary key default 1 check (id = 1),
  pin_hash text not null,
  allowance_rate numeric(5,4) not null default 0.1000,
  updated_at timestamptz not null default now()
);

-- 月ごとの給料
create table if not exists public.kakeibo_months (
  ym text primary key check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  salary integer not null default 0 check (salary >= 0),
  updated_at timestamptz not null default now()
);

-- 月ごとの諸経費（固定費）
create table if not exists public.kakeibo_fixed_costs (
  id uuid primary key default gen_random_uuid(),
  ym text not null check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  label text not null check (char_length(label) between 1 and 40),
  amount integer not null check (amount >= 0 and amount <= 99999999),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists kakeibo_fixed_costs_ym_idx on public.kakeibo_fixed_costs (ym, sort, created_at);

-- お小遣いの増減記録（amount は符号付き: マイナス＝残高から引く）
create table if not exists public.kakeibo_entries (
  id bigserial primary key,
  ym text not null check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  person text not null check (person in ('sho', 'moe')),
  amount integer not null check (amount <> 0 and abs(amount) <= 9999999),
  memo text not null default '' check (char_length(memo) <= 80),
  source text not null default 'web' check (source in ('line', 'web')),
  entry_date date not null default current_date,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists kakeibo_entries_ym_idx on public.kakeibo_entries (ym, created_at desc);
create index if not exists kakeibo_entries_live_idx on public.kakeibo_entries (created_at desc) where deleted_at is null;

-- Web画面のセッション（トークンはSHA-256で保存）
create table if not exists public.kakeibo_sessions (
  token_hash text primary key,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- PINの失敗履歴（総当たり対策）
create table if not exists public.kakeibo_auth_failures (
  id bigserial primary key,
  at timestamptz not null default now()
);

-- RLS: 有効化してポリシーを作らない＝anon/authenticated からは一切読めない（service_roleだけが触る）
alter table public.kakeibo_config enable row level security;
alter table public.kakeibo_months enable row level security;
alter table public.kakeibo_fixed_costs enable row level security;
alter table public.kakeibo_entries enable row level security;
alter table public.kakeibo_sessions enable row level security;
alter table public.kakeibo_auth_failures enable row level security;

revoke all on public.kakeibo_config from anon, authenticated;
revoke all on public.kakeibo_months from anon, authenticated;
revoke all on public.kakeibo_fixed_costs from anon, authenticated;
revoke all on public.kakeibo_entries from anon, authenticated;
revoke all on public.kakeibo_sessions from anon, authenticated;
revoke all on public.kakeibo_auth_failures from anon, authenticated;

grant all on public.kakeibo_config to service_role;
grant all on public.kakeibo_months to service_role;
grant all on public.kakeibo_fixed_costs to service_role;
grant all on public.kakeibo_entries to service_role;
grant all on public.kakeibo_sessions to service_role;
grant all on public.kakeibo_auth_failures to service_role;
grant usage, select on sequence public.kakeibo_entries_id_seq to service_role;
grant usage, select on sequence public.kakeibo_auth_failures_id_seq to service_role;

-- 初期PIN設定／PIN再設定（運営用。service_role からのみ）
create or replace function public.kakeibo_admin_set_pin(p_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_pin !~ '^[0-9]{4,12}$' then
    raise exception 'PIN must be 4-12 digits';
  end if;
  insert into public.kakeibo_config (id, pin_hash, updated_at)
  values (1, crypt(p_pin, gen_salt('bf', 10)), now())
  on conflict (id) do update set pin_hash = excluded.pin_hash, updated_at = now();
  -- PINを変えたら既存セッションは全部切る
  delete from public.kakeibo_sessions where token_hash is not null;
end;
$$;

-- ログイン: 成功なら {token, expires_at}、失敗なら {error}
create or replace function public.kakeibo_login(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_failures integer;
  v_token text;
  v_hash_token text;
  v_expires timestamptz := now() + interval '90 days';
begin
  select count(*) into v_failures
  from public.kakeibo_auth_failures
  where at > now() - interval '10 minutes';

  if v_failures >= 8 then
    return jsonb_build_object('error', 'locked');
  end if;

  select pin_hash into v_hash from public.kakeibo_config where id = 1;
  if v_hash is null then
    return jsonb_build_object('error', 'not_initialized');
  end if;

  if p_pin is null or crypt(p_pin, v_hash) <> v_hash then
    insert into public.kakeibo_auth_failures (at) values (now());
    return jsonb_build_object('error', 'invalid');
  end if;

  delete from public.kakeibo_auth_failures where id is not null;
  delete from public.kakeibo_sessions where expires_at < now();

  v_token := encode(gen_random_bytes(32), 'hex');
  v_hash_token := encode(digest(v_token, 'sha256'), 'hex');
  insert into public.kakeibo_sessions (token_hash, expires_at) values (v_hash_token, v_expires);

  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$$;

-- セッション確認（最終使用時刻を更新）
create or replace function public.kakeibo_session_ok(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash_token text;
begin
  if p_token is null or p_token = '' then return false; end if;
  v_hash_token := encode(digest(p_token, 'sha256'), 'hex');
  update public.kakeibo_sessions
     set last_used_at = now()
   where token_hash = v_hash_token and expires_at > now();
  return found;
end;
$$;

-- PIN変更（ログイン済みセッションから）
create or replace function public.kakeibo_change_pin(p_token text, p_new_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash_token text;
begin
  if not public.kakeibo_session_ok(p_token) then
    return false;
  end if;
  perform public.kakeibo_admin_set_pin(p_new_pin);
  return true;
end;
$$;

-- ログアウト
create or replace function public.kakeibo_logout(p_token text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.kakeibo_sessions
   where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
end;
$$;

revoke all on function public.kakeibo_admin_set_pin(text) from public, anon, authenticated;
revoke all on function public.kakeibo_login(text) from public, anon, authenticated;
revoke all on function public.kakeibo_session_ok(text) from public, anon, authenticated;
revoke all on function public.kakeibo_change_pin(text, text) from public, anon, authenticated;
revoke all on function public.kakeibo_logout(text) from public, anon, authenticated;
grant execute on function public.kakeibo_admin_set_pin(text) to service_role;
grant execute on function public.kakeibo_login(text) to service_role;
grant execute on function public.kakeibo_session_ok(text) to service_role;
grant execute on function public.kakeibo_change_pin(text, text) to service_role;
grant execute on function public.kakeibo_logout(text) to service_role;
