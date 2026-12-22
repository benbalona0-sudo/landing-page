import {navigate} from '../app/router';
import {filterQuestions} from '../content/loader.js';
import {useContent} from '../content/useContent';
import {useAuth} from '../data/authStore';
import {useProfile} from '../data/profileStore';
import {
  getLevelInfo,
  useProgress,
  type AxisId,
  type BadgeId,
} from '../data/progressStore';
import {getWeakQuestionIds, useSrsStore} from '../data/srsStore';
import {Card, CheckIcon, LockIcon, ProgressBar, RefreshIcon, SecondaryButton, playTapSound} from '../ui';
import {AppShell} from './AppShell';

const WEEK_DAYS = [
  {short: 'L', full: 'Lundi'},
  {short: 'M', full: 'Mardi'},
  {short: 'M', full: 'Mercredi'},
  {short: 'J', full: 'Jeudi'},
  {short: 'V', full: 'Vendredi'},
  {short: 'S', full: 'Samedi'},
  {short: 'D', full: 'Dimanche'},
] as const;

const FALLBACK_AXES_BY_TRACK: Record<string, Array<{id: AxisId; title: string}>> = {
  informatique: [
    {id: 'culture', title: 'Culture informatique'},
    {id: 'python', title: 'Programmation et algorithmique'},
    {id: 'web', title: 'Réseaux, Web et SQL'},
    {id: 'logique', title: 'Logique et binaire'},
  ],
  'anglais-general': [
    {id: 'universite', title: 'Vie universitaire'},
    {id: 'quotidien', title: 'Vie quotidienne'},
    {id: 'travail', title: 'Travail et stages'},
    {id: 'communication', title: 'Communication professionnelle'},
  ],
};

const BADGES: Array<{id: BadgeId; label: string}> = [
  {id: 'premier-pas', label: 'Premier pas'},
  {id: 'serie-7j', label: 'Série 7 j'},
  {id: 'sans-faute', label: 'Sans faute'},
];

export function ProgressionScreen() {
  const profile = useProfile();
  const auth = useAuth();
  const progress = useProgress();
  const srs = useSrsStore();
  const {bundle, devMode} = useContent();

  const {level, percent} = getLevelInfo(progress.xp);
  const streakLabel = `${progress.streak} ${progress.streak > 1 ? 'jours' : 'jour'}`;
  const activeTrackId = profile.track ?? 'informatique';
  const activeTrack = bundle?.getTrack(activeTrackId);
  const axes = activeTrack
    ? activeTrack.axes.map((a) => ({id: a.id as AxisId, title: a.title}))
    : (FALLBACK_AXES_BY_TRACK[activeTrackId] ?? FALLBACK_AXES_BY_TRACK.informatique);
  const weakIds = getWeakQuestionIds(srs.items);
  const weakCount = bundle
    ? filterQuestions(bundle.allQuestions, {track: activeTrackId, devMode}).filter((q: any) =>
        weakIds.includes(q.id),
      ).length
    : weakIds.length;

  const syncCaption = auth.user
    ? auth.pendingSyncCount > 0
      ? `${auth.pendingSyncCount} réponse${auth.pendingSyncCount > 1 ? 's' : ''} en attente de connexion`
      : auth.progressSyncStatus === 'syncing'
        ? 'Synchronisation avec ton compte…'
        : auth.progressSyncStatus === 'offline'
          ? 'Sauvegardé sur l’appareil (hors ligne)'
          : 'Progression sauvegardée sur ton compte'
    : null;

  return (
    <AppShell activeTab="progression">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="text-[28px] leading-[34px] font-bold text-on-surface">
          Progression
        </h1>
        {syncCaption && (
          <p className="text-base text-dim-text">{syncCaption}</p>
        )}
      </div>

      <section aria-label="Statistiques principales" className="flex flex-col gap-gutter-md">
        <div className="grid grid-cols-2 gap-gutter-md">
          <Card variant="base" className="flex flex-col gap-gutter-xs min-w-0">
            <span className="text-base font-medium text-dim-text">Série</span>
            <p className="text-2xl font-bold text-accent-text tabular-nums">
              {streakLabel}
            </p>
          </Card>

          <Card variant="base" className="flex flex-col gap-gutter-xs min-w-0">
            <span className="text-base font-medium text-dim-text">XP total</span>
            <p className="text-2xl font-bold text-accent-text tabular-nums">
              {progress.xp}
            </p>
          </Card>
        </div>

        <Card variant="brand" className="flex flex-col gap-gutter-md">
          <ProgressBar
            value={percent}
            max={100}
            label={`Niveau ${level}`}
            showValue
          />
        </Card>
      </section>

      <section aria-label="Activité de la semaine">
        <Card variant="base" className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-7 gap-gutter-xs text-center">
            {WEEK_DAYS.map((day, index) => {
              const active = progress.weeklyActivity[index];
              return (
                <div key={day.full} className="flex flex-col items-center gap-gutter-xs">
                  <div
                    aria-label={`${day.full} : ${active ? 'validé' : 'aucune leçon'}`}
                    className={[
                      'w-9 h-9 rounded-full flex items-center justify-center',
                      active
                        ? 'bg-accent-lime text-on-accent-lime'
                        : 'border-2 border-border-interactive bg-surface',
                    ].join(' ')}
                  >
                    {active && <CheckIcon className="w-4 h-4" />}
                  </div>
                  <span className="text-base font-bold text-dim-text">
                    {day.short}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-base text-dim-text text-center text-pretty">
            {progress.streak === 0
              ? 'Ta série commence dès ta première leçon'
              : 'Continue sur ta lancée !'}
          </p>
        </Card>
      </section>

      <section aria-label="Mes axes" className="flex flex-col gap-gutter-md">
        <h2 className="text-2xl font-bold text-on-surface">Mes axes</h2>
        <Card variant="base" className="flex flex-col gap-gutter-lg">
          {axes.map((axis) => (
            <ProgressBar
              key={axis.id}
              value={progress.axisProgress[axis.id] ?? 0}
              max={100}
              label={axis.title}
              showValue
            />
          ))}
        </Card>
      </section>

      <section aria-label="Tes points faibles" className="flex flex-col gap-gutter-md">
        <h2 className="text-2xl font-bold text-on-surface">Tes points faibles</h2>
        <Card variant="base" className="flex flex-col gap-gutter-md">
          {weakCount > 0 ? (
            <>
              <p className="text-base text-on-card leading-6">
                Tu as <strong className="font-bold text-accent-text">{weakCount}</strong>{' '}
                {weakCount > 1 ? 'mots ratés' : 'mot raté'} à retravailler pour les valider.
              </p>
              <SecondaryButton
                onClick={() => {
                  playTapSound();
                  navigate('/mistakes');
                }}
                icon={<RefreshIcon className="w-5 h-5 shrink-0" />}
              >
                Réviser mes mots ratés
              </SecondaryButton>
            </>
          ) : (
            <p className="text-base text-dim-text leading-6">
              Rien à revoir pour l&apos;instant. Les mots que tu rates apparaîtront ici pour revenir plus tard.
            </p>
          )}
        </Card>
      </section>

      <section aria-label="Mes badges" className="flex flex-col gap-gutter-md">
        <h2 className="text-2xl font-bold text-on-surface">Mes badges</h2>
        <div className="grid grid-cols-3 gap-gutter-sm">
          {BADGES.map((badge) => {
            const unlocked = progress.unlockedBadges.includes(badge.id);
            return (
              <Card
                key={badge.id}
                variant={unlocked ? 'success' : 'base'}
                className="p-gutter-md flex flex-col items-center text-center gap-gutter-sm"
              >
                <div
                  className={[
                    'w-12 h-12 rounded-full flex items-center justify-center shrink-0',
                    unlocked
                      ? 'bg-success text-on-success'
                      : 'bg-surface border border-border-interactive text-dim-text',
                  ].join(' ')}
                  aria-hidden="true"
                >
                  {unlocked ? (
                    <CheckIcon className="w-5 h-5" />
                  ) : (
                    <LockIcon className="w-5 h-5" />
                  )}
                </div>
                <span
                  className={[
                    'text-base font-medium',
                    unlocked ? 'text-on-success-surface' : 'text-dim-text',
                  ].join(' ')}
                >
                  {badge.label}
                </span>
              </Card>
            );
          })}
        </div>
      </section>
    </AppShell>
  );
}
