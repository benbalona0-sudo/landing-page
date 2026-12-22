/**
 * @typedef {'informatique' | 'sante' | 'finance' | 'general'} FieldId
 * @typedef {'draft' | 'validated'} EntryStatus
 * @typedef {'debutant' | 'intermediaire' | 'avance'} LevelId
 *
 * @typedef {Record<string, any> & {
 *   id: string;
 *   term_en: string;
 *   term_fr: string;
 *   definition_en: string;
 *   example_en: string;
 *   example_fr: string;
 *   field: FieldId;
 *   theme: string;
 *   level: LevelId;
 *   module: string;
 *   order: number;
 *   status: EntryStatus;
 * }} EntrySchema
 *
 * @typedef {EntrySchema} Question
 * @typedef {EntrySchema} QcmQuestion
 * @typedef {EntrySchema} TraductionQuestion
 * @typedef {EntrySchema} VraiFauxQuestion
 * @typedef {EntrySchema} CompleterQuestion
 *
 * @typedef {Object} InvalidEntryRecord
 * @property {string} id
 * @property {string} reason
 * @property {string} [file]
 * @property {string} [theme]
 *
 * @typedef {Object} IncompleteEntryRecord
 * @property {string} id
 * @property {string} missingFields
 * @property {string} [file]
 * @property {string} [theme]
 *
 * @typedef {Object} ContentBundle
 * @property {number} version
 * @property {string} trackId
 * @property {any[]} tracks
 * @property {any[]} axes
 * @property {any[]} modules
 * @property {EntrySchema[]} entries
 * @property {EntrySchema[]} allQuestions
 * @property {InvalidEntryRecord[]} invalidEntries
 * @property {IncompleteEntryRecord[]} incompleteEntries
 * @property {string[]} errors
 * @property {Record<string, number>} wordsPerModule
 * @property {Record<string, number>} countPerStatus
 * @property {Function} getTrack
 * @property {Function} getQuestions
 */

const VALID_FIELDS = new Set(['informatique', 'sante', 'finance', 'general']);
const VALID_STATUSES = new Set(['draft', 'validated']);
const VALID_LEVELS = new Set(['debutant', 'intermediaire', 'avance']);
export const VALID_QUESTION_TYPES = new Set([
  'qcm', 'traduction', 'completer', 'vrai_faux',
  'text', 'listen', 'order', 'translation', 'definition', 'fill-blank',
  'qcm_en_fr', 'qcm_fr_en', 'type_en', 'type_fr', 'listen_en', 'complete', 'vocab'
]);

let devModeState = false;
/** @type {Set<Function>} */
const devModeListeners = new Set();

export function getDevMode() {
  return devModeState;
}

export function setDevMode(enabled) {
  devModeState = Boolean(enabled);
  for (const listener of devModeListeners) {
    try {
      listener(devModeState);
    } catch {
      // ignore
    }
  }
  return devModeState;
}

/**
 * @param {(enabled: boolean) => void} cb
 */
export function subscribeDevMode(cb) {
  if (typeof cb === 'function') {
    devModeListeners.add(cb);
    cb(devModeState);
  }
  return () => {
    if (typeof cb === 'function') {
      devModeListeners.delete(cb);
    }
  };
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

/**
 * Validates whether a legacy quiz entry has the required fields for its question type.
 * @param {Record<string, any>} r
 * @returns {boolean}
 */
function isPlayableLegacyQuiz(r) {
  if (!r || typeof r.type !== 'string' || !VALID_QUESTION_TYPES.has(r.type)) {
    return false;
  }
  switch (r.type) {
    case 'qcm':
      return (
        isNonEmptyString(r.question) &&
        Array.isArray(r.choices) &&
        r.choices.length >= 2 &&
        Number.isInteger(r.answer_index) &&
        r.answer_index >= 0 &&
        r.answer_index < r.choices.length
      );
    case 'vrai_faux':
      return isNonEmptyString(r.statement) && typeof r.answer === 'boolean';
    case 'traduction':
      return (
        isNonEmptyString(r.prompt) &&
        Array.isArray(r.accepted_answers) &&
        r.accepted_answers.length >= 1
      );
    case 'completer':
      return (
        isNonEmptyString(r.sentence) &&
        Array.isArray(r.accepted_answers) &&
        r.accepted_answers.length >= 1
      );
    default:
      return false;
  }
}

/**
 * Validates a raw object against the entry schema:
 * id (stable), term_en, term_fr, definition_en, example_en, example_fr,
 * field (informatique | sante | finance | general), theme, level, module, order, status (draft | validated).
 *
 * Legacy quiz objects without word-entry fields are marked incomplete for the dev report
 * without faking term_fr from question text, while remaining marked legacyPlayable so
 * existing modules do not break before content migration.
 *
 * @param {unknown} raw
 * @param {{ file?: string }} [context]
 * @returns {{ valid: true; entry: EntrySchema; incomplete?: false } | { valid: true; entry: EntrySchema; incomplete: true; legacyPlayable: boolean; missing: string[] } | { valid: false; reason: string; id?: string }}
 */
export function validateEntry(raw, context = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {valid: false, reason: 'Entrée non-objet'};
  }

  /** @type {any} */
  const r = raw;

  if (!isNonEmptyString(r.id)) {
    return {valid: false, reason: 'ID manquant ou vide'};
  }

  const id = r.id.trim();
  const rawField = String(r.field ?? r.track ?? '').trim();
  const field = rawField === 'anglais-general' ? 'general' : rawField;
  const theme = String(r.theme ?? r.axis ?? '').trim();
  const moduleName = String(r.module ?? '').trim();
  const level = String(r.level ?? 'debutant').trim();
  const order = typeof r.order === 'number' && Number.isInteger(r.order) && r.order > 0 ? r.order : 1;
  const status = String(r.status ?? 'validated').trim();

  const term_en = String(r.term_en ?? '').trim();
  const term_fr = String(r.term_fr ?? '').trim();
  const definition_en = String(r.definition_en ?? '').trim();
  const example_en = String(r.example_en ?? '').trim();
  const example_fr = String(r.example_fr ?? '').trim();

  if (!VALID_FIELDS.has(field)) {
    return {valid: false, id, reason: `Champ field invalide ou inconnu "${rawField}"`};
  }
  if (!isNonEmptyString(theme)) {
    return {valid: false, id, reason: 'Champ theme manquant ou vide'};
  }
  if (!VALID_LEVELS.has(level)) {
    return {valid: false, id, reason: `Champ level invalide "${level}"`};
  }
  if (!isNonEmptyString(moduleName)) {
    return {valid: false, id, reason: 'Champ module manquant ou vide'};
  }
  if (!VALID_STATUSES.has(status)) {
    return {valid: false, id, reason: `Champ status invalide "${status}" (attendu draft ou validated)`};
  }

  const missing = [];
  if (!term_en) missing.push('term_en');
  if (!term_fr) missing.push('term_fr');
  if (!definition_en) missing.push('definition_en');
  if (!example_en) missing.push('example_en');

  const isWordEntry = missing.length === 0;
  const legacyPlayable = !isWordEntry && isPlayableLegacyQuiz(r);

  const entry = {
    ...r,
    id,
    term_en,
    term_fr,
    definition_en,
    example_en,
    example_fr,
    isWordEntry,
    field: /** @type {FieldId} */ (field),
    theme,
    level: /** @type {LevelId} */ (level),
    module: moduleName,
    order,
    status: /** @type {EntryStatus} */ (status),
  };

  if (missing.length > 0) {
    return {
      valid: true,
      incomplete: true,
      legacyPlayable,
      entry,
      missing,
    };
  }

  return {
    valid: true,
    entry,
  };
}

/**
 * Filters questions based on track/field, axis/theme, module, level, devMode.
 * @param {any[]} questions
 * @param {{ track?: string; field?: string; axis?: string; theme?: string; module?: string; level?: string; devMode?: boolean }} [options]
 * @returns {any[]}
 */
export function filterQuestions(questions, options = {}) {
  if (!Array.isArray(questions)) return [];
  const { track, field, axis, theme, module, level, devMode } = options;
  const rawField = track || field;
  const targetField = rawField === 'anglais-general' ? 'general' : rawField;
  const targetTheme = theme || axis;
  return questions.filter((q) => {
    if (!q) return false;
    if (!devMode && q.status !== 'validated') {
      return false;
    }
    if (targetField && q.field !== targetField) {
      return false;
    }
    if (targetTheme && q.theme !== targetTheme) {
      return false;
    }
    if (module && q.module !== module) {
      return false;
    }
    if (level && q.level !== level) {
      return false;
    }
    return true;
  });
}

async function fetchJsonSafe(relativeUrl) {
  try {
    const response = await fetch(relativeUrl);
    if (!response.ok) {
      return {ok: false, error: `HTTP ${response.status} sur ${relativeUrl}`};
    }
    const data = await response.json();
    return {ok: true, data};
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `Erreur de chargement sur ${relativeUrl}`,
    };
  }
}

/**
 * Loads manifest and free content files, validating every entry against the entry schema.
 * Plus (non-general) tracks are never fetched from bundled ./content/ files; they are
 * supplied exclusively via `options.premiumEntries` read from IndexedDB after an
 * authenticated `content_premium` download.
 * Invalid or incomplete entries are ignored without crashing and recorded in the dev report.
 * @param {{ premiumEntries?: unknown[] }} [options]
 * @returns {Promise<ContentBundle>}
 */
export async function loadContent(options = {}) {
  const manifestRes = await fetchJsonSafe('./content/manifest.json');
  /** @type {string[]} */
  const errors = [];
  /** @type {EntrySchema[]} */
  const entries = [];
  /** @type {InvalidEntryRecord[]} */
  const invalidEntries = [];
  /** @type {IncompleteEntryRecord[]} */
  const incompleteEntries = [];
  /** @type {any[]} */
  const loadedTracks = [];
  /** @type {any[]} */
  const loadedAxes = [];
  /** @type {any[]} */
  const loadedModules = [];

  if (!manifestRes.ok || !manifestRes.data || typeof manifestRes.data !== 'object') {
    errors.push(manifestRes.error || 'Manifeste introuvable ou invalide');
    return {
      version: 0,
      trackId: 'informatique',
      tracks: [],
      axes: [],
      modules: [],
      allQuestions: entries,
      entries,
      invalidEntries,
      incompleteEntries,
      errors,
      wordsPerModule: {},
      countPerStatus: {draft: 0, validated: 0, archived: 0},
      rejected: [],
      getTrack: (id) => loadedTracks.find((t) => t.id === id),
      getQuestions: () => entries,
    };
  }

  /** @type {any} */
  const manifest = manifestRes.data;
  const version = typeof manifest.version === 'number' ? manifest.version : 0;
  const rawTracks = Array.isArray(manifest.tracks) ? manifest.tracks : [];
  loadedTracks.push(...rawTracks);

  /**
   * @param {unknown} rawQ
   * @param {string} sourceLabel
   */
  const ingestRawEntry = (rawQ, sourceLabel) => {
    const result = validateEntry(rawQ, {file: sourceLabel});
    if (!result.valid) {
      invalidEntries.push({
        id: result.id ?? '(sans id)',
        reason: result.reason,
        file: sourceLabel,
      });
    } else if (result.incomplete) {
      incompleteEntries.push({
        id: result.entry.id,
        missingFields: result.missing.join(', '),
        file: sourceLabel,
        theme: result.entry.theme,
      });
      if (result.legacyPlayable) {
        entries.push(result.entry);
      }
    } else {
      entries.push(result.entry);
    }
  };

  for (const track of rawTracks) {
    const trackId = String(track?.id ?? '').trim();
    const isFreeLocalTrack = trackId === 'anglais-general' || trackId === 'general';
    const rawAxes = Array.isArray(track.axes) ? track.axes : [];
    for (const axisEntry of rawAxes) {
      loadedAxes.push({
        ...axisEntry,
        trackId: track.id,
      });
      if (Array.isArray(axisEntry.modules)) {
        for (const mod of axisEntry.modules) {
          loadedModules.push({
            ...mod,
            trackId: track.id,
            axisId: axisEntry.id,
          });
        }
      }

      // Only the free general track is loaded from bundled ./content/ files.
      // Plus tracks come exclusively from authenticated IndexedDB cache.
      if (!isFreeLocalTrack) {
        continue;
      }

      const file = String(axisEntry?.file ?? '');
      if (!file) continue;

      const fileRes = await fetchJsonSafe(`./content/${file}`);
      if (!fileRes.ok || !fileRes.data || typeof fileRes.data !== 'object') {
        errors.push(fileRes.error || `Fichier introuvable ou invalide (${file})`);
        continue;
      }

      const rawQuestions = Array.isArray(fileRes.data.questions) ? fileRes.data.questions : [];
      for (const rawQ of rawQuestions) {
        ingestRawEntry(rawQ, file);
      }
    }
  }

  const premiumEntries = Array.isArray(options?.premiumEntries) ? options.premiumEntries : [];
  for (const rawQ of premiumEntries) {
    ingestRawEntry(rawQ, 'content_premium (IndexedDB)');
  }

  const countPerStatus = {
    draft: entries.filter((e) => e.status === 'draft').length,
    validated: entries.filter((e) => e.status === 'validated').length,
    archived: 0,
  };

  /** @type {Record<string, number>} */
  const wordsPerModule = {};
  for (const e of entries) {
    const key = `${e.field}/${e.theme}/${e.module}`;
    wordsPerModule[key] = (wordsPerModule[key] || 0) + 1;
  }

  return {
    version,
    trackId: 'informatique',
    tracks: loadedTracks,
    axes: loadedAxes,
    modules: loadedModules,
    allQuestions: entries,
    entries,
    invalidEntries,
    incompleteEntries,
    errors,
    wordsPerModule,
    countPerStatus,
    rejected: invalidEntries,
    getTrack: (id) => loadedTracks.find((t) => t.id === id),
    getQuestions: () => entries,
  };
}
