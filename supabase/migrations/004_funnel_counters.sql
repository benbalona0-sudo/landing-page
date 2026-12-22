-- =============================================================================
-- Migration 004 : Compteurs anonymes du tunnel (funnel_counters + track_event)
-- Idempotente : peut être exécutée plusieurs fois sans erreur.
-- AUCUN identifiant utilisateur, AUCUN identifiant d'appareil, AUCUNE donnée personnelle.
-- =============================================================================

begin;

-- 1. Table d'agrégats journaliers (aucun accès client direct)
create table if not exists public.funnel_counters (
  day date not null,
  event text not null check (
    event in (
      'onboarding_done',
      'lesson_done',
      'locked_module_view',
      'paywall_view',
      'trial_started',
      'payment_request',
      'payment_confirmed'
    )
  ),
  count integer not null default 0 check (count >= 0),
  primary key (day, event)
);

alter table public.funnel_counters enable row level security;

-- Suppression explicite de toute policy existante pour garantir zéro accès client
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'funnel_counters'
  loop
    execute format('drop policy if exists %I on public.funnel_counters', pol.policyname);
  end loop;
end $$;

revoke all on table public.funnel_counters from public, anon, authenticated;

-- 2. Fonction RPC anonyme d'incrément journalier
create or replace function public.track_event(p_event text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_event is null or p_event not in (
    'onboarding_done',
    'lesson_done',
    'locked_module_view',
    'paywall_view',
    'trial_started',
    'payment_request',
    'payment_confirmed'
  ) then
    raise exception 'invalid_event' using errcode = '22023';
  end if;

  insert into public.funnel_counters (day, event, count)
  values (current_date, p_event, 1)
  on conflict (day, event)
  do update set count = public.funnel_counters.count + 1;
end;
$$;

revoke all on function public.track_event(text) from public;
grant execute on function public.track_event(text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
