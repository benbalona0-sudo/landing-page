/**
 * Fichier de configuration centralisé de Lumo.
 * Modifie UNIQUEMENT ce fichier pour changer :
 * - les filières ouvertes / à venir,
 * - les prix et durées des abonnements,
 * - les limites de l'offre gratuite,
 * - le numéro Mobile Money et les opérateurs,
 * - la tolérance hors ligne.
 */

export type FiliereId = 'informatique' | 'sante' | 'finance';
export type PaymentProviderId = 'manuel' | 'kkiapay' | 'fedapay';

export interface TrackConfig {
  id: FiliereId;
  label: string;
  shortLabel: string;
  description: string;
  contentRule: 'avec_variables' | 'mots_et_definitions';
}

export interface PlanConfig {
  id: 'hebdo' | 'mensuel' | 'semestriel';
  label: string;
  priceFcfa: number;
  durationDays: number;
  highlight?: boolean;
  description: string;
}

export const APP_CONFIG = {
  /** Filières actuellement ouvertes aux étudiants. Ajoute 'sante' ou 'finance' pour en ouvrir d'autres. */
  openTracks: ['informatique'] as FiliereId[],

  /** Module transversal d'anglais général proposé à toutes les filières. */
  generalEnglishModule: {
    id: 'anglais-general' as const,
    label: 'Anglais général',
    description: 'Vocabulaire du quotidien, université, travail et communication.',
  },

  /** Catalogue des filières disponibles ou à venir. */
  tracks: [
    {
      id: 'informatique',
      label: 'Informatique',
      shortLabel: 'Info',
      description: 'Mots techniques, cours et exercices pratiques d’anglais informatique.',
      contentRule: 'avec_variables',
    },
    {
      id: 'sante',
      label: 'Santé',
      shortLabel: 'Santé',
      description: 'Mots et définitions clés pour les études de santé (sans geste médical).',
      contentRule: 'mots_et_definitions',
    },
    {
      id: 'finance',
      label: 'Finance / Comptabilité',
      shortLabel: 'FASEG',
      description: 'Mots et définitions clés de finance et comptabilité (sans calcul ni conseil).',
      contentRule: 'mots_et_definitions',
    },
  ] as TrackConfig[],

  /** Offre gratuite : parcours d'anglais général (5 modules × 10 mots, sans limite quotidienne). */
  freeLimits: {
    freeTrack: 'general' as const,
    generalModulesCount: 5,
    generalWordsPerModule: 10,
    lessonsPerDay: null as number | null,
    unlockedModulesPerAxis: 0,
  },

  /** Plans et tarifs (valeurs provisoires en FCFA — à ajuster quand tes prix sont fixés). */
  plans: [
    {
      id: 'hebdo',
      label: 'Semaine',
      priceFcfa: 300,
      durationDays: 7,
      description: 'Accès complet pendant 7 jours.',
    },
    {
      id: 'mensuel',
      label: 'Mois',
      priceFcfa: 1000,
      durationDays: 30,
      highlight: true,
      description: 'Idéal pour un mois de révision continu.',
    },
    {
      id: 'semestriel',
      label: 'Semestre',
      priceFcfa: 4500,
      durationDays: 180,
      description: 'Tout le semestre sans interruption.',
    },
  ] as PlanConfig[],

  /** Configuration des paiements (V1 manuel Mobile Money ; prêt pour KkiaPay / FedaPay plus tard). */
  payment: {
    activeProvider: 'manuel' as PaymentProviderId,
    supportedFutureProviders: ['kkiapay', 'fedapay'] as PaymentProviderId[],
    mobileMoneyNumber: '[NUMERO_A_CONFIGURER]',
    beneficiaryName: '[NOM_A_CONFIGURER]',
    whatsappNumber: '[WHATSAPP_A_CONFIGURER]',
    supportResponseTime: '[DELAI_REPONSE_A_CONFIGURER]',
    operators: ['MTN MoMo', 'Moov Money', 'Celtiis Cash'] as const,
  },

  /** Objectifs quotidiens proposés à l'onboarding (en minutes). */
  onboarding: {
    dailyMinutesOptions: [5, 10, 15] as const,
    defaultMinutes: 10 as 5 | 10 | 15,
  },

  /** Paramètres de cache léger et tolérance hors ligne. */
  offline: {
    subscriptionGraceDays: 7,
    plusContentSizeBytes: 722459,
  },

  /** Nombre maximal d'appareils par compte (appliqué côté serveur via register_device). */
  devices: {
    maxPerAccount: 2,
  },

  /** Mention obligatoire affichée dans l'application. */
  legal: {
    disclaimerText:
      'Contenu éducatif : il ne remplace ni un avis médical ni un conseil financier',
  },
} as const;

export function isTrackOpen(trackId: FiliereId): boolean {
  return APP_CONFIG.openTracks.includes(trackId);
}

export function formatFcfa(amount: number): string {
  return `${amount.toLocaleString('fr-FR')} F`;
}
