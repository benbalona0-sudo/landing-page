-- =============================================================================
-- Lumo — Migration 003 : Essai gratuit Lumo Plus (3 jours)
-- À coller intégralement dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Idempotente : ré-exécutable sans perte de données.
-- Ne modifie pas le front-end.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Paramètre global de durée d'essai dans app_settings
-- -----------------------------------------------------------------------------
insert into public.app_settings (key, value_int, description)
values (
  'trial_days',
  3,
  'Durée en jours de l''essai gratuit Lumo Plus'
)
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Table interne trial_devices (RLS activée, aucun privilège client)
--    on delete set null : la suppression d'un compte ne libère PAS l'appareil.
-- -----------------------------------------------------------------------------
create table if not exists public.trial_devices (
  device_id text primary key
    check (pg_catalog.char_length(pg_catalog.btrim(device_id)) between 6 and 120),
  user_id uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default pg_catalog.now()
);

create index if not exists idx_trial_devices_user
  on public.trial_devices (user_id);

alter table public.trial_devices enable row level security;

do $$
declare
  v_pol record;
begin
  for v_pol in
    select policyname
    from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'trial_devices'
  loop
    execute pg_catalog.format('drop policy if exists %I on public.trial_devices', v_pol.policyname);
  end loop;
end;
$$;

revoke all on table public.trial_devices from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Contrainte CHECK sur public.subscriptions.plan (autoriser 'essai')
-- -----------------------------------------------------------------------------
do $$
declare
  v_con record;
begin
  for v_con in
    select c.conname, pg_catalog.pg_get_constraintdef(c.oid) as condef
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.subscriptions'::regclass
      and c.contype = 'c'
      and pg_catalog.pg_get_constraintdef(c.oid) ~* '\yplan\y'
  loop
    if v_con.condef !~* '''essai''' then
      execute pg_catalog.format(
        'alter table public.subscriptions drop constraint if exists %I',
        v_con.conname
      );
    end if;
  end loop;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint c
    where c.conrelid = 'public.subscriptions'::regclass
      and c.conname = 'chk_subscriptions_plan_allowed'
  ) then
    alter table public.subscriptions
      add constraint chk_subscriptions_plan_allowed
      check (
        plan in (
          'gratuit',
          'essai',
          'hebdo',
          'semaine',
          'mensuel',
          'mois',
          'semestriel',
          'semestre'
        )
      );
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. RPC start_plus_trial() : démarre un essai gratuit une seule fois par compte
--    et par appareil enregistré. SECURITY DEFINER, auth.uid() uniquement.
-- -----------------------------------------------------------------------------
create or replace function public.start_plus_trial()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_sub record;
  v_device_ids text[];
  v_device_id text;
  v_trial_days integer;
  v_expires_at timestamptz;
begin
  if v_user_id is null then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'not_authenticated'
    );
  end if;

  -- Verrou transactionnel par utilisateur pour éviter les doubles démarrages concurrents
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text, 0)
  );

  -- Récupère les appareils enregistrés du compte (ordre déterministe pour le verrouillage)
  select pg_catalog.array_agg(d.device_id order by d.device_id asc)
    into v_device_ids
  from public.devices d
  where d.user_id = v_user_id;

  if v_device_ids is null or pg_catalog.coalesce(pg_catalog.array_length(v_device_ids, 1), 0) = 0 then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'no_device_registered'
    );
  end if;

  -- Verrouille chaque appareil enregistré (ordre trié = pas de deadlock)
  foreach v_device_id in array v_device_ids
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(v_device_id, 1)
    );
  end loop;

  -- Vérifie l'état actuel de l'abonnement (verrou ligne)
  select s.plan, s.status, s.expires_at
    into v_sub
  from public.subscriptions s
  where s.user_id = v_user_id
  for update;

  if found then
    if v_sub.plan = 'essai' then
      return pg_catalog.jsonb_build_object(
        'ok', false,
        'reason', 'trial_already_used'
      );
    end if;

    if v_sub.status in ('actif', 'expiré') or v_sub.expires_at is not null then
      return pg_catalog.jsonb_build_object(
        'ok', false,
        'reason', 'subscription_exists'
      );
    end if;
  end if;

  -- Refus si le compte a déjà démarré un essai dans trial_devices
  if exists (
    select 1
    from public.trial_devices td
    where td.user_id = v_user_id
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'trial_already_used'
    );
  end if;

  -- Refus si le compte possède déjà un paiement confirmé
  if exists (
    select 1
    from public.payments p
    where p.user_id = v_user_id
      and p.status = 'confirmé'
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'payment_confirmed'
    );
  end if;

  -- Refus si l'un des appareils enregistrés a déjà utilisé un essai
  if exists (
    select 1
    from public.trial_devices td
    where td.device_id = any(v_device_ids)
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'device_already_used'
    );
  end if;

  -- Lit la durée de l'essai depuis app_settings (valeur par défaut : 3 jours)
  select s.value_int
    into v_trial_days
  from public.app_settings s
  where s.key = 'trial_days';

  v_trial_days := pg_catalog.least(30, pg_catalog.greatest(1, pg_catalog.coalesce(v_trial_days, 3)));
  v_expires_at := pg_catalog.now() + pg_catalog.make_interval(days => v_trial_days);

  -- Enregistre tous les appareils actuellement liés à ce compte
  foreach v_device_id in array v_device_ids
  loop
    insert into public.trial_devices (device_id, user_id, started_at)
    values (v_device_id, v_user_id, pg_catalog.now());
  end loop;

  -- Active l'abonnement d'essai
  insert into public.subscriptions (user_id, plan, status, expires_at, updated_at)
  values (v_user_id, 'essai', 'actif', v_expires_at, pg_catalog.now())
  on conflict (user_id) do update
    set plan = 'essai',
        status = 'actif',
        expires_at = v_expires_at,
        updated_at = pg_catalog.now();

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'plan', 'essai',
    'status', 'actif',
    'trial_days', v_trial_days,
    'expires_at', v_expires_at
  );
end;
$$;

revoke all on function public.start_plus_trial() from public, anon;
grant execute on function public.start_plus_trial() to authenticated;

commit;

-- Recharge immédiatement le cache PostgREST / API Supabase.
notify pgrst, 'reload schema';
