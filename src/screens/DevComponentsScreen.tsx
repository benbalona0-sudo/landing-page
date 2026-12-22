import {useState, type ReactNode} from 'react';
import {
  BoltIcon,
  BottomNav,
  BottomSheet,
  Card,
  Chip,
  EmptyState,
  LockBadge,
  PrimaryButton,
  ProgressBar,
  ProgressRing,
  RefreshIcon,
  SelectableCard,
  SecondaryButton,
  StreakIcon,
  TextButton,
  Toast,
  TopBar,
  type BottomNavTab,
} from '../ui';

function Section({title, children}: {title: string; children: ReactNode}) {
  return (
    <section className="flex flex-col gap-gutter-md">
      <h2 className="text-lg font-bold text-on-surface border-b border-border-interactive/40 pb-gutter-xs">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function DevComponentsScreen() {
  const [selectedChip, setSelectedChip] = useState<'python' | 'web' | 'sql'>('python');
  const [progressValue, setProgressValue] = useState(40);
  const [selectedOption, setSelectedOption] = useState<'a' | 'b'>('a');
  const [modalOpen, setModalOpen] = useState(false);
  const [toastVisible, setToastVisible] = useState(true);
  const [activeTab, setActiveTab] = useState<BottomNavTab>('parcours');

  return (
    <main className="min-h-screen bg-surface text-on-surface max-w-md mx-auto px-page-margin py-gutter-xl flex flex-col gap-gutter-xl">
      <header className="flex flex-col gap-gutter-xs">
        <h1 className="text-2xl font-bold text-on-surface">Composants UI — Lumo</h1>
        <p className="text-base text-dim-text">
          Catalogue interne de tous les composants partagés et de leurs états (tokens.css uniquement).
        </p>
      </header>

      <Section title="PrimaryButton">
        <div className="flex flex-col gap-gutter-md">
          <PrimaryButton>Continuer</PrimaryButton>
          <PrimaryButton pressed>Appuyé (pressed)</PrimaryButton>
          <PrimaryButton disabled>Désactivé</PrimaryButton>
          <PrimaryButton loading>Vérifier</PrimaryButton>
        </div>
      </Section>

      <Section title="SecondaryButton">
        <div className="flex flex-col gap-gutter-md">
          <SecondaryButton>Revoir la leçon</SecondaryButton>
          <SecondaryButton pressed>Appuyé (pressed)</SecondaryButton>
          <SecondaryButton disabled>Désactivé</SecondaryButton>
          <SecondaryButton loading>Chargement</SecondaryButton>
        </div>
      </Section>

      <Section title="TextButton">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <TextButton>Passer</TextButton>
          <TextButton tone="accent">Voir l’indice</TextButton>
          <TextButton tone="danger">Réinitialiser</TextButton>
          <TextButton disabled>Désactivé</TextButton>
        </div>
      </Section>

      <Section title="Card">
        <div className="flex flex-col gap-gutter-md">
          <Card variant="base">
            <p className="font-semibold text-base">Base</p>
            <p className="text-base text-dim-text">Surface de contenu standard.</p>
          </Card>
          <Card variant="outlined">
            <p className="font-semibold text-base">Outlined</p>
            <p className="text-base text-dim-text">Bordure interactive nette.</p>
          </Card>
          <Card variant="brand">
            <p className="font-semibold text-base">Brand</p>
            <p className="text-base text-on-brand-indigo">Carte mise en avant indigo.</p>
          </Card>
          <Card variant="success">
            <p className="font-semibold text-base text-success">Correct</p>
            <p className="text-base">Surface de validation positive.</p>
          </Card>
          <Card variant="error">
            <p className="font-semibold text-base text-error">Erreur</p>
            <p className="text-base">Surface de retour d’erreur.</p>
          </Card>
          <Card variant="warning">
            <p className="font-semibold text-base text-warning">Attention</p>
            <p className="text-base">Surface d’avertissement.</p>
          </Card>
        </div>
      </Section>

      <Section title="Chip">
        <div className="flex flex-wrap gap-gutter-sm">
          <Chip variant="default">Débutant</Chip>
          <Chip variant="accent" icon={<BoltIcon className="w-4 h-4 shrink-0" />}>
            120 XP
          </Chip>
          <Chip variant="brand" icon={<StreakIcon className="w-4 h-4 shrink-0" />}>
            7 jours
          </Chip>
          <Chip variant="success">Validé</Chip>
          <Chip variant="error">À revoir</Chip>
          <Chip variant="warning">Bientôt</Chip>
        </div>
        <div className="flex flex-wrap gap-gutter-sm" role="group" aria-label="Filières">
          <Chip selected={selectedChip === 'python'} onClick={() => setSelectedChip('python')}>
            Python
          </Chip>
          <Chip selected={selectedChip === 'web'} onClick={() => setSelectedChip('web')}>
            Web
          </Chip>
          <Chip selected={selectedChip === 'sql'} onClick={() => setSelectedChip('sql')}>
            SQL
          </Chip>
        </div>
      </Section>

      <Section title="LockBadge">
        <div className="flex flex-wrap items-center gap-gutter-md">
          <LockBadge />
          <LockBadge label="Lumo Plus" />
        </div>
      </Section>

      <Section title="ProgressBar">
        <Card className="flex flex-col gap-gutter-lg">
          <ProgressBar value={0} label="Début" showValue />
          <ProgressBar value={progressValue} label="Module en cours" showValue />
          <ProgressBar value={100} label="Terminé" showValue />
          <div className="flex gap-gutter-md">
            <SecondaryButton onClick={() => setProgressValue((v) => Math.max(0, v - 20))}>
              - 20 %
            </SecondaryButton>
            <SecondaryButton onClick={() => setProgressValue((v) => Math.min(100, v + 20))}>
              + 20 %
            </SecondaryButton>
          </div>
        </Card>
      </Section>

      <Section title="ProgressRing">
        <Card variant="brand" className="flex items-center justify-around gap-gutter-md">
          <ProgressRing value={0} max={2} ariaLabel="0 sur 2" />
          <ProgressRing value={1} max={2} ariaLabel="1 sur 2" />
          <ProgressRing value={2} max={2} ariaLabel="2 sur 2" />
        </Card>
      </Section>

      <Section title="SelectableCard">
        <div className="flex flex-col gap-gutter-md" role="radiogroup" aria-label="Exemples de choix">
          <SelectableCard
            title="Par défaut"
            description="Option disponible au clic."
            selected={selectedOption === 'b'}
            onClick={() => setSelectedOption('b')}
          />
          <SelectableCard
            title="Sélectionné (bordure lime + coche)"
            description="Choix actif mis en évidence."
            selected={selectedOption === 'a'}
            onClick={() => setSelectedOption('a')}
          />
          <SelectableCard
            title="Désactivé"
            description="Option temporairement indisponible."
            disabled
            badge={<LockBadge />}
          />
          <SelectableCard
            mode="radio"
            title="Radio non sélectionné"
            selected={selectedOption === 'b'}
            onClick={() => setSelectedOption('b')}
          />
          <SelectableCard
            mode="radio"
            title="Radio sélectionné"
            selected={selectedOption === 'a'}
            onClick={() => setSelectedOption('a')}
          />
          <SelectableCard
            mode="correct"
            title="print('Bonjour')"
            description="Affiche le texte dans la console."
            selected
          />
          <SelectableCard
            mode="wrong"
            title="echo('Bonjour')"
            description="Ce n’est pas la bonne syntaxe en Python."
            selected
          />
        </div>
      </Section>

      <Section title="BottomSheet">
        <div className="flex flex-col gap-gutter-lg">
          <BottomSheet open inline title="Indice de la leçon" onClose={() => {}}>
            <p className="text-dim-text">
              Une boucle for parcourt chaque élément d’une liste dans l’ordre.
            </p>
            <SecondaryButton onClick={() => setModalOpen(true)}>
              Ouvrir en mode modal
            </SecondaryButton>
          </BottomSheet>

          <BottomSheet open inline tone="success" title="Bravo !">
            <p>Tu as trouvé la bonne réponse du premier coup.</p>
            <PrimaryButton>Continuer</PrimaryButton>
          </BottomSheet>

          <BottomSheet open inline tone="error" title="Regarde bien">
            <p>La fonction attend un texte entre guillemets.</p>
            <SecondaryButton>Réessayer</SecondaryButton>
          </BottomSheet>
        </div>

        <BottomSheet
          open={modalOpen}
          tone="default"
          title="Feuille modale"
          onClose={() => setModalOpen(false)}
        >
          <p className="text-dim-text">
            Appuie sur Échap, sur le fond sombre ou sur Fermer pour quitter.
          </p>
          <PrimaryButton onClick={() => setModalOpen(false)}>Compris</PrimaryButton>
        </BottomSheet>
      </Section>

      <Section title="Toast">
        <div className="flex flex-col gap-gutter-md">
          <Toast
            tone="info"
            title="Mode hors ligne actif"
            message="Toutes tes leçons restent disponibles."
          />
          <Toast
            tone="success"
            title="Série prolongée"
            message="Tu es à 7 jours consécutifs."
          />
          <Toast
            tone="warning"
            title="Dernière tentative"
            message="Relis l’énoncé avant de valider."
          />
          {toastVisible ? (
            <Toast
              tone="error"
              title="Réponse incorrecte"
              message="Vérifie l’indentation du bloc."
              onDismiss={() => setToastVisible(false)}
            />
          ) : (
            <SecondaryButton
              icon={<RefreshIcon className="w-5 h-5 shrink-0" />}
              onClick={() => setToastVisible(true)}
            >
              Réafficher le toast d’erreur
            </SecondaryButton>
          )}
        </div>
      </Section>

      <Section title="EmptyState">
        <EmptyState
          title="Aucune leçon enregistrée"
          description="Termine ta première session pour retrouver ton historique ici."
          action={<PrimaryButton>Démarrer une leçon</PrimaryButton>}
        />
      </Section>

      <Section title="TopBar">
        <div className="flex flex-col gap-gutter-md">
          <TopBar
            inline
            variant="brand"
            right={
              <>
                <Chip variant="accent" icon={<BoltIcon className="w-4 h-4 shrink-0" />}>
                  120
                </Chip>
                <Chip variant="default" icon={<StreakIcon className="w-4 h-4 shrink-0" />}>
                  7
                </Chip>
              </>
            }
          />
          <TopBar
            inline
            variant="contextual"
            leadingIcon="back"
            title="Question 2 sur 5"
            onBack={() => {}}
          />
          <TopBar
            inline
            variant="contextual"
            leadingIcon="close"
            onBack={() => {}}
            center={<ProgressBar value={60} label="Progression de la leçon" />}
          />
        </div>
      </Section>

      <Section title="BottomNav">
        <div className="flex flex-col gap-gutter-sm">
          <BottomNav inline activeTab={activeTab} onSelect={setActiveTab} />
          <p className="text-base text-dim-text">
            Onglet actif : <strong className="text-on-surface">{activeTab}</strong>
          </p>
        </div>
      </Section>
    </main>
  );
}
