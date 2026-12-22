import {APP_CONFIG} from './appConfig';
import {MODULE_PREVIEWS} from './previews';
import type {DailyGoal, LevelId, TrackId} from '../data/profileStore';

export interface OnboardingQuizChoice {
  id: string;
  label: string;
  isCorrect: boolean;
}

export interface OnboardingMicroDemo {
  termEn: string;
  termFr: string;
  contextHint: string;
  choices: OnboardingQuizChoice[];
}

export interface TrackHighlight {
  wordCount: number;
  summary: string;
  themes: string[];
}

export interface OnboardingRoadmap {
  minutesPerDay: number;
  wordsPerDay: number;
  generalWordsTotal: number;
  daysToFinishGeneral: number;
  fieldWordsWaiting: number;
  levelAdaptation: string;
  goalLabel: string;
}

/**
 * Interactive 1-word warm-up built exclusively from real bundled MODULE_PREVIEWS data.
 * No invented vocabulary and no question IDs from premium banks.
 */
export const ONBOARDING_MICRO_DEMO: OnboardingMicroDemo = {
  termEn: MODULE_PREVIEWS['informatique/culture/module-1'].sample.term_en,
  termFr: MODULE_PREVIEWS['informatique/culture/module-1'].sample.term_fr,
  contextHint: MODULE_PREVIEWS['informatique/culture/module-1'].sample.example,
  choices: [
    {id: 'a', label: 'clavier', isCorrect: false},
    {
      id: 'b',
      label: MODULE_PREVIEWS['informatique/culture/module-1'].sample.term_fr,
      isCorrect: true,
    },
    {id: 'c', label: 'réseau', isCorrect: false},
  ],
};

export function getTrackHighlight(trackId: 'informatique' | 'anglais-general'): TrackHighlight {
  if (trackId === 'anglais-general') {
    const total =
      APP_CONFIG.freeLimits.generalModulesCount * APP_CONFIG.freeLimits.generalWordsPerModule;
    return {
      wordCount: total,
      summary: `${APP_CONFIG.freeLimits.generalModulesCount} modules gratuits · ${total} mots du quotidien`,
      themes: ['Université', 'Quotidien', 'Travail', 'Communication'],
    };
  }

  let total = 0;
  for (const [key, preview] of Object.entries(MODULE_PREVIEWS)) {
    if (key.startsWith('informatique/')) {
      total += preview.wordCount;
    }
  }

  return {
    wordCount: total,
    summary: `${total} mots spécialisés · 4 thèmes`,
    themes: ['Culture', 'Python', 'Web', 'Logique'],
  };
}

export function getDailyGoalMeta(dailyGoal: DailyGoal): {
  minutesPerDay: number;
  wordsPerDay: number;
  label: string;
  subtitle: string;
} {
  const options = APP_CONFIG.onboarding.dailyMinutesOptions;
  if (dailyGoal === 1) {
    return {
      minutesPerDay: options[0],
      wordsPerDay: 5,
      label: 'Tranquille',
      subtitle: 'Idéal pour garder le rythme sans pression',
    };
  }
  if (dailyGoal === 3) {
    return {
      minutesPerDay: options[2],
      wordsPerDay: 15,
      label: 'Sérieux',
      subtitle: 'Pour préparer rapidement un partiel ou un TP',
    };
  }
  return {
    minutesPerDay: options[1],
    wordsPerDay: 10,
    label: 'Régulier',
    subtitle: 'Le bon équilibre pour retenir sur la durée',
  };
}

export function getLevelAdaptation(level: LevelId | null): string {
  switch (level) {
    case 'debutant':
      return 'On démarre par les mots essentiels avec définition simple et exemple clair.';
    case 'avance':
      return 'On passe vite sur les acquis pour cibler tes erreurs et les termes techniques.';
    case 'intermediaire':
    default:
      return 'On consolide tes bases avec des rappels espacés et des mises en situation.';
  }
}

export function buildOnboardingRoadmap(input: {
  track: TrackId | null;
  level: LevelId | null;
  dailyGoal: DailyGoal;
}): OnboardingRoadmap {
  const goalMeta = getDailyGoalMeta(input.dailyGoal);
  const generalWordsTotal =
    APP_CONFIG.freeLimits.generalModulesCount * APP_CONFIG.freeLimits.generalWordsPerModule;
  const daysToFinishGeneral = Math.max(1, Math.ceil(generalWordsTotal / goalMeta.wordsPerDay));
  const fieldWordsWaiting = getTrackHighlight('informatique').wordCount;

  return {
    minutesPerDay: goalMeta.minutesPerDay,
    wordsPerDay: goalMeta.wordsPerDay,
    generalWordsTotal,
    daysToFinishGeneral,
    fieldWordsWaiting,
    levelAdaptation: getLevelAdaptation(input.level),
    goalLabel: goalMeta.label,
  };
}
