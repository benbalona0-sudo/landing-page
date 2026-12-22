import type {SrsItem} from '../engine/srs.js';
import {isSupabaseConfigured, supabase} from '../lib/supabase';

const PENDING_QUEUE_KEY = 'lumo.pending_srs.v1';
const MAX_BATCH_SIZE = 100;

interface CloudProgressRow {
  user_id: string;
  question_id: string;
  boite_repetition: number;
  prochaine_revision: string;
  derniere_reponse: boolean | null;
  nb_reussites: number;
  nb_echecs: number;
  updated_at: string;
}

interface PendingSrsPayload {
  question_id: string;
  boite_repetition: number;
  prochaine_revision: string;
  derniere_reponse: boolean | null;
  nb_reussites: number;
  nb_echecs: number;
  updated_at: string;
}

export interface ServerLessonSlotResult {
  allowed: boolean;
  reason?: 'free_limit_reached' | 'not_authenticated' | 'network_error';
  subscribed?: boolean;
  nbLecons?: number;
  limit?: number | null;
  error?: string;
}

function clampBox(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  return Math.max(1, Math.min(5, Math.floor(value)));
}

function sanitizeCount(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return Math.floor(value);
}

function getPortoNovoDateIso(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Porto-Novo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function srsItemToCloudPayload(
  questionId: string,
  item: SrsItem,
  lastCorrect: boolean | null,
): PendingSrsPayload | null {
  const cleanId = questionId.trim();
  if (cleanId.length < 1 || cleanId.length > 120) {
    return null;
  }
  const dueMs =
    typeof item.dueAt === 'number' && Number.isFinite(item.dueAt)
      ? item.dueAt
      : Date.now();
  const updatedMs =
    typeof item.lastAnsweredAt === 'number' && Number.isFinite(item.lastAnsweredAt)
      ? item.lastAnsweredAt
      : Date.now();

  return {
    question_id: cleanId,
    boite_repetition: clampBox(item.box),
    prochaine_revision: new Date(dueMs).toISOString(),
    derniere_reponse: lastCorrect,
    nb_reussites: sanitizeCount(item.correctCount),
    nb_echecs: sanitizeCount(item.wrongCount),
    updated_at: new Date(updatedMs).toISOString(),
  };
}

export function cloudRowToSrsItem(row: CloudProgressRow): SrsItem {
  const dueMs = Date.parse(row.prochaine_revision);
  const updatedMs = Date.parse(row.updated_at);
  const safeDue = Number.isFinite(dueMs) ? dueMs : Date.now();
  const safeUpdated = Number.isFinite(updatedMs) ? updatedMs : Date.now();

  return {
    questionId: row.question_id,
    box: clampBox(row.boite_repetition),
    dueAt: safeDue,
    lastAnsweredAt: safeUpdated,
    dueNextSession: row.derniere_reponse === false,
    correctCount: sanitizeCount(row.nb_reussites),
    wrongCount: sanitizeCount(row.nb_echecs),
  };
}

function readPendingQueue(): PendingSrsPayload[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(PENDING_QUEUE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (entry): entry is PendingSrsPayload =>
        Boolean(entry) &&
        typeof entry.question_id === 'string' &&
        entry.question_id.length >= 1 &&
        entry.question_id.length <= 120,
    );
  } catch {
    return [];
  }
}

function writePendingQueue(entries: PendingSrsPayload[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(PENDING_QUEUE_KEY);
    } else {
      window.localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getPendingSrsCount(): number {
  return readPendingQueue().length;
}

export function clearPendingSrsQueue(): void {
  writePendingQueue([]);
}

function enqueuePendingPayload(payload: PendingSrsPayload): void {
  const existing = readPendingQueue();
  const filtered = existing.filter((e) => e.question_id !== payload.question_id);
  filtered.push(payload);
  writePendingQueue(filtered.slice(-300));
}

export async function fetchCloudSrsItems(userId: string): Promise<{
  ok: boolean;
  items: Record<string, SrsItem>;
  totalCorrect: number;
  totalAnswered: number;
  error?: string;
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {ok: false, items: {}, totalCorrect: 0, totalAnswered: 0};
  }

  try {
    const {data, error} = await supabase
      .from('progress')
      .select(
        'user_id, question_id, boite_repetition, prochaine_revision, derniere_reponse, nb_reussites, nb_echecs, updated_at',
      )
      .eq('user_id', userId);

    if (error) {
      return {
        ok: false,
        items: {},
        totalCorrect: 0,
        totalAnswered: 0,
        error: error.message,
      };
    }

    const items: Record<string, SrsItem> = {};
    let totalCorrect = 0;
    let totalAnswered = 0;

    for (const row of (data as CloudProgressRow[] | null) ?? []) {
      const converted = cloudRowToSrsItem(row);
      items[row.question_id] = converted;
      totalCorrect += converted.correctCount ?? 0;
      totalAnswered += (converted.correctCount ?? 0) + (converted.wrongCount ?? 0);
    }

    return {ok: true, items, totalCorrect, totalAnswered};
  } catch (err) {
    return {
      ok: false,
      items: {},
      totalCorrect: 0,
      totalAnswered: 0,
      error: err instanceof Error ? err.message : 'Erreur réseau.',
    };
  }
}

export async function upsertCloudSrsPayloads(
  userId: string,
  payloads: PendingSrsPayload[],
): Promise<{ok: boolean; error?: string}> {
  if (!isSupabaseConfigured || !supabase || payloads.length === 0) {
    return {ok: true};
  }

  try {
    for (let i = 0; i < payloads.length; i += MAX_BATCH_SIZE) {
      const chunk = payloads.slice(i, i + MAX_BATCH_SIZE).map((p) => ({
        user_id: userId,
        ...p,
      }));
      const {error} = await supabase
        .from('progress')
        .upsert(chunk, {onConflict: 'user_id,question_id'});
      if (error) {
        return {ok: false, error: error.message};
      }
    }
    return {ok: true};
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur réseau.',
    };
  }
}

export async function pushSingleSrsAnswer(
  userId: string | null,
  questionId: string,
  item: SrsItem,
  lastCorrect: boolean,
): Promise<boolean> {
  const payload = srsItemToCloudPayload(questionId, item, lastCorrect);
  if (!payload || !userId || !isSupabaseConfigured || !supabase) {
    return false;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueuePendingPayload(payload);
    return false;
  }

  const res = await upsertCloudSrsPayloads(userId, [payload]);
  if (!res.ok) {
    enqueuePendingPayload(payload);
    return false;
  }
  return true;
}

export async function flushPendingSrsQueue(userId: string): Promise<number> {
  const queue = readPendingQueue();
  if (queue.length === 0) {
    return 0;
  }
  const res = await upsertCloudSrsPayloads(userId, queue);
  if (res.ok) {
    writePendingQueue([]);
    return queue.length;
  }
  return 0;
}

export async function clearCloudProgress(userId: string): Promise<{ok: boolean; error?: string}> {
  if (!isSupabaseConfigured || !supabase) {
    return {ok: true};
  }
  try {
    const {data, error} = await supabase.rpc('reset_my_progress');
    if (!error) {
      const result = (data ?? {}) as {ok?: boolean; reason?: string};
      if (result.ok) {
        return {ok: true};
      }
      if (result.reason === 'not_authenticated') {
        return {ok: false, error: 'Connexion requise pour réinitialiser ta progression.'};
      }
      return {ok: true};
    }

    const msg = error.message || '';
    const rpcMissing =
      error.code === 'PGRST202' ||
      msg.toLowerCase().includes('could not find the function') ||
      msg.toLowerCase().includes('does not exist');

    if (rpcMissing) {
      const {error: updateErr} = await supabase
        .from('progress')
        .update({
          boite_repetition: 1,
          derniere_reponse: null,
          nb_reussites: 0,
          nb_echecs: 0,
          prochaine_revision: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId);

      if (!updateErr) {
        return {ok: true};
      }
      return {ok: false, error: updateErr.message};
    }

    if (error.code === 'PGRST205' || msg.toLowerCase().includes('schema cache')) {
      return {
        ok: false,
        error:
          'La table public.progress n’existe pas encore dans Supabase. Exécute le fichier supabase/schema.sql dans SQL Editor.',
      };
    }
    return {ok: false, error: msg};
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur réseau.',
    };
  }
}

export async function fetchTodayLessonCount(userId: string): Promise<number | null> {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }
  try {
    const today = getPortoNovoDateIso();
    const {data, error} = await supabase
      .from('lesson_log')
      .select('nb_lecons')
      .eq('user_id', userId)
      .eq('date', today)
      .maybeSingle();

    if (error || !data) {
      return error ? null : 0;
    }
    const count = (data as {nb_lecons?: unknown}).nb_lecons;
    return typeof count === 'number' && Number.isFinite(count) ? count : 0;
  } catch {
    return null;
  }
}

export async function consumeServerLessonSlot(): Promise<ServerLessonSlotResult> {
  if (!isSupabaseConfigured || !supabase) {
    return {allowed: true, reason: 'network_error'};
  }

  try {
    const {data, error} = await supabase.rpc('consume_lesson_slot');
    if (error) {
      return {
        allowed: true,
        reason: 'network_error',
        error: error.message,
      };
    }

    const result = (data ?? {}) as {
      allowed?: boolean;
      reason?: string;
      subscribed?: boolean;
      nb_lecons?: number;
      limit?: number | null;
    };

    if (result.allowed) {
      return {
        allowed: true,
        subscribed: Boolean(result.subscribed),
        nbLecons: result.nb_lecons,
        limit: result.limit ?? null,
      };
    }

    return {
      allowed: false,
      reason:
        result.reason === 'free_limit_reached' || result.reason === 'not_authenticated'
          ? result.reason
          : 'network_error',
      subscribed: Boolean(result.subscribed),
      nbLecons: result.nb_lecons,
      limit: result.limit ?? null,
      error:
        result.reason === 'free_limit_reached'
          ? `Limite gratuite atteinte (${result.limit ?? 2} leçons aujourd’hui).`
          : 'Connexion requise pour démarrer une leçon.',
    };
  } catch (err) {
    return {
      allowed: true,
      reason: 'network_error',
      error: err instanceof Error ? err.message : 'Erreur réseau.',
    };
  }
}
