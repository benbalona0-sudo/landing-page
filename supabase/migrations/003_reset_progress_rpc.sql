-- =============================================================================
-- Lumo — Migration 003 : RPC sécurisée de réinitialisation de progression
-- À coller intégralement dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Explication :
-- La migration 002_hardening.sql retire le droit DELETE direct sur la table
-- public.progress. Cette fonction permet à l'utilisateur connecté de
-- réinitialiser uniquement sa propre progression (auth.uid()) sans rouvrir
-- le droit DELETE direct sur la table.
-- =============================================================================

begin;

create or replace function public.reset_my_progress()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_deleted integer := 0;
begin
  if v_user_id is null then
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;

  delete from public.progress
  where user_id = v_user_id;

  get diagnostics v_deleted = row_count;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'deleted_count', v_deleted
  );
end;
$$;

revoke all on function public.reset_my_progress() from public, anon;
grant execute on function public.reset_my_progress() to authenticated;

commit;

notify pgrst, 'reload schema';
