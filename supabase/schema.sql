-- =============================================================================
-- Lumo — Schéma complet Supabase (PostgreSQL + sécurité par ligne / RLS)
-- À coller intégralement dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Règles de sécurité garanties :
-- - RLS activée sur TOUTES les tables.
-- - Aucun compte ne peut modifier son abonnement (subscriptions) ni le statut
--   de ses paiements (payments).
-- - Les questions premium (content_premium) ne sont lisibles que par un compte
--   disposant d'un abonnement actif et non expiré.
-- - La limite quotidienne de leçons gratuites (lesson_log) et la limite de
--   2 appareils par compte (devices) sont vérifiées côté serveur.
-- - La confirmation d'un paiement (confirm_payment) est réservée à l'admin
--   (service_role / éditeur SQL Supabase).
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 0. Paramètres globaux contrôlés par le serveur (ex: limite gratuite/jour)
-- -----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value_int integer not null,
  description text,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_read_all" on public.app_settings;
create policy "app_settings_read_all"
  on public.app_settings
  for select
  to anon, authenticated
  using (true);

insert into public.app_settings (key, value_int, description)
values
  ('free_lessons_per_day', 2, 'Nombre maximal de leçons gratuites par jour (1 ou 2 recommandé)'),
  ('max_devices_per_account', 2, 'Nombre maximal d''appareils autorisés par compte')
on conflict (key) do nothing;

-- -----------------------------------------------------------------------------
-- 1. Profils étudiants
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  prenom text not null default '' check (char_length(prenom) <= 80),
  filiere text not null default 'informatique'
    check (filiere in ('informatique', 'sante', 'finance')),
  niveau text not null default 'debutant'
    check (niveau in ('debutant', 'intermediaire', 'avance')),
  objectif_minutes integer not null default 10
    check (objectif_minutes in (5, 10, 15)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- -----------------------------------------------------------------------------
-- 2. Abonnements (lecture propriétaire SEULEMENT — JAMAIS modifiable par l'app)
-- -----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'gratuit',
  status text not null default 'gratuit'
    check (status in ('gratuit', 'actif', 'expiré')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Aucune policy INSERT / UPDATE / DELETE pour anon ou authenticated :
-- le client ne peut JAMAIS modifier son abonnement.

-- Crée automatiquement un abonnement "gratuit" à chaque nouvelle inscription.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Fonction interne sûre : vérifie si l'utilisateur connecté est abonné actif.
create or replace function public.is_current_user_subscribed()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.user_id = auth.uid()
      and s.status = 'actif'
      and (s.expires_at is null or s.expires_at > now())
  );
$$;

revoke all on function public.is_current_user_subscribed() from public, anon;
grant execute on function public.is_current_user_subscribed() to authenticated;

-- -----------------------------------------------------------------------------
-- 3. Paiements (V1 manuel Mobile Money + structure prête pour KkiaPay/FedaPay)
-- -----------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  plan text not null check (char_length(plan) between 2 and 40),
  montant integer not null check (montant > 0 and montant <= 1000000),
  operateur text not null check (char_length(operateur) between 2 and 40),
  telephone_payeur text not null check (char_length(telephone_payeur) between 6 and 25),
  reference_transaction text not null check (char_length(trim(reference_transaction)) between 4 and 80),
  provider text not null default 'manuel' check (provider in ('manuel', 'kkiapay', 'fedapay')),
  external_ref text,
  status text not null default 'en_attente'
    check (status in ('en_attente', 'confirmé', 'rejeté')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create unique index if not exists idx_payments_unique_tx
  on public.payments (lower(operateur), lower(trim(reference_transaction)));

create index if not exists idx_payments_user_created
  on public.payments (user_id, created_at desc);

alter table public.payments enable row level security;

drop policy if exists "payments_select_own" on public.payments;
create policy "payments_select_own"
  on public.payments
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "payments_insert_pending_own" on public.payments;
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

-- Aucune policy UPDATE / DELETE pour anon ou authenticated :
-- un étudiant ne peut JAMAIS confirmer ou modifier un paiement.

-- -----------------------------------------------------------------------------
-- 4. Progression et répétition espacée (SRS)
-- -----------------------------------------------------------------------------
create table if not exists public.progress (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  question_id text not null check (char_length(question_id) between 1 and 120),
  boite_repetition integer not null default 1 check (boite_repetition between 1 and 5),
  prochaine_revision timestamptz not null default now(),
  derniere_reponse boolean,
  nb_reussites integer not null default 0 check (nb_reussites >= 0),
  nb_echecs integer not null default 0 check (nb_echecs >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create index if not exists idx_progress_due
  on public.progress (user_id, prochaine_revision);

alter table public.progress enable row level security;

drop policy if exists "progress_select_own" on public.progress;
create policy "progress_select_own"
  on public.progress
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "progress_insert_own" on public.progress;
create policy "progress_insert_own"
  on public.progress
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "progress_update_own" on public.progress;
create policy "progress_update_own"
  on public.progress
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "progress_delete_own" on public.progress;
create policy "progress_delete_own"
  on public.progress
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 5. Journal quotidien des leçons (limites gratuites vérifiées côté serveur)
-- -----------------------------------------------------------------------------
create table if not exists public.lesson_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null default current_date,
  nb_lecons integer not null default 0 check (nb_lecons >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.lesson_log enable row level security;

drop policy if exists "lesson_log_select_own" on public.lesson_log;
create policy "lesson_log_select_own"
  on public.lesson_log
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Aucune policy INSERT/UPDATE/DELETE directe : uniquement via consume_lesson_slot().

create or replace function public.consume_lesson_slot()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Porto-Novo')::date;
  v_subscribed boolean;
  v_limit integer;
  v_count integer;
begin
  if v_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  v_subscribed := public.is_current_user_subscribed();

  select value_int into v_limit
  from public.app_settings
  where key = 'free_lessons_per_day';
  v_limit := coalesce(v_limit, 2);

  insert into public.lesson_log (user_id, date, nb_lecons, updated_at)
  values (v_user_id, v_today, 0, now())
  on conflict (user_id, date) do nothing;

  select nb_lecons into v_count
  from public.lesson_log
  where user_id = v_user_id and date = v_today
  for update;

  if not v_subscribed and v_count >= v_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'free_limit_reached',
      'subscribed', false,
      'nb_lecons', v_count,
      'limit', v_limit
    );
  end if;

  update public.lesson_log
  set nb_lecons = v_count + 1, updated_at = now()
  where user_id = v_user_id and date = v_today;

  return jsonb_build_object(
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
-- 6. Appareils enregistrés (maximum 2 appareils par compte)
-- -----------------------------------------------------------------------------
create table if not exists public.devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (char_length(trim(device_id)) between 6 and 120),
  label text,
  derniere_connexion timestamptz not null default now(),
  primary key (user_id, device_id)
);

alter table public.devices enable row level security;

drop policy if exists "devices_select_own" on public.devices;
create policy "devices_select_own"
  on public.devices
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "devices_delete_own" on public.devices;
create policy "devices_delete_own"
  on public.devices
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Aucune policy INSERT/UPDATE directe : passe par register_device().

create or replace function public.register_device(p_device_id text, p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean_id text := trim(coalesce(p_device_id, ''));
  v_max_devices integer;
  v_count integer;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  if char_length(v_clean_id) < 6 or char_length(v_clean_id) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_device_id');
  end if;

  -- Verrou transactionnel par utilisateur pour éviter une course entre 2 connexions.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  if exists (
    select 1 from public.devices
    where user_id = v_user_id and device_id = v_clean_id
  ) then
    update public.devices
    set derniere_connexion = now(),
        label = coalesce(nullif(trim(p_label), ''), label)
    where user_id = v_user_id and device_id = v_clean_id;

    select count(*) into v_count from public.devices where user_id = v_user_id;
    return jsonb_build_object('ok', true, 'already_registered', true, 'active_count', v_count);
  end if;

  select value_int into v_max_devices
  from public.app_settings
  where key = 'max_devices_per_account';
  v_max_devices := coalesce(v_max_devices, 2);

  select count(*) into v_count from public.devices where user_id = v_user_id;
  if v_count >= v_max_devices then
    return jsonb_build_object(
      'ok', false,
      'reason', 'limit_reached',
      'max_devices', v_max_devices,
      'active_count', v_count
    );
  end if;

  insert into public.devices (user_id, device_id, label, derniere_connexion)
  values (v_user_id, v_clean_id, nullif(trim(p_label), ''), now());

  return jsonb_build_object(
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
-- 7. Liste d'attente des filières « Bientôt » (e-mail + filière)
-- -----------------------------------------------------------------------------
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(trim(email)) between 5 and 254 and email like '%@%.%'),
  filiere text not null check (filiere in ('informatique', 'sante', 'finance')),
  created_at timestamptz not null default now()
);

create unique index if not exists idx_waitlist_email_filiere
  on public.waitlist (lower(trim(email)), filiere);

alter table public.waitlist enable row level security;

drop policy if exists "waitlist_insert_public" on public.waitlist;
create policy "waitlist_insert_public"
  on public.waitlist
  for insert
  to anon, authenticated
  with check (
    char_length(trim(email)) between 5 and 254
    and email like '%@%.%'
    and filiere in ('informatique', 'sante', 'finance')
  );

-- Aucune policy SELECT / UPDATE / DELETE publique : les e-mails restent privés.

-- -----------------------------------------------------------------------------
-- 8. Signalements d'erreurs sur les questions
-- -----------------------------------------------------------------------------
create table if not exists public.feedback_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  question_id text not null check (char_length(trim(question_id)) between 1 and 120),
  message text not null check (char_length(trim(message)) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.feedback_errors enable row level security;

drop policy if exists "feedback_insert_own" on public.feedback_errors;
create policy "feedback_insert_own"
  on public.feedback_errors
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "feedback_select_own" on public.feedback_errors;
create policy "feedback_select_own"
  on public.feedback_errors
  for select
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 9. Banque de questions PREMIUM (lisible SEULEMENT par abonnement actif)
-- -----------------------------------------------------------------------------
create table if not exists public.content_premium (
  id text primary key,
  track text not null check (track in ('informatique', 'sante', 'finance', 'anglais-general')),
  axis text not null,
  module text not null,
  type text not null check (type in ('qcm', 'vrai_faux', 'traduction', 'completer')),
  payload jsonb not null,
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_content_premium_lookup
  on public.content_premium (track, axis, module)
  where is_active = true;

alter table public.content_premium enable row level security;

drop policy if exists "content_premium_select_subscribed" on public.content_premium;
create policy "content_premium_select_subscribed"
  on public.content_premium
  for select
  to authenticated
  using (is_active = true and public.is_current_user_subscribed());

-- Aucune policy INSERT / UPDATE / DELETE publique : contenu géré par l'admin.

-- -----------------------------------------------------------------------------
-- 10. Fonctions ADMINISTRATEUR (exécutables UNIQUEMENT depuis le tableau de bord
--     Supabase / SQL Editor ou via service_role — JAMAIS par l'application)
-- -----------------------------------------------------------------------------
create or replace function public.confirm_payment(p_payment_id uuid, p_jours integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_current_expires timestamptz;
  v_new_expires timestamptz;
begin
  if p_jours is null or p_jours <= 0 or p_jours > 3660 then
    raise exception 'Le nombre de jours doit être compris entre 1 et 3660.';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Paiement introuvable : %', p_payment_id;
  end if;

  if v_payment.status <> 'en_attente' then
    raise exception 'Ce paiement a déjà été traité (statut actuel : %).', v_payment.status;
  end if;

  update public.payments
  set status = 'confirmé',
      confirmed_at = now()
  where id = p_payment_id;

  select expires_at into v_current_expires
  from public.subscriptions
  where user_id = v_payment.user_id
    and status = 'actif'
  for update;

  -- Si un abonnement actif existe encore, on prolonge à partir de sa date de fin.
  v_new_expires := greatest(coalesce(v_current_expires, now()), now())
                   + make_interval(days => p_jours);

  insert into public.subscriptions (user_id, plan, status, expires_at, updated_at)
  values (v_payment.user_id, v_payment.plan, 'actif', v_new_expires, now())
  on conflict (user_id) do update
    set plan = excluded.plan,
        status = 'actif',
        expires_at = v_new_expires,
        updated_at = now();

  return jsonb_build_object(
    'ok', true,
    'payment_id', p_payment_id,
    'user_id', v_payment.user_id,
    'plan', v_payment.plan,
    'expires_at', v_new_expires
  );
end;
$$;

revoke all on function public.confirm_payment(uuid, integer) from public, anon, authenticated;
grant execute on function public.confirm_payment(uuid, integer) to service_role;

create or replace function public.reject_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
begin
  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Paiement introuvable : %', p_payment_id;
  end if;

  if v_payment.status <> 'en_attente' then
    raise exception 'Ce paiement a déjà été traité (statut actuel : %).', v_payment.status;
  end if;

  update public.payments
  set status = 'rejeté'
  where id = p_payment_id;

  return jsonb_build_object(
    'ok', true,
    'payment_id', p_payment_id,
    'status', 'rejeté'
  );
end;
$$;

revoke all on function public.reject_payment(uuid) from public, anon, authenticated;
grant execute on function public.reject_payment(uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 11. Exemples pour toi (à exécuter manuellement dans SQL Editor plus tard) :
-- -----------------------------------------------------------------------------
-- Voir les paiements en attente :
--   select id, user_id, plan, montant, operateur, telephone_payeur, reference_transaction, created_at
--   from public.payments
--   where status = 'en_attente'
--   order by created_at asc;
--
-- Confirmer un paiement pour 30 jours :
--   select public.confirm_payment('UUID_DU_PAIEMENT', 30);
--
-- Rejeter un paiement :
--   select public.reject_payment('UUID_DU_PAIEMENT');

-- Recharge le cache de l'API Supabase après création/modification des tables :
notify pgrst, 'reload schema';

