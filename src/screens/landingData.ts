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

export interface LandingWordDemo {
  id: 'deadline' | 'lecturer' | 'compiler';
  termEn: string;
  phonetic: string;
  partOfSpeech: string;
  termFr: string;
  definitionFr: string;
  exampleEn: string;
  exampleFr: string;
  context: string;
  quizChoices: string[];
  correctIndex: number;
}

export const LANDING_WORD_DEMOS: LandingWordDemo[] = [
  {
    id: 'deadline',
    termEn: 'deadline',
    phonetic: '/ˈdedlaɪn/',
    partOfSpeech: 'nom',
    termFr: 'date limite',
    definitionFr: 'Date avant laquelle un travail doit être rendu.',
    exampleEn: 'The deadline for the assignment is Friday.',
    exampleFr: 'La date limite du devoir est vendredi.',
    context: 'Anglais général',
    quizChoices: ['date limite', 'emploi du temps', 'bibliothèque'],
    correctIndex: 0,
  },
  {
    id: 'lecturer',
    termEn: 'lecturer',
    phonetic: '/ˈlektʃərər/',
    partOfSpeech: 'nom',
    termFr: 'chargé de cours',
    definitionFr: "Personne qui enseigne à l'université.",
    exampleEn: 'Our lecturer explains everything clearly.',
    exampleFr: 'Notre chargé de cours explique tout clairement.',
    context: 'Anglais général',
    quizChoices: ['bourse', 'chargé de cours', 'salle de TP'],
    correctIndex: 1,
  },
  {
    id: 'compiler',
    termEn: 'compiler',
    phonetic: '/kəmˈpaɪlər/',
    partOfSpeech: 'nom',
    termFr: 'compilateur',
    definitionFr: 'Programme qui traduit le code source en langage exécutable par la machine.',
    exampleEn: 'The compiler shows a clear syntax error.',
    exampleFr: 'Le compilateur affiche une erreur de syntaxe claire.',
    context: 'Informatique',
    quizChoices: ['clavier', 'base de données', 'compilateur'],
    correctIndex: 2,
  },
];

export const LANDING_PAIN_POINTS = [
  {
    id: 'pdf',
    label: 'Un PDF en anglais arrive en cours et tu perds le fil',
  },
  {
    id: 'translate',
    label: 'Tu passes 20 minutes à traduire mot par mot sur Google',
  },
  {
    id: 'block',
    label: "Tu connais l'idée en français, mais le terme anglais te bloque",
  },
  {
    id: 'wifi',
    label: 'Tu veux réviser le soir, mais la connexion coupe',
  },
] as const;

export const LANDING_CONTRAST = {
  without: [
    'Des listes de mots au hasard qui ne tombent jamais en amphi',
    'Impossible de réviser quand le réseau ou le forfait coupe',
    'Tu relis tes notes… et tu oublies 3 jours plus tard',
    'Des applications pleines de pubs qui te distraient',
  ],
  withLumo: [
    'Uniquement le vocabulaire de ta vie étudiante et de ta filière',
    'Fonctionne hors ligne dès que tes leçons sont chargées',
    'Les mots que tu rates reviennent automatiquement au bon moment',
    '5 minutes par jour, zéro pub, interface directe en français',
  ],
} as const;

export const LANDING_OBJECTIONS = [
  {
    id: 'data',
    doubt: "« Je n'ai pas toujours de forfait internet »",
    answer:
      "C'est exactement pour ça que Lumo existe. Après le premier chargement, tes leçons et révisions fonctionnent même en mode avion.",
  },
  {
    id: 'phone',
    doubt: '« Mon téléphone a peu de mémoire »',
    answer:
      'Aucune vidéo lourde ni animation inutile. Lumo est pensé pour rester léger et lisible sur un écran de 360 px ([taille réelle]).',
  },
  {
    id: 'time',
    doubt: "« Je n'ai pas le temps avec les cours »",
    answer:
      'Une séance dure 5 minutes. Tu peux réviser entre deux cours, dans le taxi ou avant de dormir.',
  },
  {
    id: 'card',
    doubt: "« Je n'ai pas de carte bancaire »",
    answer:
      "Aucune carte n'est demandée. Tu commences gratuitement sur le parcours d'anglais général, sans publicité.",
  },
] as const;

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
