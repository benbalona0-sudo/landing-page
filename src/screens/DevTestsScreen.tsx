import {useEffect, useState} from 'react';
import {
  type ExternalRequestEntry,
  getExternalRequests,
  subscribeExternalRequests,
} from '../app/networkMonitor';
import {APP_CONFIG} from '../config/appConfig';
import {
  filterQuestions,
  getDevMode,
  loadContent,
  setDevMode,
  subscribeDevMode,
  type ContentBundle,
} from '../content/loader.js';
import {
  runEngineTests,
  runVariableTemplateTests,
  type EngineTestResult,
} from '../engine/tests.js';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  Card,
  CheckCircleIcon,
  Chip,
  RefreshIcon,
  SecondaryButton,
} from '../ui';

export function DevTestsScreen() {
  const [requests, setRequests] = useState<ExternalRequestEntry[]>(() =>
    getExternalRequests(),
  );
  const [devMode, setDevModeState] = useState<boolean>(() => getDevMode());
  const [content, setContent] = useState<ContentBundle | null>(null);
  const [loadingContent, setLoadingContent] = useState<boolean>(true);
  const [engineResults, setEngineResults] = useState<EngineTestResult[]>(() =>
    runEngineTests(),
  );

  const [variableTemplateResults, setVariableTemplateResults] = useState<
    EngineTestResult[]
  >([]);

  useEffect(() => {
    return subscribeExternalRequests(setRequests);
  }, []);

  useEffect(() => {
    return subscribeDevMode(setDevModeState);
  }, []);

  const refreshContent = async () => {
    setLoadingContent(true);
    const bundle = await loadContent();
    setContent(bundle);
    setVariableTemplateResults(runVariableTemplateTests(bundle.allQuestions));
    setLoadingContent(false);
  };

  useEffect(() => {
    let active = true;
    loadContent().then((bundle) => {
      if (!active) return;
      setContent(bundle);
      setVariableTemplateResults(runVariableTemplateTests(bundle.allQuestions));
      setLoadingContent(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const count = requests.length;
  const isClean = count === 0;
  const visibleQuestions = content
    ? filterQuestions(content.allQuestions, {devMode})
    : [];
  const generalAllEntries = content
    ? content.allQuestions.filter((q) => q.field === 'general')
    : [];
  const generalVisibleEntries = content
    ? filterQuestions(content.allQuestions, {field: 'general', devMode})
    : [];
  const generalTargetWords =
    APP_CONFIG.freeLimits.generalModulesCount *
    APP_CONFIG.freeLimits.generalWordsPerModule;
  const generalWordDelta = generalVisibleEntries.length - generalTargetWords;

  return (
    <main className="min-h-screen bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl flex flex-col gap-gutter-xl">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="text-2xl font-bold text-on-surface">Dev Tests</h1>
        <p className="text-base text-dim-text tabular-nums">
          Version : {__APP_VERSION__}
        </p>
      </header>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <span className="text-base text-dim-text">External requests</span>
          <span className="text-2xl font-bold font-mono tabular-nums text-on-card">
            {count}
          </span>
        </div>

        {isClean ? (
          <div
            role="status"
            className="rounded-md bg-success-surface text-on-success-surface border border-success p-gutter-md flex items-center gap-gutter-sm"
          >
            <CheckCircleIcon className="w-5 h-5 text-success shrink-0" />
            <span className="font-semibold text-base text-success">
              0 external requests
            </span>
          </div>
        ) : (
          <div
            role="alert"
            className="rounded-md bg-error-surface text-on-error-surface border border-error p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <AlertTriangleIcon className="w-5 h-5 text-error shrink-0" />
              <span className="font-semibold text-base text-error">
                Warning: {count} external request{count > 1 ? 's' : ''} detected
              </span>
            </div>
            <ul className="flex flex-col gap-gutter-xs text-base font-mono text-on-error-surface break-all">
              {requests.map((entry, index) => (
                <li key={`${entry.timestamp}-${index}`}>
                  {entry.method} {entry.url}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h2 className="text-lg font-bold text-on-card">Mode démo (devMode)</h2>
            <p className="text-base text-dim-text">
              Expose les questions de démonstration aux utilisateurs.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={devMode}
            aria-label="Activer le mode démo"
            onClick={() => setDevMode(!devMode)}
            className={[
              'min-w-[84px] min-h-[44px] px-gutter-md rounded-full font-bold text-base transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-lime shrink-0',
              devMode
                ? 'bg-accent-lime text-on-accent-lime'
                : 'bg-surface text-dim-text border border-border-interactive',
            ].join(' ')}
          >
            {devMode ? 'Activé' : 'Désactivé'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-gutter-md pt-gutter-xs border-t border-border-interactive/40">
          <span className="text-base text-dim-text">
            Questions visibles utilisateur
          </span>
          <Chip variant={visibleQuestions.length > 0 ? 'accent' : 'default'}>
            {visibleQuestions.length}
          </Chip>
        </div>
      </Card>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="text-lg font-bold text-on-card">Rapport de contenu &amp; Statuts</h2>
            {content && (
              <p className="text-base text-dim-text tabular-nums">
                Version : {content.version} · Total mots : {content.allQuestions.length}
              </p>
            )}
          </div>
          <SecondaryButton
            fullWidth={false}
            loading={loadingContent}
            loadingLabel="Chargement…"
            icon={<RefreshIcon className="w-5 h-5 shrink-0" />}
            onClick={refreshContent}
          >
            Recharger
          </SecondaryButton>
        </div>

        {content && (
          <div className="flex flex-wrap gap-gutter-sm">
            <Chip variant="success">Validés : {content.countPerStatus.validated}</Chip>
            <Chip variant="warning">Brouillons / Incomplets : {content.countPerStatus.draft}</Chip>
            <Chip variant="default">Archivés : {content.countPerStatus.archived}</Chip>
          </div>
        )}

        {content && (
          <div
            role="status"
            className="rounded-md bg-surface border border-border-interactive/50 p-gutter-md flex flex-col gap-gutter-xs"
          >
            <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
              <span className="font-bold text-base text-on-card">
                Offre gratuite (&laquo;&nbsp;general&nbsp;&raquo;)
              </span>
              <Chip variant={generalWordDelta === 0 ? 'success' : 'warning'}>
                {generalVisibleEntries.length} / {generalTargetWords} mots
              </Chip>
            </div>
            <p className="text-base text-dim-text tabular-nums">
              Cible configurée : {APP_CONFIG.freeLimits.generalModulesCount} modules &times;{' '}
              {APP_CONFIG.freeLimits.generalWordsPerModule} mots ({generalTargetWords} mots).
              {' '}Compte réel aujourd&apos;hui : {generalVisibleEntries.length} visibles (
              {generalAllEntries.length} au total).
            </p>
            {generalWordDelta !== 0 && (
              <p className="text-base font-medium text-warning tabular-nums">
                {generalWordDelta > 0
                  ? `+${generalWordDelta} entrées de plus que les ${generalTargetWords} mots prévus.`
                  : `${Math.abs(generalWordDelta)} entrées de moins que les ${generalTargetWords} mots prévus.`}
              </p>
            )}
          </div>
        )}

        {content?.errors && content.errors.length > 0 && (
          <div
            role="alert"
            className="rounded-md bg-error-surface text-on-error-surface border border-error p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-bold text-base text-error">Erreurs de chargement</span>
            <ul className="flex flex-col gap-gutter-xs text-base">
              {content.errors.map((err, index) => (
                <li key={index}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {content && (
          <div className="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-border-interactive/40">
            <h3 className="font-bold text-base text-on-card">Nombre de mots par module</h3>
            <ul className="flex flex-col gap-gutter-xs" aria-label="Mots par module">
              {Object.entries(content.wordsPerModule).map(([modKey, count]) => (
                <li
                  key={modKey}
                  className="rounded-md bg-surface border border-border-interactive/40 px-gutter-md py-gutter-sm flex items-center justify-between text-base"
                >
                  <span className="font-mono text-dim-text">{modKey}</span>
                  <span className="font-bold text-accent-text tabular-nums">{count} mots</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 className="text-lg font-bold text-on-card">Entrées invalides (Ignorées)</h2>
          <Chip variant={content && content.invalidEntries.length > 0 ? 'error' : 'success'}>
            {content ? content.invalidEntries.length : 0}
          </Chip>
        </div>

        {content && content.invalidEntries.length === 0 ? (
          <p className="text-base text-dim-text">Aucune entrée invalide.</p>
        ) : (
          content && (
            <ul className="flex flex-col gap-gutter-sm">
              {content.invalidEntries.map((item, idx) => (
                <li
                  key={`${item.id}-${idx}`}
                  className="rounded-md bg-error-surface border border-error p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                    <span className="font-mono font-bold text-base text-error">{item.id}</span>
                    <span className="text-base text-dim-text">{item.theme}</span>
                  </div>
                  <p className="text-base text-on-error-surface">{item.reason}</p>
                </li>
              ))}
            </ul>
          )
        )}
      </Card>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 className="text-lg font-bold text-on-card">Entrées incomplètes (Passées en "draft")</h2>
          <Chip variant={content && content.incompleteEntries.length > 0 ? 'warning' : 'success'}>
            {content ? content.incompleteEntries.length : 0}
          </Chip>
        </div>

        {content && content.incompleteEntries.length === 0 ? (
          <p className="text-base text-dim-text">Aucune entrée incomplète (toutes ont term_en, term_fr, definition_en et example_en).</p>
        ) : (
          content && (
            <ul className="flex flex-col gap-gutter-sm">
              {content.incompleteEntries.map((item, idx) => (
                <li
                  key={`${item.id}-${idx}`}
                  className="rounded-md bg-card border border-warning p-gutter-md flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
                    <span className="font-mono font-bold text-base text-on-card">{item.id}</span>
                    <span className="text-base text-dim-text">{item.theme}</span>
                  </div>
                  <p className="text-base text-dim-text">Champs manquants : {item.missingFields}</p>
                </li>
              ))}
            </ul>
          )
        )}
      </Card>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="text-lg font-bold text-on-card">Tests du moteur</h2>
            <p className="text-base text-dim-text tabular-nums">
              {engineResults.filter((t) => t.passed).length} / {engineResults.length} réussis
            </p>
          </div>
          <SecondaryButton
            fullWidth={false}
            icon={<RefreshIcon className="w-5 h-5 shrink-0" />}
            onClick={() => setEngineResults(runEngineTests())}
          >
            Relancer
          </SecondaryButton>
        </div>

        <ul className="flex flex-col gap-gutter-sm" aria-label="Résultats des tests du moteur">
          {engineResults.map((test) => (
            <li
              key={test.id}
              className={[
                'rounded-md border p-gutter-md flex flex-col gap-gutter-xs',
                test.passed
                  ? 'bg-success-surface border-success text-on-success-surface'
                  : 'bg-error-surface border-error text-on-error-surface',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-semibold text-base">{test.name}</span>
                <Chip
                  variant={test.passed ? 'success' : 'error'}
                  icon={
                    test.passed ? (
                      <CheckCircleIcon className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircleIcon className="w-4 h-4 shrink-0" />
                    )
                  }
                >
                  {test.passed ? 'PASS' : 'FAIL'}
                </Chip>
              </div>
              <p className="text-base text-dim-text break-words">{test.details}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card variant="outlined" className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="text-lg font-bold text-on-card">
              Templates variables (500 tirages)
            </h2>
            <p className="text-base text-dim-text tabular-nums">
              {variableTemplateResults.filter((t) => t.passed).length} /{' '}
              {variableTemplateResults.length} réussis
            </p>
          </div>
          <SecondaryButton
            fullWidth={false}
            disabled={!content}
            icon={<RefreshIcon className="w-5 h-5 shrink-0" />}
            onClick={() =>
              content &&
              setVariableTemplateResults(
                runVariableTemplateTests(content.allQuestions),
              )
            }
          >
            Tester (500×)
          </SecondaryButton>
        </div>

        {variableTemplateResults.length === 0 ? (
          <p className="text-base text-dim-text">
            {loadingContent
              ? 'Chargement des templates…'
              : 'Aucun template variable chargé.'}
          </p>
        ) : (
          <ul
            className="flex flex-col gap-gutter-sm"
            aria-label="Résultats des tests de templates variables"
          >
            {variableTemplateResults.map((test) => (
              <li
                key={test.id}
                className={[
                  'rounded-md border p-gutter-md flex flex-col gap-gutter-xs',
                  test.passed
                    ? 'bg-success-surface border-success text-on-success-surface'
                    : 'bg-error-surface border-error text-on-error-surface',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-semibold text-base">{test.name}</span>
                  <Chip
                    variant={test.passed ? 'success' : 'error'}
                    icon={
                      test.passed ? (
                        <CheckCircleIcon className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircleIcon className="w-4 h-4 shrink-0" />
                      )
                    }
                  >
                    {test.passed ? 'PASS' : 'FAIL'}
                  </Chip>
                </div>
                <p className="text-base text-dim-text break-words">
                  {test.details}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
