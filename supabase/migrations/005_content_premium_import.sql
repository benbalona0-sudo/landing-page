-- =============================================================================
-- Lumo — Migration 005 : Harmonisation de content_premium pour l'import CSV
-- À coller dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Explication (en français) :
-- Cette migration rend la table public.content_premium compatible à la fois
-- avec l'ancien schéma (track, axis, module, type) et le schéma de la
-- migration 002 (field, theme, status).
-- Chaque ligne CSV contient une question :
--   id, track, axis, module, type, field, theme, status, payload, is_active, version
-- La sécurité RLS reste strictement identique : lecture réservée aux comptes
-- connectés avec un abonnement actif (is_current_user_subscribed()).
-- Aucun droit INSERT / UPDATE / DELETE n'est donné au client.
-- =============================================================================

begin;

create table if not exists public.content_premium (
  id text primary key,
  track text,
  axis text,
  module text not null,
  type text,
  field text not null default 'informatique',
  theme text not null default '',
  status text not null default 'validated',
  payload jsonb not null,
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Garantit que toutes les colonnes attendues par l'import CSV existent.
alter table public.content_premium
  add column if not exists track text,
  add column if not exists axis text,
  add column if not exists type text,
  add column if not exists field text,
  add column if not exists theme text,
  add column if not exists status text default 'validated';

-- Remplit les champs manquants sur d'éventuelles lignes déjà présentes.
update public.content_premium
set track = case
  when field = 'general' then 'anglais-general'
  when field in ('informatique', 'sante', 'finance') then field
  else 'informatique'
end
where track is null;

update public.content_premium
set axis = coalesce(nullif(btrim(theme), ''), 'culture')
where axis is null;

update public.content_premium
set type = coalesce(nullif(btrim(payload ->> 'type'), ''), 'qcm')
where type is null;

update public.content_premium
set field = case
  when track = 'anglais-general' then 'general'
  when track in ('informatique', 'sante', 'finance') then track
  else 'informatique'
end
where field is null;

update public.content_premium
set theme = coalesce(nullif(btrim(axis), ''), '')
where theme is null;

update public.content_premium
set status = coalesce(nullif(btrim(payload ->> 'status'), ''), 'validated')
where status is null;

-- Garde track, axis et type utilisables tout en évitant de bloquer un import.
alter table public.content_premium
  alter column track set default 'informatique',
  alter column axis set default '',
  alter column type set default 'qcm',
  alter column field set default 'informatique',
  alter column field set not null,
  alter column theme set default '',
  alter column theme set not null,
  alter column status set default 'validated',
  alter column status set not null;

-- Contraintes de cohérence alignées sur les valeurs réelles du contenu.
alter table public.content_premium
  drop constraint if exists chk_content_premium_track_allowed;
alter table public.content_premium
  add constraint chk_content_premium_track_allowed
  check (track is null or track in ('informatique', 'sante', 'finance', 'anglais-general'));

alter table public.content_premium
  drop constraint if exists chk_content_premium_type_allowed;
alter table public.content_premium
  add constraint chk_content_premium_type_allowed
  check (type is null or type in ('qcm', 'vrai_faux', 'traduction', 'completer'));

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

-- Index de recherche par parcours / thème / module pour le téléchargement client.
create index if not exists idx_content_premium_track_lookup
  on public.content_premium (track, axis, module)
  where is_active = true;

-- RLS strict : lecture uniquement pour un abonné actif.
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
