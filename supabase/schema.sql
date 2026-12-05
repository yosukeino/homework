-- ============================================================================
-- 中学英語 オンライン宿題（Inoclass）Supabase テーブル定義
-- Supabase ダッシュボードの「SQL Editor」に貼り付けて Run を1回押すだけで完了します。
-- 既存テーブルがある場合でも安全に再実行できます（if not exists / add column if not exists）。
-- ============================================================================

-- 1. 生徒プロフィール（ソシャゲ方式：名前＋学年＋自動発行ひきつぎコード）
create table if not exists public.student_profiles (
  id uuid primary key default gen_random_uuid(),
  transfer_code text not null unique,
  display_name text not null,
  normalized_name text not null,
  grade text not null default 'j1',
  is_test boolean not null default false,
  total_answered integer not null default 0,
  total_correct integer not null default 0,
  total_study_seconds integer not null default 0,
  total_clears integer not null default 0,
  xp integer not null default 0,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_student_profiles_normalized_name
  on public.student_profiles (normalized_name);

create index if not exists idx_student_profiles_last_active
  on public.student_profiles (last_active_at desc nulls last);

create index if not exists idx_student_profiles_grade
  on public.student_profiles (grade, is_test);

-- 2. クリア記録テーブル（既存）
create table if not exists public.homework_clears (
  id uuid primary key default gen_random_uuid(),
  submission_id text not null unique,
  unit_slug text not null,
  unit_name text not null,
  student_name text not null,
  student_id uuid references public.student_profiles(id) on delete set null,
  target_streak integer not null default 20,
  total_answered integer not null,
  miss_count integer not null default 0,
  elapsed_seconds integer not null,
  elapsed_text text not null,
  cleared_at timestamptz not null default now()
);

alter table public.homework_clears
  add column if not exists student_id uuid references public.student_profiles(id) on delete set null;

create index if not exists idx_homework_clears_ranking
  on public.homework_clears (unit_slug, miss_count asc, elapsed_seconds asc, cleared_at asc);

create index if not exists idx_homework_clears_unit_student
  on public.homework_clears (unit_slug, student_name);

create index if not exists idx_homework_clears_student_id
  on public.homework_clears (student_id);

-- 3. 日別の学習ログ（今週の学習時間・連続学習日数・サボり検知用）
create table if not exists public.student_daily_logs (
  student_id uuid not null references public.student_profiles(id) on delete cascade,
  study_date date not null,
  answered_count integer not null default 0,
  correct_count integer not null default 0,
  study_seconds integer not null default 0,
  clear_count integer not null default 0,
  xp_gained integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (student_id, study_date)
);

create index if not exists idx_student_daily_logs_date
  on public.student_daily_logs (study_date desc);

-- 4. 単元別の進捗サマリー（生徒ごとの回答数・学習時間・自己ベスト）
create table if not exists public.student_unit_progress (
  student_id uuid not null references public.student_profiles(id) on delete cascade,
  unit_slug text not null,
  answered_count integer not null default 0,
  correct_count integer not null default 0,
  study_seconds integer not null default 0,
  clear_count integer not null default 0,
  best_miss_count integer,
  best_elapsed_seconds integer,
  best_elapsed_text text,
  last_played_at timestamptz not null default now(),
  primary key (student_id, unit_slug)
);

create index if not exists idx_student_unit_progress_unit
  on public.student_unit_progress (unit_slug);

-- 5. 学習アクティビティを安全かつ原子的に加算するRPC関数
create or replace function public.record_student_activity(
  p_student_id uuid,
  p_unit_slug text,
  p_study_date date,
  p_answered_delta integer,
  p_correct_delta integer,
  p_seconds_delta integer,
  p_clear_delta integer default 0,
  p_xp_delta integer default 0,
  p_best_miss integer default null,
  p_best_elapsed integer default null,
  p_best_elapsed_text text default null
)
returns void
language plpgsql
security definer
as $$
declare
  v_now timestamptz := now();
  v_answered integer := greatest(0, coalesce(p_answered_delta, 0));
  v_correct integer := greatest(0, coalesce(p_correct_delta, 0));
  v_seconds integer := greatest(0, coalesce(p_seconds_delta, 0));
  v_clears integer := greatest(0, coalesce(p_clear_delta, 0));
  v_xp integer := greatest(0, coalesce(p_xp_delta, 0));
begin
  -- 生徒プロフィールの累計を更新
  update public.student_profiles
  set
    total_answered = total_answered + v_answered,
    total_correct = total_correct + v_correct,
    total_study_seconds = total_study_seconds + v_seconds,
    total_clears = total_clears + v_clears,
    xp = xp + v_xp,
    last_active_at = v_now,
    updated_at = v_now
  where id = p_student_id;

  if not found then
    return;
  end if;

  -- 日別ログを加算
  insert into public.student_daily_logs (
    student_id,
    study_date,
    answered_count,
    correct_count,
    study_seconds,
    clear_count,
    xp_gained,
    updated_at
  )
  values (
    p_student_id,
    p_study_date,
    v_answered,
    v_correct,
    v_seconds,
    v_clears,
    v_xp,
    v_now
  )
  on conflict (student_id, study_date) do update
  set
    answered_count = public.student_daily_logs.answered_count + excluded.answered_count,
    correct_count = public.student_daily_logs.correct_count + excluded.correct_count,
    study_seconds = public.student_daily_logs.study_seconds + excluded.study_seconds,
    clear_count = public.student_daily_logs.clear_count + excluded.clear_count,
    xp_gained = public.student_daily_logs.xp_gained + excluded.xp_gained,
    updated_at = v_now;

  -- 単元別進捗を加算（クリア時は自己ベストも更新）
  if p_unit_slug is not null and length(trim(p_unit_slug)) > 0 then
    insert into public.student_unit_progress (
      student_id,
      unit_slug,
      answered_count,
      correct_count,
      study_seconds,
      clear_count,
      best_miss_count,
      best_elapsed_seconds,
      best_elapsed_text,
      last_played_at
    )
    values (
      p_student_id,
      p_unit_slug,
      v_answered,
      v_correct,
      v_seconds,
      v_clears,
      case when v_clears > 0 then p_best_miss else null end,
      case when v_clears > 0 then p_best_elapsed else null end,
      case when v_clears > 0 then p_best_elapsed_text else null end,
      v_now
    )
    on conflict (student_id, unit_slug) do update
    set
      answered_count = public.student_unit_progress.answered_count + excluded.answered_count,
      correct_count = public.student_unit_progress.correct_count + excluded.correct_count,
      study_seconds = public.student_unit_progress.study_seconds + excluded.study_seconds,
      clear_count = public.student_unit_progress.clear_count + excluded.clear_count,
      best_miss_count = case
        when excluded.clear_count > 0 and excluded.best_miss_count is not null and (
          public.student_unit_progress.best_miss_count is null
          or excluded.best_miss_count < public.student_unit_progress.best_miss_count
          or (
            excluded.best_miss_count = public.student_unit_progress.best_miss_count
            and excluded.best_elapsed_seconds is not null
            and (
              public.student_unit_progress.best_elapsed_seconds is null
              or excluded.best_elapsed_seconds < public.student_unit_progress.best_elapsed_seconds
            )
          )
        )
        then excluded.best_miss_count
        else public.student_unit_progress.best_miss_count
      end,
      best_elapsed_seconds = case
        when excluded.clear_count > 0 and excluded.best_miss_count is not null and (
          public.student_unit_progress.best_miss_count is null
          or excluded.best_miss_count < public.student_unit_progress.best_miss_count
          or (
            excluded.best_miss_count = public.student_unit_progress.best_miss_count
            and excluded.best_elapsed_seconds is not null
            and (
              public.student_unit_progress.best_elapsed_seconds is null
              or excluded.best_elapsed_seconds < public.student_unit_progress.best_elapsed_seconds
            )
          )
        )
        then excluded.best_elapsed_seconds
        else public.student_unit_progress.best_elapsed_seconds
      end,
      best_elapsed_text = case
        when excluded.clear_count > 0 and excluded.best_miss_count is not null and (
          public.student_unit_progress.best_miss_count is null
          or excluded.best_miss_count < public.student_unit_progress.best_miss_count
          or (
            excluded.best_miss_count = public.student_unit_progress.best_miss_count
            and excluded.best_elapsed_seconds is not null
            and (
              public.student_unit_progress.best_elapsed_seconds is null
              or excluded.best_elapsed_seconds < public.student_unit_progress.best_elapsed_seconds
            )
          )
        )
        then excluded.best_elapsed_text
        else public.student_unit_progress.best_elapsed_text
      end,
      last_played_at = v_now;
  end if;
end;
$$;

-- セキュリティ: RLSを有効化し、ブラウザからの直接書き込み・改ざんを禁止
-- （Next.js のサーバー側 API Route のみが Service Role Key で安全に読み書きします）
alter table public.student_profiles enable row level security;
alter table public.homework_clears enable row level security;
alter table public.student_daily_logs enable row level security;
alter table public.student_unit_progress enable row level security;

-- service_role へテーブル・関数操作権限を明示的に付与
grant usage on schema public to service_role;
grant all on table public.student_profiles to service_role;
grant all on table public.homework_clears to service_role;
grant all on table public.student_daily_logs to service_role;
grant all on table public.student_unit_progress to service_role;
grant execute on function public.record_student_activity(
  uuid, text, date, integer, integer, integer, integer, integer, integer, integer, text
) to service_role;
