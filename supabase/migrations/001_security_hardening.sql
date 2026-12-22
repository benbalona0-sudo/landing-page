-- =============================================================================
-- Lumo — Migration 001 : Durcissement de sécurité Supabase (PostgreSQL / RLS)
-- À coller intégralement dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Compatible avec le schéma initial (supabase/schema.sql) et ré-exécutable
-- sans perte de données (idempotent).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Table admins (aucune policy client : personne ne peut se promouvoir admin)
--    et fonction public.is_admin() (SECURITY DEFINER, search_path = '').
-- -----------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now(),
  note text check (note is null or pg_catalog.char_length(note) <= 200)
);

alter table public.admins enable row level security;

-- Suppression explicite de toute éventuelle policy client sur admins.
do $$
declare
  v_pol record;
begin
  for v_pol in
    select policyname
    from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'admins'
  loop
    execute pg_catalog.format('drop policy if exists %I on public.admins', v_pol.policyname);
  end loop;
end;
$$;

revoke all on table public.admins from public, anon, authenticated;

-- Vérifie strictement si l'utilisateur authentifié figure dans public.admins.
-- N'utilise JAMAIS user_metadata (modifiable par l'utilisateur).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    else exists (
      select 1
      from public.admins a
      where a.user_id = auth.uid()
    )
  end;
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. Vérification d'abonnement actif (status = 'actif' ET expires_at dans le futur)
-- -----------------------------------------------------------------------------
create or replace function public.is_current_user_subscribed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    else exists (
      select 1
      from public.subscriptions s
      where s.user_id = auth.uid()
        and s.status = 'actif'
        and s.expires_at is not null
        and s.expires_at > pg_catalog.now()
    )
  end;
$$;

revoke all on function public.is_current_user_subscribed() from public, anon;
grant execute on function public.is_current_user_subscribed() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Trigger handle_new_user() durci (search_path = '', noms qualifiés)
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.subscriptions (user_id, plan, status, expires_at)
  values (new.id, 'gratuit', 'gratuit', null)
  on conflict (user_id) do nothing;

  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 4. a) subscriptions : lecture propriétaire SEULEMENT, aucune écriture client
-- -----------------------------------------------------------------------------
alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions_select_own" on public.subscriptions;
drop policy if exists "subscriptions_insert_own" on public.subscriptions;
drop policy if exists "subscriptions_update_own" on public.subscriptions;
drop policy if exists "subscriptions_delete_own" on public.subscriptions;

create policy "subscriptions_select_own"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.subscriptions from public, anon, authenticated;
grant select on table public.subscriptions to authenticated;

-- -----------------------------------------------------------------------------
-- 5. b) payments : INSERT forcé en 'en_attente' pour soi, SELECT ses lignes,
--       aucun UPDATE ni DELETE client
-- -----------------------------------------------------------------------------
alter table public.payments enable row level security;

drop policy if exists "payments_select_own" on public.payments;
drop policy if exists "payments_insert_pending_own" on public.payments;
drop policy if exists "payments_update_own" on public.payments;
drop policy if exists "payments_delete_own" on public.payments;

create policy "payments_select_own"
  on public.payments
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "payments_insert_pending_own"
  on public.payments
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and status = 'en_attente'
    and provider = 'manuel'
    and confirmed_at is null
    and external_ref is null
  );

revoke all on table public.payments from public, anon, authenticated;
grant select, insert on table public.payments to authenticated;

-- -----------------------------------------------------------------------------
-- 6. c) profiles : UPDATE limité aux colonnes non privilégiées uniquement
--       (aucune colonne admin éditable par l'utilisateur)
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "profiles_delete_own" on public.profiles;

create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (id, prenom, filiere, niveau, objectif_minutes, updated_at)
  on table public.profiles to authenticated;
grant update (prenom, filiere, niveau, objectif_minutes, updated_at)
  on table public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- 7. d) Fonctions admin : confirm_payment et reject_payment
--       - SECURITY DEFINER, search_path = '', noms qualifiés
--       - Vérification stricte public.is_admin() à l'intérieur
--       - confirm_payment : exécutable uniquement par authenticated
-- -----------------------------------------------------------------------------
create or replace function public.confirm_payment(p_payment_id uuid, p_jours integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_current_expires timestamptz;
  v_new_expires timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : administrateur requis.'
      using errcode = '42501';
  end if;

  if p_jours is null or p_jours <= 0 or p_jours > 3660 then
    raise exception 'Le nombre de jours doit être compris entre 1 et 3660.'
      using errcode = '22023';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Paiement introuvable : %', p_payment_id
      using errcode = 'P0002';
  end if;

  if v_payment.status <> 'en_attente' then
    raise exception 'Ce paiement a déjà été traité (statut actuel : %).', v_payment.status
      using errcode = '22023';
  end if;

  update public.payments
  set status = 'confirmé',
      confirmed_at = pg_catalog.now()
  where id = p_payment_id;

  select s.expires_at into v_current_expires
  from public.subscriptions s
  where s.user_id = v_payment.user_id
    and s.status = 'actif'
    and s.expires_at is not null
  for update;

  v_new_expires := pg_catalog.greatest(pg_catalog.coalesce(v_current_expires, pg_catalog.now()), pg_catalog.now())
                   + pg_catalog.make_interval(days => p_jours);

  insert into public.subscriptions (user_id, plan, status, expires_at, updated_at)
  values (v_payment.user_id, v_payment.plan, 'actif', v_new_expires, pg_catalog.now())
  on conflict (user_id) do update
    set plan = excluded.plan,
        status = 'actif',
        expires_at = v_new_expires,
        updated_at = pg_catalog.now();

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'payment_id', p_payment_id,
    'user_id', v_payment.user_id,
    'plan', v_payment.plan,
    'expires_at', v_new_expires
  );
end;
$$;

revoke all on function public.confirm_payment(uuid, integer) from public, anon, service_role;
grant execute on function public.confirm_payment(uuid, integer) to authenticated;

create or replace function public.reject_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Accès refusé : administrateur requis.'
      using errcode = '42501';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Paiement introuvable : %', p_payment_id
      using errcode = 'P0002';
  end if;

  if v_payment.status <> 'en_attente' then
    raise exception 'Ce paiement a déjà été traité (statut actuel : %).', v_payment.status
      using errcode = '22023';
  end if;

  update public.payments
  set status = 'rejeté'
  where id = p_payment_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'payment_id', p_payment_id,
    'status', 'rejeté'
  );
end;
$$;

revoke all on function public.reject_payment(uuid) from public, anon, service_role;
grant execute on function public.reject_payment(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. e) content_premium : SELECT réservé aux abonnés actifs (date future),
--       aucune écriture client
-- -----------------------------------------------------------------------------
alter table public.content_premium enable row level security;

drop policy if exists "content_premium_select_subscribed" on public.content_premium;
drop policy if exists "content_premium_insert" on public.content_premium;
drop policy if exists "content_premium_update" on public.content_premium;
drop policy if exists "content_premium_delete" on public.content_premium;

create policy "content_premium_select_subscribed"
  on public.content_premium
  for select
  to authenticated
  using (is_active = true and public.is_current_user_subscribed());

revoke all on table public.content_premium from public, anon, authenticated;
grant select on table public.content_premium to authenticated;

-- -----------------------------------------------------------------------------
-- 9. f) devices : limite de 2 appareils garantie par TRIGGER + RPC durcie
-- -----------------------------------------------------------------------------
alter table public.devices enable row level security;

drop policy if exists "devices_select_own" on public.devices;
drop policy if exists "devices_insert_own" on public.devices;
drop policy if exists "devices_update_own" on public.devices;
drop policy if exists "devices_delete_own" on public.devices;

create policy "devices_select_own"
  on public.devices
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "devices_delete_own"
  on public.devices
  for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.devices from public, anon, authenticated;
grant select, delete on table public.devices to authenticated;

-- Trigger de garde-fou côté base : même un INSERT direct ne peut dépasser la limite.
create or replace function public.enforce_max_devices_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max_devices integer;
  v_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));

  if exists (
    select 1
    from public.devices d
    where d.user_id = new.user_id
      and d.device_id = new.device_id
  ) then
    return new;
  end if;

  select s.value_int into v_max_devices
  from public.app_settings s
  where s.key = 'max_devices_per_account';
  v_max_devices := pg_catalog.coalesce(v_max_devices, 2);

  select pg_catalog.count(*)::integer into v_count
  from public.devices d
  where d.user_id = new.user_id;

  if v_count >= v_max_devices then
    raise exception 'Limite d''appareils atteinte (% max par compte).', v_max_devices
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_max_devices_limit() from public, anon, authenticated;

drop trigger if exists trg_enforce_max_devices on public.devices;
create trigger trg_enforce_max_devices
  before insert on public.devices
  for each row execute function public.enforce_max_devices_limit();

-- RPC register_device() durcie (search_path = '', noms qualifiés).
create or replace function public.register_device(p_device_id text, p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_id text := pg_catalog.btrim(pg_catalog.coalesce(p_device_id, ''));
  v_max_devices integer;
  v_count integer;
begin
  if v_user_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  if pg_catalog.char_length(v_clean_id) < 6 or pg_catalog.char_length(v_clean_id) > 120 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_device_id');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 0));

  if exists (
    select 1 from public.devices d
    where d.user_id = v_user_id and d.device_id = v_clean_id
  ) then
    update public.devices
    set derniere_connexion = pg_catalog.now(),
        label = pg_catalog.coalesce(pg_catalog.nullif(pg_catalog.btrim(p_label), ''), label)
    where user_id = v_user_id and device_id = v_clean_id;

    select pg_catalog.count(*)::integer into v_count
    from public.devices d
    where d.user_id = v_user_id;

    return pg_catalog.jsonb_build_object('ok', true, 'already_registered', true, 'active_count', v_count);
  end if;

  select s.value_int into v_max_devices
  from public.app_settings s
  where s.key = 'max_devices_per_account';
  v_max_devices := pg_catalog.coalesce(v_max_devices, 2);

  select pg_catalog.count(*)::integer into v_count
  from public.devices d
  where d.user_id = v_user_id;

  if v_count >= v_max_devices then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'limit_reached',
      'max_devices', v_max_devices,
      'active_count', v_count
    );
  end if;

  insert into public.devices (user_id, device_id, label, derniere_connexion)
  values (v_user_id, v_clean_id, pg_catalog.nullif(pg_catalog.btrim(p_label), ''), pg_catalog.now());

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'already_registered', false,
    'active_count', v_count + 1,
    'max_devices', v_max_devices
  );
end;
$$;

revoke all on function public.register_device(text, text) from public, anon;
grant execute on function public.register_device(text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. g) lesson_log : limite quotidienne gratuite garantie côté DB,
--        aucun UPDATE / DELETE client
-- -----------------------------------------------------------------------------
alter table public.lesson_log enable row level security;

drop policy if exists "lesson_log_select_own" on public.lesson_log;
drop policy if exists "lesson_log_insert_own" on public.lesson_log;
drop policy if exists "lesson_log_update_own" on public.lesson_log;
drop policy if exists "lesson_log_delete_own" on public.lesson_log;

create policy "lesson_log_select_own"
  on public.lesson_log
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.lesson_log from public, anon, authenticated;
grant select on table public.lesson_log to authenticated;

-- Trigger de garde-fou côté base : empêche tout dépassement de la limite gratuite.
create or replace function public.enforce_lesson_log_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscribed boolean;
  v_limit integer;
begin
  v_subscribed := exists (
    select 1
    from public.subscriptions s
    where s.user_id = new.user_id
      and s.status = 'actif'
      and s.expires_at is not null
      and s.expires_at > pg_catalog.now()
  );

  if v_subscribed then
    return new;
  end if;

  select s.value_int into v_limit
  from public.app_settings s
  where s.key = 'free_lessons_per_day';
  v_limit := pg_catalog.coalesce(v_limit, 2);

  if new.nb_lecons > v_limit then
    raise exception 'Limite gratuite quotidienne dépassée (% leçons max/jour).', v_limit
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_lesson_log_limit() from public, anon, authenticated;

drop trigger if exists trg_enforce_lesson_log_limit on public.lesson_log;
create trigger trg_enforce_lesson_log_limit
  before insert or update on public.lesson_log
  for each row execute function public.enforce_lesson_log_limit();

-- RPC consume_lesson_slot() durcie (search_path = '', noms qualifiés).
create or replace function public.consume_lesson_slot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (pg_catalog.now() at time zone 'Africa/Porto-Novo')::date;
  v_subscribed boolean;
  v_limit integer;
  v_count integer;
begin
  if v_user_id is null then
    return pg_catalog.jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  v_subscribed := public.is_current_user_subscribed();

  select s.value_int into v_limit
  from public.app_settings s
  where s.key = 'free_lessons_per_day';
  v_limit := pg_catalog.coalesce(v_limit, 2);

  insert into public.lesson_log (user_id, date, nb_lecons, updated_at)
  values (v_user_id, v_today, 0, pg_catalog.now())
  on conflict (user_id, date) do nothing;

  select l.nb_lecons into v_count
  from public.lesson_log l
  where l.user_id = v_user_id and l.date = v_today
  for update;

  if not v_subscribed and v_count >= v_limit then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'free_limit_reached',
      'subscribed', false,
      'nb_lecons', v_count,
      'limit', v_limit
    );
  end if;

  update public.lesson_log
  set nb_lecons = v_count + 1,
      updated_at = pg_catalog.now()
  where user_id = v_user_id and date = v_today;

  return pg_catalog.jsonb_build_object(
    'allowed', true,
    'subscribed', v_subscribed,
    'nb_lecons', v_count + 1,
    'limit', case when v_subscribed then null else v_limit end
  );
end;
$$;

revoke all on function public.consume_lesson_slot() from public, anon;
grant execute on function public.consume_lesson_slot() to authenticated;

-- -----------------------------------------------------------------------------
-- 11. h) app_settings : lecture seule pour les clients
-- -----------------------------------------------------------------------------
alter table public.app_settings enable row level security;

drop policy if exists "app_settings_read_all" on public.app_settings;
drop policy if exists "app_settings_insert" on public.app_settings;
drop policy if exists "app_settings_update" on public.app_settings;
drop policy if exists "app_settings_delete" on public.app_settings;

create policy "app_settings_read_all"
  on public.app_settings
  for select
  to anon, authenticated
  using (true);

revoke all on table public.app_settings from public, anon, authenticated;
grant select on table public.app_settings to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 12. i) waitlist et feedback_errors : INSERT uniquement, AUCUN SELECT client,
--        contraintes CHECK (message max 500 caractères, filières autorisées)
-- -----------------------------------------------------------------------------
alter table public.waitlist enable row level security;

drop policy if exists "waitlist_insert_public" on public.waitlist;
drop policy if exists "waitlist_select_own" on public.waitlist;
drop policy if exists "waitlist_select_all" on public.waitlist;
drop policy if exists "waitlist_update_own" on public.waitlist;
drop policy if exists "waitlist_delete_own" on public.waitlist;

alter table public.waitlist
  drop constraint if exists chk_waitlist_filiere_allowed;
alter table public.waitlist
  add constraint chk_waitlist_filiere_allowed
  check (filiere in ('informatique', 'sante', 'finance'));

create policy "waitlist_insert_public"
  on public.waitlist
  for insert
  to anon, authenticated
  with check (
    pg_catalog.char_length(pg_catalog.btrim(email)) between 5 and 254
    and email like '%@%.%'
    and filiere in ('informatique', 'sante', 'finance')
  );

revoke all on table public.waitlist from public, anon, authenticated;
grant insert on table public.waitlist to anon, authenticated;

alter table public.feedback_errors enable row level security;

-- Suppression explicite de la lecture client (feedback_select_own).
drop policy if exists "feedback_select_own" on public.feedback_errors;
drop policy if exists "feedback_insert_own" on public.feedback_errors;
drop policy if exists "feedback_update_own" on public.feedback_errors;
drop policy if exists "feedback_delete_own" on public.feedback_errors;

-- Colonne track optionnelle (compatible avec l'app actuelle qui ne l'envoie pas encore).
alter table public.feedback_errors
  add column if not exists track text;

alter table public.feedback_errors
  drop constraint if exists chk_feedback_message_max_500;
alter table public.feedback_errors
  add constraint chk_feedback_message_max_500
  check (pg_catalog.char_length(pg_catalog.btrim(message)) between 1 and 500);

alter table public.feedback_errors
  drop constraint if exists chk_feedback_track_allowed;
alter table public.feedback_errors
  add constraint chk_feedback_track_allowed
  check (track is null or track in ('informatique', 'sante', 'finance', 'anglais-general'));

create policy "feedback_insert_own"
  on public.feedback_errors
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and pg_catalog.char_length(pg_catalog.btrim(message)) between 1 and 500
    and (track is null or track in ('informatique', 'sante', 'finance', 'anglais-general'))
  );

revoke all on table public.feedback_errors from public, anon, authenticated;
grant insert on table public.feedback_errors to authenticated;

-- -----------------------------------------------------------------------------
-- 13. j) progress : lecture et écriture de ses propres lignes uniquement
-- -----------------------------------------------------------------------------
alter table public.progress enable row level security;

drop policy if exists "progress_select_own" on public.progress;
drop policy if exists "progress_insert_own" on public.progress;
drop policy if exists "progress_update_own" on public.progress;
drop policy if exists "progress_delete_own" on public.progress;

create policy "progress_select_own"
  on public.progress
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "progress_insert_own"
  on public.progress
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "progress_update_own"
  on public.progress
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "progress_delete_own"
  on public.progress
  for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.progress from public, anon, authenticated;
grant select, insert, update, delete on table public.progress to authenticated;

commit;

-- Recharge le cache de l'API Supabase immédiatement après la migration.
notify pgrst, 'reload schema';

-- =============================================================================
-- Rappel IMPORTANT (à faire une seule fois dans SQL Editor après la migration) :
-- Ajoute TON propre user_id (visible dans Authentication -> Users) dans admins
-- pour pouvoir exécuter confirm_payment() / reject_payment() :
--
--   insert into public.admins (user_id, note)
--   values ('TON-UUID-UTILISATEUR', 'Propriétaire Lumo')
--   on conflict (user_id) do nothing;
-- =============================================================================
