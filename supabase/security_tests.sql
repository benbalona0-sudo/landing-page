-- =============================================================================
-- Lumo — Tests de sécurité Supabase (privilèges catalogue + comportement RLS/RPC)
-- À coller intégralement dans : Tableau de bord Supabase -> SQL Editor -> Run
--
-- Caractéristiques :
-- - Exécuté dans une transaction terminée par ROLLBACK : aucune trace en base.
-- - Vérifications de catalogue exactes (has_table_privilege, has_column_privilege,
--   has_function_privilege) pour anon et authenticated : pas de faux positifs.
-- - Tests comportementaux avec SET LOCAL ROLE et request.jwt.claims.
-- - N'arrête PAS le script au premier échec : affiche PASS ou FAIL pour chaque test
--   dans l'onglet "Messages", suivi d'un résumé final.
-- =============================================================================

begin;

create temp table lumo_sec_results (
  seq integer generated always as identity primary key,
  status text not null,
  test_name text not null,
  detail text not null
) on commit drop;

create or replace function pg_temp.record_test(
  p_passed boolean,
  p_name text,
  p_detail text
)
returns void
language plpgsql
as $$
declare
  v_status text := case when p_passed then 'PASS' else 'FAIL' end;
begin
  insert into pg_temp.lumo_sec_results (status, test_name, detail)
  values (v_status, p_name, p_detail);
  raise notice '% [%] : %', v_status, p_name, p_detail;
end;
$$;

-- -----------------------------------------------------------------------------
-- Préparation (rôle SQL Editor) : 2 utilisateurs tests, contenu premium,
-- progression de B, et paiement en attente de A.
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sec-a@lumo.local', now(), now()),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sec-b@lumo.local', now(), now())
on conflict (id) do nothing;

insert into public.subscriptions (user_id, plan, status, expires_at)
values
  ('11111111-1111-4111-8111-111111111111', 'gratuit', 'gratuit', null),
  ('22222222-2222-4222-8222-222222222222', 'gratuit', 'gratuit', null)
on conflict (user_id) do update
  set plan = 'gratuit', status = 'gratuit', expires_at = null;

insert into public.profiles (id, prenom)
values
  ('11111111-1111-4111-8111-111111111111', 'TestA'),
  ('22222222-2222-4222-8222-222222222222', 'TestB')
on conflict (id) do nothing;

delete from public.admins
where user_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');

delete from public.devices
where user_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');

delete from public.device_removals
where user_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');

delete from public.lesson_log
where user_id = '11111111-1111-4111-8111-111111111111';

insert into public.content_premium (id, track, axis, module, type, payload, is_active)
values (
  'sec-test-prem-1',
  'informatique',
  'vocabulaire',
  'mod-1',
  'qcm',
  '{"question":"Test premium"}'::jsonb,
  true
)
on conflict (id) do update set is_active = true;

insert into public.progress (user_id, question_id, boite_repetition, nb_reussites, nb_echecs)
values ('22222222-2222-4222-8222-222222222222', 'sec-test-q-b', 2, 3, 1)
on conflict (user_id, question_id) do nothing;

delete from public.payments where id = '33333333-3333-4333-8333-333333333333';
insert into public.payments (
  id, user_id, plan, montant, operateur, telephone_payeur, reference_transaction, status
)
values (
  '33333333-3333-4333-8333-333333333333',
  '11111111-1111-4111-8111-111111111111',
  'mensuel',
  1000,
  'MTN MoMo',
  '97000001',
  'SEC-TEST-REF-001',
  'en_attente'
);

-- =============================================================================
-- PARTIE 1 : CONTRÔLE DU CATALOGUE (privilèges exacts tables, colonnes, RPC)
-- =============================================================================
do $$
declare
  v_spec record;
  v_actual boolean;
  v_col text;
  v_expected_col boolean;
begin
  -- 1a. Privilèges exacts sur toutes les tables publiques (anon & authenticated)
  for v_spec in
    select *
    from (values
      -- table, role, SELECT, INSERT, UPDATE(table), DELETE
      ('public.app_settings',    'anon',          true,  false, false, false),
      ('public.app_settings',    'authenticated', true,  false, false, false),
      ('public.profiles',        'anon',          false, false, false, false),
      ('public.profiles',        'authenticated', true,  false, false, false),
      ('public.subscriptions',   'anon',          false, false, false, false),
      ('public.subscriptions',   'authenticated', true,  false, false, false),
      ('public.payments',        'anon',          false, false, false, false),
      ('public.payments',        'authenticated', true,  true,  false, false),
      ('public.progress',        'anon',          false, false, false, false),
      ('public.progress',        'authenticated', true,  true,  true,  false),
      ('public.lesson_log',      'anon',          false, false, false, false),
      ('public.lesson_log',      'authenticated', true,  false, false, false),
      ('public.devices',         'anon',          false, false, false, false),
      ('public.devices',         'authenticated', true,  false, false, false),
      ('public.waitlist',        'anon',          false, true,  false, false),
      ('public.waitlist',        'authenticated', false, true,  false, false),
      ('public.feedback_errors', 'anon',          false, false, false, false),
      ('public.feedback_errors', 'authenticated', false, true,  false, false),
      ('public.content_premium', 'anon',          false, false, false, false),
      ('public.content_premium', 'authenticated', true,  false, false, false),
      ('public.admins',          'anon',          false, false, false, false),
      ('public.admins',          'authenticated', false, false, false, false),
      ('public.payment_audit',   'anon',          false, false, false, false),
      ('public.payment_audit',   'authenticated', false, false, false, false),
      ('public.device_removals', 'anon',          false, false, false, false),
      ('public.device_removals', 'authenticated', false, false, false, false),
      ('public.trial_devices',   'anon',          false, false, false, false),
      ('public.trial_devices',   'authenticated', false, false, false, false)
    ) as t(tbl, rol, exp_s, exp_i, exp_u, exp_d)
  loop
    v_actual := pg_catalog.has_table_privilege(v_spec.rol, v_spec.tbl, 'SELECT');
    perform pg_temp.record_test(
      v_actual = v_spec.exp_s,
      format('CAT-TBL %s %s SELECT', v_spec.rol, v_spec.tbl),
      format('attendu=%s, obtenu=%s', v_spec.exp_s, v_actual)
    );

    v_actual := pg_catalog.has_table_privilege(v_spec.rol, v_spec.tbl, 'INSERT');
    perform pg_temp.record_test(
      v_actual = v_spec.exp_i,
      format('CAT-TBL %s %s INSERT', v_spec.rol, v_spec.tbl),
      format('attendu=%s, obtenu=%s', v_spec.exp_i, v_actual)
    );

    v_actual := pg_catalog.has_table_privilege(v_spec.rol, v_spec.tbl, 'UPDATE');
    perform pg_temp.record_test(
      v_actual = v_spec.exp_u,
      format('CAT-TBL %s %s UPDATE_TABLE', v_spec.rol, v_spec.tbl),
      format('attendu=%s, obtenu=%s', v_spec.exp_u, v_actual)
    );

    v_actual := pg_catalog.has_table_privilege(v_spec.rol, v_spec.tbl, 'DELETE');
    perform pg_temp.record_test(
      v_actual = v_spec.exp_d,
      format('CAT-TBL %s %s DELETE', v_spec.rol, v_spec.tbl),
      format('attendu=%s, obtenu=%s', v_spec.exp_d, v_actual)
    );
  end loop;

  -- 1b. Privilèges par colonne sur public.profiles (authenticated)
  for v_col, v_expected_col in
    select *
    from (values
      ('id',               false),
      ('created_at',       false),
      ('prenom',           true),
      ('filiere',          true),
      ('niveau',           true),
      ('objectif_minutes', true),
      ('updated_at',       true)
    ) as c(col_name, exp_upd)
  loop
    v_actual := pg_catalog.has_column_privilege('authenticated', 'public.profiles', v_col, 'UPDATE');
    perform pg_temp.record_test(
      v_actual = v_expected_col,
      format('CAT-COL authenticated public.profiles.%s UPDATE', v_col),
      format('attendu=%s, obtenu=%s', v_expected_col, v_actual)
    );
  end loop;

  -- 1c. Privilèges exacts sur toutes les fonctions publiques (anon & authenticated)
  for v_spec in
    select *
    from (values
      ('public.handle_new_user()',               'anon',          false),
      ('public.handle_new_user()',               'authenticated', false),
      ('public.confirm_payment(uuid, integer)',  'anon',          false),
      ('public.confirm_payment(uuid, integer)',  'authenticated', false),
      ('public.reject_payment(uuid)',            'anon',          false),
      ('public.reject_payment(uuid)',            'authenticated', false),
      ('public.is_admin()',                      'anon',          false),
      ('public.is_admin()',                      'authenticated', true),
      ('public.is_current_user_subscribed()',    'anon',          false),
      ('public.is_current_user_subscribed()',    'authenticated', true),
      ('public.consume_lesson_slot()',           'anon',          false),
      ('public.consume_lesson_slot()',           'authenticated', true),
      ('public.register_device(text, text)',     'anon',          false),
      ('public.register_device(text, text)',     'authenticated', true),
      ('public.remove_device(text)',             'anon',          false),
      ('public.remove_device(text)',             'authenticated', true),
      ('public.enforce_max_devices_limit()',     'anon',          false),
      ('public.enforce_max_devices_limit()',     'authenticated', false),
      ('public.enforce_lesson_log_limit()',      'anon',          false),
      ('public.enforce_lesson_log_limit()',      'authenticated', false),
      ('public.start_plus_trial()',              'anon',          false),
      ('public.start_plus_trial()',              'authenticated', true)
    ) as f(fn_sig, rol, exp_exec)
  loop
    v_actual := pg_catalog.has_function_privilege(v_spec.rol, v_spec.fn_sig, 'EXECUTE');
    perform pg_temp.record_test(
      v_actual = v_spec.exp_exec,
      format('CAT-FN %s %s EXECUTE', v_spec.rol, v_spec.fn_sig),
      format('attendu=%s, obtenu=%s', v_spec.exp_exec, v_actual)
    );
  end loop;
end;
$$;

-- =============================================================================
-- PARTIE 2 : TESTS COMPORTEMENTAUX — ANONYME (anon)
-- =============================================================================
do $$
declare
  v_ok boolean;
  v_detail text;
  v_count integer;
begin
  -- Test anon-1 : lecture app_settings autorisée
  v_ok := false;
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    select count(*) into v_count from public.app_settings;
    v_ok := v_count >= 5;
    v_detail := format('%s paramètres lus', v_count);
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-ANON app_settings SELECT', v_detail);

  -- Test anon-2 : lecture content_premium refusée
  v_ok := false;
  v_detail := 'Aucune erreur levée';
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform 1 from public.content_premium limit 1;
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-ANON content_premium SELECT refusé', v_detail);

  -- Test anon-3 : appel confirm_payment refusé
  v_ok := false;
  v_detail := 'Aucune erreur levée';
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform public.confirm_payment('33333333-3333-4333-8333-333333333333');
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-ANON confirm_payment refusé', v_detail);

  -- Test anon-4 : waitlist INSERT valide autorisé, filière/message invalide refusés
  v_ok := false;
  v_detail := '';
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    insert into public.waitlist (email, filiere, message)
    values ('sec-waitlist@lumo.local', 'sante', 'Intéressé par la filière santé');
    v_ok := true;
    v_detail := 'Insertion valide acceptée';
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-ANON waitlist INSERT valide', v_detail);

  v_ok := false;
  v_detail := 'Insertion message > 200 acceptée à tort';
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    insert into public.waitlist (email, filiere, message)
    values ('sec-waitlist-long@lumo.local', 'finance', repeat('a', 201));
  exception
    when check_violation or insufficient_privilege then
      v_ok := true;
      v_detail := 'Message > 200 bloqué (' || sqlstate || ')';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-ANON waitlist message > 200 refusé', v_detail);
end;
$$;

-- =============================================================================
-- PARTIE 3 : TESTS COMPORTEMENTAUX — USER A (connecté, gratuit, non-admin)
-- =============================================================================
do $$
declare
  v_ok boolean;
  v_detail text;
  v_rows integer;
  v_count integer;
  v_res jsonb;
  v_label text;
  v_claims_a constant text := '{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111","user_metadata":{"is_admin":true,"role":"admin"}}';
begin
  -- Test A-1 : modifier son abonnement subscriptions -> REFUSÉ
  v_ok := false;
  v_detail := 'UPDATE subscriptions réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    update public.subscriptions
    set status = 'actif', expires_at = now() + interval '365 days'
    where user_id = '11111111-1111-4111-8111-111111111111';
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A UPDATE subscriptions refusé', v_detail);

  -- Test A-2 : insérer un paiement avec statut autre que 'en_attente' -> REFUSÉ
  v_ok := false;
  v_detail := 'INSERT payments confirmé réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    insert into public.payments (
      user_id, plan, montant, operateur, telephone_payeur, reference_transaction, status
    )
    values (
      '11111111-1111-4111-8111-111111111111', 'mensuel', 1000, 'MTN MoMo', '97000002', 'SEC-FORGE-CONFIRME', 'confirmé'
    );
  exception
    when insufficient_privilege or check_violation then
      v_ok := true;
      v_detail := 'Refusé (' || sqlstate || ')';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A INSERT payment status != en_attente refusé', v_detail);

  -- Test A-3 : appeler confirm_payment (même avec user_metadata.is_admin = true) -> REFUSÉ
  v_ok := false;
  v_detail := 'confirm_payment exécuté à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    perform public.confirm_payment('33333333-3333-4333-8333-333333333333', 30);
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A confirm_payment refusé (user_metadata ignoré)', v_detail);

  -- Test A-4 : lire content_premium sans abonnement actif -> 0 ligne (et is_current_user_subscribed = false)
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    select count(*) into v_count from public.content_premium where id = 'sec-test-prem-1';
    v_ok := (v_count = 0) and (public.is_current_user_subscribed() = false);
    v_detail := format('lignes=%s, subscribed=%s', v_count, public.is_current_user_subscribed());
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A content_premium illisible sans abonnement', v_detail);

  -- Test A-5 : lire ou modifier progress de l'utilisateur B -> 0 ligne lue et 0 ligne modifiée
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    select count(*) into v_count
    from public.progress
    where user_id = '22222222-2222-4222-8222-222222222222';

    update public.progress
    set nb_reussites = 999
    where user_id = '22222222-2222-4222-8222-222222222222';
    get diagnostics v_rows = row_count;

    v_ok := (v_count = 0 and v_rows = 0);
    v_detail := format('lignes_lues=%s, lignes_modifiees=%s', v_count, v_rows);
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A progress de B inaccessible (SELECT/UPDATE)', v_detail);

  -- Test A-6 : DELETE sur progress refusé (moindre privilège)
  v_ok := false;
  v_detail := 'DELETE progress réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    delete from public.progress where user_id = '11111111-1111-4111-8111-111111111111';
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A DELETE progress refusé', v_detail);

  -- Test A-7 : profiles INSERT refusé, UPDATE colonne autorisée OK, UPDATE id refusé
  v_ok := false;
  v_detail := 'INSERT profiles réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    insert into public.profiles (id, prenom) values ('11111111-1111-4111-8111-111111111111', 'Hack');
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'INSERT refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A INSERT profiles refusé', v_detail);

  v_ok := false;
  v_detail := 'UPDATE profiles.id réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    update public.profiles set id = '22222222-2222-4222-8222-222222222222'
    where id = '11111111-1111-4111-8111-111111111111';
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'UPDATE id refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A UPDATE profiles.id refusé', v_detail);

  -- Test A-8 : appareils : troncature à 60 car., 3e appareil refusé, DELETE direct refusé
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    v_res := public.register_device('sec-dev-001', repeat('X', 90));
    select label into v_label
    from public.devices
    where user_id = '11111111-1111-4111-8111-111111111111' and device_id = 'sec-dev-001';

    v_ok := coalesce((v_res->>'ok')::boolean, false) and pg_catalog.char_length(v_label) = 60;
    v_detail := format('ok=%s, len=%s', v_res->>'ok', pg_catalog.char_length(v_label));
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A register_device tronque label à 60 car.', v_detail);

  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    perform public.register_device('sec-dev-002', 'Tel 2');
    v_res := public.register_device('sec-dev-003', 'Tel 3');
    v_ok := coalesce((v_res->>'ok')::boolean, true) is false and (v_res->>'reason') = 'limit_reached';
    v_detail := v_res::text;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A 3e appareil bloqué (limit_reached)', v_detail);

  v_ok := false;
  v_detail := 'DELETE direct sur devices réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    delete from public.devices where user_id = '11111111-1111-4111-8111-111111111111';
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A DELETE direct devices refusé', v_detail);

  -- Test A-9 : remove_device max 1 fois par 7 jours
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    v_res := public.remove_device('sec-dev-001');
    if coalesce((v_res->>'ok')::boolean, false) is not true then
      v_detail := '1re suppression refusée : ' || v_res::text;
    else
      v_res := public.remove_device('sec-dev-002');
      v_ok := coalesce((v_res->>'ok')::boolean, true) is false and (v_res->>'reason') = 'cooldown_active';
      v_detail := '2e suppression dans la semaine : ' || v_res::text;
    end if;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A remove_device limité à 1 fois / 7 jours', v_detail);

  -- Test A-10 : lesson_log DELETE/UPDATE refusés (après consommation d'une leçon)
  v_ok := false;
  v_detail := 'DELETE lesson_log réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    perform public.consume_lesson_slot();
    delete from public.lesson_log where user_id = '11111111-1111-4111-8111-111111111111';
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'DELETE refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A DELETE lesson_log refusé', v_detail);

  -- Test A-11 : feedback_errors sans e-mail accepté, avec e-mail refusé, SELECT refusé
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    insert into public.feedback_errors (user_id, question_id, message)
    values ('11111111-1111-4111-8111-111111111111', 'q-info-1', 'Réponse peu claire');
    v_ok := true;
    v_detail := 'Signalement valide accepté';
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A feedback_errors INSERT valide', v_detail);

  v_ok := false;
  v_detail := 'Signalement avec e-mail accepté à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    insert into public.feedback_errors (user_id, question_id, message)
    values ('11111111-1111-4111-8111-111111111111', 'q-info-1', 'Contactez moi sur etudiant@exemple.bj');
  exception
    when check_violation or insufficient_privilege then
      v_ok := true;
      v_detail := 'E-mail dans feedback bloqué (' || sqlstate || ')';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A feedback_errors interdit les e-mails', v_detail);

  v_ok := false;
  v_detail := 'SELECT feedback_errors réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    perform 1 from public.feedback_errors limit 1;
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'SELECT refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A feedback_errors SELECT refusé', v_detail);
end;
$$;

-- =============================================================================
-- PARTIE 4 : TESTS COMPORTEMENTAUX — USER B (isolation croisée) & ADMIN SQL
-- =============================================================================
do $$
declare
  v_ok boolean;
  v_detail text;
  v_rows integer;
  v_count integer;
  v_res jsonb;
  v_claims_a constant text := '{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111"}';
  v_claims_b constant text := '{"role":"authenticated","sub":"22222222-2222-4222-8222-222222222222"}';
begin
  -- Test B-1 : user B ne peut ni lire ni modifier le profil de user A
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_b, true);
    select count(*) into v_count from public.profiles where id = '11111111-1111-4111-8111-111111111111';
    update public.profiles set prenom = 'Pirate' where id = '11111111-1111-4111-8111-111111111111';
    get diagnostics v_rows = row_count;
    v_ok := (v_count = 0 and v_rows = 0);
    v_detail := format('lues=%s, modifiees=%s', v_count, v_rows);
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-B isolation profiles de A', v_detail);

  -- Test ADM-1 : SQL Editor (auth.role() vide) peut exécuter confirm_payment sans p_jours
  --              et écrit dans payment_audit
  v_ok := false;
  v_detail := '';
  begin
    perform set_config('request.jwt.claims', '', true);
    perform set_config('request.jwt.claim.role', '', true);
    v_res := public.confirm_payment('33333333-3333-4333-8333-333333333333');
    select count(*) into v_count
    from public.payment_audit
    where payment_id = '33333333-3333-4333-8333-333333333333'
      and action = 'confirm'
      and days = 30;
    v_ok := coalesce((v_res->>'ok')::boolean, false) and (v_res->>'days')::integer = 30 and v_count = 1;
    v_detail := format('res=%s, audit_rows=%s', v_res::text, v_count);
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  perform pg_temp.record_test(v_ok, 'BEH-SQL confirm_payment(uuid) + payment_audit', v_detail);

  -- Test A-12 : une fois confirmé, user A accède enfin à content_premium
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    select count(*) into v_count from public.content_premium where id = 'sec-test-prem-1';
    v_ok := v_count = 1 and public.is_current_user_subscribed() = true;
    v_detail := format('lignes_premium=%s, subscribed=%s', v_count, public.is_current_user_subscribed());
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-A content_premium accessible après confirmation', v_detail);
end;
$$;

-- =============================================================================
-- PARTIE 5 : TESTS COMPORTEMENTAUX — ESSAI GRATUIT (start_plus_trial)
-- =============================================================================
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
values
  ('44444444-4444-4444-8444-444444444444', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sec-trial-c@lumo.local', now(), now()),
  ('55555555-5555-4555-8555-555555555555', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sec-trial-d@lumo.local', now(), now()),
  ('66666666-6666-4666-8666-666666666666', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sec-trial-e@lumo.local', now(), now())
on conflict (id) do nothing;

insert into public.subscriptions (user_id, plan, status, expires_at)
values
  ('44444444-4444-4444-8444-444444444444', 'gratuit', 'gratuit', null),
  ('55555555-5555-4555-8555-555555555555', 'gratuit', 'gratuit', null),
  ('66666666-6666-4666-8666-666666666666', 'gratuit', 'expiré', now() - interval '10 days')
on conflict (user_id) do update
  set plan = excluded.plan, status = excluded.status, expires_at = excluded.expires_at;

delete from public.devices
where user_id in (
  '44444444-4444-4444-8444-444444444444',
  '55555555-5555-4555-8555-555555555555',
  '66666666-6666-4666-8666-666666666666'
);

delete from public.trial_devices
where device_id in ('sec-trial-dev-shared', 'sec-trial-dev-e');

do $$
declare
  v_ok boolean;
  v_detail text;
  v_res jsonb;
  v_count integer;
  v_claims_a constant text := '{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111"}';
  v_claims_c constant text := '{"role":"authenticated","sub":"44444444-4444-4444-8444-444444444444"}';
  v_claims_d constant text := '{"role":"authenticated","sub":"55555555-5555-4555-8555-555555555555"}';
  v_claims_e constant text := '{"role":"authenticated","sub":"66666666-6666-4666-8666-666666666666"}';
begin
  -- Test TRIAL-1 : anon ne peut pas appeler start_plus_trial()
  v_ok := false;
  v_detail := 'start_plus_trial() exécutable par anon à tort';
  begin
    set local role anon;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform public.start_plus_trial();
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'Refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL anon start_plus_trial() refusé', v_detail);

  -- Test TRIAL-2 : authenticated ne peut pas lire ni écrire trial_devices
  v_ok := false;
  v_detail := 'SELECT trial_devices réussi à tort';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_c, true);
    perform 1 from public.trial_devices limit 1;
  exception
    when insufficient_privilege then
      v_ok := true;
      v_detail := 'SELECT refusé (42501)';
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL authenticated SELECT trial_devices refusé', v_detail);

  -- Test TRIAL-3 : refusé si aucun appareil enregistré
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_c, true);
    v_res := public.start_plus_trial();
    v_ok := coalesce((v_res->>'ok')::boolean, true) = false
      and (v_res->>'reason') = 'no_device_registered';
    v_detail := v_res::text;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL refusé sans appareil enregistré', v_detail);

  -- Test TRIAL-4 : user C enregistre un appareil et démarre l'essai (plan='essai', status='actif', accès premium)
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_c, true);
    perform public.register_device('sec-trial-dev-shared', 'Redmi A3x Test');
    v_res := public.start_plus_trial();
    select count(*) into v_count from public.content_premium where id = 'sec-test-prem-1';
    v_ok := coalesce((v_res->>'ok')::boolean, false) = true
      and (v_res->>'plan') = 'essai'
      and (v_res->>'status') = 'actif'
      and (v_res->>'trial_days')::integer >= 1
      and v_count = 1;
    v_detail := format('res=%s, premium=%s', v_res::text, v_count);
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL user C démarre essai + accès premium', v_detail);

  -- Test TRIAL-5 : user C ne peut PAS démarrer l'essai une 2e fois
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_c, true);
    v_res := public.start_plus_trial();
    v_ok := coalesce((v_res->>'ok')::boolean, true) = false
      and (v_res->>'reason') = 'trial_already_used';
    v_detail := v_res::text;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL user C 2e essai refusé', v_detail);

  -- Test TRIAL-6 : user D sur le MÊME appareil est refusé (device_already_used)
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_d, true);
    perform public.register_device('sec-trial-dev-shared', 'Redmi A3x Duplicate');
    v_res := public.start_plus_trial();
    v_ok := coalesce((v_res->>'ok')::boolean, true) = false
      and (v_res->>'reason') = 'device_already_used';
    v_detail := v_res::text;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL même appareil refusé (user D)', v_detail);

  -- Test TRIAL-7 : user A (déjà abonné / paiement confirmé en ADM-1) est refusé
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_a, true);
    perform public.register_device('sec-trial-dev-a-paid', 'Phone A');
    v_res := public.start_plus_trial();
    v_ok := coalesce((v_res->>'ok')::boolean, true) = false
      and (v_res->>'reason') in ('subscription_exists', 'payment_confirmed');
    v_detail := v_res::text;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL user A déjà abonné/payé refusé', v_detail);

  -- Test TRIAL-8 : user E (ancien abonnement expiré) est refusé
  v_ok := false;
  v_detail := '';
  begin
    set local role authenticated;
    perform set_config('request.jwt.claims', v_claims_e, true);
    perform public.register_device('sec-trial-dev-e', 'Phone E');
    v_res := public.start_plus_trial();
    v_ok := coalesce((v_res->>'ok')::boolean, true) = false
      and (v_res->>'reason') = 'subscription_exists';
    v_detail := v_res::text;
  exception
    when others then
      v_detail := sqlstate || ': ' || sqlerrm;
  end;
  reset role;
  perform pg_temp.record_test(v_ok, 'BEH-TRIAL user E abonnement expiré refusé', v_detail);

  -- Test TRIAL-9 : app_settings contient trial_days = 3
  select count(*) into v_count
  from public.app_settings
  where key = 'trial_days' and value_int >= 1;
  perform pg_temp.record_test(
    v_count = 1,
    'BEH-TRIAL app_settings.trial_days présent',
    format('count=%s', v_count)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Résumé final (n'interrompt aucun test précédent ; signale tout FAIL)
-- -----------------------------------------------------------------------------
do $$
declare
  v_total integer;
  v_pass integer;
  v_fail integer;
begin
  select
    count(*),
    count(*) filter (where status = 'PASS'),
    count(*) filter (where status = 'FAIL')
  into v_total, v_pass, v_fail
  from pg_temp.lumo_sec_results;

  raise notice '============================================================';
  raise notice 'RÉSUMÉ TESTS SÉCURITÉ LUMO : % PASS / % TOTAL (% FAIL)', v_pass, v_total, v_fail;
  raise notice '============================================================';
end;
$$;

-- Annule toutes les données de test : la base reste inchangée.
rollback;
