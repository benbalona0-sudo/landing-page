import {useSyncExternalStore} from 'react';
import {updateAfterAnswer, type SrsItem} from '../engine/srs.js';

export interface HistoryEntry {
  questionId: string;
  answeredAt: number;
}

export interface SrsStoreState {
  items: Record<string, SrsItem>;
  history: HistoryEntry[];
}

const STORAGE_KEY = 'lumo.srs.v1';
const MAX_HISTORY_ENTRIES = 200;

const DEFAULT_SRS_STATE: SrsStoreState = {
  items: {},
  history: [],
};

function readStoredSrs(): SrsStoreState {
  if (typeof window === 'undefined') {
    return DEFAULT_SRS_STATE;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SRS_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<SrsStoreState>;
    const items =
      parsed.items && typeof parsed.items === 'object' && !Array.isArray(parsed.items)
        ? (parsed.items as Record<string, SrsItem>)
        : {};
    const history = Array.isArray(parsed.history)
      ? parsed.history.filter(
          (entry): entry is HistoryEntry =>
            Boolean(entry) &&
            typeof entry.questionId === 'string' &&
            typeof entry.answeredAt === 'number',
        )
      : [];
    return {items, history};
  } catch {
    return DEFAULT_SRS_STATE;
  }
}

let currentSrs: SrsStoreState = readStoredSrs();
const listeners = new Set<() => void>();

function persistSrs(next: SrsStoreState): void {
  currentSrs = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
  listeners.forEach((listener) => listener());
}

export function getSrsStore(): SrsStoreState {
  return currentSrs;
}

export function recordSrsAnswer(
  questionId: string,
  correct: boolean,
  now = Date.now(),
): SrsStoreState {
  const previous = currentSrs.items[questionId] ?? {
    questionId,
    box: 1,
    dueAt: now,
  };
  const updatedItem = updateAfterAnswer(
    {...previous, questionId},
    correct,
    now,
  );
  const nextHistory = [
    ...currentSrs.history,
    {questionId, answeredAt: now},
  ].slice(-MAX_HISTORY_ENTRIES);

  const nextState: SrsStoreState = {
    items: {
      ...currentSrs.items,
      [questionId]: updatedItem,
    },
    history: nextHistory,
  };
  persistSrs(nextState);
  return nextState;
}

export function mergeRemoteSrsItems(
  remoteItems: Record<string, SrsItem>,
): {merged: Record<string, SrsItem>; localOnlyOrNewer: Array<{questionId: string; item: SrsItem}>} {
  const merged: Record<string, SrsItem> = {...currentSrs.items};
  const localOnlyOrNewer: Array<{questionId: string; item: SrsItem}> = [];

  for (const [id, remote] of Object.entries(remoteItems)) {
    const local = merged[id];
    if (!local) {
      merged[id] = remote;
      continue;
    }
    const localTime = local.lastAnsweredAt ?? 0;
    const remoteTime = remote.lastAnsweredAt ?? 0;
    const localTotal = (local.correctCount ?? 0) + (local.wrongCount ?? 0);
    const remoteTotal = (remote.correctCount ?? 0) + (remote.wrongCount ?? 0);

    if (remoteTime > localTime || (remoteTime === localTime && remoteTotal > localTotal)) {
      merged[id] = remote;
    } else if (localTime > remoteTime || localTotal > remoteTotal) {
      localOnlyOrNewer.push({questionId: id, item: local});
    }
  }

  for (const [id, local] of Object.entries(currentSrs.items)) {
    if (!remoteItems[id]) {
      localOnlyOrNewer.push({questionId: id, item: local});
    }
  }

  persistSrs({
    ...currentSrs,
    items: merged,
  });

  return {merged, localOnlyOrNewer};
}

export function resetSrsStore(): SrsStoreState {
  persistSrs(DEFAULT_SRS_STATE);
  return currentSrs;
}

export function getWeakQuestionIds(items: Record<string, SrsItem>): string[] {
  return Object.entries(items)
    .filter(([, item]) => {
      if (!item) return false;
      return item.dueNextSession === true || ((item.wrongCount ?? 0) > 0 && item.box <= 2);
    })
    .sort(([, a], [, b]) => {
      const dueDiff = (b.dueNextSession ? 1 : 0) - (a.dueNextSession ? 1 : 0);
      if (dueDiff !== 0) return dueDiff;
      const wrongDiff = (b.wrongCount ?? 0) - (a.wrongCount ?? 0);
      if (wrongDiff !== 0) return wrongDiff;
      return (a.lastAnsweredAt ?? 0) - (b.lastAnsweredAt ?? 0);
    })
    .map(([id]) => id);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSrsStore(): SrsStoreState {
  return useSyncExternalStore(subscribe, getSrsStore, () => DEFAULT_SRS_STATE);
}
