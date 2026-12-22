-- =============================================================================
-- Lumo — Migration 002 : Durcissement avancé (moindre privilège, audit, quotas)
-- À coller intégralement dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Idempotente : ré-exécutable sans perte de données.
-- Ne modifie pas le front-end (voir le rapport pour les appels clients à adapter).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Paramètres globaux : durées des plans dans app_settings
-- -----------------------------------------------------------------------------
insert into public.app_settings (key, value_int, description)
values
  ('free_lessons_per_day', 2, 'Nombre maximal de leçons gratuites par jour (1 ou 2 recommandé)'),
  ('max_devices_per_account', 2, 'Nombre maximal d''appareils autorisés par compte'),
  ('plan_days_semaine', 7, 'Durée en jours du plan semaine / hebdo'),
  ('plan_days_mois', 30, 'Durée en jours du plan mois / mensuel'),
  ('plan_days_semestre', 180, 'Durée en jours du plan semestre / semestriel')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Nouvelles tables internes de sécurité (aucun accès client)
-- -----------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default pg_catalog.now(),
  note text check (note is null or pg_catalog.char_length(note) <= 200)
);

create table if not exists public.payment_audit (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  action text not null check (action in ('confirm', 'reject')),
  days integer check (days is null or (days >= 1 and days <= 3660)),
  actor text,
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists idx_payment_audit_payment
  on public.payment_audit (payment_id, created_at desc);

create table if not exists public.device_removals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_removed_at timestamptz not null default pg_catalog.now()
);

-- -----------------------------------------------------------------------------
-- 3. Ajustements de colonnes et contraintes CHECK sur les tables existantes
-- -----------------------------------------------------------------------------

-- waitlist : colonne message optionnelle (max 200 car.) + filières autorisées
alter table public.waitlist
  add column if not exists message text;

alter table public.waitlist
  drop constraint if exists chk_waitlist_filiere_allowed;
alter table public.waitlist
  add constraint chk_waitlist_filiere_allowed
  check (filiere in ('informatique', 'sante', 'finance'));

alter table public.waitlist
  drop constraint if exists chk_waitlist_message_max_200;
alter table public.waitlist
  add constraint chk_waitlist_message_max_200
  check (message is null or pg_catalog.char_length(pg_catalog.btrim(message)) <= 200);

-- feedback_errors : message max 500 car., aucune adresse e-mail stockée
alter table public.feedback_errors
  drop column if exists email;

alter table public.feedback_errors
  add column if not exists track text;

alter table public.feedback_errors
  drop constraint if exists chk_feedback_message_max_500;
alter table public.feedback_errors
  add constraint chk_feedback_message_max_500
  check (pg_catalog.char_length(pg_catalog.btrim(message)) between 1 and 500);

alter table public.feedback_errors
  drop constraint if exists chk_feedback_no_email;
alter table public.feedback_errors
  add constraint chk_feedback_no_email
  check (
    message !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    and question_id !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
  );

alter table public.feedback_errors
  drop constraint if exists chk_feedback_track_allowed;
alter table public.feedback_errors
  add constraint chk_feedback_track_allowed
  check (track is null or track in ('informatique', 'sante', 'finance', 'anglais-general'));

-- devices : troncature des libellés existants à 60 caractères
update public.devices
set label = pg_catalog.left(pg_catalog.btrim(label), 60)
where label is not null and pg_catalog.char_length(label) > 60;

-- -----------------------------------------------------------------------------
-- 4. Activation RLS et suppression idempotente de TOUTES les anciennes policies
-- -----------------------------------------------------------------------------
do $$
declare
  v_table text;
  v_pol record;
begin
  foreach v_table in array array[
    'app_settings',
    'profiles',
    'subscriptions',
    'payments',
    'progress',
    'lesson_log',
    'devices',
    'waitlist',
    'feedback_errors',
    'content_premium',
    'admins',
    'payment_audit',
    'device_removals'
  ]
  loop
    execute pg_catalog.format('alter table public.%I enable row level security', v_table);

    for v_pol in
      select policyname
      from pg_catalog.pg_policies
      where schemaname = 'public' and tablename = v_table
    loop
      execute pg_catalog.format('drop policy if exists %I on public.%I', v_pol.policyname, v_table);
    end loop;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Fonctions de sécurité et fonctions métier (search_path = public, pg_temp)
-- -----------------------------------------------------------------------------

-- Vérifie si l'utilisateur courant appartient à public.admins (jamais user_metadata).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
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

-- Vérifie si l'utilisateur courant dispose d'un abonnement actif non expiré.
create or replace function public.is_current_user_subscribed()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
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

-- Trigger d'inscription : crée subscriptions + profiles sans droit INSERT client.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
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

-- Trigger garde-fou : max appareils par compte.
create or replace function public.enforce_max_devices_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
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

-- RPC register_device : troncature du libellé à 60 caractères.
create or replace function public.register_device(p_device_id text, p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_id text := pg_catalog.btrim(pg_catalog.coalesce(p_device_id, ''));
  v_clean_label text := pg_catalog.left(pg_catalog.nullif(pg_catalog.btrim(pg_catalog.coalesce(p_label, '')), ''), 60);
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
        label = pg_catalog.coalesce(v_clean_label, pg_catalog.left(label, 60))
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
  values (v_user_id, v_clean_id, v_clean_label, pg_catalog.now());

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

-- RPC remove_device : supprime un appareil de l'utilisateur, max 1 fois par 7 jours.
create or replace function public.remove_device(p_device_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_id text := pg_catalog.btrim(pg_catalog.coalesce(p_device_id, ''));
  v_last_removed timestamptz;
begin
  if v_user_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  if pg_catalog.char_length(v_clean_id) < 1 then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'invalid_device_id');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text, 0));

  if not exists (
    select 1
    from public.devices d
    where d.user_id = v_user_id and d.device_id = v_clean_id
  ) then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select r.last_removed_at into v_last_removed
  from public.device_removals r
  where r.user_id = v_user_id
  for update;

  if v_last_removed is not null and v_last_removed > pg_catalog.now() - interval '7 days' then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'cooldown_active',
      'next_allowed_at', v_last_removed + interval '7 days'
    );
  end if;

  delete from public.devices
  where user_id = v_user_id and device_id = v_clean_id;

  insert into public.device_removals (user_id, last_removed_at)
  values (v_user_id, pg_catalog.now())
  on conflict (user_id) do update
    set last_removed_at = excluded.last_removed_at;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'removed_device_id', v_clean_id,
    'next_allowed_at', pg_catalog.now() + interval '7 days'
  );
end;
$$;

revoke all on function public.remove_device(text) from public, anon;
grant execute on function public.remove_device(text) to authenticated;

-- Trigger garde-fou : limite quotidienne gratuite dans lesson_log.
create or replace function public.enforce_lesson_log_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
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

-- RPC consume_lesson_slot : incrémente lesson_log de façon atomique.
create or replace function public.consume_lesson_slot()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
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

-- Suppression préalable de l'ancienne signature pour éviter toute surcharge ambiguë.
drop function if exists public.confirm_payment(uuid, integer);
drop function if exists public.confirm_payment(uuid);

-- RPC admin confirm_payment : durée optionnelle dérivée d'app_settings + trace payment_audit.
create or replace function public.confirm_payment(p_payment_id uuid, p_jours integer default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments%rowtype;
  v_days integer;
  v_setting_key text;
  v_current_expires timestamptz;
  v_new_expires timestamptz;
  v_actor text;
begin
  if pg_catalog.coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'Accès refusé : administrateur requis.'
      using errcode = '42501';
  end if;

  if p_jours is not null and (p_jours <= 0 or p_jours > 3660) then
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

  if p_jours is not null then
    v_days := p_jours;
  else
    v_setting_key := case pg_catalog.lower(pg_catalog.btrim(v_payment.plan))
      when 'hebdo' then 'plan_days_semaine'
      when 'semaine' then 'plan_days_semaine'
      when 'mensuel' then 'plan_days_mois'
      when 'mois' then 'plan_days_mois'
      when 'semestriel' then 'plan_days_semestre'
      when 'semestre' then 'plan_days_semestre'
      else null
    end;

    if v_setting_key is null then
      raise exception 'Plan inconnu pour déterminer la durée automatiquement : %', v_payment.plan
        using errcode = '22023';
    end if;

    select s.value_int into v_days
    from public.app_settings s
    where s.key = v_setting_key;

    if v_days is null then
      v_days := case v_setting_key
        when 'plan_days_semaine' then 7
        when 'plan_days_mois' then 30
        when 'plan_days_semestre' then 180
        else null
      end;
    end if;
  end if;

  if v_days is null or v_days <= 0 or v_days > 3660 then
    raise exception 'Le nombre de jours doit être compris entre 1 et 3660.'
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
                   + pg_catalog.make_interval(days => v_days);

  insert into public.subscriptions (user_id, plan, status, expires_at, updated_at)
  values (v_payment.user_id, v_payment.plan, 'actif', v_new_expires, pg_catalog.now())
  on conflict (user_id) do update
    set plan = excluded.plan,
        status = 'actif',
        expires_at = v_new_expires,
        updated_at = pg_catalog.now();

  v_actor := pg_catalog.coalesce(
    pg_catalog.nullif(auth.uid()::text, ''),
    pg_catalog.nullif(auth.role(), ''),
    current_user
  );

  insert into public.payment_audit (payment_id, action, days, actor)
  values (p_payment_id, 'confirm', v_days, v_actor);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'payment_id', p_payment_id,
    'user_id', v_payment.user_id,
    'plan', v_payment.plan,
    'days', v_days,
    'expires_at', v_new_expires
  );
end;
$$;

revoke all on function public.confirm_payment(uuid, integer) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid, integer) to service_role;

-- RPC admin reject_payment : passe à 'rejeté' + trace payment_audit.
create or replace function public.reject_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments%rowtype;
  v_actor text;
begin
  if pg_catalog.coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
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

  v_actor := pg_catalog.coalesce(
    pg_catalog.nullif(auth.uid()::text, ''),
    pg_catalog.nullif(auth.role(), ''),
    current_user
  );

  insert into public.payment_audit (payment_id, action, days, actor)
  values (p_payment_id, 'reject', null, v_actor);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'payment_id', p_payment_id,
    'status', 'rejeté'
  );
end;
$$;

revoke all on function public.reject_payment(uuid) from public, anon, authenticated;
grant execute on function public.reject_payment(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 6. Policies RLS idempotentes et privilèges minimaux par table
-- -----------------------------------------------------------------------------

-- app_settings : SELECT pour anon et authenticated
create policy "app_settings_read_all"
  on public.app_settings
  for select
  to anon, authenticated
  using (true);

revoke all on table public.app_settings from public, anon, authenticated;
grant select on table public.app_settings to anon, authenticated;

-- profiles : SELECT propre ligne + UPDATE colonnes non privilégiées uniquement (pas d'INSERT, pas de DELETE)
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (prenom, filiere, niveau, objectif_minutes, updated_at)
  on table public.profiles to authenticated;

-- subscriptions : SELECT propre ligne pour authenticated uniquement, aucune écriture client
create policy "subscriptions_select_own"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.subscriptions from public, anon, authenticated;
grant select on table public.subscriptions to authenticated;

-- payments : SELECT et INSERT propres lignes (status = 'en_attente' forcé), pas d'UPDATE/DELETE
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

-- progress : SELECT, INSERT, UPDATE propres lignes (pas de DELETE client)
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

revoke all on table public.progress from public, anon, authenticated;
grant select, insert, update on table public.progress to authenticated;

-- lesson_log : SELECT propre ligne uniquement (écriture via consume_lesson_slot)
create policy "lesson_log_select_own"
  on public.lesson_log
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.lesson_log from public, anon, authenticated;
grant select on table public.lesson_log to authenticated;

-- devices : SELECT propre ligne uniquement (écriture via register_device / remove_device)
create policy "devices_select_own"
  on public.devices
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.devices from public, anon, authenticated;
grant select on table public.devices to authenticated;

-- waitlist : INSERT uniquement (anon et authenticated), avec vérifications filière et message <= 200
create policy "waitlist_insert_public"
  on public.waitlist
  for insert
  to anon, authenticated
  with check (
    pg_catalog.char_length(pg_catalog.btrim(email)) between 5 and 254
    and email like '%@%.%'
    and filiere in ('informatique', 'sante', 'finance')
    and (message is null or pg_catalog.char_length(pg_catalog.btrim(message)) <= 200)
  );

revoke all on table public.waitlist from public, anon, authenticated;
grant insert on table public.waitlist to anon, authenticated;

-- feedback_errors : INSERT uniquement (authenticated), message max 500, sans e-mail
create policy "feedback_insert_own"
  on public.feedback_errors
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and pg_catalog.char_length(pg_catalog.btrim(message)) between 1 and 500
    and message !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    and question_id !~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}'
    and (track is null or track in ('informatique', 'sante', 'finance', 'anglais-general'))
  );

revoke all on table public.feedback_errors from public, anon, authenticated;
grant insert on table public.feedback_errors to authenticated;

-- content_premium : SELECT pour authenticated uniquement via la policy d'abonnement actif
create policy "content_premium_select_subscribed"
  on public.content_premium
  for select
  to authenticated
  using (is_active = true and public.is_current_user_subscribed());

revoke all on table public.content_premium from public, anon, authenticated;
grant select on table public.content_premium to authenticated;

-- Tables strictement internes : aucun privilège client
revoke all on table public.admins from public, anon, authenticated;
revoke all on table public.payment_audit from public, anon, authenticated;
revoke all on table public.device_removals from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. Privilèges par défaut sur les futures tables / fonctions / séquences
--    pour empêcher toute exposition automatique à anon ou authenticated.
-- -----------------------------------------------------------------------------
alter default privileges in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema public
  revoke all on functions from public, anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from public, anon, authenticated;

do $$
declare
  v_role text;
begin
  foreach v_role in array array['postgres', 'supabase_admin']
  loop
    if exists (select 1 from pg_catalog.pg_roles where rolname = v_role) then
      begin
        execute pg_catalog.format(
          'alter default privileges for role %I in schema public revoke all on tables from public, anon, authenticated',
          v_role
        );
        execute pg_catalog.format(
          'alter default privileges for role %I in schema public revoke all on functions from public, anon, authenticated',
          v_role
        );
        execute pg_catalog.format(
          'alter default privileges for role %I in schema public revoke all on sequences from public, anon, authenticated',
          v_role
        );
      exception
        when insufficient_privilege then
          null;
      end;
    end if;
  end loop;
end;
$$;

commit;

-- Recharge immédiatement le cache PostgREST / API Supabase.
notify pgrst, 'reload schema';
