-- =============================================================================
-- Lumo — Migration 002 : Schéma de contenu premium (content_premium)
-- À coller dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Explication :
-- La table public.content_premium stocke les questions et mots des modules
-- abonnés (Plus). Chaque entrée respecte le modèle de données officiel :
-- id, term_en, term_fr, definition_en, example_en, example_fr,
-- field, theme, level, module, order, status.
-- Ces objets sont stockés dans la colonne `payload jsonb`, avec des colonnes
-- indexées (field, theme, module, status) pour des requêtes rapides et sécurisées
-- par RLS (lecture réservée aux abonnés actifs via is_current_user_subscribed()).
-- =============================================================================

begin;

create table if not exists public.content_premium (
  id text primary key,
  field text not null default 'informatique',
  theme text not null default '',
  module text not null,
  status text not null default 'validated',
  payload jsonb not null,
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ajoute les nouvelles colonnes si la table existait déjà avec l'ancien schéma (track, axis, type).
alter table public.content_premium
  add column if not exists field text,
  add column if not exists theme text,
  add column if not exists status text default 'validated';

do $$
begin
  -- Remplit `field` depuis l'ancienne colonne `track` si elle existe, puis la rend optionnelle.
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'content_premium'
      and column_name = 'track'
  ) then
    execute $sql$
      update public.content_premium
      set field = case
        when track = 'anglais-general' then 'general'
        when track in ('informatique', 'general', 'sante', 'finance') then track
        else 'informatique'
      end
      where field is null
    $sql$;

    execute 'alter table public.content_premium alter column track drop not null';
  end if;

  -- Remplit `theme` depuis l'ancienne colonne `axis` si elle existe, puis la rend optionnelle.
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'content_premium'
      and column_name = 'axis'
  ) then
    execute $sql$
      update public.content_premium
      set theme = coalesce(nullif(btrim(axis), ''), 'general')
      where theme is null
    $sql$;

    execute 'alter table public.content_premium alter column axis drop not null';
  end if;

  -- Rend l'ancienne colonne `type` optionnelle si elle existe.
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'content_premium'
      and column_name = 'type'
  ) then
    execute 'alter table public.content_premium alter column type drop not null';
  end if;
end;
$$;

update public.content_premium set field = 'informatique' where field is null;
update public.content_premium set theme = '' where theme is null;
update public.content_premium set status = 'validated' where status is null;

alter table public.content_premium
  alter column field set default 'informatique',
  alter column field set not null,
  alter column theme set default '',
  alter column theme set not null,
  alter column status set default 'validated',
  alter column status set not null;

alter table public.content_premium
  drop constraint if exists chk_content_premium_field_allowed;
alter table public.content_premium
  add constraint chk_content_premium_field_allowed
  check (field in ('informatique', 'general', 'sante', 'finance'));

alter table public.content_premium
  drop constraint if exists chk_content_premium_status_allowed;
alter table public.content_premium
  add constraint chk_content_premium_status_allowed
  check (status in ('validated', 'draft', 'archived', 'bientôt'));

drop index if exists public.idx_content_premium_lookup;
create index if not exists idx_content_premium_lookup
  on public.content_premium (field, theme, module)
  where is_active = true;

alter table public.content_premium enable row level security;

drop policy if exists "content_premium_select_subscribed" on public.content_premium;
create policy "content_premium_select_subscribed"
  on public.content_premium
  for select
  to authenticated
  using (is_active = true and public.is_current_user_subscribed());

revoke all on table public.content_premium from public, anon, authenticated;
grant select on table public.content_premium to authenticated;

commit;

notify pgrst, 'reload schema';
