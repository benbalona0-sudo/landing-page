/**
 * Aperçus embarqués des modules Lumo Plus.
 * Générés à partir du contenu existant : uniquement le nombre réel de mots,
 * 1 mot échantillon complet (term_en, term_fr, example) et jusqu'à 5 term_en.
 */

export interface ModulePreviewSample {
  term_en: string;
  term_fr: string;
  example: string;
}

export interface ModulePreview {
  wordCount: number;
  sample: ModulePreviewSample;
  previewTerms: string[];
}

export const MODULE_PREVIEWS: Record<string, ModulePreview> = {
  'informatique/culture/module-1': {
    wordCount: 18,
    sample: {
      term_en: 'computer',
      term_fr: 'ordinateur',
      example: 'Machine électronique programmable qui traite automatiquement des données.',
    },
    previewTerms: [
      'hardware',
      'central processing unit (CPU)',
      'core',
      'arithmetic logic unit (ALU)',
      'control unit',
    ],
  },
  'informatique/culture/module-2': {
    wordCount: 35,
    sample: {
      term_en: 'power supply unit',
      term_fr: "bloc d'alimentation",
      example: "Dispositif qui fournit aux composants l'énergie électrique adaptée.",
    },
    previewTerms: [
      'heat sink',
      'peripheral',
      'input device',
      'output device',
      'keyboard',
    ],
  },
  'informatique/culture/module-3': {
    wordCount: 52,
    sample: {
      term_en: 'path',
      term_fr: "chemin d'accès",
      example: "Suite de noms qui indique l'emplacement d'un fichier ou d'un répertoire.",
    },
    previewTerms: [
      'file extension',
      'file system',
      'partition',
      'formatting',
      'graphical user interface (GUI)',
    ],
  },
  'informatique/python/module-1': {
    wordCount: 22,
    sample: {
      term_en: 'program',
      term_fr: 'programme',
      example: "Suite d'instructions qu'un ordinateur peut exécuter, directement ou après traduction.",
    },
    previewTerms: [
      'programming language',
      'source code',
      'syntax',
      'statement',
      'expression',
    ],
  },
  'informatique/python/module-2': {
    wordCount: 31,
    sample: {
      term_en: 'library',
      term_fr: 'bibliothèque',
      example: "Ensemble de code réutilisable qu'un programme peut appeler.",
    },
    previewTerms: [
      'module',
      'compiler',
      'interpreter',
      'machine code',
      'object-oriented programming',
    ],
  },
  'informatique/python/module-3': {
    wordCount: 17,
    sample: {
      term_en: 'graph',
      term_fr: 'graphe',
      example: 'Ensemble de sommets reliés par des arêtes ou des arcs.',
    },
    previewTerms: [
      'edge',
      'breadth-first search (BFS)',
      'depth-first search (DFS)',
      'linear search',
      'binary search',
    ],
  },
  'informatique/web/module-1': {
    wordCount: 22,
    sample: {
      term_en: 'computer network',
      term_fr: 'réseau informatique',
      example: "Ensemble d'appareils reliés pour échanger des données.",
    },
    previewTerms: [
      'Internet',
      'local area network (LAN)',
      'wide area network (WAN)',
      'Wi-Fi',
      'Ethernet',
    ],
  },
  'informatique/web/module-2': {
    wordCount: 31,
    sample: {
      term_en: 'User Datagram Protocol (UDP)',
      term_fr: 'UDP',
      example: "Protocole de transport sans connexion, qui ne garantit ni la livraison ni l'ordre.",
    },
    previewTerms: [
      'port number',
      'World Wide Web',
      'web browser',
      'server',
      'client',
    ],
  },
  'informatique/web/module-3': {
    wordCount: 17,
    sample: {
      term_en: 'aggregate function',
      term_fr: "fonction d'agrégation",
      example: 'Fonction qui calcule un résultat à partir de plusieurs lignes, comme un total ou une moyenne.',
    },
    previewTerms: [
      'INSERT statement',
      'UPDATE statement',
      'DELETE statement',
      'join',
      'inner join',
    ],
  },
  'informatique/logique/module-1': {
    wordCount: 14,
    sample: {
      term_en: 'computer science',
      term_fr: 'informatique',
      example: "Science et technique du traitement automatique de l'information.",
    },
    previewTerms: [
      'data',
      'bit',
      'byte',
      'nibble',
      'binary system',
    ],
  },
  'informatique/logique/module-2': {
    wordCount: 12,
    sample: {
      term_en: 'floating-point number',
      term_fr: 'nombre à virgule flottante',
      example: "Représentation approchée d'un nombre réel à l'aide d'un signe, de chiffres significatifs et d'un exposant.",
    },
    previewTerms: [
      'boolean',
      'character',
      'string',
      'character encoding',
      'ASCII',
    ],
  },
  'informatique/logique/module-3': {
    wordCount: 9,
    sample: {
      term_en: 'Boolean algebra',
      term_fr: 'algèbre de Boole',
      example: 'Branche des mathématiques qui opère sur les valeurs vrai et faux.',
    },
    previewTerms: [
      'logic gate',
      'AND operator',
      'OR operator',
      'NOT operator',
      'exclusive OR (XOR)',
    ],
  },
};

const THEME_TO_AXIS_ALIAS: Record<string, string> = {
  materiel: 'culture',
  reseaux: 'web',
  programmation: 'python',
  securite: 'logique',
};

export function getModulePreview(
  trackId: string,
  axisOrThemeId: string,
  moduleId: string,
): ModulePreview | null {
  const canonicalAxis = THEME_TO_AXIS_ALIAS[axisOrThemeId] ?? axisOrThemeId;
  return MODULE_PREVIEWS[`${trackId}/${canonicalAxis}/${moduleId}`] ?? null;
}
