/**
 * Configuration centrale des tracks et modules (src/config/content.ts).
 */

import {APP_CONFIG} from './appConfig';

export type FieldId = 'informatique' | 'general' | 'sante' | 'finance';

export interface ModuleConfig {
  id: string;
  title: string;
  durationMin: number;
  wordsCount?: number;
  free: boolean;
}

export interface ThemeConfig {
  id: string;
  title: string;
  file?: string;
  modules: ModuleConfig[];
}

export interface TrackConfigDef {
  id: FieldId;
  title: string;
  shortLabel: string;
  description: string;
  status: 'active' | 'bientôt';
  themes: ThemeConfig[];
}

export const CONTENT_TRACKS: TrackConfigDef[] = [
  {
    id: 'informatique',
    title: 'Informatique',
    shortLabel: 'Info',
    description: 'Mots techniques, cours et exercices pratiques d’anglais informatique.',
    status: 'active',
    themes: [
      {
        id: 'materiel',
        title: 'matériel et logiciels',
        file: 'informatique/culture.json',
        modules: [
          {id: 'module-1', title: 'Matériel et architecture', durationMin: 4, free: false},
          {id: 'module-2', title: 'Systèmes d’exploitation et fichiers', durationMin: 4, free: false},
          {id: 'module-3', title: 'Génie logiciel et gestion de versions', durationMin: 5, free: false},
        ],
      },
      {
        id: 'reseaux',
        title: 'internet et réseaux',
        file: 'informatique/web.json',
        modules: [
          {id: 'module-1', title: 'Web, HTML, CSS et JavaScript', durationMin: 4, free: false},
          {id: 'module-2', title: 'Réseaux, IP, DNS et SQL', durationMin: 4, free: false},
          {id: 'module-3', title: 'Bases de données et requêtes avancées', durationMin: 5, free: false},
        ],
      },
      {
        id: 'programmation',
        title: 'programmation',
        file: 'informatique/python.json',
        modules: [
          {id: 'module-1', title: 'Bases de la programmation', durationMin: 4, free: false},
          {id: 'module-2', title: 'Structures de données', durationMin: 5, free: false},
          {id: 'module-3', title: 'Tris, recherche et récursivité', durationMin: 5, free: false},
        ],
      },
      {
        id: 'securite',
        title: 'sécurité et données',
        file: 'informatique/logique.json',
        modules: [
          {id: 'module-1', title: 'Bits, octets et bases numériques', durationMin: 4, free: false},
          {id: 'module-2', title: 'Algèbre de Boole et portes logiques', durationMin: 5, free: false},
          {id: 'module-3', title: 'Encodage et conversions avancées', durationMin: 5, free: false},
        ],
      },
    ],
  },
  {
    id: 'general',
    title: 'Anglais général',
    shortLabel: 'Général',
    description: 'Vocabulaire du quotidien, université, travail et communication.',
    status: 'active',
    themes: [
      {
        id: 'general-modules',
        title: 'Anglais général',
        file: 'anglais-general/universite.json',
        modules: [
          {id: 'module-1', title: 'Module 1 : Bases et vie courante', durationMin: 4, wordsCount: 10, free: true},
          {id: 'module-2', title: 'Module 2 : Vie universitaire et études', durationMin: 4, wordsCount: 10, free: true},
          {id: 'module-3', title: 'Module 3 : Quotidien et déplacements', durationMin: 4, wordsCount: 10, free: true},
          {id: 'module-4', title: 'Module 4 : Travail, stages et projets', durationMin: 5, wordsCount: 10, free: true},
          {id: 'module-5', title: 'Module 5 : Communication et échanges', durationMin: 5, wordsCount: 10, free: true},
        ],
      },
    ],
  },
  {
    id: 'sante',
    title: 'Santé',
    shortLabel: 'Santé',
    description: 'Mots et définitions clés pour les études de santé.',
    status: 'bientôt',
    themes: [],
  },
  {
    id: 'finance',
    title: 'Finance',
    shortLabel: 'Finance',
    description: 'Mots et définitions clés de finance et comptabilité.',
    status: 'bientôt',
    themes: [],
  },
];

export function normalizeContentFieldId(trackOrFieldId: string): FieldId {
  if (trackOrFieldId === 'anglais-general' || trackOrFieldId === 'general') {
    return 'general';
  }
  if (
    trackOrFieldId === 'informatique' ||
    trackOrFieldId === 'sante' ||
    trackOrFieldId === 'finance'
  ) {
    return trackOrFieldId;
  }
  return 'informatique';
}

export function isFreeTrack(trackOrFieldId: string): boolean {
  return normalizeContentFieldId(trackOrFieldId) === APP_CONFIG.freeLimits.freeTrack;
}

export function isModuleFree(
  trackOrFieldId: string,
  themeOrAxisId: string,
  moduleId: string,
): boolean {
  const fieldId = normalizeContentFieldId(trackOrFieldId);
  const track = CONTENT_TRACKS.find((t) => t.id === fieldId);
  if (!track || track.status !== 'active') {
    return false;
  }

  if (fieldId === APP_CONFIG.freeLimits.freeTrack) {
    return track.themes.some((t) =>
      t.modules.some((m) => m.id === moduleId && m.free),
    );
  }

  const theme = track.themes.find(
    (t) =>
      t.id === themeOrAxisId ||
      Boolean(t.file && t.file.endsWith(`/${themeOrAxisId}.json`)),
  );

  if (!theme) {
    return false;
  }

  const mod = theme.modules.find((m) => m.id === moduleId);
  return Boolean(mod?.free);
}

