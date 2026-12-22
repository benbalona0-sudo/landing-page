export const LANDING_COUNTRIES = [
  'Bénin',
  'Togo',
  "Côte d'Ivoire",
  'Sénégal',
  'Burkina Faso',
  'Mali',
  'Niger',
  'Autre',
] as const;

export const LANDING_FIELDS = [
  'Informatique',
  'Santé',
  'Finance / comptabilité',
  'Autre',
] as const;

export type LandingCountry = (typeof LANDING_COUNTRIES)[number];
export type LandingField = (typeof LANDING_FIELDS)[number];

export interface LandingFaqItem {
  id: string;
  question: string;
  answer: string;
}

export const LANDING_FAQ_ITEMS: LandingFaqItem[] = [
  {
    id: 'offline',
    question: 'Est-ce que Lumo fonctionne hors ligne ?',
    answer:
      "Oui. Une fois l'application ouverte et les leçons chargées, tu peux réviser tes mots, faire des quiz et suivre ta progression sans connexion internet, même en mode avion. Le réseau sert uniquement aux mises à jour de contenu et à la synchronisation si tu utilises un compte.",
  },
  {
    id: 'privacy',
    question: 'Mes données sont-elles en sécurité ?',
    answer:
      "Lumo collecte le strict minimum. Sur cette page, aucun e-mail ni numéro de téléphone n'est demandé pour indiquer ta filière. Tes révisions sont stockées sur ton téléphone et aucune publicité ni traceur externe n'est ajouté.",
  },
  {
    id: 'free',
    question: 'Est-ce gratuit ?',
    answer:
      "Oui, Lumo est gratuit pour commencer avec le parcours d'anglais général, sans publicité. Une offre Lumo Plus pour approfondir le vocabulaire spécialisé de chaque filière arrive bientôt.",
  },
  {
    id: 'phones',
    question: 'Quels téléphones sont compatibles ?',
    answer:
      "Lumo est conçu d'abord pour les téléphones Android courants, même avec un petit écran (360 px) et une mémoire limitée, ainsi que pour les navigateurs mobiles et ordinateurs récents. La version Android cible Android [version minimale réelle] et plus.",
  },
  {
    id: 'updates',
    question: 'Comment recevoir les mises à jour ?',
    answer:
      "Sur le navigateur, la mise à jour est automatique au rechargement. Sur Android, Lumo te prévient lorsqu'une nouvelle version est disponible avec un lien direct de téléchargement, et tu peux choisir de télécharger en Wi-Fi uniquement.",
  },
];

export const LANDING_STEPS = [
  {
    number: '01',
    title: 'Choisis ta filière',
    description:
      "Démarre avec l'anglais général, puis prépare-toi pour l'Informatique (Santé et Finance / comptabilité arrivent bientôt).",
    icon: 'book' as const,
  },
  {
    number: '02',
    title: 'Révise 5 minutes par jour',
    description:
      'Des séances courtes avec le mot anglais, sa traduction française et une phrase simple. Disponible même sans connexion.',
    icon: 'clock' as const,
  },
  {
    number: '03',
    title: 'Retiens durablement',
    description:
      'Les mots difficiles reviennent automatiquement au bon moment pour ancrer ton vocabulaire avant les cours et examens.',
    icon: 'repeat' as const,
  },
];

export const INSTALL_STEPS = [
  {
    number: 1,
    title: "Télécharge l'APK",
    description: 'Récupère le fichier d’installation Android officiel (taille : [taille réelle]).',
  },
  {
    number: 2,
    title: 'Ouvre le fichier',
    description: 'Appuie sur la notification de fin de téléchargement ou ouvre ton dossier « Téléchargements ».',
  },
  {
    number: 3,
    title: 'Autorise cette source',
    description:
      "Lorsque Android le demande, active l'option « Autoriser depuis cette source » pour ton navigateur ou ton gestionnaire de fichiers.",
  },
  {
    number: 4,
    title: 'Ouvre Lumo',
    description: 'Termine l’installation, ouvre Lumo et lance ta première leçon, même en mode avion.',
  },
] as const;

export const RECENT_WORDS_PREVIEW = [
  {termEn: 'deadline', termFr: 'date limite', context: 'Anglais général'},
  {termEn: 'lecturer', termFr: 'chargé de cours', context: 'Anglais général'},
  {termEn: 'compiler', termFr: 'compilateur', context: 'Informatique'},
] as const;
